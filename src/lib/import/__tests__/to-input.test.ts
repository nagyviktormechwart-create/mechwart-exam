import { describe, it, expect } from "vitest";
import { fromParsedDocx } from "../to-input";
import { questionInputSchema } from "@/lib/exam/question-model";

describe("fromParsedDocx", () => {
  it("felismert helyes válasz → érvényes kérdés, alapértelmezett pont", () => {
    const i = fromParsedDocx({ body: "Q", type: "single", points: null, warnings: [], options: [{ label: "a", correct: false }, { label: "b", correct: true }] }, 2);
    expect(i.points).toBe(2); expect(i.correct).toEqual([1]);
    expect(questionInputSchema.safeParse(i).success).toBe(true);
  });
  it("jelöletlen válasz → érvénytelen, a tanárnak javítania kell", () => {
    const i = fromParsedDocx({ body: "Q", type: "single", points: 3, warnings: [], options: [{ label: "a", correct: false }, { label: "b", correct: false }] }, 1);
    expect(i.points).toBe(3);
    expect(questionInputSchema.safeParse(i).success).toBe(false);
  });
  it("kifejtős", () => {
    const i = fromParsedDocx({ body: "Q", type: "essay", points: null, warnings: [], options: [] }, 5);
    expect(questionInputSchema.safeParse(i).success).toBe(true);
  });
});
