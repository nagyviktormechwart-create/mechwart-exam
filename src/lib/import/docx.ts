import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";

export interface ParsedOption { label: string; correct: boolean }
export interface ParsedQuestion {
  body: string; options: ParsedOption[]; points: number | null;
  type: "single" | "multiple" | "essay"; warnings: string[];
}
export interface DocxParseResult { questions: ParsedQuestion[]; warnings: string[] }

// A fast-xml-parser kimenete szerkezetileg típustalan; az olvasás minden helyen védett (?.).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type XmlNode = any;

interface Run { text: string; red: boolean; bold: boolean }

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: "@_", preserveOrder: false,
  isArray: (n) => ["w:p", "w:r", "w:t", "w:tab", "w:br"].includes(n),
  trimValues: false,
});

/** Tolerans pirosfelismerés: erős R, gyenge G és B. Narancs/rózsaszín/barna nem számít. */
export function isRedHex(hex: string | undefined): boolean {
  if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return false;
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  return r >= 0xb0 && g <= 0x60 && b <= 0x60 && r - Math.max(g, b) >= 0x70;
}
const RED_HIGHLIGHTS = new Set(["red", "darkRed"]);

function runOf(r: XmlNode): Run {
  const pr: XmlNode = r["w:rPr"] && typeof r["w:rPr"] === "object" ? r["w:rPr"] : {};
  const color = pr["w:color"]?.["@_w:val"];
  const hl = pr["w:highlight"]?.["@_w:val"];
  const fill = pr["w:shd"]?.["@_w:fill"];
  const bold = "w:b" in pr && pr["w:b"]?.["@_w:val"] !== "0" && pr["w:b"]?.["@_w:val"] !== "false";
  let text = "";
  for (const t of r["w:t"] ?? []) text += typeof t === "string" ? t : t?.["#text"] ?? "";
  if (r["w:tab"]) text += "\t";
  return { text, bold, red: isRedHex(color) || RED_HIGHLIGHTS.has(hl) || isRedHex(fill) };
}

const Q_RE = /^\s*(\d{1,3})\s*[.)]\s+/;
const O_RE = /^\s*\(?([A-Ja-j])\s*[.)]\s+/;
const PTS_RE = /[\[(]\s*(\d+(?:[.,]\d+)?)\s*(?:p|pont|pt)\s*[\])]/i;
const MARK_RE = /\[HELYES\]|\[helyes\]/;

export async function parseDocx(buf: ArrayBuffer | Uint8Array, opts: { maxBytes?: number } = {}): Promise<DocxParseResult> {
  const size = buf instanceof ArrayBuffer ? buf.byteLength : buf.length;
  if (size > (opts.maxBytes ?? 10 * 1024 * 1024)) throw new Error("A fájl túl nagy (max 10 MB).");
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new Error("Nem érvényes DOCX fájl."); }
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("Nem érvényes DOCX fájl (hiányzik a document.xml).");

  const doc = parser.parse(xml);
  const paras: XmlNode[] = doc["w:document"]?.["w:body"]?.["w:p"] ?? [];
  const lines = paras.map((p) => (p["w:r"] ?? []).map(runOf) as Run[]);

  const result: DocxParseResult = { questions: [], warnings: [] };
  let usesNumbering = false;
  if (paras.some((p) => p["w:pPr"]?.["w:numPr"])) usesNumbering = true;
  if (usesNumbering) result.warnings.push("A dokumentum automatikus (Word-lista) számozást használ; ezek a sorok nem biztos, hogy felismerhetők. Ellenőrizd az előnézetet.");

  let cur: ParsedQuestion | null = null;
  let curRedOpts = 0, curMarkedOpts = 0;
  const finish = () => {
    if (!cur) return;
    const marked = cur.options.filter((o) => o.correct).length;
    if (cur.options.length === 0) { cur.type = "essay"; cur.warnings.push("Nincs válaszlehetőség – kifejtős kérdésként kezelve."); }
    else if (marked === 0) cur.warnings.push("Nem találtam jelölt helyes választ.");
    else if (curRedOpts > 0 && curMarkedOpts > curRedOpts) cur.warnings.push("Vegyes jelölés (piros és explicit jelölő) – ellenőrizd.");
    cur.type = cur.options.length === 0 ? "essay" : marked > 1 ? "multiple" : "single";
    if (cur.points === null) cur.warnings.push("Nincs pontszám megadva – alapértelmezett érték lesz.");
    result.questions.push(cur); cur = null; curRedOpts = 0; curMarkedOpts = 0;
  };

  for (const runs of lines) {
    const text = runs.map((r) => r.text).join("");
    if (!text.trim()) continue;
    const q = Q_RE.exec(text), o = O_RE.exec(text);
    if (q && !(cur && o)) {
      finish();
      const pts = PTS_RE.exec(text);
      cur = { body: text.replace(Q_RE, "").replace(PTS_RE, "").trim(), options: [], points: pts ? Number(pts[1].replace(",", ".")) : null, type: "single", warnings: [] };
    } else if (o && cur) {
      // betűkre jellemző piros: a címke utáni szöveg legalább fele piros
      const body = text.replace(O_RE, "");
      const visible = runs.filter((r) => r.text.trim());
      const red = visible.length > 0 &&
        visible.filter((r) => r.red).reduce((n, r) => n + r.text.trim().length, 0) >=
        visible.reduce((n, r) => n + r.text.trim().length, 0) / 2;
      const marked = MARK_RE.test(body) || /^\s*[*+]\s*/.test(body);
      if (red) curRedOpts++;
      if (marked) curMarkedOpts++;
      const label = body.replace(MARK_RE, "").replace(/^\s*[*+]\s*/, "").trim();
      cur.options.push({ label, correct: red || marked });
    } else if (cur && cur.options.length === 0) {
      cur.body += "\n" + text.trim();
    } else if (cur) {
      cur.warnings.push(`Nem azonosított sor: „${text.trim().slice(0, 60)}”`);
    }
  }
  finish();
  if (result.questions.length === 0) result.warnings.push("Nem található kérdés. A felismert formátum: „1. Kérdés” és „A) válasz” sorok.");
  return result;
}
