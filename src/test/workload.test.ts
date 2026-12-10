import { describe, expect, it } from "vitest";
import { LOAD, loadOf, movable, pointsOf, suggestMoves, type LoadAccount } from "@/lib/workload";

const acc = (id: string, owner_id: string, band: LoadAccount["band"] = "green", extra: Partial<LoadAccount> = {}): LoadAccount => ({ id, owner_id, annual_revenue: 1000, band, renewalInDays: 200, openAlerts: 0, playbookRunning: false, ...extra });

describe("workload", () => {
  it("scores an account by band and renewal", () => {
    expect(pointsOf(acc("a", "u1"))).toBe(LOAD.perAccount);
    expect(pointsOf(acc("a", "u1", "red", { renewalInDays: 30 }))).toBe(LOAD.perAccount + LOAD.red + LOAD.renewalIn90Days);
  });
  it("applies moves to the load", () => {
    const list = [acc("a", "u1", "red"), acc("b", "u1"), acc("c", "u2")];
    const before = loadOf(list, ["u1", "u2"]);
    const after = loadOf(list, ["u1", "u2"], new Map([["b", "u2"]]));
    expect(before.map((l) => l.accounts)).toEqual([2, 1]);
    expect(after.map((l) => l.accounts)).toEqual([1, 2]);
    expect(after[0]?.red).toBe(1);
  });
  it("never suggests accounts renewing soon, in a playbook or with open alerts", () => {
    expect(movable(acc("a", "u1", "green", { renewalInDays: 40 }))).toBe(false);
    expect(movable(acc("a", "u1", "green", { playbookRunning: true }))).toBe(false);
    expect(movable(acc("a", "u1", "green", { openAlerts: 1 }))).toBe(false);
    expect(movable(acc("a", "u1", "green", { renewalInDays: -10 }))).toBe(true);
  });
  it("narrows the gap between the busiest and least busy CSM", () => {
    const list = [...Array.from({ length: 10 }, (_, i) => acc(`x${i}`, "u1")), acc("y", "u2"), acc("z", "u3")];
    const moves = suggestMoves(list, ["u1", "u2", "u3"]);
    const after = loadOf(list, ["u1", "u2", "u3"], moves).map((l) => l.points);
    expect(Math.max(...after) - Math.min(...after)).toBeLessThanOrEqual(2);
    expect([...moves.values()].every((o) => o !== "u1")).toBe(true);
  });
  it("leaves a balanced book alone", () => {
    expect(suggestMoves([acc("a", "u1"), acc("b", "u2")], ["u1", "u2"]).size).toBe(0);
  });
});
