import { describe, expect, it } from "vitest";
import { resolveSelectedDepartureRouteEndpoint as resolve } from "./resolveSelectedDepartureRouteEndpoint";
const master = [{ name: "Cochin International Airport" }, { name: "Chennai Central" }];
describe("selected Departure -> final itinerary route", () => {
  it("uses the existing canonical name when present in Source master", () => {
    expect(resolve(master, "  cochin INTERNATIONAL airport  ")).toEqual({ name: "Cochin International Airport" });
  });
  it("keeps a real selected destination absent from Source master", () => {
    expect(resolve(master, "Munnar")).toEqual({ name: "Munnar" });
  });
  it("does not create an endpoint for a blank selection", () => {
    expect(resolve(master, "  ")).toBeNull();
    expect(resolve(master, undefined)).toBeNull();
  });
  it("does not mutate master locations or add dropdown options", () => {
    expect(resolve(master, "Alappuzha")).toEqual({ name: "Alappuzha" });
    expect(master).toHaveLength(2);
  });
});
