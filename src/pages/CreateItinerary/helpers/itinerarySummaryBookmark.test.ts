// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { openItinerarySummaryBookmark, findItinerarySummaryBookmark, getItinerarySummaryEditSection, getItinerarySummaryBookmarkSelector } from "./itinerarySummaryBookmark";

describe("itinerary summary bookmarks", () => {
  it.each(["rooms", "dates"] as const)("recognizes %s for an existing itinerary", section => {
    expect(getItinerarySummaryEditSection("?id=132898&dviEditSection=" + section)).toBe(section);
  });
  it.each(["", "?id=132898", "?dviEditSection=rooms", "?id=0&dviEditSection=rooms", "?id=1.5&dviEditSection=dates", "?id=132898&dviEditSection=unknown"])("ignores invalid or ordinary navigation: %s", search => {
    expect(getItinerarySummaryEditSection(search)).toBeNull();
  });
  it("uses the existing room and date targets for Tours and Cabs", () => {
    expect(getItinerarySummaryBookmarkSelector("rooms", false)).toContain('[data-field="rooms"]');
    expect(getItinerarySummaryBookmarkSelector("rooms", true)).toContain('data-dvi-transport-trip-guests');
    expect(getItinerarySummaryBookmarkSelector("dates", false)).toContain('Arrival and departure details');
    expect(getItinerarySummaryBookmarkSelector("dates", true)).toBe('[data-field="tripStartDate"]');
  });
  it("selects a visible field inside the requested form, not another route or hidden field", () => {
    const root = document.createElement("div");
    root.innerHTML = '<div data-dvi-te-tours-guest-row="true"><div data-field="rooms"></div><div data-field="rooms"></div></div>';
    const fields = root.querySelectorAll<HTMLElement>('[data-field="rooms"]');
    vi.spyOn(fields[0], "getClientRects").mockReturnValue([] as unknown as DOMRectList);
    vi.spyOn(fields[1], "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    expect(findItinerarySummaryBookmark(root,"rooms",false)).toBe(fields[1]);
    expect(findItinerarySummaryBookmark(document.createElement("div"),"rooms",false)).toBeUndefined();
  });
});


describe("open the bookmarked editor", () => {
  function fieldWith(markup: string) {
    const field = document.createElement("div");
    field.innerHTML = markup;
    Object.defineProperty(field, "scrollIntoView", { value: vi.fn() });
    for (const control of field.querySelectorAll<HTMLElement>("button,input")) {
      vi.spyOn(control, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
      vi.spyOn(control, "click");
      vi.spyOn(control, "focus");
    }
    return field;
  }
  it("opens the Tours room dialog, not another button", () => {
    const field = fieldWith('<button>Other</button><button aria-controls="te-tours-rooms-guests-panel" aria-expanded="false">Rooms</button>');
    const [other, trigger] = field.querySelectorAll("button");
    expect(openItinerarySummaryBookmark(field, "rooms", false)).toBe(true);
    expect(trigger.click).toHaveBeenCalledTimes(1);
    expect(other.click).not.toHaveBeenCalled();
  });
  it("opens the actual arrival calendar instead of the time picker", () => {
    const field = fieldWith('<button aria-label="Arrival time">Time</button><button aria-label="Check-In: 15 Dec 2026" aria-expanded="false">Date</button>');
    const [other, trigger] = field.querySelectorAll("button");
    expect(openItinerarySummaryBookmark(field, "dates", false)).toBe(true);
    expect(trigger.click).toHaveBeenCalledTimes(1);
    expect(other.click).not.toHaveBeenCalled();
  });
  it("opens the Cabs calendar", () => {
    const field = fieldWith('<button aria-haspopup="dialog" aria-expanded="false">Trip dates</button>');
    expect(openItinerarySummaryBookmark(field, "dates", true)).toBe(true);
    expect(field.querySelector("button")!.click).toHaveBeenCalledTimes(1);
  });
  it("never toggles an already-open dialog closed", () => {
    const field = fieldWith('<button aria-controls="te-tours-rooms-guests-panel" aria-expanded="true">Rooms</button>');
    expect(openItinerarySummaryBookmark(field, "rooms", false)).toBe(true);
    expect(field.querySelector("button")!.click).not.toHaveBeenCalled();
  });
  it("focuses Cabs guest inputs without clicking increment or decrement", () => {
    const field = fieldWith('<button>Minus</button><input type="number" value="2"><button>Plus</button>');
    expect(openItinerarySummaryBookmark(field, "rooms", true)).toBe(true);
    expect(field.querySelector("input")!.focus).toHaveBeenCalled();
    expect(field.querySelector("input")!.value).toBe("2");
    for (const button of field.querySelectorAll("button")) expect(button.click).not.toHaveBeenCalled();
  });
  it("does not click a missing, disabled or hidden trigger", () => {
    const field = fieldWith('<button aria-label="Check-In: date" disabled>Date</button>');
    expect(openItinerarySummaryBookmark(field, "dates", false)).toBe(false);
    const trigger = field.querySelector("button")!;
    trigger.disabled = false;
    vi.mocked(trigger.getClientRects).mockReturnValue([] as unknown as DOMRectList);
    expect(openItinerarySummaryBookmark(field, "dates", false)).toBe(false);
    expect(openItinerarySummaryBookmark(field, "rooms", false)).toBe(false);
    expect(trigger.click).not.toHaveBeenCalled();
  });
  it("respects the save lock", () => {
    const field = fieldWith('<button aria-label="Check-In: date">Date</button>');
    field.setAttribute("inert", "");
    expect(openItinerarySummaryBookmark(field, "dates", false)).toBe(false);
    expect(field.querySelector("button")!.click).not.toHaveBeenCalled();
  });
});
