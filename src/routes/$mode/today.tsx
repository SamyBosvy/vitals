import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, Eye, ListChecks, Mail, Plus } from "lucide-react";
import { DraftDialog, PlaybookDialog, ResolveDialog, SnoozeUntilDialog, TaskDialog, snoozeAlerts, templateName, type AlertTarget } from "@/components/dialogs";
import { Empty, HealthBadge, PageHeader, Stat } from "@/components/bits";
import { QuickLook } from "@/components/QuickLook";
import { SetupChecklist } from "@/components/SetupChecklist";
import { Select } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import type { Situation } from "@/lib/constants";
import { addDays } from "@/lib/data";
import type { AccountView, AlertView } from "@/lib/derive";
import { ALERT_PLAYBOOK, type AlertType } from "@/lib/health";
import { alertText, alertTitle, renewsIn, useFormat, useT } from "@/lib/i18n";
import { groupAlerts } from "@/lib/priority";
import { isGoPending, isShortcutEvent, stepIndex } from "@/lib/shortcuts";
import { VALUE_TASK } from "@/lib/value";
import { SUMMARY_WINDOW_DAYS, todaySummary } from "@/lib/todaySummary";
import type { AccountsSearch } from "@/lib/accountsMemory";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/today")({
  head: () => ({ meta: [{ title: "Today — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Today,
});

const SITUATION_FOR: Record<AlertType, Situation> = {
  score_drop: "at_risk", tpv_drop: "at_risk", renewal_risk: "renewal", no_contact: "check_in", contact_left: "check_in", billing_overdue: "at_risk", chargeback: "at_risk",
};

function Today() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const mine = p.members.find((m) => m.id === ws.userId);
  const [csm, setCsm] = useState<string>(mine && ws.role === "csm" ? mine.id : "all");
  const [view, setView] = useState<"open" | "snoozed" | "resolved">("open");
  const [shown, setShown] = useState(25);
  const [playbook, setPlaybook] = useState<{ account: AccountView; key: string } | null>(null);
  const [draft, setDraft] = useState<{ account: AccountView; situation: Situation; reason: string } | null>(null);
  const [addTask, setAddTask] = useState(false);
  const [resolve, setResolve] = useState<AlertTarget[]>([]);
  const [snoozeUntil, setSnoozeUntil] = useState<AlertTarget[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const accounts = useMemo(() => p.active.filter((a) => csm === "all" || a.owner_id === csm), [p.active, csm]);
  const counts = useMemo(() => {
    const c = { open: 0, snoozed: 0, resolved: 0 };
    for (const a of accounts) for (const al of a.alerts) c[al.state]++;
    return c;
  }, [accounts]);
  const [kind, setKind] = useState<"all" | AlertType>("all");
  // The tabs count what the chosen alert type leaves; the tile above keeps the total.
  const tabCounts = useMemo(() => {
    const c = { open: 0, snoozed: 0, resolved: 0 };
    for (const a of accounts) for (const al of a.alerts) if (kind === "all" || al.type === kind) c[al.state]++;
    return c;
  }, [accounts, kind]);
  const groups = useMemo(
    () => groupAlerts(accounts.map((a) => ({ account: a, alerts: kind === "all" ? a.alerts : a.alerts.filter((x) => x.type === kind) })), view),
    [accounts, view, kind],
  );
  const top = useMemo(() => groupAlerts(accounts.map((a) => ({ account: a, alerts: a.alerts })), "open").slice(0, 5), [accounts]);
  const atRisk = top.reduce((s, g) => s + g.account.annual_revenue, 0);
  const targetsOf = (ids: Set<string>): AlertTarget[] => groups.filter((g) => ids.has(g.account.id)).map((g) => ({ account: g.account, types: g.alerts.map((x) => x.type) }));
  const byId = useMemo(() => new Map(p.accounts.map((a) => [a.id, a])), [p.accounts]);
  const tasks = p.tasks.filter((k) => !k.done_at && (csm === "all" || k.owner_id === csm));
  const dueSoon = tasks.filter((k) => k.due_date <= addDays(p.today, 14)).slice(0, 40);
  const overdue = tasks.filter((k) => k.due_date < p.today).length;
  // Keyboard: j/k move through the inbox, o opens, x selects, e resolves, s snoozes 7 days (see "?" for the list).
  const [cursor, setCursor] = useState(-1);
  const [look, setLook] = useState<AccountView | null>(null);
  const navigate = useNavigate();
  useEffect(() => setCursor(-1), [view, csm, kind]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!isShortcutEvent(e) || isGoPending(Date.now()) || document.querySelector('[role="dialog"]')) return;
      const list = groups.slice(0, shown);
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        const next = stepIndex(cursor, e.key, list.length);
        setCursor(next);
        const g = list[next];
        if (g) document.getElementById(`alert-${g.account.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      const g = list[cursor];
      if (!g) return;
      const target = [{ account: g.account, types: g.alerts.map((x) => x.type) }];
      if (e.key === " ") { e.preventDefault(); setLook(g.account); return; }
      if (e.key === "o" || e.key === "Enter") { e.preventDefault(); void navigate({ to: "/$mode/accounts/$id", params: { mode, id: g.account.id } }); }
      else if (e.key === "x" && view !== "resolved") { e.preventDefault(); setPicked((st) => { const n = new Set(st); if (n.has(g.account.id)) n.delete(g.account.id); else n.add(g.account.id); return n; }); }
      else if (e.key === "e" && view !== "resolved") { e.preventDefault(); setResolve(target); }
      else if (e.key === "s" && view === "open") { e.preventDefault(); void snoozeAlerts(ws, target, addDays(p.today, 7), t); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [groups, shown, cursor, view, mode, navigate, ws, p.today, t]);
  const summary = useMemo(() => todaySummary(accounts.map((a) => ({ annual_revenue: Number(a.annual_revenue), band: a.health?.band ?? null, renewalInDays: a.renewalInDays, openAlerts: a.alerts.filter((x) => x.state === "open").length })), overdue), [accounts, overdue]);

  const book = csm !== "all" ? { owner: csm } : {};
  const toggleTask = async (taskId: string, accountId: string, done: boolean) => {
    const acc = byId.get(accountId);
    if (!ws.guard(acc)) return;
    await ws.save(supabase.from("tasks").update({ done_at: done ? new Date().toISOString() : null }).eq("id", taskId));
  };

  return (
    <>
      <PageHeader
        title={t("Today", "Aujourd'hui")}
        subtitle={t("Alerts and tasks that need attention.", "Les alertes et les tâches qui demandent votre attention.")}
      >
        <Select aria-label={t("CSM", "CSM")} value={csm} onChange={(e) => { setCsm(e.target.value); setShown(25); setPicked(new Set()); }} className="w-52">
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.id === ws.userId ? t("My accounts", "Mes comptes") : m.full_name}</option>)}
        </Select>
      </PageHeader>

      <p className="-mt-2 mb-5 flex flex-wrap items-center gap-2 text-sm [&>*]:rounded-full [&>*]:border [&>*]:bg-card [&>*]:px-3 [&>*]:py-1" aria-label={t("Summary", "Résumé")}>
        {summary.atRiskRenewals ? (
          <Link to="/$mode/accounts" params={{ mode }} search={{ risk: "90", ...(csm !== "all" ? { owner: csm } : {}) }} className="font-semibold underline-offset-4 hover:underline">
            {t(`${summary.atRiskRenewals} at-risk ${summary.atRiskRenewals === 1 ? "account renews" : "accounts renew"} in the next ${SUMMARY_WINDOW_DAYS} days · ${f.eur(summary.atStake)} at stake`, `${summary.atRiskRenewals} ${summary.atRiskRenewals === 1 ? "compte à risque arrive à renouvellement" : "comptes à risque arrivent à renouvellement"} sous ${SUMMARY_WINDOW_DAYS} jours · ${f.eur(summary.atStake)} en jeu`)}
            {summary.redRenewals ? <span className="font-normal text-band-red-fg">{t(` (${summary.redRenewals} red)`, ` (${summary.redRenewals} rouge${summary.redRenewals > 1 ? "s" : ""})`)}</span> : null}
          </Link>
        ) : <span className="font-semibold">{t(`No at-risk renewals in the next ${SUMMARY_WINDOW_DAYS} days`, `Aucun renouvellement à risque sous ${SUMMARY_WINDOW_DAYS} jours`)}</span>}
        <span>{t(`${summary.needAttention} ${summary.needAttention === 1 ? "account needs" : "accounts need"} attention`, `${summary.needAttention} compte${summary.needAttention > 1 ? "s" : ""} à traiter`)}</span>
        <span className={summary.overdueTasks ? "font-medium text-band-red-fg" : "text-muted-foreground"}>{t(`${summary.overdueTasks} ${summary.overdueTasks === 1 ? "task" : "tasks"} overdue`, `${summary.overdueTasks} tâche${summary.overdueTasks > 1 ? "s" : ""} en retard`)}</span>
      </p>

      <SetupChecklist />

      {top.length ? (
        <section aria-labelledby="top-h" className="mb-5 rounded-lg border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="top-h" className="text-base font-semibold">{t(`Top ${top.length} to act on today`, `Les ${top.length} priorités du jour`)}</h2>
            <span className="text-xs tabular-nums text-muted-foreground">{t(`${f.eur(atRisk)} of annual revenue · ranked by revenue, alert severity and renewal date`, `${f.eur(atRisk)} de revenu annuel · classés par revenu, gravité et date de renouvellement`)}</span>
          </div>
          <ol className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-5">
            {top.map(({ account, alerts }, i) => (
              <li key={account.id} className="w-[72%] shrink-0 snap-start sm:w-auto">
                <Link to="/$mode/accounts/$id" params={{ mode, id: account.id }} className="block h-full rounded-md border p-3 hover:bg-accent/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">#{i + 1}</span>
                    {account.health ? <HealthBadge score={account.health.score} band={account.health.band} /> : null}
                  </div>
                  <div className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">{account.name}</div>
                  <div className="line-clamp-2 text-xs text-muted-foreground">{alertTitle(t, (alerts[0] as AlertView).type)}{alerts.length > 1 ? t(` · and ${alerts.length - 1} more`, ` · et ${alerts.length - 1} autre${alerts.length > 2 ? "s" : ""}`) : ""}</div>
                  <div className="mt-1 text-xs tabular-nums">{f.eur(account.annual_revenue)}</div>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Open alerts", "Alertes ouvertes")} value={counts.open} hint={t(`on ${groupAlerts(accounts.map((a) => ({ account: a, alerts: a.alerts })), "open").length} accounts`, `sur ${groupAlerts(accounts.map((a) => ({ account: a, alerts: a.alerts })), "open").length} comptes`)} />
        <Stat label={t("Tasks due", "Tâches à faire")} value={tasks.filter((k) => k.due_date <= p.today).length} hint={overdue ? t(`${overdue} overdue`, `${overdue} en retard`) : t("None overdue", "Aucune en retard")} />
        <StatLink search={{ band: "red", ...book }} label={t("Red accounts", "Comptes rouges")} value={accounts.filter((a) => a.health?.band === "red").length} />
        <StatLink search={{ renew: "90", ...book }} label={t("Renewals in 90 days", "Renouvellements sous 90 jours")} value={accounts.filter((a) => a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90).length} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="alerts-h" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="alerts-h" className="text-lg font-semibold">{t("Alert inbox", "Boîte d'alertes")}</h2>
            <div className="flex flex-wrap items-center gap-2">
            <Select aria-label={t("Alert type", "Type d'alerte")} value={kind} onChange={(e) => { setKind(e.target.value as "all" | AlertType); setShown(25); setPicked(new Set()); }} className="h-9 w-48">
              <option value="all">{t("All alert types", "Tous les types")}</option>
              {(Object.keys(ALERT_PLAYBOOK) as AlertType[]).map((k) => <option key={k} value={k}>{alertTitle(t, k)}</option>)}
            </Select>
            <div className="flex gap-1 rounded-md border p-1" role="tablist">
              {(["open", "snoozed", "resolved"] as const).map((s) => (
                <button key={s} role="tab" aria-selected={view === s} onClick={() => { setView(s); setShown(25); setPicked(new Set()); }} className={`rounded px-3 py-1 text-sm font-medium ${view === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>
                  {s === "open" ? t("Open", "Ouvertes") : s === "snoozed" ? t("Snoozed", "En pause") : t("Resolved", "Résolues")} <span className="tabular-nums">({tabCounts[s]})</span>
                </button>
              ))}
            </div>
            </div>
          </div>
          {view !== "resolved" && groups.length ? (
            <div className="sticky top-[var(--banner-h,0px)] z-10 mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-background/95 p-2 text-sm backdrop-blur">
              <label className="flex min-h-10 items-center gap-2 px-1">
                <Checkbox className="h-5 w-5" checked={picked.size > 0 && picked.size === Math.min(shown, groups.length)} onCheckedChange={(c) => setPicked(c === true ? new Set(groups.slice(0, shown).map((g) => g.account.id)) : new Set())} aria-label={t("Select all shown", "Tout sélectionner")} />
                {picked.size ? t(`${picked.size} selected`, `${picked.size} sélectionné${picked.size > 1 ? "s" : ""}`) : t("Select", "Sélectionner")}
              </label>
              {picked.size ? (
                <>
                  <SnoozeSelect onPick={(d) => { const tg = targetsOf(picked); if (d === "date") setSnoozeUntil(tg); else void snoozeAlerts(ws, tg, addDays(p.today, d), t).then((ok) => ok && setPicked(new Set())); }} />
                  <Button size="sm" variant="outline" onClick={() => setResolve(targetsOf(picked))}><Check className="h-4 w-4" aria-hidden="true" />{t("Resolve selected", "Résoudre la sélection")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>{t("Clear", "Effacer")}</Button>
                </>
              ) : null}
            </div>
          ) : null}
          {groups.length === 0 ? (
            <Empty>{view === "open" ? t("No open alerts. Nothing needs you right now.", "Aucune alerte ouverte. Rien ne demande votre attention.") : t("Nothing here.", "Rien ici.")}</Empty>
          ) : (
            <ul className="space-y-3">
              {groups.slice(0, shown).map(({ account, alerts }, i) => {
                const band = account.health?.band ?? "amber";
                const first = alerts[0] as AlertView;
                const key = ALERT_PLAYBOOK[first.type];
                const tpl = p.templates.find((x) => x.key === key);
                const running = p.runs.some((r) => r.account_id === account.id && p.tasks.some((k) => k.run_id === r.id && !k.done_at));
                const types = alerts.map((x) => x.type);
                return (
                  <li key={account.id} id={`alert-${account.id}`} aria-current={cursor === i ? "true" : undefined} className={`scroll-mt-24 rounded-lg border bg-card p-4 animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none ${picked.has(account.id) ? "ring-2 ring-primary/40" : ""} ${cursor === i ? "outline outline-2 outline-offset-2 outline-primary" : ""}`}>
                    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                      {view !== "resolved" ? (
                        <Checkbox className="mt-0.5 h-5 w-5" checked={picked.has(account.id)} aria-label={t(`Select ${account.name}`, `Sélectionner ${account.name}`)}
                          onCheckedChange={(c) => setPicked((s) => { const n = new Set(s); if (c === true) n.add(account.id); else n.delete(account.id); return n; })} />
                      ) : <span />}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          {view === "open" ? <span className="text-xs font-semibold tabular-nums text-muted-foreground">#{i + 1}</span> : null}
                          <Link to="/$mode/accounts/$id" params={{ mode, id: account.id }} className="truncate font-semibold underline-offset-4 hover:underline">{account.name}</Link>
                          <span className="text-xs tabular-nums text-muted-foreground">{f.eur(account.annual_revenue)} {t("a year", "par an")}{account.renewalInDays !== null && account.renewalInDays >= 0 && account.renewalInDays <= 120 ? ` · ${renewsIn(t, account.renewalInDays)}` : ""}</span>
                        </div>
                        <ul className="mt-2 space-y-2 text-sm sm:space-y-1">
                          {alerts.map((al) => (
                            <li key={al.type} className="flex flex-col sm:flex-row sm:gap-2">
                              <span className="shrink-0 text-xs font-medium uppercase sm:w-40 tracking-wide text-muted-foreground">{alertTitle(t, al.type)}</span>
                              <span className="min-w-0">{alertText(t, al, band)}{al.state === "snoozed" && al.snoozedUntil ? <span className="text-muted-foreground"> · {t("snoozed until", "en pause jusqu'au")} {f.date(al.snoozedUntil)}</span> : null}{al.state === "resolved" && al.note ? <span className="text-muted-foreground"> · {al.note}</span> : null}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {account.health ? <HealthBadge score={account.health.score} band={account.health.band} /> : null}
                    </div>
                    {view !== "resolved" ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {tpl && !running ? (
                          <Button size="sm" className="h-auto min-h-8 max-w-full whitespace-normal py-1 text-left" onClick={() => setPlaybook({ account, key })}>
                            <ListChecks className="h-4 w-4" aria-hidden="true" />
                            {t("Start", "Lancer")}: {templateName(t, tpl)}
                          </Button>
                        ) : running ? <span className="inline-flex items-center rounded-md border px-2 text-xs text-muted-foreground">{t("Playbook running", "Plan d'action en cours")}</span> : null}
                        <Button size="sm" variant="outline" onClick={() => setDraft({ account, situation: SITUATION_FOR[first.type], reason: alerts.map((x) => alertText(t, x, band)).join(" ") })}>
                          <Mail className="h-4 w-4" aria-hidden="true" />{t("Draft email", "Rédiger un e-mail")}
                        </Button>
                        {view === "open" ? (
                          <SnoozeSelect onPick={(d) => { if (d === "date") setSnoozeUntil([{ account, types }]); else void snoozeAlerts(ws, [{ account, types }], addDays(p.today, d), t); }} />
                        ) : null}
                        <Button size="sm" variant="ghost" onClick={() => { setCursor(i); setLook(account); }} title={t("Quick look (space)", "Aperçu (espace)")}>
                          <Eye className="h-4 w-4" aria-hidden="true" /><span className="sr-only sm:not-sr-only">{t("Quick look", "Aperçu")}</span>
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setResolve([{ account, types }])}>
                          <Check className="h-4 w-4" aria-hidden="true" />{alerts.length > 1 ? t(`Resolve all ${alerts.length}`, `Tout résoudre (${alerts.length})`) : t("Resolve", "Résoudre")}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {groups.length > shown ? (
            <Button variant="outline" className="mt-3 w-full" onClick={() => setShown((n) => n + 25)}>
              {t(`Show more (${groups.length - shown} accounts left)`, `Afficher plus (${groups.length - shown} comptes restants)`)}
            </Button>
          ) : null}
        </section>

        <section aria-labelledby="tasks-h" className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="tasks-h" className="text-lg font-semibold">{t("Tasks", "Tâches")}</h2>
            <Button size="sm" variant="outline" onClick={() => { if (ws.guard()) setAddTask(true); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add task", "Ajouter une tâche")}</Button>
          </div>
          {dueSoon.length === 0 ? (
            <Empty>{t("No tasks due in the next 14 days.", "Aucune tâche dans les 14 prochains jours.")}</Empty>
          ) : (
            <ul className="space-y-2">
              {dueSoon.map((k) => {
                const acc = byId.get(k.account_id);
                const late = k.due_date < p.today;
                return (
                  <li key={k.id} className="flex items-start gap-3 rounded-lg border bg-card p-3">
                    <Checkbox className="mt-0.5 h-5 w-5" aria-label={t(`Mark done: ${k.title}`, `Marquer comme terminée : ${k.title_fr || k.title}`)} checked={false} onCheckedChange={() => void toggleTask(k.id, k.account_id, true)} />
                    <div className="min-w-0 flex-1 text-sm">
                      {k.title === VALUE_TASK && acc ? (
                        <Link to="/$mode/accounts/$id" params={{ mode, id: acc.id }} search={{ tab: "value" }} className="font-medium underline underline-offset-4">{t(k.title, k.title_fr || k.title)}</Link>
                      ) : (
                        <div className="font-medium">{t(k.title, k.title_fr || k.title)}</div>
                      )}
                      {acc ? <Link to="/$mode/accounts/$id" params={{ mode, id: acc.id }} className="block truncate text-muted-foreground underline-offset-4 hover:underline">{acc.name}</Link> : null}
                    </div>
                    <span className={`shrink-0 text-xs tabular-nums ${late ? "font-semibold text-band-red-fg" : "text-muted-foreground"}`}>
                      {late ? t("Overdue · ", "En retard · ") : ""}{f.date(k.due_date)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <PlaybookDialog open={!!playbook} onOpenChange={(o) => !o && setPlaybook(null)} account={playbook?.account ?? null} {...(playbook ? { suggested: playbook.key } : {})} />
      <DraftDialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)} account={draft?.account ?? null} {...(draft ? { situation: draft.situation, reason: draft.reason } : {})} />
      <QuickLook account={look} onOpenChange={(o) => { if (!o) setLook(null); }} />
      <TaskDialog open={addTask} onOpenChange={setAddTask} account={null} task={null} />
      <ResolveDialog open={resolve.length > 0} onOpenChange={(o) => { if (!o) setResolve([]); }} onDone={() => setPicked(new Set())} targets={resolve} />
      <SnoozeUntilDialog open={snoozeUntil.length > 0} onOpenChange={(o) => { if (!o) setSnoozeUntil([]); }} onDone={() => setPicked(new Set())} targets={snoozeUntil} />
    </>
  );
}

/** A number that opens the matching Accounts list. */
function StatLink({ search, label, value }: { search: AccountsSearch; label: string; value: number }) {
  const t = useT();
  const { mode } = useWorkspace();
  return (
    <Link to="/$mode/accounts" params={{ mode }} search={search} className="rounded-lg transition-shadow hover:shadow-md">
      <Stat label={label} value={value} hint={t("See the list →", "Voir la liste →")} />
    </Link>
  );
}

function SnoozeSelect({ onPick }: { onPick: (d: number | "date") => void }) {
  const t = useT();
  return (
    <Select aria-label={t("Snooze", "Mettre en pause")} value="" className="h-8 w-44" onChange={(e) => { const v = e.target.value; if (v === "date") onPick("date"); else if (Number(v)) onPick(Number(v)); }}>
      <option value="">{t("Snooze…", "Mettre en pause…")}</option>
      <option value="1">{t("1 day", "1 jour")}</option>
      <option value="7">{t("7 days", "7 jours")}</option>
      <option value="30">{t("30 days", "30 jours")}</option>
      <option value="date">{t("Until a date…", "Jusqu'à une date…")}</option>
    </Select>
  );
}
