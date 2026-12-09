import { describe, expect, it } from "vitest";
import { inviteRole, isOwnerEmail, normalizeEmail } from "@/lib/access-rules";
import { DEFAULT_RULES, DEFAULT_WEIGHTS, bandOf, computeHealth, detectAlerts, findExpansions, retention, tpvTrend, type SignalInput } from "@/lib/health";

const today = "2026-12-09";
const calm: SignalInput = { last_login: "2026-12-08", tickets_opened: 0, tickets_escalated: 0, complaints: 0, csat: 4.6, billing_status: "Paid", chargeback_rate: 0.1, last_contact: "2026-12-01", main_contact_left: false };
const health = (over: Partial<SignalInput>, trendPct: number | null = 0) =>
  computeHealth({ trendPct, productsHeld: 3, productsActive: 3, productsAvailable: 3, signals: { ...calm, ...over }, today }, DEFAULT_WEIGHTS);
const points = (h: ReturnType<typeof health>, key: string) => Math.round(h.drivers.find((d) => d.key === key)?.points ?? 0);

describe("health score", () => {
  it("uses the default weights 30/20/20/15/15", () => {
    expect(DEFAULT_WEIGHTS).toEqual({ tpv: 30, adoption: 20, support: 20, engagement: 15, billing: 15 });
  });
  it("bands: green 70-100, amber 40-69, red 0-39", () => {
    expect([bandOf(100), bandOf(70), bandOf(69), bandOf(40), bandOf(39), bandOf(0)]).toEqual(["green", "green", "amber", "amber", "red", "red"]);
  });
  it("a steady account scores 100", () => {
    expect(health({}).score).toBe(100);
  });
  it("matches the brief's driver examples", () => {
    expect(points(health({}, -28), "tpv_down")).toBe(-15); // −15: TPV down 28% over 3 months
    expect(points(health({ complaints: 2 }), "complaints")).toBe(-10); // −10: 2 complaints in the last 30 days
    expect(points(health({ last_login: "2026-11-05" }), "no_login")).toBe(-5); // −5: no login for 34 days
  });
  it("score equals 100 minus the driver points", () => {
    const h = health({ complaints: 2, last_login: "2026-11-05" }, -28);
    expect(h.score).toBe(70);
  });
  it("3-month trend compares the last 3 months with the 3 before", () => {
    expect(tpvTrend([100, 100, 100, 75, 75, 75])).toBeCloseTo(-25);
    expect(tpvTrend([100, 100])).toBeNull();
  });
});

describe("alerts", () => {
  const base = { score: 80, band: "green" as const, scoreBefore: 80, trendPct: 0, renewalInDays: 200, signals: calm, today };
  const types = (a: Parameters<typeof detectAlerts>[0]) => detectAlerts(a).map((x) => x.type);
  it("no alert on a steady account", () => expect(types(base)).toEqual([]));
  it("score drop of 10+ points in 14 days", () => {
    expect(types({ ...base, score: 70 })).toContain("score_drop");
    expect(types({ ...base, score: 71 })).not.toContain("score_drop");
  });
  it("TPV drop of 25%+ over 3 months", () => {
    expect(types({ ...base, trendPct: -25 })).toContain("tpv_drop");
    expect(types({ ...base, trendPct: -24.9 })).not.toContain("tpv_drop");
  });
  it("renewal within 90 days only when amber or red", () => {
    expect(types({ ...base, renewalInDays: 90, band: "amber" })).toContain("renewal_risk");
    expect(types({ ...base, renewalInDays: 90, band: "green" })).not.toContain("renewal_risk");
    expect(types({ ...base, renewalInDays: 91, band: "red" })).not.toContain("renewal_risk");
  });
  it("no meaningful contact for 30 days", () => {
    expect(types({ ...base, signals: { ...calm, last_contact: "2026-11-09" } })).toContain("no_contact");
    expect(types({ ...base, signals: { ...calm, last_contact: "2026-11-10" } })).not.toContain("no_contact");
  });
  it("main contact left, billing overdue, chargebacks above 1%", () => {
    expect(types({ ...base, signals: { ...calm, main_contact_left: true } })).toContain("contact_left");
    expect(types({ ...base, signals: { ...calm, billing_status: "Overdue" } })).toContain("billing_overdue");
    expect(types({ ...base, signals: { ...calm, chargeback_rate: 1.01 } })).toContain("chargeback");
    expect(types({ ...base, signals: { ...calm, chargeback_rate: 1 } })).not.toContain("chargeback");
  });
});

describe("expansion candidates", () => {
  const acc = { band: "green" as const, sector: "cafe", plan: "Growth", annualRevenue: 5000, latestTpv: 20000, trendPct: 5, products: [{ product: "card_reader", monthly_tpv: 20000 }] };
  const rules = (a: typeof acc) => findExpansions(a, DEFAULT_RULES).map((e) => e.rule);
  it("card-reader TPV above €15k/month with no online checkout", () => {
    expect(rules(acc)).toEqual(["reader_no_checkout"]);
    expect(rules({ ...acc, products: [{ product: "card_reader", monthly_tpv: 15000 }] })).toEqual([]);
    expect(rules({ ...acc, products: [...acc.products, { product: "online_checkout", monthly_tpv: 1 }] })).toEqual([]);
  });
  it("online checkout without invoicing, B2B sectors only", () => {
    const p = [{ product: "online_checkout", monthly_tpv: 9000 }];
    expect(rules({ ...acc, sector: "trades", products: p })).toEqual(["checkout_no_invoicing"]);
    expect(rules({ ...acc, sector: "cafe", products: p })).toEqual([]);
  });
  it("TPV up 20%+ over 3 months on the entry plan", () => {
    const p = [{ product: "online_checkout", monthly_tpv: 9000 }];
    expect(rules({ ...acc, plan: "Starter", trendPct: 20, products: p })).toEqual(["growth_entry_plan"]);
    expect(rules({ ...acc, plan: "Starter", trendPct: 19, products: p })).toEqual([]);
    expect(rules({ ...acc, plan: "Growth", trendPct: 30, products: p })).toEqual([]);
  });
  it("red accounts are never candidates", () => {
    expect(findExpansions({ ...acc, band: "red" as const }, DEFAULT_RULES)).toEqual([]);
  });
});

describe("retention", () => {
  it("GRR ignores upsell, NRR includes it", () => {
    const r = retention([
      { previous_revenue: 1000, new_revenue: 1200 }, // expanded
      { previous_revenue: 1000, new_revenue: 800 }, // downgraded
      { previous_revenue: 1000, new_revenue: 0 }, // churned
      { previous_revenue: 1000, new_revenue: 1000 }, // renewed
    ]);
    expect(r.grr).toBeCloseTo(70);
    expect(r.nrr).toBeCloseTo(75);
  });
});

describe("owner rule", () => {
  it("only the normalised OWNER_EMAIL is the owner", () => {
    expect(isOwnerEmail("  Samy.Bosvy@Gmail.com ", "samy.bosvy@gmail.com")).toBe(true);
    expect(isOwnerEmail("someone@else.com", "samy.bosvy@gmail.com")).toBe(false);
    expect(isOwnerEmail("someone@else.com", undefined)).toBe(false);
    expect(isOwnerEmail("", "")).toBe(false);
    expect(normalizeEmail(" A@B.Co ")).toBe("a@b.co");
  });
  it("an invite can never grant the owner role", () => {
    expect(inviteRole("owner")).toBe("csm");
    expect(inviteRole("viewer")).toBe("viewer");
  });
});

import { componentLoss, pathToGreen } from "@/lib/health";
describe("score explainer", () => {
  const input = {
    trendPct: -30,
    productsHeld: 1,
    productsActive: 1,
    productsAvailable: 3,
    signals: { last_login: "2026-12-01", tickets_opened: 1, tickets_escalated: 0, complaints: 2, csat: 4, billing_status: "Overdue", chargeback_rate: 0.2, last_contact: "2026-12-01", main_contact_left: false },
    today: "2026-12-09",
  };
  it("component losses add up to the points lost", () => {
    const h = computeHealth(input);
    const loss = componentLoss(h.drivers, DEFAULT_WEIGHTS);
    expect(Math.round(100 - loss.reduce((s, c) => s + c.lost, 0))).toBe(h.score);
    for (const c of loss) expect(c.lost).toBeLessThanOrEqual(c.weight + 1e-9);
  });
  it("the path to green fixes the biggest driver first and ends green", () => {
    const steps = pathToGreen(input);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]?.key).toBe("tpv_down");
    expect(steps.at(-1)?.score ?? 0).toBeGreaterThanOrEqual(70);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.score).toBeGreaterThanOrEqual(steps[i - 1]!.score);
  });
  it("green accounts need no steps", () => {
    expect(pathToGreen({ ...input, trendPct: 5, productsHeld: 3, productsActive: 3, signals: { ...input.signals, complaints: 0, billing_status: "Paid" } })).toEqual([]);
  });
});
