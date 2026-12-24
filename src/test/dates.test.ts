import { describe, expect, it } from "vitest";
import { addYears, nextRenewal } from "@/lib/dates";
import { plain } from "@/lib/textSearch";
import { timeToFirstPayment } from "@/lib/lifecycle";
import { NO_FILTERS, activeFilters, sameView } from "@/lib/accountFilter";
import { agoText, daysText, renewalText } from "@/lib/i18n";

const en = (e: string, _f: string) => e;
const fr = (_e: string, f: string) => f;

describe("dates and wording", () => {
  it("keeps the anniversary across leap years", () => {
    expect(addYears("2027-03-01", 1)).toBe("2028-03-01");
    expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
  });
  it("always sets the next renewal in the future", () => {
    expect(nextRenewal("2026-12-20", "2026-12-24")).toBe("2027-12-20");
    expect(nextRenewal("2024-06-01", "2026-12-24")).toBe("2027-06-01");
    expect(nextRenewal(null, "2026-12-24")).toBe("2027-12-24");
  });
  it("searches without accents", () => {
    expect(plain(" Café de Gràcia ")).toBe("cafe de gracia");
  });
  it("counts first payment from stored first-of-month dates", () => {
    expect(timeToFirstPayment([{ id: "a", contract_start: "2026-03-15" }], [{ account_id: "a", month: "2026-05-01", tpv: 5 }], "2026-01-01")).toEqual({ median: 47, n: 1 });
  });
  it("writes singular, plural, today and late", () => {
    expect([daysText(en, 1), daysText(en, 2), daysText(fr, 1), daysText(fr, 2)]).toEqual(["1 day", "2 days", "1 jour", "2 jours"]);
    expect([agoText(en, 0), agoText(en, 1), agoText(fr, 3)]).toEqual(["today", "1 day ago", "il y a 3 jours"]);
    expect(renewalText(en, -5)).toBe("5 days late");
  });
  it("recognises the view on screen", () => {
    const fl = { ...NO_FILTERS, band: "risk" };
    expect(activeFilters(fl)).toBe(1);
    expect(sameView({ name: "x", filters: fl, sort: "score", dir: "asc" }, { filters: { ...fl }, sort: "score", dir: "asc" })).toBe(true);
    expect(sameView({ name: "x", filters: fl, sort: "score", dir: "asc" }, { filters: NO_FILTERS, sort: "score", dir: "asc" })).toBe(false);
  });
});
