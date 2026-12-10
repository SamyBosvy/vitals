import { describe, expect, it } from "vitest";
import { portfolioTrend } from "@/lib/trends";

describe("portfolio trend", () => {
  it("counts bands, averages scores and adds up revenue at risk per day", () => {
    const accounts = [
      { id: "a", annual_revenue: 1000, renewal_date: "2026-12-20" },
      { id: "b", annual_revenue: 500, renewal_date: "2027-06-01" },
    ];
    const rows = [
      { account_id: "a", day: "2026-12-01", score: 50 },
      { account_id: "b", day: "2026-12-01", score: 80 },
      { account_id: "a", day: "2026-11-01", score: 75 },
      { account_id: "b", day: "2026-11-01", score: 30 },
      { account_id: "gone", day: "2026-11-01", score: 10 },
    ];
    expect(portfolioTrend(rows, accounts)).toEqual([
      { day: "2026-11-01", green: 1, amber: 0, red: 1, avg: 52.5, atRisk: 0 },
      { day: "2026-12-01", green: 1, amber: 1, red: 0, avg: 65, atRisk: 1000 },
    ]);
  });
});
