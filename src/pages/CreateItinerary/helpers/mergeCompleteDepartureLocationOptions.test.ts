import { describe, expect, it } from "vitest";
import { mergeCompleteDepartureLocationOptions as combine } from "./mergeCompleteDepartureLocationOptions";
const sources = [
  { id: 1, name: "Chennai International Airport" },
  { id: 2, name: "Chennai Central" },
  { id: 3, name: "Cochin International Airport" },
];
const destinations = [
  { id: 4, name: "Munnar" },
  { id: 5, name: "Alappuzha" },
  { id: 6, name: " CHENNAI   CENTRAL " },
];
describe("departure dropdown: all matched routes before other master locations", () => {
  it("prioritizes Arrival then all matching destinations, then remaining sources", () => {
    expect(combine(sources, destinations, "Cochin International Airport").map(x => x.value))
      .toEqual(["Cochin International Airport", "Munnar", "Alappuzha", "Chennai Central", "Chennai International Airport"]);
  });
  it("does not drop any matching or general locations", () => {
    const names = combine(sources, destinations, "Cochin International Airport").map(x => x.value);
    for (const name of ["Munnar", "Alappuzha", "Chennai International Airport", "Cochin International Airport"]) {
      expect(names).toContain(name);
    }
  });
  it("deduplicates case and spacing, preserving the Source master label", () => {
    const names = combine(sources, destinations, " cochin  INTERNATIONAL airport ").map(x => x.value);
    expect(names[0]).toBe("Cochin International Airport");
    expect(names.filter(x => x.toLowerCase() === "chennai central")).toHaveLength(1);
  });
  it("shows all sources when no source-specific matches are returned", () => {
    expect(combine(sources, [], "Cochin International Airport")).toHaveLength(3);
  });
  it("never fabricates a missing selected location", () => {
    const names = combine(sources, destinations, "Nonexistent Airport").map(x=>x.value);
    expect(names).not.toContain("Nonexistent Airport");
  });
  it("returns empty when both lists are empty", () => {
    expect(combine([], [], "Unknown")).toEqual([]);
  });
});
