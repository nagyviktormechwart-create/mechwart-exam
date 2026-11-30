import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeAttempt, pastDeadline, type Attempt } from "@/lib/student/server";
import type { createClient } from "@/lib/supabase/server";

export interface LiveAttempt {
  id: string; student_name: string; status: string; created_at: string; started_at: string | null; deadline_at: string | null; submitted_at: string | null;
  last_saved_at: string | null; last_seen_at: string | null; focus_losses: number; fullscreen_exits: number; rejoin_allowed: boolean;
  auto_points: number; grading_complete: boolean; answered: number;
}
export interface LiveData {
  exam: { id: string; title: string; status: string; join_code: string | null; time_limit_minutes: number | null };
  attempts: LiveAttempt[]; totalQuestions: number; serverNow: string;
}
type Sb = Awaited<ReturnType<typeof createClient>>;

/** Betöltés a tanár jogosultságával (RLS). A lejárt vagy lezárt dolgozatok nyitott próbálkozásait itt zárjuk le (nincs háttérfeladat). */
export async function loadLive(supabase: Sb, examId: string): Promise<LiveData | null> {
  const { data: exam } = await supabase.from("exams").select("id,title,status,join_code,time_limit_minutes").eq("id", examId).maybeSingle();
  if (!exam) return null; // nem létezik, vagy nem a tanáré (RLS)

  const admin = createAdminClient();
  const { data: open } = await admin.from("student_attempts").select("*").eq("exam_id", examId).in("status", ["waiting", "working"]);
  for (const a of (open ?? []) as Attempt[]) {
    if (exam.status === "closed" || exam.status === "archived") await finalizeAttempt(a, "closed_manually");
    else if (a.status === "working" && pastDeadline(a)) await finalizeAttempt(a, "expired");
  }

  const { data: rows } = await supabase.from("student_attempts")
    .select("id,student_name,status,created_at,started_at,deadline_at,submitted_at,last_saved_at,last_seen_at,focus_losses,fullscreen_exits,rejoin_allowed,auto_points,grading_complete")
    .eq("exam_id", examId).order("created_at", { ascending: true });
  const attempts = (rows ?? []) as Omit<LiveAttempt, "answered">[];
  const counts: Record<string, number> = {};
  if (attempts.length) {
    const { data: ans } = await supabase.from("student_answers").select("attempt_id").in("attempt_id", attempts.map((a) => a.id)).not("answer", "is", null);
    for (const r of (ans ?? []) as { attempt_id: string }[]) counts[r.attempt_id] = (counts[r.attempt_id] ?? 0) + 1;
  }
  const { count } = await supabase.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", examId);
  return {
    exam, totalQuestions: count ?? 0, serverNow: new Date().toISOString(),
    attempts: attempts.map((a) => ({ ...a, auto_points: Number(a.auto_points), answered: counts[a.id] ?? 0 })),
  };
}

/** A próbálkozás a megadott dolgozathoz tartozik-e (a hívó tanár tulajdonjogát a hívó előtte ellenőrizte). */
export async function loadAttemptOf(examId: string, attemptId: string): Promise<Attempt | null> {
  const { data } = await createAdminClient().from("student_attempts").select("*").eq("id", attemptId).eq("exam_id", examId).maybeSingle();
  return (data as Attempt | null) ?? null;
}
