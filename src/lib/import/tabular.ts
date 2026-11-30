import ExcelJS from "exceljs";
import Papa from "papaparse";
import { z } from "zod";
import { parseNumber } from "@/lib/exam/normalize";

export type ImportType = "single" | "multiple" | "truefalse" | "short" | "numeric" | "essay" | "code";
export interface ImportedQuestion {
  type: ImportType; body: string; options: string[];
  correct: number[]; accepted: string[]; boolValue?: boolean;
  numeric?: { value: number; tolerance: number; unit?: string };
  points: number; difficulty?: number; tags: string[]; explanation?: string;
}
export interface RowError { row: number; message: string }
export interface TabularResult { questions: ImportedQuestion[]; errors: RowError[]; totalRows: number }

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 1000;
export const DEFAULT_POINTS = 1;
const OPTION_COLS = "abcdefghij".split("").map((l) => `option_${l}`);
export const TEMPLATE_HEADERS = ["type", "question", ...OPTION_COLS.slice(0, 6), "correct", "points", "difficulty", "tags", "explanation", "tolerance", "unit"];

const TYPE_ALIASES: Record<string, ImportType> = {
  single: "single", egy: "single", egyvalasz: "single", feleletvalasztos: "single",
  multiple: "multiple", tobb: "multiple", tobbvalasz: "multiple",
  truefalse: "truefalse", "true/false": "truefalse", igazhamis: "truefalse", "igaz/hamis": "truefalse",
  short: "short", rovid: "short", roviddszoveges: "short",
  numeric: "numeric", numerikus: "numeric", szam: "numeric",
  essay: "essay", esszé: "essay", esszei: "essay", kifejtos: "essay", "kifejtős": "essay",
  code: "code", kod: "code", "kód": "code", programozas: "code",
};
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s_-]+/g, "");
const aliasMap = new Map(Object.entries(TYPE_ALIASES).map(([k, v]) => [fold(k), v]));

function truthy(v: string): boolean | null {
  const t = fold(v);
  if (["true", "igaz", "i", "1", "yes", "igen"].includes(t)) return true;
  if (["false", "hamis", "h", "0", "no", "nem"].includes(t)) return false;
  return null;
}

const rowSchema = z.object({
  type: z.string().min(1, "Hiányzik a kérdéstípus (type)."),
  question: z.string().min(1, "Hiányzik a kérdés szövege (question).").max(5000, "A kérdés túl hosszú."),
});

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v && v.result !== undefined) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
    return "";
  }
  return String(v).trim();
}

export function convertRows(rows: Record<string, string>[]): TabularResult {
  const questions: ImportedQuestion[] = [];
  const errors: RowError[] = [];
  rows.forEach((raw, i) => {
    const row = i + 2; // fejléc = 1. sor
    const r: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) r[fold(k)] = (v ?? "").toString().trim();
    const get = (k: string) => r[fold(k)] ?? "";
    if (Object.values(r).every((v) => !v)) return; // üres sor
    const base = rowSchema.safeParse({ type: get("type"), question: get("question") });
    if (!base.success) { errors.push({ row, message: base.error.issues[0].message }); return; }
    const type = aliasMap.get(fold(get("type")));
    if (!type) { errors.push({ row, message: `Ismeretlen kérdéstípus: „${get("type")}”.` }); return; }

    const options = OPTION_COLS.map((c) => get(c)).filter(Boolean);
    const optLetters = OPTION_COLS.map((c, idx) => (get(c) ? idx : -1)).filter((x) => x >= 0);
    const points = get("points") ? parseNumber(get("points")) : DEFAULT_POINTS;
    if (points === null || points < 0 || points > 1000) { errors.push({ row, message: "Érvénytelen pontszám (points)." }); return; }
    const diffRaw = get("difficulty");
    const difficulty = diffRaw ? parseNumber(diffRaw) : null;
    if (diffRaw && (difficulty === null || !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5)) { errors.push({ row, message: "A nehézség 1 és 5 közötti egész szám lehet." }); return; }

    const q: ImportedQuestion = {
      type, body: base.data.question, options, correct: [], accepted: [], points,
      difficulty: difficulty ?? undefined, tags: get("tags").split(/[,;]/).map((t) => t.trim()).filter(Boolean),
      explanation: get("explanation") || undefined,
    };
    const correct = get("correct");

    if (type === "single" || type === "multiple") {
      if (options.length < 2) { errors.push({ row, message: "Legalább 2 válaszlehetőség kell." }); return; }
      const letters = correct.toUpperCase().split(/[,;\s]+/).filter(Boolean);
      if (letters.length === 0) { errors.push({ row, message: "Hiányzik a helyes válasz (correct)." }); return; }
      const idxs: number[] = [];
      for (const l of letters) {
        const idx = l.length === 1 ? l.charCodeAt(0) - 65 : -1;
        if (idx < 0 || idx >= OPTION_COLS.length || !optLetters.includes(idx)) { errors.push({ row, message: `A(z) „${l}” nem létező válaszlehetőségre mutat.` }); return; }
        idxs.push(idx);
      }
      if (type === "single" && idxs.length !== 1) { errors.push({ row, message: "Egyválaszos kérdésnél pontosan egy helyes válasz adható meg." }); return; }
      // az eredeti betűk helyett a szűrt (üres oszlop nélküli) listán belüli index kell
      q.correct = idxs.map((ix) => optLetters.indexOf(ix));
    } else if (type === "truefalse") {
      const b = truthy(correct);
      if (b === null) { errors.push({ row, message: "Igaz/hamis kérdésnél a correct értéke: true/false vagy igaz/hamis." }); return; }
      q.boolValue = b;
    } else if (type === "short") {
      q.accepted = correct.split("|").map((s) => s.trim()).filter(Boolean);
      if (q.accepted.length === 0) { errors.push({ row, message: "Rövid válasznál legalább egy elfogadott válasz kell (több: | jellel elválasztva)." }); return; }
    } else if (type === "numeric") {
      const value = parseNumber(correct);
      const tol = get("tolerance") ? parseNumber(get("tolerance")) : 0;
      if (value === null) { errors.push({ row, message: "Numerikus kérdésnél a correct értéke szám kell legyen." }); return; }
      if (tol === null || tol < 0) { errors.push({ row, message: "Érvénytelen tolerancia." }); return; }
      q.numeric = { value, tolerance: tol, unit: get("unit") || undefined };
    }
    questions.push(q);
  });
  return { questions, errors, totalRows: rows.length };
}

function detectDuplicates(res: TabularResult): TabularResult {
  const seen = new Map<string, number>();
  res.questions.forEach((q, i) => {
    const key = q.body.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) res.errors.push({ row: i + 2, message: `Figyelmeztetés: ismétlődő kérdés (egyezik a ${seen.get(key)! + 2}. sorral).` });
    else seen.set(key, i);
  });
  return res;
}

export async function parseCsv(input: string | Uint8Array): Promise<TabularResult> {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input).length : input.length;
  if (bytes > MAX_FILE_BYTES) throw new Error("A fájl túl nagy (max 5 MB).");
  const text = typeof input === "string" ? input : new TextDecoder("utf-8").decode(input);
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: "greedy", delimitersToGuess: [",", ";", "\t"] });
  if (parsed.data.length > MAX_ROWS) throw new Error(`Túl sok sor (max ${MAX_ROWS}).`);
  if (!parsed.meta.fields?.some((f) => fold(f) === "question")) throw new Error("Hiányzik a „question” fejlécoszlop – töltsd le a sablont.");
  return detectDuplicates(convertRows(parsed.data));
}

export async function parseXlsx(buf: ArrayBuffer): Promise<TabularResult> {
  if (buf.byteLength > MAX_FILE_BYTES) throw new Error("A fájl túl nagy (max 5 MB).");
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new Error("Nem érvényes XLSX fájl."); }
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("Az XLSX nem tartalmaz munkalapot.");
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: false }, (c, col) => { headers[col] = cellText(c.value); });
  if (!headers.some((h) => h && fold(h) === "question")) throw new Error("Hiányzik a „question” fejlécoszlop – töltsd le a sablont.");
  if (ws.rowCount - 1 > MAX_ROWS) throw new Error(`Túl sok sor (max ${MAX_ROWS}).`);
  const rows: Record<string, string>[] = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const o: Record<string, string> = {};
    headers.forEach((h, col) => { if (h) o[h] = cellText(row.getCell(col).value); });
    rows.push(o);
  });
  return detectDuplicates(convertRows(rows));
}

export async function buildTemplateXlsx(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Kérdések");
  ws.addRow(TEMPLATE_HEADERS);
  const ex = (o: Partial<Record<string, string | number>>) => ws.addRow(TEMPLATE_HEADERS.map((h) => o[h] ?? ""));
  ex({ type: "single", question: "Mi a CPU feladata?", option_a: "Feldolgozás", option_b: "Tárolás", option_c: "Nyomtatás", option_d: "Hálózat", correct: "A", points: 2 });
  ex({ type: "multiple", question: "Melyek operációs rendszerek?", option_a: "Windows", option_b: "HTML", option_c: "Linux", option_d: "CSS", correct: "A,C", points: 3 });
  ex({ type: "truefalse", question: "A RAM illékony memória.", correct: "igaz", points: 1 });
  ex({ type: "short", question: "Mit jelent a RAM?", correct: "Random Access Memory|véletlen elérésű memória", points: 2 });
  ex({ type: "numeric", question: "Hány bit egy bájt?", correct: "8", tolerance: 0, unit: "bit", points: 1 });
  ex({ type: "essay", question: "Magyarázd el a processzor működését!", points: 5 });
  ex({ type: "code", question: "Írj egy C++ ciklust!", points: 5 });
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = i === 1 ? 50 : 18; });
  const help = wb.addWorksheet("Útmutató");
  [
    ["type", "single | multiple | truefalse | short | numeric | essay | code (magyar nevek is jók: egy, több, igaz/hamis, rövid, numerikus, kifejtős, kód)"],
    ["correct", "single/multiple: betű(k), pl. A vagy A,C • truefalse: igaz/hamis • short: elfogadott válaszok | jellel • numeric: szám"],
    ["points", "pontszám (üresen: 1)"], ["difficulty", "1–5, opcionális"], ["tags", "vesszővel elválasztva"],
  ].forEach((r) => help.addRow(r));
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
