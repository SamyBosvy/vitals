import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, FileText, Search, User } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { plain } from "@/lib/textSearch";
import { useWorkspace } from "@/lib/workspace";

const PAGES = [
  { to: "/$mode/today", en: "Today", fr: "Aujourd'hui" },
  { to: "/$mode/accounts", en: "Accounts", fr: "Comptes" },
  { to: "/$mode/expansion", en: "Expansion", fr: "Opportunités" },
  { to: "/$mode/winback", en: "Win-back", fr: "Reconquête" },
  { to: "/$mode/renewals", en: "Renewals", fr: "Renouvellements" },
  { to: "/$mode/calendar", en: "Calendar", fr: "Calendrier" },
  { to: "/$mode/playbooks", en: "Playbooks", fr: "Plans d'action" },
  { to: "/$mode/dashboards", en: "Dashboards", fr: "Tableaux de bord" },
  { to: "/$mode/workload", en: "Workload balancing", fr: "Équilibrage de la charge", team: true },
  { to: "/$mode/model", en: "Health model check", fr: "Vérification du modèle", team: true },
  { to: "/$mode/audit", en: "Audit log", fr: "Journal d'audit", team: true },
  { to: "/$mode/settings", en: "Settings", fr: "Paramètres" },
] as const;

/** Ctrl/Cmd+K: jump to any account, contact or page. Contacts load only when the palette first opens. */
export function SearchPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const navigate = useNavigate();
  const { mode, p, wsId, isDemo, isLead } = useWorkspace();
  const pages = PAGES.filter((x) => !("team" in x) || isDemo || isLead);
  const [q, setQ] = useState("");
  useEffect(() => { if (!open) setQ(""); }, [open]);
  const contacts = useQuery({
    queryKey: ["search-contacts", mode],
    enabled: open,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("contacts").select("id, name, role, email, account_id").eq("workspace_id", wsId).limit(5000);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  const names = useMemo(() => new Map(p.accounts.map((a) => [a.id, a.name])), [p.accounts]);
  const go = (fn: () => void) => { onOpenChange(false); fn(); };
  const needle = plain(q);
  const people = needle.length < 2 ? [] : (contacts.data ?? []).filter((c) => plain(`${c.name} ${c.email} ${c.role}`).includes(needle)).slice(0, 8);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput value={q} onValueChange={setQ} placeholder={t("Search merchants, contacts or pages…", "Rechercher un commerçant, un contact ou une page…")} />
      <CommandList>
        <CommandEmpty>{t("No match.", "Aucun résultat.")}</CommandEmpty>
        <CommandGroup heading={t("Merchants", "Commerçants")}>
          {p.accounts.map((a) => (
            <CommandItem key={a.id} value={`m ${a.name} ${plain(a.name)} ${a.country} ${a.sector}`} onSelect={() => go(() => void navigate({ to: "/$mode/accounts/$id", params: { mode, id: a.id } }))}>
              <Building2 className="mr-2 h-4 w-4" aria-hidden="true" />
              <span className="flex-1 truncate">{a.name}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{a.health ? a.health.score : t("Churned", "Perdu")}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        {people.length ? (
          <CommandGroup heading={t("Contacts", "Contacts")}>
            {people.map((c) => (
              <CommandItem key={c.id} value={`c ${c.name} ${c.email} ${c.role} ${q}`} onSelect={() => go(() => void navigate({ to: "/$mode/accounts/$id", params: { mode, id: c.account_id }, search: { tab: "contacts" } }))}>
                <User className="mr-2 h-4 w-4" aria-hidden="true" />
                <span className="flex-1 truncate">{c.name}{c.role ? <span className="text-muted-foreground"> · {c.role}</span> : null}</span>
                <span className="truncate text-xs text-muted-foreground">{names.get(c.account_id) ?? ""}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        <CommandGroup heading={t("Pages", "Pages")}>
          {pages.map((pg) => (
            <CommandItem key={pg.to} value={`p ${pg.en} ${pg.fr} ${plain(pg.fr)}`} onSelect={() => go(() => void navigate({ to: pg.to, params: { mode } }))}>
              <FileText className="mr-2 h-4 w-4" aria-hidden="true" />{t(pg.en, pg.fr)}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

export function useSearchShortcut(setOpen: (fn: (o: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
}

export function SearchButton({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  const t = useT();
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  if (compact)
    return (
      <button type="button" onClick={onClick} aria-label={t("Search", "Rechercher")} className="tap flex h-12 w-12 items-center justify-center rounded-md hover:bg-accent">
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>
    );
  return (
    <button type="button" onClick={onClick} className="mt-2 flex w-full min-w-0 items-center gap-2 rounded-md border bg-background px-2.5 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent">
      <Search className="h-4 w-4" aria-hidden="true" />
      <span className="flex-1 text-left">{t("Search", "Rechercher")}</span>
      <kbd className="shrink-0 whitespace-nowrap rounded border px-1.5 text-[11px]">{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}
