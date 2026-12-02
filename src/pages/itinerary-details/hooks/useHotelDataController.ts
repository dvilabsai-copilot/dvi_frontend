import { useCallback, useLayoutEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { ItineraryService } from "@/services/itinerary";
import { toast } from "sonner";
import type {
  ItineraryDetailsResponse,
  ItineraryHotelDetailsResponse,
  HotelAvailabilityChangeSummary,
} from "../itinerary-details.types";

interface HotelDataControllerOptions {
  quoteId: string | null;
  activeHotelGroupType: number | null;
  isRebuildingHotels: boolean;
  setActiveHotelGroupType: Dispatch<SetStateAction<number | null>>;
  setHotelDetails: Dispatch<SetStateAction<ItineraryHotelDetailsResponse | null>>;
  setIsRebuildingHotels: Dispatch<SetStateAction<boolean>>;
  setItinerary: Dispatch<SetStateAction<ItineraryDetailsResponse | null>>;
  setLoadingHotels: Dispatch<SetStateAction<boolean>>;
  cacheRouteHotelDetails: (quoteId: string, details: ItineraryHotelDetailsResponse | null) => void;
  fetchCompleteHotelDetails: (quoteId: string) => Promise<ItineraryHotelDetailsResponse>;
  loadHotelDetailsForItinerary: (
    quoteId: string,
    itinerary: ItineraryDetailsResponse,
  ) => Promise<ItineraryHotelDetailsResponse | null>;
}

type HotelAvailabilityCheckResult = {
  changeSummary: HotelAvailabilityChangeSummary | null;
  ratesUnchanged: boolean;
};

type HotelResponseRow = ItineraryHotelDetailsResponse["hotels"][number] & {
  routeId?: number;
  routeIds?: number[];
  itinerary_route_id?: number;
  itineraryRouteDate?: string;
  itinerary_route_date?: string;
  checkInDate?: string;
  date?: string;
};

type HotelAvailabilityRoute = {
  routeId?: number;
  date?: string;
  dayNumber?: number;
  destination?: string;
};

type HotelAvailabilitySnapshot = {
  stayRoutes?: HotelAvailabilityRoute[];
  sharedHotelInventory?: HotelResponseRow[];
};

/**
 * Keep one top-level row for every hotel stay route. Supplier responses may
 * represent a continuous stay as one row with routeIds=[first,last], while
 * the hotel table is route-oriented. Without these anchors the final night
 * can disappear even though it exists in sharedHotelInventory.
 */
const ensureHotelRowsCoverStayRoutes = (
  details: ItineraryHotelDetailsResponse,
): ItineraryHotelDetailsResponse => {
  const availability = details.hotelAvailability as unknown as HotelAvailabilitySnapshot | null | undefined;
  const stayRoutes = Array.isArray(availability?.stayRoutes) ? availability.stayRoutes : [];
  if (stayRoutes.length === 0) return details;

  const rows = Array.isArray(details.hotels) ? [...details.hotels] as HotelResponseRow[] : [];
  let rowsChanged = false;
  const inventory = Array.isArray(availability?.sharedHotelInventory)
    ? availability.sharedHotelInventory as HotelResponseRow[]
    : [];
  const routeOf = (row: HotelResponseRow): number => Number(
    row.itineraryRouteId || row.routeId || row.itinerary_route_id || 0,
  );
  const routeIdsOf = (row: HotelResponseRow): number[] => Array.from(new Set([
    routeOf(row),
    ...(Array.isArray(row.routeIds) ? row.routeIds.map(Number) : []),
    ...(() => {
      const rawSnapshot = (row as any).selectedPriceSnapshot || (row as any).selected_price_snapshot;
      if (!rawSnapshot) return [];
      try {
        const snapshot = typeof rawSnapshot === 'string' ? JSON.parse(rawSnapshot) : rawSnapshot;
        return Array.isArray(snapshot?.removedRouteIds) ? snapshot.removedRouteIds.map(Number) : [];
      } catch {
        return [];
      }
    })(),
  ].filter((id) => id > 0)));
  const dateOf = (row: HotelResponseRow): string => String(
    row.date || row.checkInDate || row.itineraryRouteDate || row.itinerary_route_date || '',
  ).slice(0, 10);
  const isMissingHotelName = (value: unknown): boolean => {
    const normalized = String(value || '').trim().toLowerCase();
    return !normalized || normalized === '-' || normalized === '--' || normalized === 'no hotel available';
  };
  const isUserRemoved = (row: HotelResponseRow): boolean =>
    String((row as any).selectionOrigin || (row as any).selection_origin || '').trim().toUpperCase() === 'USER_REMOVED';

  // A persisted placeholder can already occupy the route bucket with a room
  // type but no hotel identity. Prefer the current shared inventory row for
  // that route (and, when possible, the same room type) so a successful
  // availability response is actually visible in the pane. Never replace a
  // row that already has a hotel name; that protects selected/offline rows.
  // A USER_REMOVED row is an intentional empty stay and must remain empty.
  rows.forEach((row, index) => {
    if (isUserRemoved(row) || !isMissingHotelName(row.hotelName)) return;
    const routeIds = routeIdsOf(row);
    if (routeIds.length === 0) return;
    const rowRoomType = String((row as any).roomType || (row as any).roomTypeName || '').trim().toLowerCase();
    const candidates = inventory.filter((candidate) =>
      routeIds.some((routeId) => routeIdsOf(candidate).includes(routeId)) &&
      !isMissingHotelName(candidate.hotelName),
    );
    if (candidates.length === 0) return;
    const roomMatch = rowRoomType
      ? candidates.find((candidate) => String((candidate as any).roomType || (candidate as any).roomTypeName || '').trim().toLowerCase() === rowRoomType)
      : undefined;
    const source = roomMatch || candidates[0];
    rows[index] = {
      ...source,
      ...row,
      hotelName: source.hotelName,
      hotelId: row.hotelId || source.hotelId,
      canonicalHotelId: (row as any).canonicalHotelId || (source as any).canonicalHotelId,
      hotelCode: row.hotelCode || source.hotelCode,
      provider: row.provider || source.provider,
      rateOptions: (row as any).rateOptions?.length ? (row as any).rateOptions : (source as any).rateOptions,
    } as HotelResponseRow;
    rowsChanged = true;
  });

  stayRoutes.forEach((route) => {
    const routeId = Number(route.routeId || 0);
    const date = String(route.date || '').slice(0, 10);
    if (!routeId || !date || rows.some((row) => routeIdsOf(row).includes(routeId) && (isUserRemoved(row) || dateOf(row) === date))) return;

    const source = inventory.find((row) => routeIdsOf(row).includes(routeId)) || {} as HotelResponseRow;
    rows.push({
      ...source,
      itineraryRouteId: routeId,
      routeId,
      routeIds: [routeId],
      date,
      checkInDate: date,
      day: `Day ${Number(route.dayNumber || 0)} | ${date}`,
      dayNumber: Number(route.dayNumber || 0),
      destination: String(route.destination || source.destination || '').trim(),
      // This is a route display anchor, not a new selection. Preserve all
      // supplier/rate fields from the source but never copy its selection.
      isSelected: false,
      selectionId: undefined,
      selectionOrigin: undefined,
    } as HotelResponseRow);
    rowsChanged = true;
  });

  return !rowsChanged
    ? details
    : { ...details, hotels: rows as ItineraryHotelDetailsResponse["hotels"] };
};

/** Owns hotel/vehicle refresh and hotel rebuild mutations used by the itinerary page. */
export const useHotelDataController = ({
  quoteId,
  activeHotelGroupType,
  isRebuildingHotels,
  setActiveHotelGroupType,
  setHotelDetails,
  setIsRebuildingHotels,
  setItinerary,
  setLoadingHotels,
  cacheRouteHotelDetails,
  fetchCompleteHotelDetails,
}: HotelDataControllerOptions) => {
  const readSequence = useRef(0);
  const scopeSequence = useRef(0);
  const currentQuoteId = useRef(quoteId);
  const loadingOwner = useRef<symbol | null>(null);
  const rebuildOwner = useRef<symbol | null>(null);

  const invalidateHotelReads = useCallback(() => { readSequence.current += 1; }, []);
  useLayoutEffect(() => () => {
    scopeSequence.current += 1;
    invalidateHotelReads();
  }, [quoteId, activeHotelGroupType, invalidateHotelReads]);
  useLayoutEffect(() => () => {
    loadingOwner.current = null;
    rebuildOwner.current = null;
  }, [quoteId]);
  useLayoutEffect(() => {
    currentQuoteId.current = quoteId;
    return () => { currentQuoteId.current = null; };
  }, [quoteId]);

  const captureHotelScope = useCallback(() => {
    const scope = scopeSequence.current;
    return () => scope === scopeSequence.current;
  }, []);
  const captureHotelRead = useCallback(() => {
    const read = readSequence.current;
    return () => read === readSequence.current;
  }, []);
  const beginHotelRead = useCallback(() => {
    invalidateHotelReads();
    return captureHotelRead();
  }, [captureHotelRead, invalidateHotelReads]);

  const startHotelLoading = useCallback(() => {
    const owner = Symbol();
    loadingOwner.current = owner;
    setLoadingHotels(true);
    return () => {
      if (loadingOwner.current !== owner) return;
      loadingOwner.current = null;
      setLoadingHotels(false);
    };
  }, [setLoadingHotels]);
  const startRebuild = useCallback(() => {
    const owner = Symbol();
    rebuildOwner.current = owner;
    setIsRebuildingHotels(true);
    return () => {
      if (rebuildOwner.current !== owner) return;
      rebuildOwner.current = null;
      setIsRebuildingHotels(false);
    };
  }, [setIsRebuildingHotels]);

  const refreshHotelData = useCallback(async () => {
    if (!quoteId || quoteId !== currentQuoteId.current) return null;
    const isCurrent = beginHotelRead();
    const finishLoading = startHotelLoading();

    try {
      // This is a read-after-write refresh used by room-category and voucher
      // mutations. Availability is a separate mutation that searches and
      // persists supplier snapshots; calling it here can overwrite the room
      // category that the user has just confirmed.
      const [hotelRes, itineraryRes] = await Promise.all([
        fetchCompleteHotelDetails(quoteId),
        ItineraryService.getDetails(quoteId),
      ]);
      if (!isCurrent()) return null;
      setHotelDetails(hotelRes);
      cacheRouteHotelDetails(quoteId, hotelRes);
      setItinerary(itineraryRes as ItineraryDetailsResponse);
      return hotelRes;
    } catch (error) {
      console.error("❌ [ItineraryDetails] Failed to refresh hotel data", error);
      return null;
    } finally {
      finishLoading();
    }
  }, [beginHotelRead, cacheRouteHotelDetails, fetchCompleteHotelDetails, quoteId, setHotelDetails, setItinerary, startHotelLoading]);

  const refreshVehicleData = useCallback(async () => {
    if (!quoteId) return;

  try {
      const detailsRes = await ItineraryService.getDetails(quoteId);
      const vehiclePayload = detailsRes as {
        vehicles?: Array<{
          vehicleTypeName?: string;
          vendorEligibleId?: number;
          dayWisePricing?: Array<{ totalKms?: number }>;
          totalAmount?: number;
        }>;
      };
      console.log("[REFRESH_VEHICLE_DATA_RESULT]", {
        vehicleCount: Array.isArray(vehiclePayload.vehicles) ? vehiclePayload.vehicles.length : 0,
        vehicles: (vehiclePayload.vehicles || []).map((vehicle) => ({
          vehicleTypeName: vehicle.vehicleTypeName,
          vendorEligibleId: vehicle.vendorEligibleId,
          totals: vehicle.dayWisePricing?.map((day) => day.totalKms),
          totalAmount: vehicle.totalAmount,
        })),
      });
      setItinerary(detailsRes as ItineraryDetailsResponse);
    } catch (error) {
      console.error("Failed to refresh vehicle data", error);
    }
  }, [quoteId, setItinerary]);

  const handleHotelGroupTypeChange = useCallback((groupType: number) => {
    console.log("Hotel group type changed locally to:", groupType);
    setActiveHotelGroupType(groupType);
  }, [setActiveHotelGroupType]);

  const refreshSelectedHotelRates = useCallback(async (payload: {
    routeId: number;
    provider: string;
    hotelCode: string;
    groupType?: number;
  }) => {
    if (!quoteId) return null;
    const isCurrent = beginHotelRead();
    const result = await ItineraryService.refreshSelectedHotelRates(quoteId, payload);
    if (!isCurrent()) return null;
    // The mutation response contains refreshed rows, but the page also reads
    // authoritative totals and selected identities from hotelTabs and
    // hotelSelectionState. Reload the complete persisted response after the
    // write so every dependent view changes in the same React render.
    const refreshedDetails = await fetchCompleteHotelDetails(quoteId);
    if (!isCurrent()) return null;
    setHotelDetails(refreshedDetails);
    cacheRouteHotelDetails(quoteId, refreshedDetails);
const resultRecord =
  result && typeof result === "object"
    ? (result as Record<string, unknown>)
    : {};

const requestedProvider = String(payload.provider || "")
  .trim()
  .toLowerCase()
  .replace(/^vsr$/, "tbo");

const requestedHotelCode = String(payload.hotelCode || "").trim();

const responseHotels = Array.isArray(resultRecord.hotels)
  ? resultRecord.hotels
  : [];

const matchingHotels = responseHotels.filter((item: unknown) => {
  if (!item || typeof item !== "object") return false;

  const hotel = item as Record<string, unknown>;

  const provider = String(hotel.provider || "")
    .trim()
    .toLowerCase()
    .replace(/^vsr$/, "tbo");

  const hotelCode = String(
    hotel.providerHotelCode || hotel.hotelCode || ""
  ).trim();
  const canonicalHotelId = String(hotel.canonicalHotelId || hotel.hotelId || "").trim();

  return (
    provider === requestedProvider &&
    (hotelCode === requestedHotelCode ||
      (provider === "offline" && canonicalHotelId === requestedHotelCode))
  );
});

if (responseHotels.length > 0 && matchingHotels.length === 0) {
  console.warn(
    "[MealPlanRefresh] No rates matched the requested hotel",
    {
      routeId: payload.routeId,
      hotelCode: requestedHotelCode,
      returnedCount: responseHotels.length,
    }
  );
}

return {
  ...resultRecord,
  hotels: matchingHotels,
  hotelDetails: refreshedDetails,
};

  }, [beginHotelRead, cacheRouteHotelDetails, fetchCompleteHotelDetails, quoteId, setHotelDetails]);

  const handleRebuildHotels = useCallback(async (
    options: { background?: boolean } = {},
  ): Promise<HotelAvailabilityCheckResult | null> => {
    if (!quoteId || isRebuildingHotels || rebuildOwner.current) return null;
    const background = options.background === true;
    const isCurrent = beginHotelRead();
    const finishRebuild = startRebuild();
    const finishLoading = background ? undefined : startHotelLoading();

    try {
      if (!background) {
        toast.info("Checking hotel availability...");
      }

     const refreshedHotelRes = await ItineraryService.checkHotelAvailability(
  quoteId,
  true,
) as {
  hotelDetails?: ItineraryHotelDetailsResponse;
  changeSummary?: HotelAvailabilityChangeSummary;
  previewId?: string;
  reconciliationEnabled?: boolean;
  itinerary?: ItineraryDetailsResponse;
} & ItineraryHotelDetailsResponse;

if (!isCurrent()) return null;
const hotelDetails = ensureHotelRowsCoverStayRoutes(
  (refreshedHotelRes.hotelDetails ||
    refreshedHotelRes) as ItineraryHotelDetailsResponse,
);

const changeSummary =
  refreshedHotelRes.reconciliationEnabled &&
  refreshedHotelRes.changeSummary
    ? {
        ...refreshedHotelRes.changeSummary,
        previewId: refreshedHotelRes.previewId,
      }
    : null;

// checkHotelAvailability can contain an itinerary snapshot produced before
// all related vehicle/hotel pricing writes have settled.
//
// Always perform a final authoritative read after the availability request so
// vehicle rows, overallCost and costBreakdown come from the same persisted
// itinerary snapshot.
const latestItinerary =
  await ItineraryService.getDetails(quoteId);
if (!isCurrent()) return null;

setHotelDetails(
  hotelDetails as ItineraryHotelDetailsResponse,
);

cacheRouteHotelDetails(
  quoteId,
  hotelDetails as ItineraryHotelDetailsResponse,
);

setItinerary(
  latestItinerary as ItineraryDetailsResponse,
);
      if (!background && changeSummary?.hasChanges) {
        toast.success("Hotel availability refreshed.");
      } else if (!background) {
        toast.success("Availability checked. No hotel or price changes were found.");
      }
      const ratesUnchanged = refreshedHotelRes.changeSummary?.hasChanges === false &&
        hotelDetails.hotelAvailability?.availabilityState === "FRESH" &&
        hotelDetails.hotels?.some((hotel) => hotel.isSelected && !hotel.externalStay && hotel.selectionOrigin !== "USER_REMOVED") === true;
      return changeSummary || ratesUnchanged ? { changeSummary, ratesUnchanged } : null;
    } catch (error) {
      if (!isCurrent()) return null;
      const message = error instanceof Error ? error.message : "Failed to check hotel availability";
      toast.error(background
        ? `Hotel availability could not be verified: ${message}`
        : message);
      return null;
    } finally {
      finishLoading?.();
      finishRebuild();
    }
}, [
  beginHotelRead,
  cacheRouteHotelDetails,
  isRebuildingHotels,
  quoteId,
  setHotelDetails,
  setItinerary,
  startHotelLoading,
  startRebuild,
]);

  const handleResetHotels = useCallback(async () => {
    if (!quoteId || isRebuildingHotels || rebuildOwner.current) return null;
    const isCurrent = beginHotelRead();
    const finishRebuild = startRebuild();
    const finishLoading = startHotelLoading();

    try {
      // Reset invalidates the currently rendered inventory immediately. Keep
      // the hotel pane in its loading state until the follow-up
      // check-availability response supplies the new rows; otherwise stale
      // hotel cards remain visible while reset is still in progress.
      setHotelDetails(null);
      toast.info("Resetting hotels and fetching fresh availability...");
      const result = await ItineraryService.resetHotelAvailability(quoteId) as {
        resetApplied?: boolean;
      };

      // Keep the established reset flow: reset clears/rebuilds the saved
      // selections, then check-availability performs the response used by
      // the hotel pane. The second response is currently the authoritative
      // UI payload for provider inventory and selection flags.
      const refreshedResult = await ItineraryService.checkHotelAvailability(quoteId, false, true) as {
        hotelDetails?: ItineraryHotelDetailsResponse;
        changeSummary?: HotelAvailabilityChangeSummary;
        itinerary?: ItineraryDetailsResponse;
        financialSummary?: {
          overallCost?: number | null;
          costBreakdown?: ItineraryDetailsResponse["costBreakdown"] | null;
        };
      } & ItineraryHotelDetailsResponse;
      if (!isCurrent()) return null;
      const refreshedDetails = (refreshedResult.hotelDetails || refreshedResult) as ItineraryHotelDetailsResponse;
      const refreshedAvailability = {
        ...((refreshedResult as any).hotelAvailability || {}),
        ...((refreshedDetails as any).hotelAvailability || {}),
      };
      console.info("[HotelAvailabilityReset] reset/check response " + JSON.stringify({
        resetKeys: Object.keys(result || {}),
        resetApplied: result.resetApplied === true,
        checkKeys: Object.keys(refreshedResult || {}),
        hotelCount: refreshedDetails.hotels?.length || 0,
        sharedInventoryCount: Array.isArray(refreshedAvailability.sharedHotelInventory)
          ? refreshedAvailability.sharedHotelInventory.length
          : 0,
        stayRouteCount: Array.isArray(refreshedAvailability.stayRoutes)
          ? refreshedAvailability.stayRoutes.length
          : 0,
      }));
      const hotelDetails = ensureHotelRowsCoverStayRoutes(
        {
          ...refreshedDetails,
          hotelAvailability: refreshedAvailability,
        } as ItineraryHotelDetailsResponse,
      );
      setHotelDetails(hotelDetails);
      cacheRouteHotelDetails(quoteId, hotelDetails);
      if (refreshedResult.financialSummary) {
        setItinerary((previous) => previous ? {
          ...previous,
          overallCost: refreshedResult.financialSummary?.overallCost ?? previous.overallCost,
          costBreakdown: refreshedResult.financialSummary?.costBreakdown ?? previous.costBreakdown,
        } : previous);
      }
      toast.success("Hotels reset and fresh availability loaded.");
      // The reset response is intentionally financial-summary-only. Hotel
      // rows belong to the follow-up check-availability response above.
      return { financialSummary: refreshedResult.financialSummary ?? null };
    } catch (error) {
      if (isCurrent()) toast.error(error instanceof Error ? error.message : "Failed to reset hotels");
      return null;
    } finally {
      finishLoading();
      finishRebuild();
    }
  }, [beginHotelRead, cacheRouteHotelDetails, isRebuildingHotels, quoteId, setHotelDetails, setItinerary, startHotelLoading, startRebuild]);

  const handleShowOfflineHotels = useCallback(async (routeId?: number): Promise<void> => {
    if (!quoteId || isRebuildingHotels || rebuildOwner.current) return;
    const isCurrent = beginHotelRead();
    const finishRebuild = startRebuild();
    const finishLoading = startHotelLoading();

    try {
      const scope = routeId && routeId > 0 ? "this stay" : "all stay groups";
      toast.info(`Fetching offline hotels for ${scope}...`);
      const result = await ItineraryService.fetchOfflineHotelAvailability(quoteId, routeId) as {
        hotelDetails?: ItineraryHotelDetailsResponse;
        itinerary?: ItineraryDetailsResponse;
      } & ItineraryHotelDetailsResponse;
      if (!isCurrent()) return;
      const hotelDetails = result.hotelDetails || result;
      setHotelDetails(hotelDetails as ItineraryHotelDetailsResponse);
      if (result.itinerary) {
        setItinerary((previous) => previous
          ? {
              ...previous,
              overallCost: result.itinerary?.overallCost ?? previous.overallCost,
              costBreakdown: result.itinerary?.costBreakdown ?? previous.costBreakdown,
            }
          : result.itinerary);
      }
      cacheRouteHotelDetails(quoteId, hotelDetails as ItineraryHotelDetailsResponse);
      const offlineFetch = (hotelDetails as ItineraryHotelDetailsResponse & {
        hotelAvailability?: { offlineFetch?: { fetchedHotelCount?: number } };
      }).hotelAvailability?.offlineFetch;
      if (Number(offlineFetch?.fetchedHotelCount || 0) > 0) {
        toast.success(`Offline hotels loaded for ${scope}.`);
      } else {
        toast.info(`No offline hotels are available for ${scope} for the selected dates.`);
      }
    } catch (error) {
      if (!isCurrent()) return;
      const message = error instanceof Error ? error.message : "Failed to fetch offline hotels";
      toast.error(message);
    } finally {
      finishLoading();
      finishRebuild();
    }
  }, [beginHotelRead, cacheRouteHotelDetails, isRebuildingHotels, quoteId, setHotelDetails, setItinerary, startHotelLoading, startRebuild]);

  return { handleHotelGroupTypeChange, handleRebuildHotels, handleResetHotels, handleShowOfflineHotels, refreshHotelData, refreshVehicleData, refreshSelectedHotelRates, captureHotelRead, captureHotelScope, invalidateHotelReads };
};
