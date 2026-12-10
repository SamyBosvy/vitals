import { describe, expect, it } from "vitest";
import { NOTE_MAX, canChangeNote, cleanNote, notesOf } from "@/lib/notes";

const members = [{ id: "u1", full_name: "Aoife Byrne" }];
const row = (id: string, type: string, occurred_on: string, summary: string, author_id: string | null) => ({ id, type, occurred_on, summary, author_id });

describe("notes", () => {
  it("keeps notes only, newest first, with author names", () => {
    const n = notesOf([row("a", "call", "2026-12-09", "Call", "u1"), row("b", "note", "2026-12-01", "Old", "u1"), row("c", "note", "2026-12-08", "New", "gone"), row("d", "note", "2026-12-08", "  ", "u1")], members, "Former teammate");
    expect(n.map((x) => x.id)).toEqual(["c", "b"]);
    expect(n[0]?.author).toBe("Former teammate");
    expect(n[1]?.author).toBe("Aoife Byrne");
  });
  it("lets the author or the CS Lead change a note", () => {
    const note = { authorId: "u1" };
    expect(canChangeNote(note, { userId: "u1", isLead: false, canEditAccount: true })).toBe(true);
    expect(canChangeNote(note, { userId: "u2", isLead: false, canEditAccount: true })).toBe(false);
    expect(canChangeNote(note, { userId: "u1", isLead: false, canEditAccount: false })).toBe(false);
    expect(canChangeNote({ authorId: null }, { userId: "u9", isLead: true, canEditAccount: true })).toBe(true);
  });
  it("cleans text before saving", () => {
    expect(cleanNote("  a\r\n\r\n\r\n\r\nb  ")).toBe("a\n\nb");
    expect(cleanNote("x".repeat(NOTE_MAX + 50))).toHaveLength(NOTE_MAX);
  });
});
