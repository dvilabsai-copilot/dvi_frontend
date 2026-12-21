import { matchingSmartBookingRooms } from "./helpers/smartBookingRoomAllocation";
import { isCompactSmartBookingRole } from "./SmartBookingCompactControls";





/* eslint-disable @typescript-eslint/no-explicit-any, no-irregular-whitespace */
import { hasItineraryQuotePrefix } from "../../utils/itineraryQuoteId";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { api, getToken } from "@/lib/api";
import { ItineraryService } from "@/services/itinerary";
import { AgentOption, fetchAgents } from "@/services/accountsManagerApi";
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
  LocationOption,
  MealPlanOption,
  SimpleOption,
} from "@/services/itineraryDropdownsMock";

import { locationsApi } from "@/services/locations";
import { ItineraryPlanBlock } from "./ItineraryPlanBlock";
import { RouteDetailsBlock } from "./RouteDetailsBlock";
import { VehicleBlock } from "./VehicleBlock";
import { ViaRouteDialog } from "./ViaRouteDialog";
import { DefaultRoutesSuggestions, RouteData } from "@/components/DefaultRoutesSuggestions";
import { ArrivalHotelDecisionModal } from "@/components/hotels/ArrivalHotelDecisionModal";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { HotelArrivalPolicyRequest } from "@/services/itinerary";
import {
  resendPartnerActivation,
  type PendingNewAgentInput,
} from "@/services/auth";

import {
  toDDMMYYYY,
  toISOFromDDMMYYYY,
  toISOFromDDMMYYYYAndTime,
  splitViaString,
  calculateNights,
} from "./helpers/itineraryUtils";
import { SaveRouteConfirmDialog } from "./helpers/SaveRouteConfirmDialog";
import {
  getLoggedInUserContext,
  getVehiclePaxValidationError,
  getVehicleTypeIdsFromOptions,
  buildVehicleRouteLocationPayload,
  buildRoomsFromTravellers,
  buildRoomsFromPlanSummary,
  calculateDaysBetweenDates,
  addDaysToDDMMYYYY,
  resolveMealPlanCodeFromPlan,
  getTravellerCountsFromRooms,
  getTotalTravellingPaxFromCounts,
  resolveFirstNonEmptyNumberList,
  resolveFirstNonEmptyStringList,
  safeDateFromISO,
  DEFAULT_ITINERARY_START_TIME,
  DEFAULT_ITINERARY_END_TIME,
} from "./helpers/createItinerary.utils";
import type { VehicleRow } from "./helpers/createItinerary.utils";
import { useCreateItinerarySave, type ArrivalPolicySaveDecision } from "./helpers/useCreateItinerarySave";
import { useCreateItineraryRouteSave } from "./helpers/useCreateItineraryRouteSave";
import { ItinerarySaveNoticeDialog } from "./helpers/ItinerarySaveNoticeDialog";
import { CreateItineraryView } from "./helpers/CreateItineraryView";
import { useCreateItineraryEffects } from "./helpers/useCreateItineraryEffects";
import {
  requiresTransportEarlyArrivalPreference,
  TRANSPORT_DEFAULT_HOTEL_REST_MINUTES,
  type TransportEarlyArrivalOption,
} from "./helpers/transportEarlyArrival";

import {
  getUnresolvedChildExtraBedOccupancyRooms,
  useRoomsAndTravellers,
  type RoomRow as TravellerRoomRow,
} from "./helpers/useRoomsAndTravellers";
import { useItineraryRoutes, RouteRow } from "./helpers/useItineraryRoutes";
import {
  getEstimatedSaveMs,
  FINAL_ITINERARY_LOADING_MESSAGES,
} from "./helpers/saveProgress.constants";
import { USER_ROLES } from "@/constants/systemRoles";
import {
  getEffectiveItineraryPreference,
  isVehicleAgentRole,
  isVehicleAgentUser,
} from "@/services/vehicleAgentPolicy";
import { getVisibleAgentOptions } from "./agentOptionVisibility";
import { normalizeCalendarLocationNames } from "./helpers/calendarEvents.utils";

// ----------------- types -----------------

type ValidationErrors = {
  [key: string]: string;
};

// ----------------- main component ------------

async function fetchStoredSourceLocations(): Promise<LocationOption[]> {
  const data = await locationsApi.dropdowns({
    itineraryMode: true,
    type: "source",
  });

  return (data?.sources || []).map((name, index) => ({
    id: index + 1,
    name: String(name).trim(),
  }));
}

type InlineDraftApi = {
  validate: () => boolean;
  buildPayload: () => any;
  getPrefill: () => any;
};

type CreateItineraryProps = {
  pageMode?: "create-itinerary" | "smart-booking";
  embeddedDraft?: boolean;
  draftId?: number;
  initialDraft?: any;
  registerDraft?: (
    draftId: number,
    api: InlineDraftApi | null,
  ) => void;
};

export const CreateItinerary = ({
  pageMode = "create-itinerary",
  embeddedDraft = false,
  draftId,
  initialDraft,
  registerDraft,
}: CreateItineraryProps) => {
 const [searchParams] = useSearchParams();
const id = searchParams.get("id");
const continueFrom = searchParams.get("continueFrom");
const isAddRouteContinuation = searchParams.get("addRoute") === "1";
const navigate = useNavigate();
const { toast } = useToast();

const itineraryPlanId =
  !embeddedDraft && id && !Number.isNaN(Number(id))
    ? Number(id)
    : null;

const continueFromPlanId =
  !embeddedDraft &&
  !itineraryPlanId &&
  continueFrom &&
  !Number.isNaN(Number(continueFrom))
    ? Number(continueFrom)
    : null;
  /* =====================================================
     SMART BOOKING EXACT SUMMARY TO ROOMS

     Preserve Smart Booking counts exactly.
     Extra Beds are NOT pax.
     ===================================================== */
  function buildSmartBookingRooms(
    summary: any,
  ): TravellerRoomRow[] {
    const confirmedRooms = isCompactSmartBookingRole() ? matchingSmartBookingRooms(summary) : undefined;
    if (confirmedRooms) return confirmedRooms;
    const count = (
      value: unknown,
      minimum = 0,
    ) => {
      const parsed = Math.floor(
        Number(value),
      );

      return Number.isFinite(parsed)
        ? Math.max(minimum, parsed)
        : minimum;
    };

    const roomCount =
      count(summary?.rooms, 1);

    const totalAdults =
      count(summary?.adults);

    const childrenWithBed =
      count(summary?.childWithBed);

    const childrenWithoutBed =
      count(summary?.childWithoutBed);

    const totalInfants =
      count(summary?.infants);

    const totalExtraBeds =
      count(summary?.extraBeds);

    const nextRooms:
      TravellerRoomRow[] =
      Array.from(
        { length: roomCount },
        (_, index) => ({
          id: index + 1,
          roomCount: 1,
          adults: 0,
          children: 0,
          infants: 0,
          extraBeds: 0,
          childrenDetails: [],
        }),
      );

    for (
      let index = 0;
      index < totalAdults;
      index += 1
    ) {
      nextRooms[
        index % roomCount
      ].adults += 1;
    }

    let childIndex = 0;

    const addChildren = (
      total: number,
      bedType:
        | "With Bed"
        | "Without Bed",
    ) => {
      for (
        let index = 0;
        index < total;
        index += 1
      ) {
        const room =
          nextRooms[
            childIndex %
              roomCount
          ];

        room.children += 1;

        room.childrenDetails.push({
          age: "",
          bedType,
        });

        childIndex += 1;
      }
    };

    addChildren(
      childrenWithBed,
      "With Bed",
    );

    addChildren(
      childrenWithoutBed,
      "Without Bed",
    );

    for (
      let index = 0;
      index < totalInfants;
      index += 1
    ) {
      nextRooms[
        index % roomCount
      ].infants += 1;
    }

    for (
      let index = 0;
      index < totalExtraBeds;
      index += 1
    ) {
      nextRooms[
        index % roomCount
      ].extraBeds += 1;
    }

    return nextRooms;
  }
  const loggedInUser = getLoggedInUserContext();
  const isVehicleAgentLogin = isVehicleAgentUser(loggedInUser as any);
  const isAgentLogin = loggedInUser.role === USER_ROLES.AGENT || isVehicleAgentLogin;
  // DVI_AGENT_PROFILE_ID_FALLBACK
  // Resolve the authenticated Agent record when the token omits agentId.
  const tokenAgentId = loggedInUser.agentId;
  const [profileAgentId, setProfileAgentId] = useState<number | null>(null);

  const loggedInAgentId =
    loggedInUser.role === USER_ROLES.AGENT
      ? (tokenAgentId ?? profileAgentId)
      : tokenAgentId;

  useEffect(() => {
    if (loggedInUser.role !== USER_ROLES.AGENT || tokenAgentId) return;

    let active = true;

    void api("/agents/profile", {
      method: "GET",
      cache: "no-store",
    })
      .then((profile: { agent_ID?: number | string } | null) => {
        if (!active) return;

        const id = Number(profile?.agent_ID ?? 0);

        if (Number.isSafeInteger(id) && id > 0) {
          setProfileAgentId(id);
        } else {
          console.error("Agent profile returned no valid agent_ID.");
        }
      })
      .catch((error: unknown) => {
        if (active) {
          console.error("Unable to resolve Agent ID:", error);
        }
      });

    return () => {
      active = false;
    };
  }, [loggedInUser.role, tokenAgentId]);

  // agents / dropdown data
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [itineraryTypes, setItineraryTypes] = useState<SimpleOption[]>([]);
  const [travelTypes, setTravelTypes] = useState<SimpleOption[]>([]);
  const [entryTicketOptions, setEntryTicketOptions] = useState<SimpleOption[]>([]);
  const [guideOptions, setGuideOptions] = useState<SimpleOption[]>([]);
  const [nationalities, setNationalities] = useState<SimpleOption[]>([]);
  const [foodPreferences, setFoodPreferences] = useState<SimpleOption[]>([]);
  const [mealPlanOptions, setMealPlanOptions] = useState<MealPlanOption[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<SimpleOption[]>([]);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);
  const [eligibleVehicleTypeIds, setEligibleVehicleTypeIds] = useState<string[]>([]);
  const [hotelCategoryOptions, setHotelCategoryOptions] = useState<SimpleOption[]>([]);
  const [hotelFacilityOptions, setHotelFacilityOptions] = useState<SimpleOption[]>([]);

  // header selections
  const [itineraryPreference, setItineraryPreference] = useState<"vehicle" | "hotel" | "both">(
    "both"
  );
  const effectiveItineraryPreference = getEffectiveItineraryPreference(
    loggedInUser as any,
    itineraryPreference,
  );
  const setItineraryPreferenceForRole = (value: "vehicle" | "hotel" | "both") => {
    if (!isVehicleAgentLogin) setItineraryPreference(value);
  };

  useEffect(() => {
    if (isVehicleAgentLogin && itineraryPreference !== "vehicle") {
      setItineraryPreference("vehicle");
    }
  }, [isVehicleAgentLogin, itineraryPreference]);
  const [agentId, setAgentId] = useState<number | null>(null);

const [pendingNewAgent, setPendingNewAgent] =
  useState<PendingNewAgentInput | null>(null);

const handleActivationEmailFailure = (
  email: string,
) => {
  const normalizedEmail =
    String(email || "")
      .trim()
      .toLowerCase();

  toast({
    title: "Itinerary created successfully.",
    description:
      "Agent account was created, but the activation email could not be sent.",
    action: (
      <ToastAction
        altText="Resend Activation Email"
        onClick={() => {
          void resendPartnerActivation(
            normalizedEmail,
          )
            .then(() => {
              toast({
                title: "Activation email sent",
                description:
                  "A new Partner Activation email has been sent to the Agent.",
              });
            })
            .catch((error: any) => {
              toast({
                title:
                  "Activation email could not be sent",
                description:
                  error?.message ||
                  "Please try resending the activation email again.",
                variant: "destructive",
              });
            });
        }}
      >
        Resend Activation Email
      </ToastAction>
    ),
  });
};

const visibleAgents = useMemo(
  () =>
    getVisibleAgentOptions(
      agents,
      effectiveItineraryPreference,
      isAgentLogin,
      loggedInAgentId,
    ),
  [
    agents,
    effectiveItineraryPreference,
    isAgentLogin,
    loggedInAgentId,
  ],
);
  useEffect(() => {
    if (effectiveItineraryPreference === "vehicle" || !agentId) return;
    const selectedAgent = agents.find((agent) => Number(agent.id) === Number(agentId));
    if (selectedAgent && isVehicleAgentRole(selectedAgent.roleID)) {
      setAgentId(null);
    }
  }, [agentId, agents, effectiveItineraryPreference]);

  const [arrivalLocation, setArrivalLocation] = useState("");
  const [departureLocation, setDepartureLocation] = useState("");

  const [itineraryTypeSelect, setItineraryTypeSelect] = useState("");
  const [arrivalType, setArrivalType] = useState("");
  const [departureType, setDepartureType] = useState("");
  const [entryTicketRequired, setEntryTicketRequired] = useState("");
  const [guideRequired, setGuideRequired] = useState("");
  const [nationality, setNationality] = useState("");
  const [foodPreference, setFoodPreference] = useState(""); // ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ store option id string
  const [mealPlanCode, setMealPlanCode] = useState<string>("CP");

  const [tripStartDate, setTripStartDate] = useState<string>("");
const [tripEndDate, setTripEndDate] = useState<string>("");

// Previous itinerary used when the user clicks Continue Planning.
const [continuationSource, setContinuationSource] = useState<any | null>(null);

// ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ Start/End time used to build trip_start_date and trip_end_date payload
const [startTime, setStartTime] = useState<string>(DEFAULT_ITINERARY_START_TIME);
const [endTime, setEndTime] = useState<string>(DEFAULT_ITINERARY_END_TIME);

  const [transportEarlyArrivalOption, setTransportEarlyArrivalOption] =
    useState<TransportEarlyArrivalOption | "">("");
const [transportOvernightLocationName, setTransportOvernightLocationName] =
  useState("");

const [transportEarlyArrivalHotelName, setTransportEarlyArrivalHotelName] =
  useState("");
const [transportEarlyArrivalLocationName, setTransportEarlyArrivalLocationName] =
  useState("");
const [transportEarlyArrivalRestMinutes, setTransportEarlyArrivalRestMinutes] =
  useState<number>(TRANSPORT_DEFAULT_HOTEL_REST_MINUTES);

  // Special instructions (goes in payload)
  const [specialInstructions, setSpecialInstructions] = useState<string>("");

  // hotel categories (required for hotel/both)
  const [selectedHotelCategoryIds, setSelectedHotelCategoryIds] = useState<number[]>([]);
  const [selectedHotelFacilityIds, setSelectedHotelFacilityIds] = useState<string[]>([]);

  // rooms + travellers hook
  const {
    rooms,
    setRooms,
    addRoom,
    removeRoom,
    buildTravellers,
    defaultRoomTemplate,
    setDefaultRoomTemplate,
  } = useRoomsAndTravellers();

  const travellerCounts = useMemo(
    () => getTravellerCountsFromRooms(rooms),
    [rooms]
  );

  const totalTravellingPax = useMemo(
    () => getTotalTravellingPaxFromCounts(travellerCounts),
    [travellerCounts]
  );

  // vehicles
  const [vehicles, setVehicles] = useState<VehicleRow[]>([
    { id: 1, type: "", count: 1 },
  ]);

  const vehiclePaxValidationError = useMemo(
    () =>
      getVehiclePaxValidationError({
        vehicles,
        vehicleTypes,
        eligibleVehicleTypeIds,
        totalTravellingPax,
      }),
    [vehicles, vehicleTypes, eligibleVehicleTypeIds, totalTravellingPax]
  );

  const [budget, setBudget] = useState<number | "">("");
  const [templateAppliedKey, setTemplateAppliedKey] = useState<string>("");

// Route boundaries are indexes in the existing day-row array.
const [inlineRouteStarts, setInlineRouteStarts] =
  useState<number[]>([0]);

// routes + via routes hook
const {
  routeDetails,
  setRouteDetails,
    viaDialogOpen,
    viaRoutes,
    viaRoutesLoading,
    viaRoutesError,
    activeViaRouteRow,
    activeViaRouteIds,
    openViaRoutes,
    handleViaDialogSubmit,
    handleViaDialogOpenChange,
    refreshRouteDistance,
    isViaRouteDisabled,
  } = useItineraryRoutes({
    tripStartDate,
    tripEndDate,
    startTime,
    arrivalLocation,
    departureLocation,
itineraryPlanId,
inlineRouteStarts,
toast,
  });

  const firstDayDestination = tripStartDate && tripStartDate === tripEndDate
    ? departureLocation
    : routeDetails[0]?.next;
  const needsTransportEarlyArrivalPreference = Boolean(
    arrivalLocation && firstDayDestination && requiresTransportEarlyArrivalPreference(
      effectiveItineraryPreference, startTime, arrivalLocation, firstDayDestination,
    ),
  );

  useEffect(() => {
    if (!needsTransportEarlyArrivalPreference) {
      setTransportEarlyArrivalOption("");
      setTransportEarlyArrivalHotelName("");
      setTransportEarlyArrivalLocationName("");
      setTransportEarlyArrivalRestMinutes(TRANSPORT_DEFAULT_HOTEL_REST_MINUTES);
    }
  }, [needsTransportEarlyArrivalPreference]);

// Keep the main Departure synchronized with the
// last destination of the final inline route.
useEffect(() => {
  if (
    pageMode === "smart-booking" ||
    inlineRouteStarts.length <= 1 ||
    routeDetails.length === 0
  ) {
    return;
  }

  const finalDestination = String(
    routeDetails[routeDetails.length - 1]?.next ?? ""
  ).trim();

  if (!finalDestination) return;

  if (finalDestination !== departureLocation) {
    setDepartureLocation(finalDestination);
  }
}, [
  pageMode,
  inlineRouteStarts.length,
  routeDetails,
  departureLocation,
]);

const calendarLocationNames = useMemo(
  () => normalizeCalendarLocationNames([
    arrivalLocation,
    departureLocation,
    ...routeDetails.flatMap((route) => [route.source, route.next]),
  ]),
  [arrivalLocation, departureLocation, routeDetails],
);
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

  const [showRouteConfirm, setShowRouteConfirm] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<any | null>(null);
  const [saveProgressPercent, setSaveProgressPercent] = useState(0);
  const [activeSaveType, setActiveSaveType] = useState<
    "itineary_basic_info" | "itineary_basic_info_with_optimized_route" | null
  >(null);
    const [estimatedSaveMs, setEstimatedSaveMs] = useState(0);
  const [transportLoadingMessageIndex, setTransportLoadingMessageIndex] = useState(0);
  const [isResolvingArrivalPolicy, setIsResolvingArrivalPolicy] = useState(false);
  const [lastArrivalPolicyDecisionKey, setLastArrivalPolicyDecisionKey] = useState<string | null>(null);
  const [arrivalPolicyDecision, setArrivalPolicyDecision] = useState<ArrivalPolicySaveDecision>({
    previousDayBillingDecisionProvided: false,
    previousDayBillingConfirmed: false,
  });
  const arrivalPolicyDecisionRef = useRef<ArrivalPolicySaveDecision>({
    previousDayBillingDecisionProvided: false,
    previousDayBillingConfirmed: false,
  });
  const [arrivalPolicyModal, setArrivalPolicyModal] = useState<{
    open: boolean;
    arrivalDate: string;
    previousDayDate: string;
    request: HotelArrivalPolicyRequest | null;
  }>({
    open: false,
    arrivalDate: "",
    previousDayDate: "",
    request: null,
  });

  // Route suggestions modal
  const [showDefaultRouteSuggestions, setShowDefaultRouteSuggestions] =
  useState(false);
const defaultRouteWarningShownRef = useRef(false);

// ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦ Prevent old vehicle-type API responses from clearing latest Customize route result
const vehicleTypeRequestRef = useRef(0);

const saveProgressTimerRef = useRef<number | null>(null);

  const applyArrivalPolicyDecision = (decision: ArrivalPolicySaveDecision) => {
    arrivalPolicyDecisionRef.current = decision;
    setArrivalPolicyDecision(decision);
  };

    const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});
  // DVI_LIVE_REQUIRED_FIELDS_20261129: clear previous missing-only save errors
  // as soon as the controlled values become valid. Preserve semantic errors.
  useEffect(() => {
    const hasVehicleType = vehicles.every((row) => Boolean(String(row.type || "").trim()));
    const validMissingInputs: Record<string, boolean> = {
      agentId: isAgentLogin ? Boolean(loggedInAgentId) : Boolean(pendingNewAgent || agentId),
      arrivalLocation: Boolean(String(arrivalLocation || "").trim()),
      departureLocation: Boolean(String(departureLocation || "").trim()),
      tripStartDate: Boolean(String(tripStartDate || "").trim()),
      tripEndDate: Boolean(String(tripEndDate || "").trim()),
      itineraryTypeSelect: Boolean(String(itineraryTypeSelect || "").trim()),
      arrivalType: Boolean(String(arrivalType || "").trim()),
      budget: Number.isFinite(Number(budget)) && Number(budget) > 0,
      entryTicketRequired: Boolean(String(entryTicketRequired || "").trim()),
      guideRequired: Boolean(String(guideRequired || "").trim()),
      nationality: Boolean(String(nationality || "").trim()),
      foodPreference: Boolean(String(foodPreference || "").trim()),
      hotelCategory: selectedHotelCategoryIds.length > 0,
      firstRouteSource: Boolean(String(routeDetails[0]?.source || "").trim()),
      firstRouteNext: Boolean(String(routeDetails[0]?.next || "").trim()),
      vehicleType: hasVehicleType && !vehiclePaxValidationError,
    };
    setValidationErrors((previous) => {
      let updated: ValidationErrors | null = null;
      for (const [field, valid] of Object.entries(validMissingInputs)) {
        if (!valid || !/^(Please (select|fill|enter)|Unable to identify the signed-in agent)/.test(previous[field] || "")) continue;
        if (!updated) updated = { ...previous };
        delete updated[field];
      }
      return updated || previous;
    });
  }, [isAgentLogin, loggedInAgentId, pendingNewAgent, agentId, arrivalLocation, departureLocation,
      tripStartDate, tripEndDate, itineraryTypeSelect, arrivalType, budget,
      entryTicketRequired, guideRequired, nationality, foodPreference,
      selectedHotelCategoryIds, routeDetails, vehicles, vehiclePaxValidationError]);


const [suggestedDefaultRoutes, setSuggestedDefaultRoutes] = useState<RouteData[]>([]);
const [activeDefaultRouteIndex, setActiveDefaultRouteIndex] = useState(0);

const normalizeMainLocation = (value: string) =>
  String(value || "").trim().toLowerCase();

const resetEditRouteDetails = (
  nextArrivalLocation: string,
  nextDepartureLocation: string
) => {
  setRouteDetails((prev) => {
    const totalDays =
      tripStartDate && tripEndDate
        ? calculateDaysBetweenDates(tripStartDate, tripEndDate)
        : Math.max(1, prev.length);

    return Array.from({ length: totalDays }, (_, index): RouteRow => ({
      id: index + 1,
      itinerary_route_id: undefined,
      day: index + 1,
      date: tripStartDate
        ? addDaysToDDMMYYYY(tripStartDate, index)
        : prev[index]?.date || "",
      source: index === 0 ? nextArrivalLocation : "",
      next: index === totalDays - 1 ? nextDepartureLocation : "",
      via: "",
      via_routes: [],
      no_of_km: 0,
      directVisit: "No",
    }));
  });

  handleViaDialogOpenChange(false);
  vehicleTypeRequestRef.current += 1;
  setSuggestedDefaultRoutes([]);
  setActiveDefaultRouteIndex(0);
  setTemplateAppliedKey("");
  setPendingPayload(null);
  setShowRouteConfirm(false);
  setSaveErrorMessage(null);

  setValidationErrors((prev) => {
    if (!prev.firstRouteSource && !prev.firstRouteNext) return prev;

    const next = { ...prev };
    delete next.firstRouteSource;
    delete next.firstRouteNext;
    return next;
  });
};

const handleArrivalLocationChange = (value: string) => {
  const nextArrivalLocation = String(value || "");
  const hasChanged =
    normalizeMainLocation(nextArrivalLocation) !==
    normalizeMainLocation(arrivalLocation);

  setArrivalLocation(nextArrivalLocation);

  if (itineraryPlanId && hasChanged) {
    resetEditRouteDetails(nextArrivalLocation, departureLocation);
  }
};

const handleDepartureLocationChange = (value: string) => {
  const nextDepartureLocation = String(value || "");

  const hasChanged =
    normalizeMainLocation(nextDepartureLocation) !==
    normalizeMainLocation(departureLocation);

  // Inline multi-route journey:
  // Update only the final destination, never rebuild all routes.
  if (
    pageMode !== "smart-booking" &&
    inlineRouteStarts.length > 1
  ) {
    setDepartureLocation(nextDepartureLocation);

    setRouteDetails((previous) => {
      if (!previous.length) return previous;

      const lastIndex = previous.length - 1;

      if (
        previous[lastIndex].next === nextDepartureLocation
      ) {
        return previous;
      }

      return previous.map((row, index) =>
        index === lastIndex
          ? {
              ...row,
              next: nextDepartureLocation,
            }
          : row
      );
    });

    return;
  }

  // Preserve original single-route and Smart Booking behavior.
  setDepartureLocation(nextDepartureLocation);

  if (itineraryPlanId && hasChanged) {
    resetEditRouteDetails(
      arrivalLocation,
      nextDepartureLocation
    );
  }
};

  useEffect(() => {
    if (!itineraryPlanId && isAgentLogin && loggedInAgentId) {
      setAgentId(loggedInAgentId);
    }
  }, [itineraryPlanId, isAgentLogin, loggedInAgentId]);
  /* =========================================================
     SMART BOOKING CREATE-ITINERARY HANDOFF
     Selected Smart Routes are imported into the EXISTING
     Suggested Routes save pipeline.
     ========================================================= */
  const [
    smartBookingImportedRoutes,
    setSmartBookingImportedRoutes,
  ] = useState<any[]>([]);

  const smartBookingHandoffAppliedRef =
    useRef(false);

  const [
    smartBookingAutoSaveRequested,
    setSmartBookingAutoSaveRequested,
  ] = useState(false);

  const smartBookingAutoSaveStartedRef =
    useRef(false);

  const smartBookingAutoSaveConfirmedRef =
    useRef(false);

  useEffect(() => {
    if (
      itineraryPlanId ||
      smartBookingHandoffAppliedRef.current
    ) {
      return;
    }

    const params =
      new URLSearchParams(
        window.location.search,
      );

    if (
      params.get("from") !==
      "smart-booking"
    ) {
      return;
    }

    const raw =
      sessionStorage.getItem(
        "dvi-smart-booking-create-itinerary",
      );

    if (!raw) {
      return;
    }

    try {
      const handoff =
        JSON.parse(raw);

      /* SMART BOOKING APPLY BOOKING SUMMARY */
      let importedBookingSummary =
        handoff?.bookingSummary &&
        typeof handoff.bookingSummary === "object"
          ? handoff.bookingSummary
          : null;

      if (!importedBookingSummary) {
        try {
          const storedSummary =
            sessionStorage.getItem(
              "dvi-smart-booking-booking-summary",
            );

          importedBookingSummary =
            storedSummary
              ? JSON.parse(
                  storedSummary,
                )
              : null;
        } catch {
          importedBookingSummary =
            null;
        }
      }

      if (
        importedBookingSummary &&
        typeof importedBookingSummary === "object"
      ) {
        setRooms(
          buildSmartBookingRooms(
            importedBookingSummary,
          ),
        );
      }

      setSmartBookingAutoSaveRequested(
        handoff?.autoSaveRequested === true,
      );

      const routes =
        Array.isArray(handoff?.routes)
          ? handoff.routes
              .slice(0, 4)
              .map(
                (
                  route: any,
                  routeIndex: number,
                ): RouteData => ({
                  routeId:
                    Number(
                      route?.routeId,
                    ) ||
                    routeIndex + 1,

                  routeName:
                    String(
                      route?.routeName ||
                        `Smart Route ${routeIndex + 1}`,
                    ),

                  noOfDays:
                    Math.max(
                      1,
                      Number(
                        route?.noOfDays ||
                          route?.days?.length ||
                          1,
                      ),
                    ),

                  days:
                    (
                      Array.isArray(
                        route?.days,
                      )
                        ? route.days
                        : []
                    ).map(
                      (
                        day: any,
                        dayIndex: number,
                      ) => ({
                        dayNo:
                          Number(
                            day?.dayNo ??
                              day?.day ??
                              dayIndex + 1,
                          ) ||
                          dayIndex + 1,

                        date:
                          normalizeSmartBookingDisplayDate(
                            day?.date ??
                              day?.itinerary_route_date ??
                              "",
                          ),

                        sourceLocation:
                          String(
                            day?.sourceLocation ??
                              day?.source ??
                              "",
                          ),

                        nextLocation:
                          String(
                            day?.nextLocation ??
                              day?.next ??
                              "",
                          ),

                        viaRoute:
                          String(
                            day?.viaRoute ??
                              day?.via ??
                              "",
                          ),

                        directVisit:
                          day?.directVisit ===
                            true ||
                          day?.directVisit ===
                            1 ||
                          String(
                            day?.directVisit ??
                              "",
                          )
                            .toLowerCase()
                            .trim() ===
                            "yes",
                      }),
                    ),
                }),
              )
          : [];

      if (routes.length === 0) {
        return;
      }

      smartBookingHandoffAppliedRef.current =
        true;

      /*
        Backend convention:
        itinerary type 1 = Suggested Routes.
      */
      setItineraryTypeSelect("1");

      if (handoff?.arrival) {
        setArrivalLocation(
          String(
            handoff.arrival,
          ),
        );
      }

      if (handoff?.departure) {
        setDepartureLocation(
          String(
            handoff.departure,
          ),
        );
      }

      if (
        handoff?.agentId &&
        !isAgentLogin
      ) {
        setAgentId(
          Number(
            handoff.agentId,
          ),
        );
      }

      /*
        Smart Booking hands the preference across page
        navigation.

        Never coerce the current string values with Number():
        Number("vehicle") is NaN and previously left Create
        Itinerary on its default "both" preference, which
        incorrectly enabled Hotel room validation.

        Support both current string values and legacy numeric
        values.
      */
      const importedItineraryPreference =
        normalizeSmartBookingItineraryPreference(
          handoff
            ?.itineraryPreference,
        );

      if (
        !isVehicleAgentLogin &&
        importedItineraryPreference
      ) {
        setItineraryPreference(
          importedItineraryPreference,
        );
      }

      if (
        handoff?.tripStartDate
      ) {
        setTripStartDate(
          String(
            handoff.tripStartDate,
          ),
        );
      }

      if (
        handoff?.tripEndDate
      ) {
        setTripEndDate(
          String(
            handoff.tripEndDate,
          ),
        );
      }

      /*
        Vehicle-only itineraries have passengers, not hotel
        room/category requirements.

        The synthetic traveller rows imported above remain
        available for Total Pax / vehicle-capacity logic, but
        Hotel-specific selections must not be carried into a
        Vehicle-only Create Itinerary.
      */
      if (
        isVehicleAgentLogin ||
        importedItineraryPreference ===
          "vehicle"
      ) {
        setSelectedHotelCategoryIds(
          [],
        );
      } else if (
        Array.isArray(
          handoff
            ?.hotelCategoryIds,
        )
      ) {
        setSelectedHotelCategoryIds(
          handoff
            .hotelCategoryIds
            .map(Number)
            .filter(
              (value: number) =>
                Number.isFinite(
                  value,
                ) &&
                value > 0,
            )
            .slice(0, 4),
        );
      }

      /* SMART BOOKING EMPTY ROUTE GUARD */
      if (routes.length === 0) {
        setSmartBookingAutoSaveRequested(false);
        throw new Error(
          "Smart Booking handoff contains no selected routes.",
        );
      }
      setSuggestedDefaultRoutes(
        routes,
      );

      setActiveDefaultRouteIndex(
        0,
      );

      const firstRoute =
        routes[0];

      const firstRouteDetails =
        (Array.isArray(firstRoute?.days)
          ? firstRoute.days
          : []
        ).map(
          (
            day: any,
            index: number,
          ) => ({
            id: index + 1,
            day:
              Number(
                day.dayNo,
              ) ||
              index + 1,

            date:
              String(
                day.date || "",
              ),

            source:
              String(
                day.sourceLocation ||
                  "",
              ),

            next:
              String(
                day.nextLocation ||
                  "",
              ),

            via:
              String(
                day.viaRoute ||
                  "",
              ),

            via_routes: [],

            no_of_km: 0,

            directVisit:
              day.directVisit
                ? "Yes"
                : "No",
          }),
        );

      if (
        firstRouteDetails.length >
        0
      ) {
        setRouteDetails(
          firstRouteDetails,
        );
      }

      /* SMART BOOKING ROUTE DISPLAY METADATA */
      setSmartBookingImportedRoutes(
        routes.map((route: any) => {
          const routePlaces = (
            Array.isArray(route?.days)
              ? route.days
              : []
          ).reduce(
            (values: string[], day: any, dayIndex: number) => {
              const sourceName = String(
                day?.sourceLocation ||
                  day?.source ||
                  "",
              ).trim();

              const nextName = String(
                day?.nextLocation ||
                  day?.next ||
                  "",
              ).trim();

              if (
                dayIndex === 0 &&
                sourceName &&
                values[values.length - 1] !== sourceName
              ) {
                values.push(sourceName);
              }

              if (
                nextName &&
                values[values.length - 1] !== nextName
              ) {
                values.push(nextName);
              }

              return values;
            },
            [],
          );

          const displayDays = Math.max(
            Number(
              route?.noOfDays ||
                route?.days?.length ||
                1,
            ),
            1,
          );

          return {
            ...route,
            routeLabel:
              routePlaces.join(" \u2192 "),
            nights:
              Math.max(displayDays - 1, 0),
            displayDays,
          };
        }),
      );

      /*
        Handoff is only transport between pages.
        Backend remains source of persistence.
      */
      sessionStorage.removeItem(
        "dvi-smart-booking-create-itinerary",
      );

      toast({
        title:
          "Smart routes imported",
        description:
          `${routes.length} selected route${routes.length === 1 ? "" : "s"} loaded into Create Itinerary.`,
      });
    } catch (error) {
      console.error(
        "[CreateItinerary] Smart Booking handoff failed:",
        error,
      );

      toast({
        title:
          "Unable to import Smart Booking routes",
        description:
          "Please return to Smart Booking and select the routes again.",
        variant:
          "destructive",
      });
    }
  }, [
    itineraryPlanId,
    isAgentLogin,
    isVehicleAgentLogin,
  ]);
  const stopSaveProgress = () => {
    if (saveProgressTimerRef.current !== null) {
      window.clearInterval(saveProgressTimerRef.current);
      saveProgressTimerRef.current = null;
    }
  };

    const startSaveProgress = (estimatedMs: number) => {
    stopSaveProgress();
    setSaveProgressPercent(1);
    setTransportLoadingMessageIndex(0);
    const startedAt = Date.now();

    saveProgressTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.floor((elapsed / Math.max(estimatedMs, 1000)) * 100);
      setSaveProgressPercent(Math.min(95, Math.max(1, pct)));

      if (FINAL_ITINERARY_LOADING_MESSAGES.length > 0) {
        setTransportLoadingMessageIndex(
          Math.floor(elapsed / 1600) % FINAL_ITINERARY_LOADING_MESSAGES.length,
        );
      }
    }, 220);
  };

useCreateItineraryEffects({
  isAddRouteContinuation,
  setValidationErrors,agentId, pendingNewAgent, arrivalLocation, departureLocation, tripStartDate, tripEndDate,
  itineraryTypeSelect, arrivalType, departureType, budget, entryTicketRequired, guideRequired,
    nationality, foodPreference, itineraryPreference: effectiveItineraryPreference, selectedHotelCategoryIds, routeDetails,
    vehicles, vehiclePaxValidationError, stopSaveProgress, setLoading, isAgentLogin,
    loggedInAgentId, setAgents, setLocations, setItineraryTypes, setTravelTypes,
    setEntryTicketOptions, setGuideOptions, setNationalities, setFoodPreferences,
  setMealPlanOptions, setHotelCategoryOptions, setHotelFacilityOptions, itineraryPlanId,
continueFromPlanId,
setContinuationSource,
itineraryService: ItineraryService, setAgentId, setArrivalLocation,
setDepartureLocation, setTripStartDate, setTripEndDate, setStartTime, setEndTime,
    setLastArrivalPolicyDecisionKey,
    setBudget, setArrivalType, setDepartureType, setItineraryPreference: setItineraryPreferenceForRole,
    setItineraryTypeSelect, setEntryTicketRequired, setGuideRequired, setNationality,
    setFoodPreference, setMealPlanCode, setSpecialInstructions, setSelectedHotelCategoryIds,
    setSelectedHotelFacilityIds, setRouteDetails, setInlineRouteStarts,
setVehicles, setRooms,
     setDefaultRoomTemplate,
    skipReusableRouteTemplate: searchParams.get("from") === "smart-booking",
    templateAppliedKey, setTemplateAppliedKey, toast, itineraryTypes,
    defaultRouteWarningShownRef, setShowDefaultRouteSuggestions, vehicleTypeRequestRef,
    setVehicleTypes, setSelectedVehicleIds, setEligibleVehicleTypeIds,
    travellerCounts, totalTravellingPax, fetchStoredSourceLocations,
setTransportEarlyArrivalOption, setTransportEarlyArrivalHotelName,
setTransportEarlyArrivalLocationName,
setTransportEarlyArrivalRestMinutes,
setTransportOvernightLocationName,
requiresTransportEarlyArrivalPreference: needsTransportEarlyArrivalPreference,
transportEarlyArrivalOption,
transportEarlyArrivalHotelName,
transportEarlyArrivalLocationName,
  });

  // Handler for route suggestion selection
  const handleRouteSelection = (
    routeDetails: any[],
    tabIndex: number
  ) => {
    if (Array.isArray(routeDetails) && routeDetails.length > 0) {
      setRouteDetails(
        routeDetails.map((r, idx): RouteRow => ({
          id: idx + 1,
          day: r.day || idx + 1,
          date: r.date || "",
          source: r.source || "",
          next: r.next || "",
          via: r.via || "",
          via_routes: [],
           no_of_km:
      r.no_of_km !== undefined &&
      r.no_of_km !== null &&
      String(r.no_of_km).trim() !== ""
        ? Number(r.no_of_km)
        : 0,
          directVisit: r.directVisit ? "Yes" : "No",
        }))
      );
    }
    setShowDefaultRouteSuggestions(false);
  };

   
  const addVehicle = () => {
    setVehicles((prev) => {
      const last = prev[prev.length - 1];
      return [...prev, { id: last.id + 1, type: "", count: 1 }];
    });
  };

   const removeVehicle = (idToRemove: number) => {
    setVehicles((prev) => prev.filter((v) => v.id !== idToRemove));
  };

const deleteDay = () => {
  setRouteDetails((prev) => {
    if (prev.length <= 1) return prev;

    const updated = prev
      .slice(0, -1)
      .map((row, index) => ({
        ...row,
        id: index + 1,
        day: index + 1,
        date: tripStartDate ? addDaysToDDMMYYYY(tripStartDate, index) : row.date,
      }));

    if (tripStartDate) {
      setTripEndDate(addDaysToDDMMYYYY(tripStartDate, updated.length - 1));
    }

    return updated;
  });
};

const deleteRouteDay = (deleteIdx: number) => {
  setRouteDetails((prev) => {
    const totalDays = prev.length;
    const isFirstTwoDays = deleteIdx === 0 || deleteIdx === 1;
    const isLastDay = deleteIdx === totalDays - 1;

    if (totalDays <= 3 || isFirstTwoDays || isLastDay) {
      return prev;
    }

    const updated = prev
      .filter((_, index) => index !== deleteIdx)
      .map((row, index) => ({
        ...row,
        id: index + 1,
        day: index + 1,
        date: tripStartDate ? addDaysToDDMMYYYY(tripStartDate, index) : row.date,
      }));

    if (tripStartDate && updated.length > 0) {
      setTripEndDate(addDaysToDDMMYYYY(tripStartDate, updated.length - 1));
    }

    return updated;
  });
};

const addDay = () => {
  setRouteDetails((prev) => {
    if (!prev.length) {
      const firstDate = tripStartDate || "";
      const initialRows = [
        {
          id: 1,
          day: 1,
          date: firstDate,
          source: "",
          next: "",
          via: "",
          via_routes: [],
          no_of_km: 0,
          directVisit: "No" as const,
        },
      ];

      if (tripStartDate) {
        setTripEndDate(tripStartDate);
      }

      return initialRows;
    }

    const last = prev[prev.length - 1];
    const nextDayNumber = prev.length + 1;
    const nextDate =
      tripStartDate
        ? addDaysToDDMMYYYY(tripStartDate, prev.length)
        : last.date;

    const updated = [
      ...prev,
      {




        id: nextDayNumber,
        day: nextDayNumber,




        date: nextDate,
        source: last.source,


        next: last.next,
        via: "",
        via_routes: [],
        no_of_km: 0,
        directVisit: "No" as const,
      },
    ];

    if (tripStartDate) {
      setTripEndDate(addDaysToDDMMYYYY(tripStartDate, updated.length - 1));
    }

    return updated;
  });
};
const addRouteAfterSaveRef = useRef(false);

const [inlineDrafts, setInlineDrafts] = useState<
  Array<{ id: number; prefill: any }>
>([]);

const nextDraftIdRef = useRef(1);

const inlineDraftApiRef =
  useRef(new Map<number, InlineDraftApi>());

const registerInlineDraft = (
  id: number,
  api: InlineDraftApi | null,
) => {
  if (api) {
    inlineDraftApiRef.current.set(id, api);
  } else {
    inlineDraftApiRef.current.delete(id);
  }
};

const getNextLegBoundary = (
  previousEndDate: string,
  previousEndTime: string,
) => {
 const dateMatch = String(previousEndDate).trim().match(
  /^(\d{2})[/-](\d{2})[/-](\d{4})$/,
);

const timeMatch = String(previousEndTime).trim().match(
  /^(\d{1,2}):(\d{2})$/,
);

  if (!dateMatch || !timeMatch) {
    return {
      minimumTripDate: "",
      minimumTripStartTime: "",
      nextStartTime: DEFAULT_ITINERARY_START_TIME,
    };
  }

  const [, day, month, year] = dateMatch;
  const [, hour, minute] = timeMatch;

  const nextStart = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute) + 10,
  );

  const pad = (value: number) =>
    String(value).padStart(2, "0");

  const minimumTripDate = [
    pad(nextStart.getDate()),
    pad(nextStart.getMonth() + 1),
    nextStart.getFullYear(),
  ].join("/");

  const minimumTripStartTime = [
    pad(nextStart.getHours()),
    pad(nextStart.getMinutes()),
  ].join(":");

  return {
    minimumTripDate,
    minimumTripStartTime,
    nextStartTime: minimumTripStartTime,
  };
};

const captureInlinePrefill = () => ({
  ...getNextLegBoundary(tripEndDate, endTime),
  agentId,
  pendingNewAgent: pendingNewAgent
    ? { ...pendingNewAgent }
    : null,
  itineraryPreference: effectiveItineraryPreference,
  itineraryTypeSelect,
  arrivalType,
  departureType,
  entryTicketRequired,
  guideRequired,
  nationality,
  foodPreference,
  mealPlanCode,
  budget,
  specialInstructions,
  selectedHotelCategoryIds: [...selectedHotelCategoryIds],
  selectedHotelFacilityIds: [...selectedHotelFacilityIds],
  rooms: rooms.map((room) => ({
    ...room,
    childrenDetails: (room.childrenDetails || []).map(
      (child) => ({ ...child }),
    ),
  })),
  defaultRoomTemplate: {
    ...defaultRoomTemplate,
    childrenDetails:
      (defaultRoomTemplate.childrenDetails || []).map(
        (child) => ({ ...child }),
      ),
  },
  vehicles: vehicles.map((vehicle) => ({
    ...vehicle,
    vehicle_details_id: undefined,
  })),
   endTime,
});

const handleAddInlineRoute = () => {
  if (embeddedDraft || isSaving || pageMode !== "create-itinerary") {
    return;
  }

  // Do not change the saved-plan editing workflow here.
  if (itineraryPlanId) return;

  if (
    suggestedDefaultRoutes.length &&
    isDefaultItineraryTypeSelected()
  ) {
    toast({
      title: "Add Route requires a customized itinerary",
      variant: "destructive",
    });
    return;
  }

  const last = inlineDrafts[inlineDrafts.length - 1];
  const current = last
    ? inlineDraftApiRef.current.get(last.id)
    : null;

  if (last && !current) return;

  if (!(current?.validate() ?? validateBeforeSave())) return;

const prefill = current
  ? current.getPrefill()
  : captureInlinePrefill();

// Do not allow the calendar to lose the previous leg's
// departure date/time restriction.
if (
  !prefill?.minimumTripDate ||
  !prefill?.minimumTripStartTime
) {
  toast({
    title: "Complete the previous route",
    description:
      "A valid departure date and time are required before adding another route.",
    variant: "destructive",
  });
  return;
}

const newId = nextDraftIdRef.current++;

setInlineDrafts((previous) => [
  ...previous,
  { id: newId, prefill },
]);
};

// ----------------- VALIDATION -----------------

  const noOfNights = calculateNights(tripStartDate, tripEndDate);
  const noOfDays = tripStartDate && tripEndDate ? Math.max(1, noOfNights + 1) : 1;

  const {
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
} = useCreateItinerarySave({
  isAddRouteContinuation,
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
    itineraryPreference: effectiveItineraryPreference,
    allowArrivalPolicyFetchFallback:
      smartBookingAutoSaveRequested &&
      !itineraryPlanId,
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
itineraryPlanId,
continueFromPlanId,
buildTravellers,
arrivalPolicyDecision,
    ItineraryService,
    setArrivalPolicyModal,
    setIsResolvingArrivalPolicy,
    setShowRouteConfirm,
    getUnresolvedChildExtraBedOccupancyRooms,
    rooms,
    applyArrivalPolicyDecision,
    setPendingPayload,
    lastArrivalPolicyDecisionKey,
    isSaving,
    requiresTransportEarlyArrivalPreference: needsTransportEarlyArrivalPreference,
transportEarlyArrivalOption,
transportEarlyArrivalHotelName,
transportEarlyArrivalLocationName,
transportEarlyArrivalRestMinutes,
transportOvernightLocationName,
});

// Register this leg with the parent form.
useEffect(() => {
  if (!embeddedDraft || !draftId || !registerDraft) return;

  registerDraft(draftId, {
    validate: validateBeforeSave,
    buildPayload,
    getPrefill: captureInlinePrefill,
  });

  return () => registerDraft(draftId, null);
});

// Copy editable defaults into this new draft only once.
const initializedDraftRef = useRef(false);

useEffect(() => {
  if (
    !embeddedDraft ||
    !initialDraft ||
    initializedDraftRef.current
  ) {
    return;
  }

  initializedDraftRef.current = true;

  setAgentId(initialDraft.agentId ?? null);
  setPendingNewAgent(initialDraft.pendingNewAgent ?? null);
  setItineraryPreferenceForRole(
    initialDraft.itineraryPreference ?? "both",
  );
  setItineraryTypeSelect(initialDraft.itineraryTypeSelect || "");
  setArrivalType(initialDraft.arrivalType || "");
  setDepartureType(initialDraft.departureType || "");
  setEntryTicketRequired(initialDraft.entryTicketRequired || "");
  setGuideRequired(initialDraft.guideRequired || "");
  setNationality(initialDraft.nationality || "");
  setFoodPreference(initialDraft.foodPreference || "");
  setMealPlanCode(initialDraft.mealPlanCode || "CP");
  setBudget(initialDraft.budget ?? "");
  setSpecialInstructions(initialDraft.specialInstructions || "");

  setSelectedHotelCategoryIds([
    ...initialDraft.selectedHotelCategoryIds,
  ]);

  setSelectedHotelFacilityIds([
    ...initialDraft.selectedHotelFacilityIds,
  ]);

  setRooms(
    initialDraft.rooms.map((room: any) => ({
      ...room,
      childrenDetails: (room.childrenDetails || []).map(
        (child: any) => ({ ...child }),
      ),
    })),
  );

  setDefaultRoomTemplate(initialDraft.defaultRoomTemplate);

  setVehicles(
    initialDraft.vehicles.map((vehicle: any) => ({
      ...vehicle,
    })),
  );

  setStartTime(
    initialDraft.nextStartTime || DEFAULT_ITINERARY_START_TIME,
  );

  // Places, dates and route rows remain unselected.
}, [embeddedDraft, initialDraft]);

const handleAllInlineDraftsSave = async () => {
  if (!validateBeforeSave()) return;

  for (const draft of inlineDrafts) {
    const api = inlineDraftApiRef.current.get(draft.id);

    if (!api || !api.validate()) return;
  }

  await handleSaveClick();
};

const isDefaultItineraryTypeSelected = () => {
  const selectedType = itineraryTypes.find(
    (t) => String(t.id) === String(itineraryTypeSelect)
  );

  const selectedLabel = String(selectedType?.label || "")
    .trim()
    .toLowerCase();

  return (
    selectedLabel === "default" ||
    selectedLabel === "suggested route" ||
    selectedLabel === "suggested routes"
  );
};

const normalizeSuggestedRouteDayValue = (...values: any[]) => {
  const value = values.find(
    (item) => item !== undefined && item !== null && String(item).trim() !== ""
  );

  return value ?? "";
};

const normalizeSmartBookingItineraryPreference = (
  value: unknown,
):
  | "vehicle"
  | "hotel"
  | "both"
  | null => {
  const normalized =
    String(
      value ?? "",
    )
      .trim()
      .toLowerCase();

  /*
    Current Smart Booking values:
    hotel / vehicle / both

    Legacy frontend values:
    1 = Hotel
    2 = Vehicle
    3 = Both
  */
  if (
    normalized === "vehicle" ||
    normalized === "2"
  ) {
    return "vehicle";
  }

  if (
    normalized === "hotel" ||
    normalized === "1"
  ) {
    return "hotel";
  }

  if (
    normalized === "both" ||
    normalized === "3" ||
    normalized ===
      "both hotel and vehicle"
  ) {
    return "both";
  }

  return null;
};

const normalizeSmartBookingDisplayDate = (
  value: unknown,
): string => {
  const raw =
    String(value ?? "").trim();

  if (!raw) return "";

  if (
    /^\d{2}\/\d{2}\/\d{4}$/.test(raw)
  ) {
    return raw;
  }

  if (
    /^\d{2}-\d{2}-\d{4}$/.test(raw)
  ) {
    return raw.replace(/-/g, "/");
  }

  return safeDateFromISO(
    raw,
    "",
  );
};

const normalizeSmartBookingPayloadDate = (
  value: unknown,
  fallbackValue: unknown,
): string | undefined => {
  const display =
    normalizeSmartBookingDisplayDate(
      value,
    );

  if (display) {
    return toISOFromDDMMYYYY(
      display,
    );
  }

  const fallback =
    String(
      fallbackValue ?? "",
    ).trim();

  return fallback || undefined;
};


const buildPayloadForSuggestedRoute = (route: RouteData, basePayload: any) => {
  const routeDays = Array.isArray((route as any)?.days)
    ? (route as any).days
    : [];

  const routes = routeDays.map((day: any, idx: number) => {
    const source = normalizeSuggestedRouteDayValue(
      day.source,
      day.sourceLocation,
      day.location_name,
      day.locationName
    );

    const next = normalizeSuggestedRouteDayValue(
      day.next,
      day.nextLocation,
      day.next_visiting_location,
      day.nextVisitingLocation
    );

    const via = normalizeSuggestedRouteDayValue(
      day.via,
      day.viaRoute,
      day.via_route
    );

    const directVisitValue = normalizeSuggestedRouteDayValue(
      day.directVisit,
      day.direct_to_next_visiting_place
    );

    const directVisit =
      directVisitValue === true ||
      directVisitValue === 1 ||
      String(directVisitValue).trim().toLowerCase() === "yes";

    return {
      location_name: source || "",
      next_visiting_location: next || "",
      itinerary_route_date:
        normalizeSmartBookingPayloadDate(
          day.date ??
            day.itinerary_route_date,
          basePayload?.routes?.[idx]
            ?.itinerary_route_date,
        ),
      no_of_days: day.dayNo || day.day || idx + 1,
      no_of_km:
        day.no_of_km !== undefined &&
        day.no_of_km !== null &&
        String(day.no_of_km).trim() !== ""
          ? Number(day.no_of_km)
          : 0,
      direct_to_next_visiting_place: directVisit ? 1 : 0,
      via_route: via || "",
      via_routes: Array.isArray(day.via_routes) ? day.via_routes : [],
    };
  });

  return {
    ...basePayload,
    plan: {
      ...basePayload.plan,
      itinerary_plan_id: undefined,
    },
    routes,
  };
};

const extractCreatedQuoteId = (response: any): string => {
  const candidates = [
    response?.quoteId,
    response?.itinerary_quote_ID,
    response?.itinerary_quote_id,
    response?.quotationNo,
    response?.quotation_no,
    response?.quote_id,

    response?.data?.quoteId,
    response?.data?.itinerary_quote_ID,
    response?.data?.itinerary_quote_id,
    response?.data?.quotationNo,
    response?.data?.quotation_no,
    response?.data?.quote_id,

    response?.result?.quoteId,
    response?.result?.itinerary_quote_ID,
    response?.result?.itinerary_quote_id,
    response?.result?.quotationNo,
    response?.result?.quotation_no,
    response?.result?.quote_id,

    response?.plan?.quoteId,
    response?.plan?.itinerary_quote_ID,
    response?.plan?.itinerary_quote_id,
    response?.plan?.quotationNo,
    response?.plan?.quotation_no,
    response?.plan?.quote_id,
  ];

  const cleanCandidates = candidates
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  return (
    cleanCandidates.find(hasItineraryQuotePrefix) ||
    cleanCandidates[0] ||
    ""
  );
};

const extractRouteFamilyBaseQuoteId = (response: any, quoteId?: string): string => {
  const candidates = [
    response?.routeFamilyBaseQuoteId,
    response?.route_family_base_quote_id,
    response?.data?.routeFamilyBaseQuoteId,
    response?.data?.route_family_base_quote_id,
    response?.result?.routeFamilyBaseQuoteId,
    response?.result?.route_family_base_quote_id,
    quoteId,
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  const first = candidates[0] || "";
  if (!first) return "";

  const familyMatch = first.match(/^(.*)-R\d+$/i);
  return familyMatch?.[1] ? String(familyMatch[1]).trim() : first;
};
const { handleSaveWithType, saveNotice } = useCreateItineraryRouteSave({
  buildPayload,
  inlineRouteStarts,
  routeDetails,
  getAdditionalLegPayloads: () =>
    inlineDrafts.map((draft) => {
      const api = inlineDraftApiRef.current.get(draft.id);

      if (!api) {
        throw new Error(`Route draft ${draft.id} is not ready.`);
      }

      return api.buildPayload();
    }),
  addRouteAfterSaveRef,
  pendingNewAgent,
  onActivationEmailFailure:
    handleActivationEmailFailure,
  itineraryPreference: effectiveItineraryPreference,
  rooms,
  arrivalPolicyDecisionRef,
    setIsSaving,
    setActiveSaveType,
    setEstimatedSaveMs,
    startSaveProgress,
    itineraryPlanId,
    isDefaultItineraryTypeSelected,
    suggestedDefaultRoutes,
    buildPayloadForSuggestedRoute,
    ItineraryService,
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
  });

  /* =========================================================
     SMART BOOKING AUTO CREATE ROUTE FAMILY

     The final Smart Booking Save & Continue means SAVE.
     Imported R1-R4 routes are passed through the existing
     Create Itinerary validation and route-family save flow.
     ========================================================= */
  useEffect(() => {
    if (
      !smartBookingAutoSaveRequested ||
      smartBookingAutoSaveStartedRef.current ||
      itineraryPlanId ||
      !smartBookingHandoffAppliedRef.current ||
      smartBookingImportedRoutes.length === 0 ||
      suggestedDefaultRoutes.length === 0
    ) {
      return;
    }

    const params =
      new URLSearchParams(
        window.location.search,
      );

    if (
      params.get("from") !== "smart-booking"
    ) {
      return;
    }

    /*
      Wait until Suggested Routes is genuinely active.
      This is required so handleSaveWithType sees the
      imported routes as an R1/R2/R3/R4 family.
    */
    if (!isDefaultItineraryTypeSelected()) {
      return;
    }

    const preference = String(
      effectiveItineraryPreference || "",
    ).trim();

   const agentReady =
  isAgentLogin
    ? Number(loggedInAgentId || 0) > 0
    : Number(agentId || 0) > 0;

    const hotelCategoryReady =
      preference === "vehicle" ||
      selectedHotelCategoryIds.length > 0;

    const expectedRouteCount =
      Math.max(
        Number(noOfDays || 1),
        1,
      );

    const routesReady =
      routeDetails.length >=
        expectedRouteCount &&
      routeDetails
        .slice(0, expectedRouteCount)
        .every(
          (route: any) =>
            Boolean(
              String(
                route?.source || "",
              ).trim(),
            ) &&
            Boolean(
              String(
                route?.next || "",
              ).trim(),
            ),
        );

    const defaultsReady =
      Boolean(itineraryTypeSelect) &&
      Boolean(arrivalType) &&
      Number(budget) > 0 &&
      Boolean(entryTicketRequired) &&
      Boolean(guideRequired) &&
      Boolean(nationality) &&
      (
        preference === "vehicle" ||
        Boolean(foodPreference)
      );

    const vehicleReady =
      preference === "hotel" ||
      (
        vehicles.length > 0 &&
        vehicles.every(
          (vehicle: any) =>
            Boolean(
              String(
                vehicle?.type || "",
              ).trim(),
            ),
        ) &&
        !vehiclePaxValidationError
      );

    const formReady =
      agentReady &&
      Boolean(arrivalLocation) &&
      Boolean(departureLocation) &&
      Boolean(tripStartDate) &&
      Boolean(tripEndDate) &&
      hotelCategoryReady &&
      routesReady &&
      defaultsReady &&
      vehicleReady;

    if (!formReady) {
      return;
    }

    smartBookingAutoSaveStartedRef.current = true;

    void handleSaveClick();
  }, [
    smartBookingAutoSaveRequested,
    itineraryPlanId,
    smartBookingImportedRoutes.length,
    suggestedDefaultRoutes.length,
    itineraryTypes,
    effectiveItineraryPreference,
   isAgentLogin,
loggedInAgentId,
agentId,
arrivalLocation,
    departureLocation,
    tripStartDate,
    tripEndDate,
    selectedHotelCategoryIds.length,
    noOfDays,
    routeDetails,
    itineraryTypeSelect,
    arrivalType,
    budget,
    entryTicketRequired,
    guideRequired,
    nationality,
    foodPreference,
    vehicles,
    vehiclePaxValidationError,
  ]);

  useEffect(() => {
    if (
      !smartBookingAutoSaveRequested ||
      !showRouteConfirm ||
      smartBookingAutoSaveConfirmedRef.current ||
      isSaving
    ) {
      return;
    }

    smartBookingAutoSaveConfirmedRef.current = true;

    void handleSaveWithType(
      "itineary_basic_info_with_optimized_route",
    );
  }, [
    smartBookingAutoSaveRequested,
    showRouteConfirm,
    isSaving,
  ]);

  // ----------------- UI -----------------

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

return (
  <>
    <ItinerarySaveNoticeDialog notice={saveNotice} />
  <CreateItineraryView
  context={{
    embeddedDraft,
    draftMinimumTripDate:
      embeddedDraft
        ? initialDraft?.minimumTripDate ?? ""
        : "",
    draftMinimumTripStartTime:
      embeddedDraft
        ? initialDraft?.minimumTripStartTime ?? ""
        : "",
    hideInlineSaveActions:
      embeddedDraft || inlineDrafts.length > 0,
    smartBookingImportedRoutes,
       pageMode,
agents: visibleAgents,
agentId,
setAgentId,
pendingNewAgent,
setPendingNewAgent,
isAgentLogin,
loggedInAgentId,
locations,
arrivalLocation,
setArrivalLocation: handleArrivalLocationChange,
         departureLocation, setDepartureLocation: handleDepartureLocationChange,
         calendarLocationNames,
        itineraryTypes, itineraryTypeSelect, setItineraryTypeSelect,
        itineraryPreference: effectiveItineraryPreference, setItineraryPreference: setItineraryPreferenceForRole,
        isVehicleAgentLogin, travelTypes, arrivalType, setArrivalType,
        departureType, setDepartureType, entryTicketOptions, entryTicketRequired,
         setEntryTicketRequired, budget, setBudget, rooms, setRooms, addRoom, removeRoom,
         defaultRoomTemplate, setDefaultRoomTemplate,
        guideOptions, guideRequired, setGuideRequired, nationalities, nationality, setNationality,
        foodPreferences, foodPreference, setFoodPreference, mealPlanOptions, mealPlanCode,
    setMealPlanCode, tripStartDate, setTripStartDate, tripEndDate, setTripEndDate,
startTime, setStartTime, endTime, setEndTime, hotelCategoryOptions, hotelFacilityOptions,

// Continue Planning context
continueFromPlanId,
continuationSource,
        specialInstructions, setSpecialInstructions, validationErrors, selectedHotelCategoryIds,
        setSelectedHotelCategoryIds, selectedHotelFacilityIds, setSelectedHotelFacilityIds,
  transportEarlyArrivalOption, setTransportEarlyArrivalOption,
transportEarlyArrivalHotelName, setTransportEarlyArrivalHotelName,
transportEarlyArrivalLocationName, setTransportEarlyArrivalLocationName,
transportEarlyArrivalRestMinutes, setTransportEarlyArrivalRestMinutes,

transportOvernightLocationName,
setTransportOvernightLocationName,

requiresTransportEarlyArrivalPreference: needsTransportEarlyArrivalPreference,
        noOfNights, noOfDays, isDefaultItineraryTypeSelected, activeDefaultRouteIndex,
        setSuggestedDefaultRoutes, setActiveDefaultRouteIndex,
setRouteDetails, routeDetails,
inlineRouteStarts,
handleAddInlineRoute,
openViaRoutes, isViaRouteDisabled, deleteDay, refreshRouteDistance, deleteRouteDay, addDay,
        vehicleTypes, vehicles, setVehicles, selectedVehicleIds, addVehicle, removeVehicle,
        vehiclePaxValidationError,
        handleSaveClick, isSaving, showRouteConfirm, saveProgressPercent, estimatedSaveMs,
        saveErrorMessage,
        setSaveErrorMessage,
        pendingPayload, activeSaveType, FINAL_ITINERARY_LOADING_MESSAGES, transportLoadingMessageIndex,
        handleConfirmClose, handleSaveWithType, arrivalPolicyModal, setArrivalPolicyModal,
        isResolvingArrivalPolicy, getArrivalPolicyDecisionKey, runArrivalPolicyGate,
        setLastArrivalPolicyDecisionKey, applyArrivalPolicyDecision, setPendingPayload,
        continueToRouteConfirmation, viaDialogOpen, handleViaDialogOpenChange, viaRoutes,
        viaRoutesLoading, viaRoutesError, activeViaRouteRow, activeViaRouteIds, handleViaDialogSubmit,
    }}
  />

  {!embeddedDraft &&
    inlineDrafts.map((draft, index) => (
      <section
        key={draft.id}
        className="mx-auto max-w-7xl space-y-3 px-4 pt-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-violet-800">
            Route {index + 2} — Create Itinerary
          </h3>
          {!draft.prefill?.savedLeg && (
            <button
              type="button"
              onClick={() => {
                setInlineDrafts((previous) =>
                  previous.filter((item) => item.id !== draft.id)
                );
              }}
              disabled={isSaving}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={`Remove Route ${index + 2}`}
              title={`Remove Route ${index + 2}`}
            >
              <span aria-hidden="true" className="text-2xl leading-none">×</span>
            </button>
          )}
        </div>

      <CreateItinerary
  pageMode={pageMode}
  embeddedDraft
  draftId={draft.id}
  initialDraft={draft.prefill}
  registerDraft={registerInlineDraft}
/>
      </section>
    ))}

  {!embeddedDraft && inlineDrafts.length > 0 && (
    <div className="flex flex-wrap justify-center gap-3 py-6">
      <Button
        type="button"
        variant="outline"
        disabled={isSaving}
        onClick={handleAddInlineRoute}
      >
        + Add Route
      </Button>

      <Button
        type="button"
        disabled={isSaving}
        onClick={() => void handleAllInlineDraftsSave()}
      >
        {isSaving ? "Saving..." : "Save & Continue"}
      </Button>
    </div>
  )}
  </>
);
};

export default CreateItinerary;
