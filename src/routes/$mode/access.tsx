import { useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Copy, Send, UserX } from "lucide-react";
import { toast } from "sonner";
import { Empty, PageHeader } from "@/components/bits";
import { Field, Select } from "@/components/fields";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { changeRole, inviteMember, revokeAccess } from "@/lib/access.functions";
import { labels, useFormat, useLang, useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/$mode/access")({
  head: () => ({ meta: [{ title: "Access — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AccessPage,
});

function AccessPage() {
  const t = useT();
  const f = useFormat();
  const { lang } = useLang();
  const ws = useWorkspace();
  const qc = useQueryClient();
  const invite = useServerFn(inviteMember);
  const setRole = useServerFn(changeRole);
  const revoke = useServerFn(revokeAccess);
  const [email, setEmail] = useState("");
  const [role, setRoleValue] = useState<"csm" | "viewer">("csm");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const [toRevoke, setToRevoke] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["access"],
    enabled: ws.isLead,
    queryFn: async () => {
      const [invites, members] = await Promise.all([
        supabase.from("allowed_emails").select("*").order("invited_at", { ascending: false }),
        supabase.from("members").select("email, full_name, created_at").eq("workspace_id", ws.wsId),
      ]);
      const err = invites.error ?? members.error;
      if (err) throw new Error(err.message);
      const byEmail = new Map((members.data ?? []).map((m) => [m.email ?? "", m]));
      return (invites.data ?? []).map((i) => ({ ...i, member: byEmail.get(i.email) ?? null }));
    },
  });
  const reload = () => qc.invalidateQueries({ queryKey: ["access"] });
  const failure = () => toast.error(t("That did not work. Nothing was changed.", "Cela n'a pas fonctionné. Rien n'a été modifié."));
  const linkFor = (mail: string, token: string) => `${window.location.origin}/?setup=1&email=${encodeURIComponent(mail)}&token=${encodeURIComponent(token)}`;
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(t("Invite link copied.", "Lien d'invitation copié.")); }
    catch { toast.error(t("Copy failed. Select the link and copy it manually.", "La copie a échoué. Sélectionnez le lien et copiez-le.")); }
  };

  const send = async (mail: string, r: "csm" | "viewer") => {
    setBusy(true);
    try {
      const res = await invite({ data: { email: mail, role: r, lang } });
      if (!res.ok) {
        toast.error(res.error === "owner" ? t("This email is the owner's. It cannot be invited with another role.", "Cette adresse est celle du propriétaire. Elle ne peut pas être invitée avec un autre rôle.") : t("The invite could not be saved.", "L'invitation n'a pas pu être enregistrée."));
        return false;
      }
      if (res.emailSent) toast.success(t("Invite sent.", "Invitation envoyée."));
      else setManual(res.link);
      await reload();
      return true;
    } catch {
      failure();
      return false;
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return void toast.error(t("Enter a valid email address.", "Saisissez une adresse e-mail valide."));
    if (await send(mail, role)) setEmail("");
  };
  const onRole = async (mail: string, r: "csm" | "viewer") => {
    try {
      const res = await setRole({ data: { email: mail, role: r } });
      if (!res.ok) {
        failure();
        return;
      }
      toast.success(t("Role updated.", "Rôle mis à jour."));
      await reload();
    } catch { failure(); }
  };
  const onRevoke = async () => {
    if (!toRevoke) return;
    try {
      const res = await revoke({ data: { email: toRevoke } });
      if (!res.ok) {
        failure();
        return;
      }
      toast.success(t("Access revoked.", "Accès retiré."));
      setToRevoke(null);
      await Promise.all([reload(), ws.refresh()]);
    } catch { failure(); }
  };

  if (!ws.isLead) {
    return <><PageHeader title={t("Access", "Accès")} /><Empty>{ws.isDemo ? t("Access management is not part of the demo.", "La gestion des accès ne fait pas partie de la démo.") : t("Only the CS Lead can manage access.", "Seul le responsable CS peut gérer les accès.")}</Empty></>;
  }

  return (
    <>
      <Link to="/$mode/settings" params={{ mode: ws.mode }} className="tap mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t("Settings", "Paramètres")}</Link>
      <PageHeader title={t("Access", "Accès")} subtitle={t("Vitals is invite-only. Only emails listed here can create an account.", "Vitals est accessible sur invitation. Seules les adresses e-mail listées ici peuvent créer un compte.")} />

      <form onSubmit={submit} className="mb-6 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
        <Field label={t("Email to invite", "E-mail à inviter")}><Input type="email" inputMode="email" autoComplete="off" value={email} maxLength={255} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t("Role", "Rôle")}>
          <Select value={role} onChange={(e) => setRoleValue(e.target.value === "viewer" ? "viewer" : "csm")}>
            <option value="csm">{labels.role(t, "csm")}</option>
            <option value="viewer">{labels.role(t, "viewer")}</option>
          </Select>
        </Field>
        <Button type="submit" disabled={busy} className="min-h-12 sm:min-h-9"><Send className="h-4 w-4" aria-hidden="true" />{busy ? t("Sending…", "Envoi…") : t("Send invite", "Envoyer l'invitation")}</Button>
      </form>

      {list.isError ? <Empty>{t("The access list could not be loaded.", "La liste des accès n'a pas pu être chargée.")} <button className="font-medium underline" onClick={() => void list.refetch()}>{t("Try again", "Réessayer")}</button></Empty> : null}
      {list.data && list.data.length === 0 ? <Empty>{t("No one has been invited yet.", "Personne n'a encore été invité.")}</Empty> : null}
      <ul className="space-y-3">
        {(list.data ?? []).map((i) => {
          const isOwner = i.role === "owner";
          const status = i.revoked_at ? t("Revoked", "Retiré") : i.member ? t("Signed up", "Inscrit") : t("Invited, not signed up yet", "Invité, pas encore inscrit");
          return (
            <li key={i.email} className="rounded-lg border bg-card p-4">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="truncate font-medium">{i.member?.full_name ? `${i.member.full_name} · ` : ""}{i.email}</div>
                  <div className="mt-0.5 text-sm text-muted-foreground">
                    {status} · {t("invited", "invité le")} {f.date(i.invited_at.slice(0, 10))}
                    {!isOwner && !i.member && !i.revoked_at ? <> · {i.email_sent ? t("invite email sent", "e-mail d'invitation envoyé") : <span className="font-medium text-band-amber-fg">{t("invite email not sent", "e-mail d'invitation non envoyé")}</span>}</> : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isOwner ? <span className="rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">{labels.role(t, "owner")}</span> : (
                    <>
                      <Select aria-label={t("Role", "Rôle")} className="w-32" value={i.role} disabled={!!i.revoked_at} onChange={(e) => void onRole(i.email, e.target.value === "viewer" ? "viewer" : "csm")}>
                        <option value="csm">{labels.role(t, "csm")}</option>
                        <option value="viewer">{labels.role(t, "viewer")}</option>
                      </Select>
                      {!i.member || i.revoked_at ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void send(i.email, i.role === "viewer" ? "viewer" : "csm")}><Send className="h-4 w-4" aria-hidden="true" />{i.revoked_at ? t("Invite again", "Réinviter") : t("Resend", "Renvoyer")}</Button> : null}
                      {!i.member && !i.revoked_at ? <Button size="sm" variant="outline" onClick={() => void copy(linkFor(i.email, i.setup_token))}><Copy className="h-4 w-4" aria-hidden="true" />{t("Copy link", "Copier le lien")}</Button> : null}
                      {!i.revoked_at ? <Button size="sm" variant="outline" onClick={() => setToRevoke(i.email)}><UserX className="h-4 w-4" aria-hidden="true" />{t("Revoke", "Retirer")}</Button> : null}
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Modal
        open={!!manual}
        onOpenChange={(o) => !o && setManual(null)}
        title={t("Invite saved", "Invitation enregistrée")}
        description={t("Invite saved, but the email couldn't be sent. Share the link manually.", "Invitation enregistrée, mais l'e-mail n'a pas pu être envoyé. Partagez le lien manuellement.")}
        footer={<><Button variant="outline" onClick={() => setManual(null)}>{t("Close", "Fermer")}</Button><Button onClick={() => manual && void copy(manual)}><Copy className="h-4 w-4" aria-hidden="true" />{t("Copy link", "Copier le lien")}</Button></>}
      >
        <p className="break-all rounded-md bg-muted px-3 py-2 font-mono text-xs">{manual}</p>
      </Modal>
      <Modal
        open={!!toRevoke}
        onOpenChange={(o) => !o && setToRevoke(null)}
        title={t("Revoke access?", "Retirer l'accès ?")}
        description={t("This person will no longer be able to see or change anything in Vitals. You can invite them again later.", "Cette personne ne pourra plus rien voir ni modifier dans Vitals. Vous pourrez la réinviter plus tard.")}
        footer={<><Button variant="outline" onClick={() => setToRevoke(null)}>{t("Keep access", "Conserver l'accès")}</Button><Button variant="destructive" onClick={onRevoke}>{t("Revoke access", "Retirer l'accès")}</Button></>}
      >
        <p className="text-sm font-medium">{toRevoke}</p>
      </Modal>
    </>
  );
}
