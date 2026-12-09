import { describe, expect, it } from "vitest";
import { computeValue, monthsBetween, periodOf, reviewPrepared } from "@/lib/value";

const today = "2026-12-09";
const months = (from: string, n: number, f: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(from + "T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + i);
    return { month: d.toISOString().slice(0, 10), tpv: f(i) };
  });

describe("value review period", () => {
  it("last 12 months ends with the last full month", () => {
    expect(periodOf("12m", today, null)).toEqual({ from: "2025-12-01", to: "2026-11-01", months: 12 });
  });
  it("since contract start", () => {
    expect(periodOf("contract", today, "2026-03-15")).toEqual({ from: "2026-03-01", to: "2026-11-01", months: 9 });
  });
  it("custom period is clamped to the last full month", () => {
    expect(periodOf("custom", today, null, { from: "2026-06-01", to: "2027-02-01" })).toEqual({ from: "2026-06-01", to: "2026-11-01", months: 6 });
  });
  it("counts months inclusively", () => expect(monthsBetween("2026-01-01", "2026-12-01")).toBe(12));
});

describe("value delivered", () => {
  const period = periodOf("12m", today, null);
  const base = { period, products: [], history: [], goals: [] };
  it("sums TPV and compares with the previous 12 months", () => {
    const v = computeValue({ ...base, tpv: [...months("2024-12-01", 12, () => 100), ...months("2025-12-01", 12, () => 125)] });
    expect(v.tpv).toBe(1500);
    expect(v.tpvPrevious).toBe(1200);
    expect(v.growthPct).toBeCloseTo(25);
  });
  it("no growth figure when the previous period is incomplete", () => {
    const v = computeValue({ ...base, tpv: months("2025-12-01", 12, () => 100) });
    expect(v.tpv).toBe(1200);
    expect(v.growthPct).toBeNull();
  });
  it("not enough data when the period has no TPV", () => {
    expect(computeValue({ ...base, tpv: [] }).tpv).toBeNull();
  });
  it("products adopted in the period and channel shares", () => {
    const v = computeValue({
      ...base,
      tpv: [],
      products: [
        { product: "card_reader", activated_on: "2023-01-10", monthly_tpv: 75 },
        { product: "online_checkout", activated_on: "2026-04-02", monthly_tpv: 25 },
      ],
    });
    expect(v.adopted).toEqual([{ product: "online_checkout", activated_on: "2026-04-02" }]);
    expect(v.channels.map((c) => Math.round(c.share))).toEqual([75, 25]);
  });
  it("support, CSAT and chargeback trends from the signal history", () => {
    const history = [
      { as_of: "2026-01-09", tickets_opened: 1, tickets_escalated: 0, complaints: 0, csat: 3.9, chargeback_rate: 0.6 },
      { as_of: "2026-06-09", tickets_opened: 2, tickets_escalated: 1, complaints: 1, csat: 4.2, chargeback_rate: 0.4 },
      { as_of: "2026-12-09", tickets_opened: 0, tickets_escalated: 0, complaints: 0, csat: 4.6, chargeback_rate: 0.2 },
      { as_of: "2025-06-09", tickets_opened: 9, tickets_escalated: 9, complaints: 9, csat: 1, chargeback_rate: 5 },
    ];
    const v = computeValue({ ...base, tpv: [], history });
    expect([v.ticketsOpened, v.ticketsEscalated, v.complaints]).toEqual([3, 1, 1]);
    expect([v.csatFirst, v.csatLast]).toEqual([3.9, 4.6]);
    expect([v.chargebackFirst, v.chargebackLast]).toEqual([0.6, 0.2]);
  });
  it("counts goals by status", () => {
    const v = computeValue({ ...base, tpv: [], goals: [{ status: "Met" }, { status: "Met" }, { status: "Missed" }, { status: "Dropped" }] });
    expect(v.goals).toEqual({ met: 2, onTrack: 0, missed: 1 });
  });
});

describe("value review prepared", () => {
  it("counts a review done in the 120 days before renewal", () => {
    expect(reviewPrepared("2026-11-01", "2027-01-15")).toBe(true);
    expect(reviewPrepared("2026-06-01", "2027-01-15")).toBe(false);
    expect(reviewPrepared(null, "2027-01-15")).toBe(false);
  });
});

import { groupAlerts } from "@/lib/priority";
import type { AlertType } from "@/lib/health";
describe("alert priority", () => {
  const acc = (id: string, rev: number, renewalInDays: number | null = null) => ({ id, annual_revenue: rev, renewalInDays });
  it("groups alerts per account and ranks by revenue × severity × count", () => {
    const g = groupAlerts(
      [
        { account: acc("small", 1000), alerts: [{ type: "score_drop" as AlertType, state: "open" }] },
        { account: acc("big", 20000), alerts: [{ type: "no_contact" as AlertType, state: "open" }, { type: "tpv_drop" as AlertType, state: "open" }] },
        { account: acc("quiet", 50000), alerts: [{ type: "no_contact" as AlertType, state: "snoozed" }] },
      ],
      "open",
    );
    expect(g.map((x) => x.account.id)).toEqual(["big", "small"]);
    expect(g[0]?.alerts.map((x) => x.type)).toEqual(["tpv_drop", "no_contact"]);
  });
  it("a close renewal raises priority", () => {
    const g = groupAlerts(
      [
        { account: acc("later", 10000, 85), alerts: [{ type: "renewal_risk" as const, state: "open" }] },
        { account: acc("soon", 10000, 5), alerts: [{ type: "renewal_risk" as const, state: "open" }] },
      ],
      "open",
    );
    expect(g[0]?.account.id).toBe("soon");
  });
});

import { suggestStage } from "@/lib/stage";
describe("stage suggestion", () => {
  const today = "2026-12-09";
  it("red accounts should be At risk", () => expect(suggestStage({ stage: "Mature", band: "red", contractStart: "2023-01-01", today })).toBe("At risk"));
  it("recovered accounts leave At risk", () => expect(suggestStage({ stage: "At risk", band: "green", contractStart: "2023-01-01", today })).toBe("Mature"));
  it("onboarding ends after 90 days", () => expect(suggestStage({ stage: "Onboarding", band: "amber", contractStart: "2026-06-01", today })).toBe("Adoption"));
  it("no suggestion when stage fits", () => expect(suggestStage({ stage: "Mature", band: "amber", contractStart: "2023-01-01", today })).toBeNull());
});
