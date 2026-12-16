import { describe, expect, it } from "vitest";
import { dealsOf, pipelineOf } from "@/lib/pipeline";

const run = (id: string, acc: string, started: string, status = "active", open = false) => ({ id, account_id: acc, started_on: started, status, open });

describe("expansion pipeline", () => {
  it("classifies each Expansion run", () => {
    const products = [{ account_id: "w", product: "invoicing", activated_on: "2026-06-20" }, { account_id: "late", product: "invoicing", activated_on: "2026-12-01" }];
    const deals = dealsOf([run("1", "w", "2026-06-01"), run("2", "c", "2026-06-01", "cancelled"), run("3", "p", "2026-12-01", "active", true), run("4", "late", "2026-06-01"), run("5", "done", "2026-11-01")], products, "2026-12-16");
    expect(deals.map((d) => d.stage)).toEqual(["won", "lost", "pitched", "lost", "lost"]);
    expect(deals[0]).toMatchObject({ product: "invoicing", closed: "2026-06-20" });
  });
  it("counts the funnel and the win rate", () => {
    const deals = [
      { accountId: "a", stage: "pitched" as const, started: "2026-12-01", product: null, closed: null },
      { accountId: "b", stage: "won" as const, started: "2026-05-01", product: "x", closed: "2026-05-20" },
      { accountId: "c", stage: "lost" as const, started: "2026-04-01", product: null, closed: null },
      { accountId: "d", stage: "lost" as const, started: "2025-01-01", product: null, closed: null },
    ];
    const p = pipelineOf([{ accountId: "a", estimate: 100 }, { accountId: "c", estimate: 50 }, { accountId: "e", estimate: 25 }], deals, "2026-12-16");
    expect([p.identified, p.identifiedValue, p.pitched, p.pitchedValue, p.won, p.lost, p.winRate]).toEqual([2, 75, 1, 100, 1, 1, 50]);
    expect(p.stageOf.get("c")).toBe("identified");
  });
});
