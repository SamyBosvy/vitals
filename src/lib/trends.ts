// Portfolio trend from daily stored scores. Pure.
import { bandOf } from "./health";

/** A day counts once it holds scores for at least this share of the busiest day's accounts. */
export const FULL_SNAPSHOT = 0.8;

export type TrendPoint = { day: string; green: number; amber: number; red: number; avg: number; atRisk: number };

/**
 * One point per stored day: accounts per band, average score, and revenue at risk
 * (amber or red accounts whose renewal falls in the 90 days after that day).
 * Past renewals come from the recorded outcomes: an account's renewal_date has already moved
 * to next year once it renewed, so without them every past day would look calmer than it was.
 */
export function portfolioTrend(
  rows: { account_id: string; day: string; score: number }[],
  accounts: { id: string; annual_revenue: number; renewal_date: string | null }[],
  outcomes: { account_id: string; renewal_date: string | null; previous_revenue: number }[] = [],
): TrendPoint[] {
  const acc = new Map(accounts.map((a) => [a.id, a]));
  // Every renewal per account, with the revenue that was up for renewal at the time.
  const renewals = new Map<string, { date: string; revenue: number }[]>();
  const addRenewal = (id: string, date: string | null, revenue: number) => {
    if (!date) return;
    const list = renewals.get(id);
    if (list) list.push({ date, revenue });
    else renewals.set(id, [{ date, revenue }]);
  };
  for (const a of accounts) addRenewal(a.id, a.renewal_date, Number(a.annual_revenue));
  for (const o of outcomes) addRenewal(o.account_id, o.renewal_date, Number(o.previous_revenue));
  const byDay = new Map<string, { account_id: string; score: number }[]>();
  for (const r of rows) {
    if (!acc.has(r.account_id)) continue;
    const list = byDay.get(r.day);
    if (list) list.push(r);
    else byDay.set(r.day, [r]);
  }
  const plus90 = (d: string) => {
    const x = new Date(d + "T00:00:00Z");
    x.setUTCDate(x.getUTCDate() + 90);
    return x.toISOString().slice(0, 10);
  };
  // Only days with a full snapshot: a day where only a few accounts have a stored score
  // (for example back-filled history of a merchant who later churned) would distort the averages.
  const most = Math.max(0, ...[...byDay.values()].map((l) => l.length));
  return [...byDay.entries()]
    .filter(([, list]) => list.length >= most * FULL_SNAPSHOT)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => {
      const p: TrendPoint = { day, green: 0, amber: 0, red: 0, avg: 0, atRisk: 0 };
      const end = plus90(day);
      let sum = 0;
      for (const r of list) {
        const band = bandOf(r.score);
        p[band]++;
        sum += r.score;
        if (band === "green") continue;
        const due = (renewals.get(r.account_id) ?? []).filter((x) => x.date >= day && x.date <= end).sort((x, y) => x.date.localeCompare(y.date))[0];
        if (due) p.atRisk += due.revenue;
      }
      p.avg = list.length ? Math.round((sum / list.length) * 10) / 10 : 0;
      return p;
    });
}
