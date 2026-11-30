import { normalizeText, parseNumber } from "./normalize";
import type { AnswerKey, GradeResult, ScoringConfig, StudentAnswer } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));

export function gradeQuestion(
  key: AnswerKey, answer: StudentAnswer, max: number, cfg: ScoringConfig = {},
): GradeResult {
  const done = (points: number): GradeResult => ({ points: round2(clamp(points, max)), max, needsManual: false });
  if (key.type === "essay" || key.type === "code") return { points: 0, max, needsManual: true };
  if (answer === null || answer === undefined || answer === "") return done(0);

  switch (key.type) {
    case "single":
      return done(answer === key.correct ? max : 0);
    case "truefalse":
      return done(answer === key.correct ? max : 0);
    case "multiple": {
      const given = new Set(Array.isArray(answer) ? answer : []);
      const correct = new Set(key.correct);
      const hits = [...given].filter((a) => correct.has(a)).length;
      const wrong = given.size - hits;
      if (hits === correct.size && wrong === 0) return done(max);
      if (!cfg.partial) return done(0);
      const gain = (hits / correct.size) * max;
      const loss = cfg.penalty ? (wrong / correct.size) * max : 0;
      return done(gain - loss);
    }
    case "short": {
      if (typeof answer !== "string") return done(0);
      const a = normalizeText(answer, cfg.caseSensitive);
      return done(key.accepted.some((k) => normalizeText(k, cfg.caseSensitive) === a) ? max : 0);
    }
    case "numeric": {
      let raw = typeof answer === "number" ? String(answer) : typeof answer === "string" ? answer : "";
      if (key.checkUnit && key.unit) {
        const u = normalizeText(key.unit);
        const lower = normalizeText(raw);
        if (!lower.endsWith(u)) return done(0);
        raw = raw.trim().slice(0, raw.trim().length - key.unit.trim().length);
      }
      const n = parseNumber(raw);
      if (n === null) return done(0);
      return done(Math.abs(n - key.value) <= (cfg.tolerance ?? 0) + 1e-12 ? max : 0);
    }
    case "matching": {
      if (typeof answer !== "object" || Array.isArray(answer) || typeof answer === "boolean") return done(0);
      const total = Object.keys(key.pairs).length;
      const ok = Object.entries(key.pairs).filter(([l, r]) => (answer as Record<string, string>)[l] === r).length;
      if (ok === total) return done(max);
      return done(cfg.partial ? (ok / total) * max : 0);
    }
    case "ordering": {
      if (!Array.isArray(answer)) return done(0);
      const ok = key.order.filter((id, i) => answer[i] === id).length;
      if (ok === key.order.length && answer.length === key.order.length) return done(max);
      return done(cfg.partial ? (ok / key.order.length) * max : 0);
    }
  }
}
