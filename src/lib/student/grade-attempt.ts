import { gradeQuestion } from "@/lib/exam/scoring";
import { isAnswered } from "./answers";
import type { AnswerKey, ScoringConfig, StudentAnswer } from "@/lib/exam/types";

export interface GradableQuestion { id: string; points: number; answer_key: AnswerKey; scoring: ScoringConfig }
export interface AttemptGrade {
  perQuestion: { question_id: string; points: number; max: number; needsManual: boolean }[];
  autoPoints: number; maxPoints: number; hasManual: boolean;
}

/** Egyetlen helyen számolt javítás (nincs duplikált pontozási logika). */
export function gradeAttempt(questions: GradableQuestion[], answers: Record<string, StudentAnswer>): AttemptGrade {
  const perQuestion = questions.map((q) => {
    const r = gradeQuestion(q.answer_key, answers[q.id], Number(q.points), q.scoring ?? {});
    // üresen hagyott kifejtős/kódos kérdés: 0 pont, a tanárnak nem kell kézzel javítania
    if (r.needsManual && !isAnswered(q.answer_key.type, answers[q.id])) return { question_id: q.id, points: 0, max: r.max, needsManual: false };
    return { question_id: q.id, points: r.points, max: r.max, needsManual: r.needsManual };
  });
  return {
    perQuestion,
    autoPoints: Math.round(perQuestion.filter((p) => !p.needsManual).reduce((s, p) => s + p.points, 0) * 100) / 100,
    maxPoints: perQuestion.reduce((s, p) => s + p.max, 0),
    hasManual: perQuestion.some((p) => p.needsManual),
  };
}
