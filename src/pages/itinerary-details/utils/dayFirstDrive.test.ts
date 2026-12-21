import { describe, expect, it } from "vitest";
import type { TravelSegment } from "../itinerary-details.types";
import { getLaterFirstDrive } from "./dayFirstDrive";

const travel = (timeRange: string): TravelSegment => ({
  type: "travel", from: "Hotel", to: "Park", timeRange, distance: "2 km", duration: "14 min",
});

describe("getLaterFirstDrive", () => {
  it("reads the first drive from the saved timeline independently of the day start", () => {
    expect(getLaterFirstDrive({
      startTime: "06:00 AM",
      segments: [
        { type: "start", title: "Breakfast at the hotel", timeRange: "06:00 AM - 07:00 AM" },
        travel("07:00 AM - 07:14 AM"),
        travel("09:00 AM - 09:10 AM"),
      ],
    })).toBe("07:00 AM");
  });

  it("leaves the single time alone when driving starts with the day or no valid first drive exists", () => {
    for (const segments of [[], [travel("08:00 AM - 08:14 AM")], [travel("Unknown"), travel("10:00 AM - 10:15 AM")]]) {
      expect(getLaterFirstDrive({ startTime: "08:00 AM", segments })).toBeNull();
    }
  });
});
