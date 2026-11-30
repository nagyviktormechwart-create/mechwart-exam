// Könnyen megosztható kód: nincs benne 0/O, 1/I/L (a DB-ben is ^[A-Z2-9]{6}$ a megkötés).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function generateJoinCode(length = 6): string {
  const out: string[] = [];
  const limit = 256 - (256 % ALPHABET.length); // modulo-torzítás kiszűrése
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < limit && out.length < length) out.push(ALPHABET[b % ALPHABET.length]);
    }
  }
  return out.join("");
}
export const normalizeJoinCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
