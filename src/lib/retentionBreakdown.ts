// Retention split by a dimension (segment, country, sector, CSM) and churn by tenure. Pure, no browser APIs.
import { retention } from "./health";

export type Dimension = "segment" | "country" | "sector" | "owner";
export type OutcomeRow = { account_id: string; outcome: string; previous_revenue: number; new_revenue: number; recorded_on: string; renewal_date: string | null };
export type AccountRow = { id: string; segment: string; country: string; sector: string; owner_id: string | null; contract_start: string | null };
export type BreakdownRow = { key: string; renewals: number; churned: number; starting: number; grr: number | null; nrr: number | null; churnRate: number };

/** Groups with fewer renewals than this are shown, but flagged as too small to read much into. */
export const SMALL_SAMPLE = 3;

function rowOf(key: string, list: OutcomeRow[]): BreakdownRow {
  const r = retention(list.map((o) => ({ previous_revenue: o.previous_revenue, new_revenue: o.new_revenue })));
  const churned = list.filter((o) => o.outcome === "Churned").length;
  return { key, renewals: list.length, churned, starting: r.starting, grr: r.grr, nrr: r.nrr, churnRate: list.length ? (churned / list.length) * 100 : 0 };
}

/** GRR, NRR and churn per group, biggest revenue up for renewal first. Outcomes whose account is unknown are left out. */
export function retentionBy(outcomes: OutcomeRow[], accounts: AccountRow[], dim: Dimension): BreakdownRow[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const groups = new Map<string, OutcomeRow[]>();
  for (const o of outcomes) {
    const a = byId.get(o.account_id);
    if (!a) continue;
    const key = (dim === "owner" ? a.owner_id : a[dim]) ?? "none";
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  return [...groups].map(([k, list]) => rowOf(k, list)).sort((x, y) => y.starting - x.starting || x.key.localeCompare(y.key));
}

export const TENURE_BUCKETS = ["lt1", "1to2", "2to3", "3plus"] as const;
export type Tenure = (typeof TENURE_BUCKETS)[number] | "unknown";

/** Whole years between contract start and the renewal (renewal date, else the day it was recorded). */
export function tenureAt(contractStart: string | null, o: { renewal_date: string | null; recorded_on: string }): Tenure {
  if (!contractStart) return "unknown";
  const end = o.renewal_date ?? o.recorded_on;
  const years = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${contractStart}T00:00:00Z`)) / (365.25 * 86_400_000);
  if (!Number.isFinite(years) || years < 0) return "unknown";
  return years < 1 ? "lt1" : years < 2 ? "1to2" : years < 3 ? "2to3" : "3plus";
}

/** Churn rate by tenure at renewal, in bucket order; buckets with no renewals are left out. */
export function churnByTenure(outcomes: OutcomeRow[], accounts: AccountRow[]): BreakdownRow[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const groups = new Map<Tenure, OutcomeRow[]>();
  for (const o of outcomes) {
    const a = byId.get(o.account_id);
    if (!a) continue;
    const k = tenureAt(a.contract_start, o);
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  return [...TENURE_BUCKETS, "unknown" as const].filter((k) => groups.has(k)).map((k) => rowOf(k, groups.get(k) ?? []));
}
