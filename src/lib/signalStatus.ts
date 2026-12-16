// Colour for each signal tile. The thresholds mirror the health score in health.ts, so a red tile
// is always something that is costing the account points. NPS and logins per week are not scored.
import { daysBetween } from "./health";

export type Tone = "good" | "watch" | "bad" | "neutral";
export type SignalValues = {
  logins_per_week: number; last_login: string | null; tickets_opened: number; tickets_escalated: number; complaints: number;
  csat: number | null; nps: number | null; billing_status: string; chargeback_rate: number; last_contact: string | null; main_contact_left: boolean;
};
export type SignalKey = keyof SignalValues;

export function toneOf(key: SignalKey, s: SignalValues, today: string): Tone {
  switch (key) {
    case "last_login": {
      if (!s.last_login) return "bad";
      const d = daysBetween(s.last_login, today);
      return d > 30 ? "bad" : d > 14 ? "watch" : "good";
    }
    case "last_contact": {
      if (!s.last_contact) return "bad";
      const d = daysBetween(s.last_contact, today);
      return d > 60 ? "bad" : d > 30 ? "watch" : "good";
    }
    case "tickets_opened": return s.tickets_opened >= 6 ? "bad" : s.tickets_opened > 2 ? "watch" : "good";
    case "tickets_escalated": return s.tickets_escalated >= 2 ? "bad" : s.tickets_escalated === 1 ? "watch" : "good";
    case "complaints": return s.complaints >= 2 ? "bad" : s.complaints === 1 ? "watch" : "good";
    case "csat": return s.csat === null ? "neutral" : s.csat < 3 ? "bad" : s.csat < 3.5 ? "watch" : "good";
    case "billing_status": return s.billing_status === "Overdue" ? "bad" : "good";
    case "chargeback_rate": return s.chargeback_rate > 1 ? "bad" : s.chargeback_rate > 0.5 ? "watch" : "good";
    case "main_contact_left": return s.main_contact_left ? "bad" : "good";
    default: return "neutral";
  }
}

/** Change against the previous history point, for numeric signals; null when there's nothing to compare. */
export function deltaOf(now: number | null, before: number | null | undefined): number | null {
  if (now === null || before === null || before === undefined) return null;
  const d = Math.round((now - before) * 100) / 100;
  return d === 0 ? null : d;
}

/** For each numeric signal, whether a rise is good news (true), bad news (false) or neither (null). */
export const UP_IS_GOOD: Partial<Record<SignalKey, boolean | null>> = {
  logins_per_week: true, csat: true, nps: true, tickets_opened: false, tickets_escalated: false, complaints: false, chargeback_rate: false,
};

/** Signals older than this are flagged: a score built on old data can look healthier than the merchant is. */
export const STALE_AFTER_DAYS = 30;
export function staleDays(asOf: string | null | undefined, today: string): number | null {
  if (!asOf) return null;
  const d = Math.round((Date.parse(today) - Date.parse(asOf.slice(0, 10))) / 86_400_000);
  return d > STALE_AFTER_DAYS ? d : null;
}
