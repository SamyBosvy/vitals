import { describe, expect, it } from "vitest";
import { GO, endGo, isGoPending, isShortcutEvent, startGo, stepIndex } from "@/lib/shortcuts";

const ev = (over: Partial<{ key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: unknown }> = {}) => ({ key: "j", ctrlKey: false, metaKey: false, altKey: false, target: { tagName: "BODY" } as unknown as EventTarget, ...over }) as Parameters<typeof isShortcutEvent>[0];

describe("shortcuts", () => {
  it("ignores typing in fields and modified keys", () => {
    expect(isShortcutEvent(ev())).toBe(true);
    expect(isShortcutEvent(ev({ target: { tagName: "INPUT" } }))).toBe(false);
    expect(isShortcutEvent(ev({ target: { tagName: "DIV", isContentEditable: true } }))).toBe(false);
    expect(isShortcutEvent(ev({ metaKey: true }))).toBe(false);
  });
  it("moves through a list without running off either end", () => {
    expect(stepIndex(-1, "j", 3)).toBe(0);
    expect(stepIndex(-1, "k", 3)).toBe(2);
    expect(stepIndex(2, "j", 3)).toBe(2);
    expect(stepIndex(0, "k", 3)).toBe(0);
    expect(stepIndex(0, "j", 0)).toBe(-1);
  });
  it("keeps a g sequence open for a short time", () => {
    startGo(1000);
    expect(isGoPending(2000)).toBe(true);
    expect(isGoPending(3000)).toBe(false);
    endGo();
    expect(isGoPending(1001)).toBe(false);
    expect(GO["a"]?.to).toBe("/$mode/accounts");
  });
});
