import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { isExpired } from "@/lib/exam/timer";
import { gradeAttempt, type GradableQuestion } from "./grade-attempt";
import type { StudentAnswer } from "@/lib/exam/types";
import type { GradeThreshold } from "@/lib/validation/exam";

export interface PublicExam {
  id: string; title: string; subject: string | null; instructions: string | null; status: "draft" | "published" | "active" | "closed" | "archived";
  join_code: string; time_limit_minutes: number | null; opens_at: string | null; closes_at: string | null;
  shuffle_questions: boolean; shuffle_options: boolean; allow_back: boolean; allow_restart: boolean; allow_duplicate_names: boolean;
  auto_submit: boolean; require_fullscreen: boolean; results_visibility: "hidden" | "score" | "score_and_answers"; grade_thresholds: GradeThreshold[];
}
export interface Attempt {
  id: string; exam_id: string; student_name: string; session_token_hash: string; shuffle_seed: string;
  status: "waiting" | "working" | "submitted" | "expired" | "disconnected" | "closed_manually";
  started_at: string | null; deadline_at: string | null; submitted_at: string | null;
  auto_points: number; manual_points: number; grading_complete: boolean; rejoin_allowed?: boolean;
}
export const FINISHED = ["submitted", "expired", "closed_manually"] as const;
export const isFinished = (s: Attempt["status"]) => (FINISHED as readonly string[]).includes(s);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const cookieName = (code: string) => `es_${code}`;
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

/** true = engedélyezett. A közös iskolai IP miatt a határok bőkezűek; csak a tömeges próbálgatást fogják meg. */
export async function rateLimit(key: string, max: number, windowSec: number, consume = true): Promise<boolean> {
  const sb = createAdminClient();
  const now = Date.now();
  const { data } = await sb.from("rate_limits").select("hits, window_start").eq("key", key).maybeSingle();
  const fresh = !data || now - new Date(data.window_start).getTime() > windowSec * 1000;
  if (fresh) {
    if (consume) await sb.from("rate_limits").upsert({ key, hits: 1, window_start: new Date(now).toISOString() });
    return true;
  }
  if (data.hits >= max) return false;
  if (consume) await sb.from("rate_limits").update({ hits: data.hits + 1 }).eq("key", key);
  return true;
}

const EXAM_COLS = "id,title,subject,instructions,status,join_code,time_limit_minutes,opens_at,closes_at,shuffle_questions,shuffle_options,allow_back,allow_restart,allow_duplicate_names,auto_submit,require_fullscreen,results_visibility,grade_thresholds";
export async function findExam(code: string): Promise<PublicExam | null> {
  if (!/^[A-Z2-9]{6}$/.test(code)) return null;
  const { data } = await createAdminClient().from("exams").select(EXAM_COLS).eq("join_code", code).maybeSingle();
  return (data as PublicExam | null) ?? null;
}

/** Belépési engedély: közzétett (várakozás) vagy aktív dolgozat, a megadott időablakon belül. */
export function availability(exam: PublicExam, now = new Date()): "ok" | "not_open" | "closed" {
  if (exam.status === "closed" || exam.status === "archived" || exam.status === "draft") return "closed";
  if (exam.closes_at && now > new Date(exam.closes_at)) return "closed";
  if (exam.opens_at && now < new Date(exam.opens_at)) return "not_open";
  return "ok";
}

export async function createAttempt(exam: PublicExam, name: string): Promise<{ attemptId: string; token: string } | null> {
  const token = randomBytes(24).toString("base64url");
  const { data, error } = await createAdminClient().from("student_attempts")
    .insert({ exam_id: exam.id, student_name: name, session_token_hash: hashToken(token), status: "waiting" }).select("id").single();
  if (error || !data) return null;
  return { attemptId: data.id as string, token };
}

export async function setSessionCookie(code: string, attemptId: string, token: string) {
  (await cookies()).set(cookieName(code), `${attemptId}.${token}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12,
  });
}

export async function loadSession(code: string): Promise<{ exam: PublicExam; attempt: Attempt } | null> {
  const exam = await findExam(code);
  if (!exam) return null;
  const raw = (await cookies()).get(cookieName(code))?.value;
  const [id, token] = raw?.split(".") ?? [];
  if (!id || !token || !UUID.test(id)) return null;
  const { data } = await createAdminClient().from("student_attempts").select("*").eq("id", id).eq("exam_id", exam.id).maybeSingle();
  if (!data) return null;
  const a = Buffer.from((data as Attempt).session_token_hash), b = Buffer.from(hashToken(token));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { exam, attempt: data as Attempt };
}

export function pastDeadline(attempt: Attempt, now = new Date()): boolean {
  return attempt.deadline_at ? isExpired(new Date(attempt.deadline_at), now, 5_000) : false;
}

/** Javítás + lezárás. Idempotens: a már lezárt próbálkozáshoz nem nyúl. */
export async function finalizeAttempt(attempt: Attempt, status: "submitted" | "expired" | "closed_manually") {
  if (isFinished(attempt.status)) return;
  const sb = createAdminClient();
  const { data: qs } = await sb.from("questions").select("id,points,answer_key,scoring").eq("exam_id", attempt.exam_id);
  const { data: ans } = await sb.from("student_answers").select("question_id,answer").eq("attempt_id", attempt.id);
  const answers = Object.fromEntries(((ans ?? []) as { question_id: string; answer: StudentAnswer }[]).map((a) => [a.question_id, a.answer]));
  const g = gradeAttempt((qs ?? []) as GradableQuestion[], answers);
  const auto = g.perQuestion.filter((p) => !p.needsManual).map((p) => ({ attempt_id: attempt.id, question_id: p.question_id, points: p.points, is_manual: false }));
  if (auto.length) await sb.from("grading_records").upsert(auto, { onConflict: "attempt_id,question_id" });
  const at = status === "expired" && attempt.deadline_at ? attempt.deadline_at : new Date().toISOString();
  await sb.from("student_attempts")
    .update({ status, submitted_at: at, auto_points: g.autoPoints, grading_complete: !g.hasManual })
    .eq("id", attempt.id).in("status", ["waiting", "working"]);
}

export async function loadStudentData(attempt: Attempt) {
  const sb = createAdminClient();
  // kifejezetten csak a diáknak szánt oszlopok – a kulcs/pont/magyarázat nem is kerül lekérdezésre
  const { data: qs } = await sb.from("questions").select("id,position,type,body,image_alt").eq("exam_id", attempt.exam_id);
  const ids = ((qs ?? []) as { id: string }[]).map((q) => q.id);
  const { data: os } = ids.length ? await sb.from("question_options").select("id,question_id,position,label,side").in("question_id", ids) : { data: [] };
  const { data: ans } = await sb.from("student_answers").select("question_id,answer").eq("attempt_id", attempt.id);
  return { questions: (qs ?? []) as import("./present").RawQuestion[], options: (os ?? []) as import("./present").RawOption[], answers: Object.fromEntries(((ans ?? []) as { question_id: string; answer: unknown }[]).map((a) => [a.question_id, a.answer])) };
}

/** Tanár által engedélyezett újrabeléptetés: új tokent kap a meglévő próbálkozás (a régi gép munkamenete érvénytelen lesz). Egyszer használható. */
export async function reclaimAttempt(attemptId: string): Promise<string | null> {
  const token = randomBytes(24).toString("base64url");
  const { data } = await createAdminClient().from("student_attempts")
    .update({ session_token_hash: hashToken(token), rejoin_allowed: false, last_seen_at: new Date().toISOString() })
    .eq("id", attemptId).eq("rejoin_allowed", true).in("status", ["waiting", "working"]).select("id");
  return data && data.length ? token : null;
}
