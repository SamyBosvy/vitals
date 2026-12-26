import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Vitals — new password" },
      { name: "description", content: "Choose a new password for your Vitals account." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Vitals — new password" },
      { property: "og:description", content: "Choose a new password for your Vitals account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const t = useT();
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const recovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && recovery)) setReady("yes");
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) setReady("yes");
      else if (!recovery) setReady("no");
    });
    const timer = window.setTimeout(() => setReady((r) => (r === "checking" ? "no" : r)), 6000);
    return () => {
      data.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError(t("Your password needs at least 8 characters.", "Votre mot de passe doit contenir au moins 8 caractères."));
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(t("That password could not be saved. Choose a stronger one or request a new link.", "Ce mot de passe n'a pas pu être enregistré. Choisissez-en un plus robuste ou demandez un nouveau lien."));
    toast.success(t("Password updated.", "Mot de passe mis à jour."));
    await navigate({ to: "/$mode/today", params: { mode: "app" } });
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-sm">
        <Logo className="mb-6 text-xl" />
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <h1 className="text-lg font-semibold">{t("Choose a new password", "Choisissez un nouveau mot de passe")}</h1>
          {ready === "no" ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("This reset link is no longer valid. Request a new one from the sign-in page.", "Ce lien n'est plus valide. Demandez-en un nouveau depuis la page de connexion.")}
              </p>
              <Button asChild className="mt-5 min-h-12 w-full">
                <Link to="/">{t("Back to sign in", "Retour à la connexion")}</Link>
              </Button>
            </>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="new-password">{t("New password", "Nouveau mot de passe")}</Label>
                <div className="relative">
                  <Input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-12" minLength={8} required />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("Hide password", "Masquer le mot de passe") : t("Show password", "Afficher le mot de passe")} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground">
                    {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">{t("At least 8 characters.", "Au moins 8 caractères.")}</p>
              </div>
              {error ? <p role="alert" className="rounded-md bg-band-red-bg px-3 py-2 text-sm text-band-red-fg">{error}</p> : null}
              <Button type="submit" className="min-h-12 w-full" disabled={busy || ready === "checking"}>
                {busy ? t("One moment…", "Un instant…") : t("Save new password", "Enregistrer le mot de passe")}
              </Button>
            </form>
          )}
        </div>
        <footer className="mt-5 text-center text-xs text-muted-foreground">
          {t("© 2026 Samy Bosvy. All rights reserved.", "© 2026 Samy Bosvy. Tous droits réservés.")}
        </footer>
      </div>
    </div>
  );
}
