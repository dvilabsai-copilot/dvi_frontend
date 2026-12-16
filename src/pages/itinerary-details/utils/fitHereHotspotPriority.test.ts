import { describe, expect, it } from "vitest";
import { fitHerePriorityView } from "./fitHereHotspotPriority";

const input = [
  { id: 5, priority: 5 }, { id: 3, hotspot_priority: 3 },
  { id: 1, hotspotPriority: 1 }, { id: 4, priority: 3 },
  { id: 2, priority: 2 }, { id: 6, priority: 0 }, { id: 7 },
];
const ids = (result: ReturnType<typeof fitHerePriorityView<(typeof input)[number]>>) => result.cards.map(h => h.id);

describe("Fit Here hotspot priority display", () => {
  it("shows all rank values 1–3, including ties, without modifying input", () => {
    const view = fitHerePriorityView(input, true, false, "");
    expect(ids(view)).toEqual([3, 1, 4, 2]);
    expect(view.canToggle).toBe(true);
    expect(input.map(h => h.id)).toEqual([5, 3, 1, 4, 2, 6, 7]);
  });
  it("reveals every remaining item in the active tab", () => {
    expect(ids(fitHerePriorityView(input, true, true, ""))).toEqual([3, 1, 4, 2, 5, 6, 7]);
  });
  it("leaves searches and unaffected workflows unchanged", () => {
    expect(fitHerePriorityView(input, false, false, "").cards).toBe(input);
    expect(fitHerePriorityView(input, true, false, "temple").cards).toBe(input);
    expect(fitHerePriorityView(input, true, false, "temple").canToggle).toBe(false);
  });
  it("keeps Add More available if no top priority exists", () => {
    const view = fitHerePriorityView([{ id: 5, priority: 5 }], true, false, "");
    expect(view.cards).toEqual([]); expect(view.canToggle).toBe(true);
  });
  it("does not show an unnecessary toggle for a top-only or empty tab", () => {
    expect(fitHerePriorityView([{ priority: 1 }], true, false, "").canToggle).toBe(false);
    expect(fitHerePriorityView([], true, false, "").canToggle).toBe(false);
  });
  it("preserves upstream availability ordering instead of moving closed priority 1 above available priority 2", () => {
    const ordered = [{ id: 20, priority: 2, availabilityStatus: "AVAILABLE" },
      { id: 30, priority: 3, availabilityStatus: "AVAILABLE" },
      { id: 10, priority: 1, availabilityStatus: "CLOSED_ON_ROUTE_DATE" }];
    expect(fitHerePriorityView(ordered, true, false, "").cards.map(h => h.id)).toEqual([20, 30, 10]);
  });
});
