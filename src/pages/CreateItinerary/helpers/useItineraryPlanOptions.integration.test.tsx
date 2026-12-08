// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useItineraryPlanOptions } from "./useItineraryPlanOptions";
const fakeFetch = vi.hoisted(() => vi.fn());
vi.mock("@/services/itineraryDropdownsMock", () => ({ fetchLocations: fakeFetch }));
const common = {
  agents: [],
  locations: [{ id: 1, name: "Cochin International Airport" }, { id: 2, name: "Chennai International Airport" }],
  hotelCategoryOptions: [], hotelFacilityOptions: [], nationalities: [],
};
const names = (items: Array<{ value: string }>) => items.map((i) => i.value);
beforeEach(() => fakeFetch.mockReset());
describe("Departure location options hook (all four itinerary roles)", () => {
  it("exposes an API error and allows Retry without hiding the master list", async () => {
    fakeFetch.mockRejectedValueOnce(new Error("network unavailable"))
      .mockResolvedValueOnce([{ id: 3, name: "Munnar" }]);
    const { result } = renderHook(() => useItineraryPlanOptions({ ...common, arrivalLocation: "Cochin International Airport" }));
    await waitFor(() => expect(result.current.departureLocationError).toBe(true));
    expect(names(result.current.departureLocationOptions)).toContain("Chennai International Airport");
    act(() => result.current.retryDepartureLocationOptions());
    await waitFor(() => expect(names(result.current.departureLocationOptions)).toContain("Munnar"));
    expect(result.current.departureLocationError).toBe(false);
  });
  it("ignores stale network responses after Arrival changes", async () => {
    let resolveOld: (value: { id: number; name: string }[]) => void = () => {};
    const old = new Promise<{ id: number; name: string }[]>((resolve) => { resolveOld = resolve; });
    fakeFetch.mockImplementation((_kind: string, source: string) =>
      source === "First Arrival" ? old : Promise.resolve([{ id: 4, name: "New Destination" }]));
    const { result, rerender } = renderHook(({ arrivalLocation }) =>
      useItineraryPlanOptions({ ...common, arrivalLocation }), { initialProps: { arrivalLocation: "First Arrival" } });
    rerender({ arrivalLocation: "Second Arrival" });
    await waitFor(() => expect(names(result.current.departureLocationOptions)).toContain("New Destination"));
    await act(async () => { resolveOld([{ id: 5, name: "Stale Destination" }]); await Promise.resolve(); });
    expect(names(result.current.departureLocationOptions)).not.toContain("Stale Destination");
  });
  it("does not invent a destination when API returns no matches", async () => {
    fakeFetch.mockResolvedValueOnce([]);
    const { result } = renderHook(() => useItineraryPlanOptions({ ...common, arrivalLocation: "Cochin International Airport" }));
    await waitFor(() => expect(result.current.departureLocationLoading).toBe(false));
    expect(result.current.departureLocationError).toBe(false);
    expect(names(result.current.departureLocationOptions)).toHaveLength(common.locations.length);
  });
});
