// Portfolio trend from daily stored scores. Pure.
import { bandOf } from "./health";

export type TrendPoint = { day: string; green: number; amber: number; red: number; avg: number; atRisk: number };

/**
 * One point per stored day: accounts per band, average score, and revenue at risk
 * (amber or red accounts whose renewal falls in the 90 days after that day).
 */
export function portfolioTrend(
  rows: { account_id: string; day: string; score: number }[],
  accounts: { id: string; annual_revenue: number; renewal_date: string | null }[],
): TrendPoint[] {
  const acc = new Map(accounts.map((a) => [a.id, a]));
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
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => {
      const p: TrendPoint = { day, green: 0, amber: 0, red: 0, avg: 0, atRisk: 0 };
      const end = plus90(day);
      let sum = 0;
      for (const r of list) {
        const band = bandOf(r.score);
        p[band]++;
        sum += r.score;
        const a = acc.get(r.account_id);
        if (band !== "green" && a?.renewal_date && a.renewal_date >= day && a.renewal_date <= end) p.atRisk += a.annual_revenue;
      }
      p.avg = list.length ? Math.round((sum / list.length) * 10) / 10 : 0;
      return p;
    });
}
