// CSV rows to database rows for accounts, products and contacts. Pure: validation only, no writes.
import { COUNTRIES, PLANS, PRODUCTS, SECTORS, SECTOR_MCC, SEGMENTS, STAGES } from "./constants";

type Row = Record<string, string>;
const v = (r: Row, k: string) => (r[k] ?? "").trim();
const num = (x: string) => (x !== "" && Number.isFinite(Number(x.replace(",", "."))) ? Number(x.replace(",", ".")) : undefined);
const date = (x: string) => (/^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined);
const bool = (x: string) => ["yes", "true", "1", "oui", "y"].includes(x.toLowerCase());
const oneOf = <T extends string>(list: readonly T[], x: string): T | undefined => list.find((o) => o.toLowerCase() === x.toLowerCase());

export const IMPORT_COLUMNS = {
  accounts: "name,sector,segment,country,language,plan,annual_revenue,contract_start,renewal_date,stage,owner_email",
  products: "account,product,activated_on,monthly_tpv,active_30d",
  contacts: "account,name,role,email,is_owner,is_decision_maker",
} as const;
export const IMPORT_EXAMPLES = {
  accounts: "Café du Port,cafe,SMB,FR,FR,Starter,4200,2025-03-01,2026-03-01,Adoption,",
  products: "Café du Port,card_reader,2025-03-05,18500,yes",
  contacts: "Café du Port,Camille Durand,Owner,camille@cafeduport.example,yes,yes",
} as const;

export type AccountImport = {
  name: string; sector: string; mcc: string | null; segment: string; country: string; language: string; plan: string;
  annual_revenue: number; contract_start: string | null; renewal_date: string | null; stage: string; owner_email: string;
};
export function accountFromCsv(r: Row): AccountImport | null {
  const name = v(r, "name").slice(0, 120);
  if (!name) return null;
  const sector = oneOf(SECTORS, v(r, "sector")) ?? "retail";
  const stage = oneOf(STAGES, v(r, "stage"));
  return {
    name,
    sector,
    mcc: SECTOR_MCC[sector] ?? null,
    segment: oneOf(SEGMENTS, v(r, "segment")) ?? "SMB",
    country: oneOf(COUNTRIES, v(r, "country")) ?? "FR",
    language: v(r, "language").toUpperCase() === "FR" ? "FR" : "EN",
    plan: oneOf(PLANS, v(r, "plan")) ?? "Starter",
    annual_revenue: Math.max(0, num(v(r, "annual_revenue")) ?? 0),
    contract_start: date(v(r, "contract_start")) ?? null,
    renewal_date: date(v(r, "renewal_date")) ?? null,
    // Churn is recorded through a renewal outcome, never by import.
    stage: stage && stage !== "Churned" ? stage : "Onboarding",
    owner_email: v(r, "owner_email").toLowerCase(),
  };
}

/** For an account that already exists: only the columns the file really fills, so a partial file never resets the rest. */
export function accountUpdateFromCsv(r: Row): Partial<Omit<AccountImport, "name" | "owner_email">> {
  const out: Partial<Omit<AccountImport, "name" | "owner_email">> = {};
  const sector = oneOf(SECTORS, v(r, "sector"));
  if (sector) { out.sector = sector; out.mcc = SECTOR_MCC[sector] ?? null; }
  const segment = oneOf(SEGMENTS, v(r, "segment"));
  if (segment) out.segment = segment;
  const country = oneOf(COUNTRIES, v(r, "country"));
  if (country) out.country = country;
  const language = oneOf(["EN", "FR"], v(r, "language"));
  if (language) out.language = language;
  const plan = oneOf(PLANS, v(r, "plan"));
  if (plan) out.plan = plan;
  const revenue = num(v(r, "annual_revenue"));
  if (revenue !== undefined && revenue >= 0) out.annual_revenue = revenue;
  const start = date(v(r, "contract_start"));
  if (start) out.contract_start = start;
  const renewal = date(v(r, "renewal_date"));
  if (renewal) out.renewal_date = renewal;
  const stage = oneOf(STAGES, v(r, "stage"));
  if (stage && stage !== "Churned") out.stage = stage;
  return out;
}

/** Keeps the last row per key: one upsert cannot touch the same database row twice. */
export function lastPerKey<T>(rows: T[], key: (r: T) => string): T[] {
  return [...new Map(rows.map((r) => [key(r), r])).values()];
}

export type ProductImport = { account: string; product: string; activated_on: string | null; monthly_tpv: number; active_30d: boolean };
export function productFromCsv(r: Row): ProductImport | null {
  const product = oneOf(PRODUCTS, v(r, "product"));
  const account = v(r, "account");
  if (!product || !account) return null;
  return { account, product, activated_on: date(v(r, "activated_on")) ?? null, monthly_tpv: Math.max(0, num(v(r, "monthly_tpv")) ?? 0), active_30d: v(r, "active_30d") === "" ? true : bool(v(r, "active_30d")) };
}

export type ContactImport = { account: string; name: string; role: string; email: string; is_owner: boolean; is_decision_maker: boolean };
export function contactFromCsv(r: Row): ContactImport | null {
  const name = v(r, "name").slice(0, 120);
  const account = v(r, "account");
  const email = v(r, "email").toLowerCase().slice(0, 255);
  if (!name || !account) return null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { account, name, role: v(r, "role").slice(0, 120), email, is_owner: bool(v(r, "is_owner")), is_decision_maker: bool(v(r, "is_decision_maker")) };
}
