import { describe, it, expect } from "vitest";
import { buildStudentQuestions, type RawOption, type RawQuestion } from "../present";
import { isAnswered, validateAnswer } from "../answers";
import { gradeAttempt } from "../grade-attempt";
import { toDbQuestion, emptyQuestion, type QuestionInput } from "@/lib/exam/question-model";

const q = (id: string, position: number, type: RawQuestion["type"]): RawQuestion => ({ id, position, type, body: `Kérdés ${id}`, image_alt: null });
const o = (id: string, question_id: string, position: number, side: "left" | "right" = "left"): RawOption => ({ id, question_id, position, label: `L${id}`, side });

describe("buildStudentQuestions", () => {
  const qs = [q("a", 0, "single"), q("b", 1, "ordering"), q("c", 2, "matching"), q("d", 3, "essay")];
  const os = [o("a1", "a", 0), o("a2", "a", 1), o("a3", "a", 2), o("b1", "b", 0), o("b2", "b", 1), o("b3", "b", 2), o("c1", "c", 0), o("c2", "c", 1), o("c1r", "c", 0, "right"), o("c2r", "c", 1, "right")];
  it("nem szivárogtat kulcsot, pontot vagy magyarázatot", () => {
    const withSecrets = qs.map((x) => ({ ...x, answer_key: { type: "single", correct: "a1" }, points: 5, explanation: "titok", note: "titok" })) as RawQuestion[];
    const json = JSON.stringify(buildStudentQuestions(withSecrets, os, { shuffleQuestions: true, shuffleOptions: true, seed: "s" }));
    for (const bad of ["answer_key", "correct", "explanation", "note", "points", "titok"]) expect(json).not.toContain(bad);
  });
  it("determinisztikus ugyanazzal a seed-del", () => {
    const a = buildStudentQuestions(qs, os, { shuffleQuestions: true, shuffleOptions: true, seed: "x" });
    expect(a).toEqual(buildStudentQuestions(qs, os, { shuffleQuestions: true, shuffleOptions: true, seed: "x" }));
  });
  it("a sorrendezés sosem a helyes sorrendben érkezik, keverés nélkül is", () => {
    for (let i = 0; i < 40; i++) {
      const r = buildStudentQuestions(qs, os, { shuffleQuestions: false, shuffleOptions: false, seed: `s${i}` });
      expect(r.find((x) => x.id === "b")!.options.map((x) => x.id)).not.toEqual(["b1", "b2", "b3"]);
    }
  });
  it("keverés nélkül megmarad a tanári sorrend (nem rendezős kérdéseknél)", () => {
    const r = buildStudentQuestions(qs, os, { shuffleQuestions: false, shuffleOptions: false, seed: "s" });
    expect(r.map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
    expect(r[0].options.map((x) => x.id)).toEqual(["a1", "a2", "a3"]);
  });
});

describe("validateAnswer", () => {
  it("elfogadja a helyes alakot, elutasítja a hibásat", () => {
    expect(validateAnswer("single", "x").ok).toBe(true);
    expect(validateAnswer("single", ["x"]).ok).toBe(false);
    expect(validateAnswer("multiple", ["a", "a"]).ok).toBe(false);
    expect(validateAnswer("truefalse", "igaz").ok).toBe(false);
    expect(validateAnswer("essay", "x".repeat(10_001)).ok).toBe(false);
    expect(validateAnswer("matching", { a: "b" }).ok).toBe(true);
    expect(validateAnswer("code", null).ok).toBe(true);
  });
  it("isAnswered", () => {
    expect(isAnswered("short", "  ")).toBe(false);
    expect(isAnswered("multiple", [])).toBe(false);
    expect(isAnswered("truefalse", false)).toBe(true);
  });
});

describe("gradeAttempt – a tanári szerkesztőtől a javításig", () => {
  const mk = (o: Partial<QuestionInput>) => toDbQuestion({ ...emptyQuestion(o.type ?? "single"), body: "Q", ...o });
  it("objektív kérdések pontozása, kifejtős külön marad", () => {
    const single = mk({ type: "single", options: ["a", "b"], correct: [1], points: 2 });
    const tf = mk({ type: "truefalse", boolValue: true, points: 1 });
    const essay = mk({ type: "essay", points: 5 });
    const qs = [single, tf, essay].map((d, i) => ({ id: `q${i}`, points: d.row.points, answer_key: d.row.answer_key, scoring: d.row.scoring }));
    const g = gradeAttempt(qs, { q0: single.options[1].id, q1: false, q2: "Kifejtett válasz" });
    expect(g.autoPoints).toBe(2);
    expect(g.maxPoints).toBe(8);
    expect(g.hasManual).toBe(true);
    expect(g.perQuestion.find((p) => p.question_id === "q2")!.needsManual).toBe(true);
  });
  it("üres kifejtős válasz automatikus 0, nem vár kézi javításra", () => {
    const essay = mk({ type: "essay", points: 5 });
    const qs = [{ id: "e", points: essay.row.points, answer_key: essay.row.answer_key, scoring: essay.row.scoring }];
    expect(gradeAttempt(qs, { e: "  " }).hasManual).toBe(false);
    expect(gradeAttempt(qs, {}).hasManual).toBe(false);
    expect(gradeAttempt(qs, { e: "válasz" }).hasManual).toBe(true);
  });
});
