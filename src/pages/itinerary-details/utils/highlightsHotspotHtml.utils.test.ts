import { describe, expect, it } from "vitest";
import { buildHighlightsHotspotDetailsHtml } from "./highlightsHotspotHtml.utils";

const days = [
  {
    dayNumber: 1,
    date: "2027-01-02T12:00:00",
    startTime: "12:00 PM",
    endTime: "08:00 PM",
    departure: "Bangalore",
    arrival: "Coorg",
    viaRoutes: [{ name: "Mysore" }],
    segments: [
      { type: "travel", name: "Road transfer", description: "Travel description" },
      { type: "attraction", name: "Temple & Lake", duration: "20 Min", description: "Long description" },
      { type: "attraction", name: "Abbey Falls", duration: "1 Hours" },
    ],
  },
  {
    dayNumber: 2,
    date: "2027-01-03T12:00:00",
    startTime: "08:00 AM",
    endTime: "12:00 PM",
    departure: "Coorg",
    arrival: "Bangalore",
    segments: [{ type: "travel", name: "Airport transfer" }],
  },
];

describe("Transport Only highlights body", () => {
  it("renders compact attraction names and durations instead of paragraphs", () => {
    const html = buildHighlightsHotspotDetailsHtml(days, { vehicleOnlyBody: true });

    expect(html).toContain("Day 1");
    expect(html).toContain("Bangalore → Via Mysore → Coorg");
    expect(html).toContain("<b>Temple &amp; Lake</b> - 20 Min, <b>Abbey Falls</b> - 1 Hours");
    expect(html).not.toContain("Long description");
    expect(html).not.toContain("Road transfer");
    expect(html).not.toContain("Hotspot Details\n  </div>");
  });

  it("keeps transfer-only days without inventing hotel checkout", () => {
    const html = buildHighlightsHotspotDetailsHtml(days, { vehicleOnlyBody: true });

    expect(html).toContain("Day 2");
    expect(html).toContain("No Hotspot Details Available");
    expect(html).not.toContain("After check out");
  });

  it("preserves the existing default Hotel + Vehicle output", () => {
    const html = buildHighlightsHotspotDetailsHtml(days);

    expect(html).toContain("Hotspot Details\n  </div>");
    expect(html).toContain("After check out proceed to Bangalore");
  });
});
