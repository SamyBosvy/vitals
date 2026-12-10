export const MAIN_WS = "00000000-0000-0000-0000-000000000001";
export const DEMO_WS = "00000000-0000-0000-0000-0000000000de";

export const PRODUCTS = ["card_reader", "online_checkout", "invoicing"] as const;
export type ProductKey = (typeof PRODUCTS)[number];
export const SECTORS = ["cafe", "retail", "beauty", "trades", "ecommerce", "services"] as const;
export const B2B_SECTORS: readonly string[] = ["trades", "services"];
export const SECTOR_MCC: Record<string, string> = {
  cafe: "5812",
  retail: "5651",
  beauty: "7230",
  trades: "1711",
  ecommerce: "5399",
  services: "8931",
};
export const STAGES = ["Onboarding", "Adoption", "Mature", "At risk", "Churned"] as const;
export const SEGMENTS = ["SMB", "Mid-market"] as const;
export const PLANS = ["Starter", "Growth", "Scale"] as const;
export const ENTRY_PLAN = "Starter";
export const COUNTRIES = ["FR", "BE", "IE", "NL", "ES"] as const;
export const CHURN_REASONS = [
  "Price",
  "Missing feature",
  "Poor adoption",
  "Support experience",
  "Moved to competitor",
  "Went out of business",
  "Acquired",
  "Other",
] as const;
export const OUTCOMES = ["Renewed", "Downgraded", "Expanded", "Churned"] as const;
export const ACTIVITY_TYPES = ["note", "call", "meeting", "qbr", "email"] as const;
export const SITUATIONS = ["check_in", "at_risk", "renewal", "expansion", "win_back"] as const;
export type Situation = (typeof SITUATIONS)[number];
