// Multi-location merchants: a group (parent) account and its locations (accounts with parent_id). Pure.

export type GroupAccount = { id: string; name: string; parent_id: string | null; annual_revenue: number; latestTpv: number; score: number | null; band: "green" | "amber" | "red" | null; stage: string };
export type Group = { parent: GroupAccount; members: GroupAccount[]; revenue: number; tpv: number; avgScore: number | null; worst: "green" | "amber" | "red" | null; red: number };

const RANK = { green: 0, amber: 1, red: 2 } as const;

/** The group an account belongs to (as the parent or a location), or null if it stands alone. Members include the parent. */
export function groupOf(id: string, accounts: GroupAccount[]): Group | null {
  const me = accounts.find((a) => a.id === id);
  if (!me) return null;
  const parentId = me.parent_id ?? (accounts.some((a) => a.parent_id === me.id) ? me.id : null);
  if (!parentId) return null;
  const parent = accounts.find((a) => a.id === parentId);
  if (!parent) return null;
  const members = [parent, ...accounts.filter((a) => a.parent_id === parent.id)].filter((a) => a.stage !== "Churned");
  const scored = members.filter((a) => a.score !== null);
  const worst = members.reduce<Group["worst"]>((w, a) => (a.band && (w === null || RANK[a.band] > RANK[w]) ? a.band : w), null);
  return {
    parent,
    members,
    revenue: members.reduce((s, a) => s + a.annual_revenue, 0),
    tpv: members.reduce((s, a) => s + a.latestTpv, 0),
    avgScore: scored.length ? Math.round(scored.reduce((s, a) => s + (a.score ?? 0), 0) / scored.length) : null,
    worst,
    red: members.filter((a) => a.band === "red").length,
  };
}

/** Accounts that may become this account's group: not itself, not one of its locations, not a location already. */
export function parentChoices(id: string | null, accounts: { id: string; parent_id: string | null; stage: string }[]): string[] {
  return accounts.filter((a) => a.id !== id && a.parent_id === null && a.stage !== "Churned" && !(id && accounts.some((x) => x.parent_id === id && x.id === a.id))).map((a) => a.id);
}
