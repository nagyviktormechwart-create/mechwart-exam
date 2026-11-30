import { describe, it, expect } from "vitest";
import { emptyQuestion, fromDbQuestion, questionInputSchema, toDbQuestion, type QuestionInput } from "../question-model";
import { gradeQuestion } from "../scoring";
import { generateJoinCode } from "../code";

let n = 0; const id = () => `id${n++}`;
const q = (o: Partial<QuestionInput>): QuestionInput => ({ ...emptyQuestion(o.type ?? "single"), body: "Kérdés?", ...o });

describe("question-model", () => {
  it("single: a kulcs az opció-azonosítóra mutat, a pontozó elfogadja", () => {
    const db = toDbQuestion(q({ type: "single", options: ["a", "b", "c"], correct: [1] }), id);
    const key = db.row.answer_key;
    const bId = db.options[1].id;
    expect(gradeQuestion(key, bId, 2).points).toBe(2);
    expect(gradeQuestion(key, db.options[0].id, 2).points).toBe(0);
  });
  it("matching + ordering oda-vissza", () => {
    const m = toDbQuestion(q({ type: "matching", pairs: [{ left: "CPU", right: "Processzor" }, { left: "RAM", right: "Memória" }] }), id);
    const k = m.row.answer_key as { type: "matching"; pairs: Record<string, string> };
    expect(gradeQuestion(k, k.pairs, 2).points).toBe(2);
    const o = toDbQuestion(q({ type: "ordering", options: ["1", "2", "3"] }), id);
    const ok = o.row.answer_key as { type: "ordering"; order: string[] };
    expect(gradeQuestion(ok, ok.order, 3).points).toBe(3);
    expect(gradeQuestion(ok, [...ok.order].reverse(), 3).points).toBe(0);
  });
  it("fromDbQuestion visszaadja a szerkesztő állapotát", () => {
    const input = q({ type: "multiple", options: ["a", "b", "c"], correct: [0, 2], points: 3 });
    const db = toDbQuestion(input, id);
    const back = fromDbQuestion(db.row, db.options);
    expect(back.options).toEqual(["a", "b", "c"]);
    expect(back.correct).toEqual([0, 2]);
  });
  it("validáció: hibás kérdés nem menthető", () => {
    expect(questionInputSchema.safeParse(q({ type: "single", options: ["a", "b"], correct: [] })).success).toBe(false);
    expect(questionInputSchema.safeParse(q({ type: "single", options: ["a", "b"], correct: [5] })).success).toBe(false);
    expect(questionInputSchema.safeParse(q({ type: "truefalse" })).success).toBe(false);
    expect(questionInputSchema.safeParse(q({ type: "short", accepted: [] })).success).toBe(false);
    expect(questionInputSchema.safeParse(q({ type: "code" })).success).toBe(true);
  });
  it("numerikus tolerancia átmegy a pontozásba", () => {
    const db = toDbQuestion(q({ type: "numeric", numeric: { value: 10, tolerance: 0.5, unit: null, checkUnit: false } }), id);
    expect(gradeQuestion(db.row.answer_key, "10,4", 1, db.row.scoring).points).toBe(1);
    expect(gradeQuestion(db.row.answer_key, "11", 1, db.row.scoring).points).toBe(0);
  });
});

describe("join code", () => {
  it("6 karakter, csak engedélyezett jelek, ütközésmentes mintán", () => {
    const set = new Set<string>();
    for (let i = 0; i < 500; i++) { const c = generateJoinCode(); expect(c).toMatch(/^[A-Z2-9]{6}$/); expect(c).not.toMatch(/[01OIL]/); set.add(c); }
    expect(set.size).toBeGreaterThan(495);
  });
});

describe("validációs üzenetek", () => {
  it("üres válaszmező magyar hibát ad", () => {
    const r = questionInputSchema.safeParse(q({ type: "single", options: ["a", ""], correct: [0] }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toMatch(/üres/);
  });
});
