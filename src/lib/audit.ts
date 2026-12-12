// Audit log rows → plain-language changes. Pure, no browser APIs.
export type AuditEntity = "account" | "signals" | "renewal_outcome";
export type AuditRow = { id: number; account_id: string | null; entity: string; action: string; changes: unknown; changed_by: string | null; changed_at: string };
export type FieldKind = "money" | "date" | "member" | "percent" | "number" | "bool" | "stage" | "outcome" | "reason" | "billing" | "segment" | "text";
export type Change = { field: string; kind: FieldKind; from: unknown; to: unknown };

/** How each audited field is shown. Fields not listed show as plain text. */
export const FIELD_KIND: Record<string, FieldKind> = {
  owner_id: "member", annual_revenue: "money", previous_revenue: "money", new_revenue: "money",
  renewal_date: "date", churned_on: "date", recorded_on: "date",
  chargeback_rate: "percent", csat: "number", nps: "number", complaints: "number", tickets_opened: "number", tickets_escalated: "number", logins_per_week: "number",
  main_contact_left: "bool", stage: "stage", outcome: "outcome", churn_reason: "reason", billing_status: "billing", segment: "segment",
};

/** The field changes of one row, in a stable order; tolerates malformed JSON. */
export function changesOf(row: Pick<AuditRow, "changes">): Change[] {
  const c = row.changes;
  if (!c || typeof c !== "object" || Array.isArray(c)) return [];
  return Object.entries(c as Record<string, unknown>)
    .map(([field, v]) => {
      const pair = v && typeof v === "object" ? (v as { from?: unknown; to?: unknown }) : {};
      return { field, kind: FIELD_KIND[field] ?? "text", from: pair.from ?? null, to: pair.to ?? null };
    })
    .sort((a, b) => a.field.localeCompare(b.field));
}

export type AuditFilter = { entity: "all" | AuditEntity; who: string; days: number | null; accountIds: ReadonlySet<string> | null };

/** Filters rows by entity, author ("all" or a member id), age in days and matching accounts. */
export function filterAudit<R extends AuditRow>(rows: R[], f: AuditFilter, nowMs: number): R[] {
  const since = f.days === null ? -Infinity : nowMs - f.days * 86_400_000;
  return rows.filter((r) =>
    (f.entity === "all" || r.entity === f.entity) &&
    (f.who === "all" || r.changed_by === f.who) &&
    Date.parse(r.changed_at) >= since &&
    (!f.accountIds || (r.account_id !== null && f.accountIds.has(r.account_id))),
  );
}
