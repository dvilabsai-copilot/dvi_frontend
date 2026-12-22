import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState } from "react";
import { buildDailyVehicleUsageFields, hasStandbyPreview, stationaryNoVehicleDraftError, isDailyVehicleUsageDraftEnabled } from "./dailyVehicleUsagePreview.utils";
import { startDviJourney, awaitDviJourneyDetails, cancelDviJourney, completeDviJourneyWithoutDetails, getDviJourneySnapshot } from "@/lib/dviJourneyEvents";
import { api, ApiError } from "@/lib/api";
import {
  quickOnboardAgent,
  resendPartnerActivation,
  type PendingNewAgentInput,
} from "@/services/auth";
import type { ItineraryDetailsLocationState } from "@/pages/itinerary-details/itinerary-details-route-state";
import {
  getDetailsDeduped,
  invalidateDetailsDeduped,
} from "@/pages/itinerary-details/utils/details-dedupe";
import { getRoomOccupancyValidationError } from "./useRoomsAndTravellers";
import { getItinerarySaveErrorMessage } from "./itinerarySaveError";
import { locationsApi } from "@/services/locations";
import { applyResolvedTravelExpertKm, validateTravelExpertDailyKm } from "./travelExpertMeasuredDailyKm";
import { withSelectedViaHotspots, explicitSelectedViaHotspotIds } from "./viaRouteSelectedOnlyPayload";
import type { ItinerarySaveNotice } from "./ItinerarySaveNoticeDialog";

function validateExplicitTransportPayload(payload: any): boolean {
  const plan = payload?.plan;
  const mode = plan?.transport_trip_type;

  if (Number(plan?.itinerary_preference) !== 2 ||
      (mode !== "local" && mode !== "transfer")) {
    return false;
  }

  const routes = payload?.routes;

  if (!Array.isArray(routes) || routes.length === 0) {
    throw new Error("Please enter a valid transport route.");
  }

  if (routes.some((route: any) =>
    !String(route.location_name ?? "").trim() ||
    !String(route.next_visiting_location ?? "").trim() ||
    !route.itinerary_route_date ||
    route.vehicle_usage === "STANDBY"
  )) {
    throw new Error("Local and One Way require complete active vehicle routes.");
  }

  if (mode === "local") {
    const hours = Number(plan.transport_local_package_hours);
    const km = Number(plan.transport_local_package_km);

    if (![4, 8, 12].includes(hours) || km !== hours * 10) {
      throw new Error("Select a valid Local rental package.");
    }
  }

  if (mode === "transfer") {
    if (routes.length !== 1 || Number(plan.no_of_days) !== 1) {
      throw new Error("One Way requires exactly one direct route.");
    }

    const route = routes[0];

    if (
      String(route.location_name).trim().toLowerCase() ===
      String(route.next_visiting_location).trim().toLowerCase()
    ) {
      throw new Error("One Way pickup and drop must be different.");
    }

    if (
      String(route.via_route ?? "").trim() ||
      route.via_routes?.length ||
      route.via_selected_hotspot_ids?.length ||
      route.via_hotspot_selections?.length
    ) {
      throw new Error("One Way does not support Via Routes.");
    }
  }

  return true;
}

const VEHICLE_PRICING_UNAVAILABLE_MESSAGE =
  "Vehicle is not available at the moment. Please choose a different vehicle.";

export function useCreateItineraryRouteSave(context: Record<string, any>) {
  const {
   buildPayload,
getAdditionalLegPayloads,
savedEditPlanIds = [],
requireLoadedEditChain = false,
inlineRouteStarts = [0],
    routeDetails = [],
    addRouteAfterSaveRef,
pendingNewAgent,
  onActivationEmailFailure,
  arrivalPolicyDecisionRef,
  setIsSaving,
    setActiveSaveType,
    setEstimatedSaveMs,
    startSaveProgress,
    itineraryPlanId,
    isDefaultItineraryTypeSelected,
    suggestedDefaultRoutes,
    buildPayloadForSuggestedRoute,
    ItineraryService: itineraryService,
    extractCreatedQuoteId,
    extractRouteFamilyBaseQuoteId,
    setSaveProgressPercent,
    toast,
    setSaveErrorMessage,
    setShowRouteConfirm,
    navigate,
    stopSaveProgress,
    setTransportLoadingMessageIndex,
    getEstimatedSaveMs,
    itineraryPreference,
    rooms,
  } = context;

const isSavingRef =
  useRef(false);
const [saveNotice, setSaveNotice] = useState<ItinerarySaveNotice | null>(null);

const acknowledgeSaveNotice = (notice: Omit<ItinerarySaveNotice, "onContinue">) => {
  if (context.dviEnableJourneyAnimation) cancelDviJourney();
  return new Promise<void>((resolve) => {
    setSaveNotice({
      ...notice,
      onContinue: () => {
        setSaveNotice(null);
        resolve();
      },
    });
  });
};

const verifiedTravelExpertKmRef = useRef(new Map<string, number>());

const partialSaveRef =
  useRef<
    NonNullable<
      ItineraryDetailsLocationState["partialSave"]
    > | null
  >(null);

/*
 * Once quick-onboard has succeeded during
 * this Create Itinerary session, keep the
 * returned ID.
 *
 * Therefore a failed itinerary save can be
 * retried without creating another Agent.
 *
 * The backend also independently provides
 * idempotency protection.
 */
const onboardedAgentRef =
  useRef<{
    key: string;
    agentId: number;
    email: string;
  } | null>(null);

const activationAttemptedAgentIdRef =
  useRef<number | null>(null);

const getPendingAgentKey = (
  agent: PendingNewAgentInput,
) =>
  JSON.stringify({
    name:
      String(agent.name || "")
        .trim(),
    companyName:
      String(
        agent.companyName || "",
      ).trim(),
    email:
      String(agent.email || "")
        .trim()
        .toLowerCase(),
    mobile:
      String(agent.mobile || "")
        .trim(),
  });

const sendActivationAfterPersistence =
  async (
    agent:
      | {
          agentId: number;
          email: string;
        }
      | null,
  ) => {
    if (
      !agent ||
      agent.agentId <= 0 ||
      !agent.email
    ) {
      return;
    }

    /*
     * A route family can persist several
     * route variants. Activation is still
     * attempted only once for this Agent.
     */
    if (
      activationAttemptedAgentIdRef
        .current ===
      agent.agentId
    ) {
      return;
    }

    activationAttemptedAgentIdRef.current =
      agent.agentId;

    try {
      /*
       * Reuse the EXISTING activation
       * endpoint/mechanism.
       */
      await resendPartnerActivation(
        agent.email,
      );
    } catch (activationError) {
      console.error(
        "Itinerary persisted, but Agent activation email could not be sent",
        activationError,
      );

      onActivationEmailFailure?.(
        agent.email,
      );
    }
  };

  const inlineSavedPlansRef = useRef<
  Array<{ planId: number; quoteId: string }>
>([]);

const inlineSaveUncertainRef = useRef(false);

const routeDateToIso = (value: string): string => {
  const match = String(value || "").match(
    /^(\d{2})\/(\d{2})\/(\d{4})$/,
  );

  if (!match) {
    throw new Error(`Invalid route date: ${value}`);
  }

  const [, day, month, year] = match;
  const date = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day)),
  );

  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    throw new Error(`Invalid route date: ${value}`);
  }

  return `${year}-${month}-${day}`;
};

const useRouteDateWithExistingTime = (
  routeDate: string,
  existingDateTime: unknown,
): string => {
  const datePart = routeDateToIso(routeDate);
  const timePart = String(existingDateTime || "").match(/T.*$/)?.[0];

  if (!timePart) {
    throw new Error("Itinerary start or end time is missing.");
  }

  return `${datePart}${timePart}`;
};

const applyVerifiedDistance = (payload: any) =>
  applyResolvedTravelExpertKm(payload, verifiedTravelExpertKmRef.current);

const buildInlineRoutePayloads = (basePayload: any) => {
  const noVehicleError = stationaryNoVehicleDraftError(routeDetails);
  if (noVehicleError) throw new Error(noVehicleError);
  const additionalPayloads: any[] =
    (getAdditionalLegPayloads?.() || []).map(applyVerifiedDistance);

  if (additionalPayloads.length) {
    const legs = [basePayload, ...additionalPayloads];

    const cleaned = legs.map((payload, index) => {
      const routes = Array.isArray(payload.routes)
        ? payload.routes
        : [];

      if (
        !routes.length ||
        routes.some(
          (route: any) =>
            !route.location_name ||
            !route.next_visiting_location ||
            !route.itinerary_route_date,
        )
      ) {
        throw new Error(`Route ${index + 1} is incomplete.`);
      }

      return {
        ...payload,
        plan: {
          ...payload.plan,
          agent_id:
            Number(payload.plan?.agent_id || 0) > 0
              ? Number(payload.plan.agent_id)
              : Number(basePayload.plan?.agent_id || 0),
          itinerary_plan_id: undefined,
        },
        routes: routes.map((route: any) => ({
          ...route,
          itinerary_route_id: 0,
        })),
        vehicles: (payload.vehicles || []).map(
          (vehicle: any) => ({
            ...vehicle,
            vehicle_details_id: 0,
          }),
        ),
      };
    });

    cleaned.forEach((payload, index) => {
      if (index === 0) return;

      const previousEnd = Date.parse(
        cleaned[index - 1].plan.trip_end_date,
      );

      const thisStart = Date.parse(
        payload.plan.trip_start_date,
      );

      if (
        !Number.isFinite(previousEnd) ||
        !Number.isFinite(thisStart) ||
        thisStart < previousEnd + 10 * 60 * 1000
      ) {
        throw new Error(
          `Route ${index + 1} must start at least 10 minutes after Route ${index} ends.`,
        );
      }
    });

    return cleaned;
  }

  const starts = [...inlineRouteStarts];

  if (
    starts[0] !== 0 ||
    starts.some(
      (start: number, index: number) =>
        !Number.isInteger(start) ||
        start < 0 ||
        (index > 0 && start <= starts[index - 1]),
    )
  ) {
    throw new Error("Invalid Add Route boundaries.");
  }

  return starts.map((start: number, index: number) => {
    const end = starts[index + 1] ?? routeDetails.length;
    const rows = routeDetails.slice(start, end);

    if (
      !rows.length ||
      rows.some(
        (row: any) =>
          !String(row.source || "").trim() ||
          !String(row.next || "").trim() ||
          !String(row.date || "").trim(),
      )
    ) {
      throw new Error(`Route ${index + 1} is incomplete.`);
    }

    const first = rows[0];
    const last = rows[rows.length - 1];

    const routes = rows.map((row: any, dayIndex: number) => ({
      itinerary_route_id: 0,
      location_name: String(row.source).trim(),
      next_visiting_location: String(row.next).trim(),
      ...buildDailyVehicleUsageFields(row),
      prefer_houseboats: dayIndex < rows.length - 1 ? row.preferHouseboats : false,
      itinerary_route_date: routeDateToIso(row.date),
      no_of_days: dayIndex + 1,
      no_of_km: Number(row.no_of_km || 0),
      direct_to_next_visiting_place:
        row.directVisit === "Yes" ? 1 : 0,
      via_route: row.via || "",
      via_routes: row.via_routes || [],
      via_selected_hotspot_ids: (isTravelExpertUIAccount() || [USER_ROLES.ADMIN, USER_ROLES.OPERATION].includes(getAuthenticatedRoleId())) ? explicitSelectedViaHotspotIds(row) : undefined,
    }));

    return {
      ...basePayload,
      plan: {
        ...basePayload.plan,
        itinerary_plan_id: undefined,
        continue_from_plan_id: undefined,
        route_variant_index: undefined,
        route_family_base_quote_id: undefined,
        arrival_point: String(first.source).trim(),
        departure_point: String(last.next).trim(),
        trip_start_date: useRouteDateWithExistingTime(
          first.date,
          basePayload.plan.trip_start_date,
        ),
        trip_end_date: useRouteDateWithExistingTime(
          last.date,
          basePayload.plan.trip_end_date,
        ),
        pick_up_date_and_time: useRouteDateWithExistingTime(
          first.date,
          basePayload.plan.pick_up_date_and_time ||
            basePayload.plan.trip_start_date,
        ),
        no_of_days: rows.length,
        no_of_nights: Math.max(0, rows.length - 1),
      },
      routes: applyResolvedTravelExpertKm({ routes }, verifiedTravelExpertKmRef.current).routes,
      vehicles: (basePayload.vehicles || []).map((vehicle: any) => ({
        ...vehicle,
        vehicle_details_id: 0,
      })),
    };
  });
};

const handleSaveWithType = async (
  type: "itineary_basic_info" | "itineary_basic_info_with_optimized_route",
) => {
  if (itineraryPreference === "hotel" || itineraryPreference === "both") {
    const invalidRoom = (rooms || []).find((room: any) =>
      getRoomOccupancyValidationError(room),
    );

    if (invalidRoom) {
      setShowRouteConfirm(false);
      setSaveErrorMessage(getRoomOccupancyValidationError(invalidRoom));
      return;
    }
  }

  if (isSavingRef.current) return;
  if (partialSaveRef.current) {
    const { quoteId } = partialSaveRef.current;
    navigate(`/itinerary-details/${quoteId}`, {
      replace: true,
      state: { partialSave: partialSaveRef.current } satisfies ItineraryDetailsLocationState,
    });
    return;
  }
/* DVI_TE_DAILY_450KM_RESOLVE_MISSING_DIRECT_V6: measured road km before saving; never skip a travelled segment. */
isSavingRef.current = true; // Guard double-clicks BEFORE awaiting the distance API.
const itineraryReviewWarnings = new Set<string>();
verifiedTravelExpertKmRef.current.clear();
if (isTravelExpertUIAccount()) {
  const teRows: any[] = Array.isArray(routeDetails) ? [...routeDetails] : [];
  let validationError = "";
  try {
    if (typeof getAdditionalLegPayloads === "function") {
      const additional = getAdditionalLegPayloads();
      if (Array.isArray(additional)) {
        for (const leg of additional) {
          if (Array.isArray(leg?.routes)) teRows.push(...leg.routes);
        }
      }
    }
    const outcome = await validateTravelExpertDailyKm(teRows, async (source, destination) => {
      const result = await locationsApi.list({ source, destination, page: 1, pageSize: 1 });
      return result.rows[0]?.distance_km ?? null;
    });
    validationError = outcome.error;
    if (!validationError && outcome.lookupWarnings.length && (
      inlineRouteStarts.length > 1 || savedEditPlanIds.length > 1 || teRows.length > routeDetails.length
    )) {
      validationError = outcome.lookupWarnings[0] + " Verify the distances before saving the linked route legs.";
    }
    if (!validationError) {
      verifiedTravelExpertKmRef.current = outcome.resolvedDirectKm;
      outcome.lookupWarnings.forEach(warning => itineraryReviewWarnings.add(warning));
    }
  } catch {
    validationError = "Unable to verify itinerary route kilometres. Please retry when the Locations API is available.";
  }
  if (validationError) {
    isSavingRef.current = false;
    verifiedTravelExpertKmRef.current.clear();
    setShowRouteConfirm(false);
    setSaveErrorMessage(validationError);
    return;
  }
}
// This begins only after the final route choice, immediately before the actual save API.
if (context.dviEnableJourneyAnimation) {
  // DVI_ENTERED_ROUTES_INFINITY_V1: the preview must not change saving or persistence.
  // Read main day-by-day rows plus validated Add Route drafts, if any.
  const dviEnteredRoutes = Array.isArray(routeDetails) ? [...routeDetails] : [];
  if (typeof getAdditionalLegPayloads === "function") {
    try {
      const additional = getAdditionalLegPayloads();
      if (Array.isArray(additional)) for (const leg of additional) {
        if (leg && Array.isArray(leg.routes)) dviEnteredRoutes.push(...leg.routes);
      }
    } catch {
      // Never block the actual save because of decorative route visualization.
    }
  }
  startDviJourney({ from: context.dviJourneyFrom, to: context.dviJourneyTo,
    preference: itineraryPreference, routes: dviEnteredRoutes,
    arrivalType: context.dviJourneyArrivalType, departureType: context.dviJourneyDepartureType });
}

let pendingAgentForActivation:
  | {
      agentId: number;
      email: string;
    }
  | null = null;

const airportPickupWarnings = new Set<string>();
const collectSaveWarnings = (response: any) => {
  if (Array.isArray(response?.itineraryReviewWarnings)) {
    for (const warning of response.itineraryReviewWarnings) {
      if (typeof warning === "string" && warning.trim()) itineraryReviewWarnings.add(warning);
    }
  }
  if (Array.isArray(response?.airportPickupWarnings)) {
    for (const warning of response.airportPickupWarnings) {
      if (typeof warning === "string" && warning.trim()) airportPickupWarnings.add(warning);
    }
  }
};
const saveItinerary = async (payload: any, requestType: typeof type) => {
  validateExplicitTransportPayload(payload);
  const saved = await itineraryService.create(payload, requestType);
  collectSaveWarnings(saved);
  return saved;
};

try {
  setIsSaving(true);
  setSaveErrorMessage(null);
  setActiveSaveType(type);

  if (requireLoadedEditChain && itineraryPlanId && !savedEditPlanIds.includes(Number(itineraryPlanId))) {
    throw new Error("Saved itinerary legs are not fully loaded. Reopen the complete journey before saving.");
  }

  // Always rebuild from the latest form state.
  // Do not save using an older cached pendingPayload.
  const canChooseViaHotspots = isTravelExpertUIAccount() || [USER_ROLES.ADMIN, USER_ROLES.OPERATION].includes(getAuthenticatedRoleId());
  const basePayload = applyVerifiedDistance(
    withSelectedViaHotspots(buildPayload(), routeDetails, canChooseViaHotspots),
  );

  // Check every independently entered leg, including a No Vehicle selection
  // that exists only in an embedded child form. Before any create/payment call.
  const draftLegs = [basePayload, ...(getAdditionalLegPayloads?.() || [])];

  // Explicit transport modes preserve the selected booking route.
  const explicitTransport = draftLegs.map(validateExplicitTransportPayload).some(Boolean);

  if (explicitTransport) {
    if (draftLegs.length > 1 || inlineRouteStarts.length > 1 ||
        savedEditPlanIds.length > 1) {
      throw new Error("Local and One Way require an independent transport booking.");
    }

    if (isDefaultItineraryTypeSelected() &&
        (suggestedDefaultRoutes?.length ?? 0) > 0) {
      throw new Error("Use a manual route for Local or One Way booking.");
    }

    type = "itineary_basic_info";
    setActiveSaveType(type);
  }

  if (canChooseViaHotspots && draftLegs.some(leg => Array.isArray(leg?.routes) && leg.routes.some((row: any) =>
      Array.isArray(row.via_selected_hotspot_ids) && row.via_selected_hotspot_ids.length > 0)) &&
      type === "itineary_basic_info_with_optimized_route") {
    type = "itineary_basic_info";
    setActiveSaveType(type);
    toast({ description: "Selected Via Route hotspots preserve your entered day order. Automatic route reordering was disabled." });
  }
  const hasNoVehicle = hasStandbyPreview(routeDetails) || draftLegs.some(leg =>
    Array.isArray(leg?.routes) && leg.routes.some((route: any) => route.vehicle_usage === "STANDBY"));
  if (hasNoVehicle) {
    if (!isDailyVehicleUsageDraftEnabled()) throw new Error("No Vehicle drafts are not enabled in this environment.");
    if (pendingNewAgent) throw new Error("Select an existing agent before saving No Vehicle.");
    if (itineraryPreference === "hotel") throw new Error("No Vehicle is not applicable to hotel-only itineraries.");
    if (isDefaultItineraryTypeSelected() && (suggestedDefaultRoutes?.length ?? 0) > 0) {
      throw new Error("No Vehicle supports manually entered drafts, not Smart Booking route alternatives.");
    }
    for (const [legIndex, leg] of draftLegs.entries()) {
      if (!leg.routes?.some((route: any) => route.vehicle_usage === "STANDBY")) continue;
      if (![2, 3].includes(Number(leg.plan?.itinerary_preference))) throw new Error("Route " + (legIndex + 1) + ": No Vehicle requires a vehicle itinerary.");
      if (leg.routes.some((route: any) => !route.location_name || !route.next_visiting_location || !route.itinerary_route_date)) throw new Error("Route " + (legIndex + 1) + " is incomplete.");
    }
    if (type !== "itineary_basic_info") {
      toast({ title: "Keeping your selected route", description: "No Vehicle days must not be reordered." });
      type = "itineary_basic_info";
      setActiveSaveType(type);
    }
  }

  let resolvedPendingAgentId = 0;

  if (pendingNewAgent) {
    const pendingAgentKey =
      getPendingAgentKey(
        pendingNewAgent,
      );

    /*
     * If Agent creation already succeeded
     * but itinerary persistence failed,
     * reuse the same ID on retry.
     */
    if (
      onboardedAgentRef.current
        ?.key === pendingAgentKey &&
      Number(
        onboardedAgentRef.current
          ?.agentId || 0,
      ) > 0
    ) {
      resolvedPendingAgentId =
        Number(
          onboardedAgentRef.current
            .agentId,
        );
    } else {
      /*
       * THIS is the first backend call for
       * the temporary Agent.
       *
       * It happens only after the user has
       * chosen one of the final route-save
       * options.
       */
      const onboardedAgent =
        await quickOnboardAgent(
          pendingNewAgent,
        );

      resolvedPendingAgentId =
        Number(
          onboardedAgent?.agentId ||
            0,
        );

      if (
        resolvedPendingAgentId <= 0
      ) {
        throw new Error(
          "Agent account was not created correctly. Please try again.",
        );
      }

      onboardedAgentRef.current = {
        key: pendingAgentKey,
        agentId:
          resolvedPendingAgentId,
        email:
          String(
            onboardedAgent.email ||
              pendingNewAgent.email,
          )
            .trim()
            .toLowerCase(),
      };
    }

    pendingAgentForActivation = {
      agentId:
        resolvedPendingAgentId,
      email:
        String(
          onboardedAgentRef.current
            ?.email ||
            pendingNewAgent.email,
        )
          .trim()
          .toLowerCase(),
    };
  }

  const decision =
    arrivalPolicyDecisionRef.current;
  if (decision.reviewRequired) {
    itineraryReviewWarnings.add("The arrival hotel policy could not be checked. Review early check-in in Itinerary Details before arranging the stay.");
  }

  /*
   * The EXISTING itinerary payload receives
   * the real Agent ID returned by quick
   * onboarding. No second assignment system.
   */
  const finalPayload = {
    ...basePayload,

    plan: {
      ...(basePayload?.plan ||
        {}),

      ...(resolvedPendingAgentId >
      0
        ? {
            agent_id:
              resolvedPendingAgentId,
          }
        : {}),
    },

    previousDayBillingDecisionProvided:
      decision.previousDayBillingDecisionProvided,

    previousDayBillingConfirmed:
      decision.previousDayBillingConfirmed,
  };
    const dayCount = Math.max(1, Number(finalPayload?.plan?.no_of_days ?? 1));
    const estimatedMs = getEstimatedSaveMs(dayCount, type);
    setEstimatedSaveMs(estimatedMs);
    startSaveProgress(estimatedMs);

    const isUpdate = !!itineraryPlanId;

    // Single POST endpoint for both create & update
    const isDefaultItinerary = isDefaultItineraryTypeSelected();

const selectedSmartBookingRoutes =
  isDefaultItinerary &&
  Array.isArray(suggestedDefaultRoutes)
    ? suggestedDefaultRoutes.slice(0, 5)
    : [];

const shouldCreateSmartBookingFamily =
  !itineraryPlanId &&
  selectedSmartBookingRoutes.length > 0;

const shouldSyncSmartBookingFamily =
  Boolean(itineraryPlanId) &&
  selectedSmartBookingRoutes.length > 0;

let res: any = null;

const createdRouteOptions: Array<{
  quoteId: string;
  label: string;
}> = [];

let sharedRouteFamilyBaseQuoteId = "";

const removeForeignPersistenceIds = (
  payload: any,
  targetPlanId?: number,
) => {
  const cleanRoutes = Array.isArray(payload?.routes)
    ? payload.routes.map((route: any) => {
        const cleanRoute = { ...(route || {}) };

        delete cleanRoute.itinerary_route_id;
        delete cleanRoute.itinerary_route_ID;

        return cleanRoute;
      })
    : [];

  const cleanVehicles = Array.isArray(payload?.vehicles)
    ? payload.vehicles.map((vehicle: any) => {
        const cleanVehicle = { ...(vehicle || {}) };

        delete cleanVehicle.vehicle_details_id;
        delete cleanVehicle.vehicle_details_ID;

        return cleanVehicle;
      })
    : payload?.vehicles;

  return {
    ...payload,
    plan: {
      ...(payload?.plan || {}),
      itinerary_plan_id:
        targetPlanId && targetPlanId > 0
          ? targetPlanId
          : undefined,
    },
    routes: cleanRoutes,
    vehicles: cleanVehicles,
  };
};

const buildSmartBookingRoutePayload = (
  route: any,
  index: number,
  targetPlanId?: number,
) => {
  const rawPayload =
    index === 0
      ? finalPayload
      : buildPayloadForSuggestedRoute(
          route,
          finalPayload,
        );

  const cleanPayload =
    removeForeignPersistenceIds(
      rawPayload,
      targetPlanId,
    );

  return {
    ...cleanPayload,
    plan: {
      ...(cleanPayload?.plan || {}),
      itinerary_plan_id:
        targetPlanId && targetPlanId > 0
          ? targetPlanId
          : undefined,
      route_variant_index: index + 1,
      route_variant_count:
        selectedSmartBookingRoutes.length,
      route_family_base_quote_id:
        sharedRouteFamilyBaseQuoteId ||
        undefined,
    },
  };
};

const saveSmartBookingRoutePayload = async (
  payload: any,
  index: number,
) => {
  try {
    return await saveItinerary(
      payload,
      type,
    );
  } catch (routeError) {
    const partialPayload =
      routeError instanceof ApiError &&
      routeError.status === 422
        ? (routeError.payload as any)
        : null;

    const partialPlanId = Number(
      partialPayload?.planId || 0,
    );

    const partialQuoteId = String(
      partialPayload?.quoteId || "",
    ).trim();

    const isRecoverablePartial =
      partialPayload?.creationStatus ===
        "PARTIAL" &&
      partialPlanId > 0 &&
      Boolean(partialQuoteId);

    if (!isRecoverablePartial) {
      throw routeError;
    }

    console.warn(
      `Smart Booking Route ${index + 1} was partially saved; continuing.`,
      {
        planId: partialPlanId,
        quoteId: partialQuoteId,
        vehicleBuild:
          partialPayload?.vehicleBuild,
        hotelSearch:
          partialPayload?.hotelSearch,
      },
    );

    return partialPayload;
  }
};

const registerSmartBookingResult = (
  routeRes: any,
  index: number,
  fallbackQuoteId = "",
) => {
  const createdQuoteId =
    extractCreatedQuoteId(routeRes) ||
    String(fallbackQuoteId || "").trim();

  const createdFamilyBaseQuoteId =
    extractRouteFamilyBaseQuoteId(
      routeRes,
      createdQuoteId,
    );

  if (
    !sharedRouteFamilyBaseQuoteId &&
    createdFamilyBaseQuoteId
  ) {
    sharedRouteFamilyBaseQuoteId =
      createdFamilyBaseQuoteId;
  }

  if (!createdQuoteId) {
    throw new Error(
      `Smart Booking Route ${index + 1} saved but no quote ID was returned.`,
    );
  }

  createdRouteOptions.push({
    quoteId: createdQuoteId,
    label: `Route ${index + 1}`,
  });

  const normalizedResponse = {
    ...(routeRes || {}),
    quoteId: createdQuoteId,
  };

  if (index === 0) {
    res = normalizedResponse;
  }

  return normalizedResponse;
};

const ROUTE_SAVE_DELAY_MS = 300;

if (shouldCreateSmartBookingFamily) {
  for (
    let index = 0;
    index < selectedSmartBookingRoutes.length;
    index++
  ) {
    if (index > 0) {
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          ROUTE_SAVE_DELAY_MS,
        ),
      );
    }

    const routePayload =
      buildSmartBookingRoutePayload(
        selectedSmartBookingRoutes[index],
        index,
      );

    const routeRes =
      await saveSmartBookingRoutePayload(
        routePayload,
        index,
      );

    registerSmartBookingResult(
      routeRes,
      index,
    );
  }
} else if (shouldSyncSmartBookingFamily) {
  const familySync: any = await api(
    "itineraries/route-family/sync-selection",
    {
      method: "POST",
      body: {
        planId: Number(itineraryPlanId),
        desiredCount:
          selectedSmartBookingRoutes.length,
      },
    },
  );

  sharedRouteFamilyBaseQuoteId = String(
    familySync?.baseQuoteId || "",
  ).trim();

  const existingOptions =
    Array.isArray(familySync?.options)
      ? familySync.options
      : [];

  const optionByRouteIndex =
    new Map<number, any>();

  existingOptions.forEach(
    (option: any) => {
      const routeIndex = Number(
        option?.routeIndex || 0,
      );

      if (routeIndex > 0) {
        optionByRouteIndex.set(
          routeIndex,
          option,
        );
      }
    },
  );

  for (
    let index = 0;
    index < selectedSmartBookingRoutes.length;
    index++
  ) {
    if (index > 0) {
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          ROUTE_SAVE_DELAY_MS,
        ),
      );
    }

    const routeVariantIndex = index + 1;

    const existingOption =
      optionByRouteIndex.get(
        routeVariantIndex,
      );

    const targetPlanId = Number(
      existingOption?.planId || 0,
    );

    const routePayload =
      buildSmartBookingRoutePayload(
        selectedSmartBookingRoutes[index],
        index,
        targetPlanId > 0
          ? targetPlanId
          : undefined,
      );

    const routeRes =
      await saveSmartBookingRoutePayload(
        routePayload,
        index,
      );

    registerSmartBookingResult(
      routeRes,
      index,
      String(
        existingOption?.quoteId || "",
      ),
    );
  }
} else if (
  inlineRouteStarts.length > 1 ||
  (getAdditionalLegPayloads?.().length ?? 0) > 0
) {
  if (itineraryPlanId) {
    // Editing an existing linked itinerary.
    // Follow parent IDs rather than creating new plans.
const savedLegs: any[] = [];
const visited = new Set<number>();

const knownPlanIds: number[] = Array.isArray(savedEditPlanIds)
  ? savedEditPlanIds.map(Number).filter((id) => id > 0)
  : [];

if (knownPlanIds.length > 0) {
  if (new Set(knownPlanIds).size !== knownPlanIds.length) {
    throw new Error("Duplicate saved itinerary plan IDs detected.");
  }

  // Load each saved leg using its original identity.
  for (const planId of knownPlanIds) {
    const savedLeg = await itineraryService.getOne(planId);

    if (!savedLeg?.plan) {
      throw new Error(`Unable to load saved itinerary plan ${planId}.`);
    }

    savedLegs.push({
      planId,
      data: savedLeg,
    });
  }
} else {
  // Preserve the existing backward-chain lookup for legacy edits.
  let currentPlanId = Number(itineraryPlanId);

  while (currentPlanId > 0) {
    if (visited.has(currentPlanId)) {
      throw new Error("Circular itinerary continuation detected.");
    }

    visited.add(currentPlanId);

    const savedLeg = await itineraryService.getOne(currentPlanId);

    if (!savedLeg?.plan) {
      throw new Error(
        `Unable to load saved itinerary plan ${currentPlanId}.`
      );
    }

    savedLegs.unshift({
      planId: currentPlanId,
      data: savedLeg,
    });

    currentPlanId = Number(
      savedLeg.plan.continued_from_plan_ID ??
      savedLeg.plan.continuedFromPlanId ??
      0
    );
  }
}

if (!savedLegs.length) {
  throw new Error("No saved itinerary legs were found.");
}

const payloads = buildInlineRoutePayloads(finalPayload);

if (savedLegs.length > payloads.length) {
  throw new Error(
    "Removing an already saved itinerary leg is not supported."
  );
}

// Verify all existing parent-child relationships before saving.
savedLegs.forEach((leg, index) => {
  const expectedParentId =
    index === 0 ? 0 : savedLegs[index - 1].planId;

  const actualParentId = Number(
    leg.data.plan.continued_from_plan_ID ??
    leg.data.plan.continuedFromPlanId ??
    0
  );

  if (actualParentId !== expectedParentId) {
    throw new Error(
      `Route ${index + 1} has an invalid continuation link.`
    );
  }
});

const existingCount = savedLegs.length;
const isAppending = payloads.length > existingCount;

if (isAppending) {
  if (!window.confirm("Add new legs using the currently saved journey? Changes made to existing saved legs in this session will NOT be saved. Cancel and save those edits separately first if needed.")) return;
  // When adding new legs, preserve all previously saved plans.
  // Prevent unnoticed edits to their original route/day rows.
  for (let index = 0; index < existingCount; index++) {
    const savedRoutes = savedLegs[index].data.routes || [];
    const nextRoutes = payloads[index].routes || [];

    const sameRoutes =
      savedRoutes.length === nextRoutes.length &&
      savedRoutes.every((savedRoute: any, dayIndex: number) => {
        const nextRoute = nextRoutes[dayIndex];

        const normalizeLocation = (value: unknown) =>
          String(value ?? "").trim().toLowerCase();

   const normalizeRouteDate = (value: unknown) =>
  String(value ?? "").trim().slice(0, 10);

return (
  normalizeRouteDate(savedRoute.itinerary_route_date) ===
    normalizeRouteDate(nextRoute?.itinerary_route_date) &&
  normalizeLocation(savedRoute.location_name) ===
    normalizeLocation(nextRoute?.location_name) &&
  normalizeLocation(savedRoute.next_visiting_location) ===
    normalizeLocation(nextRoute?.next_visiting_location) &&
  Boolean(savedRoute.prefer_houseboats) === Boolean(nextRoute?.prefer_houseboats)
);
      });

if (!sameRoutes) {
  const proceed = window.confirm(
    `Leg ${index + 1} has differences from its saved version.\n\n` +
    "Do you want to add the new Leg while keeping this " +
    "previous Leg's already-saved details unchanged?\n\n" +
    "Any unsaved edits to this previous Leg will NOT be saved."
  );

  if (!proceed) {
    return;
  }
}
  }

  // Reuse existing legs. Do not rebuild them merely
  // because another leg was added.
  const lastExisting = savedLegs[existingCount - 1];

  res = {
    planId: lastExisting.planId,
    quoteId: String(
      lastExisting.data.plan.itinerary_quote_ID ??
      lastExisting.data.plan.itinerary_quote_id ??
      ""
    ).trim()
  };

  if (inlineSaveUncertainRef.current) {
    throw new Error(
      "A previous append has an uncertain result. " +
      "Verify the saved continuation chain before retrying."
    );
  }

  let previousPlanId = lastExisting.planId;

  // Create only new legs: Route 3, Route 4, etc.
  for (
    let index = existingCount;
    index < payloads.length;
    index++
  ) {
    const cleanPayload = removeForeignPersistenceIds(
      payloads[index]
    );

    const newPayload = {
      ...cleanPayload,
      plan: {
        ...cleanPayload.plan,
        itinerary_plan_id: undefined,
        continue_from_plan_id: previousPlanId
      }
    };

    let created: any;

    try {
      created = await saveItinerary(
        newPayload,
        type
      );
    } catch (error) {
      const partial =
        error instanceof ApiError &&
        error.status === 422 &&
        (error.payload as any)?.creationStatus === "PARTIAL"
          ? error.payload as any
          : null;

      if (partial?.planId && partial?.quoteId) {
        // Do not create subsequent legs when this saved leg has failed pricing.
        if (partial.code === "VEHICLE_BUILD_FAILED") throw error;
        created = partial;
      } else {
        inlineSaveUncertainRef.current = true;
        throw error;
      }
    }

    const newPlanId = Number(created?.planId || 0);
    const newQuoteId = String(
      created?.quoteId || ""
    ).trim();

    if (!newPlanId || !newQuoteId) {
      inlineSaveUncertainRef.current = true;
      throw new Error(
        `Route ${index + 1} did not return its saved identity.`
      );
    }

    previousPlanId = newPlanId;

    // Preserve the latest successfully saved continuation.
    inlineSavedPlansRef.current.push({
      planId: newPlanId,
      quoteId: newQuoteId
    });

    res = {
      ...created,
      planId: newPlanId,
      quoteId: newQuoteId
    };
  }
} else {
  // The number of legs has not changed.
  // Reuse the original plan IDs for normal editing.
  for (let index = 0; index < payloads.length; index++) {
    const savedPlanId = savedLegs[index].planId;
    const savedPlan = savedLegs[index].data.plan;

    const updatePayload = removeForeignPersistenceIds(
      payloads[index],
      savedPlanId
    );

    updatePayload.plan = {
      ...updatePayload.plan,
      itinerary_plan_id: savedPlanId
    };

    const updated = await saveItinerary(
      updatePayload,
      type
    );

    const returnedPlanId = Number(updated?.planId || 0);

    if (returnedPlanId !== savedPlanId) {
      throw new Error(
        `Route ${index + 1} did not return its expected plan ID.`
      );
    }

    const savedQuoteId = String(
      savedPlan.itinerary_quote_ID ??
      savedPlan.itinerary_quote_id ??
      ""
    ).trim();

    const returnedQuoteId = String(
      updated?.quoteId || ""
    ).trim();

    const finalQuoteId = returnedQuoteId || savedQuoteId;

    if (!finalQuoteId) {
      throw new Error(
        `Route ${index + 1} has no usable quote ID.`
      );
    }

    res = {
      ...updated,
      planId: savedPlanId,
      quoteId: finalQuoteId
    };
  }
}

  } else {
    // Existing new-itinerary multi-route creation continues below.

    if (inlineSaveUncertainRef.current) {
    throw new Error(
      "A previous route save has an uncertain result. " +
      "Check the saved itineraries before trying again.",
    );
  }

  const payloads = buildInlineRoutePayloads(finalPayload);

  const fingerprint = JSON.stringify(
    payloads.map((payload: any) => ({
      plan: payload.plan,
      routes: payload.routes,
      vehicles: payload.vehicles,
      travellers: payload.travellers,
    })),
  );

  // Prevent retrying against a changed route after a partial save.
  const progress = (inlineSavedPlansRef as any).current;
  const previousFingerprint = (inlineSavedPlansRef as any)._fingerprint;

  if (
    progress.length > 0 &&
    previousFingerprint !== fingerprint
  ) {
    throw new Error(
      "Some routes were already saved. " +
      "Do not change the itinerary before recovering the saved plans.",
    );
  }

  (inlineSavedPlansRef as any)._fingerprint = fingerprint;

  for (
    let index = inlineSavedPlansRef.current.length;
    index < payloads.length;
    index++
  ) {
    const previousPlan =
      inlineSavedPlansRef.current[index - 1];

    const payload = {
      ...payloads[index],
      plan: {
        ...payloads[index].plan,
        ...(previousPlan
          ? { continue_from_plan_id: previousPlan.planId }
          : {}),
      },
    };

    let saved: any;

    try {
      saved = await saveItinerary(payload, type);
    } catch (error) {
      const partial =
        error instanceof ApiError &&
        error.status === 422 &&
        (error.payload as any)?.creationStatus === "PARTIAL"
          ? error.payload as any
          : null;

      if (partial?.planId && partial?.quoteId) {
        // Do not create subsequent legs when this saved leg has failed pricing.
        if (partial.code === "VEHICLE_BUILD_FAILED") throw error;
        saved = partial;
      } else {
        // The server may have committed the plan before a
        // connection or downstream operation failed.
        // Never automatically create the same plan again.
        inlineSaveUncertainRef.current = true;
        throw error;
      }
    }

    const savedPlanId = Number(saved?.planId || 0);
    const savedQuoteId = String(saved?.quoteId || "").trim();

    if (!savedPlanId || !savedQuoteId) {
      inlineSaveUncertainRef.current = true;
      throw new Error(
        `Route ${index + 1} returned no valid plan ID or quote ID.`,
      );
    }

    inlineSavedPlansRef.current.push({
      planId: savedPlanId,
      quoteId: savedQuoteId,
    });

   // Keep the latest saved leg as the navigation target.
res = saved;
  }

    if (!res && inlineSavedPlansRef.current.length) {
      const lastPlan =
        inlineSavedPlansRef.current[
          inlineSavedPlansRef.current.length - 1
        ];

      res = {
        planId: lastPlan.planId,
        quoteId: lastPlan.quoteId,
      };
    }
  } // Closes the new-itinerary branch.
} else {
  res = await saveItinerary(
    finalPayload,
    type,
  );
}

if (createdRouteOptions.length > 0) {
  const routeOptionPayload =
    JSON.stringify(createdRouteOptions);

  const selectedSuggestedRouteIds =
    Array.from(
      new Set(
        selectedSmartBookingRoutes
          .map(
            (route: any) =>
              Number(route?.routeId || 0),
          )
          .filter(
            (routeId: number) =>
              routeId > 0,
          ),
      ),
    ).slice(0, 5);

  const selectedRouteIdsPayload =
    JSON.stringify(
      selectedSuggestedRouteIds,
    );

  createdRouteOptions.forEach(
    (option) => {
      localStorage.setItem(
        `itinerary-route-options:${option.quoteId}`,
        routeOptionPayload,
      );

      localStorage.setItem(
        `smart-booking-selected-route-ids:${option.quoteId}`,
        selectedRouteIdsPayload,
      );
    },
  );
}

/*
 * All normal itinerary persistence has now
 * completed.
 *
 * Only NOW is the existing activation-email
 * endpoint called.
 *
 * For route families this executes once,
 * after all variants, not once per variant.
 */
await sendActivationAfterPersistence(
  pendingAgentForActivation,
);

setSaveProgressPercent(100);

    // planId for internal editing, quoteId for redirect to details
    const rawPlanId =
      res?.planId != null
        ? res.planId
        : itineraryPlanId;

    const nextId =
      rawPlanId !== undefined && rawPlanId !== null && !Number.isNaN(Number(rawPlanId))
        ? Number(rawPlanId)
        : null;

  const quoteId =
  res?.quoteId && typeof res.quoteId === "string"
    ? res.quoteId
    : null;

// Show success toast only when updating an existing itinerary.
// Do not show the "Itinerary created" popup after creating a new itinerary.
if (isUpdate) {
  toast({
    title: res?.revisionCreated === true ? "Revision saved" : "Itinerary updated",
    description: res?.revisionCreated === true && quoteId
      ? `Saved as ${quoteId}. Open Revision History to see the previous quote.`
      : "The itinerary has been updated successfully.",
  });
}
setSaveErrorMessage(null);
setShowRouteConfirm(false);

if (quoteId && (airportPickupWarnings.size || itineraryReviewWarnings.size)) {
  const airportOnly = itineraryReviewWarnings.size === 0;
  await acknowledgeSaveNotice({
    title: airportOnly ? "Review airport pickup" : "Review itinerary before continuing",
    description: airportOnly
      ? "Your itinerary is saved. You can review the airport transfer and change the pickup time in Itinerary Details."
      : "Your itinerary is saved. You can review these items in Itinerary Details.",
    messages: [...itineraryReviewWarnings, ...airportPickupWarnings],
  });
}

// Add Route: the current itinerary must already be saved.
// Open a new linked, prefilled Create Itinerary form.
if (addRouteAfterSaveRef?.current) {
  if (!nextId || !quoteId) {
    throw new Error(
      "Itinerary saved without a usable plan or quote ID. " +
      "Check Latest Itinerary before adding another route.",
    );
  }

  addRouteAfterSaveRef.current = false;

  const params = new URLSearchParams({
    continueFrom: String(nextId),
    addRoute: "1",
    dviPreference: String(itineraryPreference),
  });

  completeDviJourneyWithoutDetails();
  navigate(`/create-itinerary?${params.toString()}`, {
    replace: true,
  });

  return;
}

// Normal Save & Continue keeps its existing navigation.
if (quoteId) {
  // When creating a NEW itinerary, the hotel details returned by the
  // save response can be reused for faster initial rendering.
  //
  // When UPDATING an existing itinerary, do not reuse that snapshot.
  // Date/duration changes can rebuild hotel and vehicle pricing, so the
  // details page must load the latest persisted data.
const initialHotelDetails =
  !isUpdate &&
  inlineRouteStarts.length <= 1 &&
  res?.hotelDetails
    ? res.hotelDetails
    : undefined;

const hasUsableInitialHotelDetails =
  initialHotelDetails != null &&
  (
    (
      Array.isArray(initialHotelDetails.hotels) &&
      initialHotelDetails.hotels.length > 0
    ) ||
    (
      Array.isArray(initialHotelDetails.hotelSelectionState) &&
      initialHotelDetails.hotelSelectionState.length > 0
    ) ||
    (
      Array.isArray(initialHotelDetails.hotelTabs) &&
      initialHotelDetails.hotelTabs.length > 0
    )
  );

// Clear any previously cached itinerary-details response.
invalidateDetailsDeduped(String(quoteId));

// Keep the existing preload optimization only for NEW itineraries.
//
// For an update, do not immediately populate the details cache again.
// Let ItineraryDetails perform a fresh request after navigation.
const isInlineMultiRouteSave = inlineRouteStarts.length > 1;

// Do not preload the details while a linked multi-route
// save is being completed. The details page should
// fetch the fully persisted itinerary chain itself.
if (!isUpdate && !isInlineMultiRouteSave) {
  try {
    await getDetailsDeduped(String(quoteId));
  } catch (detailsError) {
    console.warn(
      "Itinerary saved, but details preloading failed",
      detailsError,
    );
  }
}

try {
  // This only preloads the JS bundle and does not cache itinerary data.
  await import("@/pages/ItineraryDetails");
} catch (moduleError) {
  console.warn(
    "Itinerary details bundle preload failed",
    moduleError,
  );
}

awaitDviJourneyDetails(String(quoteId));
navigate(`/itinerary-details/${quoteId}`, {
  replace: true,
  state: {
    // Skip the first hotel availability check only when the
    // create response already contains a usable hotel snapshot.
    skipInitialHotelAvailabilityValidation:
      !isUpdate && hasUsableInitialHotelDetails,

    ...(hasUsableInitialHotelDetails
      ? {
          initialHotelDetails,
          initialHotelDetailsAt: Date.now(),
        }
      : {}),
  },
});

return;
}

    // Fallback: if quoteId is missing, keep old behavior (stay on edit page)
    if (nextId) {
      completeDviJourneyWithoutDetails();
      navigate(`/create-itinerary?id=${nextId}`, { replace: true });
    }
} catch (err) {
  console.error("Failed to save itinerary", err);
if (addRouteAfterSaveRef) {
  addRouteAfterSaveRef.current = false;
}
  /*
   * The route confirmation dialog is still open while
   * the save request is running.
   *
   * If saving fails, close it before showing the error
   * dialog. Otherwise both modals remain open together.
   */
  setShowRouteConfirm(false);

  const errorPayload = err instanceof ApiError ? err.payload as any : null;
  const lastSaved = errorPayload?.savedItinerary;
  if (errorPayload?.code === "ITINERARY_LUNCH_CONFLICT" && lastSaved?.quoteId &&
      (Number(lastSaved.planId) === Number(itineraryPlanId) || savedEditPlanIds.includes(Number(lastSaved.planId)))) {
    await acknowledgeSaveNotice({
      title: "Review itinerary timing",
      description: "Your changes could not be saved. You can open the last saved itinerary and review its timing.",
      messages: [getItinerarySaveErrorMessage(err)],
    });
    navigate(`/itinerary-details/${encodeURIComponent(lastSaved.quoteId)}`, { replace: true });
    return;
  }

  const partialPayload =
    err instanceof ApiError && err.status === 422
      ? errorPayload
      : null;
    if (partialPayload?.creationStatus === "PARTIAL") {
      const partialPlanId = Number(partialPayload.planId || 0);
      const partialQuoteId = String(partialPayload.quoteId || "").trim();
      if (partialPlanId > 0 && partialQuoteId) {
  /*
   * The itinerary plan already exists in
   * the database, even though downstream
   * pricing/search requires recovery.
   *
   * Therefore activation is allowed now;
   * never before persistence.
   */
  await sendActivationAfterPersistence(
    pendingAgentForActivation,
  );

  const partialVehicleBuild = partialPayload.vehicleBuild && typeof partialPayload.vehicleBuild === "object"
          ? {
              status: typeof partialPayload.vehicleBuild.status === "string" ? partialPayload.vehicleBuild.status : undefined,
              message: typeof partialPayload.vehicleBuild.message === "string" ? partialPayload.vehicleBuild.message : undefined,
              buildRunId: typeof partialPayload.vehicleBuild.buildRunId === "string" ? partialPayload.vehicleBuild.buildRunId : undefined,
            }
          : undefined;
        const partialHotelSearch = partialPayload.hotelSearch && typeof partialPayload.hotelSearch === "object"
          ? {
              status: typeof partialPayload.hotelSearch.status === "string" ? partialPayload.hotelSearch.status : undefined,
              message: typeof partialPayload.hotelSearch.message === "string" ? partialPayload.hotelSearch.message : undefined,
              searchRunId: typeof partialPayload.hotelSearch.searchRunId === "string" ? partialPayload.hotelSearch.searchRunId : undefined,
            }
          : undefined;
        const partialSaveState: NonNullable<ItineraryDetailsLocationState["partialSave"]> = {
          planId: partialPlanId,
          quoteId: partialQuoteId,
          vehicleBuild: partialVehicleBuild,
          hotelSearch: partialHotelSearch,
        };
        partialSaveRef.current = partialSaveState;
        collectSaveWarnings(partialPayload);
        if (partialPayload.code === "VEHICLE_BUILD_FAILED") {
          itineraryReviewWarnings.add("Vehicle pricing could not be completed. Retry pricing in Itinerary Details before adding any remaining route legs.");
        } else if (partialHotelSearch?.status === "FAILED" && (itineraryReviewWarnings.size || airportPickupWarnings.size)) {
          itineraryReviewWarnings.add("Hotel availability could not be checked. Open the saved itinerary to retry.");
        }
        if (itineraryReviewWarnings.size || airportPickupWarnings.size) {
          await acknowledgeSaveNotice({
            title: "Review itinerary before continuing",
            description: "Your itinerary is saved. You can review these items in Itinerary Details.",
            messages: [...itineraryReviewWarnings, ...airportPickupWarnings],
          });
        } else {
          setSaveErrorMessage(
            partialHotelSearch?.status === "FAILED" && !partialVehicleBuild
              ? "The itinerary was saved, but hotel availability could not be checked. Open the saved itinerary to retry automatically."
              : `Itinerary saved (plan ${partialPlanId}, quote ${partialQuoteId}), but vehicle pricing failed. Opening the recovery page for an explicit retry.`,
          );
          toast({
            title: "Itinerary saved",
            description: partialHotelSearch?.status === "FAILED" && !partialVehicleBuild
              ? "Open the saved itinerary to retry hotel availability automatically."
              : "Vehicle pricing failed. Use the explicit retry on the recovery page.",
          });
        }
        awaitDviJourneyDetails(partialQuoteId);
        navigate(`/itinerary-details/${partialQuoteId}`, {
          replace: true,
          state: { partialSave: partialSaveState } satisfies ItineraryDetailsLocationState,
        });
        return;
      }
    }
    const errorMessage = getItinerarySaveErrorMessage(err);
    setSaveErrorMessage(errorMessage);

    if (errorMessage.includes(VEHICLE_PRICING_UNAVAILABLE_MESSAGE)) {
      toast({
        title: "Vehicle unavailable",
        description: VEHICLE_PRICING_UNAVAILABLE_MESSAGE,
        variant: "destructive",
      });
    }
  } finally {
    // Never display a false arrival if no persisted itinerary ID was returned.
    if (context.dviEnableJourneyAnimation && getDviJourneySnapshot()?.phase === "saving") cancelDviJourney();
    stopSaveProgress();
    isSavingRef.current = false;
    verifiedTravelExpertKmRef.current.clear();
    setIsSaving(false);
    setActiveSaveType(null);
    setTransportLoadingMessageIndex(0);
  }
};



  return { handleSaveWithType, saveNotice };
}
