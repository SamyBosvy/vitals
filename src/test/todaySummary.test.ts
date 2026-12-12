import { describe, expect, it } from "vitest";
import { todaySummary } from "@/lib/todaySummary";

const acc = (band: "green" | "amber" | "red" | null, renewalInDays: number | null, annual_revenue = 1000, openAlerts = 0) => ({ band, renewalInDays, annual_revenue, openAlerts });

describe("today summary", () => {
  it("counts amber and red renewals within 90 days and their revenue", () => {
    const s = todaySummary([acc("red", 10, 5000, 2), acc("amber", 90, 3000, 1), acc("green", 20, 9000), acc("red", 91, 7000, 1), acc("red", -5, 4000), acc(null, 10)], 3);
    expect(s).toEqual({ atRiskRenewals: 2, atStake: 8000, redRenewals: 1, needAttention: 3, overdueTasks: 3 });
  });
  it("is all zeros for an empty book", () => {
    expect(todaySummary([], 0)).toEqual({ atRiskRenewals: 0, atStake: 0, redRenewals: 0, needAttention: 0, overdueTasks: 0 });
  });
});
