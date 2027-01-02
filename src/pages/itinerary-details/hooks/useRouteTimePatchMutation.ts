import type { TransportEarlyArrivalOption } from "../../CreateItinerary/helpers/transportEarlyArrival";
import { useCallback, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";
import type {
  ItineraryDetailsResponse,
  ItineraryHotelDetailsResponse,
} from "../itinerary-details.types";

export type RouteTimeChangeType = "ROUTE_START" | "ROUTE_END" | "FINAL_DAY_DEPARTURE";

export interface RouteTimePatchOptions {
  previousDayBillingDecisionProvided?: boolean;
  previousDayBillingConfirmed?: boolean;
  transportEarlyArrivalOption?: TransportEarlyArrivalOption | null;
  transportEarlyArrivalHotelName?: string | null;
  transportEarlyArrivalLocationName?: string | null;
  transportEarlyArrivalRestMinutes?: number | null;
  changeType?: RouteTimeChangeType;
}
export interface RouteTimePatchMutationProps {
  quoteId: string | null;
  hotelDetails: ItineraryHotelDetailsResponse | null;
  setIsApplyingRouteTimeUpdate: Dispatch<SetStateAction<boolean>>;
  getRouteTimeUpdateEstimateMs: (dayNumber: number) => number;
  setRouteTimeEstimatedMs: Dispatch<SetStateAction<number>>;
  setRouteProgressTitle: Dispatch<SetStateAction<string>>;
  setRouteProgressHistory: Dispatch<SetStateAction<string[]>>;
  startRouteTimeProgress: (estimateMs: number) => void;
  stopRouteTimeProgress: () => void;
  pushRouteProgressStage: (stage: string, detail?: string) => void;
  setItinerary: Dispatch<SetStateAction<ItineraryDetailsResponse | null>>;
  setHotelDetails: Dispatch<SetStateAction<ItineraryHotelDetailsResponse | null>>;
  setRouteTimeProgressPercent: Dispatch<SetStateAction<number>>;
  setPendingScrollDayNumber: Dispatch<SetStateAction<number | null>>;
  setRouteRestrictionError?: Dispatch<SetStateAction<string | null>>;
}

export function useRouteTimePatchMutation({
  quoteId,
  hotelDetails,
  setIsApplyingRouteTimeUpdate,
  getRouteTimeUpdateEstimateMs,
  setRouteTimeEstimatedMs,
  setRouteProgressTitle,
  setRouteProgressHistory,
  startRouteTimeProgress,
  stopRouteTimeProgress,
  pushRouteProgressStage,
  setItinerary,
  setHotelDetails,
  setRouteTimeProgressPercent,
  setPendingScrollDayNumber,
  setRouteRestrictionError,
}: RouteTimePatchMutationProps) {
  return useCallback(async (
    planId: number,
    routeId: number,
    dayNumber: number,
    startTimeHms: string,
    endTimeHms: string,
    options?: RouteTimePatchOptions,
  ) => {
    // Final departure has its own reporting and pickup adjustment rules.
    if (options?.changeType !== "FINAL_DAY_DEPARTURE") {
      const toSeconds = (value: string): number => {
        const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());

        if (!match) return NaN;

        const hours = Number(match[1]);
        const minutes = Number(match[2]);
        const seconds = Number(match[3] ?? 0);

        if (hours > 23 || minutes > 59 || seconds > 59) {
          return NaN;
        }

        return hours * 3600 + minutes * 60 + seconds;
      };

      const start = toSeconds(startTimeHms);
      const end = toSeconds(endTimeHms);

      if (!Number.isFinite(start) || !Number.isFinite(end)) {
        toast.error("Please select valid day timings.");
        return;
      }

      if (end <= start) {
        toast.error("Day End Time must be later than Day Start Time.");
        return;
      }
    }

    setIsApplyingRouteTimeUpdate(true);
    const estimatedMs = getRouteTimeUpdateEstimateMs(dayNumber);
    setRouteTimeEstimatedMs(estimatedMs);
    setRouteProgressTitle(`Updating Day ${dayNumber} timings`);
    setRouteProgressHistory([]);
    startRouteTimeProgress(estimatedMs);
    const isDepartureEdit = options?.changeType === "FINAL_DAY_DEPARTURE";
    pushRouteProgressStage(
      isDepartureEdit ? `Saving Day ${dayNumber} departure time` : `Saving Day ${dayNumber} start/end time`,
      isDepartureEdit
        ? `Updating departure to ${endTimeHms.slice(0, 5)} and recalculating pickup, reporting time and sightseeing.`
        : `Updating Day ${dayNumber} timing window to ${startTimeHms.slice(0, 5)} - ${endTimeHms.slice(0, 5)} and triggering itinerary rebuild.`,
    );

    try {
      const previousHotelDetails = hotelDetails;
      const updateResult = await ItineraryService.updateRouteTimes(
        planId,
        routeId,
        startTimeHms,
        endTimeHms,
        options,
      );
      pushRouteProgressStage(
        `Reloading updated Day ${dayNumber} itinerary`,
        "Fetching the rebuilt day timeline after the new timing window was saved.",
      );

      if (quoteId) {
        const detailsRes = await ItineraryService.getDetails(quoteId);
        const nextItinerary = detailsRes as ItineraryDetailsResponse;
        setItinerary({
          ...nextItinerary,
          vehicles: nextItinerary.vehicles,
          costBreakdown: nextItinerary.costBreakdown,
          overallCost: nextItinerary.overallCost,
        });
        setHotelDetails(previousHotelDetails);
        pushRouteProgressStage(
          `Applying refreshed Day ${dayNumber} timeline`,
          "Refreshing the page with the latest timings, route rows, and updated totals.",
        );
      }

      setRouteTimeProgressPercent(100);
      setPendingScrollDayNumber(dayNumber);

      if (updateResult?.finalDayDeparture?.pickupAdjusted) {
        toast.success(`Day ${dayNumber} times updated; pickup moved earlier.`);
      } else if (updateResult?.finalDayDeparture?.autoExpanded) {
        toast.success(
          "Final-day departure moved to 11:00 PM and the itinerary was rebuilt",
        );
      } else {
        toast.success(`Day ${dayNumber} times updated`);
      }
    } catch (error) {
      console.error("Failed to update route times", error);
      const message = error instanceof Error ? error.message : String(error || "");
      if (message.includes("unavailable for the selected vehicle because")) {
        setRouteRestrictionError?.(message);
      } else {
        toast.error(message || "Failed to update route times");
      }
    } finally {
      stopRouteTimeProgress();
      setIsApplyingRouteTimeUpdate(false);
    }
  }, [
    getRouteTimeUpdateEstimateMs,
    hotelDetails,
    pushRouteProgressStage,
    quoteId,
    setHotelDetails,
    setIsApplyingRouteTimeUpdate,
    setItinerary,
    setPendingScrollDayNumber,
    setRouteProgressHistory,
    setRouteProgressTitle,
    setRouteTimeEstimatedMs,
    setRouteTimeProgressPercent,
    setRouteRestrictionError,
    startRouteTimeProgress,
    stopRouteTimeProgress,
  ]);
}

export default useRouteTimePatchMutation;
