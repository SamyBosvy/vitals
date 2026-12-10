// Account notes are activities of type "note": dated, authored entries that also appear on the timeline.
export const NOTE_MAX = 2000;

export type NoteRow = { id: string; type: string; occurred_on: string; summary: string; author_id: string | null };
export type Note = { id: string; date: string; text: string; authorId: string | null; author: string };

/** Notes newest first; the author's name, or a neutral label when the author left or is unknown. */
export function notesOf(rows: NoteRow[], members: { id: string; full_name: string }[], unknown: string): Note[] {
  const names = new Map(members.map((m) => [m.id, m.full_name]));
  return rows
    .filter((r) => r.type === "note" && r.summary.trim() !== "")
    .map((r) => ({ id: r.id, date: r.occurred_on, text: r.summary, authorId: r.author_id, author: (r.author_id && names.get(r.author_id)) || unknown }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** Who may change a note: its author (if they can still edit the account) or the CS Lead. */
export function canChangeNote(note: { authorId: string | null }, who: { userId: string | null; isLead: boolean; canEditAccount: boolean }): boolean {
  if (who.isLead) return true;
  return who.canEditAccount && !!who.userId && note.authorId === who.userId;
}

/** Cleans a note before saving: trims, caps the length, collapses runs of blank lines. */
export function cleanNote(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, NOTE_MAX);
}
