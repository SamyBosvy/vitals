import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { makeT } from "@/lib/i18n";
import { submitSurvey, surveyInfo } from "@/lib/survey.functions";

export const Route = createFileRoute("/survey/$id")({
  head: () => ({ meta: [{ title: "Quick question — Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  validateSearch: (s: Record<string, unknown>): { k?: string } => (typeof s["k"] === "string" ? { k: s["k"] } : {}),
  component: Survey,
});

/** Public one-question survey a merchant opens from a link; answers go straight into the account's signals. */
function Survey() {
  const { id } = Route.useParams();
  const { k } = Route.useSearch();
  const info = useServerFn(surveyInfo);
  const submit = useServerFn(submitSurvey);
  const wellFormed = !!k && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id); // a cut-off link is invalid, not a network problem
  const q = useQuery({ queryKey: ["survey", id, k], enabled: wellFormed, retry: 1, queryFn: () => info({ data: { accountId: id, token: k ?? "" } }) });
  const t = makeT(q.data?.language === "FR" ? "fr" : "en");
  const [csat, setCsat] = useState<number | null>(null);
  const [nps, setNps] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const send = async () => {
    if (csat === null || nps === null || !k) return;
    setState("busy");
    try {
      const r = await submit({ data: { accountId: id, token: k, csat, nps, comment } });
      setState(r.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };
  const valid = !!q.data?.name;
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-10">
      <Logo className="mb-6 text-lg" />
      {q.isLoading ? (
        <div role="status" aria-label="Loading / Chargement" className="space-y-4">
          <div className="h-6 w-3/4 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-12 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-12 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      ) : q.isError ? (
        // The merchant's language is unknown until the link has loaded, so both are shown.
        <div className="space-y-3">
          <p>This page could not be loaded. Check your connection and try again.</p>
          <p lang="fr">Cette page n'a pas pu être chargée. Vérifiez votre connexion et réessayez.</p>
          <Button onClick={() => void q.refetch()}>Try again / Réessayer</Button>
        </div>
      ) : !valid ? (
        <div className="space-y-3">
          <p>This survey link is not valid. Please ask your account manager for a new one.</p>
          <p lang="fr">Ce lien n'est pas valide. Demandez-en un nouveau à votre chargé de compte.</p>
        </div>
      ) : state === "done" ? (
        <p className="text-lg font-medium">{t("Thank you. Your answer has reached your account manager.", "Merci. Votre réponse a bien été transmise à votre chargé de compte.")}</p>
      ) : (
        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <h1 className="text-xl font-semibold">{t(`How are things going for ${q.data?.name}?`, `Comment cela se passe-t-il pour ${q.data?.name} ?`)}</h1>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t("How satisfied are you with our service? (1 = not at all, 5 = very)", "Dans quelle mesure êtes-vous satisfait de notre service ? (1 = pas du tout, 5 = très satisfait)")}</legend>
            <div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <Button key={n} type="button" variant={csat === n ? "default" : "outline"} className="h-12 w-12" aria-pressed={csat === n} onClick={() => setCsat(n)}>{n}</Button>)}</div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t("How likely are you to recommend us to another business? (0–10)", "Quelle est la probabilité que vous nous recommandiez à une autre entreprise ? (0–10)")}</legend>
            <div className="flex flex-wrap gap-1.5">{Array.from({ length: 11 }, (_, n) => <Button key={n} type="button" size="sm" variant={nps === n ? "default" : "outline"} className="h-10 w-10" aria-pressed={nps === n} onClick={() => setNps(n)}>{n}</Button>)}</div>
          </fieldset>
          <label className="block text-sm font-medium">{t("Anything we should know? (optional)", "Une remarque à nous transmettre ? (facultatif)")}
            <Textarea className="mt-1" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          {state === "error" ? <p role="alert" className="text-sm text-band-red-fg">{t("That didn't go through. Please try again.", "L'envoi a échoué. Veuillez réessayer.")}</p> : null}
          <Button type="submit" size="lg" className="w-full" disabled={csat === null || nps === null || state === "busy"}>{t("Send", "Envoyer")}</Button>
        </form>
      )}
      <footer className="mt-6 text-center text-xs text-muted-foreground">
        {t("© 2026 Samy Bosvy. All rights reserved.", "© 2026 Samy Bosvy. Tous droits réservés.")}
      </footer>
    </main>
  );
}
