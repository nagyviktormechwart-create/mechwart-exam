export type QuestionType =
  | "single" | "multiple" | "truefalse" | "short" | "numeric"
  | "matching" | "ordering" | "essay" | "code";

export const AUTO_GRADED: ReadonlySet<QuestionType> = new Set([
  "single", "multiple", "truefalse", "short", "numeric", "matching", "ordering",
]);

export interface ScoringConfig {
  partial?: boolean;        // részpontozás
  penalty?: boolean;        // helytelen jelölés levonása (multiple)
  caseSensitive?: boolean;  // short
  tolerance?: number;       // numeric (abszolút)
}

export type AnswerKey =
  | { type: "single"; correct: string }
  | { type: "multiple"; correct: readonly string[] }
  | { type: "truefalse"; correct: boolean }
  | { type: "short"; accepted: readonly string[] }
  | { type: "numeric"; value: number; unit?: string; checkUnit?: boolean }
  | { type: "matching"; pairs: Readonly<Record<string, string>> }
  | { type: "ordering"; order: readonly string[] }
  | { type: "essay" }
  | { type: "code" };

export type StudentAnswer =
  | string | string[] | boolean | number | Record<string, string> | null | undefined;

export interface GradeResult {
  points: number;
  max: number;
  needsManual: boolean;
}
