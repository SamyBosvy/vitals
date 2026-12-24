import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Info, ListChecks, Mail } from "lucide-react";
import { DraftDialog, PlaybookDialog } from "@/components/dialogs";
import { Empty, HealthBadge, PageHeader, Stat } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/fields";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { download, toCsv } from "@/lib/csv";
import type { AccountView } from "@/lib/derive";
import { ESTIMATE, type Expansion } from "@/lib/health";
import { WIN_WINDOW_DAYS, dealsOf, pipelineOf } from "@/lib/pipeline";
import { frNum, labels, ruleText, useFormat, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/expansion")({
  head: () => ({ meta: [{ title: "Expansion — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: ExpansionPage,
});

function ExpansionPage() {
  const t = useT();
  const f = useFormat();
  const { mode, p } = useWorkspace();
  const [playbook, setPlaybook] = useState<AccountView | null>(null);
  const [draft, setDraft] = useState<{ account: AccountView; reason: string } | null>(null);
  type SortKey = "name" | "health" | "tpv" | "estimate";
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "estimate", dir: -1 });
  const [owner, setOwner] = useState("all");
  const all = useMemo(() => {
    const out: { account: AccountView; e: Expansion }[] = [];
    for (const a of p.active) for (const e of a.expansions) out.push({ account: a, e });
    return out;
  }, [p.active]);
  const rows = useMemo(() => {
    const val = (r: (typeof all)[number]): string | number =>
      sort.key === "name" ? r.account.name : sort.key === "health" ? (r.account.health?.score ?? -1) : sort.key === "tpv" ? r.account.latestTpv : r.e.estimate;
    return all
      .filter((r) => owner === "all" || r.account.owner_id === owner)
      .sort((x, y) => { const a = val(x), b = val(y); return (typeof a === "string" ? a.localeCompare(String(b)) : a - Number(b)) * sort.dir || y.e.estimate - x.e.estimate; });
  }, [all, sort, owner]);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));
  const Head = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => (
    <th className={`px-3 py-2 ${right ? "text-right" : ""}`} aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => toggle(k)} className={`inline-flex items-center gap-1 hover:text-foreground ${right ? "flex-row-reverse" : ""}`}>
        {children}
        {sort.key === k ? (sort.dir === 1 ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />) : <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />}
      </button>
    </th>
  );
  const total = rows.reduce((s, r) => s + r.e.estimate, 0);
  const expTpl = p.templates.find((x) => x.key === "expansion");
  const deals = useMemo(
    () => dealsOf(p.runs.filter((r) => r.template_id === expTpl?.id).map((r) => ({ ...r, open: p.tasks.some((k) => k.run_id === r.id && !k.done_at) })), p.products, p.today),
    [p.runs, p.tasks, p.products, p.today, expTpl],
  );
  const pipe = useMemo(() => pipelineOf(all.map((r) => ({ accountId: r.account.id, estimate: r.e.estimate })), deals, p.today), [all, deals, p.today]);
  const recentWins = deals.filter((d) => d.stage === "won").sort((a, b) => (b.closed ?? "").localeCompare(a.closed ?? "")).slice(0, 5);
  const stageChip = (id: string) => {
    const st = pipe.stageOf.get(id);
    return st === "pitched"
      ? <span className="rounded-full border border-pulse/40 bg-accent px-2 py-0.5 text-[11px] font-medium">{t("Pitched", "Proposé")}</span>
      : <span className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">{t("Identified", "Identifié")}</span>;
  };
  const how = (e: Expansion) =>
    e.rule === "reader_no_checkout"
      ? t(`Assumes online sales add ${ESTIMATE.onlineShareOfReaderTpv * 100}% of card-reader TPV, at a ${(ESTIMATE.onlineFee * 100).toFixed(1)}% fee.`, `Hypothèse : les ventes en ligne ajoutent ${ESTIMATE.onlineShareOfReaderTpv * 100} % du TPV sur terminal, avec des frais de ${frNum(ESTIMATE.onlineFee * 100, 1)} %.`)
      : e.rule === "checkout_no_invoicing"
        ? t(`Assumes ${f.eur(ESTIMATE.invoicingYearlyFee)} a year plus ${(ESTIMATE.invoicingFee * 100).toFixed(1)}% on ${ESTIMATE.invoicingShareOfTpv * 100}% of TPV paid by invoice.`, `Hypothèse : ${f.eur(ESTIMATE.invoicingYearlyFee)} par an plus ${frNum(ESTIMATE.invoicingFee * 100, 1)} % sur ${ESTIMATE.invoicingShareOfTpv * 100} % du TPV payé par facture.`)
        : t(`Assumes the Growth plan fee of ${f.eur(ESTIMATE.growthPlanYearlyFee)} a year plus ${ESTIMATE.growthPlanRevenueUplift * 100}% more revenue.`, `Hypothèse : l'offre Growth à ${f.eur(ESTIMATE.growthPlanYearlyFee)} par an plus ${ESTIMATE.growthPlanRevenueUplift * 100} % de revenu.`);

  const exportCsv = () =>
    download("vitals-expansion-candidates.csv", toCsv(rows.map(({ account: a, e }) => ({
      name: a.name, health_score: a.health?.score ?? "", health_band: a.health?.band ?? "", rule: ruleText(t, e.rule, e, f.eur), next_step: labels.product(t, e.next),
      estimated_extra_annual_revenue_eur: e.estimate, monthly_tpv_eur: a.latestTpv, plan: a.plan, owner: a.owner?.full_name ?? "",
    }))));

  return (
    <TooltipProvider>
      <PageHeader title={t("Expansion", "Opportunités")} subtitle={t("Green and amber accounts with a clear next step.", "Comptes verts et orange avec une prochaine étape claire.")}>
        <Select aria-label={t("Owner", "Responsable")} value={owner} onChange={(e) => setOwner(e.target.value)} className="w-44">
          <option value="all">{t("All CSMs", "Tous les CSM")}</option>
          {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      <section aria-label={t("Pipeline", "Opportunités")} className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Identified", "Identifiées")} value={pipe.identified} hint={t(`${f.eur(pipe.identifiedValue)} a year, estimated`, `${f.eur(pipe.identifiedValue)} par an (estimation)`)} />
        <Stat label={t("Pitched (playbook running)", "Proposées (plan d'action en cours)")} value={pipe.pitched} hint={t(`${f.eur(pipe.pitchedValue)} a year, estimated`, `${f.eur(pipe.pitchedValue)} par an (estimation)`)} />
        <Stat label={t("Won, last 12 months", "Gagnées, 12 derniers mois")} value={pipe.won} hint={t(`${pipe.lost} lost · a product went live within ${WIN_WINDOW_DAYS} days`, `${pipe.lost} perdues · un produit activé dans les ${WIN_WINDOW_DAYS} jours`)} />
        <Stat label={t("Win rate", "Taux de transformation")} value={pipe.winRate === null ? "–" : `${f.percent(pipe.winRate)}`} hint={t(`All candidates: ${f.eur(total)} a year`, `Toutes les opportunités : ${f.eur(total)} par an`)} />
      </section>
      {recentWins.length ? (
        <p className="-mt-2 mb-5 text-sm text-muted-foreground">
          {t("Recently won:", "Gagnées récemment :")}{" "}
          {recentWins.map((d, i) => (
            <span key={d.accountId + d.started}>{i ? " · " : ""}<Link to="/$mode/accounts/$id" params={{ mode, id: d.accountId }} className="font-medium text-foreground underline-offset-4 hover:underline">{p.accounts.find((a) => a.id === d.accountId)?.name}</Link> ({d.product ? labels.product(t, d.product) : ""}, {f.date(d.closed)})</span>
          ))}
        </p>
      ) : null}
      {rows.length === 0 ? <Empty>{t("No expansion candidates right now. Rules can be adjusted in Settings.", "Aucune opportunité de développement pour l'instant. Les règles se modifient dans Paramètres.")}</Empty> : (
        <>
        <div className="relative hidden overflow-x-auto rounded-lg border bg-card md:block">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted/60 text-left text-xs font-medium text-muted-foreground">
              <tr>
                <Head k="name">{t("Merchant", "Commerçant")}</Head>
                <Head k="health">{t("Health", "Santé")}</Head>
                <th className="px-3 py-2">{t("Why and next step", "Pourquoi et prochaine étape")}</th>
                <Head k="tpv" right>{t("TPV / month", "TPV / mois")}</Head>
                <Head k="estimate" right>{t("Uplift / year", "Gain / an")}</Head>
                <th className="px-3 py-2 text-right"><span className="sr-only">{t("Actions", "Actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ account: a, e }) => {
                const reason = ruleText(t, e.rule, e, f.eur);
                return (
                  <tr key={a.id + e.rule} className="border-t align-top hover:bg-accent/40">
                    <td className="px-3 py-2.5">
                      <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="font-semibold underline-offset-4 hover:underline">{a.name}</Link>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">{stageChip(a.id)}{a.owner?.full_name ?? "–"}</div>
                    </td>
                    <td className="px-3 py-2.5">{a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : null}</td>
                    <td className="px-3 py-2.5"><div>{reason}</div><div className="text-xs text-muted-foreground">{t("Next:", "Ensuite :")} <span className="font-medium text-foreground">{labels.product(t, e.next)}</span></div></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{f.eur(a.latestTpv)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">+{f.eur(e.estimate)}
                        <Tooltip>
                          <TooltipTrigger asChild><button type="button" aria-label={t("How this is estimated", "Mode de calcul de l'estimation")} className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"><Info className="h-3.5 w-3.5" aria-hidden="true" /></button></TooltipTrigger>
                          <TooltipContent className="max-w-xs">{how(e)}</TooltipContent>
                        </Tooltip>
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => setPlaybook(a)} title={t("Start expansion playbook", "Lancer le plan d'action de développement")}><ListChecks className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t("Start expansion playbook", "Lancer le plan d'action de développement")}</span></Button>
                        <Button size="sm" variant="outline" onClick={() => setDraft({ account: a, reason })} title={t("Draft email", "Rédiger un e-mail")}><Mail className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t("Draft email", "Rédiger un e-mail")}</span></Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="space-y-3 md:hidden">
          {rows.map(({ account: a, e }) => {
            const reason = ruleText(t, e.rule, e, f.eur);
            return (
              <li key={a.id + e.rule} className="rounded-lg border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="block truncate font-semibold underline-offset-4 hover:underline">{a.name}</Link>
                    <p className="mt-1 text-sm">{reason}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{t("Next step:", "Prochaine étape :")} <span className="font-medium text-foreground">{labels.product(t, e.next)}</span> · {a.owner?.full_name ?? "–"}</p>
                  </div>
                  <div className="text-right">
                    {a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : null}
                    <div className="mt-2 flex items-center justify-end gap-1 text-lg font-semibold tabular-nums">
                      +{f.eur(e.estimate)}
                      <Tooltip>
                        <TooltipTrigger asChild><button type="button" aria-label={t("How this is estimated", "Mode de calcul de l'estimation")} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"><Info className="h-4 w-4" aria-hidden="true" /></button></TooltipTrigger>
                        <TooltipContent className="max-w-xs">{how(e)}</TooltipContent>
                      </Tooltip>
                    </div>
                    <div className="text-xs text-muted-foreground">{t("per year, estimated", "par an (estimation)")}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPlaybook(a)}><ListChecks className="h-4 w-4" aria-hidden="true" />{t("Start expansion playbook", "Lancer le plan d'action de développement")}</Button>
                  <Button size="sm" variant="outline" onClick={() => setDraft({ account: a, reason })}><Mail className="h-4 w-4" aria-hidden="true" />{t("Draft email", "Rédiger un e-mail")}</Button>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}
      <PlaybookDialog open={!!playbook} onOpenChange={(o) => !o && setPlaybook(null)} account={playbook} suggested="expansion" />
      <DraftDialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)} account={draft?.account ?? null} situation="expansion" {...(draft ? { reason: draft.reason } : {})} />
    </TooltipProvider>
  );
}
