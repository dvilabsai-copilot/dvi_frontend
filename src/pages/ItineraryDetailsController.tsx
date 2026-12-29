import { OfflineBookingPanelContext } from "./hotel-list/OfflineBookingPanelContext";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { getAuthenticatedRole } from "@/lib/itinerary-cost-visibility";
import { USER_ROLES } from "@/constants/systemRoles";
// FILE: src/pages/ItineraryDetails.tsx
// Keep this as a named + default export module for router compatibility across HMR reloads.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { ItineraryClipboardMode } from "@/services/itinerary";
import { ItineraryService } from "@/services/itinerary";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_EXTERNAL_STAY_MESSAGE,
} from "./itinerary-details/hooks/useExternalStayEntries";
import { useFitHereTimelineHelpers } from "./itinerary-details/hooks/useFitHereTimelineHelpers";
import { FitHereAnchorButton } from "./itinerary-details/components/FitHereAnchorButton";
import type {
  HotspotAnchor,
  ItineraryDay,
  ItineraryDetailsProps,
  ItinerarySegment,
} from "./itinerary-details/itinerary-details.types";
import {
  isSupplierBookableHotel,
  normalizeMealPlanLabel,
} from "./itinerary-details/utils/domain.utils";
import { mapDaySegmentToPreview as mapDaySegmentToPreviewUtil } from "./itinerary-details/utils/fitHerePreviewTimeline.utils";
import {
  filterAvailableHotspotsForAnchor,
  formatHeaderDate,
  formatManualPolicyTime,
  formatMinutesToDisplay,
  formatPreviewDuration,
  getDisplayDistances,
  getGuestFoodPreferenceText,
  getManualTimingPolicyFromPreview,
  hasManualOpeningOrTimingConflict,
  isEarlyMorningTime,
  isManualRelaxedRouteFitPolicy,
  normalizeDateToYmd,
  normalizeDurationAgainstDistance,
  parseDisplayMinutes,
  parseDisplayTimeToHms,
} from "./itinerary-details/utils/timeline.utils";
import {
  getSafeErrorMessage,
} from "./itinerary-details/utils/quotationConfirmationDetails.utils";
import {
  formatCurrency,
  getHotelSelectionAmount,
  getWalletAmountFromResponse,
} from "./itinerary-details/utils/clipboardFormatting.utils";
import {
  inferHotelProvider,
  normalizeHotelProvider,
  parseStaahSearchReference,
} from "./itinerary-details/utils/hotelBookingNormalization.utils";
import {
  formatActivityDuration,
  formatActivityMoney,
  formatPreviewTime,
  getActivityTotalAmount,
} from "./itinerary-details/utils/activityFormatting.utils";
import { autoLoadStartedQuotes, getDetailsDeduped } from "./itinerary-details/utils/details-dedupe";
import { ItineraryPageLoader } from "./itinerary-details/components/ItineraryPageLoader";
import { completeDviJourneyForDetails, failDviJourneyDetails } from "@/lib/dviJourneyEvents";
import { ItineraryDetailsErrorState } from "./itinerary-details/components/ItineraryDetailsErrorState";
import { useHotspotState } from "./itinerary-details/hooks/useHotspotState";
import { useFitHereProgressTimer } from "./itinerary-details/hooks/useFitHereProgressTimer";
import { useItineraryCostViewModel } from "./itinerary-details/hooks/useItineraryCostViewModel";
import { useItineraryRouteState } from "./itinerary-details/hooks/useItineraryRouteState";
import { useSmartAdd } from "./itinerary-details/hooks/useSmartAdd";
import { WholeTripAction, type TripLauncher } from "./itinerary-details/components/WholeTripAction";
import { useAutomaticSightseeing } from "./itinerary-details/hooks/useAutomaticSightseeing";
import { useItineraryQuotationState } from "./itinerary-details/hooks/useItineraryQuotationState";
import { useHotelSelectionState } from "./itinerary-details/hooks/useHotelSelectionState";
import { useMediaShareState } from "./itinerary-details/hooks/useMediaShareState";
import { useHotelWorkflowState } from "./itinerary-details/hooks/useHotelWorkflowState";
import { useActivityState } from "./itinerary-details/hooks/useActivityState";
import { useItineraryQuotationConfirmationWorkflow } from "./itinerary-details/hooks/useItineraryQuotationConfirmationWorkflow";
import { useItineraryPreparedPageWorkflow } from "./itinerary-details/hooks/useItineraryPreparedPageWorkflow";
import { useItineraryRouteMutationWorkflow } from "./itinerary-details/hooks/useItineraryRouteMutationWorkflow";
import { useItineraryShareActions } from "./itinerary-details/hooks/useItineraryShareActions";
import { useItineraryHotelSelectionWorkflow } from "./itinerary-details/hooks/useItineraryHotelSelectionWorkflow";
import { useMediaModalController } from "./itinerary-details/hooks/useMediaModalController";
import { useEnsureHotelDetailsLoaded } from "./itinerary-details/hooks/useEnsureHotelDetailsLoaded";
import { useItineraryHotelDataWorkflow } from "./itinerary-details/hooks/useItineraryHotelDataWorkflow";
import {
  buildArrivalPolicyDecisionKey,
} from "./itinerary-details/utils/routeArrivalPolicy.utils";
import { useItineraryHotspotMutationWorkflow } from "./itinerary-details/hooks/useItineraryHotspotMutationWorkflow";
import { useItineraryHotspotPreviewWorkflow } from "./itinerary-details/hooks/useItineraryHotspotPreviewWorkflow";
import { useItineraryScrollEffects } from "./itinerary-details/hooks/useItineraryScrollEffects";
import { useItineraryHotspotDialogWorkflow } from "./itinerary-details/hooks/useItineraryHotspotDialogWorkflow";
import { useItineraryQuotationDialogWorkflow } from "./itinerary-details/hooks/useItineraryQuotationDialogWorkflow";
import { useItineraryMediaDialogWorkflow } from "./itinerary-details/hooks/useItineraryMediaDialogWorkflow";
import { useItinerarySupportingDialogWorkflow } from "./itinerary-details/hooks/useItinerarySupportingDialogWorkflow";
import { useItineraryPageRefs } from "./itinerary-details/hooks/useItineraryPageRefs";
import { useItineraryHotelPageWorkflow } from "./itinerary-details/hooks/useItineraryHotelPageWorkflow";
import { useItineraryRouteProgressWorkflow } from "./itinerary-details/hooks/useItineraryRouteProgressWorkflow";
import { useItineraryRouteSupportWorkflow } from "./itinerary-details/hooks/useItineraryRouteSupportWorkflow";
import { useItineraryRouteOptionsWorkflow } from "./itinerary-details/hooks/useItineraryRouteOptionsWorkflow";
import { useAddHotspotModalController } from "./itinerary-details/hooks/useAddHotspotModalController";
import { useItineraryFitHereWorkflow } from "./itinerary-details/hooks/useItineraryFitHereWorkflow";
import { useWalletTopUpController } from "./itinerary-details/hooks/useWalletTopUpController";
import { useGuideState } from "./itinerary-details/hooks/useGuideState";
import { useItineraryDeletionState } from "./itinerary-details/hooks/useItineraryDeletionState";
import { useItineraryDocumentActions } from "./itinerary-details/hooks/useItineraryDocumentActions";
import { useHotelDetailsLoader } from "./itinerary-details/hooks/useHotelDetailsLoader";
import { useItineraryQuotationHotelContext } from "./itinerary-details/hooks/useItineraryQuotationHotelContext";
import { useItineraryClipboardWorkflow } from "./itinerary-details/hooks/useItineraryClipboardWorkflow";
import { useItineraryArrivalPolicyHydration } from "./itinerary-details/hooks/useItineraryArrivalPolicyHydration";
import { buildItineraryModifyHref } from "./itinerary-details/utils/pageGuards.utils";
import { parseItineraryDetailsLocationState } from "./itinerary-details/itinerary-details-route-state";
import { extractTravelFromToFromText as extractTravelFromToFromTextUtil, extractTravelToFromText as extractTravelToFromTextUtil } from "./itinerary-details/utils/hotspotText.utils";
import { useItinerarySummaryValues } from "./itinerary-details/hooks/useItinerarySummaryValues";
import { applyVehicleCostPreview } from "./itinerary-details/utils/vehicleCostPreview.utils";
import { useParaRecommendations } from "./itinerary-details/hooks/useParaRecommendations";
import { useItineraryDisplayMode } from "./itinerary-details/hooks/useItineraryDisplayMode";
import { dedupeItineraryHotelRows } from "./itinerary-details/utils/hotelRows.utils";
import { ItineraryDetailsPageView } from "./itinerary-details/components/ItineraryDetailsPageView";
import type { PreviousLegItem } from "./itinerary-details/components/PreviousLegHistory";
import { useItineraryActivityGuideWorkflow } from "./itinerary-details/hooks/useItineraryActivityGuideWorkflow";

// Preserve the historical type exports consumed by HotelList and other modules.
export type { ItineraryHotelRow, ItineraryHotelTab, ItineraryVehicleRow } from "./itinerary-details/itinerary-details.types";

// --------- VEHICLES ---------

// ----------------- Helper functions -----------------
// ----------------- Main Component -----------------
// Note: keep explicit named + default export shape for router/HMR compatibility.

type EmbeddedLegProps = ItineraryDetailsProps & {
  quoteIdOverride?: string;
  embeddedLeg?: boolean;
  dayDisplayOffset?: number;
  legNumber?: number;
  journeyBackToListHref?: string;
};

export const ItineraryDetails: React.FC<EmbeddedLegProps> = ({
  readOnly = false,
  presentationMode = "standard",
  quoteIdOverride,
  embeddedLeg = false,
  dayDisplayOffset = 0,
  legNumber,
  journeyBackToListHref,
}) => {
  const { id: urlQuoteId } = useParams();

  const quoteId = quoteIdOverride || urlQuoteId;

  const location = useLocation();
  const navigate = useNavigate();

  const locationState = parseItineraryDetailsLocationState(location.state);

  const partialSave = embeddedLeg
    ? undefined
    : locationState.partialSave;
const [activeHotelListTotal, setActiveHotelListTotal] = useState(0);
const [previousLegs, setPreviousLegs] = useState<PreviousLegItem[]>([]);

// null = show all Legs; an array = show only selected Legs.
const [visibleLegIndices, setVisibleLegIndices] =
  useState<number[] | null>(null);

const [pendingClipboardMode, setPendingClipboardMode] =
  useState<ItineraryClipboardMode | null>(null);
  //Extra

  const routeState = useItineraryRouteState(quoteId);
const {
  itinerary, hotelDetails, setHotelDetails,
  loading, error, setError, pageLoaderStage, pageLoaderDetail,
  pageLoaderHistory, pageReady,
  activeRouteQuoteId, isSwitchingRouteOption,
  latestRouteOptions, itineraryDaysCountRef, fetchCompleteHotelDetailsRef,
} = routeState;
// DVI Journey: arrival is shown only after the real itinerary details are ready.
useEffect(() => {
  if (!quoteId || embeddedLeg) return;
  if (error || (pageReady && !loading && !itinerary)) {
    failDviJourneyDetails(String(quoteId));
  } else if (pageReady && !loading && itinerary) {
    completeDviJourneyForDetails(String(quoteId));
  }
}, [quoteId, embeddedLeg, pageReady, loading, itinerary, error]);

useEffect(() => {
  setVisibleLegIndices(null);
  setPreviousLegs([]);
}, [quoteId, itinerary?.continuedFromPlanId]);
const {
   isConfirmedItinerary, canViewCostBreakdown, isAdminLogin, isAgentLogin, hotelReadOnly: baseHotelReadOnly,
  isConfirmedPresentation, shouldShowHotels, shouldShowVehicles,
  isVehicleOnlyItinerary, requiresHotelBookingFlow, isExpiredItinerary,
} = useItineraryDisplayMode(itinerary, readOnly, presentationMode);
  const isHistoricalRevision = itinerary?.quoteRevision?.historical === true;
  const hotelReadOnly = baseHotelReadOnly || isHistoricalRevision;
  const effectiveReadOnly = Boolean(readOnly || isExpiredItinerary || isHistoricalRevision);
  const routeTimeReadOnly = Boolean(readOnly || isHistoricalRevision || isConfirmedItinerary);
  const smartAdd = useSmartAdd(itinerary, routeState.setItinerary, effectiveReadOnly || isConfirmedItinerary);
  const tripLauncher = useRef<TripLauncher>(null);
  const { canScheduleSelected, scheduleSelectedSightseeing, improveSightseeingWithAi, isImproving } = useAutomaticSightseeing(
    itinerary, routeState.setItinerary, effectiveReadOnly || isConfirmedItinerary,
  );

  const routeSupportWorkflow = useItineraryRouteSupportWorkflow({
    routeState,
    activeRouteQuoteId,
    quoteId,
    itineraryQuoteId: itinerary?.quoteId,
  });
  const { openSourcePreview, cacheRouteHotelDetails, loadAndCacheRouteHotelDetails } = routeSupportWorkflow;

  const deletionState = useItineraryDeletionState();
  const {
    deleteHotspotModal, setDeleteHotspotModal, isDeleting,
    routeNeedsRebuild, isRebuilding,
    excludedHotspotIds, setExcludedHotspotIds,
    deleteActivityModal, setDeleteActivityModal, isDeletingActivity,
  } = deletionState;

  const activityState = useActivityState();
  const {
    addActivityModal, setAddActivityModal, availableActivities,
    loadingActivities, isAddingActivity,
    activityPreview, previewingActivityId,
  } = activityState;

const guideState = useGuideState();

const {
  guideAssignments, guideAvailability,
  guideAvailabilityLoading, guideModal, setGuideModal,
  deleteGuideModal, setDeleteGuideModal,
} = guideState;

/*
 * Live guide amount used by Agent Cost Summary.
 * This keeps Cost Summary synchronized immediately after
 * Add / Edit / Delete Guide.
 */
const liveGuideCost = React.useMemo(() => {
  if (!Array.isArray(guideAssignments)) {
    return 0;
  }

  const currentRouteIds = new Set(
    (Array.isArray(itinerary?.days)
      ? itinerary.days
      : []
    )
      .map((day: any) => Number(day?.id || 0))
      .filter((routeId) => routeId > 0),
  );

  const total = guideAssignments.reduce(
    (sum, assignment: any) => {
      const guideType = Number(
        assignment?.guideType ?? 0,
      );

      const routeId = Number(
        assignment?.routeId ?? 0,
      );

      /*
       * Whole-itinerary guides remain valid.
       * Day-level guides count only if their route still exists
       * in the current itinerary.
       */
      const isCurrentAssignment =
        guideType === 1 ||
        (
          guideType === 2 &&
          routeId > 0 &&
          currentRouteIds.has(routeId)
        );

      if (!isCurrentAssignment) {
        return sum;
      }

      const amount = Number(
        assignment?.guideCost ??
          assignment?.guide_cost ??
          0,
      );

      return (
        sum +
        (Number.isFinite(amount)
          ? amount
          : 0)
      );
    },
    0,
  );

  return Number(total.toFixed(2));
}, [guideAssignments, itinerary?.days]);

/*
 * Live activity amount used by Agent Cost Summary.
 *
 * Selected activities are stored inside itinerary day
 * attraction segments.
 */
const liveActivityCost = React.useMemo(() => {
  const days = Array.isArray(itinerary?.days)
    ? itinerary.days
    : [];

  let total = 0;

  days.forEach((day: any) => {
    const segments = Array.isArray(day?.segments)
      ? day.segments
      : [];

    segments.forEach((segment: any) => {
      const activities = Array.isArray(
        segment?.activities,
      )
        ? segment.activities
        : [];

      activities.forEach((activity: any) => {
        const amount = Number(
          getActivityTotalAmount(activity) ||
            activity?.amount ||
            0,
        );

        if (Number.isFinite(amount)) {
          total += amount;
        }
      });
    });
  });

  return Number(total.toFixed(2));
}, [itinerary?.days]);

const hotspotState = useHotspotState();
  const {
    addHotspotModal, setAddHotspotModal, setLoadingHotspots,
    availableHotspots, setAvailableHotspots, setHotspotFilterMeta,
    setActivePreviewHotspotId, setAddedInModalHotspotIds,
    setSelectedHotspotIds,
    selectedHotspotAnchor, setSelectedHotspotAnchor,
    selectedFitHotspot, setSelectedFitHotspot, triedFitHereAnchors, setTriedFitHereAnchors,
    fitHereModal, setFitHereModal, setAutoFitHereModal,
    isApplyingPreviewHotspot,
    isBuildingMatrix,
    previewRequestIdRef, fitHereProgressTimerRef,
  } = hotspotState;

  const { startFitHereProgressTimer, stopFitHereProgressTimer } = useFitHereProgressTimer({
    timerRef: fitHereProgressTimerRef,
    setFitHereModal,
  });

  const {
    getFitHereSegmentLabel,
    getFitHereSegmentTime,
    buildFitHereAnchorForTimelineRow,
  } = useFitHereTimelineHelpers();

  function renderFitHereButton(day: ItineraryDay, anchor: HotspotAnchor) {
    if (!selectedFitHotspot) return null;

    const anchorKey = buildFitHereAnchorKey(anchor);
    const tried = triedFitHereAnchors[anchorKey];
    return (
      <FitHereAnchorButton
        anchor={anchor}
        tried={tried}
        onClick={() => void handleFitHereClick(day, anchor)}
      />
    );
  }

  const extractTravelToFromText = extractTravelToFromTextUtil;
  const extractTravelFromToFromText = extractTravelFromToFromTextUtil;

  const mapDaySegmentToPreview = useCallback(
    (segment: ItinerarySegment) => mapDaySegmentToPreviewUtil(segment, extractTravelToFromText),
    [extractTravelToFromText],
  );

  const hotspotPreviewWorkflow = useItineraryHotspotPreviewWorkflow({
    hotspotState,
    deletionState,
    itinerary,
    hotelDetails,
    mapDaySegmentToPreview,
  });
  const {
    selectedHotspotId,
    selectedFitHereDay,
    resetManualHotspotPreviewState,
    resetManualHotspotPreviewStateButKeepActiveHotspot,
    hotspotPreviewViewModel,
  } = hotspotPreviewWorkflow;
  const { normalizeAvailableHotspots } = hotspotPreviewViewModel;

  const hotelWorkflowState = useHotelWorkflowState();
  const returnToQuotationAfterHotelChangeRef = useRef(false);
  const {
    setLastArrivalPolicyDecisionKey,
    loadingHotels, setLoadingHotels, isRebuildingHotels, setRoomSelectionModal,
    isApplyingRouteTimeUpdate, routeTimeProgressPercent,
    routeTimeEstimatedMs, routeProgressTitle,
    routeProgressDetail, routeProgressHistory,
    pendingScrollDayNumber, setPendingScrollDayNumber,
  } = hotelWorkflowState;

  const routeProgressWorkflow = useItineraryRouteProgressWorkflow({
    routeState,
    hotelWorkflowState,
    dayCount: itinerary?.days?.length ?? 0,
  });
  const { pushPageLoaderStage, stopRouteTimeProgress, pushRouteProgressStage, startRouteTimeProgress, getRouteTimeUpdateEstimateMs } = routeProgressWorkflow;

  const mediaShareState = useMediaShareState();
const {
  setGalleryModal, setGalleryActiveIdx,
  setVideoModal, clipboardModal, setClipboardModal,
  setShareModal, clipboardType, setClipboardType,
  clipboardRatesVisible, setClipboardRatesVisible,
  selectedClipboardLegs,
} = mediaShareState;
  // Hotel Selection State (Multi-Provider)
  const hotelSelectionState = useHotelSelectionState();
   const {
    selectedHotelBookings,
    setSelectedHotelBookings,
    selectedHotels,
    setSelectedHotels,
    activeHotelGroupType,
    setActiveHotelGroupType,
    summaryStickyRef,
    hotelListRef,
    vehicleListRef,
    summaryStickyHeight,
    hotelPageByGroupRoute,
    setHotelPageByGroupRoute,
    isLoadingMoreHotels,
    setIsLoadingMoreHotels,
    hotelPaginationMessage,
  } = hotelSelectionState;
  useEffect(() => {
    setHotelPageByGroupRoute({});
  }, [quoteId, setHotelPageByGroupRoute]);
  const hotelPageWorkflow = useItineraryHotelPageWorkflow({
    itinerary,
    quoteId,
    shouldShowVehicles,
    routeState,
    hotelSelectionState,
    isLoadingMoreHotels,
    setIsLoadingMoreHotels,
    setHotelPageByGroupRoute,
  });
  const {
  scrollToHotelList,
  scrollToVehicleList,
  itineraryPreference,
  canConfirmQuotation,
  handleHotelLoadMore,
} = hotelPageWorkflow;

  const {
    fetchCompleteHotelDetails,
    loadConfirmedHotelsFromDb,
    loadHotelDetailsForItinerary,
  } = useHotelDetailsLoader({
    itineraryDaysCountRef,
    fetchCompleteHotelDetailsRef,
    dedupeHotelRows: dedupeItineraryHotelRows,
  });

const costViewModel = useItineraryCostViewModel({
  itinerary,
  hotelDetails,
  hotelReadOnly,
  selectedHotelBookings,
  activeHotelGroupType,
  activeHotelListTotal,
  shouldShowHotels,
  shouldShowVehicles,
});

const {
  selectedHotelTotal,
  selectedHotelMetaByRoute,
  roomBreakdownRoomNights,
  computedVehicleAmount,

  computedVehicleQty,
  entryTicketBreakdownByLocation,
  hotelsForDisplay,
  financialTotals,
  effectiveEntryTicketAmount,
  displayDays,
  displayItinerary,
} = costViewModel;

// Vehicle Include is a local preview, not a booking mutation.
// Remember its tick choices across page refreshes in this browser tab.
const [excludedVehicleTypeIds, setExcludedVehicleTypeIds] =
  React.useState<number[]>([]);

const confirmedVehiclePreviewRows = (
  itinerary as (typeof itinerary & {
    confirmedVehiclePreviewRows?: Array<{
      vehicleTypeId: number | string;
      quantity: number | string;
      amount: number | string;
      name?: string;
    }> | null;
  })
)?.confirmedVehiclePreviewRows;

const vehicleTickRows = React.useMemo(() => {
  const vehicles = itinerary?.vehicles ?? [];

  // Confirmed previews must use persisted prices, never draft prices.
  if (isConfirmedItinerary) {
    if (!Array.isArray(confirmedVehiclePreviewRows)) return [];

    const seen = new Set<number>();
    const rows: Array<{
      vehicleTypeId: number;
      name: string;
      amount: number;
      quantity: number;
    }> = [];

    for (const saved of confirmedVehiclePreviewRows) {
      if (!saved || typeof saved !== "object") return [];
      const vehicleTypeId = Number(saved.vehicleTypeId);
      const quantity = Number(saved.quantity);
      const amount = Number(saved.amount);
      const vehicle = vehicles.find(
        (item) => Number(item.vehicleTypeId) === vehicleTypeId,
      );

      if (
        !Number.isSafeInteger(vehicleTypeId) || vehicleTypeId <= 0 ||
        seen.has(vehicleTypeId) ||
        !Number.isSafeInteger(quantity) || quantity <= 0 ||
        !Number.isFinite(amount) || amount <= 0 || !vehicle
      ) return [];

      seen.add(vehicleTypeId);
      rows.push({
        vehicleTypeId,
        name: vehicle.vehicleTypeName || saved.name || `Vehicle Type ${vehicleTypeId}`,
        amount,
        quantity,
      });
    }
    return rows;
  }

  const selections = itinerary?.vehicleSelections ?? [];
  const typeIds = new Set<number>();
  selections.forEach((selection) => {
    if (Number(selection.vehicleTypeId) > 0) typeIds.add(Number(selection.vehicleTypeId));
  });
  vehicles.forEach((vehicle) => {
    if (vehicle.isAssigned && Number(vehicle.vehicleTypeId) > 0) {
      typeIds.add(Number(vehicle.vehicleTypeId));
    }
  });

  return [...typeIds].flatMap((vehicleTypeId) => {
    const sameType = vehicles.filter((vehicle) =>
      Number(vehicle.vehicleTypeId) === vehicleTypeId,
    );
    const selection = selections.find((item) =>
      Number(item.vehicleTypeId) === vehicleTypeId,
    );
    const selectedIds = new Set([
      ...(selection?.assignedVendorEligibleIds ?? []),
      selection?.selectedVendorEligibleId,
    ].map((id) => Number(id)).filter((id) => id > 0));
    const byId = selectedIds.size > 0
      ? sameType.filter((vehicle) => selectedIds.has(Number(vehicle.vendorEligibleId)))
      : [];
    const selected = byId.length > 0
      ? byId
      : sameType.filter((vehicle) => vehicle.isAssigned);
    const chosen = selected.length > 0
      ? selected
      : sameType.length === 1 && selection ? sameType : [];
    if (!chosen.length) return [];

    const total = chosen.reduce((sum, vehicle) => {
      const raw = (vehicle as typeof vehicle & { grandTotal?: number | string | null }).grandTotal;
      const parsePrice = (value: number | string | null | undefined) =>
        Number(String(value ?? "").replace(/,/g, "").replace(/[^\d.-]/g, ""));
      const grandTotal = parsePrice(raw);
      const totalAmount = parsePrice(vehicle.totalAmount);
      const unitPrice = grandTotal > 0 ? grandTotal : totalAmount;
      const quantity = Number(vehicle.totalQty ?? 1);
      if (!(unitPrice > 0) || !Number.isFinite(quantity) || quantity <= 0) {
        return NaN;
      }
      return sum + unitPrice * quantity;
    }, 0);
    const quantity = chosen.reduce((sum, row) =>
      sum + Number(row.totalQty ?? 1), 0);
    if (!Number.isFinite(total) || total <= 0 ||
        !Number.isFinite(quantity) || quantity <= 0) return [];

    return [{
      vehicleTypeId,
      name: chosen[0].vehicleTypeName || `Vehicle Type ${vehicleTypeId}`,
      amount: Number(total.toFixed(2)),
      quantity,
    }];
  });
}, [
  itinerary?.vehicles,
  itinerary?.vehicleSelections,
  isConfirmedItinerary,
  confirmedVehiclePreviewRows,
]);

// A changed saved quotation must not inherit stale checkbox preferences.
const vehicleTickStorageKey =
  quoteId && Number(itinerary?.planId) > 0
    ? `dvi:vehicle-include-preview:${quoteId}:${itinerary?.planId}${isConfirmedItinerary ? ":confirmed" : ""}`
    : "";
const vehicleTickSignature = vehicleTickRows
  .map(({ vehicleTypeId, amount, quantity }) => `${vehicleTypeId}:${amount}:${quantity}`)
  .sort()
  .join("|");

React.useEffect(() => {
  let excluded: number[] = [];
  if (vehicleTickStorageKey && vehicleTickSignature) {
    try {
      const saved = window.sessionStorage.getItem(vehicleTickStorageKey);
      const data: unknown = saved ? JSON.parse(saved) : null;
      if (data && typeof data === "object" &&
          "signature" in data && "excluded" in data &&
          data.signature === vehicleTickSignature &&
          Array.isArray(data.excluded)) {
        const validIds = new Set(vehicleTickRows.map((row) => row.vehicleTypeId));
        excluded = [...new Set(data.excluded
          .map((id: unknown) => Number(id))
          .filter((id: number) => Number.isInteger(id) && validIds.has(id)))];
      }
    } catch {
      // Storage can be blocked; use normal default ticks in that case.
    }
  }
  setExcludedVehicleTypeIds(excluded);
}, [vehicleTickStorageKey, vehicleTickSignature]);

const canPreviewConfirmedVehicles =
  isConfirmedItinerary &&
  !isHistoricalRevision &&
  !isExpiredItinerary &&
  !embeddedLeg &&
  Array.isArray(confirmedVehiclePreviewRows) &&
  confirmedVehiclePreviewRows.length > 0 &&
  confirmedVehiclePreviewRows.length === vehicleTickRows.length;

const isSuperAdminVehicleTick =
  shouldShowVehicles &&
  (
    (
      !effectiveReadOnly &&
      !isConfirmedItinerary
    ) ||
    canPreviewConfirmedVehicles
  ) &&
  (
    isAdminLogin ||
    isTravelExpertUIAccount() ||
    isAgentLogin
  );
const savedVehicleAmount = Number(
  itinerary?.costBreakdown?.totalVehicleAmount ??
  itinerary?.costBreakdown?.totalVehicleCost ??
  0,
);

const calculatedVehicleAmount = Number(
  computedVehicleAmount ?? 0,
);

const originalVehicleAmount =
  isAgentLogin &&
  !(savedVehicleAmount > 0) &&
  Number.isFinite(calculatedVehicleAmount) &&
  calculatedVehicleAmount > 0
    ? calculatedVehicleAmount
    : savedVehicleAmount;
const originalTickRowTotal = Number(
  vehicleTickRows.reduce((sum, row) => sum + row.amount, 0).toFixed(2),
);
const vehicleTickParityValid =
  isSuperAdminVehicleTick &&
  vehicleTickRows.length > 0 &&
  (
    isConfirmedItinerary
      ? canPreviewConfirmedVehicles &&
        !isExpiredItinerary &&
        !isHistoricalRevision
      : originalVehicleAmount > 0 &&
        Math.abs(
          originalTickRowTotal - originalVehicleAmount
        ) < 0.02
  );

const vehicleTickItems = vehicleTickRows.map((row) => ({
  ...row,
  included: !excludedVehicleTypeIds.includes(row.vehicleTypeId),
}));
const selectedVehicleTickItems = vehicleTickItems.filter((item) => item.included);
const selectedVehicleTickAmount = Number(selectedVehicleTickItems.reduce(
  (sum, row) => sum + row.amount, 0,
).toFixed(2));
const selectedVehicleTickQty = selectedVehicleTickItems.reduce(
  (sum, row) => sum + row.quantity, 0,
);
const vehicleTickHasExclusions =
  vehicleTickParityValid &&
  vehicleTickItems.some((item) => !item.included);

const vehicleTickChanged =
  !isConfirmedItinerary && vehicleTickHasExclusions;
const vehicleTickDifference = vehicleTickChanged
  ? Number((selectedVehicleTickAmount - originalVehicleAmount).toFixed(2))
  : 0;
const vehicleTickPreview =
  vehicleTickParityValid && !isConfirmedItinerary
  ? {
      items: vehicleTickItems,
      amount: selectedVehicleTickAmount,
      quantity: selectedVehicleTickQty,
      changed: vehicleTickChanged,
    }
  : undefined;
const vehicleTickFinancialTotals = vehicleTickChanged
  ? applyVehicleCostPreview(financialTotals, vehicleTickDifference)
  : financialTotals;
const vehicleTickIncludeByType = vehicleTickParityValid
  ? Object.fromEntries(vehicleTickItems.map((item) => [item.vehicleTypeId, item.included]))
  : {};

const profitStorageKey = quoteId
  ? `public-itinerary-profit:${quoteId}`
  : "";

const [displayProfitAmount, setDisplayProfitAmount] =
  React.useState(0);
const profitDirtyRef = React.useRef(false);
const profitRevisionRef = React.useRef(0);
const agentProfitSaveQueueRef = React.useRef<Promise<void>>(Promise.resolve());
const [savedAgentPricing, setSavedAgentPricing] = React.useState<{
  profit: number;
  finalSellingPrice: number | null;
} | null>(null);

const roleId = getAuthenticatedRoleId();
const canViewAgentProfit = roleId === USER_ROLES.ADMIN || roleId === USER_ROLES.AGENT;

React.useEffect(() => {
  const planId = Number(itinerary?.planId || 0);
  if (!canViewAgentProfit || planId <= 0) return;
  let disposed = false;
  void api(`/itineraries/${planId}/agent-profit`, { cache: "no-store" })
    .then((data: any) => {
      if (disposed) return;
      const profit = Number(data?.profit ?? 0);
      const final = data?.finalSellingPrice == null ? null : Number(data.finalSellingPrice);
      if (!Number.isFinite(profit) || profit < 0) return;
      if (!profitDirtyRef.current) {
        setSavedAgentPricing({ profit, finalSellingPrice: final });
        setDisplayProfitAmount(profit);
        window.dispatchEvent(new CustomEvent("dvi-profit-server-loaded", {
          detail: { key: `public-itinerary-profit:${itinerary?.quoteId || quoteId}`, value: profit },
        }));
      }
    })
    .catch((error: unknown) => {
      console.error("Could not load saved agent profit", error);
    });
  return () => { disposed = true; };
}, [canViewAgentProfit, itinerary?.planId]);

React.useEffect(() => {
  if (!profitStorageKey) {
    setDisplayProfitAmount(0);
    return;
  }

  const readSavedProfit = () => {
    const savedProfit = Number(
      window.localStorage.getItem(profitStorageKey) || 0,
    );

    setDisplayProfitAmount(
      Number.isFinite(savedProfit) && savedProfit >= 0
        ? savedProfit
        : 0,
    );
  };

  readSavedProfit();

  const handleProfitChange = (event: Event) => {
    const customEvent = event as CustomEvent<{
      key?: string;
      value?: string;
    }>;

    if (
      customEvent.detail?.key !== profitStorageKey
    ) {
      return;
    }

    const nextProfit = Number(
      customEvent.detail?.value || 0,
    );

    profitDirtyRef.current = true;
    profitRevisionRef.current += 1;
    setDisplayProfitAmount(
      Number.isFinite(nextProfit) && nextProfit >= 0
        ? nextProfit
        : 0,
    );
  };

  window.addEventListener(
    "dvi-profit-change",
    handleProfitChange,
  );

  return () => {
    window.removeEventListener(
      "dvi-profit-change",
      handleProfitChange,
    );
  };
}, [profitStorageKey]);

const safeProfitAmount = Math.max(
  0,
  Number(displayProfitAmount || 0),
);

const baseDisplayNetPayable =
  Number(financialTotals.netPayable || 0);

const displayFinancialTotals = {
  ...financialTotals,

  totalAmount:
    Number(financialTotals.totalAmount || 0) +
    safeProfitAmount,

  netPayable:
    baseDisplayNetPayable +
    safeProfitAmount,
};
const {
  overallTripCostWithHotels,
  specialInstructionsText,
  earlyArrivalPreferenceMessage,
} = useItinerarySummaryValues({
  netPayable: displayFinancialTotals.netPayable,

  overallCost: itinerary?.overallCost,

  itinerary:
    itinerary as Record<string, unknown> | null,
});

const [
  liveFinalSellingPrice,
  setLiveFinalSellingPrice,
] = React.useState<number | null>(null);

React.useEffect(() => {
  const planId = Number(itinerary?.planId || 0);
if (
  !isAgentLogin ||
  planId <= 0 ||
  !profitDirtyRef.current ||
  liveFinalSellingPrice === null ||
  vehicleTickChanged
) return;

  const revision = profitRevisionRef.current;
  const profit = safeProfitAmount;
  const finalPrice = liveFinalSellingPrice;
  const timer = window.setTimeout(() => {
    // Serialize saves. An earlier, slower request must never overwrite
    // the last amount typed by the Agent.
    agentProfitSaveQueueRef.current = agentProfitSaveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (revision !== profitRevisionRef.current) return;
        const response = await api(`/itineraries/${planId}/agent-profit`, {
          method: "PATCH",
          body: { profit, finalSellingPrice: finalPrice },
        }) as { profit?: number; finalSellingPrice?: number | null };
        if (revision !== profitRevisionRef.current) return;
        setSavedAgentPricing({
          profit: Number(response?.profit ?? profit),
          finalSellingPrice: Number(response?.finalSellingPrice ?? finalPrice),
        });
        profitDirtyRef.current = false;
      })
      .catch((error: unknown) => {
        if (revision !== profitRevisionRef.current) return;
        console.error("Failed to save Agent Profit", error);
        toast.error("Agent Profit was not saved. Check the local API and try again.");
      });
  }, 750);
  return () => window.clearTimeout(timer);
}, [
  isAgentLogin,
  itinerary?.planId,
  safeProfitAmount,
  liveFinalSellingPrice,
  vehicleTickChanged,
]);

// ✅ Para should use recommendation GROUPS, not first 4 random hotels
const paraRecommendations = useParaRecommendations(hotelDetails);

const clipboardWorkflow = useItineraryClipboardWorkflow({
  quoteId,
  itineraryPreference,
  itinerary,
  hotelDetails,
  activeHotelGroupType,
  selectedHotelTotal,
  setActiveHotelGroupType,
  setClipboardRatesVisible,
  clipboardModal,

  clipboardType,
  setClipboardType,
  paraRecommendations,
  selectedHotels,
  setSelectedHotels,
  setClipboardModal,
  shouldShowHotels,
  shouldShowVehicles,
  computedVehicleAmount,
  computedVehicleQty,
  isAgentLogin,
  selectedClipboardLegs,

  selectedClipboardHotelOptions:
    mediaShareState.selectedClipboardHotelOptions,

clipboardIncludeSections:
  mediaShareState.clipboardIncludeSections,

currentOverallTripCost:
  liveFinalSellingPrice !== null
    ? liveFinalSellingPrice
    : Number(overallTripCostWithHotels),

liveGuideCost,
liveActivityCost,
});
const {
  handleClipboardMode,
} = clipboardWorkflow;

const currentClipboardQuoteId = String(
  quoteId || itinerary?.quoteId || "",
);

const clipboardLegs = [
  ...previousLegs.map((leg, index) => ({
    key: `previous-${leg.actualQuoteId}`,
    label: `Previous Leg ${index + 1}`,
    quoteId: leg.actualQuoteId,
    details: leg.details,
  })),

  ...(itinerary
    ? [
        {
          key: `current-${currentClipboardQuoteId}`,
          label: "Current Leg",
          quoteId: currentClipboardQuoteId,
          details: itinerary,
        },
      ]
    : []),
];

const handleClipboardModeWithLegSelection = (
  mode: ItineraryClipboardMode,
) => {
  /*
   * Keep the historical direct clipboard flow for
   * normal single Hotel / Hotel + Vehicle itineraries.
   *
   * Transportation Only must use the same Complete
   * Itinerary workflow as multi-leg so that the
   * Vehicle Only senior-format clipboard is used for
   * both single and multi-leg itineraries.
   */
  if (
    !previousLegs.length &&
    !isVehicleOnlyItinerary
  ) {
    handleClipboardMode(mode);
    return;
  }

  setPendingClipboardMode(mode);
  setClipboardType(mode);

  const defaultSelection: Record<string, boolean> = {};

  previousLegs.forEach((leg) => {
    defaultSelection[
      `previous-${leg.actualQuoteId}`
    ] = true;
  });

  defaultSelection[
    `current-${String(
      quoteId || itinerary?.quoteId || "",
    )}`
  ] = true;

  mediaShareState.setSelectedClipboardLegs(
    defaultSelection,
  );

  mediaShareState.setClipboardIncludeSections({
    itinerary: true,
    hotels: true,
    vehicles: true,
    activities: true,
    entryTickets: true,
    costSummary: true,
  });

  mediaShareState.setClipboardLegModal(true);
};

const handleClipboardLegPreview = async () => {
  if (!pendingClipboardMode) {
    return;
  }

  try {
    await clipboardWorkflow.handlePreviewClipboard();
  } catch (error) {
    console.error(
      "Complete itinerary clipboard preview failed",
      error,
    );
  }
};
const handleClipboardLegContinue = async () => {
  if (!pendingClipboardMode) {
    return;
  }

  const mode = pendingClipboardMode;

  try {
    // Keep the selected clipboard mode in sync.
    setClipboardType(mode);

    // Perform the actual clipboard copy.
    await clipboardWorkflow.handleCopyClipboard();

    // Only close the Complete Itinerary modal after the copy action finishes.
    mediaShareState.setClipboardLegModal(false);
    setPendingClipboardMode(null);
  } catch (error) {
    console.error("Complete itinerary clipboard copy failed", error);
  }
};
  useItineraryArrivalPolicyHydration({ itinerary, hotelDetails, setLastArrivalPolicyDecisionKey });

  const quotationState = useItineraryQuotationState({ itinerary, financialTotals });
  const {
    confirmQuotationModal, setConfirmQuotationModal, setVoucherModal,
    incidentalHistoryRefreshToken, setIncidentalModal,
    walletTopUpAmount, setWalletTopUpAmount, walletTopUpRemark, setWalletTopUpRemark,
    agentInfo, prebookData, setPrebookData, isPrebooking,
    isOpeningConfirmQuotation,
    setWalletBalance, setWalletBalanceAmount, setShowWalletTopUpPanel, setWalletShortfallAmount,
    setIsWalletTopUpSubmitting, setHasAcceptedUpdatedPrice, setConfirmOccupanciesTemplate,
    confirmRequiredAmount, isWalletInsufficientForConfirm, confirmRoomCount, confirmPassengerMix,
    confirmOccupancyPreview, defaultPassenger, getPassengerFieldError,
  } = quotationState;
const {
  handleDownloadPluckCard,
  handleDownloadInvoice,
  handleDownloadDetailedVoucher,
} = useItineraryDocumentActions(
  Number(itinerary?.planId || 0),
  Number(itineraryPreference || 0),
);

const handleOpenVoucher = () => {
  const preference = Number(itineraryPreference || 0);

  if (
    [1, 2].includes(preference) ||
    (isAgentLogin && preference === 3)
  ) {
    void handleDownloadDetailedVoucher();
    return;
  }

  setVoucherModal(true);
};
  const { hotelSaveFunctionRef, isMountedRef, currentFetchRef, latestRouteRequestRef, switchedRouteRef } = useItineraryPageRefs();
  const shouldEnableWalletTopUpOnConfirm = confirmQuotationModal === true && Boolean(agentInfo?.agent_id);
  const TBO_SESSION_WINDOW_MS = 35 * 60 * 1000;
  const quotationHotelContext = useItineraryQuotationHotelContext({
    selectedHotelBookings,
    hotelDetails,
    activeHotelGroupType,
    prebookData,
    requiresHotelBookingFlow,
    shouldShowHotels,
    itineraryPlanId: itinerary?.planId,
    setHotelDetails,
    setSelectedHotelBookings,
    setActiveHotelGroupType,
    setPrebookData,
    setHasAcceptedUpdatedPrice,
    setConfirmOccupanciesTemplate,
  });
  const {
    requiresDetailedPassengerFlow, hasPrebookPriceChanged, prebookHotelEntries,
    nonTboSelectedHotelEntries, externalStayEntries, prebookDataRef,
  } = quotationHotelContext;

  const hotelDataWorkflow = useItineraryHotelDataWorkflow({
    routeState,
    hotelWorkflowState,
    hotelSelectionState,
    setActiveHotelListTotal,
    quoteId,
    itineraryPlanId: Number(itinerary?.planId || 0),
    hotelDetails,
    cacheRouteHotelDetails,
    fetchCompleteHotelDetails,
    loadHotelDetailsForItinerary,
    hotelSaveFunctionRef,
    // Existing itinerary pages must not refresh supplier availability during
    // mount/reload. That is a mutating operation and can replace a persisted
    // mixed-room allocation with the supplier's default allocation. Availability
    // refresh remains explicit through Reset/Check Availability actions.
    enableAutomaticValidation: false,
  });
  const {
    handleHotelGroupTypeChange, handleResetHotels, handleShowOfflineHotels, handleRemoveHotelSelection, acknowledgeHotelAvailabilityChanges, refreshHotelAvailability, hotelAvailabilityChangeSummary, refreshHotelData, refreshVehicleData, refreshSelectedHotelRates,
    handleCancelVoucherItems, handleCancelVoucherSingle, handleCreateVoucher, handleGetSaveFunction,
    setCancelModalOpen, handleHotelSelectionsChange, previewTemporarySelectionCost,
  } = hotelDataWorkflow;

  const preparedPageWorkflow = useItineraryPreparedPageWorkflow({
    routeState,
    hotelWorkflowState,
    hotelSelectionState,
    hotelDetails,
   initialHotelDetails: embeddedLeg
  ? undefined
  : locationState.initialHotelDetails as any,

initialHotelDetailsAt: embeddedLeg
  ? undefined
  : locationState.initialHotelDetailsAt,

initialHotelReset: !embeddedLeg &&
  Boolean((location.state as any)?.skipInitialHotelAvailabilityValidation),
    quoteId,
    pathname: location.pathname,
    isMountedRef,
    latestRouteRequestRef,
    currentFetchRef,
    switchedRouteRef,
    autoLoadStartedQuotes,
    pushPageLoaderStage,
    getDetailsDeduped,
    loadHotelDetailsForItinerary,
    cacheRouteHotelDetails,
    partialSave,
  });
    const {
    loadPreparedItineraryPage,
  } = preparedPageWorkflow;

  /**
   * ⚡ Lazy-load hotel details when needed (e.g., when user opens hotel selection)
   * This prevents the initial page load from making the unnecessary second API call
   */
  const ensureHotelDetailsLoaded = useEnsureHotelDetailsLoaded({
    quoteId,
    itinerary,
    hotelDetails,
    setHotelDetails,
    setLoadingHotels,
    loadHotelDetailsForItinerary,
  });
  const routeMutationWorkflow = useItineraryRouteMutationWorkflow({
    routeState,
    hotelWorkflowState,
    hotspotState,
    deletionState,
    itinerary,
    hotelDetails,
    quoteId,
    shouldShowHotels,
    requiresHotelBookingFlow,
    addHotspotModalOpen: addHotspotModal.open,
    selectedHotspotAnchor,
    normalizeAvailableHotspots,
    getRouteTimeUpdateEstimateMs,
    startRouteTimeProgress,
    stopRouteTimeProgress,
    pushRouteProgressStage,
  });
  const {
    handleDeleteHotspot,
    handleRebuildRoute,
    applyRouteTimePatch,
    handleUpdateRouteTimesDirect: handleUpdateRouteTimesDirectFromHook,
    persistArrivalPolicyDecision,
    transportEarlyArrivalDialog,
    closeTransportEarlyArrivalDialog,
    confirmTransportEarlyArrival,
    routeRestrictionError,
    setRouteRestrictionError,
  } = routeMutationWorkflow;

  const openDeleteHotspotModal = (
    planId: number,
    routeId: number,
    routeHotspotId: number,
    masterHotspotId: number,
    hotspotName: string,
    isManualHotspot: boolean = false,
  ) => {
    setDeleteHotspotModal({
      open: true,
      planId,
      routeId,
      routeHotspotId,
      masterHotspotId,
      hotspotName,
      hotspotWasPrebuilt: !isManualHotspot,
    });
  };

  const activityGuideWorkflow = useItineraryActivityGuideWorkflow({
    activityState,
    guideState,
    deletionState,
    routeState,
    itinerary,
    quoteId,
    readOnly: effectiveReadOnly,
    shouldShowHotels,
    setActiveHotelListTotal,
  });
  const {
    openAddActivityModal,
    handleAddActivity,
    handleDeleteActivity,
    getSelectedPreviewActivity,
    handleOpenPreviewAllHotspots,
    handlePreviewActivity,
    openDeleteActivityModal,
    openGuideModal,
    handleAddGuideClick,
    handleWholeItineraryGuideClick,
    getGuideAssignmentForDay,
    isGuidePriceAvailableForDay,
    isAttractionCoveredByGuide,
    handleSaveGuideAssignment,
    handleDeleteGuideAssignment,
  } = activityGuideWorkflow;

  const openAddHotspotModal = useAddHotspotModalController({
    itinerary,
    previewRequestIdRef,
    resetManualHotspotPreviewState,
    normalizeAvailableHotspots,
    setAddHotspotModal,
    setActivePreviewHotspotId,
    setAddedInModalHotspotIds,
    setSelectedHotspotAnchor,
    setSelectedFitHotspot,
    setTriedFitHereAnchors,
    setFitHereModal,
    setAutoFitHereModal,
    setLoadingHotspots,
    setExcludedHotspotIds,
    setHotspotFilterMeta,
    setAvailableHotspots,
    setSelectedHotspotIds,
  });

  // DVI TE: restore Fit Here after creating a master hotspot, without adding it to the route.
  const dviFitHereRestoreHandled = useRef<string | null>(null);
  useEffect(() => {
    if (!isTravelExpertUIAccount() || !itinerary?.planId) return;
    const returnedState = location.state as { dviFitHereRestore?: {
      planId?: number; routeId?: number; locationId?: number | null;
      locationName?: string; anchor?: HotspotAnchor | null;
      searchQuery?: string; hotspotName?: string;
    } } | null;
    const restore = returnedState?.dviFitHereRestore;
    if (!restore) return;
    const planId = Number(restore.planId);
    const routeId = Number(restore.routeId);
    const locationId = Number(restore.locationId || 0);
    if (planId !== Number(itinerary.planId) || !Number.isSafeInteger(routeId) || routeId <= 0) return;
    if (!itinerary.days.some((day) => Number(day.id) === routeId)) return;
    const key = String(location.key) + ':' + String(planId) + ':' + String(routeId);
    if (dviFitHereRestoreHandled.current === key) return;
    dviFitHereRestoreHandled.current = key;

    void openAddHotspotModal(
      planId, routeId, locationId, String(restore.locationName || ''),
      restore.anchor ?? null,
    ).then(() => {
      hotspotState.setHotspotSearchQuery(String(restore.hotspotName || restore.searchQuery || '').trim());
    });

    const nextState = { ...returnedState };
    delete nextState.dviFitHereRestore;
    navigate(location.pathname + location.search, {
      replace: true,
      state: Object.keys(nextState).length ? nextState : null,
    });
  }, [itinerary, location.key, location.state, location.pathname, location.search,
      navigate, openAddHotspotModal, hotspotState.setHotspotSearchQuery]);

  const fitHereWorkflow = useItineraryFitHereWorkflow({
    hotspotState,
    deletionState,
    routeState,
    itinerary,
    quoteId,
    selectedFitHotspot,
    selectedFitHereDay,
    addHotspotModal,
    fitHereModal,
    availableHotspots,
    shouldShowHotels,
    buildFitHereAnchorForTimelineRow,
    startFitHereProgressTimer,
    stopFitHereProgressTimer,
    resetManualHotspotPreviewState,
    resetManualHotspotPreviewStateButKeepActiveHotspot,
  });
  const {
    buildFitHereAnchorKey, handleSelectFitHotspot, handleFitHereClick, handleAutoPreviewFitHere,
    handleFitHereCancel, handleRetryFitHere, handleConfirmFitHere, getFitHereRefreshScrollStorageKey,
  } = fitHereWorkflow;
  const hotspotMutationWorkflow = useItineraryHotspotMutationWorkflow({
    hotspotState,
    deletionState,
    routeState,
    previewModel: hotspotPreviewViewModel,
    selectedHotspotAnchor,
    selectedHotspotId,
    groupPreviewResolution: hotspotState.groupPreviewResolution,
    pendingPriorityReplacementHotspotId: hotspotPreviewViewModel.pendingPriorityReplacementHotspotId,
    addHotspotModal,
    itinerary,
    quoteId,
    readOnly: effectiveReadOnly,
    shouldShowHotels,
    isDestinationSideManualPreview: hotspotPreviewViewModel.isDestinationSideManualPreview,
    resetManualHotspotPreviewState,
    resetManualHotspotPreviewStateButKeepActiveHotspot,
    getManualTimingPolicyFromPreview,
    filterAvailableHotspotsForAnchor,
  });
  const {
    handlePreviewHotspot, handleRemovePreviewHotspot, handleConfirmPriorityReplacement,
    handleCancelPriorityReplacement, handleBuildMatrixAndPreviewAgain, handleAddHotspot,
  } = hotspotMutationWorkflow;

  const { toImgSrc, openGalleryModal, openVideoModal } = useMediaModalController({
    setGalleryModal,
    setGalleryActiveIdx,
    setVideoModal,
  });
  const hotelSelectionWorkflow = useItineraryHotelSelectionWorkflow({
    hotelWorkflowState,
    hotelSelectionState,
    quotationState,
    routeState,
    prebookDataRef,
    quoteId,
    readOnly: effectiveReadOnly,
    shouldShowHotels,
    ensureHotelDetailsLoaded,
    parseDisplayTimeToHms,
    isEarlyMorningTime,
    normalizeDateToYmd,
    buildArrivalPolicyDecisionKey,
    parseStaahSearchReference,
    isSupplierBookableHotel,
    getSafeErrorMessage,
  });
  const {
    resolveArrivalPolicyForArrivalTimeChange, handleArrivalDateTimeChange,
    openHotelSelectionModal, handleSelectHotelFromSearch,
  } = hotelSelectionWorkflow;

  // A supplier-rate refresh is request-scoped. Re-select the same room/meal
  // through the authoritative selection mutation so the itinerary and the
  // next Hold request both use the fresh supplier booking reference.
  const refreshSelectedHotelRatesForQuotation = useCallback(async (payload: {
    routeId: number;
    provider: string;
    hotelCode: string;
  }) => {
    const refreshed = await refreshSelectedHotelRates(payload) as Record<string, unknown> | null;
    const provider = String(payload.provider || "").trim().toLowerCase().replace(/^vsr$/, "tbo");
    if (provider !== "tbo") return refreshed;

    const current = selectedHotelBookings[Number(payload.routeId)] as Record<string, any> | undefined;
    const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
    const normalizeMeal = (value: unknown) => {
      const raw = String(value ?? "").trim();
      return raw ? normalize(normalizeMealPlanLabel(raw)) : "";
    };
    const currentRoomType = normalize(
      current?.roomType || current?.roomTypeName || current?.selectedRateOption?.roomType ||
      current?.selectedPriceSnapshot?.roomType || current?.roomSelections?.[0]?.roomType,
    );
    const currentMealPlan = normalizeMeal(
      current?.mealPlan || current?.mealPlanCode || current?.selectedRateOption?.mealPlan ||
      current?.selectedPriceSnapshot?.mealPlan || current?.roomSelections?.[0]?.mealPlan,
    );
    const currentRooms = Array.isArray(current?.roomSelections) ? current.roomSelections : [];
    const currentRoomSignature = currentRooms.map((room: Record<string, unknown>) => [
      normalize(room?.roomType),
      normalizeMeal(room?.mealPlan || room?.mealPlanCode),
    ].join("|")).sort().join(";");

    const refreshedHotels = Array.isArray(refreshed?.hotels) ? refreshed.hotels as Record<string, any>[] : [];
    const candidates = refreshedHotels.flatMap((hotel) => {
      const nestedRates = Array.isArray(hotel.rateOptions) ? hotel.rateOptions : [];
      return nestedRates.length
        ? nestedRates.map((rate: Record<string, unknown>) => ({ ...hotel, ...rate, rateOption: rate }))
        : [hotel];
    });
    const matches = candidates.filter((candidate) => {
      const roomSelections = Array.isArray(candidate.roomSelections) ? candidate.roomSelections : [];
      const roomSignature = roomSelections.map((room: Record<string, unknown>) => [
        normalize(room?.roomType || room?.roomTypeName),
        normalizeMeal(room?.mealPlan || room?.mealPlanCode),
      ].join("|")).sort().join(";");
      const roomType = normalize(
        candidate.roomType || candidate.roomTypeName || candidate.roomName || candidate.roomTypes?.[0]?.roomName ||
        roomSelections[0]?.roomType || roomSelections[0]?.roomTypeName,
      );
      const mealPlan = normalizeMeal(
        candidate.mealPlan || candidate.mealPlanCode || candidate.meal_plan_code ||
        roomSelections[0]?.mealPlan || roomSelections[0]?.mealPlanCode,
      );
      const sameRooms = currentRoomSignature && roomSignature
        ? currentRoomSignature === roomSignature
        : Boolean(currentRoomType && roomType && currentRoomType === roomType) &&
          Boolean(currentMealPlan && mealPlan && currentMealPlan === mealPlan);
      const sameProviderHotel = String(candidate.providerHotelCode || candidate.hotelCode || "").trim() === String(payload.hotelCode).trim();
      const bookingCode = String(candidate.bookingCode || candidate.searchReference || "").trim();
      return sameProviderHotel && sameRooms && Boolean(bookingCode);
    });

    if (!current || matches.length !== 1) {
      throw new Error(
        "Rates were refreshed, but the current room and meal plan could not be matched to one fresh rate. Use Change Hotel and select the desired available room before holding.",
      );
    }

    const currentRouteDate = String(current.checkInDate || current.routeDate || "").slice(0, 10);
    const selected = await handleSelectHotelFromSearch(matches[0], undefined, {
      planId: Number(itinerary?.planId || 0),
      routeId: Number(payload.routeId),
      routeDate: currentRouteDate,
      checkInDate: String(current.checkInDate || currentRouteDate).slice(0, 10),
      checkOutDate: String(current.checkOutDate || "").slice(0, 10),
      groupType: Number(current.groupType || activeHotelGroupType || 1),
    });
    if (!selected) {
      throw new Error("The refreshed rate could not be saved. Please use Change Hotel to select the current rate.");
    }
    return refreshed;
  }, [activeHotelGroupType, handleSelectHotelFromSearch, itinerary?.planId, refreshSelectedHotelRates, selectedHotelBookings]);

  const {
    handleWalletTopUpAndContinue,
    prepareWalletTopUpPanel,
    refreshConfirmWalletBalance,
    resetConfirmWalletTopUpPanel,
  } = useWalletTopUpController({
    shouldEnableWalletTopUpOnConfirm,
    quoteId: itinerary?.quoteId,
    planId: itinerary?.planId,
    agentInfo,
    walletTopUpAmount,
    walletTopUpRemark,
    confirmRequiredAmount,
    setWalletBalance,
    setWalletBalanceAmount,
    setShowWalletTopUpPanel,
    setWalletTopUpAmount,
    setWalletTopUpRemark,
    setWalletShortfallAmount,
    getWalletAmountFromResponse,
    formatCurrency,
    setIsWalletTopUpSubmitting,
    handleConfirmQuotation: (options) => handleConfirmQuotation(options),
  });

  const [offlinePanel, setOfflinePanel] = useState<{ host: HTMLElement; blocked: boolean; revision: number; ready: boolean; error?: string } | null>(null);
  const offlinePanelHost = useRef<HTMLElement | null>(null);
  const [offlinePanelBusy, setOfflinePanelBusy] = useState(false);
  const quotationConfirmationWorkflow = useItineraryQuotationConfirmationWorkflow({
    inlineGuestAutosave: Boolean(offlinePanel),
    routeState, quotationState, hotelSelectionState, hotelWorkflowState, hotelContext: quotationHotelContext,
    itinerary, hotelDetails, quoteId, requiresHotelBookingFlow, requiresDetailedPassengerFlow,
    canConfirmQuotation, isVehicleOnlyItinerary, shouldEnableWalletTopUpOnConfirm,
    tboSessionWindowMs: TBO_SESSION_WINDOW_MS, defaultExternalStayMessage: DEFAULT_EXTERNAL_STAY_MESSAGE,
    loadConfirmedHotelsFromDb, normalizeHotelProvider: normalizeHotelProvider as (hotel: Record<string, unknown>) => string,
    isSupplierBookableHotel: isSupplierBookableHotel as (hotel: Record<string, unknown>) => boolean,
    parseStaahSearchReference, getHotelSelectionAmount: getHotelSelectionAmount as (hotel: Record<string, unknown>) => number,
    inferHotelProvider: inferHotelProvider as (hotel: Record<string, unknown>) => string,
  walletTopUp: {
  handleWalletTopUpAndContinue,
  prepareWalletTopUpPanel,
  refreshConfirmWalletBalance,
  resetConfirmWalletTopUpPanel,
},
confirmRequiredAmount,
});
  const { openConfirmQuotationModal, holdHotels, holdHotel, resendHotelHold, saveGuestDetails, handleConfirmQuotation, holdRequests, refreshHoldRequests, vsrConfirmationReview, clearVsrConfirmationReview, inlineGuestPending, inlineGuestSaveError, retryInlineGuestSave } = quotationConfirmationWorkflow;
  const offlinePanelScope = { planId: Number(itinerary?.planId || 0), groupType: Number(activeHotelGroupType || itinerary?.selectedHotelGroupType || hotelDetails?.hotelTabs?.[0]?.groupType || 0) };
  const offlinePanelStartRef = useRef({ scope: offlinePanelScope, openConfirmQuotationModal });
  offlinePanelStartRef.current = { scope: offlinePanelScope, openConfirmQuotationModal };
  const registerOfflinePanel = useCallback((host: HTMLElement, planId: number, groupType: number) => {
    const current = offlinePanelStartRef.current;
    if (current.scope.planId !== planId || current.scope.groupType !== groupType || offlinePanelHost.current === host) return;
    offlinePanelHost.current = host;
    setOfflinePanel({ host, blocked: true, revision: 0, ready: false });
    // Defer opening until after the host is registered; avoids opening a second modal.
    void Promise.resolve().then(async () => {
      if (offlinePanelHost.current !== host) return;
      let success = false;
      try { success = await current.openConfirmQuotationModal({ inline: true }); } catch { /* expose failure below */ }
      if (offlinePanelHost.current !== host) { if (!offlinePanelHost.current) setConfirmQuotationModal(false); return; }
      setOfflinePanel(previous => previous?.host === host ? { ...previous, ready: success, error: success ? undefined : "Unable to prepare package booking." } : previous);
    });
  }, [setConfirmQuotationModal]);
  const unregisterOfflinePanel = useCallback((host: HTMLElement) => {
    if (offlinePanelHost.current !== host) return;
    offlinePanelHost.current = null;
    setOfflinePanel(null);
    setOfflinePanelBusy(false);
    setConfirmQuotationModal(false);
  }, [setConfirmQuotationModal]);
  const updateOfflinePanel = useCallback((host: HTMLElement, blocked: boolean, revision: number) => {
    setOfflinePanel(previous => previous?.host === host && (previous.blocked !== blocked || previous.revision !== revision) ? { ...previous, blocked, revision } : previous);
  }, []);
  const hotelConfirmationLinkConsumedRef = useRef(false);
  useEffect(() => {
    if (embeddedLeg) return;
    const params = new URLSearchParams(location.search);
    if (params.get("openHotelConfirmation") !== "1" || hotelConfirmationLinkConsumedRef.current || !itinerary?.planId) return;
    if (itinerary.onlineHotelCheckout && (!hotelDetails || loadingHotels)) return;
    hotelConfirmationLinkConsumedRef.current = true;
    void openConfirmQuotationModal().finally(() => {
      params.delete("openHotelConfirmation");
      const nextSearch = params.toString();
      navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ""}`, { replace: true });
    });
  }, [embeddedLeg, itinerary?.planId, itinerary?.onlineHotelCheckout, hotelDetails, loadingHotels, location.pathname, location.search, navigate, openConfirmQuotationModal]);
  const cancelHotelHold = useCallback(async (requestId: number, hotelierContact?: { name: string; phone: string }) => {
    try {
      await ItineraryService.cancelHotelBlock(requestId, hotelierContact);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || "");
      // The server uses this response only for a request already marked
      // CANCELLED or SUPERSEDED. Treat that race as an idempotent removal so
      // an outdated client snapshot cannot strand the replacement flow.
      if (!/this hotel hold request is no longer active\.?/i.test(message)) throw error;
      toast.info("This hotel hold was already removed. Continuing with the hotel change.");
    }
    // The cancellation endpoint is authoritative. A follow-up read failure
    // must not make the hotel replacement flow think the hold is still active
    // after the server has already cancelled it.
    const refreshResults = await Promise.allSettled([refreshHoldRequests(), refreshHotelData()]);
    const refreshFailed = refreshResults.some((result) => result.status === "rejected")
      || (refreshResults[1].status === "fulfilled" && refreshResults[1].value == null);
    if (refreshFailed) {
      toast.warning("Hotel hold cancelled. Status refresh failed; the hotel change will continue.");
      return;
    }
    toast.success("Hotel hold cancelled.");
  }, [refreshHoldRequests, refreshHotelData]);
  const acknowledgeHotelRelease = useCallback(async (requestId: number) => {
    await ItineraryService.acknowledgeHotelBlockRelease(requestId);
    await refreshHoldRequests();
    toast.success("Hotel release acknowledgement recorded.");
  }, [refreshHoldRequests]);
  useEffect(() => {
    if (!itinerary?.planId) return;
    void refreshHoldRequests().catch(() => undefined);
    const timer = window.setInterval(() => {
      void refreshHoldRequests().catch(() => undefined);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [itinerary?.planId, refreshHoldRequests]);

  useItineraryScrollEffects({
    anchorPrefix: embeddedLeg ? `leg-${itinerary?.planId}-` : "",
    itinerary,
    pendingScrollDayNumber,
    setPendingScrollDayNumber,
    getFitHereRefreshScrollStorageKey,
    stopRouteTimeProgress,
  });

  const routeOptionsWorkflow = useItineraryRouteOptionsWorkflow({
    itinerary,
    quoteId,
    activeRouteQuoteId,
    latestRouteOptions,
    routeState,
    hotelWorkflowState,
    hotelSelectionState,
    isConfirmedItinerary,
    shouldShowHotels,
    isMountedRef,
    latestRouteRequestRef,
    switchedRouteRef,
    currentFetchRef,
    loadAndCacheRouteHotelDetails,
    getDetailsDeduped,
    pushPageLoaderStage,
  });
  const { itineraryRouteOptions, handleItineraryRouteOptionClick } = routeOptionsWorkflow;

  const { handleCopyClipboard } = clipboardWorkflow;

const mediaDialogProps = useItineraryMediaDialogWorkflow({
  mediaShareState,
  routeState,
  deletionState,
  itineraryPreference,
  paraRecommendations,
  clipboardLegs,
  hotelTabs: hotelDetails?.hotelTabs || [],
  hotelSelectionState: hotelDetails?.hotelSelectionState || [],
  onClipboardLegPreview:
  handleClipboardLegPreview,

onClipboardLegContinue:
  handleClipboardLegContinue,
  selectedHotels,
  setSelectedHotels,
  handleCopyClipboard,
  quoteId,
});
  const quotationDialogProps = useItineraryQuotationDialogWorkflow({
    state: quotationState,
    itinerary,
    requiresHotelBookingFlow,
    shouldEnableWalletTopUpOnConfirm,
    confirmation: { confirmRequiredAmount, isWalletInsufficientForConfirm, confirmRoomCount, confirmPassengerMix, confirmOccupancyPreview, requiresDetailedPassengerFlow, isOpeningConfirmQuotation, isPrebooking, hasPrebookPriceChanged, canConfirmQuotation },
hotelContext: {
  hotelRows: quotationHotelContext.hotelRows,
  externalStayEntries,
  nonTboSelectedHotelEntries,
  prebookHotelEntries,
  holdRequests,
},
    actions: {
      handleWalletTopUpAndContinue,
      refreshConfirmWalletBalance,
      defaultPassenger,
      getPassengerFieldError,
      handleArrivalDateTimeChange,
      resetConfirmWalletTopUpPanel,
      handleConfirmQuotation,
      onHoldHotels: holdHotels,
      onHoldHotel: holdHotel,
      onResendHotelHold: resendHotelHold,
      onSaveGuestDetails: saveGuestDetails,
      refreshHoldRequests,
      requestHotelListChange: (routeId, routeDate) => {
        returnToQuotationAfterHotelChangeRef.current = true;
        hotelWorkflowState.requestHotelListChange(routeId, routeDate);
      },
      onViewHotelVoucher: handleCreateVoucher,
      onRefreshSelectedHotel: refreshSelectedHotelRatesForQuotation,
      onCancelHotelHold: cancelHotelHold,
      onAcknowledgeHotelRelease: acknowledgeHotelRelease,
    },
  });
  const handleHotelChangeDialogClosed = useCallback((selectionApplied: boolean) => {
    if (!returnToQuotationAfterHotelChangeRef.current) return;
    returnToQuotationAfterHotelChangeRef.current = false;
    if (selectionApplied) setConfirmQuotationModal(true);
  }, [setConfirmQuotationModal]);
  const supportingDialogProps = useItinerarySupportingDialogWorkflow({
    itinerary,
    hotelWorkflowState,
    quotationState,
    hotspotState,
    deletionState,
    hotelSelectionWorkflow,
    hotelDataWorkflow,
    selectedFitHereDay,
    fitHereHandlers: {
      onManualClose: handleFitHereCancel,
      onManualConfirm: handleConfirmFitHere,
      onManualRetry: handleRetryFitHere,
      onAutomaticConfirm: (options, attempt) => { void handleConfirmFitHere(options, attempt); },
    },
 arrivalHandlers: {
  applyRouteTimePatch,
  persistArrivalPolicyDecision,
  resolveArrivalPolicyForArrivalTimeChange,
},
hotelHandlers: {
  handleSelectHotelFromSearch: async (hotel, mealPlan) => {
    await handleSelectHotelFromSearch(
      {
        ...hotel,
        canonicalHotelId: hotel.canonicalHotelId ?? undefined,
      },
      mealPlan,
    );
  },
},
});
  const { arrivalPolicyDialogProps, fitHereDialogProps, hotelDialogProps, ancillaryModalProps } = supportingDialogProps;
const publicShareGroupType = Number(
  activeHotelGroupType ??
  hotelDetails?.hotelTabs?.[0]?.groupType ??
  1
);

const {
  handleCopyLink,
  handleDownloadPdf,
  handleShareEmail,
} = useItineraryShareActions(
  setShareModal,
  Number(itinerary?.planId || 0),
  publicShareGroupType,
);
  const { addHotspotDialogProps } = useItineraryHotspotDialogWorkflow({
    hotspotState,
    previewModel: hotspotPreviewViewModel,
    itinerary,
    selectedFitHotspot,
    selectedHotspotAnchor,
    selectedHotspotId,
    selectedFitHereDay,
    selectedHotelMetaByRoute,
    destinationCityLabel: hotspotPreviewViewModel.destinationCityLabel,
    selectedPreviewCityContext: hotspotPreviewViewModel.selectedPreviewCityContext,
    excludedHotspotIds,
    isBuildingMatrix,
    isApplyingPreviewHotspot,
    hasManualOpeningOrTimingConflict,
    toImgSrc,
    openGalleryModal,
    openVideoModal,
    openDeleteHotspotModal,
    handleSelectFitHotspot,
    handlePreviewHotspot,
    handleAutoPreviewFitHere,
    handleBuildMatrixAndPreviewAgain,
    handleRemovePreviewHotspot,
    handleConfirmPriorityReplacement,
    handleCancelPriorityReplacement,
    handleAddHotspot,
    getFitHereSegmentLabel,
    getFitHereSegmentTime,
    buildFitHereAnchorForTimelineRow,
    renderFitHereButton,
    getManualTimingPolicyFromPreview,
    formatManualPolicyTime,
    extractTravelToFromText,
    parseDisplayMinutes,
    formatMinutesToDisplay,
    normalizeDurationAgainstDistance,
    formatPreviewDuration,
    backendStrategyLabel: hotspotPreviewViewModel.backendForceConflictState.selectedStrategyLabel,
    matrixBuildCommand: String(hotspotPreviewViewModel.matrixBuildSuggestion?.command || ""),
    isManualRelaxedRouteFitPolicy,
    toast,
    resetManualHotspotPreviewState,
    previewRequestIdRef,
  });

  if (location.pathname.startsWith("/confirmed-itinerary/")) {
    return null;
  }

  if ((!pageReady || loading) && !isApplyingRouteTimeUpdate) {
    return <ItineraryPageLoader stage={pageLoaderStage} detail={pageLoaderDetail} history={pageLoaderHistory} />;
  }

  if (error || !itinerary) {
    return <ItineraryDetailsErrorState error={error} planId={itinerary?.planId} />;
  }

  const modifyItineraryHref = buildItineraryModifyHref(itinerary.planId);
  const continueItineraryHref = itinerary.planId
  ? `/create-itinerary?continueFrom=${itinerary.planId}`
  : "/create-itinerary";
  // Hotel rows may be persisted without a destination label. Resolve the
  // display destination from every route representation available in the
  // itinerary payload before allowing the hotel table to render "-".
  const dayDestinationFallback = itinerary.days?.reduce<Record<number, string>>((acc, day) => {
    const rawDay = day as typeof day & {
      segments?: Array<Record<string, unknown>>;
      destination?: string;
      nextVisitingLocation?: string;
      next_visiting_location?: string;
      arrival?: string;
      arrival_location?: string;
      departure?: string;
      departure_location?: string;
    };
    const segmentValues = (Array.isArray(rawDay.segments) ? rawDay.segments : [])
      .slice()
      .reverse()
      .flatMap((segment: Record<string, unknown>) => [
        segment?.destination,
        segment?.to,
        segment?.toName,
        segment?.arrival,
        segment?.location,
        segment?.place,
      ]);
    const destination = [
      rawDay.destination,
      rawDay.nextVisitingLocation,
      rawDay.next_visiting_location,
      rawDay.arrival,
      rawDay.arrival_location,
      rawDay.departure,
      rawDay.departure_location,
      ...segmentValues,
    ]
      .map((value) => String(value || '').trim())
      .find((value) => value && !/^hotel$/i.test(value));
    if (destination) acc[Number(rawDay.dayNumber)] = destination;
    return acc;
  }, {});
  (hotelDetails?.hotelAvailability?.stayRoutes || []).forEach((route) => {
    const dayNumber = Number(route?.dayNumber || 0);
    const destination = String(route?.destination || '').trim();
    if (dayNumber > 0 && destination && !dayDestinationFallback[dayNumber]) {
      dayDestinationFallback[dayNumber] = destination;
    }
  });
const hotelDetailsMealPlanCode = (hotelDetails as (typeof hotelDetails & { meal_plan_code?: string }))?.meal_plan_code;
const itineraryMealPlanCode = (itinerary as typeof itinerary & { mealPlanCode?: string }).mealPlanCode;

const previousLegCount = previousLegs.length;

const currentLegVisible =
  visibleLegIndices === null ||
  visibleLegIndices.includes(previousLegCount);

const previousDaysOffset = previousLegs.reduce(
  (total, leg) =>
    total + Math.max(0, (leg.details.days?.length ?? 1) - 1),
  0
);

const effectiveDayDisplayOffset = embeddedLeg
  ? dayDisplayOffset
  : previousDaysOffset;

const canPreviewTrip = ["staging.dvi.travel", "localhost", "127.0.0.1"]
  .includes(window.location.hostname) && smartAdd?.wholeTrip &&
  !embeddedLeg && !effectiveReadOnly && !isConfirmedItinerary && !isImpersonationBrowserSession() &&
  currentLegVisible && Number(itineraryPreference) !== 1 && !!itinerary.days?.length &&
  !isSwitchingRouteOption && !isApplyingRouteTimeUpdate && !isRebuilding && !isImproving && !smartAdd.busy;
const improveAction = roleId !== USER_ROLES.ADMIN && !effectiveReadOnly && !isConfirmedItinerary && !embeddedLeg && !isImpersonationBrowserSession() &&
  itinerary.automaticOptimization?.enabled && Number(itineraryPreference) !== 1 && itinerary.days?.length ? (
    <Button type="button" variant="outline" size="sm" disabled={isImproving}
      onClick={() => void improveSightseeingWithAi()}>
      {isImproving ? "Optimizing sightseeing…" : "Improve with AI"}
    </Button>
  ) : undefined;

return <OfflineBookingPanelContext.Provider value={{ ...offlinePanelScope,
  ready: Boolean(offlinePanel?.ready), error: offlinePanel?.error,
  busy: isOpeningConfirmQuotation || isPrebooking || quotationState.isConfirmingQuotation || quotationState.isWalletTopUpSubmitting || offlinePanelBusy,
  guestPending: inlineGuestPending, guestError: inlineGuestSaveError, retryGuestSave: retryInlineGuestSave,
  leadGuest: { name: quotationState.guestDetails.name, salutation: quotationState.guestDetails.salutation },
  setLeadGuest: patch => { quotationState.setGuestDetails(previous => ({ ...previous, ...patch })); retryInlineGuestSave(); },
  closedHost: offlinePanel?.ready && !confirmQuotationModal ? offlinePanel.host : undefined,
  register: registerOfflinePanel, unregister: unregisterOfflinePanel, update: updateOfflinePanel,
}}><ItineraryDetailsPageView
      isConfirmedPresentation={isConfirmedPresentation}
      routeProgress={{
        visible: isApplyingRouteTimeUpdate || isRebuilding || isSwitchingRouteOption,
        isSwitchingRouteOption,
        routeProgressTitle,
        routeProgressDetail,
        routeProgressPercent: routeTimeProgressPercent,
        routeTimeEstimatedMs,
        routeProgressHistory,
      }}
travelSections={{
  isConfirmedPresentation,
  isAdminLogin,
  isAgentLogin,
  hideHeader: false,
   hideActions: embeddedLeg || isHistoricalRevision,
  hideCurrentLegContent: !embeddedLeg && !currentLegVisible,
  header: {
  improveSightseeingAction: canPreviewTrip && smartAdd ? <>
    <WholeTripAction key={smartAdd.plan} ref={tripLauncher} plan={smartAdd.plan} quote={itinerary.quoteId}
      hideLauncher={roleId === USER_ROLES.ADMIN} workflow={smartAdd} onSaved={() => window.location.reload()}
      routeForDay={day => { const matches = itinerary.days.filter(item => Number(item.dayNumber) === day); return matches.length === 1 ? Number(matches[0].id) : undefined; }} />
    {improveAction}
  </> : improveAction,
  embeddedLeg,
  legNumber,
  hideCurrentSummary: !embeddedLeg && !currentLegVisible,
  summaryStickyRef,
  itineraryRouteOptions,
  onPreviousLegsChange: setPreviousLegs,
  visibleLegIndices,
  onVisibleLegIndicesChange: setVisibleLegIndices,
  activeRouteQuoteId,
  quoteId,
  isSwitchingRouteOption,
  handleItineraryRouteOptionClick,
  itineraryPreference,
  scrollToVehicleList,
  scrollToHotelList,
  backToListHref: isHistoricalRevision ? "/latest-itinerary" :
    (embeddedLeg && journeyBackToListHref ? journeyBackToListHref :
      isTravelExpertUIAccount() && Number(itineraryPreference) === 2 && Number(itinerary.planId) > 0
        ? `/create-itinerary?id=${itinerary.planId}&dviPreference=vehicle`
        : modifyItineraryHref),
  itinerary,
isAgentLogin,
handleDownloadPluckCard,
handleOpenVoucher,
setVoucherModal,
setIncidentalModal,
modifyItineraryHref,
  canEditTripSummary: isTravelExpertUIAccount() && [2, 3].includes(Number(itineraryPreference)) &&
    !effectiveReadOnly && !isConfirmedItinerary && !embeddedLeg &&
    !isImpersonationBrowserSession() && !isSwitchingRouteOption &&
    !isApplyingRouteTimeUpdate && !isRebuilding,
handleDownloadInvoice,
  hotelReadOnly,
   overallTripCostWithHotels: isHistoricalRevision
    ? (
        isAgentLogin && savedAgentPricing?.finalSellingPrice != null
          ? savedAgentPricing.finalSellingPrice
          : Math.round(Number(itinerary.overallCost || 0))
      ).toFixed(2)
    : vehicleTickChanged
      ? (vehicleTickFinancialTotals.netPayable + safeProfitAmount).toFixed(2)
      : overallTripCostWithHotels,
},
     daysContext: {
  smartAdd: canPreviewTrip && smartAdd ? {
    ...smartAdd, openWholeTrip: (id?: number) => tripLauncher.current?.open(id),
  } : smartAdd,
  displayDays: Number(itineraryPreference || 0) === 1 ? [] : displayDays,
  dayDisplayOffset: effectiveDayDisplayOffset,
  anchorPrefix: embeddedLeg ? `leg-${itinerary.planId}-` : "",
  getDisplayDistances,
  getGuestFoodPreferenceText,
  itinerary,
          guideAssignments, readOnly: effectiveReadOnly, routeTimeReadOnly, guideAvailability, guideAvailabilityLoading, isGuidePriceAvailableForDay, getGuideAssignmentForDay, routeNeedsRebuild, summaryStickyHeight, isRebuilding, handleRebuildRoute, handleUpdateRouteTimesDirectFromHook, openSourcePreview, openAddHotspotModal, handleWholeItineraryGuideClick, handleAddGuideClick, openGuideModal, setDeleteGuideModal, destinationHotelDisplayName: hotspotPreviewViewModel.destinationHotelDisplayName, selectedHotelMetaByRoute, selectedHotelBookings, hotelDetails, hotelsForDisplay, hotelReadOnly, openDeleteHotspotModal, openAddActivityModal, openGalleryModal, openVideoModal, openDeleteActivityModal, toImgSrc, isAttractionCoveredByGuide, requestHotelListChange: hotelWorkflowState.requestHotelListChange, setRoomSelectionModal, toast, extractTravelFromToFromText, extractTravelToFromText },
        specialInstructionsText,
        earlyArrivalPreferenceMessage,
        transportEarlyArrivalDialog: {
          open: transportEarlyArrivalDialog.open,
          option: transportEarlyArrivalDialog.option,
          hotelName: transportEarlyArrivalDialog.hotelName,
          restMinutes: transportEarlyArrivalDialog.restMinutes,
          onOpenChange: closeTransportEarlyArrivalDialog,
          onConfirm: confirmTransportEarlyArrival,
        },
        hotelListRef,
        summaryStickyHeight,
         shouldShowHotels,
         loadingHotels: loadingHotels || isRebuildingHotels,
         hotelDetailsPresent: Boolean(hotelDetails),
        // The hotel pane must consume the complete top-level snapshot returned
        // by Reset/check-availability. hotelsForDisplay is intentionally
        // reduced for the itinerary summary and can collapse a continuous
        // stay to its first night.
        hotelList: { isHotelOnly: Number(itineraryPreference) === 1, loadOfflineBookingHotelDetails: !isConfirmedItinerary && quoteId ? () => fetchCompleteHotelDetails(quoteId) : undefined, anchorPrefix: embeddedLeg ? `leg-${itinerary.planId}-` : "", hotelListRef, summaryStickyHeight, hotels: hotelDetails?.hotels?.length ? hotelDetails.hotels : hotelsForDisplay, restrictedHotels: hotelDetails?.restrictedHotels || [], hotelTabs: hotelDetails?.hotelTabs || [], hotelSelectionState: hotelDetails?.hotelSelectionState || [], hotelIndex: hotelDetails?.hotelIndex || [], hotelRatesVisible: Boolean(hotelDetails?.hotelRatesVisible), showHotelMargins: Boolean(hotelDetails?.showHotelMargins), roomCount: Number(itinerary.roomCount || 1), adultCount: Number(itinerary.adults || 2), childCount: Number(itinerary.children || 0), infantCount: Number(itinerary.infants || 0), guestNationality: String(quotationState.guestDetails.nationality || 'IN'), extraBedCount: Number(itinerary.extraBed || 0), childWithBedCount: Number(itinerary.childWithBed || 0), childWithoutBedCount: Number(itinerary.childWithoutBed || 0), onToggleHotelRates: setClipboardRatesVisible, quoteId: quoteId!, planId: itinerary.planId, hotelHoldRequests: holdRequests, onRefreshHotelHoldRequests: refreshHoldRequests, onViewHotelVoucher: handleCreateVoucher, onCancelHotelHold: cancelHotelHold,
            hotelChangeRequest: hotelWorkflowState.hotelChangeRequest,
            onHotelChangeRequestHandled: () => hotelWorkflowState.setHotelChangeRequest(null),
            onHotelChangeDialogClosed: handleHotelChangeDialogClosed,
            onRefreshCommittedHotelSelection: hotelDataWorkflow.refreshCommittedHotelSelection,
            onResetHotels: handleResetHotels,
            selectedGroupType: activeHotelGroupType ?? itinerary.selectedHotelGroupType,
            onRemoveHotelSelection: handleRemoveHotelSelection,
            onRefreshSelectedHotel: refreshSelectedHotelRates, allowSelectedRateRefresh: true,
onShowOfflineHotels: handleShowOfflineHotels, onAcknowledgeAvailabilityChanges: acknowledgeHotelAvailabilityChanges, onRefreshHotelAvailability: refreshHotelAvailability, onGroupTypeChange: handleHotelGroupTypeChange, onGetSaveFunction: handleGetSaveFunction, readOnly: hotelReadOnly, isExpiredItinerary,
onCreateVoucher: isHistoricalRevision ? undefined : handleCreateVoucher,
onCancelVoucher: isHistoricalRevision ? undefined : handleCancelVoucherSingle,
onBulkCancelVouchers: isHistoricalRevision ? undefined : handleCancelVoucherItems,
onHotelSelectionsChange: handleHotelSelectionsChange, onTemporarySelectionCostPreview: previewTemporarySelectionCost, onTotalChange: setActiveHotelListTotal, hotelAvailability: hotelDetails?.hotelAvailability, hotelAvailabilityChangeSummary, hotelSearchRecoveryMessage:
  partialSave?.hotelSearch?.status === "FAILED" &&
  !(
    String(
      hotelDetails?.hotelAvailability?.availabilityState || ""
    )
      .trim()
      .toUpperCase() === "FRESH" ||
    (hotelDetails?.hotels?.length ?? 0) > 0 ||
    (hotelDetails?.hotelTabs?.length ?? 0) > 0 ||
    (hotelDetails?.hotelSelectionState?.length ?? 0) > 0
  )
    ? (
        partialSave.hotelSearch.message ||
        "The itinerary was saved, but hotel availability could not be checked."
      )
    : null, hotelPaginationMessage, isValidatingAvailability: isRebuildingHotels, pagination: hotelDetails?.pagination, routePagination: hotelDetails?.routePagination, hotelPageByGroupRoute, onLoadMore: handleHotelLoadMore, isLoadingMore: isLoadingMoreHotels, mealPlanCode: hotelDetailsMealPlanCode || itinerary?.meal_plan_code || itineraryMealPlanCode || itinerary?.mealPlan || '', dayDestinationFallback },
        shouldShowVehicles,
        hasVehicles: Boolean((itinerary.vehicles && itinerary.vehicles.length) || (itinerary.vehicleRateAvailability && itinerary.vehicleRateAvailability.length)),
       vehicleSection: {
  anchorPrefix: embeddedLeg ? `leg-${itinerary.planId}-` : "",
  vehicleListRef,
  summaryStickyHeight,
  vehicles: itinerary.vehicles,
  vehicleSelections:
    itinerary.vehicleSelections || [],
  vehicleRateAvailability:
    itinerary.vehicleRateAvailability,
  planId: itinerary.planId,
  dateRange: itinerary.dateRange,
  days: itinerary.days || [],
  canViewCostBreakdown,
  showVendorDetails: !isAgentLogin,
  onRefresh: refreshVehicleData,
    confirmedVehicleCostPreview:
    canPreviewConfirmedVehicles && vehicleTickHasExclusions
      ? { amount: selectedVehicleTickAmount, quantity: selectedVehicleTickQty }
      : undefined,

vehicleCostSelection: vehicleTickParityValid ? {
    includeByType: vehicleTickIncludeByType,
    onChange: (vehicleTypeId: number, included: boolean) => {
      const next = included
        ? excludedVehicleTypeIds.filter((id) => id !== vehicleTypeId)
        : excludedVehicleTypeIds.includes(vehicleTypeId)
          ? excludedVehicleTypeIds
          : [...excludedVehicleTypeIds, vehicleTypeId];
      setExcludedVehicleTypeIds(next);
      if (vehicleTickStorageKey) {
        try {
          window.sessionStorage.setItem(
            vehicleTickStorageKey,
            JSON.stringify({ signature: vehicleTickSignature, excluded: next }),
          );
        } catch {
          // Keep working in memory if browser storage is unavailable.
        }
      }
    },
  } : undefined,
},
        incidentalHistory:
  isConfirmedPresentation && !isAgentLogin && itinerary.planId
    ? {
        planId: itinerary.planId,
        refreshToken: incidentalHistoryRefreshToken,
      }
    : null,
      packageIncludes: itinerary.packageIncludes,
cost: {
  itinerary: {
    ...(displayItinerary || itinerary),
    agentSellingProfit: savedAgentPricing?.profit ?? 0,
    agentFinalSellingPrice: savedAgentPricing?.finalSellingPrice ?? null,
  },
  canViewCostBreakdown,
  financialTotals: isAgentLogin ? financialTotals : displayFinancialTotals,
  adminFinancialTotals: vehicleTickFinancialTotals,
  vehicleSelectionPreview: vehicleTickPreview,
  liveGuideCost,
  liveActivityCost,
  onFinalSellingPriceChange:
    setLiveFinalSellingPrice,
},
actions: { isConfirmedPresentation, onCopyClipboard: handleClipboardModeWithLegSelection, onDownloadPluckCard: handleDownloadPluckCard,onOpenVoucher: handleOpenVoucher,onOpenIncidentalExpenses: () => {
  if (!isAgentLogin) {
    setIncidentalModal(true);
  }
}, modifyItineraryHref, continueItineraryHref, onDownloadInvoice: handleDownloadInvoice, readOnly: effectiveReadOnly, isConfirmedItinerary, onExtendTrip: () => setCancelModalOpen(true), onConfirmQuotation: () => { void openConfirmQuotationModal(); }, isOpeningConfirmQuotation, canConfirmQuotation, isExpiredItinerary, itineraryDateRange: itinerary.dateRange,
onCopyLink: handleCopyLink,

onDownloadPdf: handleDownloadPdf,

itineraryPreference: Number(itineraryPreference),

pdfRecommendations: paraRecommendations.map(
  (item) => ({
    groupType: Number(item.groupType),
    label: item.label,
  }),
),

onShareEmail: handleShareEmail,
onBackToTop: () =>
  window.scrollTo({
    top: 0,
    behavior: "smooth",
  }), },
      }}
      activityGuideDialogs={{
        hotspotDelete: {
          open: deleteHotspotModal.open,
          title: "Delete Hotspot",
          description: <>Are you sure you want to delete "{deleteHotspotModal.hotspotName}"? This will also remove all associated activities.</>,
          deleting: isDeleting,
          onOpenChange: (open) => setDeleteHotspotModal({ ...deleteHotspotModal, open }),
          onCancel: () => setDeleteHotspotModal({ open: false, planId: null, routeId: null, routeHotspotId: null, masterHotspotId: null, hotspotName: "", hotspotWasPrebuilt: false }),
          onConfirm: handleDeleteHotspot,
        },
        activity: { context: { guestCounts: {
          adults: Number(itinerary?.adults ?? 0),
          children: Number(itinerary?.children ?? 0),
          infants: Number(itinerary?.infants ?? 0),
        }, addActivityModal, setAddActivityModal, loadingActivities, availableActivities, activityPreview, isAddingActivity, previewingActivityId, handlePreviewActivity, handleOpenPreviewAllHotspots, formatActivityDuration, formatActivityMoney, formatPreviewTime, getActivityTotalAmount, getSelectedPreviewActivity, handleAddActivity } },
        activityDelete: {
          open: deleteActivityModal.open,
          title: "Delete Activity",
          description: <>Are you sure you want to delete "{deleteActivityModal.activityName}"?</>,
          deleting: isDeletingActivity,
          onOpenChange: (open) => setDeleteActivityModal({ ...deleteActivityModal, open }),
          onCancel: () => setDeleteActivityModal({ open: false, planId: null, routeId: null, activityId: null, activityName: "" }),
          onConfirm: handleDeleteActivity,
        },
        guide: { guideModal, setGuideModal, formatDate: (value) => formatHeaderDate(value), onSave: handleSaveGuideAssignment },
        guideDelete: {
          open: deleteGuideModal.open,
          title: "Delete Guide",
          description: Number(deleteGuideModal.assignment?.guideType || 0) === 1 ? "Are you sure you want to remove this whole-itinerary guide assignment?" : "Are you sure you want to remove this guide assignment from the itinerary day?",
          deleting: deleteGuideModal.deleting,
          onOpenChange: (open) => { if (!deleteGuideModal.deleting) setDeleteGuideModal((prev) => ({ ...prev, open })); },
          onCancel: () => setDeleteGuideModal({ open: false, assignment: null, deleting: false }),
          onConfirm: () => void handleDeleteGuideAssignment(),
        },
      }}
      addHotspotDialog={{
        ...addHotspotDialogProps,
        list: {
          ...addHotspotDialogProps.list,
          onScheduleSelected: canScheduleSelected
            ? async selection => {
              const context = addHotspotDialogProps.list.returnContext;
              const submitted = await scheduleSelectedSightseeing(Number(context?.planId), Number(context?.routeId), selection);
              if (submitted) addHotspotDialogProps.onOpenChange(false);
              return submitted;
            } : undefined,
        },
      }}
      arrivalPolicyDialog={arrivalPolicyDialogProps}
      hotelDialogs={hotelDialogProps}
      mediaDialogs={mediaDialogProps}
      quotation={{
        open: confirmQuotationModal && (!offlinePanel || offlinePanel.ready),
        inlineHost: offlinePanel?.host,
        inlineBlocked: Boolean(offlinePanel && (offlinePanel.blocked || inlineGuestPending || inlineGuestSaveError)),
        inlineBookingRevision: offlinePanel?.revision,
        onInlineBusyChange: setOfflinePanelBusy,
        onOpenChange: (open) => {
          if (!open) clearVsrConfirmationReview();
          setConfirmQuotationModal(open);
        },
        ...quotationDialogProps,
        onlineHotelCheckout: itinerary.onlineHotelCheckout,
        offlineBookingScope: {
          planId: Number(itinerary.planId || 0),
          groupType: Number(activeHotelGroupType || itinerary.selectedHotelGroupType || hotelDetails?.hotelTabs?.[0]?.groupType || 0),
        },
        vsrConfirmationReview,
        clearVsrConfirmationReview,
        onApproveVsrFare: (approvalToken) => {
          void handleConfirmQuotation({ vsrBatchFareApprovalToken: approvalToken });
        },
        onReviewVsrRates: () => {
          clearVsrConfirmationReview();
          setConfirmQuotationModal(false);
          void refreshHotelAvailability();
        },
      }}
      fitHereDialogs={fitHereDialogProps}
      ancillaryModals={ancillaryModalProps}
      routeRestrictionError={routeRestrictionError}
      onCloseRouteRestrictionError={() => setRouteRestrictionError(null)}
    /></OfflineBookingPanelContext.Provider>;
};

export default ItineraryDetails;
