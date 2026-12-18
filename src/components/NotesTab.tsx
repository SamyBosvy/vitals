import { useMemo, useState } from "react";
import { Pencil, Pin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { AccountView } from "@/lib/derive";
import { useFormat, useT } from "@/lib/i18n";
import { NOTE_MAX, canChangeNote, cleanNote, notesOf } from "@/lib/notes";
import { useWorkspace } from "@/lib/workspace";
import { Empty } from "./bits";
import { ListPlaceholder } from "./Placeholders";

export function NotesTab({ account: a, activities, loading }: { account: AccountView; activities: Tables<"activities">[]; loading: boolean }) {
  const t = useT();
  const f = useFormat();
  const ws = useWorkspace();
  const notes = useMemo(() => notesOf(activities, ws.p.members, t("Former teammate", "Ancien membre")), [activities, ws.p.members, t]);
  const who = { userId: ws.userId, isLead: ws.isLead, canEditAccount: ws.canEdit(a) };
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  const add = async () => {
    const text = cleanNote(draft);
    if (!text || !ws.guard(a)) return;
    if (await ws.save(supabase.from("activities").insert({ account_id: a.id, type: "note", occurred_on: ws.p.today, summary: text, outcome: "", author_id: ws.userId }), t("Note added.", "Note ajoutée."))) setDraft("");
  };
  const saveEdit = async () => {
    if (!editing) return;
    const text = cleanNote(editing.text);
    if (!text || !ws.guard(a)) return;
    if (await ws.save(supabase.from("activities").update({ summary: text }).eq("id", editing.id), t("Note saved.", "Note enregistrée."))) setEditing(null);
  };
  const remove = async (id: string) => {
    if (!ws.guard(a)) return;
    if (await ws.save(supabase.from("activities").delete().eq("id", id), t("Note deleted.", "Note supprimée."))) setDeleting(null);
  };
  const savePinned = async () => {
    if (pinned === null || !ws.guard(a)) return;
    if (await ws.save(supabase.from("accounts").update({ notes: pinned.trim().slice(0, 5000) }).eq("id", a.id), t("Pinned summary saved.", "Résumé épinglé enregistré."))) setPinned(null);
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="pinned-h" className="rounded-lg border bg-accent/40 p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 id="pinned-h" className="flex items-center gap-1.5 font-semibold"><Pin className="h-4 w-4" aria-hidden="true" />{t("Pinned summary", "Résumé épinglé")}</h3>
          {pinned === null ? <Button size="sm" variant="ghost" onClick={() => { if (ws.guard(a)) setPinned(a.notes); }}><Pencil className="h-4 w-4" aria-hidden="true" />{t("Edit", "Modifier")}</Button> : null}
        </div>
        {pinned === null ? (
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{a.notes || t("Nothing pinned. Use it for what never changes: who decides, how they like to be contacted, history worth knowing.", "Rien d'épinglé. Pour ce qui ne change pas : qui décide, comment les joindre, l'historique utile.")}</p>
        ) : (
          <div className="mt-2 space-y-2">
            <Textarea aria-label={t("Pinned summary", "Résumé épinglé")} rows={4} maxLength={5000} value={pinned} onChange={(e) => setPinned(e.target.value)} />
            <div className="flex gap-2"><Button size="sm" onClick={savePinned} disabled={pinned === a.notes}>{t("Save", "Enregistrer")}</Button><Button size="sm" variant="ghost" onClick={() => setPinned(null)}>{t("Cancel", "Annuler")}</Button></div>
          </div>
        )}
      </section>

      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Textarea aria-label={t("New note", "Nouvelle note")} rows={3} maxLength={NOTE_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("What happened, what you agreed, what to watch. Saved with your name and today's date.", "Ce qui s'est passé, ce qui a été convenu, ce qu'il faut surveiller. Enregistré avec votre nom et la date du jour.")}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void add(); } }} />
        {ws.p.members.length > 1 ? (
          <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <span>{t("Mention:", "Mentionner :")}</span>
            {ws.p.members.filter((m) => m.id !== ws.userId).map((m) => (
              <button key={m.id} type="button" onClick={() => setDraft((d) => `${d}${d && !d.endsWith(" ") ? " " : ""}@${m.full_name} `)} className="rounded-full border px-2 py-0.5 hover:bg-accent">@{m.full_name}</button>
            ))}
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{draft.length > NOTE_MAX - 200 ? `${draft.length} / ${NOTE_MAX}` : t("Ctrl/Cmd + Enter to add", "Ctrl/Cmd + Entrée pour ajouter")}</span>
          <Button type="submit" disabled={!draft.trim()}>{t("Add note", "Ajouter la note")}</Button>
        </div>
      </form>

      {notes.length === 0 ? (
        loading ? <ListPlaceholder rows={3} /> : <Empty>{t("No notes yet. Notes also appear on the timeline.", "Aucune note. Les notes apparaissent aussi dans la chronologie.")}</Empty>
      ) : (
        <ol className="space-y-2" aria-label={t("Notes, newest first", "Notes, les plus récentes d'abord")}>
          {notes.map((n) => {
            const mine = canChangeNote(n, who);
            return (
              <li key={n.id} className="rounded-lg border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{n.author}</span> · <time dateTime={n.date}>{f.date(n.date)}</time></span>
                  {mine && editing?.id !== n.id ? (
                    <span className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={t("Edit note", "Modifier la note")} onClick={() => { setDeleting(null); setEditing({ id: n.id, text: n.text }); }}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={t("Delete note", "Supprimer la note")} onClick={() => setDeleting(n.id)}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
                    </span>
                  ) : null}
                </div>
                {editing?.id === n.id ? (
                  <div className="mt-2 space-y-2">
                    <Textarea aria-label={t("Edit note", "Modifier la note")} rows={4} maxLength={NOTE_MAX} value={editing.text} onChange={(e) => setEditing({ id: n.id, text: e.target.value })} />
                    <div className="flex gap-2"><Button size="sm" onClick={saveEdit} disabled={!editing.text.trim() || cleanNote(editing.text) === n.text}>{t("Save", "Enregistrer")}</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t("Cancel", "Annuler")}</Button></div>
                  </div>
                ) : (
                  <p className="mt-1 whitespace-pre-wrap">{n.text}</p>
                )}
                {deleting === n.id ? (
                  <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 p-2">
                    <span>{t("Delete this note? This can't be undone.", "Supprimer cette note ? Cette action est définitive.")}</span>
                    <Button size="sm" variant="destructive" onClick={() => void remove(n.id)}>{t("Delete", "Supprimer")}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(null)}>{t("Keep", "Garder")}</Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
