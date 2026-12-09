// Value review: what a merchant gained over a period, computed only from data already in the account. Pure.
import { PRODUCTS } from "./constants";

export type PeriodKind = "12m" | "contract" | "custom";
export type Period = { from: string; to: string; months: number }; // first day of first month, first day of last month (inclusive)

export const GOAL_METRICS = ["tpv", "online_share", "invoices_paid", "chargeback_rate", "none"] as const;
export const GOAL_SOURCES = ["Onboarding", "QBR", "Call"] as const;
export const GOAL_STATUSES = ["On track", "Met", "Missed", "Dropped"] as const;
export const VALUE_TASK = "Prepare value review";

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
export function addMonthsIso(d: string, n: number): string {
  const x = new Date(monthStart(d) + "T00:00:00Z");
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
}
export function monthsBetween(from: string, to: string): number {
  const a = new Date(monthStart(from) + "T00:00:00Z");
  const b = new Date(monthStart(to) + "T00:00:00Z");
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + 1;
}

/** Last full month is the month before today. */
export function periodOf(kind: PeriodKind, today: string, contractStart: string | null, custom?: { from: string; to: string }): Period {
  const last = addMonthsIso(today, -1);
  let from = addMonthsIso(last, -11);
  let to = last;
  if (kind === "contract" && contractStart) from = monthStart(contractStart) > last ? last : monthStart(contractStart);
  if (kind === "custom" && custom?.from && custom.to) {
    from = monthStart(custom.from);
    to = monthStart(custom.to) > last ? last : monthStart(custom.to);
    if (from > to) from = to;
  }
  return { from, to, months: monthsBetween(from, to) };
}

export type HistoryPoint = {
  as_of: string;
  tickets_opened: number;
  tickets_escalated: number;
  complaints: number;
  csat: number | null;
  chargeback_rate: number;
};
export type GoalLike = { status: string };

export type ValueReview = {
  period: Period;
  tpv: number | null; // null: no month of the period has data
  tpvMonths: number; // months of the period with data
  tpvPrevious: number | null; // same-length period before; null when not fully covered
  growthPct: number | null;
  channels: { product: string; share: number }[]; // current monthly TPV by product
  adopted: { product: string; activated_on: string }[]; // activated inside the period
  ticketsOpened: number | null;
  ticketsEscalated: number | null;
  complaints: number | null;
  csatFirst: number | null;
  csatLast: number | null;
  chargebackFirst: number | null;
  chargebackLast: number | null;
  goals: { met: number; onTrack: number; missed: number };
};

export function computeValue(input: {
  period: Period;
  tpv: { month: string; tpv: number }[];
  products: { product: string; activated_on: string | null; monthly_tpv: number }[];
  history: HistoryPoint[];
  goals: GoalLike[];
}): ValueReview {
  const { period } = input;
  const inRange = (m: string, from: string, to: string) => monthStart(m) >= from && monthStart(m) <= to;
  const cur = input.tpv.filter((x) => inRange(x.month, period.from, period.to));
  const prevFrom = addMonthsIso(period.from, -period.months);
  const prevTo = addMonthsIso(period.from, -1);
  const prev = input.tpv.filter((x) => inRange(x.month, prevFrom, prevTo));
  const sum = (xs: { tpv: number }[]) => xs.reduce((s, x) => s + x.tpv, 0);
  const tpv = cur.length ? sum(cur) : null;
  const tpvPrevious = prev.length === period.months ? sum(prev) : null;
  const growthPct = tpv !== null && cur.length === period.months && tpvPrevious ? ((tpv - tpvPrevious) / tpvPrevious) * 100 : null;

  const totalChannel = input.products.reduce((s, p) => s + p.monthly_tpv, 0);
  const channels = PRODUCTS.filter((k) => input.products.some((p) => p.product === k)).map((k) => ({
    product: k,
    share: totalChannel > 0 ? ((input.products.find((p) => p.product === k)?.monthly_tpv ?? 0) / totalChannel) * 100 : 0,
  }));
  const end = addMonthsIso(period.to, 1); // exclusive
  const adopted = input.products
    .filter((p): p is typeof p & { activated_on: string } => !!p.activated_on && p.activated_on >= period.from && p.activated_on < end)
    .map((p) => ({ product: p.product, activated_on: p.activated_on }))
    .sort((a, b) => a.activated_on.localeCompare(b.activated_on));

  // Each history row is a 30-day snapshot covering roughly the month before it; summing the snapshots in the period approximates the period's totals.
  const hist = input.history.filter((h) => h.as_of >= addMonthsIso(period.from, 1) && h.as_of < addMonthsIso(end, 1)).sort((a, b) => a.as_of.localeCompare(b.as_of));
  const total = (k: "tickets_opened" | "tickets_escalated" | "complaints") => (hist.length ? hist.reduce((s, h) => s + Number(h[k] ?? 0), 0) : null);
  const csats = hist.filter((h) => h.csat !== null).map((h) => Number(h.csat));
  const cbs = hist.map((h) => Number(h.chargeback_rate));
  const two = (xs: number[]): [number | null, number | null] => (xs.length >= 2 ? [xs[0] ?? null, xs[xs.length - 1] ?? null] : [null, xs[0] ?? null]);
  const [csatFirst, csatLast] = two(csats);
  const [chargebackFirst, chargebackLast] = two(cbs);

  return {
    period,
    tpv,
    tpvMonths: cur.length,
    tpvPrevious,
    growthPct,
    channels,
    adopted,
    ticketsOpened: total("tickets_opened"),
    ticketsEscalated: total("tickets_escalated"),
    complaints: total("complaints"),
    csatFirst,
    csatLast,
    chargebackFirst,
    chargebackLast,
    goals: {
      met: input.goals.filter((g) => g.status === "Met").length,
      onTrack: input.goals.filter((g) => g.status === "On track").length,
      missed: input.goals.filter((g) => g.status === "Missed").length,
    },
  };
}

/** A value review counts as prepared for a renewal when it was done in the 120 days before it. */
export function reviewPrepared(valueReviewOn: string | null, renewalDate: string | null): boolean {
  if (!valueReviewOn || !renewalDate) return false;
  const days = (Date.parse(renewalDate) - Date.parse(valueReviewOn)) / 86_400_000;
  return days >= 0 && days <= 120;
}
