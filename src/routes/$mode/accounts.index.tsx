import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Bookmark, ChevronDown, Clock, CreditCard, Download, FileText, Globe, Plus, Search, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_DIR, NO_FILTERS, filterAccounts, sortAccounts, type Dir, type Filters, type SavedView, type SortKey } from "@/lib/accountFilter";
import { AccountDialog } from "@/components/dialogs";
import { ChurnedTag, Empty, HealthBadge, NoDataTag, PageHeader, Sparkline, Trend } from "@/components/bits";
import { Select } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { COUNTRIES, PRODUCTS, SEGMENTS, STAGES } from "@/lib/constants";
import { download, toCsv } from "@/lib/csv";
import { driverLine, labels, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { staleDays } from "@/lib/signalStatus";

const PRODUCT_ICON = { card_reader: CreditCard, online_checkout: Globe, invoicing: FileText } as const;

type Search = { band?: string; owner?: string; stage?: string; risk?: "90"; reason?: string };
const str = (v: unknown) => (typeof v === "string" && v.length <= 60 ? v : undefined);

export const Route = createFileRoute("/$mode/accounts/")({
  // Dashboards link here with filters already set (band, owner, stage, revenue at risk, churn reason).
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    const band = str(s["band"]); if (band) out.band = band;
    const owner = str(s["owner"]); if (owner) out.owner = owner;
    const stage = str(s["stage"]); if (stage) out.stage = stage;
    if (s["risk"] === "90" || s["risk"] === 90) out.risk = "90";
    const reason = str(s["reason"]); if (reason) out.reason = reason;
    return out;
  },
  head: () => ({ meta: [{ title: "Accounts — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Accounts,
});

const VIEWS_KEY = (mode: string) => `vitals-views-${mode}`;
function loadViews(mode: string): SavedView[] {
  try {
    const raw = window.localStorage.getItem(VIEWS_KEY(mode));
    return raw ? (JSON.parse(raw) as SavedView[]).filter((v) => v && typeof v.name === "string" && v.filters) : [];
  } catch {
    return [];
  }
}
function storeViews(mode: string, views: SavedView[]) {
  try {
    window.localStorage.setItem(VIEWS_KEY(mode), JSON.stringify(views));
  } catch {
    /* storage can be unavailable; views then last for this visit only */
  }
}

function Accounts() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p, wsId } = ws;
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const fromSearch = (): Filters => ({ ...NO_FILTERS, band: search.band ?? "all", owner: search.owner ?? "all", stage: search.stage ?? (search.reason ? "Churned" : "active") });
  const [fl, setFl] = useState<Filters>(fromSearch);
  useEffect(() => {
    setFl(fromSearch());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.band, search.owner, search.stage, search.reason]);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => { setFl((x) => ({ ...x, [k]: v })); setShown(50); };
  const risk = search.risk === "90";
  const reason = search.reason;
  const reasonOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of [...p.outcomes].sort((x, y) => x.recorded_on.localeCompare(y.recorded_on))) if (o.outcome === "Churned" && o.churn_reason) m.set(o.account_id, o.churn_reason);
    return m;
  }, [p.outcomes]);
  const clearPreset = () => void navigate({ to: "/$mode/accounts", params: { mode }, search: {}, replace: true });
  const [sort, setSort] = useState<SortKey>("score");
  const [dir, setDir] = useState<Dir>("asc");
  const sortBy = (k: SortKey) => { if (k === sort) setDir((d) => (d === "asc" ? "desc" : "asc")); else { setSort(k); setDir(DEFAULT_DIR[k]); } };
  const [shown, setShown] = useState(50);
  const [adding, setAdding] = useState(false);
  const [views, setViews] = useState<SavedView[]>([]);
  useEffect(() => setViews(loadViews(mode)), [mode]);
  const [naming, setNaming] = useState<string | null>(null);

  // Contacts are searched too, once at least two letters are typed.
  const needle = q.trim().toLowerCase();
  const contacts = useQuery({
    queryKey: ["search-contacts", mode],
    enabled: needle.length >= 2,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("contacts").select("id, name, role, email, account_id").eq("workspace_id", wsId).limit(5000);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  const matchIds = useMemo(() => {
    if (!needle) return null;
    const ids = new Set(p.accounts.filter((a) => a.name.toLowerCase().includes(needle)).map((a) => a.id));
    for (const c of contacts.data ?? []) if (`${c.name} ${c.email} ${c.role}`.toLowerCase().includes(needle)) ids.add(c.account_id);
    return ids;
  }, [needle, p.accounts, contacts.data]);

  const rows = useMemo(() => {
    const list = filterAccounts(p.accounts, fl, p.today, matchIds).filter(
      (a) =>
        (!risk || (!!a.health && a.health.band !== "green" && a.renewalInDays !== null && a.renewalInDays >= 0 && a.renewalInDays <= 90)) &&
        (!reason || reasonOf.get(a.id) === reason),
    );
    return sortAccounts(list, sort, dir);
  }, [p.accounts, p.today, fl, matchIds, sort, dir, risk, reason, reasonOf]);

  const presets: SavedView[] = [
    ...(ws.userId && p.members.some((m) => m.id === ws.userId) ? [{ name: t("My red accounts renewing this quarter", "Mes comptes rouges à renouveler ce trimestre"), filters: { ...NO_FILTERS, owner: ws.userId, band: "red", renew: "quarter" as const }, sort: "renewal" as SortKey, dir: "asc" as Dir }] : []),
    { name: t("At risk, renewing in 90 days", "À risque, renouvellement sous 90 jours"), filters: { ...NO_FILTERS, band: "red", renew: "90" }, sort: "revenue", dir: "desc" },
    { name: t("Expansion candidates", "Opportunités de développement"), filters: { ...NO_FILTERS, expansion: true }, sort: "revenue", dir: "desc" },
    { name: t("Card reader only", "Terminal uniquement"), filters: { ...NO_FILTERS, product: "no:online_checkout" }, sort: "tpv", dir: "desc" },
  ];
  const applyView = (v: SavedView) => { setFl(v.filters); setSort(v.sort); setDir(v.dir); setShown(50); };
  const saveView = () => {
    const name = (naming ?? "").trim().slice(0, 60);
    if (!name) return;
    const next = [...views.filter((v) => v.name !== name), { name, filters: fl, sort, dir }];
    setViews(next);
    storeViews(mode, next);
    setNaming(null);
  };
  const removeView = (name: string) => { const next = views.filter((v) => v.name !== name); setViews(next); storeViews(mode, next); };
  const filtered = JSON.stringify(fl) !== JSON.stringify(NO_FILTERS) || !!needle;

  const exportAccounts = () =>
    download(
      "vitals-accounts.csv",
      toCsv(rows.map((a) => ({
        name: a.name, sector: a.sector, mcc: a.mcc, segment: a.segment, country: a.country, language: a.language, plan: a.plan,
        products: a.products.map((x) => x.product).join(" | "), monthly_tpv_eur: a.latestTpv, tpv_trend_3m_pct: a.trend === null ? "" : a.trend.toFixed(1),
        annual_revenue_eur: a.annual_revenue, contract_start: a.contract_start, renewal_date: a.renewal_date, owner: a.owner?.full_name ?? "", stage: a.stage,
        health_score: a.health?.score ?? "", health_band: a.health?.band ?? "",
      }))),
    );
  const exportScores = () =>
    download(
      "vitals-scores.csv",
      toCsv(rows.filter((a) => a.health).map((a) => ({
        name: a.name, date: p.today, health_score: a.health?.score ?? "", health_band: a.health?.band ?? "", score_14_days_ago: a.scoreBefore ?? "",
        drivers: (a.health?.drivers ?? []).map((d) => driverLine(t, d)).join(" | "),
      }))),
    );

  const exportGoals = () =>
    download(
      "vitals-success-goals.csv",
      toCsv(p.goals.map((g) => {
        const a = p.accounts.find((x) => x.id === g.account_id);
        return { account: a?.name ?? "", goal: g.goal, metric: g.metric, target: g.target ?? "", due_on: g.due_on ?? "", agreed_on: g.agreed_on ?? "", source: g.source, status: g.status, owner: a?.owner?.full_name ?? "" };
      })),
    );

  return (
    <>
      <PageHeader title={t("Accounts", "Comptes")} subtitle={t(`${rows.length} of ${p.accounts.length} merchants`, `${rows.length} commerçants sur ${p.accounts.length}`)}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline"><Download className="h-4 w-4" aria-hidden="true" />{t("Export", "Exporter")}<ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={exportAccounts}>{t("Accounts (CSV)", "Comptes (CSV)")}</DropdownMenuItem>
            <DropdownMenuItem onSelect={exportScores}>{t("Scores (CSV)", "Scores (CSV)")}</DropdownMenuItem>
            <DropdownMenuItem onSelect={exportGoals}>{t("Success goals (CSV)", "Objectifs (CSV)")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button onClick={() => { if (ws.guard()) setAdding(true); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add account", "Ajouter un compte")}</Button>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-1.5" aria-label={t("Views", "Vues")}>
        {presets.map((v) => <Button key={v.name} size="sm" variant="outline" className="rounded-full" onClick={() => applyView(v)}>{v.name}</Button>)}
        {views.map((v) => (
          <span key={v.name} className="inline-flex items-center rounded-full border bg-accent/60">
            <button type="button" className="min-h-8 px-3 text-sm font-medium" onClick={() => applyView(v)}>{v.name}</button>
            <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent" aria-label={t(`Delete view ${v.name}`, `Supprimer la vue ${v.name}`)} onClick={() => removeView(v.name)}><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
          </span>
        ))}
        {naming === null ? (
          <Button size="sm" variant="ghost" className="rounded-full" disabled={!filtered} onClick={() => setNaming("")}><Bookmark className="h-4 w-4" aria-hidden="true" />{t("Save this view", "Enregistrer cette vue")}</Button>
        ) : (
          <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); saveView(); }}>
            <Input autoFocus aria-label={t("View name", "Nom de la vue")} value={naming} maxLength={60} onChange={(e) => setNaming(e.target.value)} placeholder={t("Name this view", "Nommer la vue")} className="h-8 w-48" />
            <Button size="sm" type="submit" disabled={!naming.trim()}>{t("Save", "Enregistrer")}</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setNaming(null)}>{t("Cancel", "Annuler")}</Button>
          </form>
        )}
        {filtered ? <Button size="sm" variant="ghost" className="rounded-full" onClick={() => { setFl(NO_FILTERS); setQ(""); }}>{t("Reset filters", "Réinitialiser")}</Button> : null}
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input aria-label={t("Search merchants or contacts", "Rechercher un commerçant ou un contact")} placeholder={t("Search merchants or contacts", "Commerçant ou contact")} value={q} onChange={(e) => { setQ(e.target.value); setShown(50); }} className="pl-9" />
        </div>
        <Select aria-label={t("Health band", "Niveau de santé")} value={fl.band} onChange={(e) => set("band", e.target.value)}>
          <option value="all">{t("All health bands", "Tous les niveaux")}</option>
          <option value="green">{labels.band(t, "green")}</option>
          <option value="amber">{labels.band(t, "amber")}</option>
          <option value="red">{labels.band(t, "red")}</option>
        </Select>
        <Select aria-label={t("Owner", "Responsable")} value={fl.owner} onChange={(e) => set("owner", e.target.value)}>
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Select aria-label={t("Stage", "Étape")} value={fl.stage} onChange={(e) => set("stage", e.target.value)}>
          <option value="active">{t("Active accounts", "Comptes actifs")}</option>
          <option value="all">{t("All stages", "Toutes les étapes")}</option>
          {STAGES.map((st) => <option key={st} value={st}>{labels.stage(t, st)}</option>)}
        </Select>
        <Select aria-label={t("Country", "Pays")} value={fl.country} onChange={(e) => set("country", e.target.value)}>
          <option value="all">{t("All countries", "Tous les pays")}</option>
          {COUNTRIES.map((c) => <option key={c} value={c}>{labels.country(t, c)}</option>)}
        </Select>
        <Select aria-label={t("Segment", "Segment")} value={fl.segment} onChange={(e) => set("segment", e.target.value)}>
          <option value="all">{t("All segments", "Tous les segments")}</option>
          {SEGMENTS.map((sg) => <option key={sg} value={sg}>{labels.segment(t, sg)}</option>)}
        </Select>
        <Select aria-label={t("Product", "Produit")} value={fl.product} onChange={(e) => set("product", e.target.value)}>
          <option value="all">{t("Any product", "Tous produits")}</option>
          {PRODUCTS.map((k) => <option key={k} value={k}>{t("Has", "Avec")} {labels.product(t, k)}</option>)}
          {PRODUCTS.map((k) => <option key={`no:${k}`} value={`no:${k}`}>{t("Without", "Sans")} {labels.product(t, k)}</option>)}
        </Select>
        <Select aria-label={t("Renewal", "Renouvellement")} value={fl.renew} onChange={(e) => set("renew", e.target.value as Filters["renew"])}>
          <option value="all">{t("Any renewal date", "Toute date")}</option>
          <option value="quarter">{t("Renewing this quarter", "Ce trimestre")}</option>
          <option value="90">{t("Renewing in 90 days", "Sous 90 jours")}</option>
        </Select>
        <Select aria-label={t("Sort", "Tri")} value={sort} onChange={(e) => { const k = e.target.value as SortKey; setSort(k); setDir(DEFAULT_DIR[k]); }} className="md:hidden">
          <option value="score">{t("Sort: lowest health first", "Tri : santé la plus faible")}</option>
          <option value="name">{t("Sort: name", "Tri : nom")}</option>
          <option value="tpv">{t("Sort: highest TPV", "Tri : TPV le plus élevé")}</option>
          <option value="revenue">{t("Sort: highest revenue", "Tri : revenu le plus élevé")}</option>
          <option value="renewal">{t("Sort: next renewal", "Tri : prochain renouvellement")}</option>
          <option value="alerts">{t("Sort: most open alerts", "Tri : le plus d'alertes")}</option>
        </Select>
        <label className="flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm">
          <Checkbox checked={fl.expansion} onCheckedChange={(c) => set("expansion", c === true)} />{t("Expansion candidates", "Opportunités")}
        </label>
      </div>

      {risk || reason ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-accent/50 px-3 py-2 text-sm">
          <span>
            {risk ? t("Showing amber and red accounts renewing in the next 90 days.", "Comptes orange et rouges à renouveler sous 90 jours.") : null}
            {reason ? t(`Showing merchants lost for: ${labels.reason(t, reason)}.`, `Commerçants perdus, motif : ${labels.reason(t, reason)}.`) : null}
          </span>
          <Button size="sm" variant="outline" onClick={clearPreset}>{t("Clear", "Effacer")}</Button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Empty>
          {p.accounts.length === 0
            ? <>{t("No accounts yet. Add your first merchant, or import your book from a CSV in ", "Aucun compte pour l'instant. Ajoutez votre premier commerçant, ou importez votre portefeuille depuis un CSV dans ")}<Link to="/$mode/settings" params={{ mode }} className="font-medium underline">{t("Settings", "Paramètres")}</Link>.</>
            : t("No accounts match these filters.", "Aucun compte ne correspond à ces filtres.")}
        </Empty>
      ) : (
        <>
          <div className="hidden max-h-[calc(100dvh-var(--banner-h,0px)-9rem)] overflow-auto rounded-lg border md:block">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted text-left text-xs font-medium text-muted-foreground shadow-[0_1px_0_var(--border)]">
                <tr>
                  <SortTh k="name" cur={sort} dir={dir} onSort={sortBy} sticky>{t("Merchant", "Commerçant")}</SortTh>
                  <SortTh k="score" cur={sort} dir={dir} onSort={sortBy}>{t("Health", "Santé")}</SortTh>
                  <SortTh k="alerts" cur={sort} dir={dir} onSort={sortBy} right>{t("Open alerts", "Alertes")}</SortTh>
                  <SortTh k="tpv" cur={sort} dir={dir} onSort={sortBy} right>{t("TPV / month", "TPV / mois")}</SortTh>
                  <th className="px-3 py-2">{t("3-month trend", "Tendance 3 mois")}</th>
                  <th className="px-3 py-2" title={t("Card reader · Online checkout · Invoicing. Filled = used in the last 30 days, struck = held but unused, dashed = not held.", "Terminal de paiement · Paiement en ligne · Facturation. Plein = utilisé sur 30 jours, barré = souscrit mais inutilisé, pointillé = non souscrit.")}>{t("Products", "Produits")}</th>
                  <SortTh k="revenue" cur={sort} dir={dir} onSort={sortBy} right>{t("Fees / year", "Frais / an")}</SortTh>
                  <SortTh k="renewal" cur={sort} dir={dir} onSort={sortBy}>{t("Renewal", "Renouvellement")}</SortTh>
                  <th className="px-3 py-2">{t("Owner", "Responsable")}</th>
                  <th className="px-3 py-2">{t("Stage", "Étape")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((a) => (
                  <tr key={a.id} className="group border-t hover:bg-accent/40">
                    <td className="sticky left-0 min-w-56 bg-background px-3 py-2 group-hover:bg-accent/40">
                      <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="font-medium underline-offset-4 hover:underline">{a.name}</Link>
                      <div className="text-xs text-muted-foreground">{labels.sector(t, a.sector)} · {labels.country(t, a.country)} · {labels.segment(t, a.segment)}</div>
                    </td>
                    <td className="px-3 py-2"><span className="inline-flex items-center gap-1">{a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : <ChurnedTag />}{a.health && !a.signals && a.tpv.length === 0 ? <NoDataTag /> : null}{a.health && staleDays(a.signals?.as_of, p.today) !== null ? <Clock className="h-3.5 w-3.5 text-band-amber-fg" aria-label={t("Signals are over 30 days old", "Signaux de plus de 30 jours")}><title>{t("Signals are over 30 days old", "Signaux de plus de 30 jours")}</title></Clock> : null}</span></td>
                    <td className="px-3 py-2 text-right tabular-nums">{(() => { const n = a.alerts.filter((x) => x.state === "open").length; return n ? <span className="font-medium">{n}</span> : <span className="text-muted-foreground">–</span>; })()}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.eur(a.latestTpv)}</td>
                    <td className="px-3 py-2"><div className="flex items-center gap-2"><Sparkline values={a.tpv.map((x) => x.tpv)} label={t("TPV, last 12 months", "TPV, 12 derniers mois")} /><Trend pct={a.trend} text={f.pct(a.trend === null ? null : Math.round(a.trend))} /></div></td>
                    <td className="px-3 py-2"><span className="flex gap-1">{PRODUCTS.map((k) => { const pr = a.products.find((x) => x.product === k); return <span key={k} title={labels.product(t, k)} aria-label={`${labels.product(t, k)}: ${pr ? (pr.active_30d ? t("active", "actif") : t("held, not used", "souscrit, inutilisé")) : t("not held", "non souscrit")}`} className={`inline-flex h-6 min-w-6 items-center justify-center rounded border px-1 ${pr ? (pr.active_30d ? "border-pulse/40 bg-accent text-foreground" : "text-muted-foreground opacity-60 [background:linear-gradient(to_top_right,transparent_45%,currentColor_47%,currentColor_53%,transparent_55%)]") : "border-dashed text-muted-foreground/40"}`}>{(() => { const I = PRODUCT_ICON[k]; return <I className="h-3.5 w-3.5" aria-hidden="true" />; })()}</span>; })}</span></td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.eur(a.annual_revenue)}</td>
                    <td className="px-3 py-2 tabular-nums">{a.stage === "Churned" ? "–" : f.date(a.renewal_date)}</td>
                    <td className="px-3 py-2">{a.owner?.full_name ?? "–"}</td>
                    <td className="px-3 py-2">{labels.stage(t, a.stage)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {rows.slice(0, shown).map((a) => (
              <li key={a.id}>
                <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="block rounded-lg border bg-card p-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{a.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{labels.sector(t, a.sector)} · {labels.country(t, a.country)}</div>
                    </div>
                    {a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : <ChurnedTag />}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                    <span>{f.eur(a.latestTpv)} {t("/ month", "/ mois")}</span>
                    <Trend pct={a.trend} text={f.pct(a.trend === null ? null : Math.round(a.trend))} />
                    <span>{t("Renews", "Renouv.")} {a.stage === "Churned" ? "–" : f.date(a.renewal_date)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {rows.length > shown ? (
            <Button variant="outline" className="mt-3 w-full" onClick={() => setShown((n) => n + 50)}>
              {t(`Show more (${rows.length - shown} left)`, `Afficher plus (${rows.length - shown} restants)`)}
            </Button>
          ) : null}
        </>
      )}
      <AccountDialog open={adding} onOpenChange={setAdding} account={null} />
    </>
  );
}

function SortTh({ k, cur, dir, onSort, right, sticky, children }: { k: SortKey; cur: SortKey; dir: Dir; onSort: (k: SortKey) => void; right?: boolean; sticky?: boolean; children: ReactNode }) {
  const active = k === cur;
  return (
    <th className={`px-3 py-2 ${right ? "text-right" : ""} ${sticky ? "sticky left-0 z-20 bg-muted" : ""}`} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(k)} className={`inline-flex items-center gap-1 rounded hover:text-foreground ${active ? "text-foreground" : ""}`}>
        {children}
        {active ? (dir === "asc" ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />) : <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />}
      </button>
    </th>
  );
}
