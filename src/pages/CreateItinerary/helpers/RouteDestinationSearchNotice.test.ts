import { describe, expect, it } from "vitest";
import { routeDistanceWarning, suggestStoredDestination } from "./RouteDestinationSearchNotice";

describe("Route Details destination warning", () => {
  it("uses the configured daily limit and day number", () => {
    expect(routeDistanceWarning({ status: "daily_limit", limit: 425 }, 2)).toContain("425 km per day");
    expect(routeDistanceWarning({ status: "daily_limit", limit: 425 }, 2)).toContain("Day 2");
  });
  it("distinguishes between-locations restriction", () => {
    expect(routeDistanceWarning({ status: "location_limit", limit: 500 }, 1)).toContain("500 km between locations");
  });
  it("never labels missing or unverified locations as exceeding a limit", () => {
    expect(routeDistanceWarning({ status: "not_found" }, 1)).toBeNull();
    expect(routeDistanceWarning({ status: "route_unavailable" }, 1)).toBeNull();
  });
  it("suggests a unique stored spelling without inventing a location", () => {
    expect(suggestStoredDestination("hyderbad", ["Hyderabad", "Chennai"])).toBe("Hyderabad");
    expect(suggestStoredDestination("hyderbad", ["Chennai"])).toBeUndefined();
    expect(suggestStoredDestination("hyder", ["Hyderabad"])).toBeUndefined();
  });
});
