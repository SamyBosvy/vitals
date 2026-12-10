// Renewal forecast: what is likely to renew, what is at risk and what could grow. Pure.
import type { Band } from "./health";

/** Chance of renewing at today's revenue, by health band. Shown to the user next to every forecast figure. */
export const RENEW_CHANCE: Record<Band, number> = { green: 0.95, amber: 0.75, red: 0.4 };

export type ForecastLine = { revenue: number; band: Band | null; upside: number };
export type Forecast = { commit: number; atRisk: number; upside: number; expected: number; count: number };

export function forecast(lines: ForecastLine[]): Forecast {
  const out: Forecast = { commit: 0, atRisk: 0, upside: 0, expected: 0, count: lines.length };
  for (const l of lines) {
    const band = l.band ?? "amber";
    if (band === "green") out.commit += l.revenue;
    else out.atRisk += l.revenue;
    out.upside += l.upside;
    out.expected += l.revenue * RENEW_CHANCE[band];
  }
  out.expected = Math.round(out.expected);
  return out;
}
