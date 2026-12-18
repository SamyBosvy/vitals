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

/** Invite links always point at one of this app's own addresses, never at whatever the request claims. */
const APP_ORIGIN = "https://vitals.samybosvy.com";
const OWN_ORIGINS = [
  /^https:\/\/vitals\.samybosvy\.com$/,
  /^https:\/\/vitals-cs\.lovable\.app$/,
  /^https:\/\/[a-z0-9-]+--f23e5158-3017-49e1-9925-46a339ee7f58\.lovable\.app$/,
  /^https:\/\/f23e5158-3017-49e1-9925-46a339ee7f58\.lovableproject\.com$/,
  /^http:\/\/localhost:\d+$/,
];
export function inviteOrigin(origin: string | undefined | null): string {
  return origin && OWN_ORIGINS.some((r) => r.test(origin)) ? origin : APP_ORIGIN;
}
