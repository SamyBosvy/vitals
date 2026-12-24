// What the in-app bell shows: alerts that appeared since you last looked, overdue tasks,
// and renewals that entered the 90-day window this week. Pure, no browser APIs.
export const RENEWAL_WINDOW = 90;
export const ENTERING_DAYS = 7;

export type BellAccount = { id: string; name: string; owner_id: string | null; annual_revenue: number; renewalInDays: number | null; stage: string; alerts: { type: string; state: string }[] };
export type BellTask = { id: string; account_id: string; title: string; title_fr?: string | null; due_date: string; owner_id: string | null; done_at: string | null };
export type BellResult = {
  newAlerts: { accountId: string; name: string; type: string; revenue: number }[];
  overdue: (BellTask & { name: string })[];
  entering: { accountId: string; name: string; days: number; revenue: number }[];
  count: number;
};

export const alertKey = (accountId: string, type: string) => `${accountId}:${type}`;

/** Keys of every open alert now; saved as "seen" when the user marks the bell as read. */
export function openAlertKeys(accounts: BellAccount[]): string[] {
  return accounts.flatMap((a) => a.alerts.filter((x) => x.state === "open").map((x) => alertKey(a.id, x.type))).sort();
}

/**
 * `seen` is the set saved at the last "mark as seen" (null on the first visit, when every open alert counts as new).
 * `owner` limits everything to one person's book (a CSM); null shows the whole workspace (lead, demo).
 */
export function bellItems(accounts: BellAccount[], tasks: BellTask[], today: string, seen: ReadonlySet<string> | null, owner: string | null): BellResult {
  const mine = accounts.filter((a) => a.stage !== "Churned" && (!owner || a.owner_id === owner));
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const newAlerts = mine
    .flatMap((a) => a.alerts.filter((x) => x.state === "open" && !seen?.has(alertKey(a.id, x.type))).map((x) => ({ accountId: a.id, name: a.name, type: x.type, revenue: a.annual_revenue })))
    .sort((x, y) => y.revenue - x.revenue || x.name.localeCompare(y.name));
  const overdue = tasks
    .filter((k) => !k.done_at && k.due_date < today && (!owner || k.owner_id === owner))
    .map((k) => ({ ...k, name: names.get(k.account_id) ?? "" }))
    .sort((x, y) => x.due_date.localeCompare(y.due_date));
  const entering = mine
    .filter((a) => a.renewalInDays !== null && a.renewalInDays <= RENEWAL_WINDOW && a.renewalInDays > RENEWAL_WINDOW - ENTERING_DAYS)
    .map((a) => ({ accountId: a.id, name: a.name, days: a.renewalInDays ?? 0, revenue: a.annual_revenue }))
    .sort((x, y) => x.days - y.days);
  return { newAlerts, overdue, entering, count: newAlerts.length + overdue.length + entering.length };
}
