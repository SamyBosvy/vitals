// Builds the internal one-pager for an account from the page's data and opens it to print or save as PDF.
import type { Tables } from "@/integrations/supabase/types";
import type { AccountView } from "@/lib/derive";
import type { AlertType } from "@/lib/health";
import { alertTitle, driverText, labels, type Format, type T } from "@/lib/i18n";
import { onePagerHtml } from "@/lib/onePager";
import { toneOf, type SignalKey } from "@/lib/signalStatus";

export function openOnePager(a: AccountView, activities: Tables<"activities">[], tasks: Tables<"tasks">[], today: string, lang: "en" | "fr", t: T, f: Format): boolean {
  const s = a.signals;
  const sv = s ? { ...s, logins_per_week: Number(s.logins_per_week), csat: s.csat === null ? null : Number(s.csat), chargeback_rate: Number(s.chargeback_rate) } : null;
  const tone = (k: SignalKey) => { if (!sv) return ""; const x = toneOf(k, sv, today); return x === "neutral" ? "" : x; };
  const html = onePagerHtml({
    lang,
    title: a.name,
    internal: t("Internal · not for the merchant", "Interne · ne pas transmettre au commerçant"),
    subtitle: [labels.sector(t, a.sector), labels.segment(t, a.segment), labels.country(t, a.country), a.plan, labels.stage(t, a.stage)].join(" · "),
    facts: [
      [t("Owner", "Responsable"), a.owner?.full_name ?? t("No owner", "Sans responsable")],
      [t("Annual revenue", "Revenu annuel"), f.eur(Number(a.annual_revenue))],
      [t("Renewal", "Renouvellement"), a.renewal_date ? `${f.date(a.renewal_date)}${a.renewalInDays !== null ? ` (${a.renewalInDays >= 0 ? t(`in ${a.renewalInDays} days`, `dans ${a.renewalInDays} jours`) : t(`${-a.renewalInDays} days late`, `${-a.renewalInDays} jours de retard`)})` : ""}` : "–"],
      [t("TPV last month", "TPV du mois dernier"), `${f.eur(a.latestTpv)}${a.trend !== null ? ` (${f.pct(Math.round(a.trend))} ${t("over 3 months", "sur 3 mois")})` : ""}`],
      [t("Customer since", "Client depuis le"), f.date(a.contract_start)],
      [t("Prepared on", "Préparé le"), f.date(today)],
    ],
    score: a.health
      ? { value: String(a.health.score), band: a.health.band, label: `${t("Health", "Santé")} · ${labels.band(t, a.health.band)}` }
      : { value: "–", band: null, label: t("Churned", "Perdu") },
    sections: [
      { heading: t("What is costing points", "Ce qui coûte des points"), rows: (a.health?.drivers ?? []).slice(0, 6).map((d) => [`−${Math.abs(Math.round(d.points))}`, driverText(t, d), "bad"]), empty: t("Nothing: full marks on every component.", "Rien : note maximale sur chaque composante.") },
      {
        heading: t("Signals", "Signaux"),
        rows: s
          ? [
              ["CSAT", s.csat !== null ? `${f.num(Number(s.csat))} / 5` : "–", tone("csat")],
              [t("Billing", "Facturation"), labels.billing(t, s.billing_status), tone("billing_status")],
              [t("Chargeback rate", "Taux d'impayés"), `${f.percent(Number(s.chargeback_rate))}`, tone("chargeback_rate")],
              [t("Complaints (30 days)", "Réclamations (30 jours)"), String(s.complaints), tone("complaints")],
              [t("Tickets opened / escalated", "Tickets ouverts / remontés"), `${s.tickets_opened} / ${s.tickets_escalated}`, tone("tickets_opened")],
              [t("Last meaningful contact", "Dernier contact utile"), s.last_contact ? f.date(s.last_contact) : "–", tone("last_contact")],
              [t("Main contact left", "Contact principal parti"), s.main_contact_left ? t("Yes", "Oui") : t("No", "Non"), tone("main_contact_left")],
            ]
          : [],
        empty: t("No signals recorded.", "Aucun signal enregistré."),
      },
      { heading: t("Open alerts", "Alertes ouvertes"), rows: a.alerts.filter((x) => x.state === "open").map((x) => [alertTitle(t, x.type as AlertType), "", "watch"]), empty: t("No open alerts.", "Aucune alerte ouverte.") },
      { heading: t("Open tasks", "Tâches ouvertes"), rows: tasks.filter((k) => !k.done_at).sort((x, y) => x.due_date.localeCompare(y.due_date)).slice(0, 6).map((k) => [f.date(k.due_date), lang === "fr" ? k.title_fr || k.title : k.title, k.due_date < today ? "bad" : ""]), empty: t("No open tasks.", "Aucune tâche ouverte.") },
      { heading: t("Recent activity", "Activité récente"), rows: [...activities].sort((x, y) => y.occurred_on.localeCompare(x.occurred_on)).slice(0, 6).map((x) => [`${f.date(x.occurred_on)} · ${labels.activity(t, x.type)}`, x.outcome ? `${x.summary} → ${x.outcome}` : x.summary]), empty: t("No activity logged.", "Aucune activité enregistrée.") },
    ],
    tpvHeading: t("Payment volume, last 12 months", "Volume de paiements, 12 derniers mois"),
    tpv: a.tpv.slice(-12).map((m) => ({ label: f.month(m.month), value: m.tpv, text: m.tpv >= 1000 ? `${Math.round(m.tpv / 1000)}k` : String(Math.round(m.tpv)) })),
    footer: t("Vitals internal account summary. Figures come from the account's data on the day it was printed.", "Synthèse interne Vitals. Chiffres issus des données du compte le jour de l'impression."),
  });
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}
