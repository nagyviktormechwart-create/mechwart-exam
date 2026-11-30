import { describe, it, expect } from "vitest";
import { parsePoints, percentOf, summarizeGrading } from "../results";
import { gradeFor, DEFAULT_THRESHOLDS } from "@/lib/validation/exam";

describe("summarizeGrading", () => {
  const recs = [{ question_id: "a", points: 2, is_manual: false }, { question_id: "b", points: 1.5, is_manual: true }];
  it("külön összegzi az automatikus és kézi pontot", () => {
    const s = summarizeGrading(recs, ["b"]);
    expect(s).toEqual({ autoPoints: 2, manualPoints: 1.5, complete: true });
  });
  it("nem kész, ha egy kézi kérdéshez nincs rekord", () => {
    expect(summarizeGrading(recs, ["b", "c"]).complete).toBe(false);
  });
  it("kézi kérdés nélkül mindig kész", () => { expect(summarizeGrading([], []).complete).toBe(true); });
});
describe("parsePoints", () => {
  it("elfogadja a tizedesvesszőt, határokat tartja", () => {
    expect(parsePoints("2,5", 5)).toBe(2.5); expect(parsePoints("0", 5)).toBe(0); expect(parsePoints("5", 5)).toBe(5);
    expect(parsePoints("5,01", 5)).toBeNull(); expect(parsePoints("-1", 5)).toBeNull(); expect(parsePoints("", 5)).toBeNull(); expect(parsePoints("abc", 5)).toBeNull();
  });
});
describe("százalék és jegy", () => {
  it("határértékek", () => {
    expect(percentOf(7, 10)).toBe(70); expect(percentOf(1, 3)).toBe(33.3); expect(percentOf(0, 0)).toBe(0);
    expect(gradeFor(39.9, DEFAULT_THRESHOLDS)).toBe(1); expect(gradeFor(40, DEFAULT_THRESHOLDS)).toBe(2); expect(gradeFor(70, DEFAULT_THRESHOLDS)).toBe(4); expect(gradeFor(100, DEFAULT_THRESHOLDS)).toBe(5);
  });
});
