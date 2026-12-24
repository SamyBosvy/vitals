import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Activity, BellRing, Linkedin, PlayCircle, FileText, Gauge, ListChecks, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { HealthBadge, Logo } from "@/components/bits";
import { startTour } from "@/components/Tour";
import { Button } from "@/components/ui/button";
import { useFormat, useLang, useT } from "@/lib/i18n";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Vitals — customer success for payments" },
      { name: "description", content: "Vitals helps customer success teams at payments companies know which merchants need them today, and why." },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: "Vitals — customer success for a payments merchant portfolio" },
      { property: "og:description", content: "Explainable health scores, churn-risk alerts, renewals and expansion for a simulated payments merchant portfolio. Built by Samy Bosvy." },
      { property: "og:url", content: "https://vitals.samybosvy.com/about" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "https://vitals.samybosvy.com/about-preview.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Vitals — customer success for a payments merchant portfolio" },
      { name: "twitter:description", content: "Explainable health scores, churn-risk alerts, renewals and expansion for a simulated payments merchant portfolio. Built by Samy Bosvy." },
      { name: "twitter:image", content: "https://vitals.samybosvy.com/about-preview.png" },
    ],
    links: [{ rel: "canonical", href: "https://vitals.samybosvy.com/about" }],
  }),
  component: About,
});

function About() {
  const t = useT();
  const { lang, setLang } = useLang();
  const navigate = useNavigate();
  const tour = () => {
    startTour();
    void navigate({ to: "/$mode/today", params: { mode: "demo" } });
  };
  const features = [
    { icon: Gauge, title: t("Health score that explains itself", "Un score de santé qui s'explique"), text: t("0–100 from payment volume trend, product adoption, support and complaints, engagement, billing and chargebacks. Every point lost is written in plain words.", "De 0 à 100 selon la tendance du volume de paiements, l'adoption des produits, le support et les réclamations, l'engagement, la facturation et les impayés. Chaque point perdu est expliqué en toutes lettres.") },
    { icon: BellRing, title: t("Alerts ranked by what matters", "Des alertes classées par importance"), text: t("Grouped per merchant and ranked by revenue, severity and renewal date, with a Top 5 for the day.", "Regroupées par commerçant et classées par revenu, gravité et date de renouvellement, avec un Top 5 du jour.") },
    { icon: FileText, title: t("Value reviews merchants can read", "Des revues de valeur lisibles par le commerçant"), text: t("What the merchant gained, computed from its own data, exported as a one-page PDF in French or English.", "Ce que le commerçant a gagné, calculé à partir de ses données, exporté en PDF d'une page en français ou en anglais.") },
    { icon: ListChecks, title: t("Playbooks", "Plans d'action"), text: t("Onboarding, at-risk rescue, renewal prep at 90/60/30 days, main contact change and expansion, with dated tasks.", "Mise en route, redressement, préparation du renouvellement à 90/60/30 jours, changement de contact et développement, avec des tâches datées.") },
    { icon: TrendingUp, title: t("Expansion and renewals", "Développement et renouvellements"), text: t("Rule-based expansion candidates with the estimate explained; a renewal board by quarter; GRR and NRR with formulas.", "Opportunités de développement fondées sur des règles, estimation expliquée ; renouvellements par trimestre ; GRR et NRR avec leurs formules.") },
    { icon: ShieldCheck, title: t("Built for regulated teams", "Conçu pour les équipes régulées"), text: t("Invite-only, row-level security on every table, read-only demo enforced by the database, GDPR export and deletion, no trackers.", "Accès sur invitation, sécurité au niveau des lignes sur chaque table, démo en lecture seule imposée par la base, export et suppression RGPD, aucun traceur.") },
  ];

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <Logo className="text-xl" />
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setLang(lang === "en" ? "fr" : "en")} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:underline">{lang === "en" ? "Français" : "English"}</button>
          <Button asChild variant="outline"><Link to="/">{t("Sign in", "Se connecter")}</Link></Button>
        </div>
      </header>

      <section className="bg-ink text-ink-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 lg:grid-cols-[1.1fr_1fr]">
          <div className="min-w-0">
          <svg viewBox="0 0 600 120" className="mb-6 w-full max-w-md" aria-hidden="true">
            <path d="M0 60h150l22-34 30 78 34-98 26 70 16-16h322" fill="none" className="pulse-line stroke-pulse" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight">{t("Know which merchants need you today, and why.", "Sachez quels commerçants ont besoin de vous aujourd'hui, et pourquoi.")}</h1>
          <p className="mt-4 max-w-xl text-base opacity-80">{t("Vitals is a customer success platform for a payments company's merchant portfolio: health scores with reasons, ranked alerts, playbooks, value reviews, expansion and renewals. English and French.", "Vitals est une plateforme de Customer Success pour le portefeuille de commerçants d'une société de paiement : scores de santé expliqués, alertes classées, plans d'action, revues de valeur, opportunités de développement et renouvellements. En français et en anglais.")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" className="min-h-12" onClick={tour}><Activity className="h-4 w-4" aria-hidden="true" />{t("Take the 5-step tour", "Visite guidée en 5 étapes")}</Button>
            <Button size="lg" variant="secondary" className="min-h-12" asChild><Link to="/$mode/today" params={{ mode: "demo" }}>{t("Explore the demo", "Explorer la démo")}</Link></Button>
          </div>
          <p className="mt-3 text-sm opacity-70">{t("Read-only demo with 150 fictional merchants. No account needed.", "Démo en lecture seule avec 150 commerçants fictifs. Aucun compte nécessaire.")}</p>
          <a href="https://www.loom.com/share/19a3df8e54e74a529558b1e9c4f861f2" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4"><PlayCircle className="h-5 w-5" aria-hidden="true" />{t("Or watch the 4-minute video", "Ou regardez la vidéo de 4 minutes")}</a>
          <div className="mt-3">
            <Button size="sm" variant="secondary" asChild><a href="https://www.linkedin.com/in/samy-bosvy" target="_blank" rel="noopener noreferrer"><Linkedin className="h-4 w-4" aria-hidden="true" />{t("Samy Bosvy on LinkedIn", "Samy Bosvy sur LinkedIn")}</a></Button>
          </div>
          </div>
          <Preview />
        </div>
      </section>

      <section className="border-b">
        <dl className="mx-auto grid max-w-5xl grid-cols-2 gap-6 px-4 py-8 text-center md:grid-cols-4">
          {[
            ["5", t("score components, each explained", "composantes du score, toutes expliquées")],
            ["7", t("alert types, ranked by revenue at risk", "types d'alerte, classés par revenu à risque")],
            ["6", t("playbooks with dated tasks", "plans d'action avec tâches datées")],
            ["GRR · NRR", t("with the formulas shown", "avec les formules affichées")],
          ].map(([n, l]) => (
            <div key={l}>
              <dt className="text-2xl font-semibold tabular-nums text-pulse">{n}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-semibold tracking-tight">{t("A CSM's morning in three steps", "La matinée d'un CSM en trois étapes")}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            [t("See who needs you", "Voir qui a besoin de vous"), t("Today opens on the 5 merchants to act on, ranked by revenue, severity and renewal date.", "Aujourd'hui s'ouvre sur les 5 commerçants à traiter, classés par revenu, gravité et date de renouvellement.")],
            [t("Understand why", "Comprendre pourquoi"), t("Every lost point is named: TPV down 46%, two escalated tickets, no login for 55 days.", "Chaque point perdu est nommé : TPV en baisse de 46 %, deux tickets remontés, aucune connexion depuis 55 jours.")],
            [t("Act in one click", "Agir en un clic"), t("Start a playbook, draft the email from the account's own data, or prep the call on your phone.", "Lancer un plan d'action, rédiger l'e-mail à partir des données du compte ou préparer l'appel depuis son téléphone.")],
          ].map(([h, x], i) => (
            <li key={h} className="rounded-lg border bg-card p-5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-pulse text-sm font-semibold text-white">{i + 1}</span>
              <h3 className="mt-3 font-semibold">{h}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{x}</p>
            </li>
          ))}
        </ol>
        <h2 className="mt-12 text-2xl font-semibold tracking-tight">{t("What a CSM gets", "Ce que le CSM y trouve")}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((x) => (
            <li key={x.title} className="rounded-lg border bg-card p-5">
              <x.icon className="h-5 w-5 text-pulse" aria-hidden="true" />
              <h3 className="mt-3 font-semibold">{x.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{x.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t bg-muted/40">
        <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{t("How the health score works", "Comment fonctionne le score de santé")}</h2>
            <p className="mt-3 text-sm text-muted-foreground">{t("Each part of the score has a weight the CS Lead can change. A part can never cost more than its weight, and the drivers add up to the points lost.", "Chaque partie du score a un poids modifiable par le responsable CS. Une partie ne peut jamais coûter plus que son poids, et les facteurs correspondent aux points perdus.")}</p>
            <p className="mt-3 text-sm"><span className="font-medium">{t("Green", "Vert")}</span> 70–100 · <span className="font-medium">{t("Amber", "Orange")}</span> 40–69 · <span className="font-medium">{t("Red", "Rouge")}</span> 0–39</p>
          </div>
          <ul className="space-y-2 text-sm">
            {[
              [t("Payment volume trend", "Tendance du volume de paiements"), 30],
              [t("Product adoption", "Adoption des produits"), 20],
              [t("Support and complaints", "Support et réclamations"), 20],
              [t("Engagement: logins and contact", "Engagement : connexions et contact"), 15],
              [t("Billing and chargebacks", "Facturation et impayés"), 15],
            ].map(([k, w]) => (
              <li key={String(k)}>
                <div className="flex justify-between"><span>{k}</span><span className="tabular-nums text-muted-foreground">{t(`${w}%`, `${w} %`)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-pulse" style={{ width: `${Number(w) * 3}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground">
        <span className="flex items-center gap-2"><Users className="h-4 w-4" aria-hidden="true" />{t("Designed and built by Samy Bosvy.", "Conçu et développé par Samy Bosvy.")}</span>
        <a href="https://github.com/SamyBosvy" className="underline underline-offset-4" target="_blank" rel="noreferrer">GitHub</a>
        <span className="w-full text-xs">{t("© 2026 Samy Bosvy. All rights reserved.", "© 2026 Samy Bosvy. Tous droits réservés.")}</span>
      </footer>
    </div>
  );
}

/** A static, illustrative slice of the Today screen for the hero (fictional merchants, no data loaded). */
function Preview() {
  const t = useT();
  const f = useFormat();
  const rows: [string, number, "green" | "amber" | "red", string, number][] = [
    ["Liffey Bakery", 57, "amber", t("Health score dropped · renewal in 57 days", "Score en baisse · renouvellement dans 57 jours"), 62550],
    ["Buitensport Dommel", 30, "red", t("TPV down 46% over 3 months", "TPV en baisse de 46 % sur 3 mois"), 47280],
    ["Montmartre Tea Company", 37, "red", t("Main contact left the merchant", "Le contact principal est parti"), 53960],
  ];
  return (
    <div aria-hidden="true" className="min-w-0 rounded-xl border border-white/10 bg-background p-4 text-foreground shadow-2xl ring-1 ring-black/5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold">{t("Top 5 to act on today", "Les 5 priorités du jour")}</span>
        <span className="text-xs text-muted-foreground">{f.eur(239000)}</span>
      </div>
      <ol className="space-y-2">
        {rows.map(([name, score, band, why, rev], i) => (
          <li key={name} className="flex items-center gap-3 rounded-md border p-3">
            <span className="text-xs font-semibold text-muted-foreground">#{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{name}</div>
              <div className="truncate text-xs text-muted-foreground">{why}</div>
            </div>
            <div className="text-right">
              <HealthBadge score={score} band={band} />
              <div className="mt-1 text-xs tabular-nums">{f.eur(rev)}</div>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[[t("Open alerts", "Alertes"), "100"], [t("Red", "Rouges"), "12"], [t("GRR", "GRR"), f.percent(89.2)]].map(([l, v]) => (
          <div key={l} className="rounded-md border p-2">
            <div className="text-[11px] text-muted-foreground">{l}</div>
            <div className="text-base font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
