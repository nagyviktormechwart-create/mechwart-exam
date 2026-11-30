export function normalizeText(input: string, caseSensitive = false): string {
  const t = input.normalize("NFC").replace(/\s+/g, " ").trim();
  return caseSensitive ? t : t.toLocaleLowerCase("hu-HU");
}

/** Magyar és nemzetközi tizedesvessző/pont, szóközös ezres tagolás. */
export function parseNumber(input: string | number): number | null {
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** HTML-injektálás ellen: a név csak szöveg lehet. */
export function sanitizeName(input: string): string | null {
  const t = input.normalize("NFC").replace(/\s+/g, " ").trim();
  if (t.length < 2 || t.length > 80) return null;
  if (/[<>&"`{}\\]/.test(t)) return null;
  if (!/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'\-]*$/u.test(t)) return null;
  return t;
}
