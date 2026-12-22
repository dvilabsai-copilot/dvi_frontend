import TripDurationBalloons from '../../components/itinerary/trip-duration/TripDurationBalloons';
import "./helpers/dviLiveRequiredWarnings.css";
import { useEffect, useMemo, useRef, useState, Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Calendar as CalendarIcon, Clock3 } from "lucide-react";
import {
  TimePickerPopover,
  formatTime24As12,
  time12To24,
  time24To12,
} from "@/components/itinerary/TimePickerPopover";
import {
  AutoSuggestSelect,
} from "@/components/AutoSuggestSelect";
import { RoomsBlock } from "./RoomsBlock";
import { AgentOption } from "@/services/accountsManagerApi";
import type { PendingNewAgentInput } from "@/services/auth";
import { LocationOption, MealPlanOption, SimpleOption } from "@/services/itineraryDropdownsMock";
import { useIsMobile } from "@/hooks/use-mobile";
import { canQuickOnboardAgent } from "@/services/accessControl";

import {
  addMonths,
  endOfMonth,
  format,
  parse,
  startOfMonth,
} from "date-fns";
import { useCalendarEvents } from "@/hooks/useCalendarEvents";
import { FestivalDayContent } from "@/components/itinerary/calendar/FestivalDayContent";
import { FestivalCalendarLegend } from "@/components/itinerary/calendar/FestivalCalendarLegend";
import { TripFestivalWarnings } from "@/components/itinerary/calendar/TripFestivalWarnings";
import {
  getEventsByActualStartDate,
  getEventsByTravelDate,
} from "./helpers/calendarEvents.utils";
import type { RoomRow, RoomTemplate } from "./helpers/useRoomsAndTravellers";
import type { RouteData } from "@/components/DefaultRoutesSuggestions";
import {
  buildVehicleOnlyTravellerRooms,
  getMealPlanLabel,
  getSafeTravellerCount,
  mapMultiValuesToStringIds,
  parseDDMMYYYY,
} from "./helpers/itineraryPlanBlock.utils";
import { useItineraryPlanDates } from "./helpers/useItineraryPlanDates";
import { useItineraryPlanDefaults } from "./helpers/useItineraryPlanDefaults";
import { useItineraryPlanOptions } from "./helpers/useItineraryPlanOptions";
import { DepartureLocationLoadStatus } from "./helpers/DepartureLocationLoadStatus";
import { ItineraryPreferenceControl } from "./ItineraryPreferenceControl";
import { isCompactSmartBookingRole, CompactSmartBookingModes, CompactSmartBookingCategories } from "./SmartBookingCompactControls";
import {
  TRANSPORT_EARLY_ARRIVAL_CUTOFF,
  TRANSPORT_DEFAULT_HOTEL_REST_MINUTES,
  TRANSPORT_EARLY_ARRIVAL_HOTEL_MESSAGE,
  type TransportEarlyArrivalOption,
} from "./helpers/transportEarlyArrival";
// type RoomRow = {
//   id: number;
//   adults: number;
//   children: number;
//   infants: number;
//   roomCount: number;
// };

type ItineraryPlanBlockProps = {
  smartBookingRoomsRef?: (node: HTMLDivElement | null) => void;
  pageMode?: "create-itinerary" | "smart-booking";
  itineraryPreference: "vehicle" | "hotel" | "both";
  setItineraryPreference: (value: "vehicle" | "hotel" | "both") => void;

 agents: AgentOption[];
agentId: number | null;
setAgentId: (id: number | null) => void;

pendingNewAgent: PendingNewAgentInput | null;
setPendingNewAgent: (
  agent: PendingNewAgentInput | null,
) => void;

isAgentLocked?: boolean;
isVehicleAgent?: boolean;

  locations: LocationOption[];
  arrivalLocation: string;
  setArrivalLocation: (val: string) => void;
  departureLocation: string;
  setDepartureLocation: (val: string) => void;
  calendarLocationNames?: string[];

  hotelCategoryOptions: SimpleOption[];
  hotelFacilityOptions: SimpleOption[];

tripStartDate: string;
tripEndDate: string;
setTripStartDate: (val: string) => void;
setTripEndDate: (val: string) => void;

// Minimum selectable date for Continue Planning.
// Empty during normal itinerary creation.
minimumTripDate?: string;
minimumTripStartTime?: string;
minimumTripBreakMinutes?: number;

// ✅ lifted time fields so parent can build DateTime payload
startTime: string;
  setStartTime: (val: string) => void;
  endTime: string;
  setEndTime: (val: string) => void;

  itineraryTypes: SimpleOption[];
  itineraryTypeSelect: string;
  setItineraryTypeSelect: (val: string) => void;

  travelTypes: SimpleOption[];
  arrivalType: string;
  setArrivalType: (val: string) => void;
  departureType: string;
  setDepartureType: (val: string) => void;

  entryTicketOptions: SimpleOption[];
  entryTicketRequired: string;
  setEntryTicketRequired: (val: string) => void;

  budget: number | "";
  setBudget: (val: number | "") => void;

  rooms: RoomRow[];
  setRooms: Dispatch<SetStateAction<RoomRow[]>>;
  addRoom: () => void;
  removeRoom: (id: number) => void;
  defaultRoomTemplate: RoomTemplate;
  setDefaultRoomTemplate: Dispatch<SetStateAction<RoomTemplate>>;

  guideOptions: SimpleOption[];
  guideRequired: string;
  setGuideRequired: (val: string) => void;

  nationalities: SimpleOption[];
  nationality: string;
  setNationality: (val: string) => void;

  foodPreferences: SimpleOption[];
  foodPreference: string; // âœ… stores option id (e.g. "1","2","3")
  setFoodPreference: (val: string) => void;

  mealPlanOptions: MealPlanOption[];
  mealPlanCode: string;
  setMealPlanCode: (val: string) => void;

  selectedHotelCategoryIds: number[];
  setSelectedHotelCategoryIds: Dispatch<SetStateAction<number[]>>;

  selectedHotelFacilityIds: string[];
  setSelectedHotelFacilityIds: Dispatch<SetStateAction<string[]>>;
  // âœ… lifted special instructions so it goes in payload
  specialInstructions: string;
  setSpecialInstructions: (val: string) => void;

  transportOvernightLocationName: string;
  setTransportOvernightLocationName: (value: string) => void;

  requiresTransportEarlyArrivalPreference: boolean;
  transportEarlyArrivalOption: TransportEarlyArrivalOption | "";
  setTransportEarlyArrivalOption: (value: TransportEarlyArrivalOption) => void;
transportEarlyArrivalHotelName: string;
setTransportEarlyArrivalHotelName: (value: string) => void;
transportEarlyArrivalLocationName: string;
setTransportEarlyArrivalLocationName: (value: string) => void;
transportEarlyArrivalRestMinutes: number;
setTransportEarlyArrivalRestMinutes: (value: number) => void;

  validationErrors?: { [key: string]: string };
  
  // âœ… Calculated from arrival/departure dates
  noOfNights: number;
  noOfDays: number;

  defaultRouteOptions?: RouteData[];
  activeDefaultRouteIndex?: number;
  onDefaultRouteSelect?: (route: RouteData, index: number) => void;
};

const LOCATION_NOT_AVAILABLE_MESSAGE =
  "Place not available in the system. Please contact Admin to add this location.";

const EMPTY_NEW_AGENT: PendingNewAgentInput = {
  name: "",
  companyName: "",
  email: "",
  mobile: "",
};
export const ItineraryPlanBlock = ({
  smartBookingRoomsRef,
  pageMode = "create-itinerary",  itineraryPreference,
  setItineraryPreference,
 agents,
agentId,
setAgentId,
pendingNewAgent,
setPendingNewAgent,
isAgentLocked = false,
isVehicleAgent = false,
locations,
  arrivalLocation,
  setArrivalLocation,
  departureLocation,
  setDepartureLocation,
  calendarLocationNames = [],
  hotelCategoryOptions,
  hotelFacilityOptions,
  tripStartDate,
tripEndDate,
setTripStartDate,
setTripEndDate,
minimumTripDate = "",
minimumTripStartTime = "",
minimumTripBreakMinutes = 5,
startTime,
  setStartTime,
  endTime,
  setEndTime,
  itineraryTypes,
  itineraryTypeSelect,
  setItineraryTypeSelect,
  travelTypes,
  arrivalType,
  setArrivalType,
  departureType,
  setDepartureType,
  entryTicketOptions,
  entryTicketRequired,
  setEntryTicketRequired,
  budget,
  setBudget,
  rooms,
  setRooms,
  addRoom,
  removeRoom,
  defaultRoomTemplate,
  setDefaultRoomTemplate,
  guideOptions,
  guideRequired,
  setGuideRequired,
  nationalities,
  nationality,
  setNationality,
  foodPreferences,
  foodPreference,
  setFoodPreference,
  mealPlanOptions,
  mealPlanCode,
  setMealPlanCode,
  selectedHotelCategoryIds,
  setSelectedHotelCategoryIds,
  selectedHotelFacilityIds,
  setSelectedHotelFacilityIds,

  specialInstructions,
  setSpecialInstructions,

  transportOvernightLocationName,
  setTransportOvernightLocationName,

  requiresTransportEarlyArrivalPreference,
  transportEarlyArrivalOption,
  setTransportEarlyArrivalOption,
transportEarlyArrivalHotelName,
setTransportEarlyArrivalHotelName,
transportEarlyArrivalLocationName,
setTransportEarlyArrivalLocationName,
transportEarlyArrivalRestMinutes,
setTransportEarlyArrivalRestMinutes,
  validationErrors,
  noOfNights,
  noOfDays,
  defaultRouteOptions = [],
  activeDefaultRouteIndex = 0,
  onDefaultRouteSelect,
}: ItineraryPlanBlockProps) => {
const isMobile = useIsMobile();
const today = new Date();

const canUseAgentSelectionPopup = canQuickOnboardAgent();

const [isStartTimeOpen, setIsStartTimeOpen] = useState(false);
const [isEndTimeOpen, setIsEndTimeOpen] = useState(false);

const [isAgentDialogOpen, setIsAgentDialogOpen] =
  useState(false);

const [agentDialogMode, setAgentDialogMode] =
  useState<"select" | "new">("select");

const [newAgentDraft, setNewAgentDraft] =
  useState<PendingNewAgentInput>(
    EMPTY_NEW_AGENT,
  );

const [newAgentErrors, setNewAgentErrors] =
  useState<
    Partial<
      Record<
        keyof PendingNewAgentInput,
        string
      >
    >
  >({});

const selectedAgent = useMemo<{
  name: string;
  email?: string | null;
  mobile?: string | null;
  isPending: boolean;
} | null>(() => {
  if (pendingNewAgent) {
    return {
      name: pendingNewAgent.name,
      email: pendingNewAgent.email,
      mobile: pendingNewAgent.mobile,
      isPending: true,
    };
  }

  if (!agentId) {
    return null;
  }

  const existingAgent =
    agents.find(
      (agent) =>
        Number(agent.id) ===
        Number(agentId),
    ) ?? null;

  if (!existingAgent) {
    return null;
  }

  return {
    name: existingAgent.name,
    email: existingAgent.email,
    mobile: existingAgent.mobile,
    isPending: false,
  };
}, [
  pendingNewAgent,
  agentId,
  agents,
]);

const openExistingAgentDialog = () => {
  setNewAgentErrors({});
  setNewAgentDraft(EMPTY_NEW_AGENT);
  setAgentDialogMode("select");
  setIsAgentDialogOpen(true);
};

const openNewAgentDialog = () => {
  setNewAgentErrors({});

  setNewAgentDraft(
    pendingNewAgent ?? EMPTY_NEW_AGENT,
  );

  setAgentDialogMode("new");
  setIsAgentDialogOpen(true);
};

const handleDeletePendingAgent = () => {
  /*
   * A pending new Agent has not been
   * created in the backend yet.
   *
   * So deleting it only clears the
   * temporary frontend state.
   */
  setPendingNewAgent(null);
  setAgentId(null);

  setNewAgentDraft(EMPTY_NEW_AGENT);
  setNewAgentErrors({});
};

const updateNewAgentDraft = (
  field: keyof PendingNewAgentInput,
  value: string,
) => {
  setNewAgentDraft((current) => ({
    ...current,
    [field]: value,
  }));

  setNewAgentErrors((current) => ({
    ...current,
    [field]: "",
  }));
};

const handleAddPendingAgent = () => {
  const normalized: PendingNewAgentInput = {
    name:
      newAgentDraft.name.trim(),
    companyName:
      newAgentDraft.companyName.trim(),
    email:
      newAgentDraft.email
        .trim()
        .toLowerCase(),
    mobile:
      newAgentDraft.mobile.trim(),
  };

  const errors:
    Partial<
      Record<
        keyof PendingNewAgentInput,
        string
      >
    > = {};

  if (!normalized.name) {
    errors.name =
      "Name is required";
  }

  if (!normalized.companyName) {
    errors.companyName =
      "Company Name is required";
  }

  if (!normalized.email) {
    errors.email =
      "Email ID is required";
  } else if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      normalized.email,
    )
  ) {
    errors.email =
      "Enter a valid Email ID";
  }

  if (!normalized.mobile) {
    errors.mobile =
      "Mobile Number is required";
  } else if (
    !/^[+]?[0-9 ()-]{8,20}$/.test(
      normalized.mobile,
    )
  ) {
    errors.mobile =
      "Enter a valid Mobile Number";
  }

  if (
    Object.keys(errors).length > 0
  ) {
    setNewAgentErrors(errors);
    return;
  }

  /*
   * IMPORTANT:
   * This is intentionally frontend state only.
   * No API call occurs here.
   */
  setPendingNewAgent(
    normalized,
  );

  /*
   * A real agentId does not exist yet.
   * It will only be obtained during the
   * final itinerary-save action.
   */
  setAgentId(null);

  setNewAgentErrors({});
  setIsAgentDialogOpen(false);
};

const [isTransportEarlyArrivalDialogOpen, setIsTransportEarlyArrivalDialogOpen] =
  useState(false);
const [draftTransportEarlyArrivalOption, setDraftTransportEarlyArrivalOption] =
  useState<TransportEarlyArrivalOption | "">(transportEarlyArrivalOption);
const [draftTransportEarlyArrivalHotelName, setDraftTransportEarlyArrivalHotelName] =
  useState(transportEarlyArrivalHotelName);
const [draftTransportEarlyArrivalLocationName, setDraftTransportEarlyArrivalLocationName] =
  useState(transportEarlyArrivalLocationName);
const [draftTransportEarlyArrivalRestMinutes, setDraftTransportEarlyArrivalRestMinutes] =
  useState(transportEarlyArrivalRestMinutes);
const [transportEarlyArrivalDialogError, setTransportEarlyArrivalDialogError] =
  useState("");
const previousTransportEarlyArrivalTriggerKey = useRef<string | null>(null);
const hasTransportEarlyArrivalPrerequisites = Boolean(
  arrivalLocation.trim() &&
    departureLocation.trim() &&
    tripStartDate &&
    tripEndDate,
);
const transportEarlyArrivalTriggerKey = `${itineraryPreference}|${startTime}`;

useEffect(() => {
  if (!requiresTransportEarlyArrivalPreference || !hasTransportEarlyArrivalPrerequisites) {
    setIsTransportEarlyArrivalDialogOpen(false);
    previousTransportEarlyArrivalTriggerKey.current = null;
    return;
  }

  if (
    previousTransportEarlyArrivalTriggerKey.current !==
    transportEarlyArrivalTriggerKey
  ) {
    previousTransportEarlyArrivalTriggerKey.current = transportEarlyArrivalTriggerKey;
 setDraftTransportEarlyArrivalOption(transportEarlyArrivalOption);
setDraftTransportEarlyArrivalHotelName(transportEarlyArrivalHotelName);
setDraftTransportEarlyArrivalLocationName(transportEarlyArrivalLocationName);
setDraftTransportEarlyArrivalRestMinutes(transportEarlyArrivalRestMinutes);
setTransportEarlyArrivalDialogError("");
    setIsTransportEarlyArrivalDialogOpen(true);
  }
}, [
  requiresTransportEarlyArrivalPreference,
  hasTransportEarlyArrivalPrerequisites,
  transportEarlyArrivalTriggerKey,
  transportEarlyArrivalOption,
  transportEarlyArrivalHotelName,
  transportEarlyArrivalLocationName,
  transportEarlyArrivalRestMinutes,
]);

const openTransportEarlyArrivalDialog = () => {
  setDraftTransportEarlyArrivalOption(transportEarlyArrivalOption);
  setDraftTransportEarlyArrivalHotelName(transportEarlyArrivalHotelName);
  setDraftTransportEarlyArrivalLocationName(transportEarlyArrivalLocationName);
  setDraftTransportEarlyArrivalRestMinutes(transportEarlyArrivalRestMinutes);
  setTransportEarlyArrivalDialogError("");
  setIsTransportEarlyArrivalDialogOpen(true);
};

const handleConfirmTransportEarlyArrival = () => {
  if (!draftTransportEarlyArrivalOption) {
    setTransportEarlyArrivalDialogError("Select how Day 1 should begin.");
    return;
  }

  if (
    draftTransportEarlyArrivalOption === "OTHER_LOCATION" &&
    !draftTransportEarlyArrivalLocationName.trim()
  ) {
    setTransportEarlyArrivalDialogError("Enter the preferred location.");
    return;
  }

  if (
    !Number.isInteger(draftTransportEarlyArrivalRestMinutes) ||
    draftTransportEarlyArrivalRestMinutes < 30 ||
    draftTransportEarlyArrivalRestMinutes > 720
  ) {
    setTransportEarlyArrivalDialogError(
      "Rest duration must be between 30 and 720 minutes.",
    );
    return;
  }

  if (draftTransportEarlyArrivalHotelName.trim().length > 255 ||
      draftTransportEarlyArrivalLocationName.trim().length > 255) {
    setTransportEarlyArrivalDialogError(
      "Location names must be 255 characters or fewer.",
    );
    return;
  }

  setTransportEarlyArrivalOption(draftTransportEarlyArrivalOption);

  setTransportEarlyArrivalHotelName(
    draftTransportEarlyArrivalOption === "HOTEL_REST"
      ? draftTransportEarlyArrivalHotelName.trim()
      : "",
  );

  setTransportEarlyArrivalLocationName(
    draftTransportEarlyArrivalOption === "AIRPORT_LOUNGE" ||
    draftTransportEarlyArrivalOption === "RESTAURANT_REST" ||
    draftTransportEarlyArrivalOption === "OTHER_LOCATION"
      ? draftTransportEarlyArrivalLocationName.trim()
      : "",
  );

  setTransportEarlyArrivalRestMinutes(
    draftTransportEarlyArrivalOption === "REFRESHMENT_BEFORE_SIGHTSEEING"
      ? 60
      : draftTransportEarlyArrivalRestMinutes,
  );

  setTransportEarlyArrivalDialogError("");
  setIsTransportEarlyArrivalDialogOpen(false);
};

const centeredCabsCalendar = pageMode === "create-itinerary" && itineraryPreference === "vehicle";
const TripDatesRoot = centeredCabsCalendar ? Dialog : Popover;
const TripDatesTrigger = centeredCabsCalendar ? DialogTrigger : PopoverTrigger;
const TripDatesContent = centeredCabsCalendar ? DialogContent : PopoverContent;
const {
  isTripDatesOpen,
  setHoveredToDate,
  isSelectingDeparture,
  tripStartDateObj,
  tripEndDateObj,
  previewRange,
  previewNoOfDays,
  previewNoOfNights,
  previewArrivalDateLabel,
  previewDepartureDateLabel,
  handleTripDayClick,
  clearTripDates,
  confirmTripDates,
  handleTripDatesOpenChange,
  disablePastAndToday,
} = useItineraryPlanDates({
  autoApply: centeredCabsCalendar,
  tripStartDate,
  tripEndDate,
  setTripStartDate,
  setTripEndDate,
});

// Continue Planning minimum selectable date.
//
// Example:
// previous itinerary ends 27/09/2026 at 12:00 PM
// minimumTripDate = 27/09/2026
//
// The same date remains selectable, but the new start
// time must be after the previous itinerary end time.
const continuationMinimumDate = useMemo(() => {
  if (!minimumTripDate) {
    return null;
  }

  const parsedDate = parse(
    minimumTripDate,
    "dd/MM/yyyy",
    new Date(),
  );

  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  parsedDate.setHours(0, 0, 0, 0);

  return parsedDate;
}, [minimumTripDate]);

const isTripDateDisabled = (date: Date) => {
  // Preserve the existing normal itinerary rule.
  if (disablePastAndToday(date)) {
    return true;
  }

  // Normal Create Itinerary has no continuation minimum.
  if (!continuationMinimumDate) {
    return false;
  }

  const candidateDate = new Date(date);
  candidateDate.setHours(0, 0, 0, 0);

  return candidateDate < continuationMinimumDate;
};
const timeToMinutes = (value: string) => {
  const [hours, minutes] = String(value || "")
    .split(":")
    .map(Number);

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes)
  ) {
    return -1;
  }

  return hours * 60 + minutes;
};

const minutesToTime = (totalMinutes: number) => {
  const safeMinutes = Math.min(
    Math.max(totalMinutes, 0),
    23 * 60 + 59,
  );

  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(
    minutes,
  ).padStart(2, "0")}`;
};

const isContinuationStartDay =
  Boolean(minimumTripDate) &&
  tripStartDate === minimumTripDate;

const minimumAllowedContinuationStartTime =
  minimumTripStartTime
    ? minutesToTime(
        timeToMinutes(minimumTripStartTime) +
          minimumTripBreakMinutes,
      )
    : "";

// When Continue Planning starts on the same day as the
// previous itinerary ended, automatically keep the new
// start time after the previous departure time.
useEffect(() => {
  if (
    !isContinuationStartDay ||
    !minimumAllowedContinuationStartTime
  ) {
    return;
  }

  if (
    timeToMinutes(startTime) <
    timeToMinutes(
      minimumAllowedContinuationStartTime,
    )
  ) {
    setStartTime(
      minimumAllowedContinuationStartTime,
    );
  }
}, [
  isContinuationStartDay,
  minimumAllowedContinuationStartTime,
  startTime,
  setStartTime,
]);

const [visibleMonth, setVisibleMonth] = useState(() =>
  startOfMonth(today),
);
useEffect(() => {
  if (tripStartDate) {
    const selectedStartDate = parseDDMMYYYY(tripStartDate);

    if (selectedStartDate) {
      setVisibleMonth(
        startOfMonth(selectedStartDate),
      );
      return;
    }
  }

  if (continuationMinimumDate) {
    setVisibleMonth(
      startOfMonth(continuationMinimumDate),
    );
  }
}, [
  tripStartDate,
  continuationMinimumDate,
]);

const visibleFrom = format(startOfMonth(visibleMonth), "yyyy-MM-dd");
const visibleTo = format(endOfMonth(addMonths(visibleMonth, isMobile ? 0 : 1)), "yyyy-MM-dd");
const selectedFrom = tripStartDateObj ? format(tripStartDateObj, "yyyy-MM-dd") : "";
const selectedTo = tripEndDateObj ? format(tripEndDateObj, "yyyy-MM-dd") : "";
const visibleEventsQuery = useCalendarEvents({
  from: visibleFrom,
  to: visibleTo,
  locations: calendarLocationNames,
});
const selectedEventsQuery = useCalendarEvents({
  from: selectedFrom,
  to: selectedTo,
  locations: calendarLocationNames,
  enabled: Boolean(selectedFrom && selectedTo),
});
const visibleEvents = visibleEventsQuery.data?.events || [];
const eventsByTravelDate = useMemo(() => getEventsByTravelDate(visibleEvents), [visibleEvents]);
const eventsByActualStartDate = useMemo(() => getEventsByActualStartDate(visibleEvents), [visibleEvents]);

const vehicleOnlyTravellerTotals = useMemo(() => {
  const totals = (rooms || []).reduce(
    (acc, room) => {
      acc.adults += getSafeTravellerCount(room.adults, 0);
      acc.children += getSafeTravellerCount(room.children, 0);
      acc.infants += getSafeTravellerCount(room.infants, 0);
      return acc;
    },
    {
      adults: 0,
      children: 0,
      infants: 0,
    }
  );

  return {
    adults: Math.max(totals.adults, 1),
    children: totals.children,
    infants: totals.infants,
  };
}, [rooms]);

const handleVehicleOnlyTravellerChange = (
  field: "adults" | "children" | "infants",
  value: string
) => {
  const nextValue = getSafeTravellerCount(
    value,
    field === "adults" ? 1 : 0
  );

  const nextCounts = {
    ...vehicleOnlyTravellerTotals,
    [field]: nextValue,
  };

  setRooms(() => buildVehicleOnlyTravellerRooms(nextCounts));
};

  const hotelCategory: string[] = selectedHotelCategoryIds.map((id) => String(id));
  const handleHotelCategoryChange = (vals: string[]) => {
    const ids = (vals || [])
      .map((v) => Number(v))
      .filter((n) => !Number.isNaN(n));
    setSelectedHotelCategoryIds(ids);
  };

  // hotel facilities still local (no backend field yet)
  const hotelFacility: string[] = selectedHotelFacilityIds;

const handleHotelFacilityChange = (vals: string[]) => {
  setSelectedHotelFacilityIds(mapMultiValuesToStringIds(vals, hotelFacilityOptions));
};


const {
  agentOptions,
  locationOptions,
  departureLocationOptions,
  departureLocationLoading,
  departureLocationError,
  retryDepartureLocationOptions,
  hotelCategoryAutoOptions,
  hotelFacilityAutoOptions,
  nationalityOptions,
} = useItineraryPlanOptions({
  arrivalLocation,
  agents,
  locations,
  hotelCategoryOptions,
  hotelFacilityOptions,
  nationalities,
});
  useItineraryPlanDefaults({
    itineraryTypeSelect,
    setItineraryTypeSelect,
    itineraryTypes,
    arrivalType,
    departureType,
    setArrivalType,
    setDepartureType,
    travelTypes,
    entryTicketRequired,
    setEntryTicketRequired,
    entryTicketOptions,
    guideRequired,
    setGuideRequired,
    guideOptions,
    nationality,
    setNationality,
    nationalities,
    foodPreference,
    setFoodPreference,
    foodPreferences,
    budget,
    setBudget,
  });



  // DVI_LIVE_REQUIRED_FIELDS_20261129: show missing values immediately.
  // Select values of "0" (No/No Guide) are valid. Keep hotel-only UI unchanged.
  // DVI_REQUIRED_V4_PARTNER_MEAL_ROUTE_SPACING_20261129: show missing fields after a Partner is selected.
  const dviLivePartnerSelected = Boolean(agentId || pendingNewAgent || isVehicleAgent);
  const dviLiveMissingFields = (itineraryPreference === "hotel" || !dviLivePartnerSelected) ? "" : [
    !isAgentLocked && !isVehicleAgent && !agentId && !pendingNewAgent ? "agentId" : "",
    !String(arrivalLocation || "").trim() ? "arrivalLocation" : "",
    !String(departureLocation || "").trim() ? "departureLocation" : "",
    !String(tripStartDate || "").trim() ? "tripStartDate" : "",
    !String(tripEndDate || "").trim() ? "tripEndDate" : "",
    itineraryPreference !== "vehicle" && !(hotelCategory?.length || selectedHotelCategoryIds.length) ? "hotelCategory" : "",
    itineraryPreference !== "vehicle" && !String(mealPlanCode || "").trim() ? "mealPlanCode" : "",
    itineraryPreference !== "vehicle" && !String(foodPreference || "").trim() ? "foodPreference" : "",
    !String(entryTicketRequired || "").trim() ? "entryTicketRequired" : "",
    !String(guideRequired || "").trim() ? "guideRequired" : "",
    !String(nationality || "").trim() ? "nationality" : "",
    !String(itineraryTypeSelect || "").trim() ? "itineraryTypeSelect" : "",
    !String(arrivalType || "").trim() ? "arrivalType" : "",
    (budget === "" || !Number.isFinite(Number(budget)) || Number(budget) <= 0) ? "budget" : "",
    itineraryPreference !== "vehicle" && (!rooms.length || rooms.some((room) => Number(room.adults) < 1)) ? "rooms" : "",
  ].filter(Boolean).join(" ");
  const compactSmartBooking = pageMode === "smart-booking" && isCompactSmartBookingRole();
  return (
    <Card
      data-dvi-smart-compact-plan={compactSmartBooking ? "true" : undefined}
      data-dvi-live-missing-fields={dviLiveMissingFields}
      className="border border-[#efdef8] rounded-lg bg-white shadow-none"
    >
      {/* DVI_FLOATING_TRIP_DURATION_V3 */}
      {pageMode === "create-itinerary" && (
        <TripDurationBalloons
          arrivalDate={tripStartDate}
          departureDate={tripEndDate}
        />
      )}
      <CardHeader className="pb-0" />
<CardContent data-dvi-smart-compact-content={compactSmartBooking ? "true" : undefined} className="pt-4 pb-5 space-y-4">
  {defaultRouteOptions.length > 0 && (
    <div className="rounded-lg border border-[#f0d7ff] bg-[#fff7fd] p-3">
      <Label className="mb-2 block text-sm font-medium text-[#4a4260]">
        Suggested Route Options
      </Label>

      <div className="flex flex-wrap gap-2">
        {defaultRouteOptions.map((route, idx) => (
          <button
            key={`plan-route-${route.routeId || idx}`}
            type="button"
            onClick={() => onDefaultRouteSelect?.(route, idx)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeDefaultRouteIndex === idx
                ? "bg-pink-500 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            Route {idx + 1}
          </button>
        ))}
      </div>
    </div>
  )}

  {/* ROW 1: Itinerary Preference | Agent */}
<div data-dvi-smart-compact-mode-row={compactSmartBooking ? "true" : undefined} className="flex flex-col md:flex-row md:items-start gap-4">
  {compactSmartBooking && <div data-dvi-smart-rooms-slot ref={smartBookingRoomsRef} /> }
  {!isVehicleAgent && (
    <div data-dvi-smart-compact-mode-wrap={compactSmartBooking ? "true" : undefined}
      className={
        isAgentLocked
          ? "w-full md:w-[calc(50%-0.5rem)] md:flex-none bg-[#fef8ff] border border-[#e9d4ff] rounded-md p-3"
          : "flex-1 bg-[#fef8ff] border border-[#e9d4ff] rounded-md p-3"
      }
    >
      {compactSmartBooking ? <CompactSmartBookingModes value={itineraryPreference} onChange={setItineraryPreference} /> : (<ItineraryPreferenceControl
        value={itineraryPreference}
        onChange={setItineraryPreference}
        isVehicleAgent={isVehicleAgent}
      />)}
    </div>
  )}

{canUseAgentSelectionPopup && !isAgentLocked ? (
  <div
    className={`flex-1 ${
      validationErrors?.agentId
        ? "rounded-md border border-red-500 p-2"
        : ""
    }`}
    data-field="agentId"
  >
    <Label className="mb-1 block text-sm">{compactSmartBooking ? "Partner" : "Agent"} *
    </Label>

    {!selectedAgent ? (
      <div data-dvi-smart-compact-agent-row={compactSmartBooking ? "true" : undefined} className="space-y-2">
        {/* Existing Agent selector directly on Create Itinerary */}
        <AutoSuggestSelect
          mode="single"
          value={
            !pendingNewAgent && agentId
              ? String(agentId)
              : ""
          }
          onChange={(val) => {
            const nextAgentId =
              val
                ? Number(val as string)
                : null;

            /*
             * Selecting an existing Agent
             * cancels any temporary new
             * Agent selection.
             */
            setPendingNewAgent(null);
            setAgentId(nextAgentId);
          }}
         options={agentOptions}
          placeholder={compactSmartBooking ? "Select Existing Partner" : "Select Existing Agent"}
          openOnFocus={false}
        />

        {/* Add New Agent is now separate */}
        <Button
  type="button"
  size="sm"
  onClick={openNewAgentDialog}
  className="
    w-full
    bg-pink-500
    text-white
    hover:bg-pink-600
    sm:w-auto
  "
>+ Add New {compactSmartBooking ? "Partner" : "Agent"}</Button>
      </div>
    ) : (
      <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-slate-500">{compactSmartBooking ? "Partner Name" : "Agent Name"}</p>

            <p className="mt-1 text-sm font-semibold text-slate-800">
              {selectedAgent.name || "-"}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Email ID
            </p>

            <p className="mt-1 break-all text-sm text-slate-700">
              {selectedAgent.email || "-"}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Mobile Number
            </p>

            <p className="mt-1 text-sm text-slate-700">
              {selectedAgent.mobile || "-"}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={
              selectedAgent.isPending
                ? openNewAgentDialog
                : openExistingAgentDialog
            }
            className="bg-[#7c3aed] text-white hover:bg-[#6d28d9]"
          >{compactSmartBooking ? "Edit Partner" : (compactSmartBooking ? "Edit Partner" : "Edit Agent")}</Button>

          {selectedAgent.isPending ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDeletePendingAgent}
              className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Delete Agent
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openNewAgentDialog}
            >+ Add New {compactSmartBooking ? "Partner" : "Agent"}</Button>
          )}
        </div>
      </div>
    )}

    {validationErrors?.agentId && (
      <p className="mt-1 text-xs text-red-500">
        {compactSmartBooking && validationErrors.agentId === "Please select an Agent" ? "Please select a Partner" : validationErrors.agentId}
      </p>
    )}

   <Dialog
  open={isAgentDialogOpen}
  onOpenChange={(open) => {
    setIsAgentDialogOpen(open);

    if (!open) {
      setNewAgentErrors({});
    }
  }}
>
  <DialogContent className="sm:max-w-lg">
<DialogHeader>
  <DialogTitle>
    {agentDialogMode === "new"
      ? (compactSmartBooking ? "Add New Partner" : "Add New Agent")
      : "Edit Agent"}
  </DialogTitle>

  <DialogDescription>
    {agentDialogMode === "new"
      ? (compactSmartBooking ? "Enter the Partner details. The account will only be created when the itinerary is finally saved." : "Enter the Agent details. The account will only be created when the itinerary is finally saved.")
      : (compactSmartBooking ? "Select a different existing Partner for this itinerary." : "Select a different existing Agent for this itinerary.")}
  </DialogDescription>
</DialogHeader>

   {agentDialogMode === "select" ? (
  <div className="space-y-4 py-2">
    <div>
      <Label className="mb-2 block text-sm">{compactSmartBooking ? "Partner" : "Agent"} *
      </Label>

      <AutoSuggestSelect
        mode="single"
        value={
          !pendingNewAgent && agentId
            ? String(agentId)
            : ""
        }
        onChange={(val) => {
          const nextAgentId =
            val
              ? Number(val as string)
              : null;

          /*
           * Selecting another existing Agent
           * cancels any temporary new Agent.
           */
          setPendingNewAgent(null);
          setAgentId(nextAgentId);

          if (nextAgentId) {
            setIsAgentDialogOpen(false);
          }
        }}
        options={agentOptions}
        placeholder={compactSmartBooking ? "Select Existing Partner" : "Select Existing Agent"}
        openOnFocus={false}
      />
    </div>
  </div>
) : (
      <div className="space-y-4 py-2">
        <div>
          <Label
            htmlFor="new-agent-name"
            className="mb-1.5 block text-sm"
          >
            Name *
          </Label>

          <Input
            id="new-agent-name"
            value={
              newAgentDraft.name
            }
            onChange={(event) =>
              updateNewAgentDraft(
                "name",
                event.target.value,
              )
            }
            placeholder={compactSmartBooking ? "Enter Partner Name" : "Enter Agent Name"}
          />

          {newAgentErrors.name && (
            <p className="mt-1 text-xs text-red-500">
              {
                newAgentErrors.name
              }
            </p>
          )}
        </div>

        <div>
          <Label
            htmlFor="new-agent-company"
            className="mb-1.5 block text-sm"
          >
            Company Name *
          </Label>

          <Input
            id="new-agent-company"
            value={
              newAgentDraft.companyName
            }
            onChange={(event) =>
              updateNewAgentDraft(
                "companyName",
                event.target.value,
              )
            }
            placeholder="Enter Company Name"
          />

          {newAgentErrors.companyName && (
            <p className="mt-1 text-xs text-red-500">
              {
                newAgentErrors.companyName
              }
            </p>
          )}
        </div>

        <div>
          <Label
            htmlFor="new-agent-email"
            className="mb-1.5 block text-sm"
          >
            Email ID *
          </Label>

          <Input
            id="new-agent-email"
            type="email"
            value={
              newAgentDraft.email
            }
            onChange={(event) =>
              updateNewAgentDraft(
                "email",
                event.target.value,
              )
            }
            placeholder="Enter Email ID"
          />

          {newAgentErrors.email && (
            <p className="mt-1 text-xs text-red-500">
              {
                newAgentErrors.email
              }
            </p>
          )}
        </div>

        <div>
          <Label
            htmlFor="new-agent-mobile"
            className="mb-1.5 block text-sm"
          >
            Mobile Number *
          </Label>

          <Input
            id="new-agent-mobile"
            value={
              newAgentDraft.mobile
            }
            onChange={(event) =>
              updateNewAgentDraft(
                "mobile",
                event.target.value,
              )
            }
            placeholder="Enter Mobile Number"
          />

          {newAgentErrors.mobile && (
            <p className="mt-1 text-xs text-red-500">
              {
                newAgentErrors.mobile
              }
            </p>
          )}
        </div>

<DialogFooter className="gap-2 sm:gap-0">
  <Button
    type="button"
    variant="outline"
    onClick={() => {
      setNewAgentErrors({});
      setIsAgentDialogOpen(false);
    }}
  >
    Cancel
  </Button>

  <Button
    type="button"
    onClick={handleAddPendingAgent}
  >
    Add Agent
  </Button>
</DialogFooter>
      </div>
    )}
  </DialogContent>
</Dialog>
   </div>
) : !isAgentLocked ? (
  <div
    className={`flex-1 ${
      validationErrors?.agentId
        ? "rounded-md border border-red-500 p-2"
        : ""
    }`}
    data-field="agentId"
  >
    <Label className="mb-1 block text-sm">{compactSmartBooking ? "Partner" : "Agent"} *
    </Label>

    <AutoSuggestSelect
      mode="single"
      value={agentId ? String(agentId) : ""}
      onChange={(val) =>
        setAgentId(
          val ? Number(val as string) : null,
        )
      }
      options={agentOptions}
      placeholder={compactSmartBooking ? "Select Existing Partner" : "Select Agent"}
    />

    {validationErrors?.agentId && (
      <p className="mt-1 text-xs text-red-500">
        {compactSmartBooking && validationErrors.agentId === "Please select an Agent" ? "Please select a Partner" : validationErrors.agentId}
      </p>
    )}
  </div>
) : null}
        </div>

        {/* ROW 2: Arrival | Departure */}
        <div className="flex flex-col md:flex-row gap-4">
          <div
            className={`flex-1 ${
              validationErrors?.arrivalLocation
                ? "border border-red-500 rounded-md p-2"
                : ""
            }`}
            data-field="arrivalLocation"
          >
            <Label className="text-sm block mb-1">Arrival *</Label>
        <AutoSuggestSelect
  prioritizeTransportLocations
  mode="single"
  value={arrivalLocation}
  onChange={(val) => setArrivalLocation(val as string)}
  options={locationOptions}
  placeholder="Choose Location"
  noResultsMessage={LOCATION_NOT_AVAILABLE_MESSAGE}
/>
            {validationErrors?.arrivalLocation && (
              <p className="mt-1 text-xs text-red-500">
                {validationErrors.arrivalLocation}
              </p>
            )}
          </div>

          <div
            className={`flex-1 ${
              validationErrors?.departureLocation
                ? "border border-red-500 rounded-md p-2"
                : ""
            }`}
            data-field="departureLocation"
          >
            <Label className="text-sm block mb-1">Departure *</Label>
        <AutoSuggestSelect
  prioritizeTransportLocations
  mode="single"
  value={departureLocation}
  onChange={(val) => setDepartureLocation(val as string)}
  options={departureLocationOptions}
  completeDepartureDropdown
  placeholder="Choose Location"
  noResultsMessage={LOCATION_NOT_AVAILABLE_MESSAGE}
/>
<DepartureLocationLoadStatus loading={departureLocationLoading} error={departureLocationError} onRetry={retryDepartureLocationOptions} />
            {validationErrors?.departureLocation && (
              <p className="mt-1 text-xs text-red-500">
                {validationErrors.departureLocation}
              </p>
            )}
          </div>
        </div>

{/* ROW 3: Hotel Category | Trip Dates */}
<div className="flex flex-col md:flex-row gap-4">
  {itineraryPreference === "vehicle" && (
    <div className="hidden md:block flex-1 md:order-2" aria-hidden="true" />
  )}

  {itineraryPreference !== "vehicle" && (
    <div
      className={`flex-1 md:order-2 ${
        validationErrors?.hotelCategory
          ? "border border-red-500 rounded-md p-2"
          : ""
      }`}
      data-field="hotelCategory"
    >
      <Label className="text-[12px] block mb-1">
        Hotel Category (Maximum 4 Only)*
      </Label>

      {compactSmartBooking ? <CompactSmartBookingCategories value={hotelCategory} options={hotelCategoryAutoOptions} onChange={handleHotelCategoryChange} /> : (<AutoSuggestSelect
        mode="multi"
        value={hotelCategory}
        onChange={(vals) =>
          handleHotelCategoryChange(
            vals as string[],
          )
        }
        options={hotelCategoryAutoOptions}
        placeholder="Choose Category"
        maxSelected={4}
        showSelectedChipsInTrigger
      />)}

      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#746685]">
        <span>
          Select up to 4 hotel categories
        </span>

        <span
          className={
            hotelCategory.length >= 4
              ? "font-bold text-[#b42369]"
              : "font-semibold"
          }
        >
          {
            hotelCategory.length
          }
          /4 selected
        </span>
      </div>

      {validationErrors?.hotelCategory && (
        <p className="mt-1 text-xs text-red-500">
          {validationErrors.hotelCategory}
        </p>
      )}
    </div>
  )}

  <div className="flex-1 md:order-1" data-field="tripStartDate">
    <div
      className={
        validationErrors?.tripStartDate || validationErrors?.tripEndDate
          ? "border border-red-500 rounded-md p-2"
          : ""
      }
      data-field="tripEndDate"
    >
      <Label className="text-sm block mb-1">Trip Dates *</Label>
      <TripDatesRoot
   open={isTripDatesOpen}
   onOpenChange={handleTripDatesOpenChange}
>
  <TripDatesTrigger asChild>
    <Button
      variant="outline"
      className={`w-full justify-start h-9 text-left font-normal ${
        !tripStartDate && !tripEndDate ? "text-muted-foreground" : ""
      }`}
    >
      <CalendarIcon className="mr-2 h-4 w-4" />
      {tripStartDate ? (
        tripEndDate ? (
          `${tripStartDate} - ${tripEndDate}`
        ) : (
          `${tripStartDate} - Select end date`
        )
      ) : (
        "DD/MM/YYYY"
      )}
    </Button>
  </TripDatesTrigger>

<TripDatesContent {...(centeredCabsCalendar ? { overlayClassName: "z-[9998] bg-slate-950/50", className: "z-[9999] w-[calc(100vw-20px)] max-w-[660px] sm:max-w-[660px] max-h-[calc(100dvh-20px)] min-w-0 grid-cols-[minmax(0,1fr)] gap-0 overflow-x-hidden overflow-y-auto rounded-xl border border-[#e5d7f6] bg-white p-3 shadow-2xl" } : { "data-dvi-trip-dates": "true", side: "bottom" as const, align: "end" as const, sideOffset: 4, avoidCollisions: true, collisionPadding: 8, className: "z-[9999] w-auto max-w-[calc(100vw-1rem)] overflow-y-auto overflow-x-hidden p-0 bg-white border border-[#e5d7f6] rounded-xl shadow-xl" })}>
{centeredCabsCalendar && <DialogTitle className="sr-only">Select trip dates</DialogTitle>}
 {centeredCabsCalendar ? (
  <div className="border-b border-slate-100 px-2 pb-2 pt-2">
    <div className="pr-6 text-sm font-semibold text-[#44375f]">Select trip dates</div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2" aria-live="polite">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="rounded-full border border-[#e9d8fd] bg-[#fbf7ff] px-2.5 py-1 text-xs font-semibold text-[#7139b2]">Arrival: {tripStartDateObj ? format(tripStartDateObj, "dd/MM/yyyy") : "Select date"}</span>
        <span className="rounded-full border border-[#e9d8fd] bg-[#fbf7ff] px-2.5 py-1 text-xs font-semibold text-[#7139b2]">Departure: {tripEndDateObj ? format(tripEndDateObj, "dd/MM/yyyy") : "Select date"}</span>
      </div>
      <div className="ml-auto whitespace-nowrap rounded-md bg-[#f3e8ff] px-2.5 py-1 text-lg font-bold text-[#581c87] tabular-nums">{previewNoOfNights} {previewNoOfNights === 1 ? "Night" : "Nights"} | {tripStartDateObj ? previewNoOfDays : 0} {tripStartDateObj && previewNoOfDays === 1 ? "Day" : "Days"}</div>
    </div>
  </div>
) : (
<div className="dvi-trip-date-header border-b border-[#efe7fb] bg-white px-3 py-3">
  <div className="mb-2 text-sm font-medium text-[#4a4260]">
    {tripStartDateObj && !tripEndDateObj ? "Select departure date" : "Select trip dates"}
  </div>
  <div className="dvi-trip-date-summary" aria-live="polite" aria-atomic="true">
    <div>{previewNoOfNights} Night{previewNoOfNights !== 1 ? "s" : ""}</div>
    <div>{tripStartDateObj ? previewNoOfDays : 0} Day{!tripStartDateObj || previewNoOfDays !== 1 ? "s" : ""}</div>
  </div>
  <div className="mt-2 grid grid-cols-2 gap-2">
    <div className="min-w-0 rounded-lg border border-[#eadcff] bg-[#faf7ff] px-2 py-2">
      <div className="text-xs font-medium text-slate-600">Arrival Date</div>
      <div className="dvi-trip-date-value">{tripStartDateObj ? format(tripStartDateObj, "dd MMM yyyy") : previewArrivalDateLabel}</div>
    </div>
    <div className="min-w-0 rounded-lg border border-[#eadcff] bg-[#faf7ff] px-2 py-2">
      <div className="text-xs font-medium text-slate-600">Departure Date</div>
      <div className="dvi-trip-date-value">{previewRange?.to && previewDepartureDateLabel !== "Select end date" ? format(previewRange.to, "dd MMM yyyy") : previewDepartureDateLabel}</div>
    </div>
  </div>
</div>
)}

   <Calendar
  mode="range"
  numberOfMonths={isMobile ? 1 : 2}
  showOutsideDays={false}

  // Month and year can now be changed from dropdowns.
  captionLayout={centeredCabsCalendar ? "buttons" : "dropdown-buttons"}
  fromYear={today.getFullYear()}
  toYear={today.getFullYear() + 10}

   selected={previewRange}
   month={visibleMonth}
   onMonthChange={setVisibleMonth}
  onDayClick={(day) => {
  handleTripDayClick(
    day,
    isTripDateDisabled(day),
  );
}}
  onDayMouseEnter={(day) => {
  if (
    isTripDateDisabled(day) ||
    !tripStartDateObj ||
    tripEndDateObj ||
    !isSelectingDeparture
  ) {
    return;
  }

  setHoveredToDate(day);
}}
disabled={isTripDateDisabled}
hidden={
  continuationMinimumDate
    ? { before: continuationMinimumDate }
    : undefined
}
initialFocus
className="p-2"
   components={{
     DayContent: ({ date }) => (
       <FestivalDayContent
         date={date}
         events={eventsByTravelDate.get(format(date, "yyyy-MM-dd"))}
         actualEvents={eventsByActualStartDate.get(format(date, "yyyy-MM-dd"))}
       />
     ),
   }}
   classNames={{
    months:
      "flex flex-col sm:flex-row gap-3 space-y-0 sm:space-x-0",
month:
  "min-h-[300px] space-y-1",

    caption:
      "relative flex h-7 items-center justify-center",

    caption_dropdowns:
  "flex items-center justify-center gap-1",

vhidden: "sr-only",

caption_label:
  "relative z-[1] flex h-7 items-center rounded-md border border-[#e5d7f6] bg-white px-2 pr-6 text-xs font-medium text-[#4a4260] pointer-events-none",

    dropdown:
      "absolute inset-0 z-[2] h-full w-full cursor-pointer opacity-0",

    dropdown_month:
      "relative",

    dropdown_year:
      "relative",

    dropdown_icon:
      "pointer-events-none absolute right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#6b6680]",

    nav:
      "flex items-center space-x-1",

    nav_button:
      "h-6 w-6 border border-[#e5d7f6] bg-transparent p-0 opacity-70 hover:opacity-100",

    nav_button_previous:
      "absolute left-0",

    nav_button_next:
      "absolute right-0",

    table:
      "w-full border-collapse",

    head_row:
      "flex",

    head_cell:
      "w-8 rounded-md text-center text-[11px] font-normal text-muted-foreground",

    row:
      "mt-1 flex w-full",

    cell:
  `relative ${isMobile ? "h-9 w-9" : "h-9 w-11"} p-0 text-center text-xs [&:has([aria-selected].day-range-start)]:rounded-l-md [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20`,

day:
  `${isMobile ? "h-9 w-9" : "h-9 w-11"} p-0 text-xs font-semibold aria-selected:opacity-100`,
    day_today:
      "",

    day_range_middle:
      "dvi-trip-range-middle",

    day_hidden:
      "invisible",
    ...(centeredCabsCalendar ? {
      months: "flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-5 space-y-0 sm:space-x-0",
      month: "w-[252px] shrink-0 space-y-3",
      caption: "relative flex h-9 items-center justify-center",
      caption_label: "text-sm font-medium",
      table: "w-[252px] table-fixed border-collapse",
      head_row: "grid grid-cols-7",
      head_cell: "flex h-9 w-9 items-center justify-center text-xs text-slate-500",
      row: "mt-1 grid grid-cols-7",
      cell: "relative h-9 w-9 p-0 text-center text-sm",
      day: "h-9 w-9 rounded-md p-0 font-medium hover:bg-blue-100 aria-selected:opacity-100",
      day_range_start: "!rounded-md !bg-[#0b8ff6] !text-white",
      day_range_end: "!rounded-md !bg-[#0b8ff6] !text-white",
      day_selected: "!bg-[#0b8ff6] !text-white",
      day_range_middle: "!rounded-none !bg-[#DDEFFE] !text-[#075985]",
    } : {}),
   }}
 />
   <FestivalCalendarLegend
     events={visibleEvents}
     isLoading={visibleEventsQuery.isLoading}
     isError={visibleEventsQuery.isError}
   />
   <div className={centeredCabsCalendar ? "flex justify-start border-t border-slate-100 px-2 pt-2 pb-1" : "grid grid-cols-2 gap-2 border-t border-[#efe7fb] bg-white px-3 py-3"}>
     <Button type="button" variant="outline" className={centeredCabsCalendar ? "h-8 px-3 text-xs border-[#c4b5fd] text-[#5b21b6] hover:bg-[#f5f3ff]" : "h-10 min-w-0 border-[#c4b5fd] text-[#5b21b6] hover:bg-[#f5f3ff] hover:text-[#5b21b6]"} onClick={clearTripDates} disabled={!tripStartDate && !tripEndDate}>
       Clear Dates
     </Button>
     {!centeredCabsCalendar && <Button type="button" className="h-10 min-w-0 bg-[#075fbf] text-white hover:bg-[#064d9b]" onClick={confirmTripDates} disabled={!tripStartDateObj || !tripEndDateObj || tripEndDateObj < tripStartDateObj}>
       Confirm Dates
     </Button>}
   </div>
   </TripDatesContent>
</TripDatesRoot>

      {(validationErrors?.tripStartDate || validationErrors?.tripEndDate) && (
        <p className="mt-1 text-xs text-red-500">
          {validationErrors?.tripStartDate || validationErrors?.tripEndDate}
        </p>
      )}
      <TripFestivalWarnings events={selectedEventsQuery.data?.events || []} />

      </div>
  </div>
</div>

      {pageMode !== "smart-booking" && (
        <>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
  <div
    className={`md:col-span-5 ${
      validationErrors?.itineraryTypeSelect
        ? "border border-red-500 rounded-md p-2"
        : ""
    }`}
    data-field="itineraryTypeSelect"
  >
    <Label className="text-[12px] block mb-1">Itinerary Type *</Label>

    <Select
      value={itineraryTypeSelect}
      onValueChange={setItineraryTypeSelect}
    >
      <SelectTrigger className="h-9 border-[#e5d7f6]">
        <SelectValue placeholder="Customize" />
      </SelectTrigger>

      <SelectContent
        position="popper"
        side="bottom"
        align="start"
        className="max-h-56 overflow-y-auto"
      >
        {itineraryTypes.map((item) => (
          <SelectItem key={item.id} value={String(item.id)}>
            {item.label?.trim().toLowerCase() === "default"
              ? "Suggested Routes"
              : item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>

    {validationErrors?.itineraryTypeSelect && (
      <p className="mt-1 text-xs text-red-500">
        {validationErrors.itineraryTypeSelect}
      </p>
    )}
  </div>

 <div className="md:col-span-7 grid grid-cols-1 md:grid-cols-12 gap-3">
  <div className="md:col-span-6">
    <Label className="text-sm block mb-1">Start Time *</Label>
    <Popover open={isStartTimeOpen} onOpenChange={setIsStartTimeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-9 w-full justify-start border-[#e5d7f6] bg-white font-normal text-left"
        >
          <Clock3 className="mr-2 h-4 w-4 text-[#6b6680]" />
          {formatTime24As12(startTime)}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-0 border-0 bg-transparent shadow-none"
        align="start"
      >
        <TimePickerPopover
          value={formatTime24As12(startTime)}
         onSave={(newValue12) => {
  const { time, period } =
    time24To12(startTime);

  const [
    nextTime = time,
    nextPeriod = period,
  ] = newValue12.split(" ");

  const selectedTime = time12To24(
    nextTime,
    (nextPeriod as "AM" | "PM") || period,
  );

  if (
    isContinuationStartDay &&
    minimumAllowedContinuationStartTime &&
    timeToMinutes(selectedTime) <
      timeToMinutes(
        minimumAllowedContinuationStartTime,
      )
  ) {
    setStartTime(
      minimumAllowedContinuationStartTime,
    );
  } else {
    setStartTime(selectedTime);
  }

  setIsStartTimeOpen(false);
}}
          label="Start Time"
        />
      </PopoverContent>
    </Popover>
  </div>

  <div className="md:col-span-6">
    <Label className="text-sm block mb-1">End Time *</Label>
    <Popover open={isEndTimeOpen} onOpenChange={setIsEndTimeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-9 w-full justify-start border-[#e5d7f6] bg-white font-normal text-left"
        >
          <Clock3 className="mr-2 h-4 w-4 text-[#6b6680]" />
          {formatTime24As12(endTime)}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-0 border-0 bg-transparent shadow-none"
        align="start"
      >
        <TimePickerPopover
          value={formatTime24As12(endTime)}
          onSave={(newValue12) => {
            const { time, period } = time24To12(endTime);
            const [nextTime = time, nextPeriod = period] =
              newValue12.split(" ");
            setEndTime(
              time12To24(
                nextTime,
                (nextPeriod as "AM" | "PM") || period
              )
            );
            setIsEndTimeOpen(false);
          }}
          label="End Time"
        />
      </PopoverContent>
    </Popover>
  </div>
</div>
</div>

 {itineraryPreference === "vehicle" && (
  <div
    data-field="transportOvernightLocationName"
    className="space-y-2"
  >
    <Label htmlFor="transportOvernightLocationName">
      Guest Day 1 Overnight Location
    </Label>

    <Input
      id="transportOvernightLocationName"
      type="text"
      maxLength={255}
      value={transportOvernightLocationName}
      onChange={(event) =>
        setTransportOvernightLocationName(event.target.value)
      }
      placeholder="Enter actual hotel, accommodation or address"
    />

    <p className="text-xs text-muted-foreground">
      Location information only. No hotel booking or charges will be created.
    </p>
  </div>
)}

{requiresTransportEarlyArrivalPreference && hasTransportEarlyArrivalPrerequisites && (
    <div data-field="transportEarlyArrivalOption" className="-mt-2 mb-2">
      <Button
        type="button"
        variant="outline"
        className="h-auto w-full justify-between border-amber-300 bg-amber-50 px-3 py-2 text-left hover:bg-amber-100"
        onClick={openTransportEarlyArrivalDialog}
      >
        <span>
          <span className="block text-sm font-medium text-amber-950">
            Early-morning arrival preference
          </span>
          <span className="block text-xs text-amber-900">
          {transportEarlyArrivalOption === "HOTEL_REST"
  ? "Proceed to a hotel first"
  : transportEarlyArrivalOption === "AIRPORT_LOUNGE"
    ? "Rest at an airport lounge"
    : transportEarlyArrivalOption === "RESTAURANT_REST"
      ? "Take a break at a nearby restaurant"
      : transportEarlyArrivalOption === "OTHER_LOCATION"
        ? `Rest at ${transportEarlyArrivalLocationName || "another location"}`
        : transportEarlyArrivalOption === "REFRESHMENT_BEFORE_SIGHTSEEING"
          ? "Take a refreshment or waiting break"
          : `Choose how Day 1 should begin before ${TRANSPORT_EARLY_ARRIVAL_CUTOFF}`}
          </span>
          {transportEarlyArrivalOption === "HOTEL_REST" && (
            <span className="mt-1 block max-w-4xl text-xs text-amber-900">
              {TRANSPORT_EARLY_ARRIVAL_HOTEL_MESSAGE}
            </span>
          )}
        </span>
        <span className="text-xs font-medium text-purple-700">Change</span>
      </Button>
      {validationErrors?.transportEarlyArrivalOption && (
        <p className="mt-1 text-sm text-red-600">
          {validationErrors.transportEarlyArrivalOption}
        </p>
      )}
    </div>
  )}

  <Dialog
    open={isTransportEarlyArrivalDialogOpen}
    onOpenChange={setIsTransportEarlyArrivalDialogOpen}
  >
    <DialogContent data-field="transportEarlyArrivalOption" className="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Early-morning arrival preference</DialogTitle>
        <DialogDescription>
         Ask the guest: How would you like Day 1 to begin for an arrival before {TRANSPORT_EARLY_ARRIVAL_CUTOFF}?
        </DialogDescription>
      </DialogHeader>

<div className="grid gap-3 md:grid-cols-2">
  {([
    {
      value: "REFRESHMENT_BEFORE_SIGHTSEEING",
      label: "Refreshment Break",
      description: "Take a refreshment or waiting break before sightseeing.",
    },
    {
      value: "AIRPORT_LOUNGE",
      label: "Airport Lounge",
      description: "Rest at an airport lounge, subject to availability.",
    },
    {
      value: "HOTEL_REST",
      label: "Hotel Rest",
      description: "Early check-in must be confirmed; charges may apply.",
    },
    {
      value: "RESTAURANT_REST",
      label: "Nearby Restaurant",
      description: "Stop at a restaurant for refreshments and rest.",
    },
    {
      value: "OTHER_LOCATION",
      label: "Other Location",
      description: "Enter another preferred resting location.",
    },
  ] as const).map((choice) => (
    <button
      key={choice.value}
      type="button"
      aria-pressed={draftTransportEarlyArrivalOption === choice.value}
      onClick={() => {
        if (draftTransportEarlyArrivalOption !== choice.value) {
          setDraftTransportEarlyArrivalRestMinutes(
            choice.value === "HOTEL_REST" ? 180 : 60,
          );
        }

        setDraftTransportEarlyArrivalOption(choice.value);
        setTransportEarlyArrivalDialogError("");
      }}
      className={
        draftTransportEarlyArrivalOption === choice.value
          ? "rounded-lg border-2 border-purple-600 bg-white p-4 text-left"
          : "rounded-lg border bg-white p-4 text-left"
      }
    >
      <div className="font-medium">{choice.label}</div>
      <div className="mt-1 text-sm text-muted-foreground">
        {choice.description}
      </div>
    </button>
  ))}
</div>

{draftTransportEarlyArrivalOption ===
  "REFRESHMENT_BEFORE_SIGHTSEEING" && (
  <p className="text-xs text-muted-foreground">
    Existing refreshment preference retained for this itinerary.
  </p>
)}

      {draftTransportEarlyArrivalOption === "HOTEL_REST" && (
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label htmlFor="transport-early-arrival-hotel">Hotel name (optional)</Label>
            <Input
              id="transport-early-arrival-hotel"
              value={draftTransportEarlyArrivalHotelName}
              onChange={(event) => setDraftTransportEarlyArrivalHotelName(event.target.value)}
              placeholder="Enter hotel name"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              If provided, this helps identify the intended hotel. Leave blank
              if the guest will decide after reaching the arrival city.
            </p>
          </div>
          <div>
            <Label htmlFor="transport-early-arrival-rest">Rest duration (minutes)</Label>
            <Input
              id="transport-early-arrival-rest"
              type="number"
              min={30}
              max={720}
              value={draftTransportEarlyArrivalRestMinutes}
              onChange={(event) => setDraftTransportEarlyArrivalRestMinutes(Number(event.target.value || 0))}
            />
          </div>
        </div>
      )}

      {(
        draftTransportEarlyArrivalOption === "AIRPORT_LOUNGE" ||
        draftTransportEarlyArrivalOption === "RESTAURANT_REST" ||
        draftTransportEarlyArrivalOption === "OTHER_LOCATION"
      ) && (
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label htmlFor="transport-early-arrival-location">
              {draftTransportEarlyArrivalOption === "AIRPORT_LOUNGE"
                ? "Airport lounge name (optional)"
                : draftTransportEarlyArrivalOption === "RESTAURANT_REST"
                  ? "Restaurant name (optional)"
                  : "Preferred resting location (required)"}
            </Label>
            <Input
              id="transport-early-arrival-location"
              maxLength={255}
              value={draftTransportEarlyArrivalLocationName}
              onChange={(event) =>
                setDraftTransportEarlyArrivalLocationName(event.target.value)
              }
              placeholder="Enter location name"
            />
          </div>

          <div>
            <Label htmlFor="transport-early-arrival-new-rest">
              Rest duration (minutes)
            </Label>
            <Input
              id="transport-early-arrival-new-rest"
              type="number"
              min={30}
              max={720}
              value={draftTransportEarlyArrivalRestMinutes}
              onChange={(event) =>
                setDraftTransportEarlyArrivalRestMinutes(
                  Number(event.target.value || 0),
                )
              }
            />
          </div>
        </div>
      )}

      {draftTransportEarlyArrivalOption === "HOTEL_REST" && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {TRANSPORT_EARLY_ARRIVAL_HOTEL_MESSAGE}
        </p>
      )}
      {transportEarlyArrivalDialogError && (
        <p className="text-sm text-red-600">
          {transportEarlyArrivalDialogError}
        </p>
      )}

      <DialogFooter>
        <Button
          type="button"
          onClick={handleConfirmTransportEarlyArrival}
          disabled={!draftTransportEarlyArrivalOption}
        >
          Use this preference
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

        

        {/* ROW 5 */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div
            className={validationErrors?.arrivalType ? "border border-red-500 rounded-md p-2" : ""}
            data-field="arrivalType"
          >
            <Label className="text-sm block mb-1">Arrival Type *</Label>
            <Select value={arrivalType} onValueChange={setArrivalType}>
              <SelectTrigger className="h-9 border-[#e5d7f6]">
                <SelectValue placeholder="By Flight" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                side="bottom"
                align="start"
                className="max-h-56 overflow-y-auto"
              >
                {travelTypes.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {validationErrors?.arrivalType && (
              <p className="mt-1 text-xs text-red-500">{validationErrors.arrivalType}</p>
            )}
          </div>

          <div>
            <Label className="text-sm block mb-1">Number of Nights</Label>
            <Input type="number" value={tripStartDateObj ? previewNoOfNights : 0} readOnly className="h-9 border-[#e5d7f6]" />
          </div>

          <div>
            <Label className="text-sm block mb-1">Number of Days</Label>
            <Input type="number"value={tripStartDateObj ? previewNoOfDays : 1} readOnly className="h-9 border-[#e5d7f6]" />
          </div>

          <div
            className={validationErrors?.budget ? "border border-red-500 rounded-md p-2" : ""}
            data-field="budget"
          >
            <Label className="text-sm block mb-1">Budget *</Label>
            <Input
              type="number"
              className="h-9 border-[#e5d7f6]"
              value={budget === "" ? "" : budget}
              onChange={(e) =>
                setBudget(e.target.value === "" ? "" : Number(e.target.value) || 0)
              }
            />
            {validationErrors?.budget && (
              <p className="mt-1 text-xs text-red-500">{validationErrors.budget}</p>
            )}
          </div>

          <div
            className={
              validationErrors?.entryTicketRequired ? "border border-red-500 rounded-md p-2" : ""
            }
            data-field="entryTicketRequired"
          >
            <Label className="text-sm block mb-1">Entry Ticket Required? *</Label>
            <Select value={entryTicketRequired} onValueChange={setEntryTicketRequired}>
              <SelectTrigger className="h-9 border-[#e5d7f6]">
                <SelectValue placeholder="No" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                side="bottom"
                align="start"
                className="max-h-56 overflow-y-auto"
              >
                {entryTicketOptions.map((item) => (
                  <SelectItem key={item.id} value={String(item.id)}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {validationErrors?.entryTicketRequired && (
              <p className="mt-1 text-xs text-red-500">{validationErrors.entryTicketRequired}</p>
            )}
          </div>
        </div>

      {/* ROOMS */}
  <div data-field="rooms">
  <RoomsBlock
  itineraryPreference={itineraryPreference}
  rooms={rooms}
  setRooms={setRooms}
  addRoom={addRoom}
  removeRoom={removeRoom}
  defaultRoomTemplate={defaultRoomTemplate}
  setDefaultRoomTemplate={setDefaultRoomTemplate}
/>
  </div>

{/* ROW 6 */}
<div
  className={`grid grid-cols-1 gap-3 ${
    itineraryPreference === "vehicle" ? "md:grid-cols-2" : "md:grid-cols-4"
  }`}
>
     <div
  className={validationErrors?.guideRequired ? "border border-red-500 rounded-md p-2" : ""}
  data-field="guideRequired"
>
  <Label className="text-sm block mb-1">Guide Requirement *</Label>
  <Select value={guideRequired} onValueChange={setGuideRequired}>
    <SelectTrigger className="h-9 border-[#e5d7f6]">
      <SelectValue placeholder="No Guide" />
    </SelectTrigger>
    <SelectContent
      position="popper"
      side="bottom"
      align="start"
      className="max-h-56 overflow-y-auto"
    >
      <SelectItem value="0">No Guide</SelectItem>
      <SelectItem value="1">Whole Itinerary</SelectItem>
      <SelectItem value="2">Day Wise</SelectItem>
    </SelectContent>
  </Select>
  {validationErrors?.guideRequired && (
    <p className="mt-1 text-xs text-red-500">{validationErrors.guideRequired}</p>
  )}
</div>

          <div
            className={validationErrors?.nationality ? "border border-red-500 rounded-md p-2" : ""}
            data-field="nationality"
          >
            <Label className="text-sm block mb-1">Nationality *</Label>
            <AutoSuggestSelect
              mode="single"
              value={nationality}
              onChange={(val) => setNationality(val as string)}
              options={nationalityOptions}
              placeholder="India"
            />
            {validationErrors?.nationality && (
              <p className="mt-1 text-xs text-red-500">{validationErrors.nationality}</p>
            )}
          </div>

         {itineraryPreference !== "vehicle" && (
  <div
    className={
      validationErrors?.foodPreference ? "border border-red-500 rounded-md p-2" : ""
    }
    data-field="foodPreference"
  >
    <Label className="text-sm block mb-1">Food Preferences *</Label>
    <Select value={foodPreference} onValueChange={setFoodPreference}>
      <SelectTrigger className="h-9 border-[#e5d7f6]">
        <SelectValue placeholder="Vegetarian" />
      </SelectTrigger>
      <SelectContent
        position="popper"
        side="bottom"
        align="start"
        className="max-h-56 overflow-y-auto"
      >
        {foodPreferences.map((item) => (
          <SelectItem key={item.id} value={String(item.id)}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
    {validationErrors?.foodPreference && (
      <p className="mt-1 text-xs text-red-500">{validationErrors.foodPreference}</p>
    )}
  </div>
)}

  {itineraryPreference !== "vehicle" && (
  <div data-field="mealPlanCode">
    <Label className="text-sm block mb-1">Meal Plan</Label>
    <Select value={mealPlanCode} onValueChange={setMealPlanCode}>
      <SelectTrigger className="h-9 border-[#e5d7f6]">
        <SelectValue placeholder="Select Meal Plan" />
      </SelectTrigger>
      <SelectContent
        position="popper"
        side="bottom"
        align="start"
        className="max-h-56 overflow-y-auto"
      >
        {mealPlanOptions.map((item) => (
          <SelectItem key={item.code} value={item.code}>
            {getMealPlanLabel(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
)}
        </div>

        {/* ROW 7 */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <Label className="text-sm block mb-1">Special Instructions</Label>
            <Textarea
  rows={2}
  placeholder="Enter the Special Instruction"
  className="min-h-[52px] resize-y border-[#e5d7f6]"
  value={specialInstructions}
  onChange={(e) => setSpecialInstructions(e.target.value)}
/>
          </div>
        </div>

        {itineraryPreference === "vehicle" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label className="text-sm block mb-1">
                No. of Adults <span className="text-red-500">*</span>
              </Label>
              <Input
                type="number"
                min={1}
                className="h-9 border-[#e5d7f6]"
                value={vehicleOnlyTravellerTotals.adults}
                onChange={(e) =>
                  handleVehicleOnlyTravellerChange("adults", e.target.value)
                }
              />
            </div>

            <div>
              <Label className="text-sm block mb-1">
                No. of Children <span className="text-red-500">*</span>
              </Label>
              <Input
                type="number"
                min={0}
                className="h-9 border-[#e5d7f6]"
                value={vehicleOnlyTravellerTotals.children}
                onChange={(e) =>
                  handleVehicleOnlyTravellerChange("children", e.target.value)
                }
              />
            </div>

            <div>
              <Label className="text-sm block mb-1">
                No. of Infants <span className="text-red-500">*</span>
              </Label>
              <Input
                type="number"
                min={0}
                className="h-9 border-[#e5d7f6]"
                value={vehicleOnlyTravellerTotals.infants}
                onChange={(e) =>
                  handleVehicleOnlyTravellerChange("infants", e.target.value)
                }
              />
            </div>
          </div>
        )}
        </>
      )}
      </CardContent>
    </Card>
  );
};
