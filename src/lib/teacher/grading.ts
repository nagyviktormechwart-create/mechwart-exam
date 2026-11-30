import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { GradeThreshold } from "@/lib/validation/exam";

type Sb = Awaited<ReturnType<typeof createClient>>;
export const MANUAL_TYPES = ["essay", "code"] as const;
export const FINISHED_STATUSES = ["submitted", "expired", "closed_manually"];

export interface GradeItem {
  key: string; attemptId: string; questionId: string; studentName: string; questionNo: number; questionBody: string;
  type: "essay" | "code"; max: number; answer: string; points: number | null; comment: string;
}
export interface GradingData {
  exam: { id: string; title: string }; manualQuestions: { id: string; no: number; body: string; max: number }[]; items: GradeItem[]; finishedCount: number;
}

/** A kézzel javítandó (kifejtős, kódos) válaszok sora. Üresen hagyott válasz nem kerül a sorba (automatikus 0 pont). */
export async function loadGrading(supabase: Sb, examId: string): Promise<GradingData | null> {
  const { data: exam } = await supabase.from("exams").select("id,title").eq("id", examId).maybeSingle();
  if (!exam) return null;
  const { data: qs } = await supabase.from("questions").select("id,position,type,body,points").eq("exam_id", examId).order("position");
  const all = (qs ?? []) as { id: string; position: number; type: string; body: string; points: number }[];
  const manual = all.map((q, i) => ({ ...q, no: i + 1 })).filter((q) => (MANUAL_TYPES as readonly string[]).includes(q.type));
  const { data: at } = await supabase.from("student_attempts").select("id,student_name").eq("exam_id", examId).in("status", FINISHED_STATUSES).order("student_name");
  const attempts = (at ?? []) as { id: string; student_name: string }[];
  const base = { exam: exam as { id: string; title: string }, finishedCount: attempts.length, manualQuestions: manual.map((q) => ({ id: q.id, no: q.no, body: q.body, max: Number(q.points) })) };
  if (!manual.length || !attempts.length) return { ...base, items: [] };

  const aIds = attempts.map((a) => a.id), qIds = manual.map((q) => q.id);
  const { data: ans } = await supabase.from("student_answers").select("attempt_id,question_id,answer").in("attempt_id", aIds).in("question_id", qIds);
  const { data: recs } = await supabase.from("grading_records").select("attempt_id,question_id,points,is_manual,teacher_comment").in("attempt_id", aIds).in("question_id", qIds);
  const answer = new Map(((ans ?? []) as { attempt_id: string; question_id: string; answer: unknown }[]).map((a) => [`${a.attempt_id}:${a.question_id}`, a.answer]));
  const record = new Map(((recs ?? []) as { attempt_id: string; question_id: string; points: number; is_manual: boolean; teacher_comment: string | null }[]).map((r) => [`${r.attempt_id}:${r.question_id}`, r]));

  const items: GradeItem[] = [];
  for (const q of manual) for (const a of attempts) {
    const k = `${a.id}:${q.id}`; const raw = answer.get(k);
    if (typeof raw !== "string" || raw.trim() === "") continue;
    const rec = record.get(k);
    items.push({ key: k, attemptId: a.id, questionId: q.id, studentName: a.student_name, questionNo: q.no, questionBody: q.body, type: q.type as "essay" | "code", max: Number(q.points), answer: raw, points: rec?.is_manual ? Number(rec.points) : null, comment: rec?.teacher_comment ?? "" });
  }
  return { ...base, items };
}

export interface ResultRow {
  id: string; name: string; status: string; startedAt: string | null; submittedAt: string | null;
  autoPoints: number; manualPoints: number; complete: boolean; pendingManual: number;
}
export interface ResultsData { exam: { id: string; title: string; status: string; thresholds: GradeThreshold[] }; maxPoints: number; rows: ResultRow[]; inProgress: number }

export async function loadResults(supabase: Sb, examId: string): Promise<ResultsData | null> {
  const { data: exam } = await supabase.from("exams").select("id,title,status,grade_thresholds").eq("id", examId).maybeSingle();
  if (!exam) return null;
  const { data: qs } = await supabase.from("questions").select("id,type,points").eq("exam_id", examId);
  const questions = (qs ?? []) as { id: string; type: string; points: number }[];
  const manualIds = questions.filter((q) => (MANUAL_TYPES as readonly string[]).includes(q.type)).map((q) => q.id);
  const { data: at } = await supabase.from("student_attempts").select("id,student_name,status,started_at,submitted_at,auto_points,manual_points,grading_complete").eq("exam_id", examId).order("student_name");
  const attempts = (at ?? []) as { id: string; student_name: string; status: string; started_at: string | null; submitted_at: string | null; auto_points: number; manual_points: number; grading_complete: boolean }[];
  const finished = attempts.filter((a) => FINISHED_STATUSES.includes(a.status));
  const pending: Record<string, number> = {};
  if (finished.length && manualIds.length) {
    // hány kézi válasz vár még javításra (nem üres válasz, még nincs kézi rekord)
    const ids = finished.map((a) => a.id);
    const { data: ans } = await supabase.from("student_answers").select("attempt_id,question_id,answer").in("attempt_id", ids).in("question_id", manualIds);
    const { data: recs } = await supabase.from("grading_records").select("attempt_id,question_id,is_manual").in("attempt_id", ids).in("question_id", manualIds);
    const done = new Set(((recs ?? []) as { attempt_id: string; question_id: string; is_manual: boolean }[]).filter((r) => r.is_manual).map((r) => `${r.attempt_id}:${r.question_id}`));
    for (const a of (ans ?? []) as { attempt_id: string; question_id: string; answer: unknown }[])
      if (typeof a.answer === "string" && a.answer.trim() !== "" && !done.has(`${a.attempt_id}:${a.question_id}`)) pending[a.attempt_id] = (pending[a.attempt_id] ?? 0) + 1;
  }
  return {
    exam: { id: exam.id as string, title: exam.title as string, status: exam.status as string, thresholds: exam.grade_thresholds as GradeThreshold[] },
    maxPoints: questions.reduce((s, q) => s + Number(q.points), 0), inProgress: attempts.length - finished.length,
    rows: finished.map((a) => ({ id: a.id, name: a.student_name, status: a.status, startedAt: a.started_at, submittedAt: a.submitted_at, autoPoints: Number(a.auto_points), manualPoints: Number(a.manual_points), complete: a.grading_complete, pendingManual: pending[a.id] ?? 0 })),
  };
}
