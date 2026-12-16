
 // @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { USER_ROLES } from "../../constants/systemRoles";
import {
  canUseInspectionShortcuts,
  installInspectionDeterrent,
  isInspectionDeterrentEnabled,
  isInspectionShortcut,
} from "./inspectionPolicy";

const key = (value: string, options: KeyboardEventInit = {}) =>
  new KeyboardEvent("keydown", {
    key: value,
    cancelable: true,
    ...options,
  });

describe("inspection UX deterrent", () => {
  it("permits only a non-impersonated, unexpired Admin session", () => {
    for (const role of Object.values(USER_ROLES)) {
      expect(
        canUseInspectionShortcuts(role, true, false, 200, 100)
      ).toBe(role === USER_ROLES.ADMIN);
    }

    expect(canUseInspectionShortcuts(0, false, false, 200, 100)).toBe(false);
    expect(canUseInspectionShortcuts(USER_ROLES.ADMIN, true, true, 200, 100)).toBe(false);
    expect(canUseInspectionShortcuts(USER_ROLES.ADMIN, true, false, 100, 100)).toBe(false);
    expect(canUseInspectionShortcuts(USER_ROLES.ADMIN, true, false, undefined, 100)).toBe(false);
  });

  it("enables restrictions on production and staging DVI hosts; supports local opt-in", () => {
    expect(isInspectionDeterrentEnabled("dvi.travel", true, false)).toBe(true);
    expect(isInspectionDeterrentEnabled("www.dvi.travel", true, false)).toBe(true);
    expect(isInspectionDeterrentEnabled("staging.dvi.travel", true, false)).toBe(true);
    expect(isInspectionDeterrentEnabled("staging.dvi.travel", false, false)).toBe(false);
    expect(isInspectionDeterrentEnabled("localhost", true, false)).toBe(false);
    expect(isInspectionDeterrentEnabled("dvi.travel.example.com", true, false)).toBe(false);
    expect(isInspectionDeterrentEnabled("staging.dvi.travel.example.com", true, false)).toBe(false);
    expect(isInspectionDeterrentEnabled("dvi.travel", false, false)).toBe(false);
    expect(isInspectionDeterrentEnabled("localhost", false, true)).toBe(true);
  });

  it("matches inspection shortcuts but preserves ordinary editing and navigation", () => {
    for (const value of ["i", "j", "c", "k"]) {
      expect(
        isInspectionShortcut(key(value, { ctrlKey: true, shiftKey: true }))
      ).toBe(true);
    }

    expect(isInspectionShortcut(key("F12"))).toBe(true);
    expect(isInspectionShortcut(key("u", { ctrlKey: true }))).toBe(true);
    expect(isInspectionShortcut(key("i", { metaKey: true, altKey: true }))).toBe(true);

    for (const value of ["c", "v", "x", "s", "f", "p", "r"]) {
      expect(
        isInspectionShortcut(key(value, { ctrlKey: true }))
      ).toBe(false);
    }
  });

  it("ignores keyless and malformed keydowns without disrupting later events", () => {
    const cleanup = installInspectionDeterrent(window, () => false);
    try {
      for (const event of [
        new Event("keydown", { cancelable: true }),
        Object.assign(new Event("keydown", { cancelable: true }), { key: 12 }),
      ]) {
        expect(isInspectionShortcut(event as KeyboardEvent)).toBe(false);
        expect(window.dispatchEvent(event)).toBe(true);
      }
      expect(window.dispatchEvent(key("Enter"))).toBe(true);
      expect(window.dispatchEvent(key(" "))).toBe(true);
      expect(window.dispatchEvent(key("F12"))).toBe(false);
    } finally {
      cleanup();
    }
  });

  it("responds to login changes and removes both listeners on cleanup", () => {
    const target = window;
    let admin = false;
    const cleanup = installInspectionDeterrent(target, () => admin);

    const menu = () =>
      new MouseEvent("contextmenu", { cancelable: true });

    try {
      expect(target.dispatchEvent(key("F12"))).toBe(false);
      expect(target.dispatchEvent(menu())).toBe(false);
      expect(target.dispatchEvent(key("c", { ctrlKey: true }))).toBe(true);

      admin = true;

      expect(target.dispatchEvent(key("F12"))).toBe(true);
      expect(target.dispatchEvent(menu())).toBe(true);

      admin = false;

      expect(target.dispatchEvent(key("F12"))).toBe(false);
    } finally {
      cleanup();
    }

    expect(target.dispatchEvent(key("F12"))).toBe(true);
    expect(target.dispatchEvent(menu())).toBe(true);
  });
});
