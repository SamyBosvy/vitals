// Who may register and with which role. The owner is decided only by the OWNER_EMAIL secret.
export type AppRole = "owner" | "csm" | "viewer";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isOwnerEmail(email: string, ownerEmail: string | undefined): boolean {
  if (!ownerEmail) return false;
  const o = normalizeEmail(ownerEmail);
  return o.length > 0 && normalizeEmail(email) === o;
}

/** Invites can only grant CSM or Viewer; "owner" is never accepted from an invite. */
export function inviteRole(role: string): "csm" | "viewer" {
  return role === "viewer" ? "viewer" : "csm";
}
