import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { USER_ROLES } from '@/constants/systemRoles';
import * as accessControl from '@/services/accessControl';
import { useCreateItineraryEffects } from './useAgentExpertCreateItineraryEffects';
import type { RouteRow } from './useItineraryRoutes';
import { explicitSelectedViaHotspotIds, withSelectedViaHotspots, restoreViaHotspotSelections } from './viaRouteSelectedOnlyPayload';

describe('Via Route selected-only payload', () => {
  const draft = { day: 1, date: '11/12/2026', via_routes: [{ itinerary_via_location_ID: 91 }],
    via_hotspot_selections: { '91': [7, 8, 7], '13': [99] } };
  const base = { routes: [
    { itinerary_route_date: '2026-12-11T00:00:00+05:30', via_routes: [{ itinerary_via_location_ID: 91 }] },
    { itinerary_route_date: '2026-12-12', via_routes: [] },
  ] };
  it('unions selected master IDs for the matched day only', () => {
    expect(explicitSelectedViaHotspotIds(draft)).toEqual([7,8]);
    expect(withSelectedViaHotspots(base, [draft], true).routes.map(r => (r as typeof r & { via_selected_hotspot_ids?: number[] }).via_selected_hotspot_ids)).toEqual([[7,8], []]);
  });
  it('keeps AUTO if zero hotspots are checked', () => {
    expect(withSelectedViaHotspots(base, [], true).routes.map(r => (r as typeof r & { via_selected_hotspot_ids?: number[] }).via_selected_hotspot_ids)).toEqual([[], []]);
  });
  it('does not change other roles', () => {
    expect(withSelectedViaHotspots(base, [draft], false)).toBe(base);
  });
  it('rejects mismatched days instead of moving selected visits', () => {
    expect(() => withSelectedViaHotspots({ routes: [base.routes[1]] }, [draft], true)).toThrow(/do not match/);
  });
});
describe('Saved Via Route hotspot restoration', () => {
  const via_routes = [{itinerary_via_location_ID:91}, {itinerary_via_location_ID:92}];
  const saved = {date:'11/12/2026',via_routes,via_selected_hotspot_ids:[15,453],via_hotspot_selections:{'91':[15],'92':[453]}};
  it('round trips saved IDs without opening the popup, including mixed AUTO days', () => {
    const restored = {...saved,via_hotspot_selections:restoreViaHotspotSelections(saved)};
    const payload = {routes:[{itinerary_route_date:'2026-12-11',via_routes},{itinerary_route_date:'2026-12-12',via_routes:[]}]};
    expect(withSelectedViaHotspots(payload,[restored],true).routes.map(r => (r as typeof r & {via_selected_hotspot_ids?:number[]}).via_selected_hotspot_ids)).toEqual([[15,453],[]]);
  });
  it('restores a legacy response with a single Via Route', () => {
    expect(restoreViaHotspotSelections({via_routes:[via_routes[0]],via_selected_hotspot_ids:[15,453]})).toEqual({'91':[15,453]});
  });
  it('rejects missing or incomplete grouping instead of silently switching to AUTO', () => {
    expect(() => restoreViaHotspotSelections({via_routes,via_selected_hotspot_ids:[15,453]})).toThrow(/could not be restored/);
    expect(() => restoreViaHotspotSelections({...saved,via_hotspot_selections:{'91':[15]}})).toThrow(/could not be restored/);
    expect(restoreViaHotspotSelections({via_routes,via_selected_hotspot_ids:[]})).toEqual({});
  });
});
it('keeps the exact Via Route checkbox even when one hotspot matches two vias', () => {
    const row = { day:1, date:'11/12/2026', via_routes:[{itinerary_via_location_ID:91},{itinerary_via_location_ID:92}],
      via_hotspot_selections:{'92':[15]} };
    const payload = {routes:[{itinerary_route_date:'2026-12-11',via_routes:row.via_routes}]};
    const result = withSelectedViaHotspots(payload,[row],true).routes[0] as { via_selected_hotspot_ids?: number[]; via_hotspot_selections?: Record<string,number[]> };
    expect(result.via_selected_hotspot_ids).toEqual([15]);
    expect(result.via_hotspot_selections).toEqual({'92':[15]});
    expect(restoreViaHotspotSelections({via_routes:row.via_routes,via_selected_hotspot_ids:result.via_selected_hotspot_ids,
      via_hotspot_selections:result.via_hotspot_selections})).toEqual({'92':[15]});
  });
it.each([
  [USER_ROLES.ADMIN, { "92": [15] }],
  [USER_ROLES.OPERATION, { "92": [15] }],
  [USER_ROLES.AGENT, undefined],
] as const)("restores saved Via Route groups for privileged itinerary editors (role %i)", async (role, expectedGroups) => {
  const roleLookup = vi.spyOn(accessControl, "getAuthenticatedRoleId").mockReturnValue(role);
  const setRouteDetails = vi.fn<(routes: RouteRow[]) => void>();
  const setSavedLegHydration = vi.fn();
  const savedRoute = {
    itinerary_route_ID: 30,
    itinerary_route_date: "2026-12-11",
    location_name: "Puducherry",
    next_visiting_location: "Chennai",
    via_routes: [
      { itinerary_via_location_ID: 91, itinerary_via_location_name: "Mahabalipuram" },
      { itinerary_via_location_ID: 92, itinerary_via_location_name: "Kovalam" },
    ],
    via_selected_hotspot_ids: [15],
    via_hotspot_selections: { "92": [15] },
  };
  const setters = Object.fromEntries([
    "setValidationErrors", "stopSaveProgress", "setLoading", "setAgents", "setLocations",
    "setItineraryTypes", "setTravelTypes", "setEntryTicketOptions", "setGuideOptions", "setNationalities",
    "setFoodPreferences", "setMealPlanOptions", "setHotelCategoryOptions", "setHotelFacilityOptions",
    "setInlineRouteStarts", "setAgentId", "setArrivalLocation", "setDepartureLocation", "setTripStartDate",
    "setTripEndDate", "setStartTime", "setEndTime", "setBudget", "setArrivalType", "setDepartureType",
    "setItineraryPreference", "setItineraryTypeSelect", "setEntryTicketRequired", "setGuideRequired",
    "setNationality", "setFoodPreference", "setMealPlanCode", "setSpecialInstructions",
    "setTransportOvernightLocationName", "setTransportEarlyArrivalOption", "setTransportEarlyArrivalHotelName",
    "setTransportEarlyArrivalLocationName", "setTransportEarlyArrivalRestMinutes", "setSelectedHotelCategoryIds",
    "setSelectedHotelFacilityIds", "setRooms", "setVehicleTypes", "setSelectedVehicleIds", "setEligibleVehicleTypeIds",
  ].map(name => [name, () => {}]));
  try {
    renderHook(() => useCreateItineraryEffects({
      ...setters,
      itineraryPlanId: 81,
      itineraryPreference: "hotel",
      savedEmbeddedLeg: { plan: { itinerary_plan_ID: 81 }, routes: [savedRoute] },
      savedEditLookups: Array.from({ length: 11 }, () => []),
      setSavedLegHydration,
      setRouteDetails,
      routeDetails: [],
      itineraryTypes: [],
      vehicles: [],
      vehicleTypeRequestRef: { current: 0 },
      travellerCounts: { totalAdults: 2, totalChildren: 0, totalInfants: 0 },
    }));

    await waitFor(() => expect(setSavedLegHydration).toHaveBeenCalledWith("ready"));
    const [draftRows] = setRouteDetails.mock.calls[0];
    expect(draftRows[0].via_hotspot_selections).toEqual(expectedGroups);

    const payload = { routes: [{ itinerary_route_date: savedRoute.itinerary_route_date, via_routes: savedRoute.via_routes }] };
    const unchangedSave = withSelectedViaHotspots(payload, draftRows, [USER_ROLES.ADMIN, USER_ROLES.OPERATION].includes(role));
    expect(unchangedSave.routes[0]).toEqual(expectedGroups ? {
      ...payload.routes[0],
      via_selected_hotspot_ids: [15],
      via_hotspot_selections: expectedGroups,
    } : payload.routes[0]);
  } finally {
    roleLookup.mockRestore();
  }
});
