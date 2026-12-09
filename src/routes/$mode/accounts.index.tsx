import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Download, Plus, Search } from "lucide-react";
import { AccountDialog } from "@/components/dialogs";
import { ChurnedTag, Empty, HealthBadge, PageHeader, Sparkline, Trend } from "@/components/bits";
import { Select } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STAGES } from "@/lib/constants";
import { download, toCsv } from "@/lib/csv";
import { driverLine, labels, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/accounts/")({
  head: () => ({ meta: [{ title: "Accounts — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Accounts,
});

type Sort = "name" | "score" | "tpv" | "revenue" | "renewal";

function Accounts() {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const [q, setQ] = useState("");
  const [band, setBand] = useState("all");
  const [owner, setOwner] = useState("all");
  const [stage, setStage] = useState("active");
  const [sort, setSort] = useState<Sort>("score");
  const [shown, setShown] = useState(50);
  const [adding, setAdding] = useState(false);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = p.accounts.filter(
      (a) =>
        (!needle || a.name.toLowerCase().includes(needle)) &&
        (band === "all" || a.health?.band === band) &&
        (owner === "all" || a.owner_id === owner) &&
        (stage === "all" || (stage === "active" ? a.stage !== "Churned" : a.stage === stage)),
    );
    const by: Record<Sort, (a: (typeof list)[number]) => number | string> = {
      name: (a) => a.name,
      score: (a) => a.health?.score ?? 999,
      tpv: (a) => -a.latestTpv,
      revenue: (a) => -a.annual_revenue,
      renewal: (a) => a.renewal_date ?? "9999",
    };
    return [...list].sort((x, y) => {
      const a = by[sort](x);
      const b = by[sort](y);
      return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
    });
  }, [p.accounts, q, band, owner, stage, sort]);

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
      <PageHeader title={t("Accounts", "Comptes")} subtitle={t(`${rows.length} of ${p.accounts.length} merchants`, `${rows.length} marchands sur ${p.accounts.length}`)}>
        <Button variant="outline" onClick={exportAccounts}><Download className="h-4 w-4" aria-hidden="true" />{t("Export accounts", "Exporter les comptes")}</Button>
        <Button variant="outline" onClick={exportScores}><Download className="h-4 w-4" aria-hidden="true" />{t("Export scores", "Exporter les scores")}</Button>
        <Button variant="outline" onClick={exportGoals}><Download className="h-4 w-4" aria-hidden="true" />{t("Export goals", "Exporter les objectifs")}</Button>
        <Button onClick={() => { if (ws.guard()) setAdding(true); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add account", "Ajouter un compte")}</Button>
      </PageHeader>

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input aria-label={t("Search accounts", "Rechercher un compte")} placeholder={t("Search accounts", "Rechercher un compte")} value={q} onChange={(e) => { setQ(e.target.value); setShown(50); }} className="pl-9" />
        </div>
        <Select aria-label={t("Health band", "Niveau de santé")} value={band} onChange={(e) => setBand(e.target.value)}>
          <option value="all">{t("All health bands", "Tous les niveaux")}</option>
          <option value="green">{labels.band(t, "green")}</option>
          <option value="amber">{labels.band(t, "amber")}</option>
          <option value="red">{labels.band(t, "red")}</option>
        </Select>
        <Select aria-label={t("Owner", "Responsable")} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Select aria-label={t("Stage", "Étape")} value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="active">{t("Active accounts", "Comptes actifs")}</option>
          <option value="all">{t("All stages", "Toutes les étapes")}</option>
          {STAGES.map((s) => <option key={s} value={s}>{labels.stage(t, s)}</option>)}
        </Select>
        <Select aria-label={t("Sort", "Tri")} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="score">{t("Sort: lowest health first", "Tri : santé la plus basse")}</option>
          <option value="name">{t("Sort: name", "Tri : nom")}</option>
          <option value="tpv">{t("Sort: highest TPV", "Tri : TPV le plus élevé")}</option>
          <option value="revenue">{t("Sort: highest revenue", "Tri : revenu le plus élevé")}</option>
          <option value="renewal">{t("Sort: next renewal", "Tri : prochain renouvellement")}</option>
        </Select>
      </div>

      {rows.length === 0 ? (
        <Empty>
          {p.accounts.length === 0
            ? <>{t("No accounts yet. Add your first merchant, or import your book from a CSV in ", "Aucun compte pour l'instant. Ajoutez votre premier marchand, ou importez votre portefeuille depuis un CSV dans ")}<Link to="/$mode/settings" params={{ mode }} className="font-medium underline">{t("Settings", "Réglages")}</Link>.</>
            : t("No accounts match these filters.", "Aucun compte ne correspond à ces filtres.")}
        </Empty>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">{t("Merchant", "Marchand")}</th>
                  <th className="px-3 py-2">{t("Health", "Santé")}</th>
                  <th className="px-3 py-2 text-right">{t("TPV / month", "TPV / mois")}</th>
                  <th className="px-3 py-2">{t("3-month trend", "Tendance 3 mois")}</th>
                  <th className="px-3 py-2 text-right">{t("Annual revenue", "Revenu annuel")}</th>
                  <th className="px-3 py-2">{t("Renewal", "Renouvellement")}</th>
                  <th className="px-3 py-2">{t("Owner", "Responsable")}</th>
                  <th className="px-3 py-2">{t("Stage", "Étape")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((a) => (
                  <tr key={a.id} className="border-t hover:bg-accent/40">
                    <td className="px-3 py-2">
                      <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="font-medium underline-offset-4 hover:underline">{a.name}</Link>
                      <div className="text-xs text-muted-foreground">{labels.sector(t, a.sector)} · {labels.country(t, a.country)} · {labels.segment(t, a.segment)}</div>
                    </td>
                    <td className="px-3 py-2">{a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : <ChurnedTag />}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.eur(a.latestTpv)}</td>
                    <td className="px-3 py-2"><div className="flex items-center gap-2"><Sparkline values={a.tpv.map((x) => x.tpv)} label={t("TPV, last 12 months", "TPV, 12 derniers mois")} /><Trend pct={a.trend} text={f.pct(a.trend === null ? null : Math.round(a.trend))} /></div></td>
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
