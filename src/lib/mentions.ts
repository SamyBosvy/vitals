// @mentions in account notes: "@Full Name" anywhere in the text. Pure.
export function mentionsOf(text: string, members: { id: string; full_name: string }[]): string[] {
  const low = text.toLowerCase();
  return members.filter((m) => m.full_name.trim() && low.includes(`@${m.full_name.toLowerCase()}`)).map((m) => m.id);
}
