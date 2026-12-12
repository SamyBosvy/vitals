// The one-line summary at the top of Today. Pure, no browser APIs.
export const SUMMARY_WINDOW_DAYS = 90;

export type SummaryAccount = { annual_revenue: number; band: "green" | "amber" | "red" | null; renewalInDays: number | null; openAlerts: number };
export type TodaySummary = { atRiskRenewals: number; atStake: number; redRenewals: number; needAttention: number; overdueTasks: number };

/**
 * At-risk renewals = amber or red accounts renewing within 90 days (the same rule as the
 * Accounts "at risk, renewing in 90 days" preset), with their annual revenue as what's at stake.
 */
export function todaySummary(accounts: SummaryAccount[], overdueTasks: number): TodaySummary {
  const renewing = accounts.filter((a) => a.band !== null && a.band !== "green" && a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= SUMMARY_WINDOW_DAYS);
  return {
    atRiskRenewals: renewing.length,
    atStake: renewing.reduce((s, a) => s + a.annual_revenue, 0),
    redRenewals: renewing.filter((a) => a.band === "red").length,
    needAttention: accounts.filter((a) => a.openAlerts > 0).length,
    overdueTasks,
  };
}
