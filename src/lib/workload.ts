// CSM workload: load points per CSM, the effect of moving accounts, and a suggested rebalance. Pure, no browser APIs.

/** How much work one account adds to a CSM's book. Change these to weigh the book differently. */
export const LOAD = {
  perAccount: 1,
  amber: 1,
  red: 3,
  renewalIn90Days: 1,
} as const;

/** Accounts renewing this soon are never suggested for a move: the relationship matters most then. */
export const KEEP_IF_RENEWING_WITHIN = 90;

export type LoadAccount = {
  id: string;
  owner_id: string | null;
  annual_revenue: number;
  band: "green" | "amber" | "red" | null;
  renewalInDays: number | null;
  openAlerts: number;
  playbookRunning: boolean;
};
export type Load = { id: string; accounts: number; revenue: number; red: number; points: number };

export function pointsOf(a: LoadAccount): number {
  const renewing = a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90;
  return LOAD.perAccount + (a.band === "red" ? LOAD.red : a.band === "amber" ? LOAD.amber : 0) + (renewing ? LOAD.renewalIn90Days : 0);
}

/** Load per CSM, in the order the CSM ids are given. Accounts owned by anyone else are ignored. */
export function loadOf(accounts: LoadAccount[], csmIds: string[], moves: ReadonlyMap<string, string> = new Map()): Load[] {
  const out = new Map(csmIds.map((id) => [id, { id, accounts: 0, revenue: 0, red: 0, points: 0 }]));
  for (const a of accounts) {
    const owner = moves.get(a.id) ?? a.owner_id;
    const l = owner ? out.get(owner) : undefined;
    if (!l) continue;
    l.accounts += 1;
    l.revenue += a.annual_revenue;
    l.red += a.band === "red" ? 1 : 0;
    l.points += pointsOf(a);
  }
  return [...out.values()];
}

/** Can this account be suggested for a move? Never mid-renewal, mid-playbook or with open alerts. */
export function movable(a: LoadAccount): boolean {
  const renewing = a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= KEEP_IF_RENEWING_WITHIN;
  return !renewing && !a.playbookRunning && a.openAlerts === 0;
}

/**
 * Greedy rebalance on load points: repeatedly move one movable account from the busiest CSM
 * to the least busy one, choosing the move that narrows the gap most (smallest revenue on ties),
 * until the gap is at most `tolerance` points or nothing helps. Returns account id → new owner.
 */
export function suggestMoves(accounts: LoadAccount[], csmIds: string[], opts: { tolerance?: number; maxMoves?: number } = {}): Map<string, string> {
  const tolerance = opts.tolerance ?? 2;
  const maxMoves = opts.maxMoves ?? 25;
  const moves = new Map<string, string>();
  if (csmIds.length < 2) return moves;
  for (let i = 0; i < maxMoves; i++) {
    const loads = loadOf(accounts, csmIds, moves).sort((x, y) => y.points - x.points || x.id.localeCompare(y.id));
    const hi = loads[0];
    const lo = loads[loads.length - 1];
    if (!hi || !lo || hi.points - lo.points <= tolerance) break;
    const gap = hi.points - lo.points;
    const best = accounts
      .filter((a) => (moves.get(a.id) ?? a.owner_id) === hi.id && movable(a))
      .map((a) => ({ a, newGap: Math.abs(gap - 2 * pointsOf(a)) }))
      .filter((c) => c.newGap < gap)
      .sort((x, y) => x.newGap - y.newGap || x.a.annual_revenue - y.a.annual_revenue || x.a.id.localeCompare(y.a.id))[0];
    if (!best) break;
    moves.set(best.a.id, lo.id);
  }
  return moves;
}
