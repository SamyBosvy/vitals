import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { InstallButton } from "@/components/InstallButton";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { prepareSetup } from "@/lib/access.functions";
import { useLang, useT } from "@/lib/i18n";

// The home route ships no og:image, so serve-time hosting can inject the project's social preview.
export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { setup?: string; email?: string; token?: string } => ({
    ...(s["setup"] !== undefined ? { setup: String(s["setup"]) } : {}),
    ...(typeof s["email"] === "string" ? { email: s["email"] } : {}),
    ...(typeof s["token"] === "string" ? { token: s["token"].slice(0, 128) } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Vitals — sign in" },
      { name: "description", content: "Sign in to Vitals, or try the read-only demo with fictional merchants." },
      { name: "robots", content: "noindex, follow" },
      { property: "og:title", content: "Vitals" },
      { property: "og:description", content: "Merchant health, alerts, expansion and renewals for customer success teams." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://vitals.samybosvy.com/" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignInPage,
});

type Tab = "signin" | "setup" | "forgot";

function SignInPage() {
  const t = useT();
  const { lang, setLang } = useLang();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const checkInvite = useServerFn(prepareSetup);
  const [tab, setTab] = useState<Tab>(search.setup ? "setup" : "signin");
  const [email, setEmail] = useState(search.email ?? "");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      // Signed-in members go straight to Today, unless they followed an invite or reset link.
      if (data.session && !search.setup) void navigate({ to: "/$mode/today", params: { mode: "app" }, replace: true });
      else setSignedIn(!!data.session);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const friendly = (message: string): string => {
    const m = message.toLowerCase();
    if (m.includes("invalid login")) return t("Email or password is incorrect.", "E-mail ou mot de passe incorrect.");
    if (m.includes("not confirmed")) return t("Confirm your email first. We sent you a link.", "Confirmez d'abord votre adresse e-mail. Nous vous avons envoyé un lien.");
    if (m.includes("not been invited") || m.includes("database error")) return t("This email hasn't been invited yet. Ask your CS Lead for an invite.", "Cette adresse e-mail n'a pas encore été invitée. Demandez une invitation à votre responsable CS.");
    if (m.includes("already registered")) return t("An account already exists for this email. Sign in instead.", "Un compte existe déjà pour cette adresse e-mail. Connectez-vous.");
    if (m.includes("rate") || m.includes("too many")) return t("Too many attempts. Wait a minute and try again.", "Trop de tentatives. Patientez une minute et réessayez.");
    if (m.includes("weak") || m.includes("pwned") || m.includes("password")) return t("Choose a stronger password with at least 8 characters.", "Choisissez un mot de passe plus robuste d'au moins 8 caractères.");
    return t("Something went wrong. Try again.", "Une erreur est survenue. Réessayez.");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setError(t("Enter a valid email address.", "Saisissez une adresse e-mail valide."));
    if (tab !== "forgot" && password.length < 8) return setError(t("Your password needs at least 8 characters.", "Votre mot de passe doit contenir au moins 8 caractères."));
    setBusy(true);
    try {
      if (tab === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (err) return setError(friendly(err.message));
        await navigate({ to: "/$mode/today", params: { mode: "app" } });
      } else if (tab === "setup") {
        const check = await checkInvite({ data: { email: mail, token: search.token } });
        if (check.failed) return setError(t("We couldn't check your invite. Try again.", "Impossible de vérifier votre invitation. Réessayez."));
        if (!check.allowed) return setError(friendly("not been invited"));
        const { data, error: err } = await supabase.auth.signUp({
          email: mail,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim() } },
        });
        if (err) return setError(friendly(err.message));
        if (data.user && data.user.identities && data.user.identities.length === 0) return setError(friendly("already registered"));
        if (data.session) await navigate({ to: "/$mode/today", params: { mode: "app" } });
        else {
          setNotice(t("Check your email to confirm your account, then sign in.", "Consultez vos e-mails pour confirmer votre compte, puis connectez-vous."));
          setTab("signin");
          setPassword("");
        }
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${window.location.origin}/reset-password` });
        if (err) return setError(friendly(err.message));
        setNotice(t("If this email has an account, a reset link is on its way.", "Si un compte existe pour cette adresse e-mail, un lien de réinitialisation vient d'être envoyé."));
      }
    } catch {
      toast.error(t("Something went wrong. Try again.", "Une erreur est survenue. Réessayez."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-ink-foreground lg:flex">
        <Logo className="text-xl" />
        <div>
          <svg viewBox="0 0 600 120" className="mb-8 w-full max-w-xl" aria-hidden="true">
            <path d="M0 60h150l22-34 30 78 34-98 26 70 16-16h322" fill="none" className="pulse-line stroke-pulse" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h1 className="max-w-lg text-4xl font-semibold leading-tight tracking-tight">
            {t("Know which merchants need you today.", "Sachez quels commerçants ont besoin de vous aujourd'hui.")}
          </h1>
          <p className="mt-4 max-w-md text-base opacity-80">
            {t("Health scores with plain-word reasons, alerts, expansion candidates and renewals, in one calm place.", "Scores de santé expliqués en toutes lettres, alertes, opportunités de développement et renouvellements, réunis au même endroit.")}
          </p>
        </div>
        <p className="text-sm opacity-70">{t("Invite-only. No trackers.", "Accès sur invitation. Aucun traceur.")}<span className="mt-1 block text-xs">{t("© 2026 Samy Bosvy. All rights reserved.", "© 2026 Samy Bosvy. Tous droits réservés.")}</span></p>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center justify-between">
            <Logo className="text-xl lg:invisible" />
            <button type="button" onClick={() => setLang(lang === "en" ? "fr" : "en")} className="rounded-md px-3 text-sm font-medium text-muted-foreground underline-offset-4 hover:underline">
              {lang === "en" ? "Français" : "English"}
            </button>
          </div>

          <div className="rounded-xl border bg-card p-5 shadow-sm">
            {signedIn ? (
              <Button asChild className="mb-4 min-h-12 w-full">
                <Link to="/$mode/today" params={{ mode: "app" }}>{t("Open Vitals", "Ouvrir Vitals")}</Link>
              </Button>
            ) : null}
            {tab === "forgot" ? (
              <h2 className="mb-4 text-lg font-semibold">{t("Reset your password", "Réinitialiser votre mot de passe")}</h2>
            ) : (
              <Tabs value={tab} onValueChange={(v) => { setTab(v as Tab); setError(null); }} className="mb-4">
                <TabsList className="grid h-auto w-full grid-cols-2">
                  <TabsTrigger value="signin">{t("Sign in", "Se connecter")}</TabsTrigger>
                  <TabsTrigger value="setup">{t("Set up account", "Créer mon compte")}</TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            <form onSubmit={submit} className="space-y-4" noValidate>
              {tab === "setup" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="name">{t("Your name", "Votre nom")}</Label>
                  <Input id="name" autoComplete="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="email">{t("Work email", "E-mail professionnel")}</Label>
                <Input id="email" type="email" autoComplete="email" inputMode="email" value={email} maxLength={255} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              {tab !== "forgot" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="password">{t("Password", "Mot de passe")}</Label>
                  <div className="relative">
                    <Input id="password" type={show ? "text" : "password"} autoComplete={tab === "setup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="pr-12" required minLength={8} />
                    <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("Hide password", "Masquer le mot de passe") : t("Show password", "Afficher le mot de passe")} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground">
                      {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                  {tab === "setup" ? <p className="text-xs text-muted-foreground">{t("At least 8 characters.", "Au moins 8 caractères.")}</p> : null}
                </div>
              ) : null}
              {error ? <p role="alert" className="rounded-md bg-band-red-bg px-3 py-2 text-sm text-band-red-fg">{error}</p> : null}
              {notice ? <p role="status" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">{notice}</p> : null}
              <Button type="submit" className="min-h-12 w-full" disabled={busy}>
                {busy ? t("One moment…", "Un instant…") : tab === "signin" ? t("Sign in", "Se connecter") : tab === "setup" ? t("Set up account", "Créer mon compte") : t("Send reset link", "Envoyer le lien")}
              </Button>
              <div className="text-center">
                {tab === "forgot" ? (
                  <button type="button" className="text-sm font-medium underline underline-offset-4" onClick={() => { setTab("signin"); setError(null); }}>
                    {t("Back to sign in", "Retour à la connexion")}
                  </button>
                ) : (
                  <button type="button" className="text-sm font-medium underline underline-offset-4" onClick={() => { setTab("forgot"); setError(null); setNotice(null); }}>
                    {t("Forgot password?", "Mot de passe oublié ?")}
                  </button>
                )}
              </div>
            </form>
            {tab === "setup" ? (
              <p className="mt-4 text-xs text-muted-foreground">
                {t("Vitals is invite-only. Use the email address your invite was sent to.", "Vitals est accessible sur invitation. Utilisez l'adresse e-mail qui a reçu l'invitation.")}
              </p>
            ) : null}
          </div>

          <div className="mt-5 space-y-3">
            <Button asChild variant="secondary" className="min-h-12 w-full">
              <Link to="/$mode/today" params={{ mode: "demo" }}>{t("Try the demo", "Essayer la démo")}</Link>
            </Button>
            <InstallButton className="min-h-12 w-full" />
            <p className="text-center text-xs text-muted-foreground">
              {t("The demo uses fictional merchants and needs no account.", "La démo utilise des commerçants fictifs et ne demande aucun compte.")}{" "}
              <Link to="/about" className="font-medium underline underline-offset-4">{t("What is Vitals?", "Qu'est-ce que Vitals ?")}</Link>
            </p>
          </div>
          <footer className="mt-5 text-center text-xs text-muted-foreground lg:hidden">
            {t("© 2026 Samy Bosvy. All rights reserved.", "© 2026 Samy Bosvy. Tous droits réservés.")}
          </footer>
        </div>
      </section>
    </div>
  );
}
