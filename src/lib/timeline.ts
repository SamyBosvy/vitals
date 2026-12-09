// One dated timeline per account from everything Vitals knows about it. Pure.
export type TimelineKind = "activity" | "alert" | "playbook" | "renewal" | "product" | "score" | "goal";
export type TimelineData = {
  id?: string; type?: string; summary?: string; outcome?: string; status?: string; note?: string; until?: string | null;
  name?: string; name_fr?: string | null; event?: string; previous?: number; next?: number; reason?: string | null;
  product?: string; from?: number | null; to?: number; goal?: string;
};
export type TimelineItem = { date: string; kind: TimelineKind; key: string; data: TimelineData };

export function buildTimeline(input: {
  activities: { id: string; occurred_on: string; type: string; summary: string; outcome: string }[];
  alertStates: { type: string; status: string; note: string; updated_at: string; snoozed_until: string | null }[];
  runs: { id: string; name: string; name_fr: string | null; started_on: string; finished_on: string | null }[];
  outcomes: { id: string; recorded_on: string; outcome: string; previous_revenue: number; new_revenue: number; churn_reason: string | null }[];
  products: { product: string; activated_on: string | null }[];
  scores: { day: string; score: number }[];
  goals: { id: string; goal: string; status: string; agreed_on: string | null; due_on: string | null }[];
  today: string;
}): TimelineItem[] {
  const out: TimelineItem[] = [];
  for (const a of input.activities) out.push({ date: a.occurred_on, kind: "activity", key: `a-${a.id}`, data: { type: a.type, summary: a.summary, outcome: a.outcome, id: a.id } });
  for (const s of input.alertStates)
    out.push({ date: s.updated_at.slice(0, 10), kind: "alert", key: `s-${s.type}-${s.updated_at}`, data: { type: s.type, status: s.status, note: s.note, until: s.snoozed_until } });
  for (const r of input.runs) {
    out.push({ date: r.started_on, kind: "playbook", key: `r-${r.id}`, data: { name: r.name, name_fr: r.name_fr, event: "started" } });
    if (r.finished_on) out.push({ date: r.finished_on, kind: "playbook", key: `r-${r.id}-f`, data: { name: r.name, name_fr: r.name_fr, event: "finished" } });
  }
  for (const o of input.outcomes)
    out.push({ date: o.recorded_on, kind: "renewal", key: `o-${o.id}`, data: { outcome: o.outcome, previous: o.previous_revenue, next: o.new_revenue, reason: o.churn_reason } });
  for (const p of input.products) if (p.activated_on) out.push({ date: p.activated_on, kind: "product", key: `p-${p.product}`, data: { product: p.product } });
  for (const g of input.goals) {
    if (g.agreed_on) out.push({ date: g.agreed_on, kind: "goal", key: `g-${g.id}-a`, data: { goal: g.goal, status: "agreed" } });
    if ((g.status === "Met" || g.status === "Missed") && g.due_on && g.due_on <= input.today) out.push({ date: g.due_on, kind: "goal", key: `g-${g.id}-c`, data: { goal: g.goal, status: g.status } });
  }
  // A score drop: 10+ points lower than 14 days before. One entry per drop episode.
  const byDay = new Map(input.scores.map((s) => [s.day, s.score]));
  let inDrop = false;
  for (const s of [...input.scores].sort((a, b) => a.day.localeCompare(b.day))) {
    const d = new Date(s.day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - 14);
    const before = byDay.get(d.toISOString().slice(0, 10));
    const drop = before !== undefined && before - s.score >= 10;
    if (drop && !inDrop) out.push({ date: s.day, kind: "score", key: `sc-${s.day}`, data: { from: before ?? null, to: s.score } });
    inDrop = drop;
  }
  return out.filter((x) => x.date <= input.today).sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}
