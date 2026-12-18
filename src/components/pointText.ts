// Plain-language text for a call-prep talking point (shared by Call prep and the account brief).
import { frNum, type T } from "@/lib/i18n";
import type { TalkingPoint } from "@/lib/prep";

export function pointText(t: T, p: TalkingPoint, fdate: (d: string) => string, product: (k: string) => string): string {
  switch (p.key) {
    case "billing": return t("An invoice is overdue: agree a payment date on the call.", "Une facture est en retard : convenez d'une date de paiement.");
    case "contact_left": return t("The main contact has left: find out who owns the relationship now.", "Le contact principal est parti : identifiez le nouvel interlocuteur.");
    case "renewal": return p.review
      ? t(`Renewal in ${p.days} days: walk through the value review and confirm the decision-maker.`, `Renouvellement dans ${p.days} jours : présentez la revue de valeur et confirmez le décideur.`)
      : t(`Renewal in ${p.days} days: confirm the decision-maker and timeline.`, `Renouvellement dans ${p.days} jours : confirmez le décideur et le calendrier.`);
    case "tpv_down": return t(`Payment volume down ${p.pct}% over 3 months: ask what changed (season, competitor, terminals).`, `Volume en baisse de ${frNum(p.pct)} % sur 3 mois : demandez ce qui a changé (saison, concurrent, terminaux).`);
    case "complaints": return t(`${p.n} complaint${p.n > 1 ? "s" : ""} in the last 30 days: check they were resolved to the merchant's satisfaction.`, `${p.n} réclamation${p.n > 1 ? "s" : ""} sur 30 jours : vérifiez que le commerçant est satisfait de la réponse apportée.`);
    case "chargebacks": return t(`Chargebacks at ${p.rate}%: offer the prevention checklist.`, `Taux d'impayés à ${frNum(p.rate)} % : proposez la liste de prévention.`);
    case "inactive": return t(`${product(p.product)} not used in 30 days: offer a quick walkthrough.`, `${product(p.product)} : aucun usage depuis 30 jours, proposez une démonstration rapide.`);
    case "goal": return t(`Goal "${p.goal}" is due ${fdate(p.due)}: check progress.`, `L'objectif « ${p.goal} » arrive à échéance le ${fdate(p.due)} : faites le point.`);
    case "no_login": return t(`No dashboard login for ${p.days} days: ask if reporting still meets their needs.`, `Aucune connexion depuis ${p.days} jours : demandez si les rapports répondent encore à leurs besoins.`);
    case "expansion": return t(`Suggest ${product(p.product)} if the conversation allows.`, `Proposez ${product(p.product)} si la conversation s'y prête.`);
    case "open_question": return t("Ask what would make next quarter a success for them.", "Demandez ce qui ferait du prochain trimestre une réussite pour eux.");
  }
}
