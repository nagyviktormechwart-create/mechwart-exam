import { emptyQuestion, type QuestionInput } from "@/lib/exam/question-model";
import type { ParsedQuestion } from "./docx";

/** DOCX-parser eredmény → szerkesztő-modell. A hiányzó helyes válasz érvénytelen kérdést ad,
 *  így az előnézet nem engedi az importot, amíg a tanár nem jelöli meg. */
export function fromParsedDocx(q: ParsedQuestion, defaultPoints: number): QuestionInput {
  const base = emptyQuestion(q.type);
  if (q.type === "essay") return { ...base, body: q.body, points: q.points ?? defaultPoints, options: [] };
  return {
    ...base, body: q.body, points: q.points ?? defaultPoints,
    options: q.options.map((o) => o.label),
    correct: q.options.flatMap((o, i) => (o.correct ? [i] : [])),
  };
}
