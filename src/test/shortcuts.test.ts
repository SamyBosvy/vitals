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
  it.each(["Enter", " "])("leaves %j activation to focused controls, including nested targets", (key) => {
    const controls = [
      document.createElement("button"),
      Object.assign(document.createElement("a"), { href: "/demo/accounts/example" }),
      ...["button", "link", "tab", "checkbox", "switch", "radio", "menuitem", "menuitemcheckbox", "menuitemradio"].map((role) => {
        const control = document.createElement("div");
        control.setAttribute("role", role);
        return control;
      }),
    ];
    for (const control of controls) {
      expect(isShortcutEvent(ev({ key, target: control }))).toBe(false);
      const child = document.createElement("span");
      control.append(child);
      expect(isShortcutEvent(ev({ key, target: child }))).toBe(false);
    }
    expect(isShortcutEvent(ev({ key, target: document.body }))).toBe(true);
  });
  it("keeps letter shortcuts on buttons and ignores already handled events", () => {
    expect(isShortcutEvent(ev({ key: "j", target: document.createElement("button") }))).toBe(true);
    expect(isShortcutEvent({ ...ev({ key: "Enter" }), defaultPrevented: true })).toBe(false);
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
