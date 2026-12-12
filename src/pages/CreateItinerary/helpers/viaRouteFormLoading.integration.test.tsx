// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useItineraryRoutes, type RouteRow } from "./useItineraryRoutes";
import { fetchViaRouteForm } from "@/services/itineraryDropdownsMock";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ api: request }));
vi.mock("@/services/accessControl", () => ({ getAuthenticatedRoleId: () => 1, isTravelExpertUIAccount: () => false }));
vi.mock("@/services/locations", () => ({ locationsApi: { list: vi.fn().mockResolvedValue({ rows: [] }) } }));
const args = { tripStartDate: "", tripEndDate: "", startTime: "10:00", arrivalLocation: "", departureLocation: "", itineraryPlanId: 42, toast: vi.fn() };
const row: RouteRow = { id: 2, day: 2, date: "11/12/2026", source: "Chennai", next: "Bengaluru", via: "Kanchi", via_routes: [{ itinerary_via_location_ID: 1, itinerary_via_location_name: "Kanchi" }], via_hotspot_selections: { "1": [11] }, directVisit: "No" };
const good = { success: true, data: { options: [{ id: 1, label: "Kanchi" }], existing: [{ viaLocationId: 1, viaLocationName: "Kanchi" }] } };
beforeEach(() => request.mockReset());
describe("Via Route form loading", () => {
  it.each([{ success: false, data: { options: [] } }, { success: true, data: {} }, { data: { options: null } }])("rejects unsuccessful or malformed response: %j", async response => {
    request.mockResolvedValue(response);
    await expect(fetchViaRouteForm({ source: "A", next: "B" })).rejects.toThrow();
  });
  it("accepts a confirmed empty list", async () => {
    request.mockResolvedValue({ success: true, data: { options: [], existing: [] } });
    await expect(fetchViaRouteForm({ source: "A", next: "B" })).resolves.toEqual({ options: [], existingIds: [], existingLabels: [] });
  });
  it("preserves saved route and hotspots on a failed request, blocks Submit, and retries", async () => {
    request.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(good);
    const { result } = renderHook(() => useItineraryRoutes(args));
    await act(async () => { await result.current.openViaRoutes(row); });
    expect(result.current.viaRoutesError).toMatch(/could not be loaded/);
    expect(result.current.activeViaRouteIds).toEqual(["1"]);
    expect(result.current.activeViaRouteRow?.via_hotspot_selections).toEqual({ "1": [11] });
    await act(async () => { await result.current.handleViaDialogSubmit([]); });
    expect(result.current.viaDialogOpen).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => { await result.current.openViaRoutes(result.current.activeViaRouteRow!); });
    expect(result.current.viaRoutesError).toBe("");
    expect(result.current.viaRoutes).toEqual([{ id: "1", label: "Kanchi" }]);
    expect(result.current.activeViaRouteIds).toEqual(["1"]);
  });
  it("ignores a stale response when a newer route opens", async () => {
    let finish: (value: unknown) => void = () => {};
    request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(good);
    const { result } = renderHook(() => useItineraryRoutes(args));
    let old: Promise<void>;
    act(() => { old = result.current.openViaRoutes(row); });
    await act(async () => { await result.current.openViaRoutes({ ...row, id: 3, day: 3 }); });
    await act(async () => { finish({ success: false }); await old!; });
    expect(result.current.activeViaRouteRow?.id).toBe(3);
    expect(result.current.viaRoutesError).toBe("");
    expect(result.current.viaRoutes).toHaveLength(1);
  });
});
