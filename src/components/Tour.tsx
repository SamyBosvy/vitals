import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { groupAlerts } from "@/lib/priority";
import { useWorkspace } from "@/lib/workspace";

const KEY = "vitals-tour";
const EVENT = "vitals-tour";

/** The tour step lives in sessionStorage so it survives page changes inside the demo. */
export function startTour() {
  try {
    window.sessionStorage.setItem(KEY, "0");
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* storage can be unavailable; the tour simply does not show */
  }
}
function readStep(): number | null {
  try {
    const v = window.sessionStorage.getItem(KEY);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
function writeStep(n: number | null) {
  try {
    if (n === null) window.sessionStorage.removeItem(KEY);
    else window.sessionStorage.setItem(KEY, String(n));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* ignore */
  }
}

export function TourCard() {
  const t = useT();
  const ws = useWorkspace();
  const navigate = useNavigate();
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => setStep(readStep());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  if (!ws.isDemo || step === null) return null;

  const top = groupAlerts(ws.p.active.map((a) => ({ account: a, alerts: a.alerts })), "open")[0]?.account;
  const id = top?.id ?? ws.p.active[0]?.id ?? "";
  const name = top?.name ?? "";
  const steps = [
    { go: () => navigate({ to: "/$mode/today", params: { mode: "demo" } }), title: t("1. Today", "1. Aujourd'hui"), text: t("Every alert is grouped by merchant and ranked by revenue, severity and renewal date. The Top 5 is where a CSM starts the day.", "Chaque alerte est regroupée par commerçant et classée par revenu, gravité et date de renouvellement. Le Top 5 est le point de départ de la journée.") },
    { go: () => navigate({ to: "/$mode/accounts/$id", params: { mode: "demo", id } }), title: t(`2. Why ${name} is at risk`, `2. Pourquoi ${name} est à risque`), text: t("The health score explains every point it loses, in plain words. The chart shows the last 90 days.", "Le score de santé explique chaque point perdu, en toutes lettres. Le graphique montre les 90 derniers jours.") },
    { go: () => navigate({ to: "/$mode/accounts/$id", params: { mode: "demo", id }, search: { tab: "value" } }), title: t("3. Value review", "3. Revue de valeur"), text: t("What the merchant gained, from its own data. Switch to the merchant view and export a one-page PDF in their language.", "Ce que le commerçant a gagné, à partir de ses propres données. Passez en vue commerçant et exportez un PDF d'une page dans sa langue.") },
    { go: () => navigate({ to: "/$mode/renewals", params: { mode: "demo" } }), title: t("4. Renewals", "4. Renouvellements"), text: t("Contracts by quarter, coloured by health. Recording an outcome checks it against the revenue change.", "Les contrats par trimestre, colorés selon la santé. Chaque résultat enregistré est contrôlé au regard de l'évolution du revenu.") },
    { go: () => navigate({ to: "/$mode/dashboards", params: { mode: "demo" } }), title: t("5. Dashboards", "5. Tableaux de bord"), text: t("Revenue at risk, GRR and NRR with their formulas, goals met and CSM workload for the CS Lead.", "Revenu à risque, GRR et NRR avec leurs formules, objectifs atteints et charge des CSM pour le responsable CS.") },
  ];
  const cur = steps[Math.min(step, steps.length - 1)];
  if (!cur) return null;
  const go = (n: number) => {
    writeStep(n);
    void steps[n]?.go();
  };

  return (
    <aside role="dialog" aria-label={t("Guided tour", "Visite guidée")} className="fixed inset-x-3 bottom-20 z-50 rounded-xl border bg-card p-4 shadow-lg md:inset-x-auto md:bottom-6 md:right-6 md:w-96">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-medium tabular-nums text-muted-foreground">{t(`Guided tour · ${step + 1} of ${steps.length}`, `Visite guidée · ${step + 1} sur ${steps.length}`)}</div>
          <h2 className="mt-0.5 font-semibold">{cur.title}</h2>
        </div>
        <Button variant="ghost" size="icon" aria-label={t("End the tour", "Terminer la visite")} onClick={() => writeStep(null)}><X className="h-4 w-4" aria-hidden="true" /></Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{cur.text}</p>
      <div className="mt-3 flex justify-between gap-2">
        <Button variant="outline" size="sm" disabled={step === 0} onClick={() => go(step - 1)}>{t("Back", "Retour")}</Button>
        {step < steps.length - 1 ? (
          <Button size="sm" onClick={() => go(step + 1)}>{t("Next", "Suivant")}</Button>
        ) : (
          <Button size="sm" onClick={() => writeStep(null)}>{t("Finish", "Terminer")}</Button>
        )}
      </div>
    </aside>
  );
}
