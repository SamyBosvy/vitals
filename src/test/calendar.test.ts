import { describe, expect, it } from "vitest";
import { monthGrid, shiftMonth, toIcs } from "@/lib/calendar";

describe("calendar", () => {
  it("builds a Monday-first 6-week grid", () => {
    const g = monthGrid("2026-12");
    expect(g).toHaveLength(42);
    expect(g[0]).toBe("2026-11-30");
    expect(g[1]).toBe("2026-12-01");
  });
  it("moves across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });
  it("writes all-day events with escaped text", () => {
    const ics = toIcs([{ id: "1", date: "2026-12-31", kind: "renewal", title: "Renewal", accountId: "a", account: "Café, Bar; Co", ownerId: null, late: false }], "20261216T000000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101");
    expect(ics).toContain("SUMMARY:Renewal · Café\\, Bar\\; Co");
    const long = toIcs([{ id: "1", date: "2026-12-31", kind: "task", title: "é".repeat(80), accountId: "a", account: "A", ownerId: null, late: false }], "20261216T000000Z");
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(long.replace(/\r\n /g, "")).toContain("é".repeat(80));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
