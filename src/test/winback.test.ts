import { describe, expect, it } from "vitest";
import { angleOf, monthsBetween, winbackList, winbackStatus } from "@/lib/winback";

describe("win-back", () => {
  it("counts whole months", () => {
    expect(monthsBetween("2026-03-10", "2026-12-10")).toBe(9);
    expect(monthsBetween("2026-03-11", "2026-12-10")).toBe(8);
    expect(monthsBetween(null, "2026-12-10")).toBeNull();
    expect(monthsBetween("2027-01-01", "2026-12-10")).toBeNull();
  });
  it("sets the window and skips reasons with nothing to win back", () => {
    expect(winbackStatus("Price", 1)).toBe("too_soon");
    expect(winbackStatus("Price", 3)).toBe("ready");
    expect(winbackStatus("Price", 19)).toBe("cold");
    expect(winbackStatus("Went out of business", 6)).toBe("not_winnable");
    expect(winbackStatus("Acquired", null)).toBe("not_winnable");
  });
  it("ranks ready accounts first, then by revenue lost", () => {
    const acc = (id: string, reason: string, churned_on: string, rev: number, stage = "Churned") => ({ id, stage, churn_reason: reason, churned_on, annual_revenue: rev });
    const rows = winbackList(
      [acc("a", "Price", "2026-06-01", 1000), acc("b", "Missing feature", "2026-03-01", 5000), acc("c", "Price", "2026-11-20", 9000), acc("d", "Went out of business", "2026-04-01", 20000), acc("e", "Price", "2026-01-01", 1, "Mature")],
      [{ account_id: "a", outcome: "Churned", previous_revenue: 4000, recorded_on: "2026-06-01", churn_reason: "Price" }],
      new Set(["b"]),
      "2026-12-10",
    );
    expect(rows.map((r) => [r.id, r.status])).toEqual([["b", "ready"], ["a", "ready"], ["c", "too_soon"], ["d", "not_winnable"]]);
    expect(rows[1]?.lost).toBe(4000);
    expect(rows[0]?.running).toBe(true);
  });
  it("picks an angle per reason", () => {
    expect(angleOf("Price")).toBe("price");
    expect(angleOf("Support experience")).toBe("support");
    expect(angleOf(null)).toBe("other");
  });
});
