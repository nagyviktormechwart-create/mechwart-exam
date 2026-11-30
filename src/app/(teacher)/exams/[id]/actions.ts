"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/db/auth";
import { fromDbQuestion, questionInputSchema, toDbQuestion } from "@/lib/exam/question-model";
import type { OptionRow, QuestionRow } from "@/lib/db/types";

type Result = { error?: string; issues?: { path: string; message: string }[] };
const UUID = /^[0-9a-f-]{36}$/i;

/** Aktív/lezárt dolgozatnál nem szerkeszthető a kérdés: a már beadott válaszok az opció-azonosítókra hivatkoznak. */
async function editable(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], examId: string): Promise<string | null> {
  const { data } = await supabase.from("exams").select("status").eq("id", examId).maybeSingle();
  if (!data) return "A dolgozat nem található.";
  if (data.status === "active" || data.status === "closed") return "Aktív vagy lezárt dolgozat kérdései nem módosíthatók. Duplikáld a dolgozatot a szerkesztéshez.";
  return null;
}

async function writeOptions(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], questionId: string, options: ReturnType<typeof toDbQuestion>["options"]) {
  await supabase.from("question_options").delete().eq("question_id", questionId);
  if (options.length) {
    const { error } = await supabase.from("question_options").insert(options.map((o) => ({ ...o, question_id: questionId })));
    if (error) return error;
  }
  return null;
}

export async function saveQuestion(examId: string, questionId: string | null, raw: unknown): Promise<Result> {
  const { supabase } = await requireUser();
  if (!UUID.test(examId) || (questionId && !UUID.test(questionId))) return { error: "Érvénytelen azonosító." };
  const locked = await editable(supabase, examId);
  if (locked) return { error: locked };
  const parsed = questionInputSchema.safeParse(raw); // szerveroldali validáció
  if (!parsed.success) return { error: "A kérdés hibás.", issues: parsed.error.issues.map((i) => ({ path: String(i.path[0]), message: i.message })) };
  const db = toDbQuestion(parsed.data);

  let id = questionId;
  if (id) {
    const { error } = await supabase.from("questions").update(db.row).eq("id", id).eq("exam_id", examId);
    if (error) return { error: "A kérdés mentése nem sikerült." };
  } else {
    const { data: last } = await supabase.from("questions").select("position").eq("exam_id", examId).order("position", { ascending: false }).limit(1);
    const { data, error } = await supabase.from("questions").insert({ ...db.row, exam_id: examId, position: (last?.[0]?.position ?? -1) + 1 }).select("id").single();
    if (error || !data) return { error: "A kérdés mentése nem sikerült." };
    id = data.id as string;
  }
  if (await writeOptions(supabase, id, db.options)) return { error: "A válaszlehetőségek mentése nem sikerült." };
  revalidatePath(`/exams/${examId}`);
  return {};
}

export async function deleteQuestion(examId: string, questionId: string): Promise<Result> {
  const { supabase } = await requireUser();
  { const locked = await editable(supabase, examId); if (locked) return { error: locked }; }
  const { error } = await supabase.from("questions").delete().eq("id", questionId).eq("exam_id", examId);
  if (error) return { error: "A törlés nem sikerült." };
  revalidatePath(`/exams/${examId}`);
  return {};
}

export async function duplicateQuestion(examId: string, questionId: string): Promise<Result> {
  const { supabase } = await requireUser();
  { const locked = await editable(supabase, examId); if (locked) return { error: locked }; }
  const { data: q } = await supabase.from("questions").select("*").eq("id", questionId).eq("exam_id", examId).single();
  if (!q) return { error: "A kérdés nem található." };
  const { data: opts } = await supabase.from("question_options").select("*").eq("question_id", questionId);
  const db = toDbQuestion(fromDbQuestion(q as QuestionRow, (opts ?? []) as OptionRow[]));
  const { data: last } = await supabase.from("questions").select("position").eq("exam_id", examId).order("position", { ascending: false }).limit(1);
  const { data, error } = await supabase.from("questions").insert({ ...db.row, exam_id: examId, position: (last?.[0]?.position ?? -1) + 1 }).select("id").single();
  if (error || !data) return { error: "A duplikálás nem sikerült." };
  if (await writeOptions(supabase, data.id as string, db.options)) return { error: "A másolat válaszai nem mentődtek." };
  revalidatePath(`/exams/${examId}`);
  return {};
}

export async function moveQuestion(examId: string, questionId: string, dir: "up" | "down"): Promise<Result> {
  const { supabase } = await requireUser();
  { const locked = await editable(supabase, examId); if (locked) return { error: locked }; }
  const { data } = await supabase.from("questions").select("id, position").eq("exam_id", examId).order("position");
  const list = (data ?? []) as { id: string; position: number }[];
  const i = list.findIndex((q) => q.id === questionId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return {};
  const reordered = [...list]; [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
  for (let p = 0; p < reordered.length; p++) {
    if (reordered[p].position !== p || reordered[p].id !== list[p].id) {
      const { error } = await supabase.from("questions").update({ position: p }).eq("id", reordered[p].id);
      if (error) return { error: "Az átrendezés nem sikerült." };
    }
  }
  revalidatePath(`/exams/${examId}`);
  return {};
}
