import { describe, expect, it } from "vitest";
import { prioritizeExistingItineraryLocation } from "./prioritizeExistingItineraryLocation";

const options = [
  { value: "Chennai International Airport", label: "Chennai International Airport" },
  { value: "Chennai Central", label: "Chennai Central" },
  { value: "Cochin International Airport", label: "Cochin International Airport" },
];

describe("arrival/departure route location consistency", () => {
  it("places the selected Arrival first in Departure choices", () => {
    expect(prioritizeExistingItineraryLocation(options, "Cochin International Airport").map(x => x.value))
      .toEqual(["Cochin International Airport", "Chennai International Airport", "Chennai Central"]);
  });
  it("matches harmless case and whitespace differences", () => {
    expect(prioritizeExistingItineraryLocation(options, " COCHIN   international airport ")[0].value)
      .toBe("Cochin International Airport");
  });
  it("keeps all original choices and never duplicates a place", () => {
    const output = prioritizeExistingItineraryLocation(options, "Cochin International Airport");
    expect(output).toHaveLength(options.length);
    expect(new Set(output.map(x => x.value)).size).toBe(options.length);
  });
  it("never fabricates a location that the system did not return", () => {
    expect(prioritizeExistingItineraryLocation(options, "Imaginary Airport")).toBe(options);
  });
  it("retains existing sort order when Arrival is empty or already first", () => {
    expect(prioritizeExistingItineraryLocation(options, "")).toBe(options);
    expect(prioritizeExistingItineraryLocation(options, options[0].value)).toBe(options);
  });
});
