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

import { portfolioTrend as trendOf } from "@/lib/trends";
describe("portfolio trend snapshots", () => {
  it("skips days that only hold a few accounts", () => {
    const accounts = ["a", "b", "c", "d", "e"].map((id) => ({ id, annual_revenue: 1, renewal_date: null }));
    const full = accounts.map((a) => ({ account_id: a.id, day: "2026-12-02", score: 80 }));
    const sparse = [{ account_id: "a", day: "2026-12-01", score: 20 }];
    expect(trendOf([...sparse, ...full], accounts).map((p) => p.day)).toEqual(["2026-12-02"]);
  });
});

describe("revenue at risk with past renewals", () => {
  it("counts a renewal that has since happened, at the revenue it had then", () => {
    // "a" renewed on 1 Dec 2026 (outcome recorded), so its renewal_date has moved to next year.
    const accounts = [{ id: "a", annual_revenue: 1200, renewal_date: "2027-12-01" }];
    const rows = [
      { account_id: "a", day: "2026-10-01", score: 50 },
      { account_id: "a", day: "2026-12-10", score: 50 },
    ];
    const outcomes = [{ account_id: "a", renewal_date: "2026-12-01", previous_revenue: 1000 }];
    expect(trendOf(rows, accounts, outcomes).map((p) => p.atRisk)).toEqual([1000, 0]);
    expect(trendOf(rows, accounts).map((p) => p.atRisk)).toEqual([0, 0]);
  });
});
