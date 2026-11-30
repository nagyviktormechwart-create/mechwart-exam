const r2 = (n: number) => Math.round(n * 100) / 100;

export interface GradeRecord { question_id: string; points: number; is_manual: boolean }

/** Egy próbálkozás pontjainak összesítése a javítási rekordokból – az automatikus és a kézi pont külön, a javítás állapotával. */
export function summarizeGrading(records: GradeRecord[], manualQuestionIds: string[]) {
  const sum = (m: boolean) => r2(records.filter((r) => r.is_manual === m).reduce((s, r) => s + Number(r.points), 0));
  return {
    autoPoints: sum(false), manualPoints: sum(true),
    complete: manualQuestionIds.every((id) => records.some((r) => r.question_id === id)), // minden kézi kérdéshez van rekord
  };
}

export const percentOf = (points: number, max: number): number => (max > 0 ? Math.round((points / max) * 1000) / 10 : 0);
export const roundPoints = r2;

/** Pontszám beolvasása tanári beviteli mezőből (tizedesvessző is jó); érvénytelen esetén null. */
export function parsePoints(input: string, max: number): number | null {
  const s = input.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n <= max ? r2(n) : null;
}
