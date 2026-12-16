import { Outlet, createFileRoute, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/access-rules";
import { portfolioQuery, type Mode } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { WorkspaceProvider } from "@/lib/workspace";

// The session lives in the browser, so this part of the app renders there only.
export const Route = createFileRoute("/$mode")({
  ssr: false,
  beforeLoad: async ({ params }) => {
    if (params.mode !== "demo" && params.mode !== "app") throw notFound();
    if (params.mode === "demo") return { userId: null as string | null };
    // The stored session is enough to route (the database checks every read with RLS anyway);
    // it avoids a network round trip that left a blank screen on every hard load.
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) throw redirect({ to: "/" });
    return { userId: user.id as string | null };
  },
  pendingMs: 0,
  pendingComponent: Splash,
  head: () => ({ meta: [{ title: "Vitals" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Layout,
});

function Layout() {
  const t = useT();
  const params = Route.useParams();
  const mode: Mode = params.mode === "demo" ? "demo" : "app";
  const { userId } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const role = useQuery({
    queryKey: ["role", userId],
    enabled: mode === "app" && !!userId,
    queryFn: async (): Promise<AppRole | null> => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId ?? "");
      if (error) throw new Error(error.message);
      const roles = (data ?? []).map((r) => r.role);
      return roles.includes("owner") ? "owner" : roles.includes("csm") ? "csm" : roles.includes("viewer") ? "viewer" : null;
    },
  });
  const portfolio = useQuery({ ...portfolioQuery(mode), enabled: mode === "demo" || !!role.data });

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/", replace: true });
  };

  if (mode === "app" && role.isSuccess && !role.data) {
    return (
      <Centered>
        <h1 className="text-xl font-semibold">{t("You don't have access to Vitals", "Vous n'avez pas accès à Vitals")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Your access was removed or is not set up yet. Ask your CS Lead for an invite.", "Votre accès a été retiré ou n'est pas encore configuré. Demandez une invitation à votre responsable CS.")}
        </p>
        <Button className="mt-6 min-h-12 w-full" onClick={signOut}>
          {t("Sign out", "Se déconnecter")}
        </Button>
      </Centered>
    );
  }
  if (role.isError || portfolio.isError) {
    return (
      <Centered>
        <h1 className="text-xl font-semibold">{t("Vitals could not load your data", "Vitals n'a pas pu charger vos données")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("Check your connection and try again.", "Vérifiez votre connexion et réessayez.")}</p>
        <Button className="mt-6 min-h-12 w-full" onClick={() => { void role.refetch(); void portfolio.refetch(); }}>
          {t("Try again", "Réessayer")}
        </Button>
      </Centered>
    );
  }
  if (!portfolio.data) return <Splash />;
  return (
    <WorkspaceProvider mode={mode} role={mode === "demo" ? null : (role.data ?? null)} userId={userId} portfolio={portfolio.data}>
      <AppShell>
        <Outlet />
      </AppShell>
    </WorkspaceProvider>
  );
}

function Splash() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4" role="status">
      <Logo className="text-xl" />
      <svg viewBox="0 0 200 40" className="h-10 w-48" aria-hidden="true">
        <path d="M0 20h60l10-12 12 26 12-32 10 24 6-6h90" fill="none" className="pulse-line stroke-pulse" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="text-sm text-muted-foreground">{t("Loading the portfolio…", "Chargement du portefeuille…")}</p>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <Logo className="mb-6 text-xl" />
        {children}
      </div>
    </div>
  );
}
