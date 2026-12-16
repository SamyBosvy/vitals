// Expansion pipeline: identified → pitched → won / lost, derived from the Expansion playbook runs
// and product activations (no extra table). Pure.

/** A pitch counts as won when any new product goes live within this many days of the playbook start. */
export const WIN_WINDOW_DAYS = 90;

export type Stage = "identified" | "pitched" | "won" | "lost";
export type PipeRun = { id: string; account_id: string; started_on: string; status: string; open: boolean };
export type PipeProduct = { account_id: string; product: string; activated_on: string | null };
export type Deal = { accountId: string; stage: Exclude<Stage, "identified">; started: string; product: string | null; closed: string | null };

const plus = (d: string, n: number) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** One deal per Expansion playbook run. */
export function dealsOf(runs: PipeRun[], products: PipeProduct[], today: string): Deal[] {
  return runs.map((r) => {
    const end = plus(r.started_on, WIN_WINDOW_DAYS);
    const won = products
      .filter((p) => p.account_id === r.account_id && p.activated_on && p.activated_on >= r.started_on && p.activated_on <= end)
      .sort((a, b) => (a.activated_on ?? "").localeCompare(b.activated_on ?? ""))[0];
    if (won) return { accountId: r.account_id, stage: "won" as const, started: r.started_on, product: won.product, closed: won.activated_on };
    if (r.status === "cancelled") return { accountId: r.account_id, stage: "lost" as const, started: r.started_on, product: null, closed: null };
    if (r.open && today <= end) return { accountId: r.account_id, stage: "pitched" as const, started: r.started_on, product: null, closed: null };
    // Finished without a product, or still open past the window.
    return { accountId: r.account_id, stage: "lost" as const, started: r.started_on, product: null, closed: null };
  });
}

export type Pipeline = { identified: number; identifiedValue: number; pitched: number; pitchedValue: number; won: number; lost: number; winRate: number | null; stageOf: Map<string, Stage> };

/**
 * Funnel counts. A current candidate is "pitched" while its latest deal is pitched, otherwise "identified".
 * Won and lost count closed deals started in the last 12 months.
 */
export function pipelineOf(candidates: { accountId: string; estimate: number }[], deals: Deal[], today: string): Pipeline {
  const yearAgo = plus(today, -365);
  const latest = new Map<string, Deal>();
  for (const d of deals) if (!latest.has(d.accountId) || (latest.get(d.accountId)?.started ?? "") < d.started) latest.set(d.accountId, d);
  const stageOf = new Map<string, Stage>();
  let identified = 0, identifiedValue = 0, pitched = 0, pitchedValue = 0;
  for (const c of candidates) {
    if (stageOf.has(c.accountId)) continue;
    const isPitched = latest.get(c.accountId)?.stage === "pitched";
    stageOf.set(c.accountId, isPitched ? "pitched" : "identified");
    if (isPitched) { pitched++; pitchedValue += c.estimate; } else { identified++; identifiedValue += c.estimate; }
  }
  const recent = deals.filter((d) => d.started >= yearAgo);
  const won = recent.filter((d) => d.stage === "won").length;
  const lost = recent.filter((d) => d.stage === "lost").length;
  return { identified, identifiedValue, pitched, pitchedValue, won, lost, winRate: won + lost ? Math.round((won / (won + lost)) * 1000) / 10 : null, stageOf };
}
