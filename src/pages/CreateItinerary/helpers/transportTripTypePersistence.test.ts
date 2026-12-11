import { describe, expect, it } from "vitest";
import { readSavedTransportTripType, transportTripTypePlanField } from "./transportTripTypePersistence";

describe("Cabs Trip Type persisted save/reopen contract", () => {
  it.each(["local", "outstation", "transfer"] as const)("save and reopen %s without losing mode", (mode) => {
    const saved = transportTripTypePlanField("vehicle", mode);
    expect(saved).toEqual({ transport_trip_type: mode });
    expect(readSavedTransportTripType(saved.transport_trip_type)).toBe(mode);
  });
  it("older itineraries restore Out Station", () => {
    expect(readSavedTransportTripType(undefined)).toBe("outstation");
    expect(readSavedTransportTripType(null)).toBe("outstation");
    expect(readSavedTransportTripType("unexpected")).toBe("outstation");
  });
  it("hotel and hotel+vehicle paths do not emit Cabs-only metadata", () => {
    expect(transportTripTypePlanField("hotel", "local")).toEqual({});
    expect(transportTripTypePlanField("both", "transfer")).toEqual({});
  });
  it("each saved leg restores its own selection independently", () => {
    const savedLegs = ["local", "transfer", "outstation"] as const;
    expect(savedLegs.map(mode => readSavedTransportTripType(transportTripTypePlanField("vehicle", mode).transport_trip_type))).toEqual(savedLegs);
  });
});
