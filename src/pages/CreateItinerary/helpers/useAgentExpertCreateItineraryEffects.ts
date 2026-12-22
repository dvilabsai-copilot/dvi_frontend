// DVI_SUPERADMIN_AGENT_UI_20261112: Super Admin uses Agent-owned vehicle/route preloading.
/* DVI_AGENT_VEHICLE_OPTIONS_ROLE_FIX_20261111: Agent-only hook copy. Original TE hook is unchanged. */
/* eslint-disable @typescript-eslint/no-explicit-any, no-irregular-whitespace */
import { useEffect } from "react";
import { readSavedTransportTripType, readSavedLocalPackage } from "./transportTripTypePersistence";
import { getAuthenticatedRoleId, getAuthenticatedUser } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import { fetchAgents } from "@/services/accountsManagerApi";
import {
  fetchItineraryTypes,
  fetchTravelTypes,
  fetchEntryTicketOptions,
  fetchGuideOptions,
  fetchNationalities,
  fetchFoodPreferences,
  fetchMealPlans,
  fetchEligibleVehicleTypes,
  fetchVehicleTypes,
  fetchHotelCategories,
  fetchHotelFacilities,
} from "@/services/itineraryDropdownsMock";
import { ItineraryService as DefaultItineraryService } from "@/services/itinerary";
import type { RouteRow } from "./useItineraryRoutes";
import { restoreViaHotspotSelections } from "./viaRouteSelectedOnlyPayload";
import type { VehicleRow } from "./createItinerary.utils";
import {
  addDaysToDDMMYYYY,
  buildRoomsFromPlanSummary,
  buildRoomsFromTravellers,
  buildVehicleRouteLocationPayload,
  buildDraftVehicleQuote,
  buildReferenceVehicleQuote,
getVehicleTypeIdsFromOptions,
getRecommendedVehicleTypeIdForPax,

resolveFirstNonEmptyNumberList,
resolveFirstNonEmptyStringList,
  resolveMealPlanCodeFromPlan,
  safeDateFromISO,
  DEFAULT_ITINERARY_START_TIME,
  DEFAULT_ITINERARY_END_TIME,
  safeTimeFromISO,
  calculateDaysBetweenDates,
} from "./createItinerary.utils";
import {
  getRoomOccupancyValidationError,
  roomToTemplate,
} from "./useRoomsAndTravellers";
import { restoreDailyVehicleUsage } from "./dailyVehicleUsagePreview.utils";

export function useCreateItineraryEffects(context: Record<string, any>) {
  const {
    isAddRouteContinuation = false,
    setTransportTripType,
    setLocalRentalPackage,
    setValidationErrors, agentId, pendingNewAgent, arrivalLocation, departureLocation, tripStartDate, tripEndDate,
itineraryTypeSelect, arrivalType, departureType, budget, entryTicketRequired, guideRequired,
    nationality, foodPreference, itineraryPreference, selectedHotelCategoryIds, routeDetails,
    vehicles, vehiclePaxValidationError, stopSaveProgress, setLoading, isAgentLogin,
    loggedInAgentId, setAgents, setLocations, setItineraryTypes, setTravelTypes,
    setEntryTicketOptions, setGuideOptions, setNationalities, setFoodPreferences,
setMealPlanOptions, setHotelCategoryOptions, setHotelFacilityOptions, itineraryPlanId,
continueFromPlanId,
setContinuationSource,
itineraryService = DefaultItineraryService, setAgentId, setArrivalLocation,
    setDepartureLocation, setTripStartDate, setTripEndDate, setStartTime, setEndTime,
    setLastArrivalPolicyDecisionKey,
    setBudget, setArrivalType, setDepartureType, setItineraryPreference,
    setItineraryTypeSelect, setEntryTicketRequired, setGuideRequired, setNationality,
    setFoodPreference, setMealPlanCode, setSpecialInstructions, setSelectedHotelCategoryIds,
  setSelectedHotelFacilityIds, setRouteDetails, setInlineRouteStarts,
setSavedEditLegs, savedEmbeddedLeg, savedEditLookups, setSavedLegHydration, savedLegRetry = 0, vehicleLookupPlanId = itineraryPlanId,
setVehicles, setRooms,
     setDefaultRoomTemplate,
    skipReusableRouteTemplate,
    templateAppliedKey, setTemplateAppliedKey, toast, itineraryTypes,
    defaultRouteWarningShownRef, setShowDefaultRouteSuggestions, vehicleTypeRequestRef,
    setVehicleTypes, setSelectedVehicleIds, setEligibleVehicleTypeIds,
    travellerCounts, totalTravellingPax, fetchStoredSourceLocations,
setTransportEarlyArrivalOption, setTransportEarlyArrivalHotelName,
setTransportEarlyArrivalLocationName,
setTransportEarlyArrivalRestMinutes,
setTransportOvernightLocationName,
    requiresTransportEarlyArrivalPreference, transportEarlyArrivalOption,
    transportEarlyArrivalHotelName,
  } = context;

  // ----------------- effects -----------------

  // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ Auto-clear validation highlight as soon as the field becomes valid
useEffect(() => {
  setValidationErrors((prev) => {
    if (!prev || Object.keys(prev).length === 0) return prev;

    const next: Record<string, string> = { ...prev };

    const clearIfOk = (key: string, ok: boolean) => {
      if (ok && next[key]) delete next[key];
    };

  clearIfOk(
  "agentId",
  Boolean(
    agentId ||
      pendingNewAgent ||
      (
        isAgentLogin &&
        loggedInAgentId
      ),
  ),
);
    clearIfOk("arrivalLocation", !!arrivalLocation);
    clearIfOk("departureLocation", !!departureLocation);
    clearIfOk("tripStartDate", !!tripStartDate);
    clearIfOk("tripEndDate", !!tripEndDate);

    clearIfOk("itineraryTypeSelect", !!itineraryTypeSelect);
    clearIfOk("arrivalType", !!arrivalType);

    clearIfOk("budget", budget !== "" && Number(budget) > 0);

    clearIfOk("entryTicketRequired", !!entryTicketRequired);
    clearIfOk("guideRequired", !!guideRequired);
    clearIfOk("nationality", !!nationality);
    clearIfOk("foodPreference", !!foodPreference);

    // Hotel category required only for hotel/both
    const hotelCategoryOk =
      !(itineraryPreference === "hotel" || itineraryPreference === "both") ||
      selectedHotelCategoryIds.length > 0;
    clearIfOk("hotelCategory", hotelCategoryOk);

    if (requiresTransportEarlyArrivalPreference && transportEarlyArrivalOption) {
      clearIfOk("transportEarlyArrivalOption", true);
      if (transportEarlyArrivalOption !== "HOTEL_REST" || String(transportEarlyArrivalHotelName || "").trim()) {
        clearIfOk("transportEarlyArrivalHotelName", true);
      }
    } else if (!requiresTransportEarlyArrivalPreference) {
      clearIfOk("transportEarlyArrivalOption", true);
      clearIfOk("transportEarlyArrivalHotelName", true);
    }



    // First route fields
    const firstRoute = routeDetails?.[0];
    clearIfOk("firstRouteSource", !!firstRoute?.source);
    clearIfOk("firstRouteNext", !!firstRoute?.next);

    // Vehicle type required only for vehicle/both
    const vehicleTypeOk =
      !(itineraryPreference === "vehicle" || itineraryPreference === "both") ||
      (vehicles.every((v) => !!v.type) && !vehiclePaxValidationError);
    clearIfOk("vehicleType", vehicleTypeOk);

    // If nothing changed, keep same reference to avoid rerender loops
    return Object.keys(next).length === Object.keys(prev).length ? prev : next;
  });
}, [
  agentId,
  pendingNewAgent,
  arrivalLocation,
  departureLocation,
  tripStartDate,
  tripEndDate,
  itineraryTypeSelect,
  arrivalType,
  departureType,
  budget,
  entryTicketRequired,
  guideRequired,
  nationality,
  foodPreference,
  itineraryPreference,
  selectedHotelCategoryIds,
  routeDetails,
  vehicles,
  vehiclePaxValidationError,
  requiresTransportEarlyArrivalPreference,
  transportEarlyArrivalOption,
  transportEarlyArrivalHotelName,
]);

useEffect(() => {
  return () => {
    stopSaveProgress();
  };
}, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      if (savedEmbeddedLeg) setSavedLegHydration?.("pending");
      const loadRoleLookups = () => Promise.all([
          fetchAgents(),
          fetchStoredSourceLocations(),
          fetchItineraryTypes(),
          fetchTravelTypes(),
          fetchEntryTicketOptions(),
          fetchGuideOptions(),
          fetchNationalities(),
          fetchFoodPreferences(),
          fetchMealPlans(),
          fetchHotelCategories(),
          fetchHotelFacilities(),
        ]);
      try {
        // DVI_ACTUAL_ROLE_SAVED_LEG_LOADING_V4: use the already fetched data for every saved child.
        if (savedEmbeddedLeg && (!Array.isArray(savedEditLookups) || savedEditLookups.length !== 11)) {
          throw new Error("Saved route lookup data is missing. Reopen the complete itinerary.");
        }
        const lookupResults = savedEmbeddedLeg
          ? savedEditLookups as Awaited<ReturnType<typeof loadRoleLookups>>
          : await loadRoleLookups();
        const [agentsRes, locationsRes, itineraryTypesRes, travelTypesRes, entryTicketRes, guideRes, nationalityRes, foodRes, mealPlansRes, hotelCatRes, hotelFacilityRes] = lookupResults;


        setAgents(
          isAgentLogin && loggedInAgentId
            ? agentsRes.filter((a) => Number(a.id) === Number(loggedInAgentId))
            : agentsRes
        );
        setLocations(locationsRes);
        setItineraryTypes(itineraryTypesRes);
        setTravelTypes(travelTypesRes);
        setEntryTicketOptions(entryTicketRes);
        setGuideOptions(guideRes);
        setNationalities(nationalityRes);
        setFoodPreferences(foodRes);
        setMealPlanOptions(mealPlansRes);
        setHotelCategoryOptions(hotelCatRes);
        setHotelFacilityOptions(hotelFacilityRes);

     if (itineraryPlanId || savedEmbeddedLeg) {
  let existing = savedEmbeddedLeg || await itineraryService.getOne(itineraryPlanId);
  if (!existing?.plan) throw new Error("Saved itinerary plan is missing.");
  if (existing?.plan) {
  let p = existing.plan;

const savedLegs: any[] = [existing];
    const visited = new Set<number>([Number(itineraryPlanId)]);

    let parentId = savedEmbeddedLeg ? 0 : Number(
      p.continued_from_plan_ID ??
      p.continuedFromPlanId ??
      0
    );

    while (parentId > 0 && !visited.has(parentId)) {
      visited.add(parentId);

      const parent = await itineraryService.getOne(parentId);

      if (!parent?.plan) {
        throw new Error(
          `Unable to load linked itinerary plan ${parentId}`
        );
      }

      savedLegs.unshift(parent);

      parentId = Number(
        parent.plan.continued_from_plan_ID ??
        parent.plan.continuedFromPlanId ??
        0
      );
    }

 if (parentId > 0) throw new Error("Circular itinerary continuation detected.");
const planIds = savedLegs.map(leg => Number(leg.plan?.itinerary_plan_ID || 0));
if (planIds.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(planIds).size !== planIds.length || (!savedEmbeddedLeg && planIds[planIds.length - 1] !== Number(itineraryPlanId))) {
  throw new Error("Saved itinerary chain has invalid plan identities.");
}
const rootExisting = savedLegs[0];
const rootPlan = rootExisting.plan;

// Populate the main form using only Leg 1.
existing = rootExisting;
p = rootPlan;

// Do not merge route rows from multiple plans.
for (const leg of savedLegs) {
  if (!Array.isArray(leg.routes) || !leg.routes.length) {
    throw new Error("A saved itinerary leg has no route rows.");
  }
}

const chainRoutes: any[] = rootExisting.routes;

setInlineRouteStarts([0]);

// Restore Leg 2, Leg 3, etc. as separate editable forms.
// Publish child forms only after their parent's saved fields are mapped.

            setAgentId(p.agent_id ?? null);

            // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ DB fields are arrival_location / departure_location (NOT arrival_point / departure_point)
            setArrivalLocation(rootPlan.arrival_location ?? "");
            setDepartureLocation(p.departure_location ?? "");

            // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ DB fields are trip_start_date_and_time / trip_end_date_and_time
         setTripStartDate(
  rootPlan.trip_start_date_and_time
    ? safeDateFromISO(rootPlan.trip_start_date_and_time)
    : ""
);
            setTripEndDate(
              p.trip_end_date_and_time
                ? safeDateFromISO(p.trip_end_date_and_time)
                : ""


            );

            // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ also prefill times
            // Prefill the saved wall-clock times on edit.
            // Preserve the saved wall-clock times when reopening an itinerary.
            // Resetting these to defaults made a confirmed early arrival look
            // like a new change and reopened the blocking dialog.
            const savedStartTime = safeTimeFromISO(
              p.trip_start_date_and_time,
              DEFAULT_ITINERARY_START_TIME,
            );
            const savedEndTime = safeTimeFromISO(
              p.trip_end_date_and_time,
              DEFAULT_ITINERARY_END_TIME,
            );
            setStartTime(savedStartTime);
            setEndTime(savedEndTime);

            // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ budget in DB is expecting_budget
            setBudget(p.expecting_budget ?? "");

            setArrivalType(p.arrival_type != null ? String(p.arrival_type) : "");
            setDepartureType(p.departure_type != null ? String(p.departure_type) : "");

            setItineraryPreference(
              p.itinerary_preference === 2
                ? "vehicle"
                : p.itinerary_preference === 1
                ? "hotel"
                : "both"
            );

            setItineraryTypeSelect(p.itinerary_type != null ? String(p.itinerary_type) : "");

            setEntryTicketRequired(
              p.entry_ticket_required != null ? String(p.entry_ticket_required) : ""
            );

            setGuideRequired(
              p.guide_for_itinerary != null ? String(p.guide_for_itinerary) : ""
            );

            setNationality(p.nationality != null ? String(p.nationality) : "");

            // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ foodPreference state holds option id
const savedFoodType = Number(p.food_type ?? 0);

const matchedFoodOption = foodRes.find(
  (item) => Number(item.id) === savedFoodType
);

setFoodPreference(
  matchedFoodOption
    ? String(matchedFoodOption.id)
    : ""
);

            setMealPlanCode(resolveMealPlanCodeFromPlan(p, mealPlansRes || []));





      setSpecialInstructions(p.special_instructions ?? "");
      // Restore only this saved leg. An absent field means an older Out Station itinerary.
      setTransportTripType?.(readSavedTransportTripType(p.transport_trip_type));
      setLocalRentalPackage?.(p.transport_trip_type === "local" ? readSavedLocalPackage(p) : null);

setTransportOvernightLocationName(
  String(p.transport_overnight_location_name ?? ""),
);

setTransportEarlyArrivalOption(
  p.transport_early_arrival_option === "HOTEL_REST" ||
  p.transport_early_arrival_option === "REFRESHMENT_BEFORE_SIGHTSEEING" ||
  p.transport_early_arrival_option === "AIRPORT_LOUNGE" ||
  p.transport_early_arrival_option === "RESTAURANT_REST" ||
  p.transport_early_arrival_option === "OTHER_LOCATION"
    ? p.transport_early_arrival_option
    : "",
);
setTransportEarlyArrivalHotelName(
  p.transport_early_arrival_hotel_name ?? "",
);
setTransportEarlyArrivalLocationName(
  p.transport_early_arrival_location_name ?? "",
);
setTransportEarlyArrivalRestMinutes(
  Number(p.transport_early_arrival_rest_minutes || 180),
);
            // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ PREFILL: keep hotel category/facility selections stable across edit reloads.
            setSelectedHotelCategoryIds(
              resolveFirstNonEmptyNumberList(
                p.preferred_hotel_category,
                p.preferredHotelCategory,
                existing?.preferred_hotel_category,
                existing?.preferredHotelCategory,
              ),
            );
            setSelectedHotelFacilityIds(
              resolveFirstNonEmptyStringList(
                p.hotel_facilities,
                p.hotelFacilities,
                existing?.hotel_facilities,
                existing?.hotelFacilities,
              ),
            );

       if (chainRoutes.length) {
  const restoreHotspotSelections = getAuthenticatedRoleId() === USER_ROLES.ADMIN || getAuthenticatedRoleId() === USER_ROLES.OPERATION;
  setRouteDetails(
    chainRoutes.map((r: any, idx: number): RouteRow => ({
    id: idx + 1,
    itinerary_route_id:
      Number(r.itinerary_route_ID || r.itinerary_route_id || 0) || undefined,
    day: r.no_of_days ?? idx + 1,
    date: r.itinerary_route_date
      ? safeDateFromISO(r.itinerary_route_date)
      : "",
    source: r.location_name ?? "",
    next: r.next_visiting_location ?? "",
    preferHouseboats: r.prefer_houseboats === true,
    via: r.via_route ?? "",
    ...(restoreHotspotSelections ? { via_hotspot_selections: restoreViaHotspotSelections(r) } : {}),
    via_routes: Array.isArray(r.via_routes)
      ? r.via_routes.map((vr: any) => ({
          itinerary_via_location_ID: Number(vr.itinerary_via_location_ID),
          itinerary_via_location_name: String(vr.itinerary_via_location_name),
        }))
      : [],
    no_of_km:
      r.no_of_km !== undefined &&
      r.no_of_km !== null &&
      String(r.no_of_km).trim() !== ""
        ? Number(r.no_of_km)
        : 0,
    directVisit: r.direct_to_next_visiting_place === 1 ? "Yes" : "No",
    ...restoreDailyVehicleUsage(r, r.itinerary_route_date
      ? safeDateFromISO(r.itinerary_route_date)
      : "", r.location_name ?? "", r.next_visiting_location ?? ""),
  }))
);

            }

            // Seed the in-memory decision key from a persisted early arrival.
            // Saving the edit without changing these inputs must reuse the
            // original block-room decision instead of showing the dialog again.
            const firstSavedRoute = Array.isArray(existing.routes)
              ? existing.routes[0]
              : null;
            const savedRouteDate = String(
              firstSavedRoute?.itinerary_route_date ||
                p.trip_start_date_and_time ||
                "",
            ).slice(0, 10);
            const [savedHour, savedMinute] = savedStartTime
              .split(":")
              .map((value: string) => Number(value));
            const savedTimeSeconds = savedHour * 3600 + savedMinute * 60;
            const isPersistedEarlyArrival =
              savedTimeSeconds >= 3600 && savedTimeSeconds < 28800;
            const savedItineraryPreference =
              p.itinerary_preference === 2
                ? "vehicle"
                : p.itinerary_preference === 1
                  ? "hotel"
                  : "both";
            if (
              isPersistedEarlyArrival &&
              /^\d{4}-\d{2}-\d{2}$/.test(savedRouteDate) &&
              setLastArrivalPolicyDecisionKey
            ) {
              setLastArrivalPolicyDecisionKey(
                [
                  savedItineraryPreference,
                  savedRouteDate,
                  `${savedStartTime}:00`,
                  p.arrival_location || "",
                  firstSavedRoute?.location_name || "",
                  firstSavedRoute?.next_visiting_location || "",
                ].join("|"),
              );
            }

            if (Array.isArray(existing.vehicles) && existing.vehicles.length) {
              setVehicles(
                existing.vehicles.map((v: any, idx: number): VehicleRow => ({
                  id: idx + 1,
                  vehicle_details_id:
                    Number(v.vehicle_details_ID || v.vehicle_details_id || 0) || undefined,
                  type: v.vehicle_type_id ? String(v.vehicle_type_id) : "",
                  count: v.vehicle_count ?? 1,
                }))
              );
            }

            const hydratedRooms =
              Array.isArray(existing.travellers) && existing.travellers.length
                ? buildRoomsFromTravellers(existing.travellers)
                : buildRoomsFromPlanSummary(p);
            setRooms(hydratedRooms);
            if (hydratedRooms[0] && setDefaultRoomTemplate) {
              setDefaultRoomTemplate(roomToTemplate(hydratedRooms[0]));
            }
            if (savedEmbeddedLeg) {
              setSavedLegHydration?.("ready");
              console.info("[DVI SAVED LEG HYDRATED]", { planId: planIds[0], routeCount: chainRoutes.length });
            } else {
              setSavedEditLegs?.(savedLegs, lookupResults);
            }
          }
 } else if (continueFromPlanId) {
  const previous = await itineraryService.getOne(continueFromPlanId);

  if (previous?.plan) {
    const p = previous.plan;

    // Keep the complete previous itinerary so the continuation
    // screen can show the Previous Leg summary.
    setContinuationSource(previous);

    // For Admin/Staff/etc. preserve the agent from the previous itinerary.
    // For an Agent login, DO NOT replace the logged-in agent.
    if (!isAgentLogin) {
      setAgentId(p.agent_id ?? null);
    }

    // ---------------------------------------------------------
if (isAddRouteContinuation) {
  // Start a new leg without copying the previous journey.
  // Guest, hotel, partner and vehicle settings remain
  // copied by the existing statements below.

  setArrivalLocation("");
  setDepartureLocation("");

  setTripStartDate("");
  setTripEndDate("");

  setStartTime(DEFAULT_ITINERARY_START_TIME);
  setEndTime(DEFAULT_ITINERARY_END_TIME);

  setInlineRouteStarts([0]);

  setRouteDetails([
    {
      id: 1,
      itinerary_route_id: undefined,
      day: 1,
      date: "",
      source: "",
      next: "",
      via: "",
      via_routes: [],
      no_of_km: 0,
      directVisit: "No",
    },
  ]);

  setItineraryPreference(
    p.itinerary_preference === 2
      ? "vehicle"
      : p.itinerary_preference === 1
        ? "hotel"
        : "both",
  );

  setItineraryTypeSelect(
    p.itinerary_type != null ? String(p.itinerary_type) : "",
  );

  setArrivalType(
    p.arrival_type != null ? String(p.arrival_type) : "",
  );
  setDepartureType(
    p.departure_type != null ? String(p.departure_type) : "",
  );

  setEntryTicketRequired(
    p.entry_ticket_required != null
      ? String(p.entry_ticket_required)
      : "",
  );
  setGuideRequired(
    p.guide_for_itinerary != null
      ? String(p.guide_for_itinerary)
      : "",
  );

  setBudget(p.expecting_budget ?? "");
  setSpecialInstructions(p.special_instructions ?? "");

  setMealPlanCode(
    resolveMealPlanCodeFromPlan(p, mealPlansRes || []),
  );

  setSelectedHotelCategoryIds(
    resolveFirstNonEmptyNumberList(
      p.preferred_hotel_category,
      p.preferredHotelCategory,
      previous?.preferred_hotel_category,
      previous?.preferredHotelCategory,
    ),
  );

  setSelectedHotelFacilityIds(
    resolveFirstNonEmptyStringList(
      p.hotel_facilities,
      p.hotelFacilities,
      previous?.hotel_facilities,
      previous?.hotelFacilities,
    ),
  );

  if (Array.isArray(previous.vehicles) && previous.vehicles.length) {
    setVehicles(
      previous.vehicles.map((vehicle: any, index: number): VehicleRow => ({
        id: index + 1,
        type: vehicle.vehicle_type_id
          ? String(vehicle.vehicle_type_id)
          : "",
        count: vehicle.vehicle_count ?? 1,
      })),
    );
  }
} else {
  // Preserve the original Continue Planning behavior.
  setTripStartDate("");
  setTripEndDate("");
}

    setNationality(
      p.nationality != null
        ? String(p.nationality)
        : "",
    );

    const savedFoodType = Number(p.food_type ?? 0);

    const matchedFoodOption = foodRes.find(
      (item) => Number(item.id) === savedFoodType,
    );

    setFoodPreference(
      matchedFoodOption
        ? String(matchedFoodOption.id)
        : "",
    );

const expectedRoomCount = Math.max(
  Number(p.preferred_room_count ?? 1) || 1,
  1,
);

const travellerRooms =
  Array.isArray(previous.travellers) &&
  previous.travellers.length
    ? buildRoomsFromTravellers(
        previous.travellers,
      )
    : [];

const travellerRoomsAreValid =
  travellerRooms.length === expectedRoomCount &&
  travellerRooms.every(
    (room) =>
      !getRoomOccupancyValidationError(room),
  );

/*
 * Continue Planning should preserve the previous
 * travellers when their persisted room allocation
 * is valid.
 *
 * Some older/saved traveller rows can all point to
 * one room even though the itinerary was created
 * with multiple rooms. In that case using them
 * directly creates states such as:
 *
 *   6 adults -> 1 room
 *
 * which violates the maximum 3 adults per-room rule.
 *
 * Fall back to the saved plan summary so the same
 * total guests are distributed across the actual
 * saved room count.
 */
const hydratedRooms =
  travellerRoomsAreValid
    ? travellerRooms
    : buildRoomsFromPlanSummary(p);

setRooms(hydratedRooms);

if (
  hydratedRooms[0] &&
  setDefaultRoomTemplate
) {
  setDefaultRoomTemplate(
    roomToTemplate(hydratedRooms[0]),
  );
}
  } else {
    setContinuationSource(null);
  }
}
      } catch (err) {
        console.error("Failed to load data", err);
        if (savedEmbeddedLeg) {
          setSavedLegHydration?.("error");
          console.error("[DVI SAVED LEG HYDRATION FAILED]", err);
        }
      } finally {
        setLoading(false);
      }
    })();
 }, [itineraryPlanId, continueFromPlanId, savedEmbeddedLeg, savedEditLookups, savedLegRetry, setRouteDetails, setRooms]);

useEffect(() => {
  if (itineraryPlanId || savedEmbeddedLeg) return;
  if (skipReusableRouteTemplate) return;

  const selectedTypeLabel =
    itineraryTypes
      .find((t) => String(t.id) === String(itineraryTypeSelect))
      ?.label?.trim()
      .toLowerCase() || "";

  const isSuggestedRouteType =
    selectedTypeLabel === "default" ||
    selectedTypeLabel === "suggested routes";

  // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ Important:
  // Do not auto-apply reusable/default route template for Customize.
  // Customize route details must stay fully manual.
  if (!isSuggestedRouteType) return;

  if (!arrivalLocation || !departureLocation || !tripStartDate || !tripEndDate) return;

  const dayCount = calculateDaysBetweenDates(tripStartDate, tripEndDate);
    const key = `${arrivalLocation.trim().toLowerCase()}|${departureLocation
      .trim()
      .toLowerCase()}|${dayCount}`;

    if (templateAppliedKey === key) return;

    let cancelled = false;

    (async () => {
      try {
        const match = await itineraryService.getReusableTemplateMatch(
          arrivalLocation,
          departureLocation,
          dayCount,
        );

        if (cancelled) return;

        const templateRoutes = Array.isArray(match?.template?.routes)
          ? match.template.routes
          : [];

        if (!match?.found || templateRoutes.length === 0) {
          setTemplateAppliedKey(key);
          return;
        }

        setRouteDetails((prev) =>
          Array.from({ length: dayCount }, (_, idx): RouteRow => {
            const r = templateRoutes[idx] || {};
            const previous = prev[idx];
            const viaRoutes = Array.isArray(r.via_routes)
              ? r.via_routes
                  .map((vr: any) => ({
                    itinerary_via_location_ID: Number(vr.itinerary_via_location_ID),
                    itinerary_via_location_name: String(vr.itinerary_via_location_name || ""),
                  }))
                  .filter(
                    (vr: any) =>
                      Number.isFinite(vr.itinerary_via_location_ID) &&
                      vr.itinerary_via_location_name.trim(),
                  )
              : [];
            const isFirstRow = idx === 0;
            const isLastRow = idx === dayCount - 1;

            return {
              id: idx + 1,
              day: idx + 1,
              date: addDaysToDDMMYYYY(tripStartDate, idx),
              source: isFirstRow
                ? arrivalLocation
                : String(r.location_name ?? previous?.source ?? ""),
              next: isLastRow
                ? departureLocation
                : String(r.next_visiting_location ?? previous?.next ?? ""),
              via: String(r.via_route ?? previous?.via ?? ""),
              via_routes: viaRoutes,
              no_of_km:
                r.no_of_km !== undefined &&
                r.no_of_km !== null &&
                String(r.no_of_km).trim() !== ""
                  ? Number(r.no_of_km)
                  : previous?.no_of_km ?? 0,
              directVisit: Number(r.direct_to_next_visiting_place ?? 0) === 1 ? "Yes" : "No",
            };
          }),
        );

        setTemplateAppliedKey(key);
        toast({
          title: "Route template loaded",
          description:
            "Applied saved route details only. Your itinerary preference and vehicle selections were kept unchanged.",
        });
      } catch (error) {
        console.error("Failed to load matching itinerary route template", error);
        if (!cancelled) setTemplateAppliedKey(key);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
  itineraryPlanId,
  itineraryTypeSelect,
  itineraryTypes,
  arrivalLocation,
  departureLocation,
  tripStartDate,
  tripEndDate,
  templateAppliedKey,
  toast,
  setRouteDetails,
]);
  // Auto-open route suggestions modal when itinerary type is "Default"
  useEffect(() => {
    if (itineraryTypeSelect && itineraryTypes.length > 0) {
      const selectedType = itineraryTypes.find(
        (t) => t.id === itineraryTypeSelect
      );
      const isDefaultType = selectedType?.label?.trim().toLowerCase() === "default";

      if (!isDefaultType) {
        defaultRouteWarningShownRef.current = false;
        return;
      }

      // Check if the selected type is "Default"
      if (isDefaultType) {
        const hasRequiredBasicDetails =
          Boolean(arrivalLocation) &&
          Boolean(departureLocation) &&
          Boolean(tripStartDate) &&
          Boolean(tripEndDate);

        if (hasRequiredBasicDetails) {
          defaultRouteWarningShownRef.current = false;
          setShowDefaultRouteSuggestions(true);
        } else {
          setShowDefaultRouteSuggestions(false);

          // PHP parity: warn once until user changes type or completes required fields.
          if (!defaultRouteWarningShownRef.current) {
            toast({
              title: "Warning !!!",
              description:
                "Please Fill the basic itinerary details to proceed with the default Route Suggestions",
              variant: "destructive",
            });
            defaultRouteWarningShownRef.current = true;
          }
        }
      }
    }
  }, [itineraryTypeSelect, itineraryTypes, arrivalLocation, departureLocation, tripStartDate, tripEndDate, routeDetails.length]);

 useEffect(() => {
  let isMounted = true;
  const requestId = ++vehicleTypeRequestRef.current;
  setVehicleTypes((previous: any[]) => previous.some((v) => v.draftQuoteStatus !== undefined)
    ? previous.map(({ draftQuoteStatus, draftQuoteCost, draftQuoteScope, ...v }) => v) : previous);

  const exactPayload = buildVehicleRouteLocationPayload({
    rows: routeDetails,
    arrivalLocation,
    departureLocation,
  });

  const authenticatedRole = getAuthenticatedRoleId();
  const authenticatedUser = getAuthenticatedUser();
  const isTravelExpertCabs =
    (context.pageMode === undefined || context.pageMode === "create-itinerary") &&
    itineraryPreference === "vehicle" &&
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/create-itinerary") &&
    ((authenticatedRole === USER_ROLES.TRAVEL_EXPERT || (authenticatedRole === USER_ROLES.AGENT || authenticatedRole === USER_ROLES.ADMIN || authenticatedRole === USER_ROLES.ACCOUNTS || authenticatedRole === USER_ROLES.OPERATION)) ||
      (authenticatedRole === USER_ROLES.STAFF &&
        Number(authenticatedUser?.permissionRoleId ?? 0) === 3 &&
        Number(authenticatedUser?.staffId ?? authenticatedUser?.staff_id ?? 0) > 0));

  // DVI_TE_TOURS_VEHICLE_FIRST_V1: preload options for Travel Expert Tours only.
  const isTravelExpertTours =
    (context.pageMode === undefined || context.pageMode === "create-itinerary") &&
    itineraryPreference === "both" &&
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/create-itinerary") &&
    ((authenticatedRole === USER_ROLES.TRAVEL_EXPERT || (authenticatedRole === USER_ROLES.AGENT || authenticatedRole === USER_ROLES.ADMIN || authenticatedRole === USER_ROLES.ACCOUNTS || authenticatedRole === USER_ROLES.OPERATION)) ||
      (authenticatedRole === USER_ROLES.STAFF &&
        Number(authenticatedUser?.permissionRoleId ?? 0) === 3 &&
        Number(authenticatedUser?.staffId ?? authenticatedUser?.staff_id ?? 0) > 0));

  // DVI_ACCOUNTS_VEHICLE_FIRST_V12: Accounts Create Itinerary shares Admin's vehicle-first UI.
  const isAccountsCreateVehicleFirst =
    authenticatedRole === USER_ROLES.ACCOUNTS &&
    (context.pageMode === undefined || context.pageMode === "create-itinerary") &&
    (itineraryPreference === "vehicle" || itineraryPreference === "both") &&
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/create-itinerary");

  const vehicleBlockOwnsSelection = isTravelExpertCabs || isTravelExpertTours;
  const protectedSelection = Boolean(itineraryPlanId || continueFromPlanId || context.protectVehicleSelection);
  const draftQuote = vehicleBlockOwnsSelection && !protectedSelection && !context.embeddedDraft && !requiresTransportEarlyArrivalPreference && !skipReusableRouteTemplate
    ? buildDraftVehicleQuote({ rows: routeDetails, tripStartDate, tripEndDate,
        arrivalLocation, departureLocation, startTime: context.startTime,
        endTime: context.endTime, departureType })
    : undefined;
  const routeIncomplete = exactPayload.routes.length === 0 ||
    exactPayload.routes.length !== routeDetails.length;

  const referenceQuote = routeIncomplete && vehicleBlockOwnsSelection && !protectedSelection &&
    !context.embeddedDraft && !requiresTransportEarlyArrivalPreference && !skipReusableRouteTemplate
    ? buildReferenceVehicleQuote({ tripStartDate, arrivalLocation, departureLocation,
        startTime: context.startTime, departureType }) : undefined;

  if (routeIncomplete) {
    if (isTravelExpertCabs || isTravelExpertTours) {
      // Vehicle selection must be possible before entering Route Details.
      // This is the unfiltered catalogue; the existing route-specific API
      // below still applies when a route is complete.
      void (async () => {
        try {
          const options = await fetchVehicleTypes();
          if (!isMounted || vehicleTypeRequestRef.current !== requestId) return;
          setVehicleTypes(Array.isArray(options) ? options : []);
          setSelectedVehicleIds([]);
          setEligibleVehicleTypeIds([]);
          if (referenceQuote) {
            const route = referenceQuote.routes[0];
            try {
              const result = await fetchEligibleVehicleTypes({
                sourceLocation: [route.source], nextVisitingLocation: [route.destination],
                routes: referenceQuote.routes, draftQuote: referenceQuote, propagateError: true,
              });
              if (!isMounted || vehicleTypeRequestRef.current !== requestId) return;
              const byId = new Map((result.vehicleTypes || []).filter(v => v.draftQuoteScope === "reference-transfer")
                .map(v => [String(v.id), v] as const));
              // Reference quotes are NOT full-route eligibility. Keep the entire catalogue
              // and do not change eligibleVehicleTypeIds based on this partial estimate.
              setVehicleTypes((Array.isArray(options) ? options : []).map(v => {
                const quote = byId.get(String(v.id));
                return quote ? { ...v, draftQuoteCost: quote.draftQuoteCost,
                  draftQuoteStatus: quote.draftQuoteStatus, draftQuoteScope: quote.draftQuoteScope } : v;
              }));
            } catch (error) {
              if (isMounted && vehicleTypeRequestRef.current === requestId)
                console.warn("Vehicle reference transfer quotation unavailable", error);
            }
          }
        } catch (error) {
          console.error("Failed to load Cabs vehicle types", error);
          if (!isMounted || vehicleTypeRequestRef.current !== requestId) return;
          setVehicleTypes([]);
          setSelectedVehicleIds([]);
          setEligibleVehicleTypeIds([]);
        }
      })();
    } else {
      // Unchanged route-first behavior for other roles and screens.
      setVehicleTypes([]);
      setSelectedVehicleIds([]);
      setEligibleVehicleTypeIds([]);
    }
    return () => {
      isMounted = false;
    };
  }

  (async () => {
    try {
      let result = await fetchEligibleVehicleTypes({
        itineraryPlanId: vehicleLookupPlanId ?? null,
        sourceLocation: exactPayload.sourceLocation,
        nextVisitingLocation: exactPayload.nextVisitingLocation,
        routes: exactPayload.routes,
        draftQuote,
        propagateError: true,
      });

      let hasVehicleTypes =
        Array.isArray(result?.vehicleTypes) && result.vehicleTypes.length > 0;

      let apiEligibleVehicleTypeIds = hasVehicleTypes
        ? getVehicleTypeIdsFromOptions(result?.vehicleTypes)
        : [];

      const fallbackPayload = buildVehicleRouteLocationPayload({
        rows: routeDetails,
        arrivalLocation,
        departureLocation,
        simplify: true,
      });

      const fallbackIsDifferent =
        JSON.stringify(fallbackPayload) !== JSON.stringify(exactPayload);

      // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ Existing exact vehicle matching stays first priority.
      if (
        !hasVehicleTypes &&
        fallbackIsDifferent &&
        fallbackPayload.sourceLocation.length > 0 &&
        fallbackPayload.nextVisitingLocation.length > 0
      ) {
        result = await fetchEligibleVehicleTypes({
          itineraryPlanId: vehicleLookupPlanId ?? null,
          sourceLocation: fallbackPayload.sourceLocation,
          nextVisitingLocation: fallbackPayload.nextVisitingLocation,
          routes: exactPayload.routes,
        draftQuote,
        propagateError: true,
        });

        hasVehicleTypes =
          Array.isArray(result?.vehicleTypes) && result.vehicleTypes.length > 0;

        apiEligibleVehicleTypeIds = hasVehicleTypes
          ? getVehicleTypeIdsFromOptions(result?.vehicleTypes)
          : [];
      }

      if (!isMounted || vehicleTypeRequestRef.current !== requestId) return;

      const nextVehicleTypes = Array.isArray(result?.vehicleTypes)
        ? result.vehicleTypes
        : [];

setVehicleTypes(nextVehicleTypes);
setEligibleVehicleTypeIds(apiEligibleVehicleTypeIds);

setSelectedVehicleIds(
  Array.isArray(result?.selectedVehicleIds)
    ? result.selectedVehicleIds
    : []
);

// One automatic owner for the shared VehicleBlock; never overwrite saved/manual rows here.
if (!vehicleBlockOwnsSelection && !protectedSelection) {
  const recommendedVehicleTypeId = getRecommendedVehicleTypeIdForPax({ vehicleTypes: nextVehicleTypes, totalTravellingPax });
  if (recommendedVehicleTypeId) setVehicles((prev: VehicleRow[]) => {
    if (!isMounted || vehicleTypeRequestRef.current !== requestId || prev.length !== 1 || prev[0].type || prev[0].vehicle_details_id) return prev;
    return [{ ...prev[0], type: recommendedVehicleTypeId, count: 1 }];
  });
}
    } catch (error) {
      console.error("Failed to load eligible vehicle types", error);

      if (isMounted && vehicleTypeRequestRef.current === requestId) {
        setVehicleTypes([]);
        setSelectedVehicleIds([]);
        setEligibleVehicleTypeIds([]);
      }
    }
  })();

  return () => {
    isMounted = false;
  };
}, [
  routeDetails,
  itineraryPlanId,
  vehicleLookupPlanId,
  arrivalLocation,
  departureLocation,
  itineraryTypeSelect,
  itineraryTypes,
  itineraryPreference,
  context.pageMode,
  travellerCounts.totalAdults,
  travellerCounts.totalChildren,
  travellerCounts.totalInfants,
  totalTravellingPax,
  tripStartDate, tripEndDate, departureType,
  context.startTime, context.endTime, context.embeddedDraft, context.protectVehicleSelection,
  requiresTransportEarlyArrivalPreference, continueFromPlanId, skipReusableRouteTemplate,
]);
}
