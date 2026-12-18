import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountBrief } from "@/lib/brief.functions";
import { parseBrief, type Brief, type BriefLine } from "@/lib/brief";
import type { AccountView } from "@/lib/derive";
import { daysBetween } from "@/lib/health";
import { driverText, labels, useFormat, useLang, useT } from "@/lib/i18n";
import { talkingPoints } from "@/lib/prep";
import { reviewPrepared } from "@/lib/value";
import { useWorkspace } from "@/lib/workspace";
import { pointText } from "./pointText";

/** Which account tab holds the data behind a source tag. */
const TAB_OF: Record<string, string> = { Score: "signals", TPV: "signals", Support: "complaints", Billing: "signals", Engagement: "signals", Renewal: "value", Notes: "notes", Tasks: "playbooks", Products: "products" };
const SOURCE_OF_COMPONENT: Record<string, string> = { tpv: "TPV", adoption: "Products", support: "Support", engagement: "Engagement", billing: "Billing" };

/**
 * "This week" brief on the account page: what changed and what to do next, each line tagged with
 * its source. Written from the data by rules; in the real workspace the CSM can have AI rewrite it.
 */
export function AccountBrief({ account: a, onSource }: { account: AccountView; onSource: (tab: string) => void }) {
  const t = useT();
  const f = useFormat();
  const { lang } = useLang();
  const ws = useWorkspace();
  const { p } = ws;
  const write = useServerFn(accountBrief);
  const [ai, setAi] = useState<Brief | null>(null);
  // An AI brief describes the data it was written from; drop it when that data changes.
  const stamp = `${a.health?.score}|${a.signals?.as_of}|${a.latestTpv}|${a.alerts.length}`;
  useEffect(() => setAi(null), [stamp]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ruled = useMemo<Brief>(() => {
    const changed: BriefLine[] = [];
    if (a.health && a.scoreBefore !== null) {
      const d = a.health.score - a.scoreBefore;
      changed.push({ text: d === 0 ? t("Health score unchanged over 14 days.", "Score de santé stable sur 14 jours.") : t(`Health score ${d > 0 ? "up" : "down"} ${Math.abs(d)} points in 14 days, now ${a.health.score}.`, `Score de santé en ${d > 0 ? "hausse" : "baisse"} de ${Math.abs(d)} points en 14 jours, à ${a.health.score}.`), source: "Score" });
    }
    for (const d of (a.health?.drivers ?? []).slice(0, 2)) changed.push({ text: driverText(t, d), source: SOURCE_OF_COMPONENT[d.component] ?? "Score" });
    if (!changed.length) changed.push({ text: t("Nothing notable changed.", "Rien de notable n'a changé."), source: "Score" });
    const goals = p.goals.filter((g) => g.account_id === a.id);
    const points = talkingPoints({
      trend: a.trend,
      renewalInDays: a.renewalInDays,
      reviewPrepared: reviewPrepared(a.value_review_on, a.renewal_date),
      signals: a.signals ? { billing_status: a.signals.billing_status, complaints: a.signals.complaints, main_contact_left: a.signals.main_contact_left, chargeback_rate: Number(a.signals.chargeback_rate), lastLoginDays: a.signals.last_login ? daysBetween(a.signals.last_login, p.today) : null } : null,
      products: a.products,
      nextProduct: a.expansions[0]?.next ?? null,
      goals,
      today: p.today,
    });
    const src: Record<string, string> = { billing: "Billing", contact_left: "Engagement", renewal: "Renewal", tpv_down: "TPV", complaints: "Support", chargebacks: "Billing", inactive: "Products", goal: "Renewal", no_login: "Engagement", expansion: "Products", open_question: "Notes" };
    const next = points.map((pt) => ({ text: pointText(t, pt, f.date, (k) => labels.product(t, k)), source: src[pt.key] ?? null }));
    return { changed, next };
  }, [a, p.goals, p.today, t, f.date]);

  const cap = (x: string) => (x ? x[0]!.toUpperCase() + x.slice(1) : x);
  const brief0 = ai ?? ruled;
  const brief = { changed: brief0.changed.map((l) => ({ ...l, text: cap(l.text) })), next: brief0.next.map((l) => ({ ...l, text: cap(l.text) })) };
  const rewrite = async () => {
    if (ws.isDemo) return void ws.guard();
    setBusy(true);
    setError(null);
    try {
      const r = await write({ data: { accountId: a.id, language: lang === "fr" ? "FR" : "EN" } });
      if (r.text) setAi(parseBrief(r.text));
      else setError(r.error === "credits" ? t("The AI allowance is used up for now.", "Le quota d'IA est épuisé pour l'instant.") : r.error === "busy" ? t("The AI is busy. Try again in a minute.", "L'IA est occupée. Réessayez dans une minute.") : t("The brief could not be written.", "Le résumé n'a pas pu être rédigé."));
    } catch {
      setError(t("The brief could not be written.", "Le résumé n'a pas pu être rédigé."));
    }
    setBusy(false);
  };
  const tag = (s: string | null) => {
    if (!s) return null;
    const label: Record<string, [string, string]> = { Score: ["score", "score"], TPV: ["TPV", "TPV"], Support: ["support", "support"], Billing: ["billing", "facturation"], Engagement: ["engagement", "engagement"], Renewal: ["renewal", "renouvellement"], Notes: ["notes", "notes"], Tasks: ["tasks", "tâches"], Products: ["products", "produits"] };
    const [en, fr] = label[s] ?? [s, s];
    return (
      <button type="button" onClick={() => onSource(TAB_OF[s] ?? "signals")} className="ml-1 rounded border px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground hover:bg-accent" title={t("Open the data behind this line", "Ouvrir les données à l'origine de cette ligne")}>
        {t(en, fr)}
      </button>
    );
  };
  const List = ({ lines }: { lines: BriefLine[] }) => (
    <ul className="mt-1 space-y-1 text-sm">
      {lines.map((l, i) => <li key={i} className="flex gap-2"><span aria-hidden="true" className="text-muted-foreground">•</span><span>{l.text}{tag(l.source)}</span></li>)}
    </ul>
  );

  return (
    <section aria-labelledby="brief-h" className="mb-5 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="brief-h" className="text-sm font-semibold">{t("This week's brief", "Le point de la semaine")}</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{ai ? t("Written by AI from this account's data", "Rédigé par l'IA à partir des données du compte") : t("Written from the data by rules", "Rédigé à partir des données, selon des règles")}</span>
          {a.health ? <Button size="sm" variant="outline" onClick={rewrite} disabled={busy}><Sparkles className="h-4 w-4" aria-hidden="true" />{busy ? t("Writing…", "Rédaction…") : t("Rewrite with AI", "Réécrire avec l'IA")}</Button> : null}
        </div>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-band-red-fg">{error}</p> : null}
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("What changed", "Ce qui a changé")}</h3><List lines={brief.changed} /></div>
        <div><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("What to do next", "À faire")}</h3><List lines={brief.next} /></div>
      </div>
    </section>
  );
}
