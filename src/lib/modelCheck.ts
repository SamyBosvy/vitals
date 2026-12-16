// Health model check: did the score see trouble coming? Compares each recorded renewal with the
// account's stored score about 60 days before it. Pure, no browser APIs.
import { bandOf, type Band } from "./health";

/** The score read is the one closest to LOOK_BACK days before renewal, within the window below. */
export const LOOK_BACK = 60;
export const WINDOW = { from: 90, to: 30 } as const;

export type CheckOutcome = { account_id: string; outcome: string; renewal_date: string | null; previous_revenue: number; new_revenue: number };
export type CheckRow = CheckOutcome & { name: string; score: number; band: Band; atRisk: boolean; bad: boolean; verdict: "caught" | "missed" | "false_alarm" | "clear" };
export type ModelCheck = {
  rows: CheckRow[];
  noScore: number;
  caught: number;
  missed: number;
  falseAlarm: number;
  clear: number;
  /** Share of churned or downgraded renewals the score flagged amber or red beforehand. */
  hitRate: number | null;
  /** Share of amber or red flags that did end in churn or downgrade. */
  precision: number | null;
  byBand: { band: Band; renewals: number; bad: number; badRate: number | null }[];
};

const minus = (d: string, n: number) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() - n);
  return x.toISOString().slice(0, 10);
};
const isBad = (o: string) => o === "Churned" || o === "Downgraded";

export function modelCheck(outcomes: CheckOutcome[], history: { account_id: string; day: string; score: number }[], names: ReadonlyMap<string, string>): ModelCheck {
  const byAcc = new Map<string, { day: string; score: number }[]>();
  for (const h of history) {
    const l = byAcc.get(h.account_id);
    if (l) l.push(h);
    else byAcc.set(h.account_id, [h]);
  }
  const rows: CheckRow[] = [];
  let noScore = 0;
  for (const o of outcomes) {
    if (!o.renewal_date) { noScore++; continue; }
    const from = minus(o.renewal_date, WINDOW.from);
    const to = minus(o.renewal_date, WINDOW.to);
    const target = Date.parse(minus(o.renewal_date, LOOK_BACK));
    const pick = (byAcc.get(o.account_id) ?? [])
      .filter((h) => h.day >= from && h.day <= to)
      .sort((a, b) => Math.abs(Date.parse(a.day) - target) - Math.abs(Date.parse(b.day) - target) || a.day.localeCompare(b.day))[0];
    if (!pick) { noScore++; continue; }
    const band = bandOf(pick.score);
    const atRisk = band !== "green";
    const bad = isBad(o.outcome);
    rows.push({ ...o, name: names.get(o.account_id) ?? "", score: pick.score, band, atRisk, bad, verdict: atRisk ? (bad ? "caught" : "false_alarm") : bad ? "missed" : "clear" });
  }
  const n = (v: CheckRow["verdict"]) => rows.filter((r) => r.verdict === v).length;
  const caught = n("caught"), missed = n("missed"), falseAlarm = n("false_alarm"), clear = n("clear");
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const byBand = (["green", "amber", "red"] as const).map((band) => {
    const list = rows.filter((r) => r.band === band);
    const bad = list.filter((r) => r.bad).length;
    return { band, renewals: list.length, bad, badRate: pct(bad, list.length) };
  });
  return { rows, noScore, caught, missed, falseAlarm, clear, hitRate: pct(caught, caught + missed), precision: pct(caught, caught + falseAlarm), byBand };
}
