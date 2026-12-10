import { describe, expect, it } from "vitest";
import { NO_FILTERS, daysToQuarterEnd, filterAccounts, sortAccounts } from "@/lib/accountFilter";

const acc = (id: string, o: Partial<Parameters<typeof filterAccounts>[0][number]> = {}) => ({
  id, name: id, owner_id: "u1", stage: "Mature", country: "FR", segment: "SMB", health: { band: "green", score: 80 },
  renewalInDays: 200, renewal_date: "2027-06-01", products: [{ product: "card_reader" }], expansions: [], latestTpv: 1000, annual_revenue: 500, alerts: [],
  ...o,
});

describe("accounts filters", () => {
  const rows = [
    acc("a", { health: { band: "red", score: 20 }, renewalInDays: 10, renewal_date: "2026-12-19" }),
    acc("b", { country: "IE", products: [{ product: "card_reader" }, { product: "online_checkout" }], expansions: [{}] }),
    acc("c", { stage: "Churned", health: null }),
  ];
  it("active accounts by default", () => expect(filterAccounts(rows, NO_FILTERS, "2026-12-09").map((r) => r.id)).toEqual(["a", "b"]));
  it("country, product held and product missing", () => {
    expect(filterAccounts(rows, { ...NO_FILTERS, country: "IE" }, "2026-12-09").map((r) => r.id)).toEqual(["b"]);
    expect(filterAccounts(rows, { ...NO_FILTERS, product: "no:online_checkout" }, "2026-12-09").map((r) => r.id)).toEqual(["a"]);
  });
  it("renewing this quarter and expansion candidates", () => {
    expect(filterAccounts(rows, { ...NO_FILTERS, renew: "quarter" }, "2026-12-09").map((r) => r.id)).toEqual(["a"]);
    expect(filterAccounts(rows, { ...NO_FILTERS, expansion: true }, "2026-12-09").map((r) => r.id)).toEqual(["b"]);
  });
  it("contact search narrows to matching accounts", () => expect(filterAccounts(rows, NO_FILTERS, "2026-12-09", new Set(["b"])).map((r) => r.id)).toEqual(["b"]));
  it("quarter end", () => expect(daysToQuarterEnd("2026-12-09")).toBe(22));
  it("sorts both ways", () => {
    expect(sortAccounts(rows, "score", "asc").map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(sortAccounts(rows, "score", "desc").map((r) => r.id)).toEqual(["c", "b", "a"]);
  });
});
