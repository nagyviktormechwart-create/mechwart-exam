"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/db/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeAttempt, type Attempt } from "@/lib/student/server";
import { generateJoinCode } from "@/lib/exam/code";
import { fromDbQuestion, toDbQuestion } from "@/lib/exam/question-model";
import type { OptionRow, QuestionRow } from "@/lib/db/types";
import { EXAM_STATUSES, parseExamForm, toExamRow, type ExamStatus } from "@/lib/validation/exam";

export type FormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

function formError(issues: { path: PropertyKey[]; message: string }[]): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const i of issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { error: Object.values(fieldErrors)[0] ?? "Érvénytelen adatok.", fieldErrors };
}

export async function createExam(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const parsed = parseExamForm(fd);
  if (!parsed.success) return formError(parsed.error.issues);
  const { data, error } = await supabase.from("exams").insert({ ...toExamRow(parsed.data), owner_id: user.id }).select("id").single();
  if (error || !data) return { error: "A dolgozat mentése nem sikerült. Próbáld újra." };
  redirect(`/exams/${data.id}`);
}

export async function updateExam(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = parseExamForm(fd);
  if (!parsed.success) return formError(parsed.error.issues);
  const { error } = await supabase.from("exams").update(toExamRow(parsed.data)).eq("id", id);
  if (error) return { error: "A módosítások mentése nem sikerült." };
  revalidatePath(`/exams/${id}`);
  redirect(`/exams/${id}`);
}

const ALLOWED: Record<ExamStatus, ExamStatus[]> = {
  draft: ["published", "archived"], published: ["active", "draft", "archived"], active: ["closed"], closed: ["active", "archived"], archived: ["draft"],
};

export async function setExamStatus(id: string, next: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  if (!(EXAM_STATUSES as readonly string[]).includes(next)) return { error: "Ismeretlen állapot." };
  const { data: exam } = await supabase.from("exams").select("status, join_code").eq("id", id).single();
  if (!exam) return { error: "A dolgozat nem található." };
  if (!ALLOWED[exam.status as ExamStatus].includes(next as ExamStatus)) return { error: "Ez az állapotváltás most nem engedélyezett." };

  const patch: Record<string, unknown> = { status: next };
  if (next === "published" || next === "active") {
    const { count } = await supabase.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", id);
    if (!count) return { error: "Adj hozzá legalább egy kérdést a közzététel előtt." };
    if (!exam.join_code) {
      for (let i = 0; i < 8; i++) {
        const code = generateJoinCode();
        const { error } = await supabase.from("exams").update({ ...patch, join_code: code }).eq("id", id);
        if (!error) { revalidatePath(`/exams/${id}`); return {}; }
        if (error.code !== "23505") return { error: "Az állapot módosítása nem sikerült." }; // csak kód-ütközésnél próbáljuk újra
      }
      return { error: "Nem sikerült egyedi belépési kódot generálni. Próbáld újra." };
    }
  }
  const { error } = await supabase.from("exams").update(patch).eq("id", id);
  if (error) return { error: "Az állapot módosítása nem sikerült." };
  if (next === "closed" || next === "archived") {
    // a tulajdonjogot az RLS-es lekérdezés már igazolta; a nyitott dolgozatok azonnali lezárása és javítása
    const { data: open } = await createAdminClient().from("student_attempts").select("*").eq("exam_id", id).in("status", ["waiting", "working"]);
    for (const a of (open ?? []) as Attempt[]) await finalizeAttempt(a, "closed_manually");
  }
  revalidatePath(`/exams/${id}`); revalidatePath("/exams");
  return {};
}

export async function duplicateExam(id: string): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const { data: src } = await supabase.from("exams").select("*").eq("id", id).single();
  if (!src) return { error: "A dolgozat nem található." };
  const rest: Record<string, unknown> = { ...src };
  for (const k of ["id", "owner_id", "created_at", "updated_at", "join_code", "status"]) delete rest[k];
  const { data: copy, error } = await supabase.from("exams").insert({ ...rest, title: `${src.title} (másolat)`.slice(0, 200), owner_id: user.id, status: "draft", join_code: null }).select("id").single();
  if (error || !copy) return { error: "A duplikálás nem sikerült." };

  const { data: qs } = await supabase.from("questions").select("*").eq("exam_id", id).order("position");
  const questions = (qs ?? []) as QuestionRow[];
  const { data: opts } = questions.length ? await supabase.from("question_options").select("*").in("question_id", questions.map((q) => q.id)) : { data: [] };
  const options = (opts ?? []) as OptionRow[];
  for (const q of questions) {
    // a kulcs az opció-azonosítókra hivatkozik, ezért új azonosítókkal építjük újra
    const db = toDbQuestion(fromDbQuestion(q, options.filter((o) => o.question_id === q.id)));
    const { data: nq, error: qe } = await supabase.from("questions").insert({ ...db.row, exam_id: copy.id, position: q.position }).select("id").single();
    if (qe || !nq) return { error: "A kérdések másolása közben hiba történt; a másolat hiányos lehet." };
    if (db.options.length) await supabase.from("question_options").insert(db.options.map((o) => ({ ...o, question_id: nq.id })));
  }
  revalidatePath("/exams");
  redirect(`/exams/${copy.id}`);
}

export async function deleteExam(id: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("exams").delete().eq("id", id);
  if (error) return { error: "A törlés nem sikerült." };
  revalidatePath("/exams");
  redirect("/exams");
}
