import { describe, expect, it } from "vitest";
import { groupOf, parentChoices } from "@/lib/groups";

const a = (id: string, parent: string | null, o: Partial<Parameters<typeof groupOf>[1][number]> = {}) => ({ id, name: id, parent_id: parent, annual_revenue: 100, latestTpv: 10, score: 80, band: "green" as const, stage: "Mature", ...o });

describe("account groups", () => {
  const list = [a("g", null), a("l1", "g", { band: "red", score: 30 }), a("l2", "g", { band: "amber", score: 50 }), a("solo", null), a("gone", "g", { stage: "Churned" })];
  it("rolls up a group from the parent or a location", () => {
    const g = groupOf("l1", list);
    expect(g?.parent.id).toBe("g");
    expect(g?.members.map((m) => m.id)).toEqual(["g", "l1", "l2"]);
    expect([g?.revenue, g?.tpv, g?.avgScore, g?.worst, g?.red]).toEqual([300, 30, 53, "red", 1]);
    expect(groupOf("g", list)?.members).toHaveLength(3);
  });
  it("returns null for a stand-alone account", () => {
    expect(groupOf("solo", list)).toBeNull();
  });
  it("offers only top-level accounts that are not its own locations", () => {
    expect(parentChoices("g", list)).toEqual(["solo"]);
    expect(parentChoices("solo", list)).toEqual(["g"]);
  });
});
