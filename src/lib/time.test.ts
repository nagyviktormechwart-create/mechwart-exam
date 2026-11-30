import { describe, it, expect } from "vitest";
import { localToIso, isoToLocal } from "./time";
describe("time", () => {
  it("nyári és téli időszámítás", () => {
    expect(localToIso("2026-07-01T10:00")).toBe("2026-07-01T08:00:00.000Z");
    expect(localToIso("2026-12-01T10:00")).toBe("2026-12-01T09:00:00.000Z");
  });
  it("oda-vissza", () => {
    expect(isoToLocal(localToIso("2026-11-29T14:30"))).toBe("2026-11-29T14:30");
    expect(isoToLocal(null)).toBe("");
  });
  it("hibás bemenet", () => { expect(localToIso("holnap")).toBeNull(); });
});
