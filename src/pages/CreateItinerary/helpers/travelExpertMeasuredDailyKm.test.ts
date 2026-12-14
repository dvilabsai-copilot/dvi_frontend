import { describe, expect, it, vi } from "vitest";
import { applyResolvedTravelExpertKm, travelExpertRouteKey, validateTravelExpertDailyKm } from "./travelExpertMeasuredDailyKm";

const route = (km: unknown, via = false, day = 1, from = "Chennai Domestic Airport", to = "Chennai International Airport") => ({
  day, date: "03/12/2026", source: from, next: to, no_of_km: km,
  via_routes: via ? [{ itinerary_via_location_ID: 7 }] : [], via: "",
});

describe("Travel Expert measured daily route guard", () => {
  it("fetches and persists a missing direct distance, rather than skipping it", async () => {
    const resolver = vi.fn().mockResolvedValue(15.7);
    const input = route(0);
    const result = await validateTravelExpertDailyKm([input], resolver);
    expect(result.error).toBe("");
    expect(resolver).toHaveBeenCalledWith(input.source, input.next);
    const payload = { routes: [{ location_name: input.source, next_visiting_location: input.next, itinerary_route_date: "2026-12-03", no_of_km: 0 }] };
    expect(applyResolvedTravelExpertKm(payload, result.resolvedDirectKm).routes[0].no_of_km).toBe(15.7);
    expect(payload.routes[0].no_of_km).toBe(0);
  });

  it("reports an unavailable direct lookup for server verification and still checks known distances", async () => {
    const resolver = vi.fn().mockResolvedValue(0);
    const empty = await validateTravelExpertDailyKm([route(0)], resolver);
    expect(empty.error).toBe("");
    expect(empty.lookupWarnings[0]).toContain("had no road distance");
    resolver.mockRejectedValue(new Error("API 500"));
    const offline = await validateTravelExpertDailyKm([route(0)], resolver);
    expect(offline.lookupWarnings[0]).toContain("could not be checked");
    expect((await validateTravelExpertDailyKm([route(0), route(451, true)], resolver)).error).toContain("exceeds");
  });

  it("never calls a direct resolver for Via Routes; unmeasured Via Routes fail", async () => {
    const resolver = vi.fn().mockResolvedValue(20);
    expect((await validateTravelExpertDailyKm([route(0, true)], resolver)).error).toContain("missing or invalid");
    expect(resolver).not.toHaveBeenCalled();
  });

  it("accepts exactly 450 km but rejects 450.1 km", async () => {
    const resolver = vi.fn();
    expect((await validateTravelExpertDailyKm([route(450, true)], resolver)).error).toBe("");
    expect((await validateTravelExpertDailyKm([route(450.1, true)], resolver)).error).toContain("exceeds");
    expect(resolver).not.toHaveBeenCalled();
  });

  it("counts measured and resolved kilometres together across same-date rows", async () => {
    const first = route(400, false, 1, "A", "B");
    const second = route(0, false, 2, "B", "C");
    const result = await validateTravelExpertDailyKm([first, second], async () => 60);
    expect(result.error).toContain("460.0 km exceeds");
  });

  it("uses calendar date when the day index repeats in additional legs", async () => {
    const first = route(250, false, 1, "A", "B");
    const second = route(250, false, 1, "B", "C");
    expect((await validateTravelExpertDailyKm([first, second], async () => 0)).error).toContain("500.0 km exceeds");
  });

  it("resolves identical missing pairs once but accounts for each travelled segment", async () => {
    const resolver = vi.fn().mockResolvedValue(240);
    const first = route(0);
    const second = route(0);
    expect((await validateTravelExpertDailyKm([first, second], resolver)).error).toContain("480.0 km exceeds");
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it("does not accept invalid, negative or fabricated distances", async () => {
    for (const km of ["not-a-number", -1, "Infinity"]) {
      expect((await validateTravelExpertDailyKm([route(km)], async () => 12)).error).toContain("missing or invalid");
    }
  });

  it("accepts true same-location 0 km on a direct day without a lookup", async () => {
    const resolver = vi.fn();
    expect((await validateTravelExpertDailyKm([route(0, false, 1, "Chennai", "chennai")], resolver)).error).toBe("");
    expect(resolver).not.toHaveBeenCalled();
  });

  it("keeps unrelated payloads and already measured routes unchanged", async () => {
    const r = route(0);
    const result = await validateTravelExpertDailyKm([r], async () => 18);
    const payload = { other: "keep", routes: [{ location_name: r.source, next_visiting_location: r.next, itinerary_route_date: "2026-12-03", no_of_km: 22 }] };
    expect(applyResolvedTravelExpertKm(payload, result.resolvedDirectKm)).toEqual(payload);
    expect(travelExpertRouteKey({ date: "03/12/2026", source: "A", next: "B" })).toBe(travelExpertRouteKey({ itinerary_route_date: "2026-12-03T00:00:00Z", location_name: "A", next_visiting_location: "B" }));
  });
});
