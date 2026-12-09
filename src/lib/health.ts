// Pure rules: health score, alerts, expansion candidates and retention. No browser or server APIs.
import { B2B_SECTORS, ENTRY_PLAN, type ProductKey } from "./constants";

export type Weights = {
  tpv: number;
  adoption: number;
  support: number;
  engagement: number;
  billing: number;
};
export const DEFAULT_WEIGHTS: Weights = {
  tpv: 30,
  adoption: 20,
  support: 20,
  engagement: 15,
  billing: 15,
};
export type Band = "green" | "amber" | "red";
export type DriverKey =
  | "tpv_down"
  | "few_products"
  | "inactive_products"
  | "tickets"
  | "escalations"
  | "complaints"
  | "low_csat"
  | "no_login"
  | "no_contact"
  | "contact_left"
  | "overdue"
  | "chargebacks";
export type Driver = { key: DriverKey; component: keyof Weights; points: number; value: number };

export type SignalInput = {
  last_login: string | null;
  tickets_opened: number;
  tickets_escalated: number;
  complaints: number;
  csat: number | null;
  billing_status: string;
  chargeback_rate: number;
  last_contact: string | null;
  main_contact_left: boolean;
};

export function bandOf(score: number): Band {
  if (score >= 70) return "green";
  if (score >= 40) return "amber";
  return "red";
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** 3-month trend: average of the last 3 months against the 3 months before, in percent. */
export function tpvTrend(series: number[]): number | null {
  if (series.length < 6) return null;
  const last = series.slice(-3);
  const prev = series.slice(-6, -3);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const p = avg(prev);
  if (p <= 0) return null;
  return ((avg(last) - p) / p) * 100;
}

export type HealthInput = {
  trendPct: number | null;
  productsHeld: number;
  productsActive: number;
  productsAvailable: number;
  signals: SignalInput | null;
  today: string;
};
export type Health = { score: number; band: Band; drivers: Driver[] };

export function computeHealth(input: HealthInput, weights: Weights = DEFAULT_WEIGHTS, skip: ReadonlySet<DriverKey> = new Set()): Health {
  const total =
    weights.tpv + weights.adoption + weights.support + weights.engagement + weights.billing || 1;
  const raw: { key: DriverKey; component: keyof Weights; penalty: number; value: number }[] = [];
  const add = (component: keyof Weights, key: DriverKey, penalty: number, value: number) => {
    if (penalty > 0 && !skip.has(key)) raw.push({ key, component, penalty, value });
  };

  if (input.trendPct !== null && input.trendPct < 0) {
    add("tpv", "tpv_down", Math.min(100, -input.trendPct * 1.8), Math.round(-input.trendPct));
  }

  const held = input.productsHeld;
  const avail = Math.max(1, input.productsAvailable);
  if (held === 0) add("adoption", "few_products", 100, 0);
  else {
    add("adoption", "few_products", 50 * (1 - held / avail), held);
    const inactive = Math.max(0, held - input.productsActive);
    add("adoption", "inactive_products", 50 * (inactive / held), inactive);
  }

  const s = input.signals;
  if (s) {
    add("support", "tickets", Math.min(24, Math.max(0, s.tickets_opened - 2) * 6), s.tickets_opened);
    add("support", "escalations", Math.min(30, s.tickets_escalated * 15), s.tickets_escalated);
    add("support", "complaints", Math.min(50, s.complaints * 25), s.complaints);
    if (s.csat !== null && s.csat < 3.5) add("support", "low_csat", 15, s.csat);

    const loginDays = s.last_login ? daysBetween(s.last_login, input.today) : null;
    if (loginDays === null) add("engagement", "no_login", 33, -1);
    else if (loginDays > 30) add("engagement", "no_login", 33, loginDays);
    else if (loginDays > 14) add("engagement", "no_login", 15, loginDays);
    const contactDays = s.last_contact ? daysBetween(s.last_contact, input.today) : null;
    if (contactDays === null) add("engagement", "no_contact", 33, -1);
    else if (contactDays > 60) add("engagement", "no_contact", 50, contactDays);
    else if (contactDays > 30) add("engagement", "no_contact", 33, contactDays);
    if (s.main_contact_left) add("engagement", "contact_left", 34, 1);

    if (s.billing_status === "Overdue") add("billing", "overdue", 60, 1);
    if (s.chargeback_rate > 1) add("billing", "chargebacks", 40, s.chargeback_rate);
    else if (s.chargeback_rate > 0.5) add("billing", "chargebacks", 15, s.chargeback_rate);
  }

  // A component can never cost more than its full weight.
  const byComponent = new Map<keyof Weights, number>();
  for (const r of raw) byComponent.set(r.component, (byComponent.get(r.component) ?? 0) + r.penalty);
  let lost = 0;
  const drivers: Driver[] = raw.map((r) => {
    const sum = byComponent.get(r.component) ?? 0;
    const scale = sum > 100 ? 100 / sum : 1;
    const points = (r.penalty * scale * weights[r.component]) / total;
    lost += points;
    return { key: r.key, component: r.component, points: -points, value: r.value };
  });
  const score = Math.max(0, Math.min(100, Math.round(100 - lost)));
  drivers.sort((a, b) => a.points - b.points);
  return { score, band: bandOf(score), drivers: drivers.filter((d) => Math.round(d.points) !== 0) };
}

/** Points lost per component against its weight, for the score explainer. */
export function componentLoss(drivers: Driver[], weights: Weights): { component: keyof Weights; weight: number; lost: number }[] {
  const total = weights.tpv + weights.adoption + weights.support + weights.engagement + weights.billing || 1;
  return (Object.keys(weights) as (keyof Weights)[]).map((component) => ({
    component,
    weight: (weights[component] / total) * 100,
    lost: -drivers.filter((d) => d.component === component).reduce((s, d) => s + d.points, 0),
  }));
}

/**
 * What-if: fix one driver at a time, always the one that adds the most points, until the account is green.
 * Recomputes the full score each step, so component caps are respected.
 */
export function pathToGreen(input: HealthInput, weights: Weights = DEFAULT_WEIGHTS): { key: DriverKey; score: number }[] {
  const fixed = new Set<DriverKey>();
  const steps: { key: DriverKey; score: number }[] = [];
  let cur = computeHealth(input, weights);
  while (cur.band !== "green" && cur.drivers.length) {
    let best: { key: DriverKey; score: number } | null = null;
    for (const d of cur.drivers) {
      const next = computeHealth(input, weights, new Set([...fixed, d.key])).score;
      if (!best || next > best.score) best = { key: d.key, score: next };
    }
    if (!best) break;
    fixed.add(best.key);
    steps.push(best);
    cur = computeHealth(input, weights, fixed);
  }
  return steps;
}

export type AlertType =
  | "score_drop"
  | "tpv_drop"
  | "renewal_risk"
  | "no_contact"
  | "contact_left"
  | "billing_overdue"
  | "chargeback";
export type Alert = { type: AlertType; value: number };

export function detectAlerts(a: {
  score: number;
  band: Band;
  scoreBefore: number | null; // score 14 days ago
  trendPct: number | null;
  renewalInDays: number | null;
  signals: SignalInput | null;
  today: string;
}): Alert[] {
  const out: Alert[] = [];
  if (a.scoreBefore !== null && a.scoreBefore - a.score >= 10)
    out.push({ type: "score_drop", value: a.scoreBefore - a.score });
  if (a.trendPct !== null && a.trendPct <= -25)
    out.push({ type: "tpv_drop", value: Math.round(-a.trendPct) });
  if (a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90 && a.band !== "green")
    out.push({ type: "renewal_risk", value: a.renewalInDays });
  const s = a.signals;
  if (s) {
    const contactDays = s.last_contact ? daysBetween(s.last_contact, a.today) : null;
    if (contactDays === null || contactDays >= 30)
      out.push({ type: "no_contact", value: contactDays ?? -1 });
    if (s.main_contact_left) out.push({ type: "contact_left", value: 1 });
    if (s.billing_status === "Overdue") out.push({ type: "billing_overdue", value: 1 });
    if (s.chargeback_rate > 1) out.push({ type: "chargeback", value: s.chargeback_rate });
  }
  return out;
}

export const ALERT_PLAYBOOK: Record<AlertType, string> = {
  score_drop: "at_risk",
  tpv_drop: "at_risk",
  renewal_risk: "renewal",
  no_contact: "at_risk",
  contact_left: "contact_change",
  billing_overdue: "at_risk",
  chargeback: "at_risk",
};

export type ExpansionRules = {
  reader_no_checkout: { enabled: boolean; min_reader_tpv: number };
  checkout_no_invoicing: { enabled: boolean };
  growth_entry_plan: { enabled: boolean; min_growth_pct: number };
};
export const DEFAULT_RULES: ExpansionRules = {
  reader_no_checkout: { enabled: true, min_reader_tpv: 15000 },
  checkout_no_invoicing: { enabled: true },
  growth_entry_plan: { enabled: true, min_growth_pct: 20 },
};
export type ExpansionRule = keyof ExpansionRules;
export type Expansion = {
  rule: ExpansionRule;
  next: ProductKey | "plan_upgrade";
  estimate: number; // extra annual revenue, EUR
  value: number; // the number that triggered the rule
};

// Estimates are deliberately simple and shown in the app next to each figure.
export const ESTIMATE = {
  onlineShareOfReaderTpv: 0.25,
  onlineFee: 0.014,
  invoicingYearlyFee: 348,
  invoicingShareOfTpv: 0.1,
  invoicingFee: 0.008,
  growthPlanYearlyFee: 348,
  growthPlanRevenueUplift: 0.1,
};

export function findExpansions(
  a: {
    band: Band;
    sector: string;
    plan: string;
    annualRevenue: number;
    latestTpv: number;
    trendPct: number | null;
    products: { product: string; monthly_tpv: number }[];
  },
  rules: ExpansionRules = DEFAULT_RULES,
): Expansion[] {
  if (a.band === "red") return [];
  const out: Expansion[] = [];
  const has = (p: ProductKey) => a.products.some((x) => x.product === p);
  const reader = a.products.find((x) => x.product === "card_reader");
  if (
    rules.reader_no_checkout.enabled &&
    reader &&
    reader.monthly_tpv > rules.reader_no_checkout.min_reader_tpv &&
    !has("online_checkout")
  ) {
    out.push({
      rule: "reader_no_checkout",
      next: "online_checkout",
      value: reader.monthly_tpv,
      estimate: Math.round(
        reader.monthly_tpv * 12 * ESTIMATE.onlineShareOfReaderTpv * ESTIMATE.onlineFee,
      ),
    });
  }
  if (
    rules.checkout_no_invoicing.enabled &&
    has("online_checkout") &&
    !has("invoicing") &&
    B2B_SECTORS.includes(a.sector)
  ) {
    out.push({
      rule: "checkout_no_invoicing",
      next: "invoicing",
      value: a.latestTpv,
      estimate: Math.round(
        ESTIMATE.invoicingYearlyFee +
          a.latestTpv * 12 * ESTIMATE.invoicingShareOfTpv * ESTIMATE.invoicingFee,
      ),
    });
  }
  if (
    rules.growth_entry_plan.enabled &&
    a.plan === ENTRY_PLAN &&
    a.trendPct !== null &&
    a.trendPct >= rules.growth_entry_plan.min_growth_pct
  ) {
    out.push({
      rule: "growth_entry_plan",
      next: "plan_upgrade",
      value: Math.round(a.trendPct),
      estimate: Math.round(
        ESTIMATE.growthPlanYearlyFee + a.annualRevenue * ESTIMATE.growthPlanRevenueUplift,
      ),
    });
  }
  return out;
}

/** GRR = sum(min(new, previous)) / sum(previous). NRR = sum(new) / sum(previous). */
export function retention(outcomes: { previous_revenue: number; new_revenue: number }[]): {
  starting: number;
  grr: number | null;
  nrr: number | null;
} {
  const starting = outcomes.reduce((s, o) => s + o.previous_revenue, 0);
  if (starting <= 0) return { starting: 0, grr: null, nrr: null };
  const kept = outcomes.reduce((s, o) => s + Math.min(o.new_revenue, o.previous_revenue), 0);
  const now = outcomes.reduce((s, o) => s + o.new_revenue, 0);
  return { starting, grr: (kept / starting) * 100, nrr: (now / starting) * 100 };
}
