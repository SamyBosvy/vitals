import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Lock, Sparkles, X } from "lucide-react";
import { ChurnedTag, HealthBadge, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { handoverText } from "@/components/dialogs";
import { Select } from "@/components/fields";
import { supabase } from "@/integrations/supabase/client";
import { useFormat, useT } from "@/lib/i18n";
import { KEEP_IF_RENEWING_WITHIN, LOAD, loadOf, movable, suggestMoves, type LoadAccount } from "@/lib/workload";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/workload")({
  head: () => ({ meta: [{ title: "Workload balancing — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: WorkloadPage,
});

function WorkloadPage() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;

  const running = useMemo(() => new Set(p.runs.filter((r) => r.status !== "cancelled" && p.tasks.some((k) => k.run_id === r.id && !k.done_at)).map((r) => r.account_id)), [p.runs, p.tasks]);
  const rows: LoadAccount[] = useMemo(() => p.active.map((a) => ({ id: a.id, owner_id: a.owner_id, annual_revenue: Number(a.annual_revenue), band: a.health?.band ?? null, renewalInDays: a.renewalInDays, openAlerts: a.alerts.filter((x) => x.state === "open").length, playbookRunning: running.has(a.id) })), [p.active, running]);
  const byId = useMemo(() => new Map(p.active.map((a) => [a.id, a])), [p.active]);
  const name = (id: string | null) => p.members.find((m) => m.id === id)?.full_name ?? t("Unassigned", "Non attribué");

  // The CS Lead keeps a small strategic book on purpose, so leads start outside the balance and the gap.
  const [included, setIncluded] = useState<Set<string>>(() => new Set(p.members.filter((m) => !/\blead\b/i.test(m.title ?? "")).map((m) => m.id)));
  const csmIds = p.members.map((m) => m.id).filter((id) => included.has(id));
  const [moves, setMoves] = useState<Map<string, string>>(new Map());
  const [from, setFrom] = useState(p.members[0]?.id ?? "");
  const [to, setTo] = useState(p.members[1]?.id ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [moveTasks, setMoveTasks] = useState(true);
  const [busy, setBusy] = useState(false);

  const allIds = p.members.map((m) => m.id);
  const before = loadOf(rows, allIds);
  const after = loadOf(rows, allIds, moves);
  const maxPoints = Math.max(1, ...before.map((l) => l.points), ...after.map((l) => l.points));
  const spread = (ls: typeof before) => { const pts = ls.filter((l) => included.has(l.id)).map((l) => l.points); return pts.length ? Math.max(...pts) - Math.min(...pts) : 0; };

  const ownerNow = (id: string) => moves.get(id) ?? byId.get(id)?.owner_id ?? null;
  const fromList = rows.filter((r) => (ownerNow(r.id) ?? "") === from).sort((x, y) => (byId.get(x.id)?.name ?? "").localeCompare(byId.get(y.id)?.name ?? ""));

  const suggest = () => { setMoves(suggestMoves(rows, csmIds)); setPicked(new Set()); };
  const addPicked = () => {
    if (!to || to === from) return;
    const next = new Map(moves);
    for (const id of picked) { if (byId.get(id)?.owner_id === to) next.delete(id); else next.set(id, to); }
    setMoves(next);
    setPicked(new Set());
  };
  const drop = (id: string) => { const next = new Map(moves); next.delete(id); setMoves(next); };

  const [handover, setHandover] = useState("");
  const apply = async () => {
    if (!ws.guard()) return;
    if (!ws.isLead) return;
    const groups = new Map<string, { from: string | null; to: string; ids: string[] }>();
    for (const [id, owner] of moves) {
      const prev = byId.get(id)?.owner_id ?? null;
      const key = `${prev}>${owner}`;
      const g = groups.get(key) ?? { from: prev, to: owner, ids: [] };
      g.ids.push(id);
      groups.set(key, g);
    }
    const ops = [...groups.values()].flatMap((g) => [
      supabase.from("accounts").update({ owner_id: g.to }).in("id", g.ids),
      supabase.from("activities").insert(g.ids.map((id) => ({ account_id: id, type: "note", summary: handoverText(t, p.members, g.from, g.to, handover), author_id: ws.userId, occurred_on: p.today }))),
      ...(moveTasks && g.from ? [supabase.from("tasks").update({ owner_id: g.to }).in("account_id", g.ids).eq("owner_id", g.from).is("done_at", null)] : []),
    ]);
    setBusy(true);
    const ok = await ws.save(ops, t(`${moves.size} accounts reassigned.`, `${moves.size} comptes réattribués.`));
    setBusy(false);
    if (ok) { setMoves(new Map()); setHandover(""); }
  };

  const delta = (n: number, fmt: (x: number) => string = String) => (n === 0 ? null : <span className={`ml-1 text-xs ${n > 0 ? "text-band-red-fg" : "text-band-green-fg"}`}>{n > 0 ? "+" : "−"}{fmt(Math.abs(n))}</span>);

  return (
    <>
      <PageHeader title={t("Workload balancing", "Équilibrage de la charge")} subtitle={t("See each CSM's load, plan moves, and check the before and after before you apply them.", "Consultez la charge de chaque CSM, préparez des transferts et comparez l'avant/après avant de les appliquer.")}>
        <Button variant="outline" asChild><Link to="/$mode/dashboards" params={{ mode }}>{t("Back to Dashboards", "Retour aux tableaux de bord")}</Link></Button>
      </PageHeader>

      {!ws.isDemo && !ws.isLead ? <p role="status" className="mb-4 rounded-md border px-3 py-2 text-sm">{t("Only the CS Lead can apply moves. You can still plan and compare.", "Seul le responsable CS peut appliquer les transferts. Vous pouvez quand même préparer et comparer.")}</p> : null}

      <section aria-labelledby="load-h" className="mb-5 rounded-lg border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="load-h" className="font-semibold">{t("Load by CSM", "Charge par CSM")}</h2>
          <p className="text-xs text-muted-foreground">{t(`Load points: ${LOAD.perAccount} per account, +${LOAD.amber} amber, +${LOAD.red} red, +${LOAD.renewalIn90Days} if renewing within 90 days.`, `Points : ${LOAD.perAccount} par compte, +${LOAD.amber} orange, +${LOAD.red} rouge, +${LOAD.renewalIn90Days} si renouvellement sous 90 jours.`)}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 pr-3">{t("Include", "Inclure")}</th>
                <th className="py-1 pr-3">CSM</th>
                <th className="py-1 pr-3">{t("Load points", "Points de charge")}</th>
                <th className="py-1 pr-3 text-right">{t("Accounts", "Comptes")}</th>
                <th className="py-1 pr-3 text-right">{t("Revenue", "Revenu")}</th>
                <th className="py-1 text-right">{t("Red", "Rouges")}</th>
              </tr>
            </thead>
            <tbody>
              {p.members.map((m, i) => {
                const b = before[i];
                const a = after[i];
                if (!b || !a) return null;
                return (
                  <tr key={m.id} className="border-t">
                    <td className="py-2 pr-3"><Checkbox aria-label={t(`Include ${m.full_name} in suggestions`, `Inclure ${m.full_name} dans les suggestions`)} checked={included.has(m.id)} onCheckedChange={(c) => { const s = new Set(included); if (c === true) s.add(m.id); else s.delete(m.id); setIncluded(s); }} /></td>
                    <td className="py-2 pr-3 font-medium">{m.full_name}<span className="block text-xs font-normal text-muted-foreground">{m.title}</span></td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="relative h-2.5 w-32 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                          <div className="absolute inset-y-0 left-0 rounded-full bg-muted-foreground/30" style={{ width: `${(b.points / maxPoints) * 100}%` }} />
                          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(a.points / maxPoints) * 100}%`, background: "var(--chart-1)" }} />
                        </div>
                        <span className="tabular-nums">{moves.size ? <>{b.points} <ArrowRight className="inline h-3 w-3" aria-label={t("becomes", "devient")} /> <span className="font-semibold">{a.points}</span></> : b.points}</span>
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{a.accounts}{delta(a.accounts - b.accounts)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{f.eur(a.revenue)}{delta(a.revenue - b.revenue, (x) => f.eur(x))}</td>
                    <td className="py-2 text-right tabular-nums">{a.red}{delta(a.red - b.red)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm">{t("Gap between the busiest and least busy included CSM:", "Écart entre le CSM inclus le plus chargé et le moins chargé :")} <span className="font-semibold tabular-nums">{spread(before)}</span>{moves.size ? <> <ArrowRight className="inline h-3 w-3" aria-hidden="true" /> <span className="font-semibold tabular-nums">{spread(after)}</span> {t("points", "points")}</> : ` ${t("points", "points")}`}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={suggest} disabled={csmIds.length < 2}><Sparkles className="h-4 w-4" aria-hidden="true" />{t("Suggest a balance", "Suggérer un équilibrage")}</Button>
          {moves.size ? <Button variant="ghost" onClick={() => setMoves(new Map())}>{t("Clear plan", "Effacer le plan")}</Button> : null}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t(`Suggestions never move accounts renewing within ${KEEP_IF_RENEWING_WITHIN} days, in a running playbook, or with open alerts. Untick a CSM to leave them out.`, `Les suggestions ne déplacent jamais un compte à renouveler sous ${KEEP_IF_RENEWING_WITHIN} jours, avec un plan d'action en cours ou avec des alertes ouvertes. Décochez un CSM pour l'exclure.`)}</p>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="pick-h" className="min-w-0 rounded-lg border bg-card p-4">
          <h2 id="pick-h" className="mb-3 font-semibold">{t("Move accounts by hand", "Transférer des comptes manuellement")}</h2>
          <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <Select aria-label={t("From", "De")} value={from} onChange={(e) => { const v = e.target.value; setFrom(v); setPicked(new Set()); if (v === to) setTo(p.members.find((m) => m.id !== v)?.id ?? ""); }}>
              {rows.some((r) => !r.owner_id) ? <option value="">{t("Unassigned", "Non attribué")}</option> : null}
              {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </Select>
            <ArrowRight className="mx-auto hidden h-4 w-4 sm:block" aria-hidden="true" />
            <Select aria-label={t("To", "Vers")} value={to} onChange={(e) => setTo(e.target.value)}>
              {p.members.filter((m) => m.id !== from).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </Select>
          </div>
          <ul className="max-h-96 space-y-1 overflow-y-auto pr-1">
            {fromList.map((r) => {
              const a = byId.get(r.id);
              if (!a) return null;
              const locked = !movable(r);
              return (
                <li key={r.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent">
                    <Checkbox checked={picked.has(r.id)} onCheckedChange={(c) => { const s = new Set(picked); if (c === true) s.add(r.id); else s.delete(r.id); setPicked(s); }} />
                    <span className="min-w-0 flex-1 truncate">{a.name}</span>
                    {locked ? <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label={t("Better kept: renewing soon, in a playbook or with open alerts", "À garder : renouvellement proche, plan d'action en cours ou alertes ouvertes")} /> : null}
                    <span className="tabular-nums text-muted-foreground">{f.eur(r.annual_revenue)}</span>
                    {a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : <ChurnedTag />}
                  </label>
                </li>
              );
            })}
          </ul>
          <Button className="mt-3" onClick={addPicked} disabled={!picked.size || !to || to === from}>{picked.size ? t(`Add ${picked.size} to the plan`, `Ajouter ${picked.size} au plan`) : t("Add to the plan", "Ajouter au plan")}</Button>
        </section>

        <section aria-labelledby="plan-h" className="min-w-0 rounded-lg border bg-card p-4">
          <h2 id="plan-h" className="mb-3 font-semibold">{t("Plan", "Plan")} <span className="text-sm font-normal tabular-nums text-muted-foreground">({moves.size})</span></h2>
          {moves.size === 0 ? <p className="text-sm text-muted-foreground">{t("No moves yet. Suggest a balance or pick accounts by hand.", "Aucun transfert. Suggérez un équilibrage ou choisissez des comptes manuellement.")}</p> : (
            <>
              <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
                {[...moves].map(([id, owner]) => {
                  const a = byId.get(id);
                  return (
                    <li key={id} className="flex min-h-10 items-center gap-2 rounded-md border px-2 py-1 text-sm">
                      <Link to="/$mode/accounts/$id" params={{ mode, id }} className="min-w-0 flex-1 truncate font-medium hover:underline">{a?.name}</Link>
                      <span className="text-xs text-muted-foreground">{name(a?.owner_id ?? null)} <ArrowRight className="inline h-3 w-3" aria-hidden="true" /> <span className="font-medium text-foreground">{name(owner)}</span></span>
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={t(`Remove ${a?.name ?? ""} from the plan`, `Retirer ${a?.name ?? ""} du plan`)} onClick={() => drop(id)}><X className="h-4 w-4" aria-hidden="true" /></Button>
                    </li>
                  );
                })}
              </ul>
              <label className="mt-3 block text-sm font-medium" htmlFor="handover">{t("Handover note (added to every moved account)", "Note de passation (ajoutée à chaque compte transféré)")}</label>
              <Textarea id="handover" className="mt-1" rows={2} maxLength={1500} value={handover} onChange={(e) => setHandover(e.target.value)} placeholder={t("Context the new owner needs…", "Le contexte dont le nouveau responsable a besoin…")} />
              <label className="mt-3 flex items-center gap-2 text-sm"><Checkbox checked={moveTasks} onCheckedChange={(c) => setMoveTasks(c === true)} />{t("Also hand over their open tasks", "Transférer aussi leurs tâches ouvertes")}</label>
              <Button className="mt-3" onClick={apply} disabled={busy || (!ws.isDemo && !ws.isLead)}>{t(`Apply ${moves.size} ${moves.size === 1 ? "move" : "moves"}`, `Appliquer ${moves.size} transfert${moves.size > 1 ? "s" : ""}`)}</Button>
            </>
          )}
        </section>
      </div>
    </>
  );
}
