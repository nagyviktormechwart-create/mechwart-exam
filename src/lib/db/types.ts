import type { ExamStatus, GradeThreshold } from "@/lib/validation/exam";
import type { DbOption, DbQuestion } from "@/lib/exam/question-model";

export interface ExamRow {
  id: string; owner_id: string; title: string; subject: string | null; topic: string | null; instructions: string | null;
  status: ExamStatus; join_code: string | null; time_limit_minutes: number | null; opens_at: string | null; closes_at: string | null;
  shuffle_questions: boolean; shuffle_options: boolean; allow_back: boolean; allow_restart: boolean; allow_duplicate_names: boolean;
  auto_submit: boolean; require_fullscreen: boolean; results_visibility: "hidden" | "score" | "score_and_answers";
  grade_thresholds: GradeThreshold[]; created_at: string; updated_at: string;
}
export type QuestionRow = DbQuestion["row"] & { id: string; exam_id: string; position: number };
export type OptionRow = DbOption & { question_id: string };
