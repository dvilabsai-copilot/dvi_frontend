import { describe, expect, it } from "vitest";
import { normalizeConfirmedTimelineToSegments } from "./timeline.utils";
import type { AttractionSegment } from "../itinerary-details.types";

describe("Hotspot disclaimer timeline refresh", () => {
  const row = { type: "attraction", hotspot_ID: 5, name: "Temple" };
  const old: AttractionSegment = {
    type: "attraction", name: "Temple", description: "Old description", hotspotId: 5,
    disclaimer: "Old note", visitTime: "", duration: "", amount: null, image: null,
  };
  it("reads the respective attraction disclaimer and trims whitespace", () => {
    const rows = normalizeConfirmedTimelineToSegments([
      { ...row, disclaimer: "  New note  " },
      { ...row, hotspot_ID: 6, disclaimer: "   " },
    ]);
    expect(rows).toMatchObject([{ disclaimer: "New note" }, { disclaimer: null }]);
  });
  it("preserves legacy rows but never resurrects an explicitly cleared disclaimer", () => {
    const context = { existingSegments: [old] };
    expect(normalizeConfirmedTimelineToSegments([row], context)[0]).toMatchObject({ disclaimer: "Old note" });
    expect(normalizeConfirmedTimelineToSegments([{ ...row, disclaimer: null }], context)[0]).toMatchObject({ disclaimer: null });
    expect(normalizeConfirmedTimelineToSegments([{ ...row, hotspot_ID: 6 }], context)[0]).toMatchObject({ disclaimer: null });
  });
});
