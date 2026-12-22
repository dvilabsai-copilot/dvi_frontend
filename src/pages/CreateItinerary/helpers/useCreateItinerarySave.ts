import { USER_ROLES } from "@/constants/systemRoles";
import { ApiError } from "@/lib/api";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { explicitSelectedViaHotspotIds, selectedGroupsForRoute } from "./viaRouteSelectedOnlyPayload";
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { HotelArrivalPolicyRequest } from "@/services/itinerary";
import type { SimpleOption } from "@/services/itineraryDropdownsMock";
import { parseDDMMYYYY, toISOFromDDMMYYYY, toISOFromDDMMYYYYAndTime } from "./itineraryUtils";
import { getRoomOccupancyValidationError } from "./useRoomsAndTravellers";
import { isAddRouteStartValid } from "./addRoutePrefill.utils";
import { transportTripTypePlanField, transportLocalPackagePlanFields, readSavedLocalPackage } from "./transportTripTypePersistence";
import { buildDailyVehicleUsageFields, hasStandbyPreview, stationaryNoVehicleDraftError, isDailyVehicleUsageDraftEnabled } from "./dailyVehicleUsagePreview.utils";

export type ArrivalPolicySaveDecision = {
  previousDayBillingDecisionProvided: boolean;
  previousDayBillingConfirmed: boolean;
  reviewRequired?: boolean;
};

export function useCreateItinerarySave(context: Record<string, any>) {
  const {
    isAddRouteContinuation = false,
    continuationSource,
    agentId,
  pendingNewAgent,
  isAgentLogin,
  loggedInAgentId,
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
    selectedHotelFacilityIds,
    routeDetails,
    vehicles,
    vehiclePaxValidationError,
    setValidationErrors,
    toast,
    mealPlanCode,
    foodPreferences,
    mealPlanOptions,
    startTime,
    endTime,
    noOfNights,
    noOfDays,
    specialInstructions,
    transportTripType,
itineraryPlanId,
continueFromPlanId,
buildTravellers,
    arrivalPolicyDecision,
    ItineraryService: itineraryService,
    setArrivalPolicyModal,
    setIsResolvingArrivalPolicy,
    setShowRouteConfirm,
    directToursSaveRef, // DVI_TE_TOURS_OPTIMIZE_SAFE_V2

    rooms,
    applyArrivalPolicyDecision,
    setPendingPayload,
    lastArrivalPolicyDecisionKey,
    isSaving,
    allowArrivalPolicyFetchFallback,
    requiresTransportEarlyArrivalPreference,
    transportEarlyArrivalOption,
    transportEarlyArrivalHotelName,
    transportEarlyArrivalLocationName,
    transportEarlyArrivalRestMinutes,
    transportOvernightLocationName,
  } = context;

  const validateBeforeSave = (): boolean => {
    if (hasStandbyPreview(routeDetails)) {
      const error = !isDailyVehicleUsageDraftEnabled() || pendingNewAgent || itineraryPreference === "hotel"
        ? "No Vehicle requires an enabled vehicle draft with an existing agent."
        : stationaryNoVehicleDraftError(routeDetails);
      if (error) {
        toast({ title: "Check vehicle usage", description: error, variant: "destructive" });
        return false;
      }
    }
    if (
      itineraryPreference === "vehicle" &&
      transportTripType === "local"
    ) {
      const selected = context.localRentalPackage;

      if (!readSavedLocalPackage({
        transport_local_package_hours: selected?.hours,
        transport_local_package_km: selected?.km,
      })) {
        toast({
          title: "Select Local Rental Package",
          description: "Choose 4 Hrs / 40 KM, 8 Hrs / 80 KM or 12 Hrs / 120 KM.",
          variant: "destructive",
        });
        return false;
      }
    }

    const errors: Record<string, string> = {};

  if (isAgentLogin ? !loggedInAgentId : (!pendingNewAgent && !agentId)) {
    errors.agentId = isAgentLogin
      ? "Unable to identify the signed-in agent. Please sign in again."
      : "Please select an Agent";
  }
    if (!arrivalLocation) errors.arrivalLocation = "Please select Arrival";
    if (!departureLocation) errors.departureLocation = "Please select Departure";
 if (!tripStartDate) errors.tripStartDate = "Please select Trip Start Date";
if (!tripEndDate) errors.tripEndDate = "Please select Trip End Date";

if (isAddRouteContinuation) {
  const previousEnd =
    continuationSource?.plan?.trip_end_date_and_time;

  if (!previousEnd) {
    errors.tripStartDate =
      "Previous itinerary is still loading. Please try again.";
  } else if (
    tripStartDate &&
    startTime &&
    !isAddRouteStartValid(tripStartDate, startTime, previousEnd)
  ) {
    errors.tripStartDate =
      "The new route must start at least 10 minutes after " +
      "the previous itinerary ends.";
  }
}

const validationStartDate = parseDDMMYYYY(tripStartDate);
const validationEndDate = parseDDMMYYYY(tripEndDate);

if (
  validationStartDate &&
  validationEndDate &&
  validationEndDate >= validationStartDate
) {
  const startUtc = Date.UTC(
    validationStartDate.getFullYear(),
    validationStartDate.getMonth(),
    validationStartDate.getDate()
  );

  const endUtc = Date.UTC(
    validationEndDate.getFullYear(),
    validationEndDate.getMonth(),
    validationEndDate.getDate()
  );

  const expectedRouteCount =
    Math.floor(
      (endUtc - startUtc) /
        (24 * 60 * 60 * 1000)
    ) + 1;

if (routeDetails.length < expectedRouteCount) {
  errors.tripEndDate =
    "Route details are still updating. Please try saving again.";
} else {
  const activeRoutes =
    routeDetails.slice(0, expectedRouteCount);

  const incompleteRouteIndex =
    activeRoutes.findIndex((route) => {
      const source =
        String(route?.source ?? "").trim();

      const destination =
        String(route?.next ?? "").trim();

      return !source || !destination;
    });

  if (incompleteRouteIndex >= 0) {
    errors.tripEndDate =
      `Route Day ${incompleteRouteIndex + 1} is incomplete. ` +
      "Please select both From and To locations before saving.";
  }
}
}

if (!itineraryTypeSelect) errors.itineraryTypeSelect = "Please select Itinerary Type";
    if (!arrivalType) errors.arrivalType = "Please select Arrival Type";

    if (budget === "" || Number(budget) <= 0) errors.budget = "Please enter a valid Budget";

    if (!entryTicketRequired) errors.entryTicketRequired = "Please select Entry Ticket Required option";
    if (!guideRequired) errors.guideRequired = "Please select Guide for Itinerary option";
    if (!nationality) errors.nationality = "Please select Nationality";
    if (itineraryPreference !== "vehicle" && !foodPreference) {
      errors.foodPreference = "Please select Food Preference";
    }

    if (
      (itineraryPreference === "hotel" || itineraryPreference === "both") &&
      selectedHotelCategoryIds.length === 0
    ) {
      errors.hotelCategory = "Please select at least one Hotel Category";
    }

 if (requiresTransportEarlyArrivalPreference && !transportEarlyArrivalOption) {
  errors.transportEarlyArrivalOption =
    "Please select the guest's early-arrival preference.";
}

if (
  requiresTransportEarlyArrivalPreference &&
  transportEarlyArrivalOption === "OTHER_LOCATION" &&
  !String(transportEarlyArrivalLocationName || "").trim()
) {
  errors.transportEarlyArrivalOption =
    "Please enter the guest's preferred resting location.";
}

if (
  requiresTransportEarlyArrivalPreference &&
  transportEarlyArrivalOption &&
  (
    !Number.isInteger(Number(transportEarlyArrivalRestMinutes)) ||
    Number(transportEarlyArrivalRestMinutes) < 30 ||
    Number(transportEarlyArrivalRestMinutes) > 720
  ) &&
  transportEarlyArrivalOption !== "REFRESHMENT_BEFORE_SIGHTSEEING"
) {
  errors.transportEarlyArrivalOption =
    "Rest duration must be between 30 and 720 minutes.";
}

    const firstRoute = routeDetails[0];
    if (!firstRoute?.source) errors.firstRouteSource = "Please fill first day From location";
if (!firstRoute?.next) errors.firstRouteNext = "Please fill first day To destination";
    if (itineraryPreference === "vehicle" || itineraryPreference === "both") {
      const missingType = vehicles.some((v) => !v.type);

      if (missingType) {
        errors.vehicleType = "Please select Vehicle Type for all rows";
      } else if (vehiclePaxValidationError) {
        errors.vehicleType = vehiclePaxValidationError;
      }
    }

    setValidationErrors(errors);

    const keys = Object.keys(errors);
    if (!keys.length) return true;

    const firstKey = keys[0];
    let selector = "";

    switch (firstKey) {
      case "agentId":
        selector = "[data-field='agentId']";
        break;
      case "arrivalLocation":
        selector = "[data-field='arrivalLocation']";
        break;
      case "departureLocation":
        selector = "[data-field='departureLocation']";
        break;
      case "tripStartDate":
        selector = "[data-field='tripStartDate']";
        break;
      case "tripEndDate":
        selector = "[data-field='tripEndDate']";
        break;
      case "itineraryTypeSelect":
        selector = "[data-field='itineraryTypeSelect']";
        break;
      case "arrivalType":
        selector = "[data-field='arrivalType']";
        break;
      case "budget":
        selector = "[data-field='budget']";
        break;
      case "entryTicketRequired":
        selector = "[data-field='entryTicketRequired']";
        break;
      case "guideRequired":
        selector = "[data-field='guideRequired']";
        break;
      case "nationality":
        selector = "[data-field='nationality']";
        break;
      case "foodPreference":
        selector = "[data-field='foodPreference']";
        break;
      case "hotelCategory":
        selector = "[data-field='hotelCategory']";
        break;
      case "transportEarlyArrivalOption":
      case "transportEarlyArrivalHotelName":
        selector = "[data-field='transportEarlyArrivalOption']";
        break;
      case "firstRouteSource":
      case "firstRouteNext":
        selector = "[data-field='firstRouteSource']";
        break;
      case "vehicleType":
        selector = "[data-field='vehicleType']";
        break;
      default:
        selector = "";
    }

    if (selector && typeof document !== "undefined") {
      const el = document.querySelector<
        HTMLInputElement | HTMLButtonElement | HTMLElement
      >(
        `${selector} input, ${selector} button, ${selector} [role='combobox'], ${selector} select`
      );
      if (el && "focus" in el) (el as HTMLInputElement | HTMLButtonElement).focus();
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    toast({
      title: firstKey === "agentId" && isAgentLogin
        ? "Unable to identify your Agent account. Please sign in again."
        : "Please fix the highlighted fields",
      variant: "destructive",
    });
    return false;
  };

  // ----------------- SAVE -----------------

// Ã¢Å“â€¦ COPY-PASTE: buildPayload() (replace your existing one)

// ----------------- SAVE -----------------

// Ã¢Å“â€¦ REPLACE existing buildPayload with this one
const buildPayload = () => {
  const noVehicleError = stationaryNoVehicleDraftError(routeDetails);
  if (noVehicleError) throw new Error(noVehicleError);
  const { totalAdults, totalChildren, totalInfants, totalExtraBeds, travellerRows } =
    buildTravellers();

  // ---- helper: always produce a valid numeric id (prevents NaN->null) ----
const resolveOptionId = (raw: any, options: SimpleOption[]): number => {
  const value = String(raw ?? "").trim();

  if (!value) return 0;

  // Dropdown may already provide a numeric ID.
  const directId = Number(value);

  if (Number.isInteger(directId) && directId > 0) {
    return directId;
  }

  // Treat spaces, hyphens and underscores as equivalent.
  const normalizeLabel = (input: unknown) =>
    String(input ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const normalizedValue = normalizeLabel(value);

  const matchedOption = options.find((option: any) => {
    const optionLabel = normalizeLabel(
      option?.label ??
      option?.name ??
      option?.food_type_name ??
      option?.foodTypeName
    );

    return optionLabel === normalizedValue;
  });

  const matchedId = Number(
    (matchedOption as any)?.id ??
    (matchedOption as any)?.food_type ??
    (matchedOption as any)?.foodTypeId ??
    0
  );

  if (Number.isInteger(matchedId) && matchedId > 0) {
    return matchedId;
  }

  // Final fallback for APIs where the dropdown value itself is the label.
const foodTypeByLabel: Record<string, number> = {
  vegetarian: 1,
  veg: 1,
  nonvegetarian: 2,
  nonveg: 2,
  jain: 3,
  vegan: 4,
  egg: 5,
  eggetarian: 5,
  eggeterian: 5,
};



  return foodTypeByLabel[normalizedValue] ?? 0;
};

  const itinerary_type =
    itineraryTypeSelect && itineraryTypeSelect !== ""
      ? Number(itineraryTypeSelect)
      : itineraryPreference === "vehicle"
      ? 1
      : itineraryPreference === "hotel"
      ? 2
      : 3;

const resolvedAgentId =
  pendingNewAgent
    ? 0
    : isAgentLogin &&
        loggedInAgentId
      ? Number(
          loggedInAgentId,
        )
      : (
          (agentId as number) ??
          0
        );

  const itinerary_preference =
    itineraryPreference === "vehicle"
      ? 2
      : itineraryPreference === "hotel"
      ? 1
      : 3;

const startDateForRoutes = parseDDMMYYYY(tripStartDate);
const endDateForRoutes = parseDDMMYYYY(tripEndDate);

let effectiveNoOfDays = Math.max(
  Number(noOfDays || 1),
  1
);

let effectiveNoOfNights = Math.max(
  Number(noOfNights || 0),
  0
);

if (
  startDateForRoutes &&
  endDateForRoutes &&
  endDateForRoutes >= startDateForRoutes
) {
  const startUtc = Date.UTC(
    startDateForRoutes.getFullYear(),
    startDateForRoutes.getMonth(),
    startDateForRoutes.getDate()
  );

  const endUtc = Date.UTC(
    endDateForRoutes.getFullYear(),
    endDateForRoutes.getMonth(),
    endDateForRoutes.getDate()
  );

  const ONE_DAY = 24 * 60 * 60 * 1000;

  effectiveNoOfDays =
    Math.floor((endUtc - startUtc) / ONE_DAY) + 1;

  effectiveNoOfNights = Math.max(
    effectiveNoOfDays - 1,
    0
  );
}

// Never submit stale extra route rows after the itinerary duration
// has been reduced.
const activeRouteDetails = routeDetails.slice(
  0,
  effectiveNoOfDays
);

const routes = activeRouteDetails.map((r, index) => {
  let routeDate = r.date;

  if (startDateForRoutes) {
    const currentDate = new Date(
      startDateForRoutes.getFullYear(),
      startDateForRoutes.getMonth(),
      startDateForRoutes.getDate() + index
    );

    const day = String(currentDate.getDate()).padStart(2, "0");
    const month = String(currentDate.getMonth() + 1).padStart(2, "0");
    const year = currentDate.getFullYear();

    routeDate = `${day}/${month}/${year}`;
  }

  const isFirstRoute = index === 0;
  const isLastRoute =
    index === activeRouteDetails.length - 1;

  const finalSource =
    isFirstRoute && arrivalLocation
      ? arrivalLocation
      : r.source || "";

  const finalDestination =
    isLastRoute && departureLocation
      ? departureLocation
      : r.next || "";

  const routeChanged =
    finalSource !== (r.source || "") ||
    finalDestination !== (r.next || "");

  return {
    // Never reuse the previous route id if the route endpoints
    // changed because the itinerary was shortened/edited.
    itinerary_route_id: routeChanged
      ? 0
      : r.itinerary_route_id ?? 0,

    location_name: finalSource,
    next_visiting_location: finalDestination,
    ...buildDailyVehicleUsageFields({ ...r, source: finalSource, next: finalDestination, date: routeDate }),
    prefer_houseboats: isLastRoute || finalDestination !== r.next ? false : r.preferHouseboats,

    itinerary_route_date: routeDate
      ? toISOFromDDMMYYYY(routeDate)
      : undefined,

    no_of_days: index + 1,

    no_of_km: routeChanged
      ? 0
      : (
          r.no_of_km !== undefined &&
          r.no_of_km !== null &&
          String(r.no_of_km).trim() !== ""
            ? Number(r.no_of_km)
            : 0
        ),

    direct_to_next_visiting_place:
      !routeChanged && r.directVisit === "Yes"
        ? 1
        : 0,

    via_route: routeChanged
      ? ""
      : r.via || "",

    via_routes: routeChanged
      ? []
      : r.via_routes || [],
    // Child legs must transmit explicit cleared groups too, not just nonempty selections.
    ...(!routeChanged && (isTravelExpertUIAccount() || [USER_ROLES.ADMIN, USER_ROLES.OPERATION].includes(getAuthenticatedRoleId()))
      ? { via_selected_hotspot_ids: explicitSelectedViaHotspotIds(r),
          via_hotspot_selections: selectedGroupsForRoute(r) }
      : {}),
  };
});

  const preferred_hotel_category =
    itineraryPreference === "hotel" || itineraryPreference === "both"
      ? selectedHotelCategoryIds
      : [];

  const hotel_facilities =
    itineraryPreference === "hotel" || itineraryPreference === "both"
      ? selectedHotelFacilityIds
      : [];

const shouldUseFoodPreference = itineraryPreference !== "vehicle";
const food_type_id = shouldUseFoodPreference
  ? resolveOptionId(foodPreference, foodPreferences)
  : 0;
if (
  shouldUseFoodPreference &&
  (!Number.isInteger(food_type_id) || food_type_id <= 0)
) {
  throw new Error(
    `Invalid food preference value: ${String(foodPreference)}`
  );
}

const shouldUseMealPlan = itineraryPreference !== "vehicle";

const normalizedMealPlanCode =
  shouldUseMealPlan && mealPlanCode !== "__ALL__" ? mealPlanCode : "";

const selectedMealPlan = shouldUseMealPlan
  ? mealPlanOptions.find((p) => p.code === normalizedMealPlanCode)
  : undefined;

const meal_plan_breakfast =
  shouldUseMealPlan && Number(selectedMealPlan?.includesBreakfast ?? 0) ? 1 : 0;

const meal_plan_lunch =
  shouldUseMealPlan && Number(selectedMealPlan?.includesLunch ?? 0) ? 1 : 0;

const meal_plan_dinner =
  shouldUseMealPlan && Number(selectedMealPlan?.includesDinner ?? 0) ? 1 : 0;

const meal_plan_code = shouldUseMealPlan
  ? normalizedMealPlanCode || selectedMealPlan?.code || undefined
  : undefined;

  const trip_start_date = tripStartDate
    ? toISOFromDDMMYYYYAndTime(tripStartDate, startTime)
    : undefined;

  const trip_end_date = tripEndDate
    ? toISOFromDDMMYYYYAndTime(tripEndDate, endTime)
    : undefined;

  const pick_up_date_and_time =
    tripStartDate && startTime
      ? toISOFromDDMMYYYYAndTime(tripStartDate, startTime)
      : undefined;

  // base plan without id
  const planBase: any = {
    agent_id: resolvedAgentId,
  staff_id: 0,
  location_id: 0,

  // Set only when a NEW itinerary is created through Continue Planning.
  ...(continueFromPlanId && !itineraryPlanId
    ? {
        continue_from_plan_id: Number(continueFromPlanId),
      }
    : {}),

  arrival_point: arrivalLocation || "",
  departure_point: departureLocation || "",

  itinerary_preference,
  ...transportTripTypePlanField(itineraryPreference, transportTripType),
  ...transportLocalPackagePlanFields(itineraryPreference, transportTripType, context.localRentalPackage ?? null),
    itinerary_type,
    preferred_hotel_category,
    hotel_facilities,

    trip_start_date,
    trip_end_date,
    pick_up_date_and_time,

    arrival_type: arrivalType ? Number(arrivalType) : 0,
    departure_type: departureType ? Number(departureType) : 0,

   no_of_nights: effectiveNoOfNights,
no_of_days: effectiveNoOfDays,

    budget: budget === "" ? 0 : Number(budget),

    entry_ticket_required: entryTicketRequired
      ? Number(entryTicketRequired)
      : 0,
    guide_for_itinerary: guideRequired ? Number(guideRequired) : 0,
    nationality: nationality ? Number(nationality) : 0,

    food_type: food_type_id,
    meal_plan_code,
    meal_plan_breakfast,
    meal_plan_lunch,
    meal_plan_dinner,

    adult_count: totalAdults,
    child_count: totalChildren,
    infant_count: totalInfants,
    // Keep the legacy automatic extra-bed rule for triple-adult rooms when
    // the user has not explicitly added an extra bed in the room editor.
    total_extra_bed: totalExtraBeds > 0 ? totalExtraBeds : undefined,

special_instructions: specialInstructions || "",

transport_overnight_location_name:
  itineraryPreference === "vehicle"
    ? String(transportOvernightLocationName || "").trim() || null
    : null,

transport_early_arrival_option: requiresTransportEarlyArrivalPreference
  ? transportEarlyArrivalOption || undefined
  : undefined,

transport_early_arrival_hotel_name:
  requiresTransportEarlyArrivalPreference &&
  transportEarlyArrivalOption === "HOTEL_REST"
    ? String(transportEarlyArrivalHotelName || "").trim() || null
    : null,

transport_early_arrival_location_name:
  requiresTransportEarlyArrivalPreference &&
  (
    transportEarlyArrivalOption === "AIRPORT_LOUNGE" ||
    transportEarlyArrivalOption === "RESTAURANT_REST" ||
    transportEarlyArrivalOption === "OTHER_LOCATION"
  )
    ? String(transportEarlyArrivalLocationName || "").trim() || null
    : null,

transport_early_arrival_rest_minutes:
  requiresTransportEarlyArrivalPreference && transportEarlyArrivalOption
    ? transportEarlyArrivalOption === "REFRESHMENT_BEFORE_SIGHTSEEING"
      ? 60
      : Number(transportEarlyArrivalRestMinutes)
    : null,
  };

  // Ã¢Å“â€¦ inject itinerary_plan_id ONLY when editing
  const plan = itineraryPlanId
    ? {
        itinerary_plan_id: itineraryPlanId,
        ...planBase,
      }
    : planBase;

  const payload: any = {
    plan,
    routes,
    vehicles:
      itineraryPreference === "vehicle" || itineraryPreference === "both"
        ? vehicles.map((v) => ({
            vehicle_details_id: v.vehicle_details_id ?? 0,
            vehicle_type_id: v.type ? Number(v.type) : 0,
            vehicle_count: v.count ?? 1,
          }))
        : [],
    /*
      Vehicle-only itineraries do not have hotel rooms.

      Keep adult/child/infant totals on plan for passenger
      counts and vehicle-capacity validation, but do not send
      synthetic room-linked traveller rows to the API.

      Sending 5 Vehicle adults as five travellers with
      room_id: 1 makes backend occupancy validation interpret
      them as a hotel room and reject the itinerary with
      "Room 1 allows a maximum of 3 adults."

      Hotel/Both continue sending the normal room traveller
      breakdown.
    */
    travellers:
      itineraryPreference === "vehicle"
        ? []
        : travellerRows,
    previousDayBillingDecisionProvided:
      arrivalPolicyDecision.previousDayBillingDecisionProvided,
    previousDayBillingConfirmed:
      arrivalPolicyDecision.previousDayBillingConfirmed,
  };

  return payload;
};

const toYMD = (ddmmyyyy: string): string => {
  const dt = parseDDMMYYYY(ddmmyyyy);
  if (!dt) return "";
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const buildArrivalPolicyRequest = (): HotelArrivalPolicyRequest | null => {
  const routeDate = toYMD(tripStartDate);
  if (!routeDate || !startTime) return null;

  const firstRoute = routeDetails[0];
  return {
    routeDayNumber: 1,
    routeDate,
    arrivalDateTime: toISOFromDDMMYYYYAndTime(tripStartDate, startTime),
    arrivalCityName: arrivalLocation || firstRoute?.source || "",
    routeSourceCityName: firstRoute?.source || arrivalLocation || "",
    nightStayCityName: firstRoute?.next || departureLocation || "",
    previousDayBillingDecisionProvided: false,
    previousDayBillingConfirmed: false,
  };
};

const getArrivalPolicyDecisionKey = (request: HotelArrivalPolicyRequest | null) => {
  if (!request?.routeDate || !request?.arrivalDateTime) {
    return null;
  }

  const arrivalTimeHms = request.arrivalDateTime.includes("T")
    ? request.arrivalDateTime.split("T")[1]?.slice(0, 8) || ""
    : "";

  if (!arrivalTimeHms) {
    return null;
  }

  return [
    itineraryPreference,
    request.routeDate,
    arrivalTimeHms,
    request.arrivalCityName,
    request.routeSourceCityName,
    request.nightStayCityName,
  ].join("|");
};

const isEarlyArrivalPolicyRequest = (request: HotelArrivalPolicyRequest | null) => {
  const arrivalTimeHms = request?.arrivalDateTime?.includes("T")
    ? request.arrivalDateTime.split("T")[1]?.slice(0, 8) || ""
    : "";

  if (!arrivalTimeHms) {
    return false;
  }

  const [hours, minutes, seconds] = arrivalTimeHms.split(":").map((value) => Number(value || 0));
  const totalSeconds = (hours * 3600) + (minutes * 60) + seconds;
  return totalSeconds >= 3600 && totalSeconds < 28800;
};

const openArrivalPolicyDecisionModal = (request: HotelArrivalPolicyRequest) => {
  const routeDate = request.routeDate || "";
  const currentDate = routeDate ? new Date(`${routeDate}T00:00:00`) : new Date();
  const previousDay = new Date(currentDate);
  previousDay.setDate(previousDay.getDate() - 1);

  const formatDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  setArrivalPolicyModal({
    open: true,
    arrivalDate: formatDate(currentDate),
    previousDayDate: formatDate(previousDay),
    request,
  });
};

const runArrivalPolicyGate = async (


  request: HotelArrivalPolicyRequest,
  canReviewAfterSave = false,
): Promise<boolean> => {
  setIsResolvingArrivalPolicy(true);
  try {
    const policy = await itineraryService.resolveHotelArrivalPolicy(request);
    if (policy.requiresPreviousDayBillingConfirmation) {
      openArrivalPolicyDecisionModal(request);
      return false;
    }
    return true;
  } catch (e: any) {
    console.error("Failed to resolve arrival policy in create itinerary", e);

    if (canReviewAfterSave && (e instanceof TypeError ||
      (e instanceof ApiError && (e.status === 408 || e.status === 429 || e.status >= 500)))) {
      applyArrivalPolicyDecision({
        previousDayBillingDecisionProvided: false,
        previousDayBillingConfirmed: false,
        reviewRequired: true,
      });
      return true;
    }

    if (allowArrivalPolicyFetchFallback) {
      console.warn(
        "Smart Booking arrival policy request failed; continuing with normal backend validation.",
      );
      return true;
    }

    toast({
      title: "Arrival policy failed",
      description: e?.message || "Unable to evaluate arrival policy before saving.",
      variant: "destructive",
    });
    return false;
  } finally {
    setIsResolvingArrivalPolicy(false);
  }
};

const continueToRouteConfirmation = () => {
  // DVI_TE_TOURS_OPTIMIZE_SAFE_V2: only Travel Expert Tours provides this callback.
  const directSave = directToursSaveRef?.current;
  if (typeof directSave === "function") {
    directSave();
    return;
  }
  setShowRouteConfirm(true);
};

    const handleSaveClick = async () => {
    if (itineraryPreference === "hotel" || itineraryPreference === "both") {
      const invalidRoom = (rooms || []).find((room: any) =>
        getRoomOccupancyValidationError(room)
      );

      if (invalidRoom) {
        toast({
          title: "Invalid room occupancy",
          description: getRoomOccupancyValidationError(invalidRoom),
          variant: "destructive",
        });
        return;
      }

    }

    const ok = validateBeforeSave();
    if (!ok) return;
    const payload = buildPayload();
    setPendingPayload(payload);

    // Vehicle-only plans do not have a hotel stay. Never call the hotel arrival
    // policy for this preference: besides being unnecessary, that endpoint can
    // reject vehicle-agent requests as hotel mutations. Early vehicle arrivals
    // are handled by the transport-only inline preference and backend guard.
    if (itineraryPreference === "vehicle") {
      applyArrivalPolicyDecision({
        previousDayBillingDecisionProvided: false,
        previousDayBillingConfirmed: false,
      });
      continueToRouteConfirmation();
      return;
    }

    const request = buildArrivalPolicyRequest();
    if (!request) {
      applyArrivalPolicyDecision({
        previousDayBillingDecisionProvided: false,
        previousDayBillingConfirmed: false,
      });
      continueToRouteConfirmation();
      return;
    }

    const currentDecisionKey = getArrivalPolicyDecisionKey(request);
    const hasUnchangedConfirmedEarlyArrival =
      isEarlyArrivalPolicyRequest(request) &&
      Boolean(currentDecisionKey) &&
      currentDecisionKey === lastArrivalPolicyDecisionKey;

    // Reuse the saved decision only when the arrival inputs are unchanged.
    // A changed time/location must go through the policy gate again.
    applyArrivalPolicyDecision({
      previousDayBillingDecisionProvided: hasUnchangedConfirmedEarlyArrival,
      previousDayBillingConfirmed: hasUnchangedConfirmedEarlyArrival,
    });

    if (hasUnchangedConfirmedEarlyArrival) {
      continueToRouteConfirmation();
      return;
    }

    const canProceed = await runArrivalPolicyGate(request, true);
    if (!canProceed) return;

    continueToRouteConfirmation();
  };

const handleConfirmClose = () => {
  if (isSaving) return;

  setShowRouteConfirm(false);
  setPendingPayload(null);
};


  return {
    validateBeforeSave,
    buildPayload,
    buildArrivalPolicyRequest,
    getArrivalPolicyDecisionKey,
    isEarlyArrivalPolicyRequest,
    openArrivalPolicyDecisionModal,
    runArrivalPolicyGate,
    continueToRouteConfirmation,
    handleSaveClick,
    handleConfirmClose,
  };
}
