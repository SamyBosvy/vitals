// Win-back list: which churned merchants are worth approaching again, when, and with what angle. Pure, no browser APIs.
export const WINBACK = {
  /** Too soon before this: the decision is fresh and outreach reads as pushy. */
  minMonths: 3,
  /** After this the relationship has gone cold; still listed, ranked last. */
  maxMonths: 18,
} as const;

/** Reasons where there is nothing to win back. */
export const NOT_WINNABLE: readonly string[] = ["Went out of business", "Acquired"];

export type WinbackStatus = "ready" | "too_soon" | "cold" | "not_winnable";
export type WinbackRow = { id: string; reason: string | null; churnedOn: string | null; months: number | null; lost: number; status: WinbackStatus; running: boolean };

/** Whole months between two ISO dates (floor), or null when the start is unknown. */
export function monthsBetween(from: string | null, to: string): number | null {
  if (!from) return null;
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return null;
  const m = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  return m < 0 ? null : m;
}

export function winbackStatus(reason: string | null, months: number | null): WinbackStatus {
  if (reason && NOT_WINNABLE.includes(reason)) return "not_winnable";
  if (months === null) return "ready";
  if (months < WINBACK.minMonths) return "too_soon";
  if (months > WINBACK.maxMonths) return "cold";
  return "ready";
}

const ORDER: Record<WinbackStatus, number> = { ready: 0, too_soon: 1, cold: 2, not_winnable: 3 };

/**
 * One row per churned account. Revenue lost is the revenue before the last churned renewal,
 * else the account's annual revenue. Ready first, then by revenue lost.
 */
export function winbackList(
  accounts: { id: string; stage: string; churn_reason: string | null; churned_on: string | null; annual_revenue: number }[],
  outcomes: { account_id: string; outcome: string; previous_revenue: number; recorded_on: string; churn_reason: string | null }[],
  runningIds: ReadonlySet<string>,
  today: string,
): WinbackRow[] {
  return accounts
    .filter((a) => a.stage === "Churned")
    .map((a) => {
      const last = outcomes.filter((o) => o.account_id === a.id && o.outcome === "Churned").sort((x, y) => y.recorded_on.localeCompare(x.recorded_on))[0];
      const reason = a.churn_reason ?? last?.churn_reason ?? null;
      const churnedOn = a.churned_on ?? last?.recorded_on ?? null;
      const months = monthsBetween(churnedOn, today);
      return { id: a.id, reason, churnedOn, months, lost: last ? Number(last.previous_revenue) : Number(a.annual_revenue), status: winbackStatus(reason, months), running: runningIds.has(a.id) };
    })
    .sort((x, y) => ORDER[x.status] - ORDER[y.status] || y.lost - x.lost || x.id.localeCompare(y.id));
}

/** The opening angle for a win-back conversation, by churn reason. Keys map to i18n text in the page. */
export type Angle = "price" | "feature" | "adoption" | "support" | "competitor" | "other";
export function angleOf(reason: string | null): Angle {
  switch (reason) {
    case "Price": return "price";
    case "Missing feature": return "feature";
    case "Poor adoption": return "adoption";
    case "Support experience": return "support";
    case "Moved to competitor": return "competitor";
    default: return "other";
  }
}
