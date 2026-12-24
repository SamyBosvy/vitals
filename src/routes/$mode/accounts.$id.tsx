import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ListChecks, Mail, MessageSquareHeart, Pencil, PhoneCall, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AccountDialog, DraftDialog, PlaybookDialog, TaskDialog, cancelRun } from "@/components/dialogs";
import { ChurnedTag, Empty, HealthBadge, NoDataTag, Sparkline, Stat, Trend } from "@/components/bits";
import { Field, Select } from "@/components/fields";
import { Modal } from "@/components/Modal";
import { NotesTab } from "@/components/NotesTab";
import { openOnePager } from "@/components/openOnePager";
import { Timeline } from "@/components/Timeline";
import { ValueTab } from "@/components/ValueTab";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { ACTIVITY_TYPES, PRODUCTS } from "@/lib/constants";
import { accountDetailQuery } from "@/lib/data";
import { accountsMemory } from "@/lib/accountsMemory";
import type { AccountView, SignalPoint } from "@/lib/derive";
import { componentLoss, daysBetween, pathToGreen } from "@/lib/health";
import { agoText, alertText, driverLine, labels, renewalText, useFormat, useLang, useT } from "@/lib/i18n";
import { localize } from "@/lib/localize";
import { refreshScores } from "@/lib/scores.functions";
import { surveyLink } from "@/lib/survey.functions";
import { NOTE_MAX, cleanNote } from "@/lib/notes";
import { UP_IS_GOOD, deltaOf, staleDays, toneOf, type SignalKey, type Tone } from "@/lib/signalStatus";
import { suggestStage } from "@/lib/stage";
import { VALUE_TASK } from "@/lib/value";
import { useWorkspace } from "@/lib/workspace";
import { CardsPlaceholder, ListPlaceholder, ChartPlaceholder } from "@/components/Placeholders";
import { AccountBrief } from "@/components/AccountBrief";
import { ComplaintsTab } from "@/components/ComplaintsTab";
import { GroupCard } from "@/components/GroupCard";

const TABS = ["signals", "products", "value", "activity", "complaints", "contacts", "playbooks", "notes"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/$mode/accounts/$id")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } =>
    typeof s["tab"] === "string" && (TABS as readonly string[]).includes(s["tab"]) ? { tab: s["tab"] as Tab } : {},
  head: () => ({ meta: [{ title: "Account — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AccountPage,
});

function AccountPage() {
  const t = useT();
  const f = useFormat();
  const { lang } = useLang();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const tab: Tab = search.tab ?? "signals";
  const setTab = (v: string) => void navigate({ to: "/$mode/accounts/$id", params: { mode, id }, search: v === "signals" ? {} : { tab: v as Tab }, replace: true });
  const a = p.accounts.find((x) => x.id === id);
  const detail = useQuery({ ...accountDetailQuery(mode, id, p.shift.days), enabled: !!a, select: (d) => localize(d, lang) });
  const [dialog, setDialog] = useState<null | "edit" | "signals" | "activity" | "contact" | "product" | "playbook" | "draft" | "delete">(null);
  const [editContact, setEditContact] = useState<Tables<"contacts"> | null>(null);
  const [editActivity, setEditActivity] = useState<Tables<"activities"> | null>(null);
  const [editTask, setEditTask] = useState<Tables<"tasks"> | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const getSurvey = useServerFn(surveyLink);
  const [survey, setSurvey] = useState<string | null>(null);
  // Coming back to the list restores it as it was left (see accountsMemory).
  useEffect(() => { accountsMemory.fromAccount = true; return () => { accountsMemory.fromAccount = false; }; }, []);
  const listSearch = accountsMemory.last?.mode === mode ? accountsMemory.last.search : {};
  // Name the browser tab after the merchant, e.g. "Bistro Vondel — Vitals".
  const merchantName = a?.name;
  useEffect(() => {
    if (merchantName) document.title = `${merchantName} — Vitals`;
  }, [merchantName]);
  if (!a) {
    return (
      <Empty>
        {t("This account does not exist or was removed.", "Ce compte n'existe pas ou a été supprimé.")}{" "}
        <Link to="/$mode/accounts" params={{ mode }} className="font-medium underline">{t("Back to accounts", "Retour aux comptes")}</Link>
      </Empty>
    );
  }
  const open = (d: NonNullable<typeof dialog>) => { if (d === "draft" || ws.guard(a)) setDialog(d); };
  const close = (o: boolean) => { if (!o) setDialog(null); };
  const history = [...(detail.data?.history ?? []).filter((h) => h.day < p.today), ...(a.health ? [{ day: p.today, score: a.health.score }] : [])];
  const runs = p.runs.filter((r) => r.account_id === a.id);
  const tasks = p.tasks.filter((k) => k.account_id === a.id);
  const copySurvey = async () => {
    if (!ws.guard(a)) return;
    try {
      const r = await getSurvey({ data: { accountId: a.id } });
      if (!r.token) return void toast.error(t("You can't create a survey link for this account.", "Vous ne pouvez pas créer de lien pour ce compte."));
      setSurvey(`${window.location.origin}/survey/${a.id}?k=${r.token}`);
    } catch {
      toast.error(t("The link could not be created.", "Le lien n'a pas pu être créé."));
    }
  };
  const onePager = () => {
    if (!openOnePager(a, detail.data?.activities ?? [], tasks, p.today, lang, t, f)) toast.error(t("Allow pop-ups for Vitals to open the one-pager.", "Autorisez les fenêtres pop-up pour Vitals afin d'ouvrir la fiche."));
  };
  const s = a.signals;
  const openAlerts = a.alerts.filter((x) => x.state === "open");
  const stageHint = suggestStage({ stage: a.stage, band: a.health?.band ?? null, contractStart: a.contract_start, today: p.today });

  const remove = async () => {
    if (!ws.isLead) return;
    const ok = await ws.save(supabase.from("accounts").delete().eq("id", a.id), t("Account and linked data deleted.", "Compte et données liées supprimés."));
    if (ok) await navigate({ to: "/$mode/accounts", params: { mode } });
  };

  return (
    <>
      <Link to="/$mode/accounts" params={{ mode }} search={listSearch} className="tap mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />{t("Accounts", "Comptes")}
      </Link>

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{a.name}</h1>
            {a.health ? <HealthBadge score={a.health.score} band={a.health.band} size="lg" /> : <ChurnedTag />}
            {a.health && !a.signals && a.tpv.length === 0 ? <NoDataTag /> : null}
            {a.health && a.scoreBefore !== null ? (
              <span className="text-sm text-muted-foreground tabular-nums">
                {a.health.score - a.scoreBefore >= 0 ? "+" : "−"}{Math.abs(a.health.score - a.scoreBefore)} {t("in 14 days", "en 14 jours")}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {labels.sector(t, a.sector)} · MCC {a.mcc ?? "–"} · {labels.segment(t, a.segment)} · {labels.country(t, a.country)} · {a.language} · {a.plan} · {labels.stage(t, a.stage)}
          </p>
        </div>
        <div className="hidden flex-wrap gap-2 md:flex print:!hidden">
          <Button asChild variant="outline"><Link to="/$mode/prep/$id" params={{ mode, id: a.id }}><PhoneCall className="h-4 w-4" aria-hidden="true" />{t("Call prep", "Préparer l'appel")}</Link></Button>
          <Button onClick={() => open("playbook")}><ListChecks className="h-4 w-4" aria-hidden="true" />{t("Start playbook", "Lancer un plan d'action")}</Button>
          <Button variant="outline" onClick={() => open("draft")}><Mail className="h-4 w-4" aria-hidden="true" />{t("Draft email", "Rédiger un e-mail")}</Button>
          <Button variant="outline" onClick={() => open("edit")}><Pencil className="h-4 w-4" aria-hidden="true" />{t("Edit", "Modifier")}</Button>
          <Button variant="outline" onClick={onePager}><Printer className="h-4 w-4" aria-hidden="true" />{t("One-pager", "Fiche")}</Button>
          <Button variant="outline" onClick={copySurvey} title={t("Copy a one-question CSAT/NPS survey link for this merchant", "Copier un lien d'enquête CSAT/NPS pour ce commerçant")}><MessageSquareHeart className="h-4 w-4" aria-hidden="true" />{t("Survey link", "Lien d'enquête")}</Button>
        </div>
        <div className="flex gap-2 md:hidden print:!hidden">
          <Button size="sm" variant="outline" className="flex-1" onClick={onePager}><Printer className="h-4 w-4" aria-hidden="true" />{t("One-pager", "Fiche")}</Button>
          <Button size="sm" variant="outline" className="flex-1" onClick={copySurvey}><MessageSquareHeart className="h-4 w-4" aria-hidden="true" />{t("Survey link", "Lien d'enquête")}</Button>
        </div>
      </div>

      {stageHint ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-band-amber/40 bg-band-amber-bg px-3 py-2 text-sm text-band-amber-fg">
          <span>{t(`Stage is "${labels.stage(t, a.stage)}" but the account looks "${labels.stage(t, stageHint)}".`, `Étape « ${labels.stage(t, a.stage)} », mais le compte semble « ${labels.stage(t, stageHint)} ».`)}</span>
          <Button size="sm" variant="outline" onClick={() => { if (ws.guard(a)) void ws.save(supabase.from("accounts").update({ stage: stageHint }).eq("id", a.id), t("Stage updated.", "Étape mise à jour.")); }}>{t(`Set to ${labels.stage(t, stageHint)}`, `Passer à ${labels.stage(t, stageHint)}`)}</Button>
        </div>
      ) : null}

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-5">
      <div className="min-w-0">
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={t("TPV last month", "TPV du mois dernier")}
          value={f.eur(a.latestTpv)}
          hint={<span className="flex items-center gap-2"><Sparkline values={a.tpv.map((x) => x.tpv)} label={t("TPV, last 12 months", "TPV, 12 derniers mois")} /><Trend pct={a.trend} text={f.pct(a.trend === null ? null : Math.round(a.trend))} /></span>}
        />
        <Stat
          label={t("Renewal", "Renouvellement")}
          value={a.stage === "Churned" ? "–" : a.renewalInDays === null ? "–" : renewalText(t, a.renewalInDays)}
          hint={a.stage === "Churned" ? `${t("Churned", "Perdu")} ${f.date(a.churned_on)} · ${labels.reason(t, a.churn_reason ?? "Other")}` : f.date(a.renewal_date)}
        />
        <Stat label={<span title={t("What this merchant pays us in fees per year. TPV is the payment volume that flows through their account.", "Ce que ce commerçant nous verse en frais par an. Le TPV est le volume de paiements qui transite par son compte.")}>{t("Annual fees (revenue)", "Frais annuels (revenu)")}</span>} value={f.eur(a.annual_revenue)} hint={`${t("Paid to us · contract since", "Perçus · contrat depuis le")} ${f.date(a.contract_start)}`} />
        <Stat label={t("Owner", "Responsable")} value={<span className="text-lg">{a.owner?.full_name ?? t("No owner", "Sans responsable")}</span>} hint={a.owner?.title || (a.owner && a.owner.id === ws.userId && ws.isLead ? t("CS Lead", "Responsable CS") : "CSM")} />
      </div>

      {a.health ? (
        <div className="mb-5 grid items-start gap-4 lg:grid-cols-[1.4fr_1fr] xl:grid-cols-1">
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-semibold">{t("Health score over time", "Évolution du score de santé")}</h2>
            {history.length > 1 ? (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 5, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="day" tickFormatter={(d: string) => f.date(d).replace(/ \d{4}$/, "")} minTickGap={40} tick={{ fontSize: 11 }} />
                    <ReferenceArea y1={70} y2={100} fill="var(--band-green)" fillOpacity={0.07} ifOverflow="hidden" />
                    <ReferenceArea y1={40} y2={70} fill="var(--band-amber)" fillOpacity={0.07} ifOverflow="hidden" />
                    <ReferenceArea y1={0} y2={40} fill="var(--band-red)" fillOpacity={0.07} ifOverflow="hidden" />
                    <ReferenceLine y={70} stroke="var(--band-green)" strokeDasharray="4 4" strokeOpacity={0.6} />
                    <ReferenceLine y={40} stroke="var(--band-red)" strokeDasharray="4 4" strokeOpacity={0.6} />
                    <YAxis domain={[0, 100]} ticks={[0, 40, 70, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip labelFormatter={(d) => f.date(String(d))} formatter={(v) => [String(v), t("Score", "Score")]} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} />
                    <Line type="monotone" dataKey="score" stroke="var(--pulse)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : detail.isLoading ? (
              <ChartPlaceholder />
            ) : (
              <p className="text-sm text-muted-foreground">{t("The chart fills in as a score is stored each day.", "Le graphique se remplit au fil des scores enregistrés chaque jour.")}</p>
            )}
          </div>
          <div className="rounded-lg border bg-card p-4 xl:hidden">
            <h2 className="mb-2 text-sm font-semibold">{t("Why this score", "Pourquoi ce score")}</h2>
            <ScoreExplainer account={a} />
            {openAlerts.length ? (
              <div className="mt-3 border-t pt-3">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Open alerts", "Alertes ouvertes")}</h3>
                <ul className="space-y-1 text-sm">{openAlerts.map((al) => <li key={al.type}>{alertText(t, al, a.health?.band ?? "amber")}</li>)}</ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <GroupCard account={a} />
      <AccountBrief account={a} onSource={(tb) => { setTab(tb); document.getElementById("account-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />

      {/* Phone: one action bar pinned above the bottom navigation, instead of four stacked buttons. */}
      <nav aria-label={t("Account actions", "Actions du compte")} className="print:hidden fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 grid grid-cols-4 border-t bg-background/95 backdrop-blur md:hidden">
        {[
          { key: "prep", icon: PhoneCall, label: t("Call prep", "Appel") },
          { key: "playbook", icon: ListChecks, label: t("Playbook", "Plan d'action") },
          { key: "draft", icon: Mail, label: t("Email", "E-mail") },
          { key: "edit", icon: Pencil, label: t("Edit", "Modifier") },
        ].map((x) =>
          x.key === "prep" ? (
            <Link key={x.key} to="/$mode/prep/$id" params={{ mode, id: a.id }} className="tap flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-medium"><x.icon className="h-5 w-5" aria-hidden="true" />{x.label}</Link>
          ) : (
            <button key={x.key} type="button" onClick={() => open(x.key as "playbook" | "draft" | "edit")} className={`tap flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${x.key === "playbook" ? "text-primary" : ""}`}><x.icon className="h-5 w-5" aria-hidden="true" />{x.label}</button>
          ),
        )}
      </nav>
      <Tabs id="account-tabs" value={tab} onValueChange={setTab} className="scroll-mt-16">
        <TabsList className="sticky top-[var(--banner-h,0px)] z-20 -mx-4 h-auto w-[calc(100%+2rem)] justify-start overflow-x-auto rounded-none border-b bg-background/95 px-4 backdrop-blur [scrollbar-width:none] md:static md:mx-0 md:w-full md:flex-wrap md:rounded-md md:border-b-0 md:bg-muted md:px-1 [&>[data-state=active]]:bg-muted md:[&>[data-state=active]]:bg-background">
          <TabsTrigger value="signals">{t("Signals", "Signaux")}</TabsTrigger>
          <TabsTrigger value="products">{t("Products", "Produits")}</TabsTrigger>
          <TabsTrigger value="value">{t("Value", "Valeur")}</TabsTrigger>
          <TabsTrigger value="activity">{t("Timeline", "Chronologie")}</TabsTrigger>
          <TabsTrigger value="complaints">{t("Complaints", "Réclamations")}{(() => { const n = (detail.data?.complaints ?? []).filter((c) => c.status !== "resolved").length; return n ? <span className="ml-1 rounded-full bg-band-red-bg px-1.5 text-[10px] tabular-nums text-band-red-fg">{n}</span> : null; })()}</TabsTrigger>
          <TabsTrigger value="contacts">{t("Contacts", "Contacts")}</TabsTrigger>
          <TabsTrigger value="playbooks">{t("Playbooks", "Plans d'action")}</TabsTrigger>
          <TabsTrigger value="notes">{t("Notes", "Notes")}{(() => { const n = (detail.data?.activities ?? []).filter((x) => x.type === "note").length; return n ? <span className="ml-1 rounded-full bg-muted px-1.5 text-[10px] tabular-nums">{n}</span> : null; })()}</TabsTrigger>
        </TabsList>

        <TabsContent value="signals" className="space-y-4">
          <div className="flex justify-end"><Button variant="outline" onClick={() => open("signals")}><Pencil className="h-4 w-4" aria-hidden="true" />{t("Update signals", "Mettre à jour les signaux")}</Button></div>
          <SignalTiles account={a} history={detail.data?.signalHistory ?? []} />
          <SignalHistoryChart points={detail.data?.signalHistory ?? []} />
          <TpvChart months={a.tpv} />
        </TabsContent>

        <TabsContent value="products" className="space-y-3">
          <div className="flex justify-end"><Button variant="outline" onClick={() => open("product")}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add or update a product", "Ajouter ou modifier un produit")}</Button></div>
          <ul className="grid gap-3 sm:grid-cols-3">
            {PRODUCTS.map((key) => {
              const pr = a.products.find((x) => x.product === key);
              return (
                <li key={key} className={`rounded-lg border p-4 ${pr ? "bg-card" : "border-dashed"}`}>
                  <div className="font-medium">{labels.product(t, key)}</div>
                  {pr ? (
                    <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                      <div>{t("Active since", "Actif depuis le")} {f.date(pr.activated_on)}</div>
                      <div className="tabular-nums">{f.eur(Number(pr.monthly_tpv))} {t("/ month", "/ mois")}</div>
                      <div className={pr.active_30d ? "text-band-green-fg" : "text-band-red-fg"}>{pr.active_30d ? t("Used in the last 30 days", "Utilisé ces 30 derniers jours") : t("Not used in the last 30 days", "Non utilisé depuis 30 jours")}</div>
                    </div>
                  ) : (
                    <div className="mt-1 text-sm text-muted-foreground">{t("Not held", "Non souscrit")}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground tabular-nums">{t(`${a.products.length} of ${PRODUCTS.length} products held, ${a.products.filter((x) => x.active_30d).length} in active use.`, `${a.products.length} produits sur ${PRODUCTS.length}, dont ${a.products.filter((x) => x.active_30d).length} utilisés activement.`)}</p>
        </TabsContent>

        <TabsContent value="value">
          {detail.isLoading ? <CardsPlaceholder /> : <ValueTab account={a} signalHistory={detail.data?.signalHistory ?? []} scoreBefore={a.scoreBefore} />}
        </TabsContent>

        <TabsContent value="activity" className="space-y-3">
          <div className="flex justify-end"><Button variant="outline" onClick={() => { setEditActivity(null); open("activity"); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Log activity", "Consigner une activité")}</Button></div>
          <Timeline account={a} activities={detail.data?.activities ?? []} scores={history} loading={detail.isLoading} onEditActivity={(ac) => { setEditActivity(ac); open("activity"); }} />
        </TabsContent>

        <TabsContent value="contacts" className="space-y-3">
          <div className="flex justify-end"><Button variant="outline" onClick={() => { setEditContact(null); open("contact"); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add contact", "Ajouter un contact")}</Button></div>
          {detail.isLoading ? <ListPlaceholder rows={3} /> : (detail.data?.contacts ?? []).length === 0 ? <Empty>{t("No contacts yet.", "Aucun contact.")}</Empty> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {(detail.data?.contacts ?? []).map((c) => (
                <li key={c.id} className="rounded-lg border bg-card p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium">{c.name}</div>
                      <div className="text-muted-foreground">{c.role}</div>
                      <div className="truncate text-muted-foreground">{c.email}</div>
                    </div>
                    <div className="flex">
                    <Button variant="ghost" size="icon" aria-label={t("Edit contact", "Modifier le contact")} onClick={() => { setEditContact(c); open("contact"); }}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>
                    <Button variant="ghost" size="icon" aria-label={t("Remove contact", "Supprimer le contact")} onClick={() => { if (ws.guard(a)) void ws.save(supabase.from("contacts").delete().eq("id", c.id), t("Contact removed.", "Contact supprimé.")); }}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {c.is_owner ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{t("Business owner", "Gérant")}</span> : null}
                    {c.is_decision_maker ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{t("Decision-maker", "Décideur")}</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="playbooks" className="space-y-3">
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => { if (ws.guard(a)) { setEditTask(null); setTaskOpen(true); } }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add task", "Ajouter une tâche")}</Button>
            <Button onClick={() => open("playbook")}><ListChecks className="h-4 w-4" aria-hidden="true" />{t("Start playbook", "Lancer un plan d'action")}</Button>
          </div>
          {(() => {
            const loose = tasks.filter((k) => k.run_id === null).sort((x, y) => Number(!!x.done_at) - Number(!!y.done_at) || x.due_date.localeCompare(y.due_date));
            const taskRow = (k: (typeof tasks)[number]) => (
              <li key={k.id} className="flex items-start gap-3 text-sm">
                <Checkbox className="mt-0.5 h-5 w-5" aria-label={t(k.title, k.title_fr || k.title)} checked={!!k.done_at} onCheckedChange={(c) => { if (ws.guard(a)) void ws.save(supabase.from("tasks").update({ done_at: c === true ? new Date().toISOString() : null }).eq("id", k.id)); }} />
                {k.title === VALUE_TASK ? (
                  <button type="button" onClick={() => setTab("value")} className={`flex-1 text-left underline underline-offset-4 ${k.done_at ? "text-muted-foreground line-through" : ""}`}>{t(k.title, k.title_fr || k.title)}</button>
                ) : (
                  <span className={`flex-1 ${k.done_at ? "text-muted-foreground line-through" : ""}`}>{t(k.title, k.title_fr || k.title)}</span>
                )}
                <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums">
                  <span className="text-muted-foreground">{p.members.find((m) => m.id === k.owner_id)?.full_name.split(" ")[0] ?? ""}</span>
                  <span className={!k.done_at && k.due_date < p.today ? "font-semibold text-band-red-fg" : "text-muted-foreground"}>{f.date(k.due_date)}</span>
                  {!k.done_at ? <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={t("Edit task", "Modifier la tâche")} onClick={() => { if (ws.guard(a)) { setEditTask(k); setTaskOpen(true); } }}><Pencil className="h-4 w-4" aria-hidden="true" /></Button> : null}
                </span>
              </li>
            );
            const live = runs.filter((r) => r.status !== "cancelled" && tasks.some((k) => k.run_id === r.id && !k.done_at));
            const past = runs.filter((r) => !live.includes(r));
            return (
              <>
                {loose.length ? (
                  <div className="rounded-lg border bg-card p-4">
                    <h3 className="font-medium">{t("Other tasks", "Autres tâches")}</h3>
                    <ul className="mt-3 space-y-2">{loose.map(taskRow)}</ul>
                  </div>
                ) : null}
                {live.length === 0 && loose.length === 0 ? <Empty>{t("No playbook or task on this account.", "Aucun plan d'action ni tâche sur ce compte.")}</Empty> : null}
                {live.map((r) => (
                  <div key={r.id} className="rounded-lg border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-medium">{t(r.name, r.name_fr || r.name)}</h3>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {t("Started", "Lancé le")} {f.date(r.started_on)}
                        <Button size="sm" variant="ghost" onClick={() => setCancelling(r.id)}>{t("Cancel playbook", "Annuler le plan d'action")}</Button>
                      </span>
                    </div>
                    <ul className="mt-3 space-y-2">{tasks.filter((k) => k.run_id === r.id).map(taskRow)}</ul>
                  </div>
                ))}
                {past.length ? (
                  <details className="rounded-lg border bg-card p-4">
                    <summary className="cursor-pointer text-sm font-medium">{t(`Finished and cancelled (${past.length})`, `Terminés et annulés (${past.length})`)}</summary>
                    <ul className="mt-2 space-y-1 text-sm">
                      {past.map((r) => {
                        const rt = tasks.filter((k) => k.run_id === r.id);
                        return (
                          <li key={r.id} className="flex justify-between gap-2">
                            <span>{t(r.name, r.name_fr || r.name)}</span>
                            <span className="tabular-nums text-muted-foreground">{r.status === "cancelled" ? t("Cancelled", "Annulé") : t("Finished", "Terminé")} · {rt.filter((k) => k.done_at).length}/{rt.length} · {f.date(r.started_on)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ) : null}
              </>
            );
          })()}
        </TabsContent>

        <TabsContent value="complaints">
          <ComplaintsTab account={a} complaints={detail.data?.complaints ?? []} loading={detail.isLoading} />
        </TabsContent>
        <TabsContent value="notes" className="space-y-3">
          <NotesTab account={a} activities={detail.data?.activities ?? []} loading={detail.isLoading} />
          {ws.isLead ? <div className="flex justify-end border-t pt-3"><Button variant="destructive" onClick={() => setDialog("delete")}><Trash2 className="h-4 w-4" aria-hidden="true" />{t("Delete account", "Supprimer le compte")}</Button></div> : null}
        </TabsContent>
      </Tabs>
      </div>
      {a.health ? (
        <aside aria-label={t("Why this score", "Pourquoi ce score")} className="hidden xl:block">
          <div className="sticky top-[calc(var(--banner-h,0px)+1rem)] max-h-[calc(100dvh-var(--banner-h,0px)-2rem)] overflow-y-auto rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-semibold">{t("Why this score", "Pourquoi ce score")}</h2>
            <ScoreExplainer account={a} />
            {openAlerts.length ? (
              <div className="mt-3 border-t pt-3">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Open alerts", "Alertes ouvertes")}</h3>
                <ul className="space-y-1 text-sm">{openAlerts.map((al) => <li key={al.type}>{alertText(t, al, a.health?.band ?? "amber")}</li>)}</ul>
              </div>
            ) : null}
          </div>
        </aside>
      ) : null}
      </div>
      {/* Room so the last content can scroll clear of the phone action bar. */}
      <div className="h-14 md:hidden" aria-hidden="true" />

      <AccountDialog open={dialog === "edit"} onOpenChange={close} account={a} />
      <Modal
        open={!!survey}
        onOpenChange={(o) => { if (!o) setSurvey(null); }}
        title={t("Survey link", "Lien d'enquête")}
        description={t("Send this to the merchant. Answers update CSAT and NPS on this account and add a note.", "Envoyez-le au commerçant. Les réponses mettent à jour le CSAT et le NPS du compte et ajoutent une note.")}
        footer={
          <>
            <Button variant="outline" asChild><a href={survey ?? "#"} target="_blank" rel="noreferrer">{t("Open", "Ouvrir")}</a></Button>
            <Button onClick={() => { if (survey) void navigator.clipboard?.writeText(survey).then(() => toast.success(t("Link copied.", "Lien copié.")), () => toast.error(t("Copy it from the box instead.", "Copiez-le depuis le champ."))); }}>{t("Copy link", "Copier le lien")}</Button>
          </>
        }
      >
        <Input readOnly value={survey ?? ""} onFocus={(e) => e.currentTarget.select()} aria-label={t("Survey link", "Lien d'enquête")} />
      </Modal>
      <PlaybookDialog open={dialog === "playbook"} onOpenChange={close} account={a} />
      <DraftDialog open={dialog === "draft"} onOpenChange={close} account={a} {...(a.health?.band === "red" ? { situation: "at_risk" as const } : {})} />
      <SignalsDialog open={dialog === "signals"} onOpenChange={close} account={a} />
      <ActivityDialog open={dialog === "activity"} onOpenChange={close} account={a} item={editActivity} />
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} account={a} task={editTask} />
      <Modal open={cancelling !== null} onOpenChange={(o) => !o && setCancelling(null)} title={t("Cancel this playbook?", "Annuler ce plan d'action ?")} description={t("Finished tasks stay in the history; open tasks are removed.", "Les tâches terminées restent dans l'historique ; les tâches ouvertes sont supprimées.")}
        footer={<><Button variant="outline" onClick={() => setCancelling(null)}>{t("Keep it", "Conserver")}</Button><Button variant="destructive" onClick={async () => { if (cancelling && (await cancelRun(ws, a, cancelling, t("Playbook cancelled.", "Plan d'action annulé.")))) setCancelling(null); }}>{t("Cancel playbook", "Annuler le plan d'action")}</Button></>}>
        <span />
      </Modal>
      <ContactDialog open={dialog === "contact"} onOpenChange={close} account={a} item={editContact} />
      <ProductDialog open={dialog === "product"} onOpenChange={close} account={a} />
      <Modal
        open={dialog === "delete"}
        onOpenChange={close}
        title={t("Delete this account?", "Supprimer ce compte ?")}
        description={t("This removes the account and everything linked to it: contacts, signals and their history, activity, goals, playbooks and renewals. It cannot be undone.", "Cela supprime le compte et tout ce qui y est lié : contacts, signaux et leur historique, activité, objectifs, plans d'action et renouvellements. Cette action est définitive.")}
        footer={<><Button variant="outline" onClick={() => setDialog(null)}>{t("Keep account", "Conserver le compte")}</Button><Button variant="destructive" onClick={remove}>{t("Delete account", "Supprimer le compte")}</Button></>}
      >
        <p className="text-sm font-medium">{a.name}</p>
      </Modal>
    </>
  );
}

type DP = { open: boolean; onOpenChange: (o: boolean) => void; account: AccountView };

function SignalsDialog({ account: a, ...d }: DP) {
  const t = useT();
  const ws = useWorkspace();
  const refresh = useServerFn(refreshScores);
  const s = a.signals;
  const init = () => ({
    logins_per_week: String(s?.logins_per_week ?? 0), last_login: s?.last_login ?? "", tickets_opened: String(s?.tickets_opened ?? 0), tickets_escalated: String(s?.tickets_escalated ?? 0),
    complaints: String(s?.complaints ?? 0), csat: s?.csat != null ? String(s.csat) : "", nps: s?.nps != null ? String(s.nps) : "", billing_status: s?.billing_status ?? "Paid",
    chargeback_rate: String(s?.chargeback_rate ?? 0), last_contact: s?.last_contact ?? "", main_contact_left: s?.main_contact_left ?? false, month: ws.p.today.slice(0, 7), tpv: "",
  });
  const [v, setV] = useState(init);
  useEffect(() => { if (d.open) setV(init()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [d.open]);
  const set = (k: keyof ReturnType<typeof init>) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  const num = (x: string) => (Number.isFinite(Number(x)) ? Math.max(0, Number(x)) : 0);
  const submit = async () => {
    if (!ws.guard(a)) return;
    const ops: PromiseLike<{ error: { message: string } | null }>[] = [
      supabase.from("signals").upsert({
        account_id: a.id, as_of: ws.p.today, logins_per_week: num(v.logins_per_week), last_login: v.last_login || null, tickets_opened: Math.round(num(v.tickets_opened)),
        tickets_escalated: Math.round(num(v.tickets_escalated)), complaints: Math.round(num(v.complaints)), csat: v.csat === "" ? null : Math.min(5, num(v.csat)),
        nps: v.nps === "" || !Number.isFinite(Number(v.nps)) ? null : Math.max(-100, Math.min(100, Math.round(Number(v.nps)))), billing_status: v.billing_status,
        chargeback_rate: num(v.chargeback_rate), last_contact: v.last_contact || null, main_contact_left: v.main_contact_left,
      }, { onConflict: "account_id" }),
    ];
    if (v.tpv !== "" && /^\d{4}-\d{2}$/.test(v.month)) ops.push(supabase.from("tpv_monthly").upsert({ account_id: a.id, month: `${v.month}-01`, tpv: num(v.tpv) }, { onConflict: "account_id,month" }));
    const ok = await ws.save(ops, t("Signals updated. The score has been recalculated.", "Signaux mis à jour. Le score a été recalculé."));
    if (ok) { d.onOpenChange(false); void refresh().catch(() => {}); }
  };
  return (
    <Modal {...d} wide title={t("Update signals", "Mettre à jour les signaux")} description={a.name}
      footer={<><Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button><Button onClick={submit}>{t("Save signals", "Enregistrer les signaux")}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Dashboard logins per week", "Connexions par semaine")}><Input type="number" min={0} inputMode="decimal" value={v.logins_per_week} onChange={set("logins_per_week")} /></Field>
        <Field label={t("Last login", "Dernière connexion")}><Input type="date" value={v.last_login} onChange={set("last_login")} /></Field>
        <Field label={t("Tickets opened (30 days)", "Tickets ouverts (30 jours)")}><Input type="number" min={0} inputMode="numeric" value={v.tickets_opened} onChange={set("tickets_opened")} /></Field>
        <Field label={t("Tickets escalated (30 days)", "Tickets remontés au niveau 2 (30 jours)")}><Input type="number" min={0} inputMode="numeric" value={v.tickets_escalated} onChange={set("tickets_escalated")} /></Field>
        <Field label={t("Complaints (30 days)", "Réclamations (30 jours)")}><Input type="number" min={0} inputMode="numeric" value={v.complaints} onChange={set("complaints")} /></Field>
        <Field label={t("CSAT (1 to 5)", "CSAT (1 à 5)")}><Input type="number" min={1} max={5} step="0.1" inputMode="decimal" value={v.csat} onChange={set("csat")} /></Field>
        <Field label={t("NPS (−100 to 100)", "NPS (−100 à 100)")}><Input type="number" min={-100} max={100} inputMode="numeric" value={v.nps} onChange={set("nps")} /></Field>
        <Field label={t("Billing status", "Facturation")}><Select value={v.billing_status} onChange={set("billing_status")}><option value="Paid">{labels.billing(t, "Paid")}</option><option value="Overdue">{labels.billing(t, "Overdue")}</option></Select></Field>
        <Field label={t("Chargeback rate (%)", "Taux d'impayés (%)")}><Input type="number" min={0} step="0.01" inputMode="decimal" value={v.chargeback_rate} onChange={set("chargeback_rate")} /></Field>
        <Field label={t("Last meaningful contact", "Dernier contact utile")}><Input type="date" value={v.last_contact} onChange={set("last_contact")} /></Field>
        <label className="flex items-center gap-3 text-sm font-medium sm:col-span-2"><Checkbox className="h-5 w-5" checked={v.main_contact_left} onCheckedChange={(c) => setV((p) => ({ ...p, main_contact_left: c === true }))} />{t("Main contact has left", "Le contact principal est parti")}</label>
        <div className="grid gap-4 border-t pt-4 sm:col-span-2 sm:grid-cols-2">
          <Field label={t("TPV month", "Mois du TPV")}><Input type="month" value={v.month} onChange={set("month")} /></Field>
          <Field label={t("TPV for that month (EUR)", "TPV de ce mois (EUR)")} hint={t("Leave empty to keep TPV unchanged.", "Laissez vide pour ne pas modifier le TPV.")}><Input type="number" min={0} inputMode="decimal" value={v.tpv} onChange={set("tpv")} /></Field>
        </div>
      </div>
    </Modal>
  );
}

function ActivityDialog({ account: a, item, ...d }: DP & { item?: Tables<"activities"> | null }) {
  const t = useT();
  const ws = useWorkspace();
  const [v, setV] = useState({ type: "call", occurred_on: ws.p.today, summary: "", outcome: "", contact: true });
  useEffect(() => {
    if (d.open) setV(item ? { type: item.type, occurred_on: item.occurred_on, summary: item.summary, outcome: item.outcome, contact: false } : { type: "call", occurred_on: ws.p.today, summary: "", outcome: "", contact: true });
  }, [d.open, ws.p.today, item]);
  const remove = async () => {
    if (!item || !ws.guard(a)) return;
    if (await ws.save(supabase.from("activities").delete().eq("id", item.id), t("Activity removed.", "Activité supprimée."))) d.onOpenChange(false);
  };
  const submit = async () => {
    if (!ws.guard(a) || !v.summary.trim()) return;
    const fields = { type: v.type, occurred_on: v.occurred_on, summary: v.type === "note" ? cleanNote(v.summary) : v.summary.trim().slice(0, 300), outcome: v.outcome.trim().slice(0, 1000) };
    const ops: PromiseLike<{ error: { message: string } | null }>[] = [
      item ? supabase.from("activities").update(fields).eq("id", item.id) : supabase.from("activities").insert({ ...fields, account_id: a.id, author_id: ws.userId }),
    ];
    // A call, meeting or review counts as meaningful contact and resets the "no contact" clock.
    if (v.contact && v.type !== "note" && (!a.signals?.last_contact || a.signals.last_contact < v.occurred_on))
      ops.push(supabase.from("signals").upsert({ account_id: a.id, last_contact: v.occurred_on, as_of: ws.p.today }, { onConflict: "account_id" }));
    const ok = await ws.save(ops, item ? t("Activity saved.", "Activité enregistrée.") : t("Activity logged.", "Activité consignée."));
    if (ok) d.onOpenChange(false);
  };
  return (
    <Modal {...d} title={item ? t("Edit activity", "Modifier l'activité") : t("Log activity", "Consigner une activité")} description={a.name}
      footer={<>{item ? <Button variant="outline" onClick={remove}><Trash2 className="h-4 w-4" aria-hidden="true" />{t("Remove", "Supprimer")}</Button> : null}<Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button><Button onClick={submit} disabled={!v.summary.trim()}>{t("Save activity", "Enregistrer l'activité")}</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Type", "Type")}><Select value={v.type} onChange={(e) => setV((p) => ({ ...p, type: e.target.value }))}>{ACTIVITY_TYPES.map((x) => <option key={x} value={x}>{labels.activity(t, x)}</option>)}</Select></Field>
          <Field label={t("Date", "Date")}><Input type="date" value={v.occurred_on} max={ws.p.today} onChange={(e) => setV((p) => ({ ...p, occurred_on: e.target.value }))} /></Field>
        </div>
        {v.type === "note"
          ? <Field label={t("Note", "Note")}><Textarea rows={5} value={v.summary} maxLength={NOTE_MAX} onChange={(e) => setV((p) => ({ ...p, summary: e.target.value }))} /></Field>
          : <Field label={t("Summary", "Résumé")}><Input value={v.summary} maxLength={300} onChange={(e) => setV((p) => ({ ...p, summary: e.target.value }))} /></Field>}
        {v.type === "note" ? null : <Field label={t("Outcome", "Résultat")}><Textarea rows={3} value={v.outcome} maxLength={1000} onChange={(e) => setV((p) => ({ ...p, outcome: e.target.value }))} /></Field>}
        {v.type !== "note" ? <label className="flex items-center gap-3 text-sm"><Checkbox className="h-5 w-5" checked={v.contact} onCheckedChange={(c) => setV((p) => ({ ...p, contact: c === true }))} />{t("Counts as meaningful contact", "Compte comme un contact utile")}</label> : null}
      </div>
    </Modal>
  );
}

function ContactDialog({ account: a, item, ...d }: DP & { item?: Tables<"contacts"> | null }) {
  const t = useT();
  const ws = useWorkspace();
  const blank = { name: "", role: "", email: "", is_owner: false, is_decision_maker: false };
  const [v, setV] = useState(blank);
  useEffect(() => {
    if (d.open) setV(item ? { name: item.name, role: item.role, email: item.email, is_owner: item.is_owner, is_decision_maker: item.is_decision_maker } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.open, item]);
  const emailOk = v.email === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email);
  const submit = async () => {
    if (!ws.guard(a) || !v.name.trim() || !emailOk) return;
    const fields = { name: v.name.trim().slice(0, 120), role: v.role.trim().slice(0, 120), email: v.email.trim().toLowerCase().slice(0, 255), is_owner: v.is_owner, is_decision_maker: v.is_decision_maker };
    const ok = item
      ? await ws.save(supabase.from("contacts").update(fields).eq("id", item.id), t("Contact saved.", "Contact enregistré."))
      : await ws.save(supabase.from("contacts").insert({ ...fields, account_id: a.id }), t("Contact added.", "Contact ajouté."));
    if (ok) d.onOpenChange(false);
  };
  return (
    <Modal {...d} title={item ? t("Edit contact", "Modifier le contact") : t("Add contact", "Ajouter un contact")} description={a.name}
      footer={<><Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button><Button onClick={submit} disabled={!v.name.trim() || !emailOk}>{t("Save contact", "Enregistrer le contact")}</Button></>}>
      <div className="space-y-4">
        <Field label={t("Name", "Nom")}><Input value={v.name} maxLength={120} onChange={(e) => setV((p) => ({ ...p, name: e.target.value }))} /></Field>
        <Field label={t("Role", "Fonction")}><Input value={v.role} maxLength={120} onChange={(e) => setV((p) => ({ ...p, role: e.target.value }))} /></Field>
        <Field label={t("Email", "E-mail")}><Input type="email" value={v.email} maxLength={255} onChange={(e) => setV((p) => ({ ...p, email: e.target.value }))} /></Field>
        <label className="flex items-center gap-3 text-sm"><Checkbox className="h-5 w-5" checked={v.is_owner} onCheckedChange={(c) => setV((p) => ({ ...p, is_owner: c === true }))} />{t("Business owner", "Gérant")}</label>
        <label className="flex items-center gap-3 text-sm"><Checkbox className="h-5 w-5" checked={v.is_decision_maker} onCheckedChange={(c) => setV((p) => ({ ...p, is_decision_maker: c === true }))} />{t("Decision-maker", "Décideur")}</label>
      </div>
    </Modal>
  );
}

function ProductDialog({ account: a, ...d }: DP) {
  const t = useT();
  const ws = useWorkspace();
  const [v, setV] = useState({ product: "card_reader", activated_on: ws.p.today, active_30d: true, monthly_tpv: "0" });
  useEffect(() => {
    const cur = a.products.find((x) => x.product === v.product);
    setV((p) => ({ ...p, activated_on: cur?.activated_on ?? ws.p.today, active_30d: cur?.active_30d ?? true, monthly_tpv: String(cur?.monthly_tpv ?? 0) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.product, d.open]);
  const held = a.products.some((x) => x.product === v.product);
  const submit = async () => {
    if (!ws.guard(a)) return;
    const ok = await ws.save(supabase.from("account_products").upsert({ account_id: a.id, product: v.product, activated_on: v.activated_on || null, active_30d: v.active_30d, monthly_tpv: Math.max(0, Number(v.monthly_tpv) || 0) }, { onConflict: "account_id,product" }), t("Product saved.", "Produit enregistré."));
    if (ok) d.onOpenChange(false);
  };
  const remove = async () => {
    if (!ws.guard(a)) return;
    const ok = await ws.save(supabase.from("account_products").delete().eq("account_id", a.id).eq("product", v.product), t("Product removed.", "Produit retiré."));
    if (ok) d.onOpenChange(false);
  };
  return (
    <Modal {...d} title={t("Add or update a product", "Ajouter ou modifier un produit")} description={a.name}
      footer={<>{held ? <Button variant="outline" onClick={remove}>{t("Remove product", "Retirer le produit")}</Button> : null}<Button onClick={submit}>{t("Save product", "Enregistrer le produit")}</Button></>}>
      <div className="space-y-4">
        <Field label={t("Product", "Produit")}><Select value={v.product} onChange={(e) => setV((p) => ({ ...p, product: e.target.value }))}>{PRODUCTS.map((x) => <option key={x} value={x}>{labels.product(t, x)}</option>)}</Select></Field>
        <Field label={t("Activation date", "Date d'activation")}><Input type="date" value={v.activated_on} onChange={(e) => setV((p) => ({ ...p, activated_on: e.target.value }))} /></Field>
        <Field label={t("Monthly TPV on this product (EUR)", "TPV mensuel sur ce produit (EUR)")}><Input type="number" min={0} inputMode="decimal" value={v.monthly_tpv} onChange={(e) => setV((p) => ({ ...p, monthly_tpv: e.target.value }))} /></Field>
        <label className="flex items-center gap-3 text-sm"><Checkbox className="h-5 w-5" checked={v.active_30d} onCheckedChange={(c) => setV((p) => ({ ...p, active_30d: c === true }))} />{t("Used in the last 30 days", "Utilisé ces 30 derniers jours")}</label>
      </div>
    </Modal>
  );
}

type HistoryKey = "csat" | "nps" | "tickets_opened" | "complaints" | "chargeback_rate" | "logins_per_week";
function SignalHistoryChart({ points }: { points: SignalPoint[] }) {
  const t = useT();
  const f = useFormat();
  const [k, setK] = useState<HistoryKey>("csat");
  const names: Record<HistoryKey, string> = {
    csat: "CSAT", nps: "NPS", tickets_opened: t("Tickets opened (30 days)", "Tickets ouverts (30 jours)"), complaints: t("Complaints (30 days)", "Réclamations (30 jours)"),
    chargeback_rate: t("Chargeback rate (%)", "Taux d'impayés (%)"), logins_per_week: t("Dashboard logins per week", "Connexions par semaine"),
  };
  const data = points.map((x) => ({ day: x.as_of, v: x[k] === null ? null : Number(x[k]) }));
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("Signal history", "Historique des signaux")}</h2>
        <Select aria-label={t("Signal", "Signal")} value={k} onChange={(e) => setK(e.target.value as HistoryKey)} className="w-60">
          {(Object.keys(names) as HistoryKey[]).map((x) => <option key={x} value={x}>{names[x]}</option>)}
        </Select>
      </div>
      {data.length > 1 ? (
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 5, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="day" tickFormatter={(d: string) => f.month(d)} minTickGap={30} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => f.num(v)} domain={k === "csat" ? [1, 5] : k === "nps" ? [-100, 100] : [0, "auto"]} />
              <Tooltip labelFormatter={(d) => f.date(String(d))} formatter={(v) => [v === null ? "–" : f.num(Number(v)), names[k]]} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} />
              <Line type="monotone" dataKey="v" stroke="var(--pulse)" strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("History builds up each time signals are updated or imported.", "L'historique se construit à chaque mise à jour ou import des signaux.")}</p>
      )}
    </div>
  );
}

function ScoreExplainer({ account: a }: { account: AccountView }) {
  const t = useT();
  const { p } = useWorkspace();
  const [whatIf, setWhatIf] = useState(false);
  if (!a.health) return null;
  const names: Record<string, string> = {
    tpv: t("TPV trend", "Tendance du TPV"), adoption: t("Product adoption", "Adoption des produits"), support: t("Support and complaints", "Support et réclamations"),
    engagement: t("Engagement", "Engagement"), billing: t("Billing and chargebacks", "Facturation et impayés"),
  };
  const parts = componentLoss(a.health.drivers, p.weights);
  const steps = whatIf && a.healthInput ? pathToGreen(a.healthInput, p.weights) : [];
  return (
    <div className="space-y-3">
      <ul className="space-y-2" aria-label={t("Score by component", "Score par composante")}>
        {parts.map((c) => {
          const kept = Math.max(0, c.weight - c.lost);
          const ds = a.health?.drivers.filter((d) => d.component === c.component) ?? [];
          return (
            <li key={c.component} className="text-sm">
              <div className="flex justify-between gap-2">
                <span>{names[c.component]}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round(kept)} / {Math.round(c.weight)}</span>
              </div>
              <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={t(`${Math.round(c.lost)} of ${Math.round(c.weight)} points lost`, `${Math.round(c.lost)} points perdus sur ${Math.round(c.weight)}`)}>
                <div className="h-full bg-pulse" style={{ width: `${c.weight ? (kept / c.weight) * 100 : 0}%` }} />
                <div className="h-full bg-band-red/60" style={{ width: `${c.weight ? (c.lost / c.weight) * 100 : 0}%` }} />
              </div>
              {ds.length ? <ul className="mt-1 space-y-0.5 text-xs tabular-nums text-muted-foreground">{ds.map((d) => <li key={d.key}>{driverLine(t, d)}</li>)}</ul> : null}
            </li>
          );
        })}
      </ul>
      {a.health.band !== "green" && a.healthInput ? (
        <div className="border-t pt-3">
          {!whatIf ? (
            <Button size="sm" variant="outline" onClick={() => setWhatIf(true)}>{t("What would make this green?", "Que faudrait-il pour passer au vert ?")}</Button>
          ) : (
            <>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("Path to green (70+)", "Chemin vers le vert (70+)")}</h3>
              {steps.length ? (
                <ol className="space-y-1 text-sm tabular-nums">
                  {steps.map((st, i) => {
                    const d = a.health?.drivers.find((x) => x.key === st.key);
                    return (
                      <li key={st.key} className="flex justify-between gap-2">
                        <span>{i + 1}. {t("Fix", "Corriger")}: {d ? driverLine(t, d).replace(/^[−-]\d+:\s*/, "") : st.key}</span>
                        <span className="shrink-0 font-medium">→ {st.score}</span>
                      </li>
                    );
                  })}
                </ol>
              ) : <p className="text-sm text-muted-foreground">{t("No single signal change gets this account to green.", "Aucun changement de signal ne fait passer ce compte au vert.")}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{t("Each step recalculates the full score with that signal back to normal; the biggest gain comes first.", "Chaque étape recalcule le score avec ce signal revenu à la normale ; le gain le plus important en premier.")}</p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

const TONE_CLASS: Record<Tone, string> = {
  good: "border-l-4 border-l-band-green",
  watch: "border-l-4 border-l-band-amber bg-band-amber-bg/40",
  bad: "border-l-4 border-l-band-red bg-band-red-bg/50",
  neutral: "",
};

function SignalTiles({ account: a, history }: { account: AccountView; history: SignalPoint[] }) {
  const t = useT();
  const f = useFormat();
  const { p } = useWorkspace();
  const s = a.signals;
  if (!s) return <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t("No signals yet. Use Update signals or import a CSV in Settings.", "Pas encore de signaux. Utilisez « Mettre à jour les signaux » ou importez un CSV dans Paramètres.")}</p>;
  const values = { ...s, logins_per_week: Number(s.logins_per_week), csat: s.csat === null ? null : Number(s.csat), chargeback_rate: Number(s.chargeback_rate) };
  const prev = [...history].filter((h) => h.as_of < s.as_of).sort((x, y) => y.as_of.localeCompare(x.as_of))[0];
  const toneWord: Record<Tone, string> = { good: t("Healthy", "Sain"), watch: t("Watch", "À surveiller"), bad: t("Problem", "Problème"), neutral: t("Not scored", "Hors score") };
  const days = (d: string | null) => (d ? agoText(t, daysBetween(d, p.today)) : "");
  const tiles: { key: SignalKey; label: string; value: string; hint: string; num?: number | null; prevNum?: number | null }[] = [
    { key: "csat", label: "CSAT", value: values.csat !== null ? `${f.num(values.csat)} / 5` : "–", hint: t("Watch below 3.5, problem below 3", "À surveiller sous 3,5, problème sous 3"), num: values.csat, prevNum: prev?.csat === undefined || prev?.csat === null ? null : Number(prev.csat) },
    { key: "billing_status", label: t("Billing status", "Facturation"), value: labels.billing(t, s.billing_status), hint: t("Problem when an invoice is overdue", "Problème si une facture est en retard") },
    { key: "chargeback_rate", label: t("Chargeback rate", "Taux d'impayés"), value: `${f.percent(values.chargeback_rate)}`, hint: t("Watch above 0.5%, problem above 1%", "À surveiller au-dessus de 0,5 %, problème au-dessus de 1 %"), num: values.chargeback_rate, prevNum: prev ? Number(prev.chargeback_rate) : null },
    { key: "complaints", label: t("Complaints (30 days)", "Réclamations (30 jours)"), value: String(s.complaints), hint: t("Watch at 1, problem from 2", "À surveiller à 1, problème dès 2"), num: s.complaints, prevNum: prev?.complaints ?? null },
    { key: "tickets_opened", label: t("Tickets opened (30 days)", "Tickets ouverts (30 jours)"), value: String(s.tickets_opened), hint: t("Watch above 2, problem from 6", "À surveiller au-delà de 2, problème dès 6"), num: s.tickets_opened, prevNum: prev?.tickets_opened ?? null },
    { key: "tickets_escalated", label: t("Tickets escalated (30 days)", "Tickets remontés au niveau 2 (30 jours)"), value: String(s.tickets_escalated), hint: t("Watch at 1, problem from 2", "À surveiller à 1, problème dès 2") },
    { key: "last_contact", label: t("Last meaningful contact", "Dernier contact utile"), value: s.last_contact ? f.date(s.last_contact) : "–", hint: s.last_contact ? `${days(s.last_contact)} · ${t("watch after 30, problem after 60", "à surveiller après 30, problème après 60")}` : t("No contact recorded", "Aucun contact enregistré") },
    { key: "last_login", label: t("Last dashboard login", "Dernière connexion"), value: s.last_login ? f.date(s.last_login) : "–", hint: s.last_login ? `${days(s.last_login)} · ${t("watch after 14, problem after 30", "à surveiller après 14, problème après 30")}` : t("Never logged in", "Jamais connecté") },
    { key: "main_contact_left", label: t("Main contact left", "Contact principal parti"), value: s.main_contact_left ? t("Yes", "Oui") : t("No", "Non"), hint: t("Problem until a new contact is in place", "Problème tant qu'aucun nouveau contact n'est en place") },
    { key: "nps", label: "NPS", value: s.nps !== null ? String(s.nps) : "–", hint: t("Shown for context, not part of the score", "Affiché à titre indicatif, hors score"), num: s.nps, prevNum: prev?.nps ?? null },
    { key: "logins_per_week", label: t("Dashboard logins per week", "Connexions par semaine"), value: f.num(values.logins_per_week), hint: t("Shown for context; the score uses the last login date", "À titre indicatif ; le score utilise la date de dernière connexion"), num: values.logins_per_week, prevNum: prev ? Number(prev.logins_per_week) : null },
  ];
  const order: Record<Tone, number> = { bad: 0, watch: 1, good: 2, neutral: 3 };
  const sorted = tiles.map((x) => ({ ...x, tone: toneOf(x.key, values, p.today) })).sort((x, y) => order[x.tone] - order[y.tone]);
  const problems = sorted.filter((x) => x.tone === "bad").length;
  return (
    <section aria-labelledby="signals-h">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="signals-h" className="text-sm font-semibold">{problems ? t(`${problems} ${problems === 1 ? "signal needs" : "signals need"} attention`, `${problems} signa${problems === 1 ? "l" : "ux"} à traiter`) : t("All scored signals are healthy", "Tous les signaux notés sont sains")}</h2>
        <span className="text-xs text-muted-foreground">{t("As of", "Au")} {f.date(s.as_of)}{prev ? ` · ${t("changes since", "évolution depuis le")} ${f.date(prev.as_of)}` : ""}</span>

      </div>
      {staleDays(s.as_of, p.today) !== null ? (
        <p role="status" className="mb-3 rounded-md border border-band-amber/40 bg-band-amber-bg px-3 py-2 text-sm text-band-amber-fg">
          {t(`These signals are ${staleDays(s.as_of, p.today)} days old. The score may look healthier than the merchant is: update them before relying on it.`, `Ces signaux datent de ${staleDays(s.as_of, p.today)} jours. Le score peut paraître meilleur que la réalité : mettez-les à jour avant de vous y fier.`)}
        </p>
      ) : null}
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((x) => {
          const d = x.num === undefined ? null : deltaOf(x.num ?? null, x.prevNum);
          const up = UP_IS_GOOD[x.key];
          const better = d === null || up === null || up === undefined ? null : (d > 0) === up;
          return (
            <div key={x.key} className={`rounded-lg border bg-card p-3 ${TONE_CLASS[x.tone]}`}>
              <dt className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{x.label}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${x.tone === "bad" ? "bg-band-red-bg text-band-red-fg" : x.tone === "watch" ? "bg-band-amber-bg text-band-amber-fg" : x.tone === "good" ? "bg-band-green-bg text-band-green-fg" : "bg-muted"}`}>{toneWord[x.tone]}</span>
              </dt>
              <dd className="mt-1 flex items-baseline gap-2">
                <span className="text-lg font-semibold tabular-nums">{x.value}</span>
                {d !== null ? <span className={`text-xs tabular-nums ${better === null ? "text-muted-foreground" : better ? "text-band-green-fg" : "text-band-red-fg"}`}>{d > 0 ? "▲" : "▼"} {f.num(Math.abs(d))}</span> : null}
              </dd>
              <dd className="mt-0.5 text-xs text-muted-foreground">{x.hint}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function TpvChart({ months }: { months: { month: string; tpv: number }[] }) {
  const t = useT();
  const f = useFormat();
  if (months.length === 0) return <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t("No TPV yet. Add a month under Update signals or import a CSV in Settings.", "Pas encore de TPV. Ajoutez un mois via « Mettre à jour les signaux » ou importez un CSV dans Paramètres.")}</p>;
  const avg = months.reduce((s, m) => s + m.tpv, 0) / months.length;
  const data = months.map((m, i) => ({ ...m, drop: i > 0 && (months[i - 1]?.tpv ?? 0) > 0 && m.tpv < (months[i - 1]?.tpv ?? 0) * 0.85 }));
  return (
    <section aria-labelledby="tpv-h" className="rounded-lg border bg-card p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tpv-h" className="text-sm font-semibold">{t("Payment volume by month", "Volume de paiements par mois")}</h2>
        <span className="text-xs text-muted-foreground">{t(`Dashed line: ${months.length}-month average ${f.eur(Math.round(avg))}. Red bars fell 15% or more on the month before.`, `Ligne pointillée : moyenne sur ${months.length} mois ${f.eur(Math.round(avg))}. Barres rouges : baisse de 15 % ou plus par rapport au mois précédent.`)}</span>
      </div>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 5, right: 8, bottom: 0, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
            <XAxis dataKey="month" tickFormatter={(d: string) => f.month(d)} tick={{ fontSize: 11 }} minTickGap={8} />
            <YAxis tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} tick={{ fontSize: 11 }} width={40} />
            <Tooltip labelFormatter={(d) => f.month(String(d))} formatter={(v) => [f.eur(Number(v)), "TPV"]} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} cursor={{ fill: "var(--muted)", opacity: 0.4 }} />
            <ReferenceLine y={avg} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
            <Bar dataKey="tpv" isAnimationActive={false} radius={[4, 4, 0, 0]}>{data.map((m) => <Cell key={m.month} fill={m.drop ? "var(--band-red)" : "var(--pulse)"} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground">{t("Show as a table", "Afficher en tableau")}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              <tr>{months.map((m) => <th key={m.month} scope="col" className="whitespace-nowrap px-3 py-1.5 text-right text-xs font-medium text-muted-foreground">{f.month(m.month)}</th>)}</tr>
              <tr>{months.map((m) => <td key={m.month} className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{f.eur(m.tpv)}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
