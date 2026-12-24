// Lifecycle funnel: accounts and revenue per stage, and how long new merchants take to process
// their first payment (contract start → first month with TPV). Pure.
import { STAGES } from "./constants";

export type LifeAccount = { stage: string; annual_revenue: number; contract_start: string | null; band: string | null };
export type StageRow = { stage: string; accounts: number; revenue: number; red: number };

export function lifecycle(accounts: LifeAccount[]): StageRow[] {
  return STAGES.map((stage) => {
    const list = accounts.filter((a) => a.stage === stage);
    return { stage, accounts: list.length, revenue: list.reduce((s, a) => s + a.annual_revenue, 0), red: list.filter((a) => a.band === "red").length };
  });
}

/** Median days from contract start to the first month with payment volume, for contracts started since `since`. */
export function timeToFirstPayment(accounts: { id: string; contract_start: string | null }[], tpv: { account_id: string; month: string; tpv: number }[], since: string): { median: number | null; n: number } {
  const first = new Map<string, string>();
  for (const r of tpv) {
    if (Number(r.tpv) <= 0) continue;
    const cur = first.get(r.account_id);
    if (!cur || r.month < cur) first.set(r.account_id, r.month);
  }
  const days = accounts
    .filter((a) => a.contract_start && a.contract_start >= since && first.has(a.id))
    .map((a) => {
      // Months are stored as their first day (YYYY-MM-01).
      const m = (first.get(a.id) as string).slice(0, 7);
      const start = a.contract_start as string;
      // A month is counted from its first day, or from the contract start if that is later.
      const firstDay = `${m}-01` < start ? start : `${m}-01`;
      return Math.round((Date.parse(firstDay) - Date.parse(start)) / 86_400_000);
    })
    .sort((a, b) => a - b);
  if (!days.length) return { median: null, n: 0 };
  const mid = days.length % 2 ? days[(days.length - 1) / 2]! : (days[days.length / 2 - 1]! + days[days.length / 2]!) / 2;
  return { median: mid, n: days.length };
}
