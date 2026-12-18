import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { CATEGORIES, CHANNELS, EXCEPTIONAL_BUSINESS_DAYS, RESPONSE_BUSINESS_DAYS, STATUSES, businessDaysBetween, complaintStats, deadlineOf } from "@/lib/complaints";
import type { AccountView } from "@/lib/derive";
import { useFormat, useT, type T } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { Empty, Stat } from "./bits";
import { Field, Select } from "./fields";
import { Modal } from "./Modal";
import { ListPlaceholder } from "./Placeholders";

type Row = Tables<"complaints">;

export const categoryLabel = (t: T, k: string) =>
  ({ payouts: t("Payouts", "Versements"), fees: t("Fees and pricing", "Frais et tarifs"), chargebacks: t("Chargebacks", "Impayés"), hardware: t("Card reader", "Terminal"), account_access: t("Account access", "Accès au compte"), service: t("Service quality", "Qualité de service"), other: t("Other", "Autre") })[k] ?? k;
const channelLabel = (t: T, k: string) => ({ email: t("Email", "E-mail"), phone: t("Phone", "Téléphone"), chat: t("Chat", "Chat"), letter: t("Letter", "Courrier") })[k] ?? k;
const statusLabel = (t: T, k: string) => ({ open: t("Open", "Ouverte"), resolved: t("Resolved", "Résolue"), escalated: t("Escalated to ombudsman", "Transmise au médiateur") })[k] ?? k;

/** Complaints tab: the account's complaint log with PSD2 response deadlines. */
export function ComplaintsTab({ account, complaints, loading }: { account: AccountView; complaints: Row[]; loading: boolean }) {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  if (loading) return <ListPlaceholder rows={3} />;
  const s = complaintStats(complaints, ws.p.today);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Open", "Ouvertes")} value={s.open + s.escalated} hint={s.escalated ? t(`${s.escalated} with the ombudsman`, `${s.escalated} chez le médiateur`) : undefined} />
        <Stat label={t("Past the deadline", "Hors délai")} value={s.overdue} hint={s.dueSoon ? t(`${s.dueSoon} due within 3 business days`, `${s.dueSoon} à traiter sous 3 jours ouvrés`) : t(`Answer within ${RESPONSE_BUSINESS_DAYS} business days`, `Réponse sous ${RESPONSE_BUSINESS_DAYS} jours ouvrés`)} />
        <Stat label={t("Median time to resolve", "Délai médian de résolution")} value={s.medianDaysToResolve === null ? "–" : t(`${s.medianDaysToResolve} days`, `${s.medianDaysToResolve} jours`)} hint={t(`${s.resolved12m} resolved in 12 months, business days`, `${s.resolved12m} résolue${s.resolved12m > 1 ? "s" : ""} sur 12 mois, jours ouvrés`)} />
        <Stat label={t("Redress paid, 12 months", "Dédommagements versés, 12 mois")} value={f.eur(s.redress12m)} />
      </div>
      <div className="flex justify-end">
        <Button onClick={() => { if (ws.guard(account)) setEdit("new"); }}><Plus className="h-4 w-4" aria-hidden="true" />{t("Log a complaint", "Enregistrer une réclamation")}</Button>
      </div>
      {complaints.length === 0 ? <Empty>{t("No complaints logged for this merchant.", "Aucune réclamation enregistrée pour ce commerçant.")}</Empty> : (
        <ul className="space-y-2">
          {complaints.map((c) => {
            const d = deadlineOf(c, ws.p.today);
            const took = c.resolved_on ? businessDaysBetween(c.opened_on, c.resolved_on) : null;
            return (
              <li key={c.id}>
                <button type="button" onClick={() => { if (ws.guard(account)) setEdit(c); }} className="w-full rounded-lg border bg-card p-3 text-left hover:bg-accent/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{categoryLabel(t, c.category)} <span className="font-normal text-muted-foreground">· {channelLabel(t, c.channel)} · {f.date(c.opened_on)}</span></span>
                    <span className={`rounded-full border px-2 py-0.5 text-xs ${c.status === "resolved" ? "text-muted-foreground" : d.state === "overdue" || c.status === "escalated" ? "border-band-red/40 bg-band-red-bg text-band-red-fg" : d.state === "due_soon" ? "border-band-amber/40 bg-band-amber-bg text-band-amber-fg" : ""}`}>
                      {c.status === "resolved"
                        ? t(`Resolved in ${took} business days`, `Résolue en ${took} jours ouvrés`)
                        : c.status === "escalated"
                          ? statusLabel(t, c.status)
                          : d.state === "overdue"
                            ? t(`Overdue by ${-d.left} business days`, `En retard de ${-d.left} jours ouvrés`)
                            : t(`Answer by ${f.date(d.due)} (${d.left} business days)`, `Réponse avant le ${f.date(d.due)} (${d.left} jours ouvrés)`)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm">{c.summary}</p>
                  {c.outcome ? <p className="mt-1 text-sm text-muted-foreground">{t("Outcome:", "Résultat :")} {c.outcome}{Number(c.redress_eur) ? ` · ${t("redress", "dédommagement")} ${f.eur(Number(c.redress_eur))}` : ""}</p> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{t(`Deadlines follow PSD2: a final answer within ${RESPONSE_BUSINESS_DAYS} business days, ${EXCEPTIONAL_BUSINESS_DAYS} in exceptional cases with a holding reply. Public holidays are not counted.`, `Les délais suivent la DSP2 : réponse définitive sous ${RESPONSE_BUSINESS_DAYS} jours ouvrés, ${EXCEPTIONAL_BUSINESS_DAYS} dans les cas exceptionnels avec une réponse d'attente. Les jours fériés ne sont pas comptés.`)}</p>
      <ComplaintDialog account={account} complaint={edit === "new" ? null : edit} open={edit !== null} onOpenChange={(o) => { if (!o) setEdit(null); }} />
    </div>
  );
}

function ComplaintDialog({ account, complaint, open, onOpenChange }: { account: AccountView; complaint: Row | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const ws = useWorkspace();
  const blank = { opened_on: ws.p.today, category: "payouts", channel: "email", summary: "", status: "open", resolved_on: "", outcome: "", redress_eur: "0" };
  const [v, setV] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setV(complaint ? { opened_on: complaint.opened_on, category: complaint.category, channel: complaint.channel, summary: complaint.summary, status: complaint.status, resolved_on: complaint.resolved_on ?? "", outcome: complaint.outcome, redress_eur: String(complaint.redress_eur) } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, complaint]);
  const redress = Number(v.redress_eur);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(v.opened_on) && v.summary.trim().length > 0 && Number.isFinite(redress) && redress >= 0 && (v.status !== "resolved" || (/^\d{4}-\d{2}-\d{2}$/.test(v.resolved_on) && v.resolved_on >= v.opened_on));
  const save = async () => {
    if (!valid || !ws.guard(account)) return;
    const row = {
      opened_on: v.opened_on, category: v.category, channel: v.channel, summary: v.summary.trim().slice(0, 1000), status: v.status,
      resolved_on: v.status === "resolved" ? v.resolved_on : null, outcome: v.outcome.trim().slice(0, 1000), redress_eur: redress,
    };
    const ok = complaint
      ? await ws.save(supabase.from("complaints").update(row).eq("id", complaint.id), t("Complaint updated.", "Réclamation mise à jour."))
      : await ws.save(supabase.from("complaints").insert({ ...row, account_id: account.id, created_by: ws.userId }), t("Complaint logged.", "Réclamation enregistrée."));
    if (ok) onOpenChange(false);
  };
  const del = async () => {
    if (!complaint || !ws.guard(account)) return;
    if (await ws.save(supabase.from("complaints").delete().eq("id", complaint.id), t("Complaint deleted.", "Réclamation supprimée."))) onOpenChange(false);
  };
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={complaint ? t("Complaint", "Réclamation") : t("Log a complaint", "Enregistrer une réclamation")}
      description={account.name}
      footer={
        <>
          {complaint ? <Button variant="outline" className="mr-auto" onClick={del}>{t("Delete", "Supprimer")}</Button> : null}
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
          <Button onClick={save} disabled={!valid}>{t("Save", "Enregistrer")}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Received on", "Reçue le")}><Input type="date" value={v.opened_on} onChange={(e) => setV({ ...v, opened_on: e.target.value })} /></Field>
        <Field label={t("Channel", "Canal")}><Select value={v.channel} onChange={(e) => setV({ ...v, channel: e.target.value })}>{CHANNELS.map((k) => <option key={k} value={k}>{channelLabel(t, k)}</option>)}</Select></Field>
        <Field label={t("Category", "Catégorie")}><Select value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{CATEGORIES.map((k) => <option key={k} value={k}>{categoryLabel(t, k)}</option>)}</Select></Field>
        <Field label={t("Status", "Statut")}><Select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value, resolved_on: e.target.value === "resolved" && !v.resolved_on ? ws.p.today : v.resolved_on })}>{STATUSES.map((k) => <option key={k} value={k}>{statusLabel(t, k)}</option>)}</Select></Field>
        <Field label={t("What the merchant says", "Ce que dit le commerçant")} className="sm:col-span-2"><Textarea rows={3} maxLength={1000} value={v.summary} onChange={(e) => setV({ ...v, summary: e.target.value })} /></Field>
        {v.status === "resolved" ? <Field label={t("Resolved on", "Résolue le")}><Input type="date" value={v.resolved_on} min={v.opened_on} onChange={(e) => setV({ ...v, resolved_on: e.target.value })} /></Field> : null}
        <Field label={t("Redress paid (EUR)", "Dédommagement versé (EUR)")}><Input type="number" min={0} step="0.01" value={v.redress_eur} onChange={(e) => setV({ ...v, redress_eur: e.target.value })} /></Field>
        <Field label={t("Outcome and root cause", "Résultat et cause")} className="sm:col-span-2"><Textarea rows={3} maxLength={1000} value={v.outcome} onChange={(e) => setV({ ...v, outcome: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
