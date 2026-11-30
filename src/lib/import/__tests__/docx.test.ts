import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { parseDocx, isRedHex } from "../docx";

const run = (t: string, o: { color?: string; hl?: string; b?: boolean } = {}) =>
  `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}${o.hl ? `<w:highlight w:val="${o.hl}"/>` : ""}</w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`;
const p = (...r: string[]) => `<w:p>${r.join("")}</w:p>`;
async function docx(body: string) {
  const z = new JSZip();
  z.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}</w:body></w:document>`);
  return z.generateAsync({ type: "uint8array" });
}

describe("isRedHex", () => {
  it("piros igen, más színek nem", () => {
    expect(isRedHex("FF0000")).toBe(true);
    expect(isRedHex("C00000")).toBe(true);
    expect(isRedHex("0000FF")).toBe(false);
    expect(isRedHex("FFA500")).toBe(false);
    expect(isRedHex("000000")).toBe(false);
    expect(isRedHex("auto")).toBe(false);
  });
});

describe("parseDocx", () => {
  it("felismeri a piros helyes választ és a magyar ékezeteket", async () => {
    const buf = await docx(
      p(run("1. Mi a processzor feladata? (2 pont)")) +
      p(run("A) Adatok feldolgozása", { color: "FF0000" })) +
      p(run("B) Adatok nyomtatása")) + p(run("C) Képek megjelenítése")) + p(run("D) Internet biztosítása")) +
      p(run("2. Melyek operációs rendszerek?")) +
      p(run("A) Windows", { color: "C00000" })) + p(run("B) HTML")) + p(run("C) Linux", { hl: "red" })) + p(run("D) CSS")),
    );
    const r = await parseDocx(buf);
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0].points).toBe(2);
    expect(r.questions[0].options.map((o) => o.correct)).toEqual([true, false, false, false]);
    expect(r.questions[0].type).toBe("single");
    expect(r.questions[1].type).toBe("multiple");
    expect(r.questions[1].options.filter((o) => o.correct).map((o) => o.label)).toEqual(["Windows", "Linux"]);
  });
  it("nem jelöl helyesnek minden színes szöveget", async () => {
    const r = await parseDocx(await docx(p(run("1. Kérdés")) + p(run("A) kék", { color: "0000FF" })) + p(run("B) zöld", { color: "00AA00" }))));
    expect(r.questions[0].options.some((o) => o.correct)).toBe(false);
    expect(r.questions[0].warnings.join()).toMatch(/helyes/);
  });
  it("explicit [HELYES] és * jelölés", async () => {
    const r = await parseDocx(await docx(p(run("1. Q")) + p(run("A) x [HELYES]")) + p(run("B) y")) + p(run("2. R")) + p(run("A) *igen")) + p(run("B) nem"))));
    expect(r.questions[0].options[0]).toEqual({ label: "x", correct: true });
    expect(r.questions[1].options[0]).toEqual({ label: "igen", correct: true });
  });
  it("válasz nélküli kérdés kifejtős", async () => {
    const r = await parseDocx(await docx(p(run("1. Magyarázd el!")) ));
    expect(r.questions[0].type).toBe("essay");
  });
  it("hibás fájl érthető hibát ad", async () => {
    await expect(parseDocx(new Uint8Array([1, 2, 3]))).rejects.toThrow(/DOCX/);
  });
});
