"use server";
import { requireUser } from "@/lib/db/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeAttempt, isFinished } from "@/lib/student/server";
import { loadAttemptOf, loadLive, type LiveData } from "@/lib/teacher/live";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type R = { error?: string };

async function owned(examId: string, attemptId?: string) {
  const { supabase } = await requireUser();
  if (!UUID.test(examId) || (attemptId && !UUID.test(attemptId))) return null;
  const { data } = await supabase.from("exams").select("id").eq("id", examId).maybeSingle(); // RLS: csak a saját dolgozat
  return data ? supabase : null;
}

export async function fetchLive(examId: string): Promise<LiveData | null> {
  const sb = await owned(examId);
  return sb ? loadLive(sb, examId) : null;
}

export async function closeAttempt(examId: string, attemptId: string): Promise<R> {
  if (!(await owned(examId, attemptId))) return { error: "Nincs jogosultság." };
  const a = await loadAttemptOf(examId, attemptId);
  if (!a) return { error: "A próbálkozás nem található." };
  if (isFinished(a.status)) return { error: "Ez a dolgozat már le van zárva." };
  await finalizeAttempt(a, "closed_manually");
  return {};
}

export async function setRejoin(examId: string, attemptId: string, allow: boolean): Promise<R> {
  if (!(await owned(examId, attemptId))) return { error: "Nincs jogosultság." };
  const a = await loadAttemptOf(examId, attemptId);
  if (!a) return { error: "A próbálkozás nem található." };
  if (a.status !== "working" && a.status !== "waiting") return { error: "Csak a még folyamatban lévő dolgozatnál engedélyezhető az újrabeléptetés." };
  const { error } = await createAdminClient().from("student_attempts").update({ rejoin_allowed: allow }).eq("id", attemptId).eq("exam_id", examId);
  return error ? { error: "A módosítás nem sikerült." } : {};
}

export async function fetchEvents(examId: string, attemptId: string): Promise<{ kind: string; at: string }[]> {
  if (!(await owned(examId, attemptId))) return [];
  const a = await loadAttemptOf(examId, attemptId);
  if (!a) return [];
  const { data } = await createAdminClient().from("exam_events").select("kind,at").eq("attempt_id", attemptId).order("at", { ascending: false }).limit(60);
  return (data ?? []) as { kind: string; at: string }[];
}
