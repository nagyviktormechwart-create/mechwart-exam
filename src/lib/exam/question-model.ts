import { z } from "zod";
import type { AnswerKey, QuestionType, ScoringConfig } from "./types";

export const QUESTION_TYPES = ["single", "multiple", "truefalse", "short", "numeric", "matching", "ordering", "essay", "code"] as const;
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: "Egy helyes válasz", multiple: "Több helyes válasz", truefalse: "Igaz / hamis", short: "Rövid szöveges válasz",
  numeric: "Numerikus válasz", matching: "Párosítás", ordering: "Sorrendbe rendezés", essay: "Kifejtős", code: "Programozási feladat",
};

const text = (max: number) => z.string().trim().min(1, "Töltsd ki az üres mezőket.").max(max, "Az egyik szöveg túl hosszú.");

export const questionInputSchema = z.object({
  type: z.enum(QUESTION_TYPES),
  body: z.string().trim().min(1, "Add meg a kérdés szövegét.").max(5000, "A kérdés szövege túl hosszú."),
  points: z.number().min(0).max(1000),
  difficulty: z.number().int().min(1).max(5).nullable(),
  tags: z.array(text(40)).max(20),
  explanation: z.string().max(5000).nullable(),
  note: z.string().max(2000).nullable(),
  imageAlt: z.string().max(300).nullable(),
  options: z.array(text(500)).max(10),
  correct: z.array(z.number().int().min(0)).max(10),
  boolValue: z.boolean().nullable(),
  accepted: z.array(text(500)).max(20),
  numeric: z.object({ value: z.number().finite(), tolerance: z.number().min(0), unit: z.string().trim().max(20).nullable(), checkUnit: z.boolean() }).nullable(),
  pairs: z.array(z.object({ left: text(300), right: text(300) })).max(10),
  scoring: z.object({ partial: z.boolean(), penalty: z.boolean(), caseSensitive: z.boolean() }),
}).superRefine((q, ctx) => {
  const bad = (message: string, path: string) => ctx.addIssue({ code: "custom", message, path: [path] });
  switch (q.type) {
    case "single": case "multiple": {
      if (q.options.length < 2) bad("Legalább 2 válaszlehetőség kell.", "options");
      if (q.correct.some((i) => i >= q.options.length) || new Set(q.correct).size !== q.correct.length) bad("Érvénytelen helyes válasz.", "correct");
      if (q.type === "single" && q.correct.length !== 1) bad("Pontosan egy helyes választ jelölj meg.", "correct");
      if (q.type === "multiple" && q.correct.length < 1) bad("Legalább egy helyes választ jelölj meg.", "correct");
      break;
    }
    case "truefalse": if (q.boolValue === null) bad("Add meg, hogy az állítás igaz vagy hamis.", "boolValue"); break;
    case "short": if (q.accepted.length < 1) bad("Legalább egy elfogadott válasz kell.", "accepted"); break;
    case "numeric": if (!q.numeric) bad("Add meg a helyes értéket.", "numeric"); break;
    case "matching": if (q.pairs.length < 2) bad("Legalább 2 pár kell.", "pairs"); break;
    case "ordering": if (q.options.length < 2) bad("Legalább 2 elem kell.", "options"); break;
  }
});
export type QuestionInput = z.infer<typeof questionInputSchema>;

export function emptyQuestion(type: QuestionType = "single"): QuestionInput {
  const opts = type === "single" || type === "multiple" ? ["", "", "", ""] : type === "ordering" ? ["", ""] : [];
  return {
    type, body: "", points: 1, difficulty: null, tags: [], explanation: null, note: null, imageAlt: null,
    options: opts, correct: [], boolValue: null, accepted: [], numeric: type === "numeric" ? { value: 0, tolerance: 0, unit: null, checkUnit: false } : null,
    pairs: type === "matching" ? [{ left: "", right: "" }, { left: "", right: "" }] : [], scoring: { partial: false, penalty: false, caseSensitive: false },
  };
}

export interface DbOption { id: string; position: number; label: string; side: "left" | "right" }
export interface DbQuestion {
  row: { type: QuestionType; body: string; points: number; difficulty: number | null; tags: string[]; explanation: string | null; note: string | null; image_alt: string | null; answer_key: AnswerKey; scoring: ScoringConfig & { partial: boolean; penalty: boolean; caseSensitive: boolean } };
  options: DbOption[];
}

/** A szerkesztő adataiból az adatbázis-sorok. A megoldókulcs közvetlenül a gradeQuestion() bemenete. */
export function toDbQuestion(input: QuestionInput, newId: () => string = () => crypto.randomUUID()): DbQuestion {
  const q = questionInputSchema.parse(input);
  const opt = (label: string, position: number, side: "left" | "right" = "left"): DbOption => ({ id: newId(), position, label, side });
  let options: DbOption[] = [];
  let key: AnswerKey;
  switch (q.type) {
    case "single": options = q.options.map((l, i) => opt(l, i)); key = { type: "single", correct: options[q.correct[0]].id }; break;
    case "multiple": options = q.options.map((l, i) => opt(l, i)); key = { type: "multiple", correct: q.correct.map((i) => options[i].id) }; break;
    case "truefalse": key = { type: "truefalse", correct: q.boolValue as boolean }; break;
    case "short": key = { type: "short", accepted: q.accepted }; break;
    case "numeric": key = { type: "numeric", value: q.numeric!.value, unit: q.numeric!.unit ?? undefined, checkUnit: q.numeric!.checkUnit }; break;
    case "matching": {
      const left = q.pairs.map((p, i) => opt(p.left, i, "left"));
      const right = q.pairs.map((p, i) => opt(p.right, i, "right"));
      options = [...left, ...right];
      key = { type: "matching", pairs: Object.fromEntries(left.map((l, i) => [l.id, right[i].id])) };
      break;
    }
    case "ordering": options = q.options.map((l, i) => opt(l, i)); key = { type: "ordering", order: options.map((o) => o.id) }; break;
    case "essay": key = { type: "essay" }; break;
    case "code": key = { type: "code" }; break;
  }
  return {
    row: {
      type: q.type, body: q.body, points: q.points, difficulty: q.difficulty, tags: q.tags, explanation: q.explanation, note: q.note, image_alt: q.imageAlt,
      answer_key: key, scoring: { ...q.scoring, tolerance: q.numeric?.tolerance ?? 0 },
    },
    options,
  };
}

/** Visszaalakítás szerkesztéshez (a tanár látja a kulcsot). */
export function fromDbQuestion(row: DbQuestion["row"], options: DbOption[]): QuestionInput {
  const base = emptyQuestion(row.type);
  const sorted = [...options].sort((a, b) => a.position - b.position);
  const left = sorted.filter((o) => o.side === "left");
  const k = row.answer_key;
  const out: QuestionInput = {
    ...base, body: row.body, points: Number(row.points), difficulty: row.difficulty, tags: row.tags ?? [], explanation: row.explanation, note: row.note, imageAlt: row.image_alt,
    scoring: { partial: !!row.scoring?.partial, penalty: !!row.scoring?.penalty, caseSensitive: !!row.scoring?.caseSensitive },
  };
  switch (k.type) {
    case "single": out.options = left.map((o) => o.label); out.correct = [left.findIndex((o) => o.id === k.correct)]; break;
    case "multiple": out.options = left.map((o) => o.label); out.correct = k.correct.map((id) => left.findIndex((o) => o.id === id)); break;
    case "truefalse": out.boolValue = k.correct; break;
    case "short": out.accepted = [...k.accepted]; break;
    case "numeric": out.numeric = { value: k.value, tolerance: row.scoring?.tolerance ?? 0, unit: k.unit ?? null, checkUnit: !!k.checkUnit }; break;
    case "matching": out.pairs = left.map((l) => ({ left: l.label, right: sorted.find((o) => o.id === k.pairs[l.id])?.label ?? "" })); break;
    case "ordering": out.options = left.map((o) => o.label); break;
  }
  return out;
}

/** Excel/CSV-import → szerkesztő-modell (az előnézeti képernyőn szerkeszthető). */
export function fromImported(q: import("@/lib/import/tabular").ImportedQuestion): QuestionInput {
  const base = emptyQuestion(q.type);
  return {
    ...base, body: q.body, points: q.points, difficulty: q.difficulty ?? null, tags: q.tags, explanation: q.explanation ?? null,
    options: q.options, correct: q.correct, boolValue: q.boolValue ?? null, accepted: q.accepted,
    numeric: q.numeric ? { value: q.numeric.value, tolerance: q.numeric.tolerance, unit: q.numeric.unit ?? null, checkUnit: !!q.numeric.unit } : base.numeric,
  };
}
