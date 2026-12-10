import { describe, expect, it } from "vitest";
import { talkingPoints } from "@/lib/prep";

const base = {
  trend: 2, renewalInDays: 200, reviewPrepared: false,
  signals: { billing_status: "Paid", complaints: 0, main_contact_left: false, chargeback_rate: 0.1, lastLoginDays: 3 },
  products: [{ product: "card_reader", active_30d: true }], nextProduct: null, goals: [], today: "2026-12-09",
};

describe("call prep talking points", () => {
  it("puts money and relationship risks first, at most three", () => {
    const pts = talkingPoints({ ...base, trend: -30, renewalInDays: 40, signals: { ...base.signals, billing_status: "Overdue", complaints: 2 } });
    expect(pts.map((p) => p.key)).toEqual(["billing", "renewal", "tpv_down"]);
  });
  it("a healthy account gets a goal, an expansion idea and an open question", () => {
    const pts = talkingPoints({ ...base, nextProduct: "online_checkout", goals: [{ goal: "Grow 15%", status: "On track", due_on: "2027-02-01" }] });
    expect(pts.map((p) => p.key)).toEqual(["goal", "expansion", "open_question"]);
  });
});
