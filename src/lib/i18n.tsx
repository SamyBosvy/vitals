import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Alert, AlertType, Band, Driver, Expansion, ExpansionRule } from "./health";

export type Lang = "en" | "fr";
export type T = (en: string, fr: string) => string;

export type Theme = "system" | "light" | "dark";
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: T; dark: boolean; setDark: (d: boolean) => void; theme: Theme; setTheme: (th: Theme) => void };
const LangContext = createContext<Ctx>({
  lang: "en",
  setLang: () => {},
  t: (en) => en,
  dark: false,
  setDark: () => {},
  theme: "system",
  setTheme: () => {},
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  // Theme follows the device unless the person picks light or dark in Settings.
  const [theme, setThemeState] = useState<Theme>("system");
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("vitals-lang");
      if (saved === "fr" || saved === "en") setLangState(saved);
      const th = window.localStorage.getItem("vitals-theme");
      if (th === "dark" || th === "light" || th === "system") setThemeState(th);
    } catch { /* storage unavailable: defaults apply */ }
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    setSystemDark(mq.matches);
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const dark = theme === "dark" || (theme === "system" && systemDark);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.classList.toggle("dark", dark);
  }, [lang, dark]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { window.localStorage.setItem("vitals-lang", l); } catch { /* ignore */ }
  }, []);
  const setTheme = useCallback((th: Theme) => {
    setThemeState(th);
    try { window.localStorage.setItem("vitals-theme", th); } catch { /* ignore */ }
  }, []);
  const setDark = useCallback((d: boolean) => setTheme(d ? "dark" : "light"), [setTheme]);
  const value = useMemo<Ctx>(
    () => ({ lang, setLang, dark, setDark, theme, setTheme, t: (en, fr) => (lang === "fr" ? fr : en) }),
    [lang, setLang, dark, setDark, theme, setTheme],
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
export const useT = () => useContext(LangContext).t;

const frF = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2, useGrouping: false });
/** A number written the French way (decimal comma), for the French half of a t() pair. */
export const frNum = (n: number, minDigits = 0) =>
  minDigits ? new Intl.NumberFormat("fr-FR", { minimumFractionDigits: minDigits, maximumFractionDigits: Math.max(2, minDigits), useGrouping: false }).format(n) : frF.format(n);

/** "1 day" / "5 days", "1 jour" / "5 jours". */
export const daysText = (t: T, n: number) => t(`${n} ${n === 1 ? "day" : "days"}`, `${n} ${n > 1 ? "jours" : "jour"}`);
/** "today", "1 day ago", "5 days ago". */
export const agoText = (t: T, n: number) => (n <= 0 ? t("today", "aujourd'hui") : t(`${daysText(t, n)} ago`, `il y a ${daysText(t, n)}`));
/** "in 5 days", "today", or "3 days late" for a renewal date. */
export const renewalText = (t: T, n: number) => (n === 0 ? t("today", "aujourd'hui") : n > 0 ? daysText(t, n) : t(`${daysText(t, -n)} late`, `${daysText(t, -n)} de retard`));
/** "renews in 5 days" or "renews today". */
export const renewsIn = (t: T, n: number) => (n === 0 ? t("renews today", "renouvellement aujourd'hui") : t(`renews in ${daysText(t, n)}`, `renouvellement dans ${daysText(t, n)}`));

export function makeFormat(lang: Lang) {
  const loc = lang === "fr" ? "fr-FR" : "en-IE";
  const eurF = new Intl.NumberFormat(loc, { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const numF = new Intl.NumberFormat(loc, { maximumFractionDigits: 1 });
  const dateF = new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const monthF = new Intl.DateTimeFormat(loc, { month: "short", year: "2-digit", timeZone: "UTC" });
  // French puts a (non-breaking) space before the percent sign.
  const pc = (s: string) => (lang === "fr" ? `${s}\u00a0%` : `${s}%`);
  return {
    eur: (n: number) => eurF.format(n),
    num: (n: number) => numF.format(n),
    pct: (n: number | null) => (n === null ? "–" : pc(`${n > 0 ? "+" : ""}${numF.format(n)}`)),
    percent: (n: number) => pc(numF.format(n)),
    date: (d: string | null | undefined) => (d ? dateF.format(new Date(d)) : "–"),
    month: (d: string) => monthF.format(new Date(d)),
  };
}
export type Format = ReturnType<typeof makeFormat>;
/** A translator for a fixed language, e.g. the merchant's, independent of the interface language. */
export const makeT = (lang: Lang): T => (en, fr) => (lang === "fr" ? fr : en);

export function useFormat() {
  const { lang } = useLang();
  return useMemo(() => makeFormat(lang), [lang]);
}

const L = (en: string, fr: string) => ({ en, fr });
const pick = (t: T, m: Record<string, { en: string; fr: string }>, k: string) => {
  const e = m[k];
  return e ? t(e.en, e.fr) : k;
};

const SECTOR = {
  cafe: L("Cafés & restaurants", "Cafés et restaurants"),
  retail: L("Retail", "Commerce de détail"),
  beauty: L("Beauty salons", "Salons de beauté"),
  trades: L("Trades", "Artisans du bâtiment"),
  ecommerce: L("E-commerce", "E-commerce"),
  services: L("Professional services", "Services professionnels"),
};
const PRODUCT = {
  card_reader: L("Card reader", "Terminal de paiement"),
  online_checkout: L("Online checkout", "Paiement en ligne"),
  invoicing: L("Invoicing", "Facturation"),
  plan_upgrade: L("Growth plan", "Offre Growth"),
};
const STAGE = {
  Onboarding: L("Onboarding", "Mise en route"),
  Adoption: L("Adoption", "Adoption"),
  Mature: L("Mature", "Mature"),
  "At risk": L("At risk", "À risque"),
  Churned: L("Churned", "Perdu"),
};
const BAND = { green: L("Green", "Vert"), amber: L("Amber", "Orange"), red: L("Red", "Rouge") };
const COUNTRY = {
  FR: L("France", "France"),
  BE: L("Belgium", "Belgique"),
  IE: L("Ireland", "Irlande"),
  NL: L("Netherlands", "Pays-Bas"),
  ES: L("Spain", "Espagne"),
};
const REASON = {
  Price: L("Price", "Prix"),
  "Missing feature": L("Missing feature", "Fonctionnalité manquante"),
  "Poor adoption": L("Poor adoption", "Faible adoption"),
  "Support experience": L("Support experience", "Qualité du support"),
  "Moved to competitor": L("Moved to competitor", "Parti chez un concurrent"),
  "Went out of business": L("Went out of business", "Cessation d'activité"),
  Acquired: L("Acquired", "Racheté"),
  Other: L("Other", "Autre"),
};
const OUTCOME = {
  Renewed: L("Renewed", "Renouvelé"),
  Downgraded: L("Downgraded", "En baisse"),
  Expanded: L("Expanded", "En hausse"),
  Churned: L("Churned", "Perdu"),
};
const ACTIVITY = {
  note: L("Note", "Note"),
  call: L("Call", "Appel"),
  meeting: L("Meeting", "Réunion"),
  qbr: L("Business review", "Revue d'activité"),
  email: L("Email", "E-mail"),
};
const SITUATION = {
  check_in: L("Check-in", "Point de suivi"),
  at_risk: L("At-risk rescue", "Compte à risque"),
  renewal: L("Renewal", "Renouvellement"),
  expansion: L("Expansion", "Développement du compte"),
  win_back: L("Win-back", "Reconquête"),
};
const ROLE = {
  owner: L("CS Lead (owner)", "Responsable CS (propriétaire)"),
  csm: L("CSM", "CSM"),
  viewer: L("Viewer", "Lecteur"),
};
const SEGMENT = { SMB: L("SMB", "TPE/PME"), "Mid-market": L("Mid-market", "ETI") };
const BILLING = { Paid: L("Paid", "À jour"), Overdue: L("Overdue", "En retard") };
const METRIC = {
  tpv: L("Payment volume (TPV)", "Volume de paiements (TPV)"),
  online_share: L("Online checkout share of TPV", "Part du paiement en ligne dans le TPV"),
  invoices_paid: L("Invoices paid", "Factures payées"),
  chargeback_rate: L("Chargeback rate", "Taux d'impayés"),
  none: L("No metric", "Sans indicateur"),
};
const SOURCE = { Onboarding: L("Onboarding", "Mise en route"), QBR: L("Business review", "Revue d'activité"), Call: L("Call", "Appel") };
const GOAL_STATUS = {
  "On track": L("On track", "En bonne voie"),
  Met: L("Met", "Atteint"),
  Missed: L("Missed", "Manqué"),
  Dropped: L("Dropped", "Abandonné"),
};

export const labels = {
  sector: (t: T, k: string) => pick(t, SECTOR, k),
  product: (t: T, k: string) => pick(t, PRODUCT, k),
  stage: (t: T, k: string) => pick(t, STAGE, k),
  band: (t: T, k: Band) => pick(t, BAND, k),
  country: (t: T, k: string) => pick(t, COUNTRY, k),
  reason: (t: T, k: string) => pick(t, REASON, k),
  outcome: (t: T, k: string) => pick(t, OUTCOME, k),
  activity: (t: T, k: string) => pick(t, ACTIVITY, k),
  situation: (t: T, k: string) => pick(t, SITUATION, k),
  role: (t: T, k: string) => pick(t, ROLE, k),
  segment: (t: T, k: string) => pick(t, SEGMENT, k),
  billing: (t: T, k: string) => pick(t, BILLING, k),
  metric: (t: T, k: string) => pick(t, METRIC, k),
  source: (t: T, k: string) => pick(t, SOURCE, k),
  goalStatus: (t: T, k: string) => pick(t, GOAL_STATUS, k),
};

export function driverText(t: T, d: Driver): string {
  const v = d.value;
  switch (d.key) {
    case "tpv_down":
      return t(`TPV down ${v}% over 3 months`, `TPV en baisse de ${frNum(v)} % sur 3 mois`);
    case "few_products":
      return v === 0
        ? t("No product in use", "Aucun produit utilisé")
        : t(`${v} of 3 products held`, `${v} produit${v > 1 ? "s" : ""} souscrit${v > 1 ? "s" : ""} sur 3`);
    case "inactive_products":
      return t(
        `${v} product${v > 1 ? "s" : ""} not used in the last 30 days`,
        `${v} produit${v > 1 ? "s" : ""} non utilisé${v > 1 ? "s" : ""} depuis 30 jours`,
      );
    case "tickets":
      return t(`${v} support tickets in the last 30 days`, `${v} tickets de support sur 30 jours`);
    case "escalations":
      return t(
        `${v} escalated ticket${v > 1 ? "s" : ""} in the last 30 days`,
        `${v} ticket${v > 1 ? "s" : ""} remonté${v > 1 ? "s" : ""} au niveau 2 sur 30 jours`,
      );
    case "complaints":
      return t(
        `${v} complaint${v > 1 ? "s" : ""} in the last 30 days`,
        `${v} réclamation${v > 1 ? "s" : ""} sur 30 jours`,
      );
    case "low_csat":
      return t(`CSAT at ${v} out of 5`, `CSAT à ${frNum(v)} sur 5`);
    case "no_login":
      return v < 0
        ? t("no login recorded", "aucune connexion enregistrée")
        : t(`no login for ${v} days`, `aucune connexion depuis ${v} jours`);
    case "no_contact":
      return v < 0
        ? t("no contact recorded", "aucun contact enregistré")
        : t(`no meaningful contact for ${v} days`, `aucun contact utile depuis ${v} jours`);
    case "contact_left":
      return t("main contact left", "le contact principal est parti");
    case "overdue":
      return t("billing overdue", "facture en retard");
    case "chargebacks":
      return t(`chargeback rate at ${v}%`, `taux d'impayés à ${frNum(v)} %`);
  }
}
export const driverLine = (t: T, d: Driver) => t(`−${Math.abs(Math.round(d.points))}: ${driverText(t, d)}`, `−${Math.abs(Math.round(d.points))} : ${driverText(t, d)}`);

export function alertTitle(t: T, type: AlertType): string {
  const m: Record<AlertType, { en: string; fr: string }> = {
    score_drop: L("Health score dropped", "Score de santé en baisse"),
    tpv_drop: L("TPV dropped", "TPV en baisse"),
    renewal_risk: L("Renewal at risk", "Renouvellement à risque"),
    no_contact: L("No recent contact", "Pas de contact récent"),
    contact_left: L("Main contact left", "Contact principal parti"),
    billing_overdue: L("Billing overdue", "Facture en retard"),
    chargeback: L("High chargeback rate", "Taux d'impayés élevé"),
  };
  return t(m[type].en, m[type].fr);
}

export function alertText(t: T, a: Alert, band: Band): string {
  const v = a.value;
  const b = labels.band(t, band).toLowerCase();
  switch (a.type) {
    case "score_drop":
      return t(`Score down ${v} points in 14 days.`, `Score en baisse de ${v} points en 14 jours.`);
    case "tpv_drop":
      return t(`TPV down ${v}% over 3 months.`, `TPV en baisse de ${frNum(v)} % sur 3 mois.`);
    case "renewal_risk":
      return t(
        `Renewal in ${v} days. Health ${b}. Start renewal prep?`,
        `Renouvellement dans ${v} jours. Santé : ${b}. Lancer la préparation ?`,
      );
    case "no_contact":
      return v < 0
        ? t("No meaningful contact recorded yet.", "Aucun contact utile enregistré.")
        : t(`No meaningful contact for ${v} days.`, `Aucun contact utile depuis ${v} jours.`);
    case "contact_left":
      return t("The main contact has left the merchant.", "Le contact principal a quitté l'entreprise.");
    case "billing_overdue":
      return t("An invoice is overdue.", "Une facture est en retard.");
    case "chargeback":
      return t(`Chargeback rate at ${v}%, above 1%.`, `Taux d'impayés à ${frNum(v)} %, au-dessus de 1 %.`);
  }
}

export function ruleText(t: T, rule: ExpansionRule, e: Pick<Expansion, "value">, eur: (n: number) => string): string {
  switch (rule) {
    case "reader_no_checkout":
      return t(
        `Card-reader TPV at ${eur(e.value)}/month, no online checkout`,
        `TPV sur terminal à ${eur(e.value)}/mois, sans paiement en ligne`,
      );
    case "checkout_no_invoicing":
      return t("Online checkout without invoicing, B2B sector", "Paiement en ligne sans facturation, secteur B2B");
    case "growth_entry_plan":
      return t(`TPV up ${e.value}% over 3 months on the entry plan`, `TPV en hausse de ${frNum(e.value)} % sur 3 mois avec l'offre d'entrée`);
  }
}
