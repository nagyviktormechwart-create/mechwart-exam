/** Szerveroldali lejárat: a böngésző frissítése nem adhat extra időt. */
export function computeDeadline(startedAt: Date, timeLimitMinutes: number | null, examClosesAt: Date | null): Date | null {
  const byLimit = timeLimitMinutes ? new Date(startedAt.getTime() + timeLimitMinutes * 60_000) : null;
  if (byLimit && examClosesAt) return byLimit < examClosesAt ? byLimit : examClosesAt;
  return byLimit ?? examClosesAt;
}
export const remainingMs = (deadline: Date | null, now: Date): number | null =>
  deadline ? Math.max(0, deadline.getTime() - now.getTime()) : null;
export const isExpired = (deadline: Date | null, now: Date, graceMs = 5_000): boolean =>
  deadline !== null && now.getTime() > deadline.getTime() + graceMs;
