// Keyboard shortcuts. "g" then a letter jumps to a page; "?" shows the list. Pure helpers plus a tiny
// shared flag so page-level keys (j/k/e/s on Today) stay quiet while a "g" sequence is pending.
export const GO: Record<string, { to: string; en: string; fr: string }> = {
  t: { to: "/$mode/today", en: "Today", fr: "Aujourd'hui" },
  a: { to: "/$mode/accounts", en: "Accounts", fr: "Comptes" },
  r: { to: "/$mode/renewals", en: "Renewals", fr: "Renouvellements" },
  e: { to: "/$mode/expansion", en: "Expansion", fr: "Expansion" },
  w: { to: "/$mode/winback", en: "Win-back", fr: "Reconquête" },
  p: { to: "/$mode/playbooks", en: "Playbooks", fr: "Playbooks" },
  d: { to: "/$mode/dashboards", en: "Dashboards", fr: "Tableaux de bord" },
  s: { to: "/$mode/settings", en: "Settings", fr: "Réglages" },
};
export const GO_WINDOW_MS = 1500;

let goPendingAt = Number.NEGATIVE_INFINITY;
export const startGo = (now: number) => { goPendingAt = now; };
export const isGoPending = (now: number) => now - goPendingAt <= GO_WINDOW_MS;
export const endGo = () => { goPendingAt = Number.NEGATIVE_INFINITY; };

/** Keys typed into a field, or with Ctrl/Cmd/Alt, are never shortcuts. */
export function isShortcutEvent(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: EventTarget | null }): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const el = e.target as { tagName?: string; isContentEditable?: boolean; getAttribute?: (n: string) => string | null } | null;
  if (!el) return true;
  const tag = (el.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable) return false;
  if (el.getAttribute?.("role") === "combobox") return false;
  return true;
}

/** Next index for j (down) or k (up) in a list of `count` items; -1 means nothing focused yet. */
export function stepIndex(current: number, key: "j" | "k", count: number): number {
  if (count <= 0) return -1;
  if (current < 0) return key === "j" ? 0 : count - 1;
  return key === "j" ? Math.min(count - 1, current + 1) : Math.max(0, current - 1);
}
