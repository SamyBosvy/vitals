import { describe, expect, it } from "vitest";
import { buildTimeline } from "@/lib/timeline";

const empty = { activities: [], alertStates: [], runs: [], outcomes: [], products: [], scores: [], goals: [], today: "2026-12-09" };

describe("account timeline", () => {
  it("merges every source, newest first, and hides future dates", () => {
    const items = buildTimeline({
      ...empty,
      activities: [{ id: "a1", occurred_on: "2026-11-02", type: "call", summary: "Check-in", outcome: "" }],
      runs: [{ id: "r1", name: "At-risk rescue", name_fr: null, started_on: "2026-11-20", finished_on: "2026-12-01" }],
      products: [{ product: "online_checkout", activated_on: "2026-05-01" }, { product: "invoicing", activated_on: "2027-01-01" }],
      outcomes: [{ id: "o1", recorded_on: "2026-10-01", outcome: "Expanded", previous_revenue: 1000, new_revenue: 1400, churn_reason: null }],
      alertStates: [{ type: "no_contact", status: "resolved", note: "Called", updated_at: "2026-12-03T10:00:00Z", snoozed_until: null }],
    });
    expect(items.map((x) => `${x.date}:${x.kind}`)).toEqual([
      "2026-12-03:alert",
      "2026-12-01:playbook",
      "2026-11-20:playbook",
      "2026-11-02:activity",
      "2026-10-01:renewal",
      "2026-05-01:product",
    ]);
  });
  it("records one entry per score drop episode", () => {
    const scores = Array.from({ length: 40 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 9, 1 + i));
      return { day: d.toISOString().slice(0, 10), score: i < 20 ? 80 : 60 };
    });
    const drops = buildTimeline({ ...empty, scores }).filter((x) => x.kind === "score");
    expect(drops).toHaveLength(1);
    expect(drops[0]?.data).toEqual({ from: 80, to: 60 });
  });
  it("goals show when agreed and when met or missed", () => {
    const items = buildTimeline({ ...empty, goals: [{ id: "g", goal: "Grow TPV", status: "Met", agreed_on: "2026-03-01", due_on: "2026-09-01" }] });
    expect(items.map((x) => x.data.status)).toEqual(["Met", "agreed"]);
  });
});
