import { describe, expect, it } from "vitest";
import { cinematicStage, cinematicClip, placeTransport } from "./cinematicJourneyPolicy";
describe("cinematic journey policy", () => {
  it("never takes off or completes while either API phase is pending", () => {
    for (const phase of ["saving", "loading-details"] as const)
      for (const intro of [false, true]) for (const outro of [false, true]) for (const reduced of [false, true])
        expect(["arrival", "road"]).toContain(cinematicStage(phase, intro, outro, reduced));
  });
  it("lands, drives, takes off and completes only after arrived", () => {
    expect(cinematicStage("saving", false, false, false)).toBe("arrival");
    expect(cinematicStage("saving", true, false, false)).toBe("road");
    expect(cinematicStage("arrived", true, false, false)).toBe("departure");
    expect(cinematicStage("arrived", true, true, false)).toBe("complete");
    expect(cinematicStage("arrived", false, false, true)).toBe("complete");
  });
  it("selects actual arrival and departure transport rather than assuming an airport", () => {
    expect(placeTransport("Trivandrum, Domestic Airport")).toBe("plane");
    expect(placeTransport("Chennai Egmore")).toBe("train");
    expect(placeTransport("Madurai Bus Stand")).toBe("bus");
    expect(placeTransport("Madurai Hotel")).toBe("car");
    expect(placeTransport("Airport", "train")).toBe("train");
    expect(placeTransport("Airport", "By Road")).toBe("car");
    expect(placeTransport("Terminal 2", "By Flight")).toBe("plane");
    expect(cinematicClip("arrival", "plane")).toBe("arrival");
    expect(cinematicClip("departure", "plane")).toBe("departure");
    expect(cinematicClip("road", "car")).toBe("road");
    expect(cinematicClip("departure", "train")).toBeNull();
  });
});
