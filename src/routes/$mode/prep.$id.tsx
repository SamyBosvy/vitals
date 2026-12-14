import { useEffect } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Mail, MessageSquareText } from "lucide-react";
import { Empty, HealthBadge } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { accountDetailQuery } from "@/lib/data";
import { daysBetween } from "@/lib/health";
import { alertText, labels, useFormat, useT, type T } from "@/lib/i18n";
import { talkingPoints, type TalkingPoint } from "@/lib/prep";
import { reviewPrepared } from "@/lib/value";
import { useWorkspace } from "@/lib/workspace";
import { ListPlaceholder } from "@/components/Placeholders";

export const Route = createFileRoute("/$mode/prep/$id")({
  head: () => ({ meta: [{ title: "Call prep — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: CallPrep,
});

function pointText(t: T, p: TalkingPoint, fdate: (d: string) => string, product: (k: string) => string): string {
  switch (p.key) {
    case "billing": return t("An invoice is overdue: agree a payment date on the call.", "Une facture est en retard : convenez d'une date de paiement.");
    case "contact_left": return t("The main contact has left: find out who owns the relationship now.", "Le contact principal est parti : identifiez le nouveau responsable.");
    case "renewal": return p.review
      ? t(`Renewal in ${p.days} days: walk through the value review and confirm the decision-maker.`, `Renouvellement dans ${p.days} jours : présentez la revue de valeur et confirmez le décideur.`)
      : t(`Renewal in ${p.days} days: confirm the decision-maker and timeline.`, `Renouvellement dans ${p.days} jours : confirmez le décideur et le calendrier.`);
    case "tpv_down": return t(`Payment volume down ${p.pct}% over 3 months: ask what changed (season, competitor, terminals).`, `Volume en baisse de ${p.pct} % sur 3 mois : demandez ce qui a changé (saison, concurrent, terminaux).`);
    case "complaints": return t(`${p.n} complaint${p.n > 1 ? "s" : ""} in the last 30 days: check they were resolved to the merchant's satisfaction.`, `${p.n} réclamation${p.n > 1 ? "s" : ""} sur 30 jours : vérifiez qu'elles ont été résolues à sa satisfaction.`);
    case "chargebacks": return t(`Chargebacks at ${p.rate}%: offer the prevention checklist.`, `Rétrofacturations à ${p.rate} % : proposez la liste de prévention.`);
    case "inactive": return t(`${product(p.product)} not used in 30 days: offer a quick walkthrough.`, `${product(p.product)} non utilisé depuis 30 jours : proposez une démonstration rapide.`);
    case "goal": return t(`Goal "${p.goal}" is due ${fdate(p.due)}: check progress.`, `L'objectif « ${p.goal} » arrive à échéance le ${fdate(p.due)} : faites le point.`);
    case "no_login": return t(`No dashboard login for ${p.days} days: ask if reporting still meets their needs.`, `Aucune connexion depuis ${p.days} jours : demandez si les rapports répondent encore à leurs besoins.`);
    case "expansion": return t(`Suggest ${product(p.product)} if the conversation allows.`, `Proposez ${product(p.product)} si la conversation s'y prête.`);
    case "open_question": return t("Ask what would make next quarter a success for them.", "Demandez ce qui ferait du prochain trimestre une réussite pour eux.");
  }
}

function CallPrep() {
  const t = useT();
  const f = useFormat();
  const { mode, p } = useWorkspace();
  const { id } = Route.useParams();
  const a = p.accounts.find((x) => x.id === id);
  const detail = useQuery({ ...accountDetailQuery(mode, id, p.shift.days), enabled: !!a });
  // Name the browser tab after the merchant, e.g. "Bistro Vondel — Vitals".
  const merchantName = a?.name;
  useEffect(() => {
    if (merchantName) document.title = `Call prep: ${merchantName} — Vitals`;
  }, [merchantName]);
  if (!a) return <Empty>{t("This account does not exist.", "Ce compte n'existe pas.")}</Empty>;

  const contacts = [...(detail.data?.contacts ?? [])].sort((x, y) => Number(y.is_decision_maker) + Number(y.is_owner) - Number(x.is_decision_maker) - Number(x.is_owner));
  const main = contacts[0];
  const recent = (detail.data?.activities ?? []).slice(0, 3);
  const open = a.alerts.filter((x) => x.state === "open");
  const goals = p.goals.filter((g) => g.account_id === a.id);
  const points = talkingPoints({
    trend: a.trend,
    renewalInDays: a.renewalInDays,
    reviewPrepared: reviewPrepared(a.value_review_on, a.renewal_date),
    signals: a.signals ? {
      billing_status: a.signals.billing_status, complaints: a.signals.complaints, main_contact_left: a.signals.main_contact_left,
      chargeback_rate: Number(a.signals.chargeback_rate), lastLoginDays: a.signals.last_login ? daysBetween(a.signals.last_login, p.today) : null,
    } : null,
    products: a.products,
    nextProduct: a.expansions[0]?.next ?? null,
    goals,
    today: p.today,
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to="/$mode/accounts/$id" params={{ mode, id: a.id }} className="inline-flex min-h-12 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />{t("Account", "Compte")}
      </Link>
      <header className="rounded-lg border bg-card p-4">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("Call prep", "Préparation d'appel")}</div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{a.name}</h1>
          {a.health ? <HealthBadge score={a.health.score} band={a.health.band} /> : null}
        </div>
        <p className="mt-1 text-sm tabular-nums text-muted-foreground">
          {labels.sector(t, a.sector)} · {labels.country(t, a.country)} · {a.language} · {f.eur(a.latestTpv)} {t("/ month", "/ mois")}
          {a.renewalInDays !== null && a.renewalInDays >= 0 ? ` · ${t(`renews in ${a.renewalInDays} days`, `renouvellement dans ${a.renewalInDays} jours`)}` : ""}
        </p>
      </header>

      <section aria-labelledby="points-h" className="rounded-lg border border-pulse/40 bg-accent/50 p-4">
        <h2 id="points-h" className="flex items-center gap-2 text-base font-semibold"><MessageSquareText className="h-4 w-4" aria-hidden="true" />{t("Talking points", "Points à aborder")}</h2>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
          {points.map((pt, i) => <li key={i}>{pointText(t, pt, f.date, (k) => labels.product(t, k))}</li>)}
        </ol>
      </section>

      <section aria-labelledby="who-h" className="rounded-lg border bg-card p-4">
        <h2 id="who-h" className="text-base font-semibold">{t("Who you're calling", "Votre interlocuteur")}</h2>
        {main ? (
          <div className="mt-2 text-sm">
            <div className="font-medium">{main.name}{main.role ? <span className="font-normal text-muted-foreground"> · {main.role}</span> : null}</div>
            <div className="text-xs text-muted-foreground">{[main.is_owner ? t("Business owner", "Gérant") : "", main.is_decision_maker ? t("Decision-maker", "Décideur") : ""].filter(Boolean).join(" · ")}</div>
            {main.email ? <Button asChild variant="outline" size="sm" className="mt-2"><a href={`mailto:${main.email}`}><Mail className="h-4 w-4" aria-hidden="true" />{main.email}</a></Button> : null}
            {contacts.length > 1 ? <p className="mt-2 text-xs text-muted-foreground">{t(`Also on the account: ${contacts.slice(1, 4).map((c) => c.name).join(", ")}`, `Autres contacts : ${contacts.slice(1, 4).map((c) => c.name).join(", ")}`)}</p> : null}
          </div>
        ) : detail.isLoading ? <ListPlaceholder rows={1} className="mt-2" /> : <p className="mt-2 text-sm text-muted-foreground">{t("No contact recorded.", "Aucun contact enregistré.")}</p>}
      </section>

      <section aria-labelledby="alerts-h" className="rounded-lg border bg-card p-4">
        <h2 id="alerts-h" className="text-base font-semibold">{t("Open alerts", "Alertes ouvertes")}</h2>
        {open.length ? <ul className="mt-2 space-y-1 text-sm">{open.map((al) => <li key={al.type}>{alertText(t, al, a.health?.band ?? "amber")}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">{t("None.", "Aucune.")}</p>}
      </section>

      <section aria-labelledby="recent-h" className="rounded-lg border bg-card p-4">
        <h2 id="recent-h" className="text-base font-semibold">{t("Last 3 interactions", "3 dernières interactions")}</h2>
        {recent.length ? (
          <ul className="mt-2 space-y-2 text-sm">
            {recent.map((r) => (
              <li key={r.id}>
                <div className="flex justify-between gap-2"><span className="font-medium">{labels.activity(t, r.type)} · {r.summary}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{f.date(r.occurred_on)}</span></div>
                {r.outcome ? <p className="text-muted-foreground">{r.outcome}</p> : null}
              </li>
            ))}
          </ul>
        ) : detail.isLoading ? <ListPlaceholder rows={3} className="mt-2" /> : <p className="mt-2 text-sm text-muted-foreground">{t("Nothing logged yet.", "Rien de consigné.")}</p>}
      </section>

      <section aria-labelledby="products-h" className="rounded-lg border bg-card p-4">
        <h2 id="products-h" className="text-base font-semibold">{t("Products", "Produits")}</h2>
        <ul className="mt-2 flex flex-wrap gap-1 text-sm">
          {a.products.map((x) => <li key={x.product} className={`rounded-full border px-2.5 py-0.5 ${x.active_30d ? "" : "text-muted-foreground line-through"}`}>{labels.product(t, x.product)}</li>)}
          {a.products.length === 0 ? <li className="text-muted-foreground">–</li> : null}
        </ul>
        {goals.length ? <p className="mt-2 text-xs text-muted-foreground">{t("Goals", "Objectifs")}: {goals.filter((g) => g.status !== "Dropped").map((g) => `${g.goal} (${labels.goalStatus(t, g.status)})`).join(" · ")}</p> : null}
      </section>
    </div>
  );
}
