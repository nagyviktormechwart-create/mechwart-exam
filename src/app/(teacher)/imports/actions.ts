"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/db/auth";
import { parseDocx } from "@/lib/import/docx";
import { parseCsv, parseXlsx, type RowError } from "@/lib/import/tabular";
import { fromParsedDocx } from "@/lib/import/to-input";
import { fromImported, questionInputSchema, toDbQuestion, type QuestionInput } from "@/lib/exam/question-model";

const IMPORT_MAX_BYTES = 3.5 * 1024 * 1024;

export interface PreviewItem { key: string; input: QuestionInput; warnings: string[] }
export type PreviewState = { error?: string; fileName?: string; items?: PreviewItem[]; rowErrors?: RowError[]; docWarnings?: string[]; examId?: string } | undefined;

export async function importPreview(_: PreviewState, fd: FormData): Promise<PreviewState> {
  await requireUser();
  const file = fd.get("file");
  const examId = String(fd.get("examId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(examId)) return { error: "Válaszd ki, melyik dolgozatba importálsz." };
  if (!(file instanceof File) || file.size === 0) return { error: "Válassz ki egy fájlt." };
  if (file.size > IMPORT_MAX_BYTES) return { error: "A fájl túl nagy (legfeljebb 3,5 MB)." };
  const defaultPoints = Math.min(1000, Math.max(0, Number(String(fd.get("defaultPoints") ?? "1").replace(",", ".")) || 1));
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();

  try {
    if (name.endsWith(".docx")) {
      const r = await parseDocx(buf, { maxBytes: IMPORT_MAX_BYTES });
      const items = r.questions.map((q, i) => ({ key: `d${i}`, input: fromParsedDocx(q, defaultPoints), warnings: q.warnings }));
      return { fileName: file.name, examId, items, docWarnings: r.warnings };
    }
    const r = name.endsWith(".xlsx") ? await parseXlsx(buf) : name.endsWith(".csv") ? await parseCsv(new Uint8Array(buf)) : null;
    if (!r) return { error: "Nem támogatott fájlformátum. Használj .xlsx, .csv vagy .docx fájlt." };
    const items = r.questions.map((q, i) => ({ key: `t${i}`, input: fromImported(q), warnings: [] as string[] }));
    return { fileName: file.name, examId, items, rowErrors: r.errors };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "A fájl feldolgozása nem sikerült." }; // csak a saját, felhasználóbarát hibaüzeneteinket dobjuk
  }
}

export async function commitImport(examId: string, raw: unknown): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(examId)) return { error: "Érvénytelen dolgozat." };
  if (!Array.isArray(raw) || raw.length === 0) return { error: "Nincs importálandó kérdés." };
  if (raw.length > 1000) return { error: "Egyszerre legfeljebb 1000 kérdés importálható." };

  const { data: exam } = await supabase.from("exams").select("status").eq("id", examId).maybeSingle();
  if (!exam) return { error: "A dolgozat nem található." };
  if (exam.status === "active" || exam.status === "closed") return { error: "Aktív vagy lezárt dolgozatba nem importálhatsz." };

  const parsed = raw.map((r) => questionInputSchema.safeParse(r)); // újraellenőrzés szerveren
  const badIdx = parsed.findIndex((p) => !p.success);
  if (badIdx >= 0) return { error: `A(z) ${badIdx + 1}. kérdés hibás, javítsd az importálás előtt.` };
  const dbs = parsed.map((p) => toDbQuestion((p as { data: QuestionInput }).data));

  const { data: last } = await supabase.from("questions").select("position").eq("exam_id", examId).order("position", { ascending: false }).limit(1);
  const start = (last?.[0]?.position ?? -1) + 1;
  const { data: inserted, error } = await supabase.from("questions")
    .insert(dbs.map((d, i) => ({ ...d.row, exam_id: examId, position: start + i }))).select("id, position");
  if (error || !inserted) return { error: "Az importálás nem sikerült, nem került be kérdés." };

  const byPos = new Map((inserted as { id: string; position: number }[]).map((r) => [r.position, r.id]));
  const optionRows = dbs.flatMap((d, i) => d.options.map((o) => ({ ...o, question_id: byPos.get(start + i) })));
  if (optionRows.length) {
    const { error: oe } = await supabase.from("question_options").insert(optionRows);
    if (oe) {
      // félig kész import ne maradjon: a most beszúrt kérdéseket töröljük
      await supabase.from("questions").delete().in("id", [...byPos.values()]);
      return { error: "A válaszlehetőségek mentése nem sikerült, az import visszavonva." };
    }
  }
  revalidatePath(`/exams/${examId}`);
  redirect(`/exams/${examId}`);
}
