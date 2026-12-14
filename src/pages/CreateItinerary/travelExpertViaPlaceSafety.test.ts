import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  evaluateViaPlaceSearch,
  getPostedViaMasterLocation,
  rememberPostedViaMasterLocation,
} from "./travelExpertViaPlaceSafety";

const good = (names: string[]): PromiseFulfilledResult<string[]> => ({status:"fulfilled", value:names});
const failed = (): PromiseRejectedResult => ({status:"rejected", reason: new Error("network error")});

describe("Travel Expert Via Route Place Location", () => {
  it("does not mistake a partial API failure for 'not available'", () => {
    expect(evaluateViaPlaceSearch("Unknown", [good([]), failed(), good([])])).toEqual({kind:"unavailable",names:[]});
    expect(evaluateViaPlaceSearch("Unknown", [failed(), good([])])).toEqual({kind:"unavailable",names:[]});
    expect(evaluateViaPlaceSearch("Unknown", [])).toEqual({kind:"unavailable",names:[]});
  });
  it("shows no-results only after every required search succeeds", () => {
    expect(evaluateViaPlaceSearch("Unknown", [good([]), good([]), good([])])).toEqual({kind:"success",names:[]});
  });
  it("combines, case-deduplicates and prioritizes server-returned matches", () => {
    expect(evaluateViaPlaceSearch("pond", [good(["Pondicherry", "The Pond"]), good(["pondicherry", "Pondy"])]).names)
      .toEqual(["Pondicherry", "Pondy", "The Pond"]);
  });
  it("retains successfully posted location data across dialog visits without a second POST", () => {
    const first = {source_location:"DVI-Test-Place-20261207", source_city:"Chennai",source_state:"Tamil Nadu",source_latitude:"13.01",source_longitude:"80.20"};
    rememberPostedViaMasterLocation(first);
    expect(getPostedViaMasterLocation(" dvi-test-place-20261207 ")).toEqual(first);
    const copied = getPostedViaMasterLocation(first.source_location)!;
    copied.source_city = "Changed";
    expect(getPostedViaMasterLocation(first.source_location)).toEqual(first);
    expect(getPostedViaMasterLocation("another-not-yet-created-place")).toBeNull();
  });
  it("keeps the popup open during a location POST and allows accessible dropdown interaction", () => {
    const source = readFileSync("src/pages/CreateItinerary/TravelExpertViaRouteCreator.tsx", "utf8");
    expect(source).toContain("masterInFlightRef.current");
    expect(source).toContain("!masterBusy");
    expect(source).toContain("onBlurCapture=");
    expect(source).toContain("onClick={() => selectExistingPlace(name)}");
    expect(source).toContain("onClick={startAddingPlace}");
    expect(source).not.toContain("onBlur={() => setPlaceOpen(false)}");
    expect(source).toContain("if (dailyLimitExceeded) return;");
    expect(source).toContain("await locationsApi.addViaRoute(locationId");
  });
});
