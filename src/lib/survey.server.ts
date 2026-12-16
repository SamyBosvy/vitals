// Server-only: signed survey links. The token is an HMAC of the account id with the service key,
// so a link can't be guessed for another merchant and no table is needed.
export async function surveyToken(accountId: string): Promise<string> {
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!key) throw new Error("not configured");
  const { createHmac } = await import("node:crypto");
  return createHmac("sha256", key).update(`vitals-survey:${accountId}`).digest("base64url").slice(0, 32);
}
export async function validToken(accountId: string, token: string): Promise<boolean> {
  const { timingSafeEqual } = await import("node:crypto");
  const expected = Buffer.from(await surveyToken(accountId));
  const got = Buffer.from(token);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
