"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/db/auth";
import { roundPoints, summarizeGrading } from "@/lib/exam/results";
import { FINISHED_STATUSES, MANUAL_TYPES } from "@/lib/teacher/grading";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kézi pont mentése. Minden írás a tanár saját jogosultságával (RLS) történik, így idegen dolgozathoz nem fér hozzá. */
export async function saveGrade(examId: string, attemptId: string, questionId: string, points: number, comment: string | null): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  if (![examId, attemptId, questionId].every((x) => UUID.test(x))) return { error: "Érvénytelen azonosító." };
  if (typeof points !== "number" || !Number.isFinite(points) || points < 0) return { error: "Érvénytelen pontszám." };

  const { data: q } = await supabase.from("questions").select("id,type,points").eq("id", questionId).eq("exam_id", examId).maybeSingle();
  if (!q || !(MANUAL_TYPES as readonly string[]).includes(q.type as string)) return { error: "Ez a kérdés nem javítható kézzel." };
  if (points > Number(q.points)) return { error: `A pontszám legfeljebb ${q.points} lehet.` };
  const { data: a } = await supabase.from("student_attempts").select("id,status").eq("id", attemptId).eq("exam_id", examId).maybeSingle();
  if (!a) return { error: "A próbálkozás nem található." };
  if (!FINISHED_STATUSES.includes(a.status as string)) return { error: "A dolgozat még folyamatban van, nem javítható." };

  const { error } = await supabase.from("grading_records").upsert(
    { attempt_id: attemptId, question_id: questionId, points: roundPoints(points), is_manual: true, teacher_comment: comment?.trim().slice(0, 2000) || null, graded_at: new Date().toISOString() },
    { onConflict: "attempt_id,question_id" });
  if (error) return { error: "A mentés nem sikerült." };

  // a dolgozat összpontszámának újraszámolása az összes rekordból
  const { data: recs } = await supabase.from("grading_records").select("question_id,points,is_manual").eq("attempt_id", attemptId);
  const { data: qs } = await supabase.from("questions").select("id,type").eq("exam_id", examId);
  const manualIds = ((qs ?? []) as { id: string; type: string }[]).filter((x) => (MANUAL_TYPES as readonly string[]).includes(x.type)).map((x) => x.id);
  const s = summarizeGrading((recs ?? []) as { question_id: string; points: number; is_manual: boolean }[], manualIds);
  const { error: ue } = await supabase.from("student_attempts").update({ auto_points: s.autoPoints, manual_points: s.manualPoints, grading_complete: s.complete }).eq("id", attemptId);
  if (ue) return { error: "A pontszám frissítése nem sikerült." };
  revalidatePath(`/exams/${examId}/results`);
  return {};
}
