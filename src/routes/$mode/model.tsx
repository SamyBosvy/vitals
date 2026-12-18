import { useMemo } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Empty, HealthBadge, PageHeader, Stat } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { ListPlaceholder } from "@/components/Placeholders";
import { download, toCsv } from "@/lib/csv";
import { loadScoresFor, shiftRows } from "@/lib/data";
import { supabase } from "@/integrations/supabase/client";
import { churnByComplaints } from "@/lib/complaints";
import { labels, useFormat, useT } from "@/lib/i18n";
import { LOOK_BACK, WINDOW, modelCheck, type CheckRow } from "@/lib/modelCheck";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/model")({
  head: () => ({ meta: [{ title: "Health model check — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: ModelPage,
});

const BAR: Record<string, string> = { green: "bg-band-green", amber: "bg-band-amber", red: "bg-band-red" };

function ModelPage() {
  const t = useT();
  const f = useFormat();
  const { mode, p, isLead } = useWorkspace();
  const ids = useMemo(() => [...new Set(p.outcomes.map((o) => o.account_id))].sort(), [p.outcomes]);
  const hist = useQuery({ queryKey: ["model-scores", mode, p.shift.days, ids.length], queryFn: () => loadScoresFor(ids, p.shift.days), staleTime: 5 * 60_000 });
  const comp = useQuery({
    queryKey: ["model-complaints", mode, p.shift.days, ids.length],
    queryFn: async () => {
      if (!ids.length) return [];
      const { data, error } = await supabase.from("complaints").select("account_id, opened_on").in("account_id", ids);
      if (error) throw new Error(error.message);
      return shiftRows(data ?? [], ["opened_on"], p.shift.days);
    },
    staleTime: 5 * 60_000,
  });
  const byComplaint = useMemo(() => churnByComplaints(p.outcomes, comp.data ?? []), [p.outcomes, comp.data]);
  const names = useMemo(() => new Map(p.accounts.map((a) => [a.id, a.name])), [p.accounts]);
  const r = useMemo(() => modelCheck(p.outcomes, hist.data ?? [], names), [p.outcomes, hist.data, names]);
  const verdict = (v: CheckRow["verdict"]) =>
    v === "caught" ? t("Caught", "Détecté") : v === "missed" ? t("Missed", "Manqué") : v === "false_alarm" ? t("False alarm", "Fausse alerte") : t("Clear", "RAS");
  const tone = (v: CheckRow["verdict"]) => (v === "caught" || v === "clear" ? "text-muted-foreground" : "font-medium text-band-red-fg");
  const exportCsv = () =>
    download("vitals-health-model-check.csv", toCsv(r.rows.map((x) => ({ merchant: x.name, renewal_date: x.renewal_date, outcome: x.outcome, score_before: x.score, band_before: x.band, verdict: x.verdict }))));
  const sorted = [...r.rows].sort((a, b) => Number(b.verdict === "missed" || b.verdict === "false_alarm") - Number(a.verdict === "missed" || a.verdict === "false_alarm") || (b.renewal_date ?? "").localeCompare(a.renewal_date ?? ""));

  // Team page: in the real workspace only the CS Lead opens it, like the other team pages.
  if (mode === "app" && !isLead) {
    return (
      <>
        <PageHeader title={t("Health model check", "Vérification du modèle de santé")} />
        <Empty>{t("Only the CS Lead can open the health model check.", "Seul le responsable CS peut ouvrir la vérification du modèle de santé.")}</Empty>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t("Health model check", "Vérification du modèle de santé")}
        subtitle={t(`Did the score see it coming? Each recorded renewal against the score ${LOOK_BACK} days before it.`, `Le score l'avait-il vu venir ? Chaque renouvellement enregistré comparé au score ${LOOK_BACK} jours avant.`)}
      >
        <Button variant="outline" onClick={exportCsv} disabled={!r.rows.length}><Download className="h-4 w-4" aria-hidden="true" />{t("Export CSV", "Exporter en CSV")}</Button>
      </PageHeader>
      {hist.isLoading ? <ListPlaceholder rows={6} /> : r.rows.length === 0 ? (
        <Empty>{t("No renewal has a stored score before it yet. Record renewal outcomes and let the daily score run; this page fills in on its own.", "Aucun renouvellement n'est encore précédé d'un score enregistré. Enregistrez les résultats de renouvellement et laissez le calcul quotidien des scores s'exécuter ; cette page se remplira d'elle-même.")}</Empty>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("Hit rate", "Taux de détection")} value={r.hitRate === null ? "–" : `${f.percent(r.hitRate)}`} hint={t(`${r.caught} of ${r.caught + r.missed} churns and downgrades flagged amber or red`, `${r.caught} sur ${r.caught + r.missed} pertes et baisses signalées en orange ou en rouge`)} />
            <Stat label={t("Precision", "Précision")} value={r.precision === null ? "–" : `${f.percent(r.precision)}`} hint={t(`${r.caught} of ${r.caught + r.falseAlarm} flags ended in churn or downgrade`, `${r.caught} sur ${r.caught + r.falseAlarm} signalements ont abouti à une perte ou à une baisse`)} />
            <Stat label={t("Missed", "Manqués")} value={r.missed} hint={t("Green before, lost or downgraded after", "Vert avant, perdu ou en baisse après")} />
            <Stat label={t("False alarms", "Fausses alertes")} value={r.falseAlarm} hint={t("Flagged, then renewed or expanded", "Signalé, puis renouvelé ou en hausse")} />
          </div>

          <section className="mb-5 rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold">{t("Churn and downgrade rate by band before renewal", "Taux de perte et de baisse selon la couleur avant renouvellement")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t("A useful score shows a clear step from green to amber to red.", "Un score utile montre une nette progression du vert à l'orange au rouge.")}</p>
            <ul className="mt-4 space-y-3">
              {r.byBand.map((b) => (
                <li key={b.band} className="grid grid-cols-[5.5rem_minmax(0,1fr)_7rem] items-center gap-3 text-sm">
                  <span>{labels.band(t, b.band)}</span>
                  <div className="h-3 rounded-full bg-muted"><div className={`h-3 rounded-full ${BAR[b.band]}`} style={{ width: `${b.badRate ?? 0}%` }} /></div>
                  <span className="text-right tabular-nums">{b.badRate === null ? "–" : `${f.percent(b.badRate)}`} <span className="text-xs text-muted-foreground">({b.bad}/{b.renewals})</span></span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mb-5 rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold">{t("Complaints as a churn signal", "Les réclamations comme signal de perte")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t("Churn and downgrade rate for renewals with a complaint logged in the 90 days before, against those without.", "Taux de perte et de baisse des renouvellements avec une réclamation dans les 90 jours précédents, comparé aux renouvellements sans réclamation.")}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">{t("With a complaint", "Avec réclamation")}</dt><dd className="text-xl font-semibold tabular-nums">{byComplaint.with.rate === null ? "–" : `${f.percent(byComplaint.with.rate)}`}</dd><dd className="text-xs text-muted-foreground">{byComplaint.with.bad}/{byComplaint.with.renewals}</dd></div>
              <div className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">{t("Without", "Sans")}</dt><dd className="text-xl font-semibold tabular-nums">{byComplaint.without.rate === null ? "–" : `${f.percent(byComplaint.without.rate)}`}</dd><dd className="text-xs text-muted-foreground">{byComplaint.without.bad}/{byComplaint.without.renewals}</dd></div>
            </dl>
          </section>

          <section className="rounded-lg border bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-semibold">{t("Renewal by renewal (misses and false alarms first)", "Renouvellement par renouvellement (manqués et fausses alertes d'abord)")}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr><th className="px-4 py-2">{t("Merchant", "Commerçant")}</th><th className="px-4 py-2">{t("Renewal", "Renouvellement")}</th><th className="px-4 py-2">{t(`Score ~${LOOK_BACK} days before`, `Score ~${LOOK_BACK} jours avant`)}</th><th className="px-4 py-2">{t("Outcome", "Résultat")}</th><th className="px-4 py-2">{t("Verdict", "Verdict")}</th></tr>
                </thead>
                <tbody>
                  {sorted.map((x) => (
                    <tr key={x.account_id + (x.renewal_date ?? "")} className="border-t">
                      <td className="px-4 py-2"><Link to="/$mode/accounts/$id" params={{ mode, id: x.account_id }} className="font-medium underline-offset-4 hover:underline">{x.name}</Link></td>
                      <td className="px-4 py-2 tabular-nums">{f.date(x.renewal_date)}</td>
                      <td className="px-4 py-2"><HealthBadge score={x.score} band={x.band} /></td>
                      <td className="px-4 py-2">{labels.outcome(t, x.outcome)}</td>
                      <td className={`px-4 py-2 ${tone(x.verdict)}`}>{verdict(x.verdict)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <p className="mt-3 text-xs text-muted-foreground">{t(`Method: for every recorded renewal, the stored score closest to ${LOOK_BACK} days before it (between ${WINDOW.from} and ${WINDOW.to} days before). Amber or red counts as a warning; churned or downgraded counts as a bad outcome. ${r.noScore} renewals had no score in that window and are left out.`, `Méthode : pour chaque renouvellement enregistré, le score le plus proche de ${LOOK_BACK} jours avant (entre ${WINDOW.from} et ${WINDOW.to} jours avant). Orange ou rouge vaut alerte ; perdu ou en baisse vaut mauvais résultat. ${r.noScore} renouvellements sans score dans cette fenêtre sont exclus.`)}</p>
        </>
      )}
    </>
  );
}
