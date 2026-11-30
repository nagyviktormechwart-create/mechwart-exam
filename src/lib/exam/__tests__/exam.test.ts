import { describe, it, expect } from "vitest";
import { gradeQuestion } from "../scoring";
import { normalizeText, parseNumber, sanitizeName } from "../normalize";
import { shuffleSeeded } from "../shuffle";
import { computeDeadline, isExpired, remainingMs } from "../timer";

describe("scoring", () => {
  it("single", () => {
    expect(gradeQuestion({ type: "single", correct: "a" }, "a", 2).points).toBe(2);
    expect(gradeQuestion({ type: "single", correct: "a" }, "b", 2).points).toBe(0);
  });
  it("multiple: alapból csak teljes jó", () => {
    const k = { type: "multiple", correct: ["a", "c"] } as const;
    expect(gradeQuestion(k, ["a", "c"], 3).points).toBe(3);
    expect(gradeQuestion(k, ["a"], 3).points).toBe(0);
  });
  it("multiple: részpontozás és levonás", () => {
    const k = { type: "multiple", correct: ["a", "c"] } as const;
    expect(gradeQuestion(k, ["a"], 4, { partial: true }).points).toBe(2);
    expect(gradeQuestion(k, ["a", "b"], 4, { partial: true, penalty: true }).points).toBe(0);
    expect(gradeQuestion(k, ["a", "c", "b"], 4, { partial: true, penalty: true }).points).toBe(2);
  });
  it("short: normalizálás", () => {
    const k = { type: "short", accepted: ["Random Access Memory"] } as const;
    expect(gradeQuestion(k, "  random   access memory ", 2).points).toBe(2);
    expect(gradeQuestion(k, "random access memory", 2, { caseSensitive: true }).points).toBe(0);
  });
  it("numeric: tolerancia, tizedesvessző, mértékegység", () => {
    const k = { type: "numeric", value: 3.14 } as const;
    expect(gradeQuestion(k, "3,15", 1, { tolerance: 0.01 }).points).toBe(1);
    expect(gradeQuestion(k, "3,2", 1, { tolerance: 0.01 }).points).toBe(0);
    const u = { type: "numeric", value: 5, unit: "kB", checkUnit: true } as const;
    expect(gradeQuestion(u, "5 kB", 1).points).toBe(1);
    expect(gradeQuestion(u, "5", 1).points).toBe(0);
  });
  it("matching és ordering részpont", () => {
    expect(gradeQuestion({ type: "matching", pairs: { a: "1", b: "2" } }, { a: "1", b: "x" }, 4, { partial: true }).points).toBe(2);
    expect(gradeQuestion({ type: "ordering", order: ["x", "y", "z"] }, ["x", "z", "y"], 3).points).toBe(0);
    expect(gradeQuestion({ type: "ordering", order: ["x", "y", "z"] }, ["x", "y", "z"], 3).points).toBe(3);
  });
  it("essay/code manuális", () => {
    expect(gradeQuestion({ type: "code" }, "int main(){}", 5).needsManual).toBe(true);
  });
  it("üres válasz 0 pont", () => {
    expect(gradeQuestion({ type: "single", correct: "a" }, null, 2).points).toBe(0);
  });
});

describe("normalize", () => {
  it("parseNumber", () => {
    expect(parseNumber("1 000,5")).toBe(1000.5);
    expect(parseNumber("abc")).toBeNull();
  });
  it("normalizeText magyar ékezet", () => {
    expect(normalizeText("  ŐRÖLT  ")).toBe("őrölt");
  });
  it("sanitizeName", () => {
    expect(sanitizeName("Nagy Ádám")).toBe("Nagy Ádám");
    expect(sanitizeName("<script>alert(1)</script>")).toBeNull();
    expect(sanitizeName("a")).toBeNull();
  });
});

describe("shuffle", () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  it("determinisztikus seed-del, permutáció", () => {
    const a = shuffleSeeded(items, "attempt-1");
    expect(a).toEqual(shuffleSeeded(items, "attempt-1"));
    expect([...a].sort((x, y) => x - y)).toEqual(items);
    expect(a).not.toEqual(shuffleSeeded(items, "attempt-2"));
  });
});

describe("timer", () => {
  const start = new Date("2026-11-29T10:00:00Z");
  it("lejárat és hátralévő idő", () => {
    const d = computeDeadline(start, 45, null)!;
    expect(remainingMs(d, new Date("2026-11-29T10:30:00Z"))).toBe(15 * 60_000);
    expect(isExpired(d, new Date("2026-11-29T10:46:00Z"))).toBe(true);
    expect(isExpired(d, new Date("2026-11-29T10:45:02Z"))).toBe(false);
  });
  it("a korábbi határidő nyer", () => {
    const d = computeDeadline(start, 45, new Date("2026-11-29T10:20:00Z"))!;
    expect(d.toISOString()).toBe("2026-11-29T10:20:00.000Z");
  });
});
