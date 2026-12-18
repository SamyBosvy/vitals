import { describe, expect, it } from "vitest";
import { csvSafe, parseCsv, toCsv } from "@/lib/csv";
import { inviteOrigin } from "@/lib/access-rules";

describe("CSV exports never carry spreadsheet formulas", () => {
  it("neutralises text that starts like a formula", () => {
    expect(csvSafe("=HYPERLINK(\"x\")")).toBe("'=HYPERLINK(\"x\")");
    expect(csvSafe("+33 1 23")).toBe("'+33 1 23");
    expect(csvSafe("@SUM(A1)")).toBe("'@SUM(A1)");
  });
  it("keeps numbers and ordinary names", () => {
    expect(csvSafe(-46)).toBe("-46");
    expect(csvSafe("-1.5")).toBe("-1.5");
    expect(csvSafe("Bistro Vondel")).toBe("Bistro Vondel");
  });
  it("re-imports our own export unchanged", () => {
    const csv = toCsv([{ name: "=1+1", score: 22 }]);
    expect(parseCsv(csv)[0]).toEqual({ name: "=1+1", score: "22" });
  });
});

describe("invite links point only at the app's own addresses", () => {
  it("keeps a known address", () => {
    expect(inviteOrigin("https://vitals-cs.lovable.app")).toBe("https://vitals-cs.lovable.app");
  });
  it("replaces anything else with the main address", () => {
    expect(inviteOrigin("https://evil.example")).toBe("https://vitals.samybosvy.com");
    expect(inviteOrigin(undefined)).toBe("https://vitals.samybosvy.com");
  });
});
