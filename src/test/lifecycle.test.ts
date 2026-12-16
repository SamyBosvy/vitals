import { describe, expect, it } from "vitest";
import { lifecycle, timeToFirstPayment } from "@/lib/lifecycle";

describe("lifecycle", () => {
  it("counts accounts, revenue and red per stage in order", () => {
    const rows = lifecycle([{ stage: "Mature", annual_revenue: 100, contract_start: null, band: "red" }, { stage: "Mature", annual_revenue: 50, contract_start: null, band: "green" }, { stage: "Churned", annual_revenue: 10, contract_start: null, band: null }]);
    expect(rows.map((r) => r.stage)).toEqual(["Onboarding", "Adoption", "Mature", "At risk", "Churned"]);
    expect(rows[2]).toEqual({ stage: "Mature", accounts: 2, revenue: 150, red: 1 });
  });
  it("measures days to first payment", () => {
    const r = timeToFirstPayment(
      [{ id: "a", contract_start: "2026-03-10" }, { id: "b", contract_start: "2026-04-01" }, { id: "old", contract_start: "2024-01-01" }],
      [{ account_id: "a", month: "2026-03", tpv: 0 }, { account_id: "a", month: "2026-04", tpv: 5 }, { account_id: "b", month: "2026-04", tpv: 9 }, { account_id: "old", month: "2024-02", tpv: 1 }],
      "2026-01-01",
    );
    expect(r).toEqual({ median: 11, n: 2 });
  });
});
