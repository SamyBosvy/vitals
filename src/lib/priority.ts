// Ranks accounts with alerts: revenue at stake × how serious the worst alert is × how many alerts. Pure.
import type { AlertType } from "./health";

export const SEVERITY: Record<AlertType, number> = { score_drop: 0, tpv_drop: 1, renewal_risk: 2, billing_overdue: 3, contact_left: 4, chargeback: 5, no_contact: 6 };
export const WEIGHT: Record<AlertType, number> = { score_drop: 1, tpv_drop: 0.95, renewal_risk: 0.9, billing_overdue: 0.8, contact_left: 0.7, chargeback: 0.7, no_contact: 0.4 };

export type Grouped<A, L> = { account: A; alerts: L[]; priority: number };

export function groupAlerts<A extends { annual_revenue: number; renewalInDays: number | null }, L extends { type: AlertType; state: string }>(
  rows: { account: A; alerts: L[] }[],
  state: string,
): Grouped<A, L>[] {
  const out: Grouped<A, L>[] = [];
  for (const r of rows) {
    const alerts = r.alerts.filter((x) => x.state === state).sort((x, y) => SEVERITY[x.type] - SEVERITY[y.type]);
    const top = alerts[0];
    if (!top) continue;
    const renewal = alerts.some((x) => x.type === "renewal_risk") && r.account.renewalInDays !== null ? 1 + Math.max(0, 90 - r.account.renewalInDays) / 180 : 1;
    const priority = Math.max(1, r.account.annual_revenue) * WEIGHT[top.type] * (1 + 0.25 * (alerts.length - 1)) * renewal;
    out.push({ account: r.account, alerts, priority });
  }
  return out.sort((x, y) => y.priority - x.priority);
}
