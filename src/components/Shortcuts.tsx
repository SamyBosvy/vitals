import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Modal } from "@/components/Modal";
import { useT } from "@/lib/i18n";
import { GO, endGo, isGoPending, isShortcutEvent, startGo } from "@/lib/shortcuts";
import { useWorkspace } from "@/lib/workspace";

/** Global keys: "g" then a letter to jump, "?" for the list. Page keys live on their pages. */
export function Shortcuts() {
  const t = useT();
  const { mode } = useWorkspace();
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      // An open dialog owns the keyboard: leaving the page under it would lose what is being typed or chosen.
      if (!isShortcutEvent(e) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const now = Date.now();
      if (isGoPending(now)) {
        endGo();
        const dest = GO[e.key.toLowerCase()];
        if (dest) { e.preventDefault(); void navigate({ to: dest.to, params: { mode } }); }
        return;
      }
      if (e.key === "g") { startGo(now); return; }
      if (e.key === "?") { e.preventDefault(); setHelp(true); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [mode, navigate]);

  const Row = ({ keys, text }: { keys: string[]; text: string }) => (
    <li className="flex items-center justify-between gap-3 py-1">
      <span>{text}</span>
      <span className="flex gap-1">{keys.map((k, i) => <kbd key={i} className="min-w-6 rounded border bg-muted px-1.5 text-center font-mono text-xs">{k}</kbd>)}</span>
    </li>
  );
  return (
    <Modal open={help} onOpenChange={setHelp} title={t("Keyboard shortcuts", "Raccourcis clavier")}>
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <section>
          <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("Go to", "Aller à")}</h3>
          <ul>{Object.entries(GO).map(([k, v]) => <Row key={k} keys={["g", k]} text={t(v.en, v.fr)} />)}</ul>
        </section>
        <section>
          <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("Today's alert inbox", "Boîte d'alertes")}</h3>
          <ul>
            <Row keys={["j"]} text={t("Next merchant", "Commerçant suivant")} />
            <Row keys={["k"]} text={t("Previous merchant", "Commerçant précédent")} />
            <Row keys={["o"]} text={t("Open the merchant", "Ouvrir la fiche du commerçant")} />
            <Row keys={["x"]} text={t("Select or unselect", "Sélectionner ou désélectionner")} />
            <Row keys={["e"]} text={t("Resolve its alerts", "Résoudre ses alertes")} />
            <Row keys={["Space"]} text={t("Quick look at the selected account", "Aperçu du compte sélectionné")} />
            <Row keys={["s"]} text={t("Snooze its alerts 7 days", "Mettre ses alertes en pause 7 jours")} />
          </ul>
          <h3 className="mb-1 mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("Anywhere", "Partout")}</h3>
          <ul>
            <Row keys={["Ctrl/⌘", "K"]} text={t("Search", "Rechercher")} />
            <Row keys={["?"]} text={t("This list", "Cette liste")} />
          </ul>
        </section>
      </div>
    </Modal>
  );
}
