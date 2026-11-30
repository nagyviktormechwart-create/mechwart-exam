import { z } from "zod";
import { localToIso } from "@/lib/time";

export type GradeThreshold = { min: number; grade: number };
export const DEFAULT_THRESHOLDS: GradeThreshold[] = [{ min: 0, grade: 1 }, { min: 40, grade: 2 }, { min: 55, grade: 3 }, { min: 70, grade: 4 }, { min: 85, grade: 5 }];
export const EXAM_STATUSES = ["draft", "published", "active", "closed", "archived"] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];
export const STATUS_LABELS: Record<ExamStatus, string> = { draft: "Piszkozat", published: "Közzétéve", active: "Aktív", closed: "Lezárva", archived: "Archivált" };
export const RESULTS_LABELS = { hidden: "A diák nem látja az eredményt", score: "A diák látja a pontszámot", score_and_answers: "A diák látja a pontszámot és a helyes válaszokat" } as const;

const optText = (max: number) => z.string().trim().max(max).transform((s) => (s === "" ? null : s));
const optInt = (min: number, max: number) => z.string().trim().transform((s) => (s === "" ? null : Number(s))).pipe(z.number().int().min(min).max(max).nullable());
const optDate = z.string().trim().transform((s) => (s === "" ? null : localToIso(s))).pipe(z.string().nullable());

export const examFormSchema = z.object({
  title: z.string().trim().min(1, "Add meg a dolgozat nevét.").max(200),
  subject: optText(100), topic: optText(200), instructions: optText(5000),
  time_limit_minutes: optInt(1, 600),
  opens_at: optDate, closes_at: optDate,
  shuffle_questions: z.boolean(), shuffle_options: z.boolean(), allow_back: z.boolean(), allow_restart: z.boolean(),
  allow_duplicate_names: z.boolean(), auto_submit: z.boolean(), require_fullscreen: z.boolean(),
  results_visibility: z.enum(["hidden", "score", "score_and_answers"]),
  g2: z.coerce.number().min(1).max(99), g3: z.coerce.number().min(1).max(99), g4: z.coerce.number().min(1).max(99), g5: z.coerce.number().min(1).max(99),
}).superRefine((v, ctx) => {
  if (!(v.g2 < v.g3 && v.g3 < v.g4 && v.g4 < v.g5)) ctx.addIssue({ code: "custom", path: ["g2"], message: "Az osztályzat-határoknak növekvőnek kell lenniük." });
  if (v.opens_at && v.closes_at && v.closes_at <= v.opens_at) ctx.addIssue({ code: "custom", path: ["closes_at"], message: "A záró időpont a kezdés után legyen." });
});
export type ExamForm = z.output<typeof examFormSchema>;

export function parseExamForm(fd: FormData) {
  const s = (k: string) => String(fd.get(k) ?? "");
  const b = (k: string) => fd.get(k) === "on";
  return examFormSchema.safeParse({
    title: s("title"), subject: s("subject"), topic: s("topic"), instructions: s("instructions"), time_limit_minutes: s("time_limit_minutes"),
    opens_at: s("opens_at"), closes_at: s("closes_at"),
    shuffle_questions: b("shuffle_questions"), shuffle_options: b("shuffle_options"), allow_back: b("allow_back"), allow_restart: b("allow_restart"),
    allow_duplicate_names: b("allow_duplicate_names"), auto_submit: b("auto_submit"), require_fullscreen: b("require_fullscreen"),
    results_visibility: s("results_visibility") || "hidden", g2: s("g2"), g3: s("g3"), g4: s("g4"), g5: s("g5"),
  });
}

export function toExamRow(f: ExamForm) {
  const { g2, g3, g4, g5, ...rest } = f;
  return { ...rest, grade_thresholds: [{ min: 0, grade: 1 }, { min: g2, grade: 2 }, { min: g3, grade: 3 }, { min: g4, grade: 4 }, { min: g5, grade: 5 }] };
}

export function gradeFor(percent: number, thresholds: GradeThreshold[]): number {
  return [...thresholds].sort((a, b) => a.min - b.min).reduce((g, t) => (percent >= t.min ? t.grade : g), thresholds[0]?.grade ?? 1);
}
