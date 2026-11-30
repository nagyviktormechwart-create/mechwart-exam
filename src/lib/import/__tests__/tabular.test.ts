import { describe, it, expect } from "vitest";
import { parseCsv, parseXlsx, buildTemplateXlsx } from "../tabular";

describe("CSV import", () => {
  it("pontosvesszős magyar Excel CSV + BOM + ékezetek", async () => {
    const csv = "\uFEFFtype;question;option_a;option_b;correct;points\nsingle;Mi a CPU?;Processzor;Memória;A;2\ntruefalse;A RAM illékony.;;;igaz;1";
    const r = await parseCsv(csv);
    expect(r.errors).toEqual([]);
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0]).toMatchObject({ type: "single", correct: [0], points: 2 });
    expect(r.questions[1].boolValue).toBe(true);
  });
  it("hibás sorokat megmutatja, nem importálja csendben", async () => {
    const csv = "type,question,option_a,option_b,correct,points\nsingle,Q1,x,y,C,1\nfoo,Q2,,,,1\nsingle,,x,y,A,1\nsingle,Q4,x,y,A,abc\nmultiple,Q5,x,y,A,1";
    const r = await parseCsv(csv);
    expect(r.questions).toHaveLength(1);
    expect(r.errors.map((e) => e.row)).toEqual([2, 3, 4, 5]);
  });
  it("hiányzó question oszlop", async () => {
    await expect(parseCsv("a,b\n1,2")).rejects.toThrow(/question/);
  });
  it("ismétlődő kérdés figyelmeztetés", async () => {
    const r = await parseCsv("type,question,correct\nessay,Ugyanaz,\nessay,ugyanaz,");
    expect(r.questions).toHaveLength(2);
    expect(r.errors[0].message).toMatch(/ismétlődő/);
  });
  it("numeric és short", async () => {
    const r = await parseCsv("type,question,correct,tolerance,unit\nnumeric,Q,\"3,14\",\"0,01\",m\nshort,S,\"a|b\",,");
    expect(r.errors).toEqual([]);
    expect(r.questions[0].numeric).toEqual({ value: 3.14, tolerance: 0.01, unit: "m" });
    expect(r.questions[1].accepted).toEqual(["a", "b"]);
  });
});

describe("XLSX import", () => {
  it("a generált sablon hibátlanul visszaimportálható", async () => {
    const tpl = await buildTemplateXlsx();
    const r = await parseXlsx(tpl.buffer.slice(tpl.byteOffset, tpl.byteOffset + tpl.byteLength) as ArrayBuffer);
    expect(r.errors).toEqual([]);
    expect(r.questions.map((q) => q.type)).toEqual(["single", "multiple", "truefalse", "short", "numeric", "essay", "code"]);
    expect(r.questions[1].correct).toEqual([0, 2]);
  });
  it("hibás fájl", async () => {
    await expect(parseXlsx(new Uint8Array([1, 2, 3]).buffer)).rejects.toThrow(/XLSX/);
  });
});
