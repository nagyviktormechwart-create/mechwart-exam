import { describe, it, expect } from "vitest";
import { ago, deriveLiveStatus } from "../live";

const t = (s: string) => new Date(s).getTime();
describe("deriveLiveStatus", () => {
  const now = t("2026-11-30T10:00:00Z");
  it("dolgozik, ha friss a jelzés", () => {
    expect(deriveLiveStatus({ status: "working", last_seen_at: "2026-11-30T09:59:40Z", started_at: "2026-11-30T09:50:00Z" }, now)).toBe("working");
  });
  it("megszakadt, ha 45 mp-nél régebbi a jelzés", () => {
    expect(deriveLiveStatus({ status: "working", last_seen_at: "2026-11-30T09:58:00Z", started_at: "2026-11-30T09:50:00Z" }, now)).toBe("disconnected");
  });
  it("jelzés nélkül az indulás ideje számít", () => {
    expect(deriveLiveStatus({ status: "working", last_seen_at: null, started_at: "2026-11-30T09:59:50Z" }, now)).toBe("working");
  });
  it("lezárt állapotokat nem írja felül", () => {
    for (const s of ["submitted", "expired", "closed_manually", "waiting"] as const)
      expect(deriveLiveStatus({ status: s, last_seen_at: "2020-01-01T00:00:00Z", started_at: null }, now)).toBe(s);
  });
});
describe("ago", () => { it("formázás", () => { expect(ago(12_000)).toBe("12 mp"); expect(ago(180_000)).toBe("3 perc"); expect(ago(3_900_000)).toBe("1 ó 5 p"); }); });
