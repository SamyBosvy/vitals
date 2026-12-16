import { describe, expect, it } from "vitest";
import { modelCheck } from "@/lib/modelCheck";

const o = (id: string, outcome: string, renewal = "2026-12-01") => ({ account_id: id, outcome, renewal_date: renewal, previous_revenue: 1000, new_revenue: outcome === "Churned" ? 0 : 1000 });
const h = (id: string, day: string, score: number) => ({ account_id: id, day, score });

describe("health model check", () => {
  it("reads the score closest to 60 days before renewal, inside 90–30 days", () => {
    const r = modelCheck([o("a", "Churned")], [h("a", "2026-09-01", 90), h("a", "2026-10-01", 30), h("a", "2026-10-05", 80), h("a", "2026-11-20", 20)], new Map([["a", "A"]]));
    expect(r.rows[0]).toMatchObject({ name: "A", score: 30, band: "red", verdict: "caught" });
  });
  it("counts renewals with no score in the window apart", () => {
    const r = modelCheck([o("a", "Renewed"), { ...o("b", "Renewed"), renewal_date: null }], [h("a", "2026-11-25", 50)], new Map());
    expect(r.noScore).toBe(2);
    expect(r.rows).toHaveLength(0);
    expect(r.hitRate).toBeNull();
  });
  it("builds the confusion counts, hit rate, precision and bad rate by band", () => {
    const outs = [o("c1", "Churned"), o("c2", "Downgraded"), o("m", "Churned"), o("f", "Renewed"), o("g1", "Renewed"), o("g2", "Expanded")];
    const hist = [h("c1", "2026-10-02", 20), h("c2", "2026-10-02", 55), h("m", "2026-10-02", 80), h("f", "2026-10-02", 60), h("g1", "2026-10-02", 90), h("g2", "2026-10-02", 75)];
    const r = modelCheck(outs, hist, new Map());
    expect([r.caught, r.missed, r.falseAlarm, r.clear]).toEqual([2, 1, 1, 2]);
    expect(r.hitRate).toBe(66.7);
    expect(r.precision).toBe(66.7);
    expect(r.byBand).toEqual([
      { band: "green", renewals: 3, bad: 1, badRate: 33.3 },
      { band: "amber", renewals: 2, bad: 1, badRate: 50 },
      { band: "red", renewals: 1, bad: 1, badRate: 100 },
    ]);
  });
});
