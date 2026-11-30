export const SCHOOL_TZ = "Europe/Budapest";

function offsetMs(ts: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ts));
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(ts / 1000) * 1000;
}

/** <input type="datetime-local"> érték (időzóna nélkül) → ISO UTC, iskolai időzónában értelmezve. */
export function localToIso(local: string, tz = SCHOOL_TZ): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let ts = guess - offsetMs(guess, tz);
  const o2 = offsetMs(ts, tz);
  if (guess - o2 !== ts) ts = guess - o2;
  return new Date(ts).toISOString();
}

export function isoToLocal(iso: string | null, tz = SCHOOL_TZ): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return parts.replace(" ", "T");
}

export const formatDateTime = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("hu-HU", { timeZone: SCHOOL_TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "–";
