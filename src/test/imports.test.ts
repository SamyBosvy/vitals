import { describe, expect, it } from "vitest";
import { accountFromCsv, contactFromCsv, productFromCsv } from "@/lib/imports";

describe("CSV import rows", () => {
  it("reads an account and fills safe defaults", () => {
    const a = accountFromCsv({ name: " Café du Port ", sector: "CAFE", segment: "", country: "fr", language: "fr", plan: "growth", annual_revenue: "4 200".replace(" ", ""), contract_start: "2025-03-01", renewal_date: "bad", stage: "Churned", owner_email: "Liam@X.example" });
    expect(a).toMatchObject({ name: "Café du Port", sector: "cafe", mcc: "5812", segment: "SMB", country: "FR", language: "FR", plan: "Growth", annual_revenue: 4200, renewal_date: null, stage: "Onboarding", owner_email: "liam@x.example" });
  });
  it("skips an account without a name", () => expect(accountFromCsv({ name: "" })).toBeNull());
  it("reads a product and rejects unknown products", () => {
    expect(productFromCsv({ account: "A", product: "card_reader", monthly_tpv: "18500", active_30d: "no" })).toEqual({ account: "A", product: "card_reader", activated_on: null, monthly_tpv: 18500, active_30d: false });
    expect(productFromCsv({ account: "A", product: "crypto" })).toBeNull();
  });
  it("reads a contact and rejects a bad email", () => {
    expect(contactFromCsv({ account: "A", name: "Camille", email: "C@x.example", is_owner: "oui" })).toMatchObject({ email: "c@x.example", is_owner: true, is_decision_maker: false });
    expect(contactFromCsv({ account: "A", name: "Camille", email: "nope" })).toBeNull();
  });
});
