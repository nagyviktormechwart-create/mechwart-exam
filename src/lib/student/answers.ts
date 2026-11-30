import { z } from "zod";
import type { QuestionType } from "@/lib/exam/types";

const id = z.string().min(1).max(64);
const SCHEMAS: Record<QuestionType, z.ZodType<unknown>> = {
  single: id,
  multiple: z.array(id).max(10).refine((a) => new Set(a).size === a.length),
  truefalse: z.boolean(),
  short: z.string().max(500),
  numeric: z.union([z.string().max(50), z.number().finite()]),
  matching: z.record(id, id).refine((o) => Object.keys(o).length <= 10),
  ordering: z.array(id).max(10).refine((a) => new Set(a).size === a.length),
  essay: z.string().max(10_000),
  code: z.string().max(30_000),
};

/** null = a diák törölte a választ. Érvénytelen alakot elutasítunk, nem javítunk csendben. */
export function validateAnswer(type: QuestionType, value: unknown): { ok: true; value: unknown } | { ok: false } {
  if (value === null) return { ok: true, value: null };
  const r = SCHEMAS[type].safeParse(value);
  return r.success ? { ok: true, value: r.data } : { ok: false };
}

export function isAnswered(type: QuestionType, value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value as object).length > 0;
  return true;
}
