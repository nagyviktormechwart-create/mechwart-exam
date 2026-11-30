"use server";
import { redirect } from "next/navigation";
import { normalizeJoinCode } from "@/lib/exam/code";
import { sanitizeName } from "@/lib/exam/normalize";
import { computeDeadline } from "@/lib/exam/timer";
import { validateAnswer } from "@/lib/student/answers";
import { createAdminClient } from "@/lib/supabase/admin";
import { availability, clientIp, createAttempt, findExam, finalizeAttempt, isFinished, loadSession, pastDeadline, rateLimit, reclaimAttempt, setSessionCookie } from "@/lib/student/server";
import type { QuestionType } from "@/lib/exam/types";

export type JoinState = { error?: string } | undefined;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 1. lépés: belépési kód. A sikertelen próbálkozások száma korlátozott (kódkitalálás ellen). */
export async function lookupCode(_: JoinState, fd: FormData): Promise<JoinState> {
  const code = normalizeJoinCode(String(fd.get("code") ?? ""));
  const ip = await clientIp();
  if (!(await rateLimit(`bad:${ip}`, 40, 600, false))) return { error: "Túl sok sikertelen próbálkozás. Várj pár percet, és próbáld újra." };
  const exam = code.length === 6 ? await findExam(code) : null;
  if (!exam || availability(exam) === "closed") {
    await rateLimit(`bad:${ip}`, 40, 600);
    return { error: "Nem találok ilyen dolgozatot. Ellenőrizd a kódot a tanárodtól." };
  }
  redirect(`/exam/${code}`);
}

/** 2. lépés: név megadása, munkamenet létrehozása. */
export async function joinWithName(code: string, _: JoinState, fd: FormData): Promise<JoinState> {
  const existing = await loadSession(code);
  if (existing) redirect(`/exam/${code}/start`);
  const exam = await findExam(code);
  if (!exam) return { error: "Ez a dolgozat nem érhető el." };
  const av = availability(exam);
  if (av === "closed") return { error: "Ez a dolgozat lezárult." };
  if (av === "not_open") return { error: "Ez a dolgozat még nem kezdődött el." };

  const name = sanitizeName(String(fd.get("name") ?? ""));
  if (!name) return { error: "Add meg a teljes neved (csak betűk, szóköz, pont, kötőjel)." };
  if (!(await rateLimit(`join:${await clientIp()}`, 150, 600))) return { error: "Túl sok belépési kísérlet erről a gépről. Szólj a tanárnak." };

  if (!exam.allow_duplicate_names) {
    const { data: dup } = await createAdminClient().from("student_attempts").select("id").eq("exam_id", exam.id).ilike("student_name", name.replace(/[%_\\]/g, "\\$&")).limit(1);
    if (dup && dup.length) {
      const token = await reclaimAttempt(dup[0].id as string); // csak akkor sikerül, ha a tanár engedélyezte az újrabeléptetést
      if (token) { await setSessionCookie(code, dup[0].id as string, token); redirect(`/exam/${code}/start`); }
      return { error: "Ezzel a névvel már beléptek. Ha megszakadt a kapcsolatod, kérd meg a tanárt, hogy léptessen be újra." };
    }
  }
  const created = await createAttempt(exam, name);
  if (!created) return { error: "A belépés nem sikerült. Próbáld újra." };
  await setSessionCookie(code, created.attemptId, created.token);
  redirect(`/exam/${code}/start`);
}

/** 3. lépés: a dolgozat megkezdése – a szerver rögzíti a kezdést és a határidőt. */
export async function startExam(code: string): Promise<{ error?: string }> {
  const s = await loadSession(code);
  if (!s) redirect(`/exam/${code}`);
  if (s.attempt.status === "working") redirect(`/exam/${code}/take`);
  if (isFinished(s.attempt.status)) redirect(`/exam/${code}/submitted`);
  if (s.exam.status !== "active" || availability(s.exam) !== "ok") return { error: "A tanár még nem indította el a dolgozatot." };

  const now = new Date();
  const deadline = computeDeadline(now, s.exam.time_limit_minutes, s.exam.closes_at ? new Date(s.exam.closes_at) : null);
  await createAdminClient().from("student_attempts")
    .update({ status: "working", started_at: now.toISOString(), deadline_at: deadline?.toISOString() ?? null, last_seen_at: now.toISOString() })
    .eq("id", s.attempt.id).eq("status", "waiting");
  redirect(`/exam/${code}/take`);
}

type SaveResult = { ok: true; serverNow: string } | { ok: false; state: "expired" | "closed" | "invalid" | "auth" };

async function persist(attemptId: string, examId: string, answers: Record<string, unknown>): Promise<boolean> {
  const ids = Object.keys(answers);
  if (ids.length === 0) return true;
  if (ids.length > 300 || ids.some((i) => !UUID.test(i))) return false;
  const sb = createAdminClient();
  const { data: qs } = await sb.from("questions").select("id,type").eq("exam_id", examId).in("id", ids);
  const types = new Map(((qs ?? []) as { id: string; type: QuestionType }[]).map((q) => [q.id, q.type]));
  const rows: { attempt_id: string; question_id: string; answer: unknown; saved_at: string }[] = [];
  for (const [qid, value] of Object.entries(answers)) {
    const type = types.get(qid);
    if (!type) return false; // idegen kérdés azonosító
    const v = validateAnswer(type, value);
    if (!v.ok) return false;
    rows.push({ attempt_id: attemptId, question_id: qid, answer: v.value, saved_at: new Date().toISOString() });
  }
  const { error } = await sb.from("student_answers").upsert(rows, { onConflict: "attempt_id,question_id" });
  return !error;
}

/** Automatikus mentés. A határidő és a dolgozat állapota minden híváskor szerveroldalon ellenőrzött. */
export async function saveAnswers(code: string, answers: Record<string, unknown>): Promise<SaveResult> {
  const s = await loadSession(code);
  if (!s) return { ok: false, state: "auth" };
  if (isFinished(s.attempt.status)) return { ok: false, state: "closed" };
  if (s.attempt.status !== "working") return { ok: false, state: "invalid" };
  if (pastDeadline(s.attempt)) { await finalizeAttempt(s.attempt, "expired"); return { ok: false, state: "expired" }; }
  if (s.exam.status !== "active") { await finalizeAttempt(s.attempt, "closed_manually"); return { ok: false, state: "closed" }; }
  if (!(await persist(s.attempt.id, s.exam.id, answers))) return { ok: false, state: "invalid" };
  const now = new Date().toISOString();
  await createAdminClient().from("student_attempts").update({ last_saved_at: now, last_seen_at: now }).eq("id", s.attempt.id);
  return { ok: true, serverNow: now };
}

/** Beadás: az utolsó válaszokat is elmenti, majd szerveren javít. */
export async function submitExam(code: string, answers: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const s = await loadSession(code);
  if (!s) return { ok: false, error: "A munkamenet lejárt. Szólj a tanárnak." };
  if (isFinished(s.attempt.status)) return { ok: true };
  const expired = pastDeadline(s.attempt);
  if (!expired && !(await persist(s.attempt.id, s.exam.id, answers))) return { ok: false, error: "A válaszok mentése nem sikerült." };
  await finalizeAttempt(s.attempt, expired ? "expired" : "submitted");
  return { ok: true };
}

const EVENTS = ["blur", "focus", "hidden", "visible", "fullscreen_exit", "fullscreen_enter", "reconnect", "save_error"] as const;
export async function logExamEvent(code: string, kind: string): Promise<void> {
  if (!(EVENTS as readonly string[]).includes(kind)) return;
  const s = await loadSession(code);
  if (!s || s.attempt.status !== "working") return;
  const sb = createAdminClient();
  await sb.from("exam_events").insert({ attempt_id: s.attempt.id, kind });
  if (kind === "blur" || kind === "hidden" || kind === "fullscreen_exit") {
    const kinds = kind === "fullscreen_exit" ? ["fullscreen_exit"] : ["blur", "hidden"];
    const { count } = await sb.from("exam_events").select("id", { count: "exact", head: true }).eq("attempt_id", s.attempt.id).in("kind", kinds);
    await sb.from("student_attempts").update(kind === "fullscreen_exit" ? { fullscreen_exits: count ?? 0 } : { focus_losses: count ?? 0 }).eq("id", s.attempt.id);
  }
}

/** Szívverés: a tanári monitor ebből látja, hogy a diák még jelen van; a válasz a dolgozat állapotát is megmondja. */
export async function heartbeat(code: string): Promise<{ state: "ok" | "expired" | "closed" | "auth" }> {
  const s = await loadSession(code);
  if (!s) return { state: "auth" };
  if (isFinished(s.attempt.status)) return { state: "closed" };
  if (s.attempt.status !== "working") return { state: "ok" };
  if (pastDeadline(s.attempt)) { await finalizeAttempt(s.attempt, "expired"); return { state: "expired" }; }
  if (s.exam.status !== "active") { await finalizeAttempt(s.attempt, "closed_manually"); return { state: "closed" }; }
  await createAdminClient().from("student_attempts").update({ last_seen_at: new Date().toISOString() }).eq("id", s.attempt.id);
  return { state: "ok" };
}
