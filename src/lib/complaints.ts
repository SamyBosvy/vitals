// Merchant complaints: response deadlines and summary figures. Pure.
// PSD2 (Art. 101) gives payment service providers 15 business days to answer a complaint,
// up to 35 in exceptional cases with a holding reply. Weekends count as non-business days;
// public holidays are not modelled.

export const RESPONSE_BUSINESS_DAYS = 15;
export const EXCEPTIONAL_BUSINESS_DAYS = 35;
export const DUE_SOON_BUSINESS_DAYS = 3;
export const CATEGORIES = ["payouts", "fees", "chargebacks", "hardware", "account_access", "service", "other"] as const;
export const CHANNELS = ["email", "phone", "chat", "letter"] as const;
export const STATUSES = ["open", "resolved", "escalated"] as const;

export type Complaint = { id: string; account_id: string; opened_on: string; category: string; status: string; resolved_on: string | null; redress_eur: number };

const day = (d: string) => new Date(d + "T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The date `n` business days after `from` (weekends skipped). */
export function addBusinessDays(from: string, n: number): string {
  const d = day(from);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) left--;
  }
  return iso(d);
}

/** Business days from `from` to `to` (positive when `to` is later). */
export function businessDaysBetween(from: string, to: string): number {
  if (from === to) return 0;
  const sign = from < to ? 1 : -1;
  const a = day(sign > 0 ? from : to);
  const b = day(sign > 0 ? to : from);
  let n = 0;
  while (a < b) {
    a.setUTCDate(a.getUTCDate() + 1);
    const w = a.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n * sign;
}

export type Deadline = { due: string; left: number; state: "done" | "on_track" | "due_soon" | "overdue" };
export function deadlineOf(c: Pick<Complaint, "opened_on" | "status" | "resolved_on">, today: string): Deadline {
  const due = addBusinessDays(c.opened_on, RESPONSE_BUSINESS_DAYS);
  if (c.status === "resolved") return { due, left: 0, state: "done" };
  const left = businessDaysBetween(today, due);
  return { due, left, state: left < 0 ? "overdue" : left <= DUE_SOON_BUSINESS_DAYS ? "due_soon" : "on_track" };
}

export type ComplaintStats = { open: number; escalated: number; overdue: number; dueSoon: number; resolved12m: number; medianDaysToResolve: number | null; redress12m: number };
export function complaintStats(list: Complaint[], today: string): ComplaintStats {
  const yearAgo = iso(new Date(day(today).getTime() - 365 * 86_400_000));
  const live = list.filter((c) => c.status !== "resolved");
  const dl = live.map((c) => deadlineOf(c, today));
  const resolved = list.filter((c) => c.status === "resolved" && c.resolved_on && c.resolved_on >= yearAgo);
  const days = resolved.map((c) => businessDaysBetween(c.opened_on, c.resolved_on as string)).sort((a, b) => a - b);
  const mid = days.length ? (days.length % 2 ? days[(days.length - 1) / 2]! : (days[days.length / 2 - 1]! + days[days.length / 2]!) / 2) : null;
  return {
    open: live.filter((c) => c.status === "open").length,
    escalated: live.filter((c) => c.status === "escalated").length,
    overdue: dl.filter((d) => d.state === "overdue").length,
    dueSoon: dl.filter((d) => d.state === "due_soon").length,
    resolved12m: resolved.length,
    medianDaysToResolve: mid,
    redress12m: resolved.reduce((s, c) => s + Number(c.redress_eur), 0),
  };
}

/** Churn and downgrade rate for renewals with and without a complaint in the 90 days before. */
export function churnByComplaints(outcomes: { account_id: string; outcome: string; renewal_date: string | null }[], complaints: { account_id: string; opened_on: string }[]) {
  const acc = { with: { renewals: 0, bad: 0 }, without: { renewals: 0, bad: 0 } };
  for (const o of outcomes) {
    if (!o.renewal_date) continue;
    const from = iso(new Date(day(o.renewal_date).getTime() - 90 * 86_400_000));
    const had = complaints.some((c) => c.account_id === o.account_id && c.opened_on >= from && c.opened_on <= (o.renewal_date as string));
    const g = had ? acc.with : acc.without;
    g.renewals++;
    if (o.outcome === "Churned" || o.outcome === "Downgraded") g.bad++;
  }
  const rate = (g: { renewals: number; bad: number }) => (g.renewals ? Math.round((g.bad / g.renewals) * 1000) / 10 : null);
  return { with: { ...acc.with, rate: rate(acc.with) }, without: { ...acc.without, rate: rate(acc.without) } };
}
