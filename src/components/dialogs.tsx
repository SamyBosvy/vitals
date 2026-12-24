import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { CHURN_REASONS, COUNTRIES, OUTCOMES, PLANS, SECTORS, SECTOR_MCC, SEGMENTS, SITUATIONS, STAGES, type Situation } from "@/lib/constants";
import { addDays } from "@/lib/data";
import { addYears, nextRenewal } from "@/lib/dates";
import { dueDates } from "@/lib/automation";
import { parentChoices } from "@/lib/groups";
import type { AccountView, Step, Task, Template } from "@/lib/derive";
import { draftOutreach } from "@/lib/draft.functions";
import { computeValue, periodOf } from "@/lib/value";
import type { AlertType } from "@/lib/health";
import { alertTitle, labels, makeFormat, useFormat, useLang, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { Field, Select } from "./fields";
import { Modal } from "./Modal";

type DialogProps = { open: boolean; onOpenChange: (o: boolean) => void };

export function templateName(t: (en: string, fr: string) => string, tpl: { name: string; name_fr: string | null }) {
  return t(tpl.name, tpl.name_fr || tpl.name);
}
export function stepsOf(tpl: Template): Step[] {
  return Array.isArray(tpl.steps) ? (tpl.steps as unknown as Step[]) : [];
}

/** Text of the note saved when an account changes owner ("Handover: A → B. …"). */
export function handoverText(t: (en: string, fr: string) => string, members: { id: string; full_name: string }[], from: string | null, to: string | null, text: string): string {
  const name = (id: string | null) => (id ? members.find((m) => m.id === id)?.full_name ?? t("former teammate", "ancien membre") : t("no owner", "sans responsable"));
  const body = text.trim().slice(0, 1500);
  return `${t("Handover", "Passation")}: ${name(from)} → ${name(to)}.${body ? ` ${body}` : ""}`;
}

/* ---------- Start a playbook ---------- */
export function PlaybookDialog({ account, suggested, ...d }: DialogProps & { account: AccountView | null; suggested?: string }) {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const [tplId, setTplId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!d.open) return;
    setTplId(ws.p.templates.find((x) => x.key === suggested)?.id ?? ws.p.templates[0]?.id ?? "");
    setAccountId(account?.id ?? "");
  }, [d.open, suggested, account, ws.p.templates]);
  const tpl = ws.p.templates.find((x) => x.id === tplId);
  const acc = account ?? ws.p.active.find((a) => a.id === accountId) ?? null;
  const steps = useMemo(() => {
    if (!tpl) return [];
    return dueDates(stepsOf(tpl), acc?.renewal_date ?? null, ws.p.today);
  }, [tpl, acc, ws.p.today]);

  const start = async () => {
    if (!tpl || !acc) return;
    if (!ws.guard(acc)) return;
    setBusy(true);
    const runId = crypto.randomUUID();
    const ok = await ws.save(
      supabase.from("playbook_runs").insert({ id: runId, account_id: acc.id, template_id: tpl.id, name: tpl.name, name_fr: tpl.name_fr, started_on: ws.p.today, started_by: ws.userId }),
    );
    if (ok) {
      const done = await ws.save(
        supabase.from("tasks").insert(steps.map((s) => ({ account_id: acc.id, run_id: runId, title: s.title, title_fr: s.title_fr ?? null, due_date: s.due, owner_id: acc.owner_id ?? ws.userId }))),
        t("Playbook started. Tasks are in Today.", "Plan d'action lancé. Les tâches sont dans Aujourd'hui."),
      );
      if (done) d.onOpenChange(false);
    }
    setBusy(false);
  };

  return (
    <Modal
      {...d}
      title={t("Start a playbook", "Lancer un plan d'action")}
      description={acc ? acc.name : t("Choose an account and a playbook.", "Choisissez un compte et un plan d'action.")}
      footer={
        <>
          <Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
          <Button onClick={start} disabled={busy || !tpl || !acc}>{t("Start playbook", "Lancer le plan d'action")}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {!account ? (
          <Field label={t("Account", "Compte")}>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">{t("Choose an account", "Choisir un compte")}</option>
              {ws.p.active.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        ) : null}
        <Field label={t("Playbook", "Plan d'action")}>
          <Select value={tplId} onChange={(e) => setTplId(e.target.value)}>
            {ws.p.templates.map((x) => <option key={x.id} value={x.id}>{templateName(t, x)}</option>)}
          </Select>
        </Field>
        <ol className="space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm">
              <span>{t(s.title, s.title_fr || s.title)}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{f.date(s.due)}</span>
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}

/* ---------- Outreach draft ---------- */
function sampleDraft(a: AccountView, situation: Situation, lang: "FR" | "EN", f: ReturnType<typeof useFormat>, today: string, goalsMet: string[]): string {
  const fr = lang === "FR";
  const trend = a.trend === null ? null : Math.round(a.trend);
  const tpv = f.eur(a.latestTpv);
  const next = a.expansions[0];
  const review = computeValue({ period: periodOf("12m", today, a.contract_start), tpv: a.tpv, products: [], history: [], goals: [] });
  const year = review.tpv === null ? null : f.eur(review.tpv);
  const growth = review.growthPct === null ? null : Math.round(review.growthPct);
  const valueEn = year ? ` Over the last 12 months you processed ${year} with us${growth !== null ? ` (${growth >= 0 ? "+" : ""}${growth}% on the year before)` : ""}${goalsMet.length ? `, and we met your goal "${goalsMet[0]}"` : ""}.` : "";
  const valueFr = year ? ` Sur les 12 derniers mois, vous avez traité ${year} avec nous${growth !== null ? ` (${growth >= 0 ? "+" : ""}${growth} % par rapport à l'année précédente)` : ""}${goalsMet.length ? `, et nous avons atteint votre objectif « ${goalsMet[0]} »` : ""}.` : "";
  const nextName = next ? labels.product(fr ? (_e, x) => x : (e) => e, next.next) : fr ? "[produit]" : "[product]";
  const lines: Record<Situation, [string, string]> = {
    check_in: [
      `Subject: Quick check-in on ${a.name}\n\nHello [First name],\n\nI wanted to check in on how payments are going at ${a.name}. Your volume last month was ${tpv}${trend !== null ? `, ${trend >= 0 ? "up" : "down"} ${Math.abs(trend)}% over three months` : ""}.\n\nIs there anything we can make easier for you? I'm happy to set up a short call at [time].\n\nBest regards,\n[Your name]`,
      `Objet : Un point rapide sur ${a.name}\n\nBonjour [Prénom],\n\nJe souhaitais prendre de vos nouvelles concernant les paiements chez ${a.name}. Votre volume du mois dernier était de ${tpv}${trend !== null ? `, en ${trend >= 0 ? "hausse" : "baisse"} de ${Math.abs(trend)} % sur trois mois` : ""}.\n\nY a-t-il quelque chose que nous pourrions vous simplifier ? Je suis disponible pour un court appel [créneau].\n\nBien cordialement,\n[Votre nom]`,
    ],
    at_risk: [
      `Subject: How can we help, ${a.name}?\n\nHello [First name],\n\nI noticed your payment volume ${trend !== null && trend < 0 ? `is down ${Math.abs(trend)}% over the last three months` : "has changed recently"}${a.signals && a.signals.tickets_opened > 0 ? `, and you opened ${a.signals.tickets_opened} support tickets in the last 30 days` : ""}. I'd like to understand what is happening and help.\n\nCould we speak for 20 minutes at [time]?\n\nBest regards,\n[Your name]`,
      `Objet : Comment pouvons-nous vous aider, ${a.name} ?\n\nBonjour [Prénom],\n\nJ'ai remarqué que votre volume de paiements ${trend !== null && trend < 0 ? `a baissé de ${Math.abs(trend)} % sur les trois derniers mois` : "a évolué récemment"}${a.signals && a.signals.tickets_opened > 0 ? `, et que vous avez ouvert ${a.signals.tickets_opened} tickets de support ces 30 derniers jours` : ""}. J'aimerais comprendre la situation et vous aider.\n\nPourrions-nous échanger 20 minutes [créneau] ?\n\nBien cordialement,\n[Votre nom]`,
    ],
    renewal: [
      `Subject: Your renewal on ${f.date(a.renewal_date)}\n\nHello [First name],\n\nYour contract with us renews on ${f.date(a.renewal_date)}.${valueEn} Before then, I'd like to review how things are going and make sure your plan (${a.plan}) still fits ${a.name}.\n\nWould [time] work for a short review?\n\nBest regards,\n[Your name]`,
      `Objet : Votre renouvellement du ${f.date(a.renewal_date)}\n\nBonjour [Prénom],\n\nVotre contrat se renouvelle le ${f.date(a.renewal_date)}.${valueFr} D'ici là, j'aimerais faire le point avec vous et vérifier que votre offre (${a.plan}) convient toujours à ${a.name}.\n\nSeriez-vous disponible [créneau] pour un court échange ?\n\nBien cordialement,\n[Votre nom]`,
    ],
    expansion: [
      `Subject: An idea for ${a.name}\n\nHello [First name],\n\nYour volume reached ${tpv} last month. Given how ${a.name} is growing, ${nextName} could be a useful next step.\n\nI can show you how it works in 15 minutes. Would [time] suit you?\n\nBest regards,\n[Your name]`,
      `Objet : Une idée pour ${a.name}\n\nBonjour [Prénom],\n\nVotre volume a atteint ${tpv} le mois dernier. Au vu de la croissance de ${a.name}, ${nextName} pourrait être une prochaine étape utile.\n\nJe peux vous montrer son fonctionnement en 15 minutes. Seriez-vous disponible [créneau] ?\n\nBien cordialement,\n[Votre nom]`,
    ],
    win_back: [
      `Subject: Checking in from [company]\n\nHello [First name],\n\nIt has been a while since ${a.name} moved on from us${a.churn_reason ? `, and I know ${a.churn_reason === "Price" ? "cost was the deciding factor" : a.churn_reason === "Missing feature" ? "we were missing something you needed" : a.churn_reason === "Support experience" ? "our support let you down" : a.churn_reason === "Poor adoption" ? "the setup never really worked for you" : a.churn_reason === "Moved to competitor" ? "you chose another provider" : "the timing wasn't right"}` : ""}. Thank you for the time you were with us.\n\nI'd value 15 minutes to hear how payments are going now and share [what has changed]. No pressure either way. Would [time] work?\n\nBest regards,\n[Your name]`,
      `Objet : Des nouvelles de [entreprise]\n\nBonjour [Prénom],\n\nCela fait un moment que ${a.name} nous a quittés${a.churn_reason ? `, et je sais que ${a.churn_reason === "Price" ? "le coût a été décisif" : a.churn_reason === "Missing feature" ? "il vous manquait une fonctionnalité" : a.churn_reason === "Support experience" ? "notre support ne vous a pas donné satisfaction" : a.churn_reason === "Poor adoption" ? "la mise en place n'a jamais vraiment fonctionné pour vous" : a.churn_reason === "Moved to competitor" ? "vous avez choisi un autre prestataire" : "le moment n'était pas le bon"}` : ""}. Merci pour le temps passé avec nous.\n\nJ'aimerais échanger 15 minutes avec vous pour savoir où en sont vos paiements et vous présenter [ce qui a changé]. Sans engagement. Seriez-vous disponible [créneau] ?\n\nBien cordialement,\n[Votre nom]`,
    ],
  };
  return lines[situation][fr ? 1 : 0];
}

export function DraftDialog({ account, situation, reason, ...d }: DialogProps & { account: AccountView | null; situation?: Situation; reason?: string }) {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const draft = useServerFn(draftOutreach);
  const [sit, setSit] = useState<Situation>("check_in");
  const [lang, setLang] = useState<"FR" | "EN">("EN");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!d.open || !account) return;
    setSit(situation ?? (account.stage === "Churned" ? "win_back" : "check_in"));
    setLang(account.language === "FR" ? "FR" : "EN");
    setText("");
  }, [d.open, account, situation]);
  if (!account) return null;

  const generate = async () => {
    if (ws.isDemo) {
      setText(sampleDraft(account, sit, lang, f, ws.p.today, ws.p.goals.filter((g) => g.account_id === account.id && g.status === "Met").map((g) => g.goal)));
      return;
    }
    setBusy(true);
    try {
      const res = await draft({ data: { accountId: account.id, situation: sit, language: lang, ...(reason ? { reason } : {}) } });
      if (res.text) setText(res.text);
      else
        toast.error(
          res.error === "credits"
            ? t("Drafting is paused: the workspace is out of AI credits.", "La rédaction est en pause : l'espace n'a plus de crédits IA.")
            : res.error === "busy"
              ? t("The drafting service is busy. Try again in a minute.", "Le service de rédaction est occupé. Réessayez dans une minute.")
              : t("The draft could not be written. Try again.", "Le brouillon n'a pas pu être rédigé. Réessayez."),
        );
    } catch {
      toast.error(t("The draft could not be written. Try again.", "Le brouillon n'a pas pu être rédigé. Réessayez."));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("Draft copied.", "Brouillon copié."));
    } catch {
      toast.error(t("Copy failed. Select the text and copy it manually.", "La copie a échoué. Sélectionnez le texte et copiez-le."));
    }
  };

  return (
    <Modal
      {...d}
      wide
      title={t("Draft email", "Rédiger un e-mail")}
      description={`${account.name} · ${t("Vitals never sends emails. Copy the draft into your own mail.", "Vitals n'envoie jamais d'e-mails. Copiez le brouillon dans votre messagerie.")}`}
      footer={
        <>
          <Button variant="outline" onClick={generate} disabled={busy}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {busy ? t("Writing…", "Rédaction…") : text ? t("Write again", "Réécrire") : t("Write draft", "Rédiger le brouillon")}
          </Button>
          <Button onClick={copy} disabled={!text}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            {t("Copy draft", "Copier le brouillon")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Situation", "Situation")}>
            <Select value={sit} onChange={(e) => setSit(e.target.value as Situation)}>
              {SITUATIONS.filter((s) => (account.stage === "Churned") === (s === "win_back")).map((s) => <option key={s} value={s}>{labels.situation(t, s)}</option>)}
            </Select>
          </Field>
          <Field label={t("Email language", "Langue de l'e-mail")} hint={t("Defaults to the merchant's preferred language.", "Par défaut, la langue préférée du commerçant.")}>
            <Select value={lang} onChange={(e) => setLang(e.target.value === "FR" ? "FR" : "EN")}>
              <option value="EN">English</option>
              <option value="FR">Français</option>
            </Select>
          </Field>
        </div>
        {reason ? <p className="rounded-md bg-muted px-3 py-2 text-sm">{reason}</p> : null}
        {text ? (
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-band-amber/40 bg-band-amber-bg px-2.5 py-1 text-xs font-medium text-band-amber-fg">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {ws.isDemo
                ? t("Sample draft, review before sending. AI drafting is for signed-in members.", "Exemple de brouillon, à relire avant envoi. La rédaction par IA est réservée aux membres connectés.")
                : t("AI draft, review before sending", "Brouillon IA, à relire avant envoi")}
            </span>
            <Textarea aria-label={t("Draft", "Brouillon")} value={text} onChange={(e) => setText(e.target.value)} rows={12} className="text-sm leading-relaxed" />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("The draft uses only facts already in this account. Anything missing appears in [brackets].", "Le brouillon n'utilise que les données de ce compte. Tout élément manquant apparaît entre [crochets].")}
          </p>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Resolve and snooze alerts, one account or several ---------- */
export type AlertTarget = { account: AccountView; types: AlertType[] };

/** Bulk actions skip accounts the user cannot edit and say so, instead of failing the whole batch. */
function editableTargets(ws: ReturnType<typeof useWorkspace>, targets: AlertTarget[], t: (en: string, fr: string) => string) {
  if (!ws.guard()) return [];
  const ok = targets.filter((x) => ws.canEdit(x.account) && x.types.length);
  const skipped = targets.length - ok.length;
  if (skipped) toast.info(t(`${skipped} account${skipped > 1 ? "s" : ""} skipped: only the owner or the CS Lead can change them.`, `${skipped} compte${skipped > 1 ? "s" : ""} ignoré${skipped > 1 ? "s" : ""} : seul le CSM responsable du compte ou le responsable CS peut les modifier.`));
  return ok;
}

/**
 * Saves alert states and offers "Undo" for 8 seconds: rows that did not exist are deleted again,
 * the others get their previous status, snooze date and note back.
 */
async function saveAlertStates(ws: ReturnType<typeof useWorkspace>, rows: TablesInsert<"alert_states">[], message: string, t: (en: string, fr: string) => string) {
  const before = rows.map((r) => ({ key: r, prev: ws.p.alertStates.find((s) => s.account_id === r.account_id && s.type === r.type) ?? null }));
  const ok = await ws.save(supabase.from("alert_states").upsert(rows, { onConflict: "account_id,type" }));
  if (!ok) return false;
  toast.success(message, {
    duration: 8000,
    action: {
      label: t("Undo", "Annuler"),
      onClick: () => {
        const restore = before.filter((b) => b.prev).map((b) => {
          const pr = b.prev as NonNullable<typeof b.prev>;
          return { account_id: pr.account_id, type: pr.type, status: pr.status, snoozed_until: pr.snoozed_until, note: pr.note, updated_by: ws.userId, updated_at: new Date().toISOString() };
        });
        const fresh = before.filter((b) => !b.prev);
        const ops = [
          ...(restore.length ? [supabase.from("alert_states").upsert(restore, { onConflict: "account_id,type" })] : []),
          ...fresh.map((b) => supabase.from("alert_states").delete().eq("account_id", b.key.account_id).eq("type", b.key.type)),
        ];
        void ws.save(ops, t("Undone.", "Annulé."));
      },
    },
  });
  return true;
}

export function ResolveDialog({ targets, onDone, ...d }: DialogProps & { targets: AlertTarget[]; onDone?: () => void }) {
  const t = useT();
  const ws = useWorkspace();
  const [note, setNote] = useState("");
  useEffect(() => { if (d.open) setNote(""); }, [d.open]);
  if (targets.length === 0) return null;
  const count = targets.reduce((s, x) => s + x.types.length, 0);
  const resolve = async () => {
    const ok = editableTargets(ws, targets, t);
    if (!ok.length) return;
    const now = new Date().toISOString();
    const rows = ok.flatMap((x) => x.types.map((type) => ({ account_id: x.account.id, type, status: "resolved", snoozed_until: null, note: note.trim().slice(0, 1000), updated_by: ws.userId, updated_at: now })));
    if (await saveAlertStates(ws, rows, rows.length > 1 ? t(`${rows.length} alerts resolved.`, `${rows.length} alertes résolues.`) : t("Alert resolved.", "Alerte résolue."), t)) { onDone?.(); d.onOpenChange(false); }
  };
  const one = targets.length === 1 ? targets[0] : null;
  return (
    <Modal
      {...d}
      title={count > 1 ? t(`Resolve ${count} alerts`, `Résoudre ${count} alertes`) : t("Resolve alert", "Résoudre l'alerte")}
      description={one ? `${one.account.name} · ${one.types.map((x) => alertTitle(t, x)).join(", ")}` : t(`${targets.length} merchants: ${targets.slice(0, 4).map((x) => x.account.name).join(", ")}${targets.length > 4 ? "…" : ""}`, `${targets.length} commerçants : ${targets.slice(0, 4).map((x) => x.account.name).join(", ")}${targets.length > 4 ? "…" : ""}`)}
      footer={
        <>
          <Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
          <Button onClick={resolve}>{t("Resolve", "Résoudre")}</Button>
        </>
      }
    >
      <Field label={t("Note: what was done?", "Note : qu'avez-vous fait ?")} hint={targets.length > 1 ? t("The same note is saved on every alert.", "La même note est enregistrée sur chaque alerte.") : ""}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={1000} />
      </Field>
    </Modal>
  );
}

export async function snoozeAlerts(ws: ReturnType<typeof useWorkspace>, targets: AlertTarget[], until: string, t: (en: string, fr: string) => string) {
  const ok = editableTargets(ws, targets, t);
  if (!ok.length) return false;
  const now = new Date().toISOString();
  const rows = ok.flatMap((x) => x.types.map((type) => ({ account_id: x.account.id, type, status: "snoozed", snoozed_until: until, updated_by: ws.userId, updated_at: now })));
  return saveAlertStates(ws, rows, t(`Snoozed until ${makeFormat("en").date(until)}.`, `En pause jusqu'au ${makeFormat("fr").date(until)}.`), t);
}

/** `onDone` runs only after a successful save, so Cancel keeps the selection. */
export function SnoozeUntilDialog({ targets, onDone, ...d }: DialogProps & { targets: AlertTarget[]; onDone?: () => void }) {
  const t = useT();
  const ws = useWorkspace();
  const [date, setDate] = useState("");
  useEffect(() => { if (d.open) setDate(addDays(ws.p.today, 14)); }, [d.open, ws.p.today]);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date > ws.p.today;
  return (
    <Modal {...d} title={t("Snooze until a date", "Mettre en pause jusqu'à une date")} description={targets.map((x) => x.account.name).slice(0, 4).join(", ") + (targets.length > 4 ? "…" : "")}
      footer={<><Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button><Button disabled={!valid} onClick={async () => { if (await snoozeAlerts(ws, targets, date, t)) { onDone?.(); d.onOpenChange(false); } }}>{t("Snooze", "Mettre en pause")}</Button></>}>
      <Field label={t("Bring back on", "Réafficher le")}><Input type="date" value={date} min={addDays(ws.p.today, 1)} onChange={(e) => setDate(e.target.value)} /></Field>
    </Modal>
  );
}

/* ---------- Record a renewal outcome ---------- */
export function OutcomeDialog({ account, ...d }: DialogProps & { account: AccountView | null }) {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const [outcome, setOutcome] = useState<(typeof OUTCOMES)[number]>("Renewed");
  const [revenue, setRevenue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!d.open || !account) return;
    setOutcome("Renewed");
    setRevenue(String(account.annual_revenue));
    setReason("");
  }, [d.open, account]);
  if (!account) return null;
  const churn = outcome === "Churned";
  const newRevenue = churn ? 0 : Number(revenue);
  const amountOk = Number.isFinite(newRevenue) && newRevenue >= 0 && revenue.trim() !== "";
  const prev = account.annual_revenue;
  // The outcome must match the direction of the revenue change.
  const suggested = !amountOk ? null : newRevenue > prev ? "Expanded" : newRevenue < prev ? (newRevenue === 0 ? "Churned" : "Downgraded") : "Renewed";
  const mismatch = !churn && amountOk && suggested !== outcome;
  const valid = churn ? reason !== "" : amountOk && !mismatch;

  const submit = async () => {
    if (!ws.guard(account) || !valid) return;
    setBusy(true);
    const next = nextRenewal(account.renewal_date, ws.p.today);
    const ok = await ws.save(
      [
        supabase.from("renewal_outcomes").insert({ account_id: account.id, renewal_date: account.renewal_date, outcome, previous_revenue: account.annual_revenue, new_revenue: newRevenue, churn_reason: churn ? reason : null, recorded_on: ws.p.today, recorded_by: ws.userId }),
        churn
          ? supabase.from("accounts").update({ stage: "Churned", churn_reason: reason, churned_on: ws.p.today }).eq("id", account.id)
          : supabase.from("accounts").update({ annual_revenue: newRevenue, renewal_date: next }).eq("id", account.id),
      ],
      t("Renewal recorded.", "Renouvellement enregistré."),
    );
    setBusy(false);
    if (ok) d.onOpenChange(false);
  };

  return (
    <Modal
      {...d}
      title={t("Record renewal outcome", "Enregistrer le résultat du renouvellement")}
      description={`${account.name} · ${t("renews", "renouvellement le")} ${f.date(account.renewal_date)} · ${f.eur(account.annual_revenue)}`}
      footer={
        <>
          <Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
          <Button onClick={submit} disabled={busy || !valid}>{t("Save outcome", "Enregistrer")}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t("Outcome", "Résultat")}>
          <Select value={outcome} onChange={(e) => setOutcome(e.target.value as (typeof OUTCOMES)[number])}>
            {OUTCOMES.map((o) => <option key={o} value={o}>{labels.outcome(t, o)}</option>)}
          </Select>
        </Field>
        {churn ? (
          <Field label={t("Churn reason (required)", "Motif de la perte (obligatoire)")}>
            <Select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">{t("Choose a reason", "Choisir un motif")}</option>
              {CHURN_REASONS.map((r) => <option key={r} value={r}>{labels.reason(t, r)}</option>)}
            </Select>
          </Field>
        ) : (
          <>
            <Field label={t("New annual revenue (EUR)", "Nouveau revenu annuel (EUR)")} hint={t(`Before: ${f.eur(prev)}`, `Avant : ${f.eur(prev)}`)}>
              <Input type="number" inputMode="decimal" min={0} value={revenue} onChange={(e) => setRevenue(e.target.value)} className="tabular-nums" />
            </Field>
            {mismatch && suggested ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-band-amber-bg px-3 py-2 text-sm text-band-amber-fg">
                <span>{t(`${f.eur(newRevenue)} vs ${f.eur(prev)} before: this is "${labels.outcome(t, suggested)}", not "${labels.outcome(t, outcome)}".`, `${f.eur(newRevenue)} contre ${f.eur(prev)} avant : c'est « ${labels.outcome(t, suggested)} », pas « ${labels.outcome(t, outcome)} ».`)}</span>
                <Button size="sm" variant="outline" onClick={() => setOutcome(suggested as (typeof OUTCOMES)[number])}>{t(`Use ${labels.outcome(t, suggested)}`, `Choisir ${labels.outcome(t, suggested)}`)}</Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Add or edit an account ---------- */
export function AccountDialog({ account, ...d }: DialogProps & { account: AccountView | null }) {
  const t = useT();
  const ws = useWorkspace();
  const blank = { name: "", sector: "retail", segment: "SMB", country: "FR", language: "EN", plan: "Starter", annual_revenue: "0", contract_start: ws.p.today, renewal_date: addYears(ws.p.today, 1), owner_id: ws.userId ?? "", stage: "Onboarding", parent_id: "" };
  const [v, setV] = useState(blank);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!d.open) return;
    setV(
      account
        ? { name: account.name, sector: account.sector, segment: account.segment, country: account.country, language: account.language, plan: account.plan, annual_revenue: String(account.annual_revenue), contract_start: account.contract_start ?? "", renewal_date: account.renewal_date ?? "", owner_id: account.owner_id ?? "", stage: account.stage, parent_id: account.parent_id ?? "" }
        : blank,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.open, account]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  const [handover, setHandover] = useState("");
  const hasLocations = !!account && ws.p.accounts.some((x) => x.parent_id === account.id);
  useEffect(() => { if (d.open) setHandover(""); }, [d.open]);
  const ownerChanged = !!account && ws.isLead && (v.owner_id || null) !== (account.owner_id ?? null);
  const valid = v.name.trim().length > 0 && v.name.length <= 120 && Number(v.annual_revenue) >= 0;

  const submit = async () => {
    if (!valid || !ws.guard(account ?? undefined)) return;
    setBusy(true);
    const row = {
      name: v.name.trim(), sector: v.sector, mcc: SECTOR_MCC[v.sector] ?? null, segment: v.segment, country: v.country, language: v.language, plan: v.plan,
      annual_revenue: Number(v.annual_revenue) || 0, contract_start: v.contract_start || null, renewal_date: v.renewal_date || null,
      owner_id: ws.isLead ? v.owner_id || null : ws.userId, stage: v.stage, parent_id: v.parent_id || null,
    };
    const note = ownerChanged ? handoverText(t, ws.p.members, account?.owner_id ?? null, v.owner_id || null, handover) : null;
    const ok = account
      ? await ws.save(
          [supabase.from("accounts").update(row).eq("id", account.id), ...(note ? [supabase.from("activities").insert({ account_id: account.id, type: "note", summary: note, author_id: ws.userId, occurred_on: ws.p.today })] : [])],
          t("Account saved.", "Compte enregistré."),
        )
      : await ws.save(supabase.from("accounts").insert(row), t("Account added.", "Compte ajouté."));
    setBusy(false);
    if (ok) d.onOpenChange(false);
  };

  return (
    <Modal
      {...d}
      wide
      title={account ? t("Edit account", "Modifier le compte") : t("Add account", "Ajouter un compte")}
      footer={
        <>
          <Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
          <Button onClick={submit} disabled={busy || !valid}>{t("Save account", "Enregistrer")}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Merchant name", "Nom du commerçant")} className="sm:col-span-2"><Input value={v.name} onChange={set("name")} maxLength={120} /></Field>
        <Field label={t("Sector", "Secteur")}>
          <Select value={v.sector} onChange={set("sector")}>{SECTORS.map((s) => <option key={s} value={s}>{labels.sector(t, s)} (MCC {SECTOR_MCC[s]})</option>)}</Select>
        </Field>
        <Field label={t("Segment", "Segment")}>
          <Select value={v.segment} onChange={set("segment")}>{SEGMENTS.map((s) => <option key={s} value={s}>{labels.segment(t, s)}</option>)}</Select>
        </Field>
        <Field label={t("Country", "Pays")}>
          <Select value={v.country} onChange={set("country")}>{COUNTRIES.map((c) => <option key={c} value={c}>{labels.country(t, c)}</option>)}</Select>
        </Field>
        <Field label={t("Preferred language", "Langue préférée")}>
          <Select value={v.language} onChange={set("language")}><option value="EN">English</option><option value="FR">Français</option></Select>
        </Field>
        <Field label={t("Pricing plan", "Offre tarifaire")}>
          <Select value={v.plan} onChange={set("plan")}>{PLANS.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
        </Field>
        <Field label={t("Annual revenue (EUR)", "Revenu annuel (EUR)")}><Input type="number" inputMode="decimal" min={0} value={v.annual_revenue} onChange={set("annual_revenue")} className="tabular-nums" /></Field>
        <Field label={t("Contract start", "Début du contrat")}><Input type="date" value={v.contract_start} onChange={set("contract_start")} /></Field>
        <Field label={t("Renewal date", "Date de renouvellement")}><Input type="date" value={v.renewal_date} onChange={set("renewal_date")} /></Field>
        <Field label={t("Lifecycle stage", "Étape du cycle de vie")}>
          <Select value={v.stage} onChange={set("stage")}>{STAGES.filter((s) => s !== "Churned" || account?.stage === "Churned").map((s) => <option key={s} value={s}>{labels.stage(t, s)}</option>)}</Select>
        </Field>
        <Field label={t("Owner CSM", "CSM responsable")} {...(ws.isLead ? {} : { hint: t("Only the CS Lead can reassign accounts.", "Seul le responsable CS peut réattribuer un compte.") })}>
          <Select value={ws.isLead ? v.owner_id : (ws.userId ?? "")} onChange={set("owner_id")} disabled={!ws.isLead}>
            <option value="">{t("No owner", "Sans responsable")}</option>
            {ws.p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
        </Field>
        <Field label={t("Part of a group", "Fait partie d'un groupe")} hint={hasLocations ? t("This account is a group with its own locations.", "Ce compte est un groupe avec ses propres sites.") : t("For chains and franchises: pick the group account.", "Pour les chaînes et franchises : choisissez le compte du groupe.")}>
          <Select value={v.parent_id} onChange={set("parent_id")} disabled={hasLocations}>
            <option value="">{t("No group (stands alone)", "Aucun groupe (indépendant)")}</option>
            {parentChoices(account?.id ?? null, ws.p.accounts).map((id) => <option key={id} value={id}>{ws.p.accounts.find((x) => x.id === id)?.name}</option>)}
          </Select>
        </Field>
        {ownerChanged ? (
          <Field label={t("Handover note for the new owner", "Note de passation pour le nouveau responsable")} hint={t("Saved as a note on the account, with who handed over to whom.", "Enregistrée comme note sur le compte, en précisant qui l'a transmis à qui.")} className="sm:col-span-2">
            <Textarea rows={3} maxLength={1500} value={handover} onChange={(e) => setHandover(e.target.value)} placeholder={t("Open issues, promises made, who to call first…", "Sujets en cours, engagements pris, qui appeler en premier…")} />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

/* ---------- Add or edit a task (with or without a playbook) ---------- */

export function TaskDialog({ account, task, ...d }: DialogProps & { account: AccountView | null; task: Task | null }) {
  const t = useT();
  const ws = useWorkspace();
  const { p } = ws;
  const editable = p.active.filter((a) => ws.canEdit(a));
  const [v, setV] = useState({ accountId: "", title: "", due: p.today, owner: "" });
  useEffect(() => {
    if (!d.open) return;
    const accId = task?.account_id ?? account?.id ?? "";
    const acc = p.accounts.find((a) => a.id === accId);
    setV({
      accountId: accId,
      title: task?.title ?? "",
      due: task?.due_date ?? addDays(p.today, 3),
      owner: task?.owner_id ?? (ws.isLead ? acc?.owner_id ?? ws.userId ?? "" : ws.userId ?? ""),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.open, task, account]);
  const acc = p.accounts.find((a) => a.id === v.accountId) ?? null;
  const valid = !!acc && v.title.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(v.due);
  const adHoc = !task || task.run_id === null;
  const save = async () => {
    if (!valid || !acc || !ws.guard(acc)) return;
    const fields = { title: v.title.trim().slice(0, 200), due_date: v.due, owner_id: v.owner || null };
    const ok = task
      ? await ws.save(
          // A playbook task keeps its French title only while its English title is unchanged.
          supabase.from("tasks").update(task.title === fields.title ? fields : { ...fields, title_fr: null }).eq("id", task.id),
          t("Task saved.", "Tâche enregistrée."),
        )
      : await ws.save(supabase.from("tasks").insert({ ...fields, account_id: acc.id, run_id: null }), t("Task added.", "Tâche ajoutée."));
    if (ok) d.onOpenChange(false);
  };
  const remove = async () => {
    if (!task || !acc || !ws.guard(acc)) return;
    if (await ws.save(supabase.from("tasks").delete().eq("id", task.id), t("Task removed.", "Tâche supprimée."))) d.onOpenChange(false);
  };
  return (
    <Modal
      {...d}
      title={task ? t("Edit task", "Modifier la tâche") : t("Add task", "Ajouter une tâche")}
      description={acc?.name ?? ""}
      footer={
        <>
          {task && adHoc ? <Button variant="outline" onClick={remove}>{t("Remove", "Supprimer")}</Button> : null}
          <Button variant="outline" onClick={() => d.onOpenChange(false)}>{t("Cancel", "Annuler")}</Button>
          <Button onClick={save} disabled={!valid}>{t("Save task", "Enregistrer la tâche")}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {!task && !account ? (
          <Field label={t("Merchant", "Commerçant")}>
            <Select value={v.accountId} onChange={(e) => setV((x) => ({ ...x, accountId: e.target.value, owner: ws.isLead ? p.accounts.find((a) => a.id === e.target.value)?.owner_id ?? x.owner : x.owner }))}>
              <option value="">{t("Choose a merchant", "Choisir un commerçant")}</option>
              {editable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        ) : null}
        <Field label={t("Task", "Tâche")}><Input value={v.title} maxLength={200} onChange={(e) => setV((x) => ({ ...x, title: e.target.value }))} placeholder={t("e.g. Send the fee comparison", "ex. Envoyer la comparaison des frais")} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Due date", "Échéance")}><Input type="date" value={v.due} onChange={(e) => setV((x) => ({ ...x, due: e.target.value }))} /></Field>
          <Field label={t("Owner", "Responsable")} hint={ws.isLead ? "" : t("Only the CS Lead can reassign tasks.", "Seul le responsable CS peut réattribuer une tâche.")}>
            <Select value={v.owner} disabled={!ws.isLead} onChange={(e) => setV((x) => ({ ...x, owner: e.target.value }))}>
              <option value="">{t("No owner", "Sans responsable")}</option>
              {p.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </Select>
          </Field>
        </div>
        {task && !adHoc ? <p className="text-xs text-muted-foreground">{t("This task belongs to a playbook. Cancel the playbook to remove its open tasks.", "Cette tâche appartient à un plan d'action. Annulez le plan d'action pour retirer ses tâches ouvertes.")}</p> : null}
      </div>
    </Modal>
  );
}

/** Cancels a playbook: keeps finished tasks as history, removes the open ones. */
export async function cancelRun(ws: ReturnType<typeof useWorkspace>, account: AccountView, runId: string, ok: string) {
  if (!ws.guard(account)) return false;
  return ws.save(
    [
      supabase.from("playbook_runs").update({ status: "cancelled" }).eq("id", runId),
      supabase.from("tasks").delete().eq("run_id", runId).is("done_at", null),
    ],
    ok,
  );
}
