import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, History, LogOut, Pencil, Plus, ShieldCheck, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { stepsOf, templateName } from "@/components/dialogs";
import { PageHeader } from "@/components/bits";
import { Field, Select } from "@/components/fields";
import { InstallButton } from "@/components/InstallButton";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/access.functions";
import { download, parseCsv, toCsv } from "@/lib/csv";
import { IMPORT_COLUMNS, IMPORT_EXAMPLES, accountFromCsv, accountUpdateFromCsv, contactFromCsv, lastPerKey, productFromCsv } from "@/lib/imports";
import type { Step, Template } from "@/lib/derive";
import type { ExpansionRules, Weights } from "@/lib/health";
import { labels, useLang, useT } from "@/lib/i18n";
import { refreshScores } from "@/lib/scores.functions";
import { useWorkspace } from "@/lib/workspace";
import { AutomationsSection } from "@/components/AutomationsSection";
import { TargetsSection } from "@/components/TargetsSection";
import { rulesJson } from "@/lib/targets";
import { DigestPreview } from "@/components/DigestPreview";

export const Route = createFileRoute("/$mode/settings")({
  head: () => ({ meta: [{ title: "Settings — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: SettingsPage,
});

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-lg border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const WEIGHT_KEYS: (keyof Weights)[] = ["tpv", "adoption", "support", "engagement", "billing"];
type Json = NonNullable<import("@/integrations/supabase/types").Json>;

function SettingsPage() {
  const t = useT();
  const { lang, setLang, theme, setTheme } = useLang();
  const ws = useWorkspace();
  const { mode, p } = ws;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const removeMe = useServerFn(deleteMyAccount);
  const refresh = useServerFn(refreshScores);
  const readOnly = !ws.isLead;

  const [weights, setWeights] = useState<Weights>(p.weights);
  const [rules, setRules] = useState<ExpansionRules>(p.rules);
  useEffect(() => { setWeights(p.weights); setRules(p.rules); }, [p.weights, p.rules]);
  const sum = WEIGHT_KEYS.reduce((s, k) => s + (Number(weights[k]) || 0), 0);
  const weightLabel: Record<keyof Weights, string> = {
    tpv: t("TPV trend", "Tendance du TPV"), adoption: t("Product adoption", "Adoption des produits"), support: t("Support and complaints", "Support et réclamations"),
    engagement: t("Engagement (logins and contact)", "Engagement (connexions et contact)"), billing: t("Billing and chargebacks", "Facturation et impayés"),
  };
  const leadOnly = () => {
    if (ws.isDemo) return ws.guard();
    if (!ws.isLead) { toast.info(t("Only the CS Lead can change this.", "Seul le responsable CS peut modifier ceci.")); return false; }
    return true;
  };
  const saveWeights = async () => {
    if (!leadOnly()) return;
    if (sum !== 100) return void toast.error(t("Weights must add up to 100%.", "Les pondérations doivent totaliser 100 %."));
    const ok = await ws.save(supabase.from("settings").update({ health_weights: weights as unknown as Json }).eq("workspace_id", ws.wsId), t("Health model saved. Scores are recalculated.", "Modèle de santé enregistré. Les scores sont recalculés."));
    if (ok) void refresh().catch(() => {});
  };
  const saveRules = async () => {
    if (!leadOnly()) return;
    await ws.save(supabase.from("settings").update({ expansion_rules: rulesJson(p, { rules }) as unknown as Json }).eq("workspace_id", ws.wsId), t("Expansion rules saved.", "Règles de développement enregistrées."));
  };

  /* ----- templates ----- */
  const [editing, setEditing] = useState<{ tpl: Template | null; name: string; description: string; steps: (Step & { was?: Step })[] } | null>(null);
  const openTemplate = (tpl: Template | null) => {
    if (!leadOnly()) return;
    setEditing({
      tpl,
      name: tpl ? templateName(t, tpl) : "",
      description: tpl ? t(tpl.description, tpl.description_fr || tpl.description) : "",
      steps: tpl ? stepsOf(tpl).map((s) => ({ ...s, title: t(s.title, s.title_fr || s.title), was: s })) : [{ title: "", offset: 0, anchor: "start" }],
    });
  };
  const saveTemplate = async () => {
    if (!editing || !leadOnly()) return;
    // Edits apply to the language in use; each task carries its original, so the other language follows it when tasks are added or removed.
    const steps = editing.steps.filter((s) => s.title.trim()).map((s): Step => {
      const prev = s.was;
      const title = s.title.trim().slice(0, 160);
      const base = { offset: Math.round(Number(s.offset) || 0), anchor: s.anchor };
      return lang === "fr" ? { ...base, title: prev?.title ?? title, title_fr: title } : { ...base, title, ...(prev?.title_fr ? { title_fr: prev.title_fr } : {}) };
    });
    if (!editing.name.trim() || steps.length === 0) return void toast.error(t("Add a name and at least one task.", "Ajoutez un nom et au moins une tâche."));
    const name = editing.name.trim().slice(0, 120);
    const description = editing.description.trim().slice(0, 300);
    const row = lang === "fr"
      ? { name: editing.tpl?.name ?? name, name_fr: name, description: editing.tpl?.description ?? description, description_fr: description, steps: steps as unknown as Json }
      : { name, description, steps: steps as unknown as Json };
    const ok = editing.tpl
      ? await ws.save(supabase.from("playbook_templates").update(row).eq("id", editing.tpl.id), t("Template saved.", "Modèle enregistré."))
      : await ws.save(supabase.from("playbook_templates").insert({ ...row, key: "custom" }), t("Template added.", "Modèle ajouté."));
    if (ok) setEditing(null);
  };

  /* ----- import ----- */
  const [kind, setKind] = useState("accounts");
  const IMPORTS: Record<string, { label: string; columns: string; example?: string }> = {
    accounts: { label: t("Accounts (create or update)", "Comptes (créer ou mettre à jour)"), columns: IMPORT_COLUMNS.accounts, example: IMPORT_EXAMPLES.accounts },
    products: { label: t("Products held", "Produits souscrits"), columns: IMPORT_COLUMNS.products, example: IMPORT_EXAMPLES.products },
    contacts: { label: t("Contacts", "Contacts"), columns: IMPORT_COLUMNS.contacts, example: IMPORT_EXAMPLES.contacts },
    tpv: { label: t("Monthly TPV", "TPV mensuel"), columns: "account,month,tpv" },
    engagement: { label: t("Logins and contact", "Connexions et contact"), columns: "account,logins_per_week,last_login,last_contact" },
    support: { label: t("Support tickets and complaints", "Tickets et réclamations"), columns: "account,tickets_opened,tickets_escalated,complaints" },
    satisfaction: { label: "CSAT / NPS", columns: "account,csat,nps" },
    billing: { label: t("Billing and chargebacks", "Facturation et impayés"), columns: "account,billing_status,chargeback_rate" },
  };
  const onFile = async (file: File | undefined) => {
    if (!file || !ws.guard()) return;
    if (file.size > 2_000_000) return void toast.error(t("That file is too large (2 MB at most).", "Ce fichier est trop volumineux (2 Mo au plus)."));
    const rows = parseCsv(await file.text());
    const byName = new Map(p.accounts.map((a) => [a.name.trim().toLowerCase(), a]));
    if (kind === "accounts" || kind === "products" || kind === "contacts") return void importRecords(kind, rows, byName);
    let skipped = 0;
    const n = (x: string | undefined) => (x !== undefined && x !== "" && Number.isFinite(Number(x.replace(",", "."))) ? Number(x.replace(",", ".")) : undefined);
    const date = (x: string | undefined) => (x && /^\d{4}-\d{2}(-\d{2})?$/.test(x) ? (x.length === 7 ? `${x}-01` : x) : undefined);
    const tpvAll: { account_id: string; month: string; tpv: number }[] = [];
    const signalRows = new Map<string, Record<string, string | number | boolean>>();
    for (const r of rows) {
      const acc = byName.get((r["account"] ?? "").trim().toLowerCase());
      if (!acc || !ws.canEdit(acc)) { skipped++; continue; }
      if (kind === "tpv") {
        const month = date(r["month"]); const tpv = n(r["tpv"]);
        if (!month || tpv === undefined || tpv < 0) { skipped++; continue; }
        tpvAll.push({ account_id: acc.id, month: month.slice(0, 7) + "-01", tpv });
        continue;
      }
      const row: Record<string, string | number | boolean> = { account_id: acc.id, as_of: p.today };
      const put = (k: string, v: string | number | undefined) => { if (v !== undefined) row[k] = v; };
      if (kind === "engagement") { put("logins_per_week", n(r["logins_per_week"])); put("last_login", date(r["last_login"])); put("last_contact", date(r["last_contact"])); }
      if (kind === "support") { put("tickets_opened", n(r["tickets_opened"])); put("tickets_escalated", n(r["tickets_escalated"])); put("complaints", n(r["complaints"])); }
      if (kind === "satisfaction") { put("csat", n(r["csat"])); put("nps", n(r["nps"])); }
      if (kind === "billing") { const b = (r["billing_status"] ?? "").toLowerCase(); put("billing_status", b === "overdue" ? "Overdue" : b === "paid" ? "Paid" : undefined); put("chargeback_rate", n(r["chargeback_rate"])); }
      if (Object.keys(row).length <= 2) { skipped++; continue; }
      signalRows.set(acc.id, row);
    }
    const tpvRows = lastPerKey(tpvAll, (r) => `${r.account_id}|${r.month}`);
    const count = kind === "tpv" ? tpvRows.length : signalRows.size;
    if (count === 0) return void toast.error(t(`Nothing to import. Expected columns: ${IMPORTS[kind]?.columns ?? ""}. Account names must match exactly.`, `Rien à importer. Colonnes attendues : ${IMPORTS[kind]?.columns ?? ""}. Les noms de compte doivent correspondre exactement.`));
    const ok = kind === "tpv"
      ? await ws.save(supabase.from("tpv_monthly").upsert(tpvRows, { onConflict: "account_id,month" }))
      // Each signal file only carries its own columns; the other signals keep their values.
      : await ws.save([...signalRows.values()].map((row) => supabase.from("signals").upsert(row as never, { onConflict: "account_id" })));
    if (ok) {
      toast.success(t(`${count} rows imported${skipped ? `, ${skipped} skipped` : ""}.`, `${count} lignes importées${skipped ? `, ${skipped} ignorées` : ""}.`));
      void refresh().catch(() => {});
    }
  };

  const importRecords = async (k: "accounts" | "products" | "contacts", rows: Record<string, string>[], byName: Map<string, (typeof p.accounts)[number]>) => {
    let skipped = 0;
    const done = (count: number) => {
      if (count === 0) return void toast.error(t(`Nothing to import. Expected columns: ${IMPORTS[k]?.columns ?? ""}.`, `Rien à importer. Colonnes attendues : ${IMPORTS[k]?.columns ?? ""}.`));
      toast.success(t(`${count} rows imported${skipped ? `, ${skipped} skipped` : ""}.`, `${count} lignes importées${skipped ? `, ${skipped} ignorées` : ""}.`));
      void refresh().catch(() => {});
    };
    if (k === "accounts") {
      const memberByEmail = new Map(p.members.map((m) => [(m.email ?? "").toLowerCase(), m.id]));
      const inserts: Record<string, unknown>[] = [];
      const updates: PromiseLike<{ error: { message: string } | null }>[] = [];
      const seen = new Set<string>();
      for (const r of rows) {
        const a = accountFromCsv(r);
        if (!a || seen.has(a.name.toLowerCase())) { skipped++; continue; }
        seen.add(a.name.toLowerCase());
        const { owner_email, ...fields } = a;
        const owner = ws.isLead ? (memberByEmail.get(owner_email) ?? null) : ws.userId;
        const existing = byName.get(a.name.toLowerCase());
        if (existing) {
          if (!ws.canEdit(existing) || existing.stage === "Churned") { skipped++; continue; }
          // Empty columns keep the account's current values, and an unknown owner_email never unassigns it.
          const change = { ...accountUpdateFromCsv(r), ...(ws.isLead && owner_email && owner ? { owner_id: owner } : {}) };
          if (!Object.keys(change).length) { skipped++; continue; }
          updates.push(supabase.from("accounts").update(change).eq("id", existing.id));
        } else inserts.push({ ...fields, owner_id: owner });
      }
      if (!inserts.length && !updates.length) return done(0);
      const ops = [...updates];
      if (inserts.length) ops.push(supabase.from("accounts").insert(inserts as never));
      if (await ws.save(ops)) done(inserts.length + updates.length);
      return;
    }
    if (k === "products") {
      const list: { account_id: string; product: string }[] = [];
      for (const r of rows) {
        const x = productFromCsv(r);
        const acc = x ? byName.get(x.account.toLowerCase()) : undefined;
        if (!x || !acc || !ws.canEdit(acc)) { skipped++; continue; }
        const { account: _a, ...fields } = x;
        list.push({ ...fields, account_id: acc.id });
      }
      const out = lastPerKey(list, (r) => `${r.account_id}|${r.product}`);
      if (!out.length) return done(0);
      if (await ws.save(supabase.from("account_products").upsert(out as never, { onConflict: "account_id,product" }))) done(out.length);
      return;
    }
    const existing = await supabase.from("contacts").select("account_id, name").eq("workspace_id", ws.wsId).limit(20000);
    if (existing.error) return void toast.error(t("The import could not be prepared. Try again.", "L'import n'a pas pu être préparé. Réessayez."));
    const known = new Set((existing.data ?? []).map((c) => `${c.account_id}|${c.name.toLowerCase()}`));
    const out: Record<string, unknown>[] = [];
    for (const r of rows) {
      const x = contactFromCsv(r);
      const acc = x ? byName.get(x.account.toLowerCase()) : undefined;
      // Contacts are matched by account and name, so importing the same file twice adds nothing.
      if (!x || !acc || !ws.canEdit(acc) || known.has(`${acc.id}|${x.name.toLowerCase()}`)) { skipped++; continue; }
      known.add(`${acc.id}|${x.name.toLowerCase()}`);
      const { account: _a, ...fields } = x;
      out.push({ ...fields, account_id: acc.id });
    }
    if (!out.length) return done(0);
    if (await ws.save(supabase.from("contacts").insert(out as never))) done(out.length);
  };
  const downloadTemplate = () => {
    const spec = IMPORTS[kind];
    if (spec) download(`vitals-import-${kind}.csv`, spec.columns + "\n" + (spec.example ?? ""));
  };

  /* ----- privacy ----- */
  const exportAll = async () => {
    const [contacts, activities, signalHistory] = await Promise.all([
      supabase.from("contacts").select("*").eq("workspace_id", ws.wsId).limit(10000),
      supabase.from("activities").select("*").eq("workspace_id", ws.wsId).limit(10000),
      supabase.from("signal_history").select("*").eq("workspace_id", ws.wsId).limit(20000),
    ]);
    if (contacts.error || activities.error || signalHistory.error) return void toast.error(t("The export could not be prepared. Try again.", "L'export n'a pas pu être préparé. Réessayez."));
    const bare = p.accounts.map(({ owner: _o, products: _p, tpv: _t, signals: _s, health, alerts: _a, expansions: _e, ...rest }) => ({ ...rest, health_score: health?.score ?? null, health_band: health?.band ?? null }));
    download("vitals-export.json", JSON.stringify({ exported_on: p.today, accounts: bare, products: p.products, tpv_monthly: p.tpv, signals: p.signals, signal_history: signalHistory.data, contacts: contacts.data, activities: activities.data, alert_states: p.alertStates, playbook_templates: p.templates, playbook_runs: p.runs, tasks: p.tasks, renewal_outcomes: p.outcomes, success_goals: p.goals, members: p.members }, null, 2), "application/json");
    download("vitals-export-accounts.csv", toCsv(bare.map((a) => ({ ...a }))));
    download("vitals-export-contacts.csv", toCsv((contacts.data ?? []).map((c) => ({ ...c }))));
    toast.success(t("Export downloaded: one JSON file and two CSV files.", "Export téléchargé : un fichier JSON et deux fichiers CSV."));
  };
  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/", replace: true });
  };
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteAccount = async () => {
    try {
      const res = await removeMe();
      if (!res.ok) return void toast.error(t("Your account could not be deleted. Try again.", "Votre compte n'a pas pu être supprimé. Réessayez."));
      toast.success(t("Your account has been deleted.", "Votre compte a été supprimé."));
      await signOut();
    } catch {
      toast.error(t("Your account could not be deleted. Try again.", "Votre compte n'a pas pu être supprimé. Réessayez."));
    }
  };

  return (
    <>
      <PageHeader title={t("Settings", "Paramètres")} {...(ws.role ? { subtitle: `${t("Your role:", "Votre rôle :")} ${labels.role(t, ws.role)}` } : {})} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={t("Language and display", "Langue et affichage")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Interface language", "Langue de l'interface")}>
              <Select value={lang} onChange={(e) => setLang(e.target.value === "fr" ? "fr" : "en")}><option value="en">English</option><option value="fr">Français</option></Select>
            </Field>
            <Field label={t("Theme", "Thème")}>
              <Select value={theme} onChange={(e) => setTheme(e.target.value === "dark" ? "dark" : e.target.value === "light" ? "light" : "system")}>
                <option value="system">{t("Same as this device", "Identique à l'appareil")}</option>
                <option value="light">{t("Light", "Clair")}</option>
                <option value="dark">{t("Dark", "Sombre")}</option>
              </Select>
            </Field>
          </div>
        </Section>

        <Section title={t("Download the app", "Télécharger l'application")} note={t("Install Vitals on your phone or computer and open it like any other app.", "Installez Vitals sur votre téléphone ou votre ordinateur et ouvrez-le comme une application.")}>
          <InstallButton variant="default" className="min-h-12 w-full sm:w-auto" />
          <p className="mt-2 text-xs text-muted-foreground">{t("The button disappears once Vitals runs as an installed app.", "Le bouton disparaît une fois Vitals installé comme application.")}</p>
        </Section>

        <Section title={t("Health model", "Modèle de santé")} note={t("Weights of each part of the 0–100 score. Green 70–100, amber 40–69, red 0–39.", "Pondération de chaque partie du score de 0 à 100. Vert 70–100, orange 40–69, rouge 0–39.")}>
          <div className="space-y-3">
            {WEIGHT_KEYS.map((k) => (
              <label key={k} className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3 text-sm">
                <span>{weightLabel[k]}</span>
                <span className="flex items-center gap-1"><Input type="number" min={0} max={100} inputMode="numeric" value={weights[k]} disabled={readOnly} onChange={(e) => setWeights((w) => ({ ...w, [k]: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))) }))} className="text-right tabular-nums" />%</span>
              </label>
            ))}
            <div className={`flex justify-between border-t pt-3 text-sm font-medium tabular-nums ${sum === 100 ? "" : "text-band-red-fg"}`}><span>{t("Total", "Total")}</span><span>{t(`${sum}%`, `${sum} %`)}{sum === 100 ? "" : ` · ${t("must be 100%", "doit être égal à 100 %")}`}</span></div>
            <Button onClick={saveWeights} disabled={readOnly && !ws.isDemo}>{t("Save health model", "Enregistrer le modèle")}</Button>
            {readOnly && !ws.isDemo ? <p className="text-xs text-muted-foreground">{t("Only the CS Lead can change the health model.", "Seul le responsable CS peut modifier le modèle de santé.")}</p> : null}
          </div>
        </Section>

        <Section title={t("Expansion rules", "Règles de développement")} note={t("Applied to green and amber accounts.", "Appliquées aux comptes verts et orange.")}>
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div>
                <div className="font-medium">{t("Card reader without online checkout", "Terminal sans paiement en ligne")}</div>
                <label className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">{t("Card-reader TPV above", "TPV sur terminal supérieur à")}<Input type="number" min={0} step={500} inputMode="numeric" disabled={readOnly} value={rules.reader_no_checkout.min_reader_tpv} onChange={(e) => setRules((r) => ({ ...r, reader_no_checkout: { ...r.reader_no_checkout, min_reader_tpv: Math.max(0, Number(e.target.value) || 0) } }))} className="w-28 text-right tabular-nums" />{t("€ / month", "€ / mois")}</label>
              </div>
              <Switch aria-label={t("Enable rule", "Activer la règle")} disabled={readOnly} checked={rules.reader_no_checkout.enabled} onCheckedChange={(c) => setRules((r) => ({ ...r, reader_no_checkout: { ...r.reader_no_checkout, enabled: c } }))} />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-t pt-4">
              <div><div className="font-medium">{t("Online checkout without invoicing", "Paiement en ligne sans facturation")}</div><p className="mt-1 text-muted-foreground">{t("B2B sectors only: trades and professional services.", "Secteurs B2B uniquement : artisans et services professionnels.")}</p></div>
              <Switch aria-label={t("Enable rule", "Activer la règle")} disabled={readOnly} checked={rules.checkout_no_invoicing.enabled} onCheckedChange={(c) => setRules((r) => ({ ...r, checkout_no_invoicing: { enabled: c } }))} />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-t pt-4">
              <div>
                <div className="font-medium">{t("Growing on the entry plan", "En croissance avec l'offre d'entrée")}</div>
                <label className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">{t("TPV up at least", "TPV en hausse d'au moins")}<Input type="number" min={0} max={500} inputMode="numeric" disabled={readOnly} value={rules.growth_entry_plan.min_growth_pct} onChange={(e) => setRules((r) => ({ ...r, growth_entry_plan: { ...r.growth_entry_plan, min_growth_pct: Math.max(0, Number(e.target.value) || 0) } }))} className="w-20 text-right tabular-nums" />{t("% over 3 months", "% sur 3 mois")}</label>
              </div>
              <Switch aria-label={t("Enable rule", "Activer la règle")} disabled={readOnly} checked={rules.growth_entry_plan.enabled} onCheckedChange={(c) => setRules((r) => ({ ...r, growth_entry_plan: { ...r.growth_entry_plan, enabled: c } }))} />
            </div>
            <Button onClick={saveRules} disabled={readOnly && !ws.isDemo}>{t("Save expansion rules", "Enregistrer les règles")}</Button>
          </div>
        </Section>

        <Section title={t("Team targets", "Objectifs d'équipe")} note={t("Shown on Dashboards against the actual figures, for the team and per CSM.", "Affichés dans les tableaux de bord face aux chiffres réels, pour l'équipe et par CSM.")}>
          <TargetsSection />
        </Section>
        <Section title={t("Automations", "Automatisations")} note={t("Start the right playbook on its own when an account meets a condition.", "Lancer automatiquement le bon plan d'action quand un compte remplit une condition.")}>
          <AutomationsSection />
        </Section>
        <Section title={t("Weekly digest email", "E-mail récapitulatif hebdomadaire")}>
          <DigestPreview />
        </Section>
        <Section title={t("Playbook templates", "Modèles de plans d'action")}>
          <ul className="divide-y">
            {p.templates.map((tpl) => (
              <li key={tpl.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">{templateName(t, tpl)} <span className="tabular-nums text-muted-foreground">· {stepsOf(tpl).length} {t("tasks", "tâches")}</span></span>
                <Button size="sm" variant="outline" onClick={() => openTemplate(tpl)}><Pencil className="h-4 w-4" aria-hidden="true" />{t("Edit", "Modifier")}</Button>
              </li>
            ))}
          </ul>
          <Button variant="outline" className="mt-3" onClick={() => openTemplate(null)}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add template", "Ajouter un modèle")}</Button>
        </Section>

        <Section title={t("Import data (CSV)", "Importer des données (CSV)")} note={t("Start with accounts, then products, contacts and signals. One file per type; the first row holds the column names and accounts are matched by name.", "Commencez par les comptes, puis les produits, les contacts et les signaux. Un fichier par type ; la première ligne contient les noms de colonnes et les comptes sont reconnus par leur nom.")}>
          <div className="space-y-3">
            <Field label={t("What to import", "Données à importer")}>
              <Select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(IMPORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
            </Field>
            <p className="break-all rounded-md bg-muted px-3 py-2 font-mono text-xs">{IMPORTS[kind]?.columns}</p>
            {kind === "accounts" ? <p className="text-xs text-muted-foreground">{t("Accounts with the same name are updated (empty columns keep their current value), others are created. owner_email assigns the CSM (CS Lead only). Churn is recorded on the Renewals page, not by import.", "Les comptes de même nom sont mis à jour (une colonne vide garde la valeur actuelle), les autres créés. owner_email attribue le CSM (responsable CS uniquement). Une perte s'enregistre dans Renouvellements, pas par import.")}</p> : null}
            {kind === "contacts" ? <p className="text-xs text-muted-foreground">{t("A contact already on the account with the same name is skipped.", "Un contact déjà présent sur le compte avec le même nom est ignoré.")}</p> : null}
            <p className="text-xs text-muted-foreground">{t("Dates as YYYY-MM-DD, months as YYYY-MM, billing_status as Paid or Overdue.", "Dates au format AAAA-MM-JJ, mois au format AAAA-MM, billing_status : Paid ou Overdue.")}</p>
            <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={downloadTemplate}><Download className="h-4 w-4" aria-hidden="true" />{t("Download template", "Télécharger le modèle")}</Button>
            <label className="tap inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent sm:min-h-9">
              <Upload className="h-4 w-4" aria-hidden="true" />{t("Choose CSV file", "Choisir un fichier CSV")}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            </div>
          </div>
        </Section>

        {ws.isLead ? (
          <Section title={t("Access", "Accès")} note={t("Invite people, change roles and revoke access.", "Invitez des personnes, changez les rôles et retirez des accès.")}>
            <Button asChild><Link to="/$mode/access" params={{ mode }}><ShieldCheck className="h-4 w-4" aria-hidden="true" />{t("Manage access", "Gérer les accès")}</Link></Button>
          </Section>
        ) : null}

        {ws.isLead || ws.isDemo ? (
          <Section title={t("Audit log", "Journal d'audit")} note={t("Every change to owners, revenue, stages, renewals, signals and renewal outcomes, with who made it and when.", "Chaque modification des responsables, revenus, étapes, renouvellements, signaux et résultats, avec l'auteur et la date.")}>
            <Button asChild variant="outline"><Link to="/$mode/audit" params={{ mode }}><History className="h-4 w-4" aria-hidden="true" />{t("Open the audit log", "Ouvrir le journal d'audit")}</Link></Button>
          </Section>
        ) : null}

        <Section title={t("Privacy and your data", "Confidentialité et données")}>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>{t("Vitals stores business contact details of merchants (name, role, work email) and your own name and email. Only signed-in members of your team can see them.", "Vitals conserve les coordonnées professionnelles des commerçants (nom, fonction, e-mail professionnel) ainsi que votre nom et votre e-mail. Seuls les membres connectés de votre équipe peuvent les voir.")}</p>
            <p>{t("There are no analytics and no third-party trackers. The demo contains fictional data only.", "Il n'y a ni outil d'analyse ni traceur tiers. La démo ne contient que des données fictives.")}</p>
            <p>{t("AI is used only to draft outreach emails and rewrite the weekly account brief, from that account's own data. Vitals never sends AI drafts; the only emails it sends are invites and the Monday digest.", "L'IA sert uniquement à rédiger des e-mails et à réécrire le point hebdomadaire d'un compte, à partir de ses propres données. Vitals n'envoie jamais de brouillon IA ; il n'envoie que les invitations et le récapitulatif du lundi.")}</p>
            <p>{t("You can export everything or delete your account at any time. The CS Lead can delete any merchant account and all data linked to it.", "Vous pouvez tout exporter ou supprimer votre compte à tout moment. Le responsable CS peut supprimer tout compte commerçant et les données qui y sont liées.")}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportAll}><Download className="h-4 w-4" aria-hidden="true" />{t("Export all data (JSON + CSV)", "Exporter toutes les données (JSON + CSV)")}</Button>
            {!ws.isDemo ? (
              <>
                <Button variant="outline" onClick={signOut}><LogOut className="h-4 w-4" aria-hidden="true" />{t("Sign out", "Se déconnecter")}</Button>
                <Button variant="destructive" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" aria-hidden="true" />{t("Delete my account", "Supprimer mon compte")}</Button>
              </>
            ) : null}
          </div>
        </Section>
      </div>

      <Modal
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("Delete your account?", "Supprimer votre compte ?")}
        description={t("Your sign-in and profile are removed for good. Merchant accounts you own stay in Vitals without an owner.", "Votre accès et votre profil sont supprimés définitivement. Les comptes commerçants dont vous êtes responsable restent dans Vitals, sans responsable.")}
        footer={<><Button variant="outline" onClick={() => setConfirmDelete(false)}>{t("Keep my account", "Conserver mon compte")}</Button><Button variant="destructive" onClick={deleteAccount}>{t("Delete my account", "Supprimer mon compte")}</Button></>}
      >
        <p className="text-sm text-muted-foreground">{t("Export your data first if you want a copy.", "Exportez d'abord vos données si vous souhaitez en garder une copie.")}</p>
      </Modal>

      <Modal
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        wide
        title={editing?.tpl ? t("Edit template", "Modifier le modèle") : t("Add template", "Ajouter un modèle")}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>{t("Cancel", "Annuler")}</Button><Button onClick={saveTemplate}>{t("Save template", "Enregistrer le modèle")}</Button></>}
      >
        {editing ? (
          <div className="space-y-4">
            <Field label={t("Name", "Nom")}><Input value={editing.name} maxLength={120} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label={t("Description", "Description")}><Input value={editing.description} maxLength={300} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field>
            <div className="space-y-2">
              <div className="text-sm font-medium">{t("Tasks", "Tâches")}</div>
              {editing.steps.map((s, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-md border p-2 sm:grid-cols-[minmax(0,1fr)_5rem_11rem_auto]">
                  <Input aria-label={t("Task", "Tâche")} value={s.title} maxLength={160} onChange={(e) => setEditing({ ...editing, steps: editing.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                  <Button variant="ghost" size="icon" className="sm:order-last" aria-label={t("Remove task", "Supprimer la tâche")} onClick={() => setEditing({ ...editing, steps: editing.steps.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
                  <Input aria-label={t("Days", "Jours")} type="number" inputMode="numeric" value={s.offset} onChange={(e) => setEditing({ ...editing, steps: editing.steps.map((x, j) => (j === i ? { ...x, offset: Number(e.target.value) } : x)) })} className="text-right tabular-nums" />
                  <Select aria-label={t("Relative to", "Par rapport à")} value={s.anchor} onChange={(e) => setEditing({ ...editing, steps: editing.steps.map((x, j) => (j === i ? { ...x, anchor: e.target.value === "renewal" ? "renewal" : "start" } : x)) })}>
                    <option value="start">{t("days after start", "jours après le lancement")}</option>
                    <option value="renewal">{t("days from renewal", "jours par rapport au renouvellement")}</option>
                  </Select>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">{t("For renewal-based tasks, use a negative number: −30 means 30 days before renewal.", "Pour les tâches liées au renouvellement, utilisez un nombre négatif : −30 signifie 30 jours avant.")}</p>
              <Button variant="outline" onClick={() => setEditing({ ...editing, steps: [...editing.steps, { title: "", offset: 0, anchor: "start" }] })}><Plus className="h-4 w-4" aria-hidden="true" />{t("Add task", "Ajouter une tâche")}</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
