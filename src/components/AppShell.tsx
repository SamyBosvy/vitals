import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, BarChart3, Building2, CalendarClock, CalendarDays, History, ListChecks, Menu, PanelLeftClose, PanelLeftOpen, Scale, Settings, Target, TrendingUp, Undo2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useT } from "@/lib/i18n";
import { useWorkspace } from "@/lib/workspace";
import { Logo } from "./bits";
import { Bell } from "./Bell";
import { Shortcuts } from "./Shortcuts";
import { TourCard, startTour } from "./Tour";
import { SearchButton, SearchPalette, useSearchShortcut } from "./SearchPalette";

const NAV = [
  { to: "/$mode/today", icon: Activity, en: "Today", fr: "Aujourd'hui" },
  { to: "/$mode/accounts", icon: Building2, en: "Accounts", fr: "Comptes" },
  { to: "/$mode/expansion", icon: TrendingUp, en: "Expansion", fr: "Opportunités" },
  { to: "/$mode/winback", icon: Undo2, en: "Win-back", fr: "Reconquête" },
  { to: "/$mode/renewals", icon: CalendarClock, en: "Renewals", fr: "Renouv." },
  { to: "/$mode/calendar", icon: CalendarDays, en: "Calendar", fr: "Calendrier" },
  { to: "/$mode/playbooks", icon: ListChecks, en: "Playbooks", fr: "Plans d'action" },
  { to: "/$mode/dashboards", icon: BarChart3, en: "Dashboards", fr: "Tableaux" },
] as const;
const PHONE_NAV = NAV.filter((n) => ["Today", "Accounts", "Renewals", "Expansion"].includes(n.en)).sort(
  (a, b) => ["Today", "Accounts", "Renewals", "Expansion"].indexOf(a.en) - ["Today", "Accounts", "Renewals", "Expansion"].indexOf(b.en),
);
const MORE_NAV = [
  ...NAV.filter((n) => n.en === "Win-back" || n.en === "Calendar" || n.en === "Playbooks" || n.en === "Dashboards").map((n) => ({ ...n, fr: n.fr === "Tableaux" ? "Tableaux de bord" : n.fr })),
  { to: "/$mode/settings", icon: Settings, en: "Settings", fr: "Paramètres" },
] as const;

// Team pages for the CS Lead (and the demo, where everyone sees the lead's view).
const TEAM_NAV = [
  { to: "/$mode/workload", icon: Scale, en: "Workload", fr: "Charge" },
  { to: "/$mode/model", icon: Target, en: "Model check", fr: "Vérif. du modèle" },
  { to: "/$mode/audit", icon: History, en: "Audit log", fr: "Journal d'audit" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const t = useT();
  const { mode, isDemo, isLead, p } = useWorkspace();
  const showTeam = isDemo || isLead;
  const [more, setMore] = useState(false);
  // Laptop: the sidebar can shrink to icons to give tables and boards more width; remembered on this device.
  const [slim, setSlim] = useState(false);
  useEffect(() => { try { setSlim(localStorage.getItem("vitals-sidebar") === "slim"); } catch { /* storage unavailable */ } }, []);
  const toggleSlim = () => setSlim((v) => { try { localStorage.setItem("vitals-sidebar", v ? "wide" : "slim"); } catch { /* storage unavailable */ } return !v; });
  const [search, setSearch] = useState(false);
  useSearchShortcut(setSearch);
  const openAlerts = p.active.reduce((n, a) => n + a.alerts.filter((x) => x.state === "open").length, 0);
  // Sticky elements below the demo banner (e.g. account tabs on phone) offset themselves by its height.
  const banner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = banner.current;
    if (!el) { root.style.setProperty("--banner-h", "0px"); return; }
    const set = () => root.style.setProperty("--banner-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.setProperty("--banner-h", "0px"); };
  }, [isDemo]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {isDemo ? (
        <div ref={banner} role="status" className="sticky top-0 z-40 print:hidden flex items-center justify-center gap-x-3 whitespace-nowrap bg-foreground px-3 py-1.5 text-center text-xs font-medium text-background">
          <span className="sm:hidden">{t("Demo · read-only", "Démo · lecture seule")}</span>
          <span className="hidden sm:inline">{t("Demo · fictional data · read-only", "Démo · données fictives · lecture seule")}</span>
          <button type="button" onClick={startTour} className="underline underline-offset-2">
            <span className="sm:hidden">{t("Tour", "Visite")}</span>
            <span className="hidden sm:inline">{t("Take the tour", "Visite guidée")}</span>
          </button>
          <Link to="/about" className="underline underline-offset-2">
            {t("About", "À propos")}
          </Link>
          <Link to="/" className="underline underline-offset-2">
            <span className="sm:hidden">{t("Exit", "Quitter")}</span>
            <span className="hidden sm:inline">{t("Exit demo", "Quitter la démo")}</span>
          </Link>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1">
        <aside className={`sticky top-[var(--banner-h,0px)] hidden print:!hidden h-[calc(100dvh-var(--banner-h,0px))] shrink-0 flex-col overflow-y-auto border-r bg-sidebar p-3 transition-[width] duration-200 md:flex ${slim ? "w-[4.25rem]" : "w-56"}`}>
          <Link to="/$mode/today" params={{ mode }} className={`py-3 text-lg ${slim ? "flex justify-center" : "px-2"}`} aria-label="Vitals">
            {slim ? <span className="flex h-8 w-8 items-center justify-center rounded-md bg-pulse text-white"><Activity className="h-5 w-5" aria-hidden="true" /></span> : <Logo />}
          </Link>
          {slim ? (
            <div className="flex flex-col items-center">
              <SearchButton compact onClick={() => setSearch(true)} />
              <Bell compact />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><SearchButton onClick={() => setSearch(true)} /></div>
              <Bell />
            </div>
          )}
          <nav className="mt-2 flex flex-1 flex-col gap-1" aria-label={t("Main", "Principal")}>
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                params={{ mode }}
                title={slim ? t(n.en, n.fr) : undefined}
                className={`relative flex items-center gap-3 rounded-md py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent ${slim ? "justify-center px-0" : "px-3"}`}
                activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}
              >
                <n.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={slim ? "sr-only" : "flex-1"}>{t(n.en, n.fr === "Renouv." ? "Renouvellements" : n.fr === "Tableaux" ? "Tableaux de bord" : n.fr)}</span>
                {n.en === "Today" && openAlerts > 0 ? (
                  slim ? <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden="true" /> : <span className="rounded-full bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{openAlerts}</span>
                ) : null}
              </Link>
            ))}
            {showTeam ? (
              <>
                {slim ? <div className="mx-2 my-3 border-t" /> : <p className="mt-4 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("Team", "Équipe")}</p>}
                {TEAM_NAV.map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    params={{ mode }}
                    title={slim ? t(n.en, n.fr) : undefined}
                    className={`flex items-center gap-3 rounded-md py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent ${slim ? "justify-center px-0" : "px-3"}`}
                    activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}
                  >
                    <n.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className={slim ? "sr-only" : "flex-1"}>{t(n.en, n.fr)}</span>
                  </Link>
                ))}
              </>
            ) : null}
          </nav>
          <Link
            to="/$mode/settings"
            params={{ mode }}
            title={slim ? t("Settings", "Paramètres") : undefined}
            className={`flex items-center gap-3 rounded-md py-2 text-sm font-medium hover:bg-sidebar-accent ${slim ? "justify-center px-0" : "px-3"}`}
            activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span className={slim ? "sr-only" : ""}>{t("Settings", "Paramètres")}</span>
          </Link>
          <button type="button" onClick={toggleSlim} aria-pressed={slim} title={slim ? t("Expand the menu", "Déplier le menu") : t("Collapse the menu", "Replier le menu")} className={`mt-1 flex items-center gap-3 rounded-md py-2 text-sm text-muted-foreground hover:bg-sidebar-accent ${slim ? "justify-center px-0" : "px-3"}`}>
            {slim ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
            <span className={slim ? "sr-only" : ""}>{slim ? t("Expand the menu", "Déplier le menu") : t("Collapse the menu", "Replier le menu")}</span>
          </button>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b px-4 py-2 md:hidden print:hidden">
            <Link to="/$mode/today" params={{ mode }}>
              <Logo />
            </Link>
            <div className="flex">
              <Bell compact />
              <SearchButton compact onClick={() => setSearch(true)} />
              <Link to="/$mode/settings" params={{ mode }} aria-label={t("Settings", "Paramètres")} className="tap flex h-12 w-12 items-center justify-center rounded-md hover:bg-accent">
                <Settings className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
          </header>
          <TourCard />
          <SearchPalette open={search} onOpenChange={setSearch} />
          <Shortcuts />
          <main className="mx-auto w-full max-w-[96rem] flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-10 xl:px-8 print:max-w-none print:p-0">{children}</main>
        </div>
      </div>
      <nav
        aria-label={t("Main", "Principal")}
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 print:hidden border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PHONE_NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            params={{ mode }}
            className="tap relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium text-muted-foreground"
            activeProps={{ className: "text-primary" }}
          >
            <n.icon className="h-5 w-5" aria-hidden="true" />
            <span className="max-w-full truncate">{t(n.en, n.fr)}</span>
            {n.en === "Today" && openAlerts > 0 ? <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden="true" /> : null}
          </Link>
        ))}
        <Sheet open={more} onOpenChange={setMore}>
          <SheetTrigger className="tap flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium text-muted-foreground">
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>{t("More", "Plus")}</span>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-xl pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetHeader className="text-left"><SheetTitle>{t("More", "Plus")}</SheetTitle></SheetHeader>
            <ul className="mt-3 grid gap-1">
              {[...MORE_NAV, ...(showTeam ? TEAM_NAV : [])].map((n) => (
                <li key={n.to}>
                  <Link to={n.to} params={{ mode }} onClick={() => setMore(false)} className="flex min-h-12 items-center gap-3 rounded-md px-3 text-base font-medium hover:bg-accent" activeProps={{ className: "bg-accent" }}>
                    <n.icon className="h-5 w-5" aria-hidden="true" />{t(n.en, n.fr)}
                  </Link>
                </li>
              ))}
            </ul>
          </SheetContent>
        </Sheet>
      </nav>
    </div>
  );
}
