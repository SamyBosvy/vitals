// Talking points for a merchant call, from the account's own data. Pure; the UI translates the keys.
export type TalkingPoint =
  | { key: "billing" }
  | { key: "tpv_down"; pct: number }
  | { key: "complaints"; n: number }
  | { key: "renewal"; days: number; review: boolean }
  | { key: "contact_left" }
  | { key: "inactive"; product: string }
  | { key: "expansion"; product: string }
  | { key: "goal"; goal: string; due: string }
  | { key: "no_login"; days: number }
  | { key: "chargebacks"; rate: number }
  | { key: "open_question" };

export function talkingPoints(a: {
  trend: number | null;
  renewalInDays: number | null;
  reviewPrepared: boolean;
  signals: { billing_status: string; complaints: number; main_contact_left: boolean; chargeback_rate: number; lastLoginDays: number | null } | null;
  products: { product: string; active_30d: boolean }[];
  nextProduct: string | null;
  goals: { goal: string; status: string; due_on: string | null }[];
  today: string;
}, max = 3): TalkingPoint[] {
  const out: TalkingPoint[] = [];
  const s = a.signals;
  if (s?.billing_status === "Overdue") out.push({ key: "billing" });
  if (s?.main_contact_left) out.push({ key: "contact_left" });
  if (a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90) out.push({ key: "renewal", days: a.renewalInDays, review: a.reviewPrepared });
  if (a.trend !== null && a.trend <= -10) out.push({ key: "tpv_down", pct: Math.round(-a.trend) });
  if (s && s.complaints > 0) out.push({ key: "complaints", n: s.complaints });
  if (s && s.chargeback_rate > 1) out.push({ key: "chargebacks", rate: s.chargeback_rate });
  const idle = a.products.find((p) => !p.active_30d);
  if (idle) out.push({ key: "inactive", product: idle.product });
  const soon = a.goals
    .filter((g) => g.status === "On track" && g.due_on && g.due_on >= a.today)
    .sort((x, y) => (x.due_on ?? "").localeCompare(y.due_on ?? ""))[0];
  if (soon?.due_on) out.push({ key: "goal", goal: soon.goal, due: soon.due_on });
  if (s?.lastLoginDays !== null && s?.lastLoginDays !== undefined && s.lastLoginDays > 30) out.push({ key: "no_login", days: s.lastLoginDays });
  if (a.nextProduct) out.push({ key: "expansion", product: a.nextProduct });
  if (out.length < max) out.push({ key: "open_question" });
  return out.slice(0, max);
}
