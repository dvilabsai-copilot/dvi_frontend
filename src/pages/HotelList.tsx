import { ApiError } from "@/lib/api";

/* eslint-disable @typescript-eslint/no-explicit-any */
// FILE: src/pages/itineraries/HotelList.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HotelAvailabilityReviewDialog, HotelRoomBatchPrices } from "./hotel-list/HotelAvailabilityReviewDialog";
import styles from "./HotelList.module.css";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertTriangle, Loader2, ArrowDown, ArrowUp, Edit } from "lucide-react";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import { HotelRoomSelectionModal } from "@/components/hotels/HotelRoomSelectionModal";
import type { StayExtensionPreviewResponse } from "@/services/itinerary";
import type { ItineraryHotelRow } from "./ItineraryDetails";
import type {
  HotelListProps,
  HotelRoomDetail,
  HotelSelectionUpdate,
  ManualRoomMealMismatchWarning,
  PendingHotelAction,
} from "./hotel-list/hotelList.types";
import { useHotelSelectionState } from "./hotel-list/useHotelSelectionState";
import { useHotelGroupTotals } from "./hotel-list/useHotelGroupTotals";
import { useHotelListRows } from "./hotel-list/useHotelListRows";
import { HotelListTable } from "./hotel-list/HotelListTable";
import { canChooseTboStay, getTboStayBlocks } from "./hotel-list/tboMultiDestinationStay.util";
import {
  getDuplicateTboRecommendationGroups,
  getSavedTboRecommendations,
  getTboRecommendationCandidates,
  type TboRecommendationCandidate,
} from "./hotel-list/tboRecommendationCandidates.util";
import { OfflineHotelBookingDialog } from "./hotel-list/OfflineHotelBookingDialog";
import {
  publishClipboardHotelListRows,
  resolveClipboardHotelRows,
} from "./itinerary-details/utils/clipboardHotelListSnapshot";
import { useHotelListActions } from "./hotel-list/useHotelListActions";
import { HotelListDialogs, type BatchHotelFareReview } from "./hotel-list/HotelListDialogs";
import { HotelierContactDialog } from "./itinerary-details/components/HotelierContactDialog";
import { MealPlanCell } from "./hotel-list/MealPlanCell";
import { createHotelRatesVisibilityStore, type HotelRatesVisibilityStore } from "./hotel-list/hotelRatesVisibility";
import { findActiveHotelHoldRequestForSelection } from "./itinerary-details/utils/hotelChangeHold.utils";
import { getHotelDetailsId } from "./itinerary-details/utils/hotelHoldEligibility.utils";
import { getSavedTboMultiBatchStay } from "./itinerary-details/utils/tboMultiBatchBookingSelection.utils";
import {
  formatCurrency,
  formatDisplayDate,
  findMatchingRoomMealInStay,
  getAutoSkipRoomMealMismatchMessage,
  getEffectiveRoomCount,
  getHotelAmountWithRooms,
  getHotelBaseAmount,
  getHotelDisplayAmount,
  getHotelDisplayAmountPerRoom,
  getHotelBaseAmountPerRoom,
  getSelectedHotelRoutePayable,
  getHotelOptionKey,
  getHotelPaneKey,
  findHotelRowForChangeRequest,
  getHotelsForStay,
  findHotelSelectionForStay,
  getHotelMealPlanValue as getClipboardSelectedMealPlan,
  getHotelRoomTypeValue as getClipboardSelectedRoomType,
  isOwnStayRow as isClipboardOwnStay,
  getAutoSelectableHotelsRespectingPreviousRoomMeal,
  getLowestRoomTypeAmount,
  getLowestRoomTypeBaseAmount,
  getMealPlanCodeOnly,
  getMealPlanDisplayLabel,
  getRoomMealDisplayLabel,
  getStayKey,
  getStaySortValue,
  isExternalStayRow,
  isPlaceholderHotel,
  isSameHotelIdentity,
  isSameRoomMealIdentity,
  isSelectableHotel,
  mergeHotelOptions,
  normalizeHotelStarCategory,
  normalizeMealPlanLabel,
  normalizeTextList,
  pickListFromKeys,
  hasSelectableHotelIdentity,
  sortStayGroupsByDate,
  toNumber,
  toMoneyNumber,
} from "./hotel-list/hotelList.utils";
import { OTHER_HOTELIER_PHONE_OPTION, splitHotelierPhoneOptions } from "./itinerary-details/utils/hotelierContact.utils";

const MountedHotelListTable = React.memo(
  HotelListTable,
  (previous, next) => {
    const before = previous.context;
    const after = next.context;
    const sharedStateUnchanged =
      before.activeGroupType === after.activeGroupType &&
      before.currentHotelRows === after.currentHotelRows &&
      before.selectedByGroup === after.selectedByGroup &&
      before.userSelectedByGroup === after.userSelectedByGroup &&
      before.hotelSelectionState === after.hotelSelectionState &&
      before.tboBatchStays === after.tboBatchStays &&
      before.readOnly === after.readOnly &&
      before.mealPlanCode === after.mealPlanCode &&
      before.isDraftTboGroup === after.isDraftTboGroup &&
      before.hotelIndex === after.hotelIndex &&
      (before.hotelIndex?.length || 0) === (after.hotelIndex?.length || 0) &&
      before.sharedHotelInventory === after.sharedHotelInventory &&
      (before.sharedHotelInventory?.length || 0) === (after.sharedHotelInventory?.length || 0) &&
      before.hotelPageByGroupRoute === after.hotelPageByGroupRoute &&
      before.selectedRoomTypeByHotel === after.selectedRoomTypeByHotel &&
      before.unsavedSelections === after.unsavedSelections &&
      before.isUpdatingHotel === after.isUpdatingHotel &&
      before.isSyncing === after.isSyncing &&
      before.expandedRowKey === after.expandedRowKey &&
      before.roomDetails === after.roomDetails &&
      before.selectedHotelId === after.selectedHotelId &&
      before.isExpiredItinerary === after.isExpiredItinerary &&
      before.allowSelectedRateRefresh === after.allowSelectedRateRefresh &&
      before.hotelSearchQuery === after.hotelSearchQuery &&
      before.hobseSearchResultsByPane === after.hobseSearchResultsByPane &&
      before.hobseSearchStatusByPane === after.hobseSearchStatusByPane &&
      before.loadingRowKey === after.loadingRowKey &&
      before.hotelChangeDialogPaneKey === after.hotelChangeDialogPaneKey &&
      before.hotelChangePaneHost === after.hotelChangePaneHost &&
      before.onBeforeConfirmHotelChange === after.onBeforeConfirmHotelChange &&
      before.onHotelChangeSelectionApplied === after.onHotelChangeSelectionApplied;

    // Visibility is controlled by the outer wrapper. A tab click does not
    // change any of the values above, so the mounted tables stay memoized.
    // Editor/card interactions do change the transient values above and must
    // rerender so the existing persistence flow remains visible immediately.
    return sharedStateUnchanged;
  },
);

const getAvailabilitySummaryKey = (summary: HotelListProps["hotelAvailabilityChangeSummary"]): string => {
  if (!summary?.hasChanges) return "";
  if (summary.previewId) return `preview:${summary.previewId}`;
  return `changes:${summary.changes.map((change) => [
    change.selectionId,
    change.routeId,
    change.groupType,
    change.changeType,
    change.previousPrice,
    change.currentPrice,
    change.current?.hotelName,
    change.current?.roomType,
    change.current?.mealPlan,
  ]).map((part) => part.join(":" )).sort().join("|")}`;
};

const addOneCalendarDay = (value: string): string => {
  const date = new Date(`${String(value || '').slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

type HotelRecommendationTabsProps = {
  hotelTabs: any[];
  mountedGroupTypes: number[];
  activeGroupType: number;
  isPending: boolean;
  setIsPending: (pending: boolean) => void;
  groupTotalsByType: Record<number, number>;
  tableContextsByGroup: Record<number, Record<string, any>>;
  styles: Record<string, string>;
  formatCurrency: (value: unknown) => string;
  onTotalChange?: (totalAmount: number) => void;
  onGroupChange: (groupType: number, tabTotal: number) => Promise<number | null>;
  previewRecommendations: TboRecommendationCandidate[];
  duplicateSavedGroups: number[];
  recommendationIdentityWarning: string | null;
  onChoosePreview: (offer: TboRecommendationCandidate) => Promise<void>;
  draftGroupTypes: number[];
  stayDestinations: string[];
  activeDraftGroup: number | null;
  onDraftGroupChange: (group: number | null) => void;
};

const HotelRatesToggle = React.memo(({
  store,
  styles,
}: {
  store: HotelRatesVisibilityStore;
  styles: Record<string, string>;
}) => {
  const showRates = React.useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  return (
    <>
      <span className="text-xs font-medium text-[#5d5f65]">Display Rates</span>
      <label className={styles["switch-label"]}>
        <input
          data-testid="display-hotel-rates"
          type="checkbox"
          checked={showRates}
          onChange={(event) => store.set(event.target.checked)}
          className={styles["switch-input"]}
        />
        <span className={styles["switch-toggle-slider"]}>
          <span className={styles["switch-on"]}></span>
        </span>
      </label>
    </>
  );
});

const HotelRecommendationTabs = React.memo<HotelRecommendationTabsProps>(({
  hotelTabs,
  mountedGroupTypes,
  activeGroupType,
  isPending,
  setIsPending,
  groupTotalsByType,
  tableContextsByGroup,
  styles,
  formatCurrency,
  onTotalChange,
  onGroupChange,
  previewRecommendations,
  duplicateSavedGroups,
  recommendationIdentityWarning,
  onChoosePreview,
  draftGroupTypes,
  stayDestinations,
  activeDraftGroup,
  onDraftGroupChange,
}) => {
  // Pending state is owned by HotelList and supplied as props, so both
  // recommendation switching and offline-booking actions share one lock.
  const [activePreviewGroup, setActivePreviewGroup] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const saving = useRef(false);
  const allTabs = [
    ...hotelTabs.map((tab, index) => ({
      groupType: toNumber(tab.groupType, index + 1),
      tab,
      offer: null as TboRecommendationCandidate | null,
      replacement: previewRecommendations.find((offer) =>
        offer.groupType === Number(tab.groupType) && Boolean(offer.replacesHotelCode)) || null,
      draft: false,
    })),
    ...previewRecommendations
      .filter((offer) => !hotelTabs.some((tab) => Number(tab.groupType) === offer.groupType))
      .map((offer) => ({ groupType: offer.groupType, tab: null, offer, replacement: null, draft: false })),
    ...draftGroupTypes
      .filter((groupType) => !hotelTabs.some((tab) => Number(tab.groupType) === groupType))
      .map((groupType) => ({
        groupType, tab: null, offer: null, replacement: null, draft: true,
      })),
  ].sort((a, b) => a.groupType - b.groupType);
  const currentPreview = allTabs.find((item) => item.groupType === activePreviewGroup)?.offer || null;
  const currentReplacement = !currentPreview && activePreviewGroup === null
    ? allTabs.find((item) => item.groupType === activeGroupType)?.replacement || null
    : null;

  const handleGroupChange = async (groupType: number, tabTotal: number) => {
    if (saving.current) return;
    setActivePreviewGroup(null);
    if (groupType === activeGroupType) return;
    saving.current = true;
    setIsPending(true);
    try {
      const savedTotal = await onGroupChange(groupType, tabTotal);
      if (savedTotal !== null) onTotalChange?.(savedTotal);
    } finally {
      saving.current = false;
      setIsPending(false);
    }
  };

  return (
    <div className="relative" aria-busy={isPending}>
      {isPending && (
        <div
          className="absolute inset-0 z-20 flex items-start justify-center rounded-lg bg-white/70 pt-24 backdrop-blur-[1px]"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 rounded-md bg-white px-4 py-3 text-sm font-medium text-[#4a4260] shadow-md">
            <Loader2 className="h-4 w-4 animate-spin text-[#7c3aed]" aria-hidden="true" />
            Saving hotel package…
          </div>
        </div>
      )}
      <div
        className={`${styles["hotel-list-nav"]} overflow-x-auto`}
        role="tablist"
        aria-label="Hotel recommendation packages"
      >
        {allTabs.map(({ groupType: tabGroupType, tab, offer, draft }) => {
          const tabTotal = offer ? offer.supplierFare : groupTotalsByType[tabGroupType] || 0;
          const recommendationLabel = `Recommended #${tabGroupType}`;
          const tabAmountLabel = draft ? "Select hotels for both stays"
            : offer ? `${formatCurrency(offer.supplierFare)} supplier estimate`
            : tabTotal > 0 ? formatCurrency(tabTotal) : "Unavailable";
          const isActive = draft ? activeDraftGroup === tabGroupType
            : activeDraftGroup === null && (offer
              ? activePreviewGroup === tabGroupType
              : activePreviewGroup === null && tabGroupType === activeGroupType);
          return (
            <button
              key={tabGroupType}
              data-testid={`hotel-recommendation-${tabGroupType}`}
              data-group-type={String(tabGroupType)}
              onClick={() => {
                setPreviewError(null);
                if (draft) {
                  setActivePreviewGroup(null);
                  onDraftGroupChange(tabGroupType);
                } else {
                  onDraftGroupChange(null);
                  if (offer) setActivePreviewGroup(tabGroupType);
                  else void handleGroupChange(tabGroupType, tabTotal);
                }
              }}
              disabled={isPending}
              className={`${styles["nav-link"]} ${isActive ? styles["active"] : ""} disabled:opacity-50 disabled:cursor-not-allowed`}
              role="tab"
              aria-selected={isActive}
              aria-label={`${recommendationLabel}, ${tabAmountLabel}`}
            >
              <span className="flex min-w-[150px] flex-col items-start gap-0.5">
                <span className="font-semibold">{recommendationLabel}</span>
                <span data-testid="hotel-recommendation-total" className="text-xs">{tabAmountLabel}</span>
                {draft ? (
                  <span className="text-[10px] opacity-75">Draft · No price or booking yet</span>
                ) : offer ? (
                  <span className="text-[10px] opacity-75">Available search alternative · Not selected</span>
                ) : duplicateSavedGroups.includes(tabGroupType) ? (
                  <span className="text-[10px] text-amber-800">Repeated saved hotel · needs replacement</span>
                ) : tab?.targetAmount != null ? (
                  <span className="text-[10px] opacity-75">Target {formatCurrency(tab.targetAmount)}</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      {recommendationIdentityWarning && (
        <p role="alert" className="mt-2 text-xs text-amber-800">{recommendationIdentityWarning}</p>
      )}
      {hotelTabs.length < 4 && previewRecommendations.length === 0 && draftGroupTypes.length === 0 && !recommendationIdentityWarning && (
        <p className="mt-2 text-xs text-amber-700">Only saved recommendations are shown. No additional complete same-hotel supplier search offers were found in the retained availability snapshot. Do not create empty recommendation tabs; recheck availability if you need alternatives.</p>
      )}
      {duplicateSavedGroups.length > 0 && (
        <p className="mt-2 text-xs text-amber-800">Recommended {duplicateSavedGroups.map((group) => `#${group}`).join(" and ")} currently repeat an already-selected hotel. The displayed saved totals are not independent hotel alternatives until those groups are replaced.</p>
      )}

      {activeDraftGroup !== null && (
        <p role="status" className="mt-3 rounded-md border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">
          Recommended #{activeDraftGroup} is not saved yet. Choose one verified supplier hotel
          for every destination stay ({stayDestinations.join(" → ")}) from the Hotel List.
          Each hotel must cover all requested rooms for its entire stay. The package total
          appears only after all stays are saved and priced by the backend.
        </p>
      )}
      {currentReplacement && (
        <section className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-4" aria-label={`Replace repeated Recommended #${currentReplacement.groupType}`}>
          <p className="font-semibold text-amber-950">Recommended #{currentReplacement.groupType} repeats another saved hotel.</p>
          <p className="mt-1 text-sm text-amber-900">Distinct available option: {currentReplacement.hotelName} — {currentReplacement.roomType} · {currentReplacement.mealPlan.toUpperCase() === "EP" ? "EP / Room only (no breakfast)" : currentReplacement.mealPlan}</p>
          <p className="mt-1 text-sm text-amber-900">{formatCurrency(currentReplacement.supplierFare)} supplier search estimate for the entire stay. This is not the final selling price.</p>
          <p className="mt-1 text-xs text-amber-900">Nothing changes unless you explicitly replace this saved group. The server will revalidate both 6+2 supplier batches and recalculate the actual quotation.</p>
          <button
            type="button"
            className="mt-3 rounded-md border border-amber-600 px-3 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50"
            disabled={isPending}
            onClick={async () => {
              setIsPending(true);
              setPreviewError(null);
              try { await onChoosePreview(currentReplacement); }
              catch (error) { setPreviewError(error instanceof Error ? error.message : "Could not replace this recommendation."); }
              finally { setIsPending(false); }
            }}
          >
            Replace Recommended #{currentReplacement.groupType} with {currentReplacement.hotelName}
          </button>
          {previewError && <p role="alert" className="mt-2 text-sm text-red-700">{previewError}</p>}
        </section>
      )}

      {currentPreview && (
        <section className="mt-3 rounded-lg border border-violet-200 bg-white p-4" aria-label={`Recommended #${currentPreview.groupType} hotel preview`}>
          <p className="font-semibold text-slate-900">{currentPreview.hotelName}</p>
          <p className="mt-1 text-sm text-slate-700">{currentPreview.roomType} · {currentPreview.mealPlan.toUpperCase() === "EP" ? "EP / Room only (no breakfast)" : currentPreview.mealPlan}</p>
          <p className="mt-1 text-sm text-slate-700">{formatCurrency(currentPreview.supplierFare)} — previously searched supplier fare for all rooms and the entire stay, not a final quotation</p>
          <p className="mt-1 text-xs text-amber-800">This alternative is not saved or booked. Selection rechecks every supplier batch, then creates this recommendation only if the same hotel and rates validate.</p>
          <button
            type="button"
            className="mt-3 rounded-md border border-violet-500 px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-50"
            disabled={isPending}
            onClick={async () => {
              setIsPending(true);
              setPreviewError(null);
              try { await onChoosePreview(currentPreview); }
              catch (error) { setPreviewError(error instanceof Error ? error.message : "Could not save this recommendation."); }
              finally { setIsPending(false); }
            }}
          >
            Save as Recommended #{currentPreview.groupType}
          </button>
          {previewError && <p role="alert" className="mt-2 text-sm text-red-700">{previewError}</p>}
        </section>
      )}
      {!currentPreview && mountedGroupTypes.map((groupType) => (
        <div
          key={`hotel-group-view-${groupType}`}
          hidden={groupType !== (activeDraftGroup ?? activeGroupType)}
          aria-hidden={groupType !== (activeDraftGroup ?? activeGroupType)}
        >
          <MountedHotelListTable context={tableContextsByGroup[groupType]} />
        </div>
      ))}
    </div>
  );
});


// DVI_HOTEL_PANE_STAY_OPEN_V6: preserve intentionally opened hotel list if
// the Itinerary Details parent recreates this component during a data refresh.
// Holds only a transient pane identity, never hotel/booking/pricing data.
const dviOpenHotelPaneByItinerary = new Map<string, string>();

export const HotelList: React.FC<HotelListProps> = ({
  bottomOfflineBookingTriggerContainer,
  loadOfflineBookingHotelDetails,
  hotels,
  restrictedHotels = [],
  hotelTabs,
  hotelSelectionState = [],
  hotelIndex = [],
  hotelRatesVisible,
  showHotelMargins = false,
  hotelAvailability,
  hotelAvailabilityChangeSummary,
  hotelSearchRecoveryMessage,
  isValidatingAvailability = false,
  quoteId, // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Receive quoteId from parent
  planId, // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Receive planId from parent
  onRefreshSelectedHotel,
  allowSelectedRateRefresh = false,
  onRemoveHotelSelection,
  onRefreshHotelAvailability,
  onResetHotels,
  onAcknowledgeAvailabilityChanges,
  onShowOfflineHotels,
  selectedGroupType,
  onGroupTypeChange,
  onGetSaveFunction,
  readOnly = false, // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ NEW: Default to edit mode
  isExpiredItinerary = false,
  onCreateVoucher, // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ NEW: Callback for voucher creation
  onCancelVoucher,
  onBulkCancelVouchers,
  hotelHoldRequests = [],
  onRefreshHotelHoldRequests,
  onViewHotelVoucher,
  onCancelHotelHold,
  onTemporarySelectionCostPreview,
  onTotalChange, // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ NEW: Callback for total amount changes
  roomCount = 1,
  adultCount: itineraryAdultCount,
  childCount: itineraryChildCount,
  infantCount: itineraryInfantCount,
  guestNationality,
  extraBedCount = 0,
  childWithBedCount = 0,
  childWithoutBedCount = 0,
  onHotelSelectionsChange, // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ NEW: Callback for selections
  dayDestinationFallback = {},
  pagination,
  routePagination,
  hotelPageByGroupRoute = {},
  onLoadMore,
  isLoadingMore = false,
  hotelPaginationMessage,
  mealPlanCode,
  offlineVisibleRouteIds = [],
  hotelChangeRequest = null,
  onHotelChangeRequestHandled,
  onHotelChangeDialogClosed,
}) => {
  const isAgentLogin =
    getAuthenticatedRoleId() === USER_ROLES.AGENT;
  const supportsTboRoomBatches = !readOnly && Number(roomCount) >= 7 && Number(roomCount) <= 25;

  const getExpandedRouteId = (): number => {
    if (!expandedRowKey) return 0;
    const [routeIdText] = expandedRowKey.split('::');
    return toNumber(routeIdText, 0);
  };

  const getSelectedHotelAmount = (selectedHotel?: ItineraryHotelRow | HotelRoomDetail | null): number => {
    if (!selectedHotel) return 0;
    return getHotelDisplayAmount(selectedHotel);
  };

  const validateAutoHotelSelection = useCallback(async (hotel: ItineraryHotelRow) => {
    const providerValue = String(hotel.provider || "").trim().toLowerCase();
    if (providerValue !== "staah" && providerValue !== "axisrooms") {
      return { blocked: false };
    }
    const provider = providerValue as "staah" | "axisrooms";

    const preview = await ItineraryService.previewHotelStayExtension(planId, {
      routeId: toNumber(hotel.itineraryRouteId, 0),
      provider,
      hotelCode: String(hotel.hotelCode || hotel.hotelId || "").trim(),
      hotelName: String(hotel.hotelName || "").trim() || undefined,
      roomId: String((hotel as any).roomId || "").trim() || undefined,
      rateId: String((hotel as any).rateId || "").trim() || undefined,
      roomSelections: Array.isArray((hotel as any).roomSelections)
        ? (hotel as any).roomSelections
        : undefined,
      roomType: String(hotel.roomType || "").trim() || undefined,
      mealPlan: String(hotel.mealPlan || "").trim() || undefined,
      checkInDate: String(hotel.checkInDate || hotel.date || "").trim(),
    });

    return {
      // Automatic choices are merged into continuous supplier stays later. A
      // hotel is therefore eligible only when both the selected night and the
      // full continuous stay can be booked.
      blocked: Boolean(
        preview.blocked ||
        !preview.canBookSingleNight ||
        (preview.nights > 1 && !preview.canBookMultiNight),
      ),
      message: preview.restrictionConflicts?.map((conflict) => conflict.message).join(" | "),
    };
  }, [planId]);

  // Active tab = current group_type from backend. Keep this state above the
  // selection hook because automatic validation must be scoped to this group.
  const [localGroupType, setLocalGroupType] = useState<number | null>(null);
  const [draftRecommendationGroup, setDraftRecommendationGroup] = useState<number | null>(null);
  const [isChangingHotelGroup, setIsChangingHotelGroup] = useState(false);
  const requestedGroupType = selectedGroupType ?? localGroupType;
  const activeGroupType = hotelTabs?.some((tab) => Number(tab.groupType) === requestedGroupType)
    ? requestedGroupType
    : hotelTabs?.[0]?.groupType ?? null;

  // Saved recommendation tabs are authoritative. Missing tabs can show only
  // verified supplier SEARCH ALTERNATIVES, never invented selected/booking rows.
  // Read the existing persisted inventory without resetting selected hotels.
  const [tboRecommendationPreviews, setTboRecommendationPreviews] = useState<TboRecommendationCandidate[]>([]);
  const sortedStayRoutes = [...(hotelAvailability?.stayRoutes || [])].sort((a, b) =>
    String(a.date || "").localeCompare(String(b.date || "")),
  );
  const firstStayRouteId = Number(sortedStayRoutes[0]?.routeId || hotels[0]?.itineraryRouteId || 0);
  const firstStayDate = String(sortedStayRoutes[0]?.date || hotels[0]?.checkInDate || hotels[0]?.date || "").slice(0, 10);
  const committedGroupTypes = (hotelTabs || []).map((tab) => Number(tab.groupType || 0)).sort((a, b) => a - b).join("|");
  // Each recommendation is a whole itinerary PACKAGE: one Mangalore hotel
  // plus one Udupi hotel. They must NOT be compared as if one hotel covers
  // every route night. Unsaved slots remain drafts with no invented totals.
  const stayBlocksForRecommendation = getTboStayBlocks(
    hotelAvailability?.stayRoutes || [], hotelSelectionState || [], Number(activeGroupType || 1),
  );
  const hasMultipleHotelStays = Number(roomCount) >= 7 && Number(roomCount) <= 25 &&
    stayBlocksForRecommendation.length > 1;
  const draftGroupTypes = hasMultipleHotelStays && !readOnly
    ? [1, 2, 3, 4].filter((groupType) =>
        !(hotelTabs || []).some((tab) => Number(tab.groupType) === groupType))
    : [];
  const [duplicateSavedRecommendationGroups, setDuplicateSavedRecommendationGroups] = useState<number[]>([]);
  const [recommendationIdentityWarning, setRecommendationIdentityWarning] = useState<string | null>(null);
  useEffect(() => {
    if (hasMultipleHotelStays) {
      // The one-hotel-per-recommendation matcher is valid only for a SINGLE
      // continuous stay. Different properties across destinations are expected.
      setTboRecommendationPreviews([]);
      setDuplicateSavedRecommendationGroups([]);
      setRecommendationIdentityWarning(null);
      return;
    }
    if (readOnly || Number(roomCount) < 7 || Number(roomCount) > 25 ||
        !quoteId || !hotelTabs?.length || !firstStayRouteId || !/^\d{4}-\d{2}-\d{2}$/.test(firstStayDate)) {
      setTboRecommendationPreviews([]);
      setDuplicateSavedRecommendationGroups([]);
      setRecommendationIdentityWarning(null);
      return;
    }
    let active = true;
    // Two separate reads are essential: the unfiltered server snapshot owns
    // ALL previously saved group identities; the paged source owns only genuine
    // supplier search offers. The currently visible group's hotels cannot
    // establish which properties were selected in the other packages.
    void Promise.all([
      ItineraryService.getPersistedHotelDetails(quoteId),
      ItineraryService.getPersistedHotelDetails(quoteId, 1, 100, 1, firstStayRouteId, true),
    ]).then(([persisted, offersResponse]) => {
      if (!active) return;
      const saved = getSavedTboRecommendations(persisted);
      const savedGroups = new Set(saved.map((selection) => selection.groupType));
      const expectedGroups = committedGroupTypes.split("|").map(Number).filter((g) => g >= 1 && g <= 4);
      if (expectedGroups.some((group) => !savedGroups.has(group))) {
        // Fail closed: showing a duplicate or incorrect recommendation is
        // worse than requiring a refresh of the persisted selection metadata.
        setTboRecommendationPreviews([]);
        setDuplicateSavedRecommendationGroups([]);
        setRecommendationIdentityWarning("Could not verify the selected hotel identity for every saved recommendation. Refresh the itinerary before creating or replacing alternatives.");
        return;
      }
      const duplicates = getDuplicateTboRecommendationGroups(saved);
      const inventory = Array.isArray(offersResponse.hotels) ? offersResponse.hotels : [];
      setDuplicateSavedRecommendationGroups(duplicates);
      setRecommendationIdentityWarning(null);
      setTboRecommendationPreviews(getTboRecommendationCandidates({
        inventory,
        requestedRooms: Number(roomCount),
        anchorRouteId: firstStayRouteId,
        checkInDate: firstStayDate,
        usedGroupTypes: expectedGroups,
        selectedHotelCodes: saved.map((selection) => selection.hotelCode),
        savedRecommendations: saved,
      }));
    }).catch((error: unknown) => {
      if (!active) return;
      setTboRecommendationPreviews([]);
      setDuplicateSavedRecommendationGroups([]);
      setRecommendationIdentityWarning(error instanceof Error ? error.message : "Could not check existing saved recommendations.");
    });
    return () => { active = false; };
  }, [readOnly, roomCount, quoteId, committedGroupTypes,
      firstStayRouteId, firstStayDate, hotelAvailability?.searchRunId, hotelTabs?.length,
      hasMultipleHotelStays]);
  // Keep the last rendered subtotal for each package so switching tabs does
  // not replace a previously verified table total with an older server tab
  // amount while that package is hidden.
  const [observedGroupTotals, setObservedGroupTotals] = useState<Record<number, number>>({});
  // The parent-provided selection state is already authoritative. Mirroring it
  // into local state caused an update loop when an empty fallback array was
  // recreated by the parent after unconfirm/reset.
  const committedHotelSelectionState = hotelSelectionState;

  const completeHotelsForList = useMemo(() => {
    const rows = [...hotels];
    const inventory = Array.isArray(hotelAvailability?.sharedHotelInventory)
      ? hotelAvailability.sharedHotelInventory as ItineraryHotelRow[]
      : [];
    console.info("[HotelInventoryDisplay] shared inventory " + JSON.stringify({
      count: inventory.length,
      arbour: inventory
        .filter((row: any) => /arbour/i.test(String(row?.hotelName || '')))
        .slice(0, 12)
        .map((row: any) => ({
          hotel: row.hotelName,
          routeId: row.itineraryRouteId || row.routeId,
          routeIds: row.routeIds,
          date: row.date || row.checkInDate,
          roomOptions: Array.isArray(row.rateOptions) ? row.rateOptions.length : 0,
        })),
    }));
    const dateOf = (row: any) => String(
      row?.date || row?.checkInDate || row?.itineraryRouteDate || row?.itinerary_route_date || '',
    ).slice(0, 10);
    const routeOf = (row: any) => Number(row?.itineraryRouteId || row?.routeId || row?.itinerary_route_id || 0);
    const covered = new Set(rows.map((row) => `${routeOf(row)}::${dateOf(row)}`));

    // The Reset response owns the complete shared inventory. If a compact
    // display transformation omitted a route, add one real inventory anchor
    // for that route so the pane still renders every night. This is only a
    // display fallback; provider, rate, and selection fields are untouched.
    (hotelAvailability?.stayRoutes || []).forEach((route: any) => {
      const routeId = Number(route?.routeId || 0);
      const date = String(route?.date || '').slice(0, 10);
      if (!routeId || !date || covered.has(`${routeId}::${date}`)) return;
      const candidate = inventory.find((row) => routeOf(row) === routeId && dateOf(row) === date);
      const fallback = candidate || ({
        itineraryRouteId: routeId,
        routeId,
        routeIds: [routeId],
        date,
        day: `Day ${Number(route?.dayNumber || 0)} | ${date}`,
        dayNumber: Number(route?.dayNumber || 0),
        destination: String(route?.destination || '').trim(),
        hotelId: 0,
        hotelName: '',
        provider: 'live',
        availabilityStatus: 'UNAVAILABLE',
        availabilityMessage: 'Hotel availability is being loaded',
        isSelectable: false,
      } as ItineraryHotelRow);
      rows.push({
        ...fallback,
        itineraryRouteId: routeId,
        routeId,
        routeIds: [routeId],
        date,
        day: `Day ${Number(route?.dayNumber || 0)} | ${date}`,
        dayNumber: Number(route?.dayNumber || 0),
        destination: String(route?.destination || fallback.destination || '').trim(),
      });
      covered.add(`${routeId}::${date}`);
    });
    return rows;
  }, [hotelAvailability?.sharedHotelInventory, hotelAvailability?.stayRoutes, hotels]);

  const {
    selectedByGroup,
    setSelectedByGroup,
    userSelectedByGroup,
    setUserSelectedByGroup,
    localHotels,
    setLocalHotels,
    localRestrictedHotels,
    setLocalRestrictedHotels,
  } = useHotelSelectionState({
    hotels: completeHotelsForList,
    restrictedHotels,
    planId,
    activeGroupType,
    hotelSelectionState: committedHotelSelectionState,
    validateAutoHotelSelection,
    helpers: {
      getStayKey,
      getHotelOptionKey,
      isSelectableHotel,
      isPlaceholderHotel,
      getHotelAmountWithRooms,
      findMatchingRoomMealInStay,
      sortStayGroupsByDate,
      getAutoSelectableHotelsRespectingPreviousRoomMeal,
    },
  });

  const [pendingHotelRemoval, setPendingHotelRemoval] = useState<{
    hotelDetailsId: number;
    routeId: number;
    routeIds: number[];
    groupType: number;
    hotelName: string;
    routeDate: string;
  } | null>(null);
  const [isRemovingHotel, setIsRemovingHotel] = useState(false);

  const handleConfirmHotelRemoval = useCallback(async () => {
    if (!pendingHotelRemoval || !onRemoveHotelSelection || isRemovingHotel) return;
    setIsRemovingHotel(true);
    try {
      await onRemoveHotelSelection({ hotelDetailsId: pendingHotelRemoval.hotelDetailsId });
      const removedRouteIds = new Set(pendingHotelRemoval.routeIds);
      setSelectedByGroup((previous) => {
        const next = { ...previous };
        const group = { ...(next[pendingHotelRemoval.groupType] || {}) };
        Object.entries(group).forEach(([key, row]) => {
          const routeId = Number((row as any)?.itineraryRouteId || (row as any)?.routeId || 0);
          if (removedRouteIds.has(routeId)) delete group[key];
        });
        next[pendingHotelRemoval.groupType] = group;
        return next;
      });
      setUserSelectedByGroup((previous) => {
        const next = { ...previous };
        const group = { ...(next[pendingHotelRemoval.groupType] || {}) };
        Object.entries(group).forEach(([key, row]) => {
          const routeId = Number((row as any)?.itineraryRouteId || (row as any)?.routeId || 0);
          if (removedRouteIds.has(routeId)) delete group[key];
        });
        next[pendingHotelRemoval.groupType] = group;
        return next;
      });
      setPendingHotelRemoval(null);
      toast.success("Hotel removed. The stay will be arranged externally.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove hotel");
    } finally {
      setIsRemovingHotel(false);
    }
  }, [isRemovingHotel, onRemoveHotelSelection, pendingHotelRemoval, setSelectedByGroup, setUserSelectedByGroup, toast]);

  const { getSelectedHotelsForGroup, getGroupTotal } = useHotelGroupTotals({
    localHotels,
    selectedByGroup,
    userSelectedByGroup,
    recommendationTabs: hotelTabs,
    hotelSelectionState: committedHotelSelectionState,
    activeRouteIds: (hotelAvailability?.stayRoutes || []).map((route) => toNumber(route.routeId, 0)),
    activeStayRoutes: (hotelAvailability?.stayRoutes || []).map((route) => ({
      routeId: toNumber(route.routeId, 0),
      date: String(route.date || "").slice(0, 10),
    })),
    helpers: {
      getStayKey,
      getHotelOptionKey,
      sortStayGroupsByDate,
      isSelectableHotel,
      findMatchingRoomMealInStay,
      getAutoSelectableHotelsRespectingPreviousRoomMeal,
      isPlaceholderHotel,
      getHotelAmountWithRooms,
    },
  });

  const resolveHotelRestriction = (
    hotel?: Partial<ItineraryHotelRow> | Partial<HotelRoomDetail> | null,
    groupTypeHint?: number | null,
  ): { blocked: boolean; reason: string } => {
    if (!hotel) {
      return { blocked: true, reason: 'Hotel is not available for selection.' };
    }

    const directAvailabilityStatus = String((hotel as any)?.availabilityStatus || '').trim().toUpperCase();
    const directReason = String((hotel as any)?.availabilityMessage || '').trim();
    if (directAvailabilityStatus === 'NOT_BOOKABLE' || directAvailabilityStatus === 'NO_SUPPLIER_AVAILABILITY') {
      return {
        blocked: true,
        reason: directReason || 'This hotel cannot be selected for the chosen stay.',
      };
    }

    const routeId = toNumber((hotel as any)?.itineraryRouteId ?? (hotel as any)?.itinerary_route_id ?? (hotel as any)?.routeId, 0);
    const hotelId = toNumber((hotel as any)?.hotelId ?? (hotel as any)?.hotel_id ?? (hotel as any)?.id, 0);
    const hotelCode = String((hotel as any)?.hotelCode || hotelId || '').trim();
    const provider = String((hotel as any)?.provider || '').trim().toLowerCase();
    const roomType = String((hotel as any)?.roomTypeName || (hotel as any)?.roomType || '').trim();
    // Restriction lookup is part of a manual selection attempt. The source
    // package on a shared inventory row must never become the target package.
    const groupType = toNumber(groupTypeHint ?? activeGroupType, 0);

    const localMatch = localHotels.find((row) => {
      if (routeId > 0 && toNumber((row as any)?.itineraryRouteId, 0) !== routeId) return false;
      if (groupType > 0 && toNumber((row as any)?.groupType, 0) !== groupType) return false;

      const rowProvider = String((row as any)?.provider || '').trim().toLowerCase();
      const rowHotelCode = String((row as any)?.hotelCode || (row as any)?.hotelId || '').trim();
      const rowRoomType = String((row as any)?.roomType || '').trim();

      const sameProvider = provider ? rowProvider === provider : true;
      const sameHotel = hotelCode ? rowHotelCode === hotelCode : true;
      const sameRoomType = roomType ? rowRoomType === roomType : true;

      return sameProvider && sameHotel && sameRoomType;
    });

    const matchedAvailabilityStatus = String((localMatch as any)?.availabilityStatus || '').trim().toUpperCase();
    const matchedReason = String((localMatch as any)?.availabilityMessage || '').trim();
    if (matchedAvailabilityStatus === 'NOT_BOOKABLE' || matchedAvailabilityStatus === 'NO_SUPPLIER_AVAILABILITY') {
      return {
        blocked: true,
        reason: matchedReason || 'This hotel cannot be selected for the chosen stay.',
      };
    }

    if (!isSelectableHotel(localMatch as any) && localMatch) {
      return {
        blocked: true,
        reason: matchedReason || 'This hotel cannot be selected for the chosen stay.',
      };
    }

    return { blocked: false, reason: '' };
  };

  const getRoomTypeDisplay = (hotel: any): React.ReactNode => {
    if (isExternalStayRow(hotel)) {
      return <span className="text-slate-400">{hotel?.displayRoomType || '-'}</span>;
    }

    return hotel?.roomType || hotel?.roomTypeName || '-';
  };

  const getMealPlanDisplay = (hotel: any): React.ReactNode => {
    if (isExternalStayRow(hotel)) {
      return <span className="text-slate-400">{hotel?.displayMealPlan || '-'}</span>;
    }

    return getMealPlanDisplayLabel(hotel as Record<string, unknown>);
  };

  const getRoomMealWarningLabel = (hotel: any): string => {
    const roomType = String(hotel?.roomType || hotel?.roomTypeName || 'Room').trim();
    const mealPlanCode = getMealPlanCodeOnly(hotel?.mealPlan);
    return `${roomType} / ${mealPlanCode}`;
  };

  const findManualRoomMealMismatchWarning = (
    selectedHotel: HotelRoomDetail,
    groupType: number,
  ): ManualRoomMealMismatchWarning | null => {
    const selectedRouteId = toNumber(
      (selectedHotel as any).itineraryRouteId ??
        (selectedHotel as any).itinerary_route_id ??
        (selectedHotel as any).routeId,
      0,
    );

    if (!selectedRouteId) {
      return null;
    }

    const sameHotelSelections = Object.values(selectedByGroup[groupType] || {})
      .filter((hotel: any) => {
        const routeId = toNumber(hotel?.itineraryRouteId || hotel?.routeId, 0);
        if (!routeId || routeId === selectedRouteId) {
          return false;
        }

        if (!isSameHotelIdentity(hotel, selectedHotel)) {
          return false;
        }

        return isSelectableHotel(hotel);
      })
      .sort((a: any, b: any) => getStaySortValue(a).localeCompare(getStaySortValue(b)));

    const mismatchHotel = sameHotelSelections.find((hotel: any) => {
      return !isSameRoomMealIdentity(hotel, selectedHotel);
    });

    if (!mismatchHotel) {
      return null;
    }

    return {
      enabled: true,
      previousLabel: getRoomMealWarningLabel(mismatchHotel),
      selectedLabel: getRoomMealWarningLabel(selectedHotel),
      message:
        `This manual selection creates a different room type or meal plan for the same hotel across the itinerary. ` +
        `Existing: ${getRoomMealWarningLabel(mismatchHotel)}. ` +
        `Selected: ${getRoomMealWarningLabel(selectedHotel)}. ` +
        `This may be unfair or confusing for families travelling together.`,
    };
  };

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Track unsaved hotel selections (for batch save on confirm)
  const [unsavedSelections, setUnsavedSelections] = useState<Map<string, HotelRoomDetail>>(new Map());

  // Active tab = current group_type from backend
  const hotelRatesVisibilityStoreRef = useRef<HotelRatesVisibilityStore | null>(null);
  if (!hotelRatesVisibilityStoreRef.current) {
    hotelRatesVisibilityStoreRef.current = createHotelRatesVisibilityStore(hotelRatesVisible);
  }
  const hotelRatesVisibilityStore = hotelRatesVisibilityStoreRef.current;
  // Offline options are fetched with the other providers and must always be
  // visible alongside live hotel options.
  const showOfflineHotels = true;
  const [isFetchingOfflineHotels, setIsFetchingOfflineHotels] = useState(false);
  const [offlineVisibleRouteIdSet, setOfflineVisibleRouteIdSet] = useState<Set<number>>(
    () => new Set(offlineVisibleRouteIds.map((routeId) => Number(routeId)).filter((routeId) => routeId > 0)),
  );

  const fetchOfflineHotels = useCallback(async (routeId?: number, routeIds: number[] = []) => {
    if (!onShowOfflineHotels || isFetchingOfflineHotels) return;
    setIsFetchingOfflineHotels(true);
    try {
      await onShowOfflineHotels(routeId);
      if (routeIds.length > 0) {
        setOfflineVisibleRouteIdSet((previous) => new Set([...previous, ...routeIds]));
      }
    } finally {
      setIsFetchingOfflineHotels(false);
    }
  }, [isFetchingOfflineHotels, onShowOfflineHotels]);

  // Expanded hotel row key & loaded rooms
  // DVI_HOTEL_PANE_STAY_OPEN_V6: the open key survives a parent remount.
  const dviHotelPaneScope = quoteId || planId
    ? `${String(quoteId || '')}::${String(planId || '')}`
    : '';
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(() =>
    dviHotelPaneScope ? (dviOpenHotelPaneByItinerary.get(dviHotelPaneScope) ?? null) : null,
  );
  const expandedRowKeyRef = useRef<string | null>(null);
  const dviPreviousPaneScopeRef = useRef(dviHotelPaneScope);
  useEffect(() => {
    if (dviPreviousPaneScopeRef.current === dviHotelPaneScope) return;
    dviPreviousPaneScopeRef.current = dviHotelPaneScope;
    const restored = dviHotelPaneScope
      ? (dviOpenHotelPaneByItinerary.get(dviHotelPaneScope) ?? null)
      : null;
    expandedRowKeyRef.current = restored;
    setExpandedRowKey(restored);
  }, [dviHotelPaneScope]);
  useEffect(() => {
    // A successful selection or incidental rehydration must not close the list.
    // The explicit close action removes the entry from this map first.
    if (expandedRowKey || !dviHotelPaneScope) return;
    const remembered = dviOpenHotelPaneByItinerary.get(dviHotelPaneScope);
    if (remembered) {
      expandedRowKeyRef.current = remembered;
      setExpandedRowKey(remembered);
    }
  }, [expandedRowKey, dviHotelPaneScope]);
  const paginationExpansionRef = useRef<string | null>(null);
  const [hotelChangeDialogOpen, setHotelChangeDialogOpen] = useState(false);
  const [hotelChangeDialogTarget, setHotelChangeDialogTarget] = useState<{
    paneKey: string;
    row: ItineraryHotelRow;
  } | null>(null);
  const [changeHoldConfirmation, setChangeHoldConfirmation] = useState<{
    request: Record<string, unknown>;
    hotelName: string;
    isOffline: boolean;
    contactName: string;
    contactPhone: string;
    phoneOptions: string[];
    selectedPhoneOption: string;
    confirmedContact: boolean;
  } | null>(null);
  const [isRemovingChangeHold, setIsRemovingChangeHold] = useState(false);
  const changeHoldConfirmationResolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const [hotelChangePaneHost, setHotelChangePaneHost] = useState<HTMLTableSectionElement | null>(null);
  const [loadingRowKey, setLoadingRowKey] = useState<string | null>(null);
  const [loadingProgress, setLoadingProgress] = useState<number>(0);
  const [roomDetails, setRoomDetails] = useState<HotelRoomDetail[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<number | null>(null);
  const lastEmittedSelectionFingerprintRef = useRef<string | null>(null);
  const [isUpdatingHotel, setIsUpdatingHotel] = useState(false);
  const batchSelectionInFlight = useRef(false);
  const [batchFareReview, setBatchFareReview] = useState<BatchHotelFareReview | null>(null);
  const batchFareReviewResolver = useRef<((approved: boolean) => void) | null>(null);
  useEffect(() => {
    setBatchFareReview(null);
    return () => {
      batchFareReviewResolver.current?.(false);
      batchFareReviewResolver.current = null;
    };
  }, [planId]);
  const [hotelActionPhase, setHotelActionPhase] = useState<'idle' | 'checking' | 'applying'>('idle');
  const [isSyncing, setIsSyncing] = useState(false); // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Track sync operation
  const [changeSummaryForModal, setChangeSummaryForModal] = useState<typeof hotelAvailabilityChangeSummary>(null);
  const [unchangedRatesQuoteId, setUnchangedRatesQuoteId] = useState<string | null>(null);
  const checkAvailabilityButtonRef = useRef<HTMLButtonElement>(null);
  const hasChangesToApprove = changeSummaryForModal?.changes.some((change) => change.requiresAcceptance === true) ?? false;
  const [isAcknowledgingAvailabilityChanges, setIsAcknowledgingAvailabilityChanges] = useState(false);
  const dismissedAvailabilitySummaryKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const summaryKey = getAvailabilitySummaryKey(hotelAvailabilityChangeSummary);
    if (summaryKey && dismissedAvailabilitySummaryKeyRef.current === summaryKey) return;
    setChangeSummaryForModal(hotelAvailabilityChangeSummary?.hasChanges ? hotelAvailabilityChangeSummary : null);
  }, [hotelAvailabilityChangeSummary]);

  const checkHotelAvailability = async () => {
    const result = await onRefreshHotelAvailability?.();
    if (result?.ratesUnchanged) setUnchangedRatesQuoteId(quoteId);
  };

  const acknowledgeAvailabilityChanges = useCallback(async () => {
    if (isAcknowledgingAvailabilityChanges) return;
    const selectionIds = Array.from(new Set(
      (changeSummaryForModal?.changes || [])
        .filter((change) => change.requiresAcceptance === true)
        .map((change) => Number(change.selectionId || 0))
        .filter((id) => id > 0),
    ));
    if (selectionIds.length === 0) {
      setChangeSummaryForModal(null);
      return;
    }

    setIsAcknowledgingAvailabilityChanges(true);
    try {
      const result = onAcknowledgeAvailabilityChanges
        ? await onAcknowledgeAvailabilityChanges(selectionIds, changeSummaryForModal?.previewId)
        : await ItineraryService.acknowledgeHotelAvailabilityChanges(quoteId, selectionIds, changeSummaryForModal?.previewId);
      if (result.appliedCount !== selectionIds.length) {
        dismissedAvailabilitySummaryKeyRef.current = getAvailabilitySummaryKey(changeSummaryForModal);
        setChangeSummaryForModal(null);
        toast.warning(`Availability acknowledgement applied ${result.appliedCount} of ${selectionIds.length} changes. The persisted hotel details were refreshed.`);
        setIsAcknowledgingAvailabilityChanges(false);
        return;
      }
      dismissedAvailabilitySummaryKeyRef.current = getAvailabilitySummaryKey(changeSummaryForModal);
      setChangeSummaryForModal(null);
      setIsAcknowledgingAvailabilityChanges(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to apply hotel availability changes.';
      // A reconciliation preview is intentionally short-lived. If the user
      // leaves the dialog open until that preview expires, recover by running
      // the same availability check automatically instead of forcing them to
      // click the separate Refresh availability button.
      const staleAcknowledgement = /preview.*(?:expired|has changed)/i.test(message);
      if (staleAcknowledgement && onRefreshHotelAvailability) {
        // The old preview is no longer actionable. Close it before the
        // controlled refresh so the user never sees the same stale popup
        // while a replacement availability check is running.
        setChangeSummaryForModal(null);
        dismissedAvailabilitySummaryKeyRef.current = null;
        try {
          const refreshed = await onRefreshHotelAvailability();
          if (refreshed) {
            toast.info('The availability preview was stale, so availability was refreshed. Review the latest changes.');
          } else {
            toast.error('The availability preview was stale and availability could not be refreshed.');
          }
        } catch (refreshError) {
          toast.error(refreshError instanceof Error ? refreshError.message : 'The availability preview was stale and availability could not be refreshed.');
        }
      } else {
        toast.error(message);
      }
      setIsAcknowledgingAvailabilityChanges(false);
    }
  }, [changeSummaryForModal, isAcknowledgingAvailabilityChanges, onAcknowledgeAvailabilityChanges, onRefreshHotelAvailability, quoteId]);

  // Cache for hotel room details by quoteId
  const [roomDetailsCache, setRoomDetailsCache] = useState<Record<string, HotelRoomDetail[]>>({});

  // Pagination updates the authoritative shared inventory in the parent, while
  // the expanded card pane renders from its local roomDetails snapshot. Keep
  // the pane snapshot in sync for the active route/date only; otherwise the
  // remaining-count state can change without any new cards being rendered.
  useEffect(() => {
    const inventory = Array.isArray(hotelAvailability?.sharedHotelInventory)
      ? hotelAvailability.sharedHotelInventory as ItineraryHotelRow[]
      : [];

    // Pagination can briefly clear expandedRowKey while the parent merges the
    // response. Use the preserved pagination key in that intermediate render
    // so the new inventory is not marked as consumed before it reaches the
    // expanded pane.
    const activePaneKey = expandedRowKey || paginationExpansionRef.current;
    if (!activePaneKey) return;

    const [routeIdText, routeDate] = activePaneKey.split('::');
    const routeId = toNumber(routeIdText, 0);
    if (!routeId || !routeDate) return;

    const additions = getHotelsForStay(
      inventory,
      routeId,
      routeDate,
      0,
      planId,
      roomCount,
    );
    if (additions.length === 0) return;

    setRoomDetails((previous) => mergeHotelOptions(previous, additions) as HotelRoomDetail[]);
  }, [expandedRowKey, hotelAvailability?.sharedHotelInventory, planId, roomCount]);

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Track selected room-type option key per hotel inside expanded panel
  // Key: hotel identity key (hotelName|provider), Value: getHotelOptionKey of selected rate
  const [selectedRoomTypeByHotel, setSelectedRoomTypeByHotel] = useState<Record<string, string>>({});
  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Track which hotel's room type dropdown is open
  const [, setRoomTypeDropdownOpen] = useState<string | null>(null);

  // Confirmation dialog state
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [pendingHotelAction, setPendingHotelAction] = useState<PendingHotelAction | null>(null);
  const [stayExtensionModalState, setStayExtensionModalState] = useState<{
    preview: StayExtensionPreviewResponse;
    action: Omit<PendingHotelAction, "multiNightPreview">;
  } | null>(null);

  // Room selection modal state
  const [roomSelectionModal, setRoomSelectionModal] = useState<{
    open: boolean;
    itinerary_plan_hotel_details_ID: number;
    itinerary_plan_id: number;
    itinerary_route_id: number;
    hotel_id: number;
    group_type: number;
    hotel_name: string;
    hotel_code?: string;
    provider?: string;
    selected_room_type_title?: string;
    assignedRoomTypes?: string[];
  } | null>(null);

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ NEW: Hotel search query for expanded row
  const [hotelSearchQuery, setHotelSearchQuery] = useState<string>("");
  const [hobseSearchResultsByPane, setHobseSearchResultsByPane] = useState<Record<string, HotelRoomDetail[]>>({});
  const [hobseSearchStatusByPane, setHobseSearchStatusByPane] = useState<Record<string, 'idle' | 'loading' | 'success'>>({});
  const hobseSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hobseSearchAbortRef = useRef<AbortController | null>(null);
  const hobseSearchRequestIdRef = useRef(0);
  const previousHobseSearchPaneRef = useRef<string | null>(null);
  const [selectedVoucherRows, setSelectedVoucherRows] = useState<Record<string, {
    routeId: number;
    hotelId: number;
    hotelName: string;
    hotelEmail: string;
    hotelStateCity: string;
    routeDates: string[];
    dayNumbers: number[];
    hotelDetailsIds: number[];
  }>>({});

  useEffect(() => () => {
    if (hobseSearchTimerRef.current) clearTimeout(hobseSearchTimerRef.current);
    hobseSearchAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (
      previousHobseSearchPaneRef.current !== null &&
      previousHobseSearchPaneRef.current !== expandedRowKey
    ) {
      if (hobseSearchTimerRef.current) clearTimeout(hobseSearchTimerRef.current);
      hobseSearchAbortRef.current?.abort();
      hobseSearchRequestIdRef.current += 1;
      setHotelSearchQuery('');
      setHobseSearchResultsByPane({});
      setHobseSearchStatusByPane({});
    }
    previousHobseSearchPaneRef.current = expandedRowKey;
  }, [expandedRowKey]);

  useEffect(() => {
    expandedRowKeyRef.current = expandedRowKey;
    if (!expandedRowKey && paginationExpansionRef.current) {
      // A pagination response may cause an intermediate parent/table render
      // that drops the expanded key. Restore it unless the row-click handler
      // explicitly cleared the pagination marker.
      setExpandedRowKey(paginationExpansionRef.current);
    }
  }, [expandedRowKey]);

  const setExpandedRowKeyFromUserAction = useCallback(
    (next: React.SetStateAction<string | null>) => {
      const resolved = typeof next === 'function'
        ? next(expandedRowKeyRef.current)
        : next;
      paginationExpansionRef.current = null;
      expandedRowKeyRef.current = resolved;
      if (dviHotelPaneScope) {
        if (resolved) dviOpenHotelPaneByItinerary.set(dviHotelPaneScope, resolved);
        else dviOpenHotelPaneByItinerary.delete(dviHotelPaneScope);
      }
      setExpandedRowKey(resolved);
    },
    [dviHotelPaneScope],
  );

  const handleHotelLoadMoreForList = useCallback(
    (groupType: number, routeId: number, nextPage: number) => {
      if (expandedRowKeyRef.current) {
        paginationExpansionRef.current = expandedRowKeyRef.current;
      }
      onLoadMore?.(groupType, routeId, nextPage);
    },
    [onLoadMore],
  );

  // Keep the isolated display-rate store in sync if the backend changes.
  useEffect(() => {
    hotelRatesVisibilityStore.set(hotelRatesVisible);
  }, [hotelRatesVisibilityStore, hotelRatesVisible]);

  // Keep expanded panel in sync when hotel rows change (e.g. load more)
  useEffect(() => {
    setLoadingRowKey(null);
    if (!expandedRowKey) {
      setRoomDetails([]);
      setSelectedHotelId(null);
      return;
    }

    const [routeIdText, stayDate = ''] = expandedRowKey.split('::');
    const routeId = toNumber(routeIdText, 0);
    if (!routeId || !stayDate) {
      if (dviHotelPaneScope) dviOpenHotelPaneByItinerary.delete(dviHotelPaneScope);
      setExpandedRowKey(null);
      setRoomDetails([]);
      setSelectedHotelId(null);
      return;
    }

    const updatedHotels = mergeHotelOptions(
      getHotelsForStay(
        hotels,
        routeId,
        stayDate,
        toNumber(activeGroupType, 0),
        planId,
        roomCount,
      ),
      getHotelsForStay(
        localRestrictedHotels,
        routeId,
        stayDate,
        toNumber(activeGroupType, 0),
        planId,
        roomCount,
      ),
    );
    if (updatedHotels.length === 0) {
      // The row-click handler owns closing the pane. An inventory refresh
      // can temporarily omit the active route (especially during pagination)
      // and must not turn that transient state into a user close action.
      return;
    }

    // Pagination changes the compact parent rows, but the expanded pane may
    // already contain the first fetched hotel page. Keep those cards and add
    // any refreshed route rows instead of replacing the pane with only the
    // compact selection rows.
    setRoomDetails((previous) => mergeHotelOptions(previous, updatedHotels) as HotelRoomDetail[]);
  }, [hotels, localRestrictedHotels]);

  const { currentHotelRows, hotelRowsByGroup, routeDestinationFallback, getResolvedDestination } = useHotelListRows({
    localHotels,
    activeGroupType,
    selectedByGroup,
    userSelectedByGroup,
    readOnly,
    roomCount,
    hotelTabs,
    stayRoutes: hotelAvailability?.stayRoutes || [],
    emptyStayBlocks: hotelAvailability?.emptyStayBlocks || [],
    earlyArrivalMarkers: hotelAvailability?.earlyArrivalMarkers || [],
    dayDestinationFallback,
    selectedVoucherRows,
    setSelectedVoucherRows,
    helpers: {
      getStayKey,
      getHotelOptionKey,
      getHotelAmountWithRooms,
      isExternalStayRow,
      isPlaceholderHotel,
      isSelectableHotel,
      findMatchingRoomMealInStay,
      sortStayGroupsByDate,
      getAutoSelectableHotelsRespectingPreviousRoomMeal,
      toNumber,
    },
  });

  // Share the same per-recommendation rows used by the
  // visible Hotel List with the clipboard.
  useEffect(() => {
    if (!quoteId || readOnly) return;

    // DVI_MULTI_NIGHT_CLIPBOARD_SELECTION_V1: publish resolved display rows only.
    const clipboardRows = resolveClipboardHotelRows(
      hotelRowsByGroup,
      selectedByGroup,
      userSelectedByGroup,
      getStayKey,
      findHotelSelectionForStay,
      getClipboardSelectedMealPlan,
      getClipboardSelectedRoomType,
      isClipboardOwnStay,
      normalizeMealPlanLabel(String(mealPlanCode || '')),
    );
    return publishClipboardHotelListRows(quoteId, clipboardRows);
  }, [quoteId, readOnly, hotelRowsByGroup, selectedByGroup, userSelectedByGroup, mealPlanCode]);

  const searchHobseHotels = useCallback((params: {
    query: string;
    paneKey: string;
    row: ItineraryHotelRow;
  }) => {
    const query = String(params.query || '').trim();
    const paneKey = String(params.paneKey || '').trim();

    if (hobseSearchTimerRef.current) clearTimeout(hobseSearchTimerRef.current);
    hobseSearchAbortRef.current?.abort();
    hobseSearchRequestIdRef.current += 1;
    const requestId = hobseSearchRequestIdRef.current;

    if (!paneKey || query.length < 3) {
      setHobseSearchResultsByPane((previous) => ({ ...previous, [paneKey]: [] }));
      setHobseSearchStatusByPane((previous) => ({ ...previous, [paneKey]: 'idle' }));
      return;
    }

    setHobseSearchResultsByPane((previous) => ({ ...previous, [paneKey]: [] }));
    setHobseSearchStatusByPane((previous) => ({ ...previous, [paneKey]: 'loading' }));

    hobseSearchTimerRef.current = setTimeout(() => {
      void (async () => {
        const controller = new AbortController();
        hobseSearchAbortRef.current = controller;
        const row = params.row;
        const rowRouteId = Number(row.itineraryRouteId || (row as any).routeId || 0);
        const stayRows = currentHotelRows.filter((candidate) => getStayKey(candidate) === getStayKey(row));
        const stayDates = [
          row.date,
          row.checkInDate,
          ...stayRows.map((candidate) => candidate.date || candidate.checkInDate),
        ]
          .map((value) => String(value || '').slice(0, 10))
          .filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value))
          .sort();
        const checkInDate = String(row.checkInDate || stayDates[0] || row.date || '').slice(0, 10);
        const checkOutDate = String(
          row.checkOutDate ||
          (stayDates.length > 0 ? addOneCalendarDay(stayDates[stayDates.length - 1]) : addOneCalendarDay(checkInDate)),
        ).slice(0, 10);
        const childCount = Math.max(
          0,
          Number(
            (row as any).childCount ??
            (row as any).children ??
            itineraryChildCount ??
            childWithBedCount + childWithoutBedCount,
          ),
        );
        const adultCount = Math.max(
          1,
          Number((row as any).adultCount ?? (row as any).adults ?? itineraryAdultCount ?? 2),
        );
        const infantCountForSearch = Math.max(
          0,
          Number(
            itineraryInfantCount === undefined
              ? 0
              : (row as any).infantCount ?? (row as any).infants ?? itineraryInfantCount,
          ),
        );
        const guestCount = adultCount + childCount + infantCountForSearch;

        try {
          const response = await ItineraryService.searchHotels({
            cityCode: getResolvedDestination(row),
            checkInDate,
            checkOutDate,
            roomCount: Math.max(1, Number(roomCount || 1)),
            guestCount,
            adultCount,
            childCount,
            infantCount: infantCountForSearch,
            childAges: Array.isArray((row as any).childAges) ? (row as any).childAges : undefined,
            ...(guestNationality ? { guestNationality } : {}),
            hotelName: query,
            providers: ['hobse'],
            signal: controller.signal,
          });

          if (requestId !== hobseSearchRequestIdRef.current) return;
          const rawResults: any[] = Array.isArray(response)
            ? response
            : Array.isArray((response as any)?.data)
              ? (response as any).data
              : Array.isArray((response as any)?.data?.hotels)
                ? (response as any).data.hotels
              : Array.isArray((response as any)?.hotels)
                ? (response as any).hotels
                : [];

          const mappedResults = rawResults.map((result) => {
            const providerHotelCode = String(result?.providerHotelCode || result?.hotelCode || '').trim();
            const parsedHotelId = Number(result?.canonicalHotelId || providerHotelCode);
            const totalAmount = Number(result?.totalStayPrice || result?.totalFare || result?.price || 0);
            const pricePerNight = Number(result?.pricePerNight || result?.price || 0);
            const firstRoomType = Array.isArray(result?.roomTypes) ? result.roomTypes[0] : null;
            return {
              ...result,
              provider: 'hobse',
              providerDisplayName: result?.providerDisplayName || 'HOBSE',
              providerHotelCode,
              hotelCode: providerHotelCode,
              canonicalHotelId: Number.isFinite(parsedHotelId) && parsedHotelId > 0 ? parsedHotelId : undefined,
              hotelId: Number.isFinite(parsedHotelId) && parsedHotelId > 0 ? parsedHotelId : undefined,
              itineraryPlanId: planId,
              itineraryRouteId: rowRouteId,
              routeId: rowRouteId,
              groupType: Number(row.groupType || 1),
              stayKey: row.stayKey || getStayKey(row),
              date: checkInDate,
              checkInDate,
              checkOutDate,
              roomTypeName: result?.roomType || firstRoomType?.roomName || '',
              roomType: result?.roomType || firstRoomType?.roomName || '',
              mealPlanCode: result?.mealPlanCode || result?.mealPlan || '',
              mealPlan: result?.mealPlan || result?.mealPlanCode || '',
              pricePerNight,
              totalAmount,
              totalHotelCost: totalAmount,
              totalRoomCost: totalAmount,
              isLiveRate: true,
              isLiveBookable: false,
              // HOBSE inline search returns a live tariff, but its booking
              // confirmation is handled through manual approval. Mark the
              // option accordingly so isSelectableHotel does not discard it
              // merely because it is not directly bookable by this UI.
              bookingMode: 'MANUAL_APPROVAL',
              requiresHotelApproval: true,
              isSelectable: true,
              isBookable: true,
              availabilityStatus: 'LIVE_AVAILABLE',
            } as HotelRoomDetail;
          });

          setHobseSearchResultsByPane((previous) => ({ ...previous, [paneKey]: mappedResults }));
          setHobseSearchStatusByPane((previous) => ({ ...previous, [paneKey]: 'success' }));
        } catch (error) {
          if ((error as any)?.name === 'AbortError' || requestId !== hobseSearchRequestIdRef.current) return;
          setHobseSearchResultsByPane((previous) => ({ ...previous, [paneKey]: [] }));
          setHobseSearchStatusByPane((previous) => ({ ...previous, [paneKey]: 'success' }));
        }
      })();
    }, 450);
  }, [itineraryAdultCount, childWithBedCount, childWithoutBedCount, currentHotelRows, getResolvedDestination, guestNationality, itineraryChildCount, itineraryInfantCount, planId, roomCount]);

  // The table is the source of truth for the active package. It already
  // removes stale duplicate route rows and resolves the same option shown in
  // each row. Reusing the raw inventory here can reintroduce a hidden legacy
  // rate into Hotel Total.
  const getDisplayedHotelRowAmount = (
    hotel: ItineraryHotelRow,
    groupTypeHint?: number,
    rowsForGroup: ItineraryHotelRow[] = currentHotelRows,
  ): number => {
    const rowKey = getStayKey(hotel);
    const rowGroupType = Number(groupTypeHint || hotel.groupType || activeGroupType || 1);
    const selectedRow = findHotelSelectionForStay(
      selectedByGroup[rowGroupType],
      hotel,
      getStayKey,
    ) || findHotelSelectionForStay(
      userSelectedByGroup?.[rowGroupType],
      hotel,
      getStayKey,
    );
    if (!selectedRow && (hotel as any).isDisplayOnlyFallback === true && String((hotel as any).provider || '').trim().toLowerCase() === 'offline') {
      const offlineFallbackStayNights = rowsForGroup.filter(
        (candidate: any) =>
          String(candidate?.provider || '').trim().toLowerCase() === 'offline' &&
          (String(candidate?.hotelCode || candidate?.hotelId || '').trim().toLowerCase() ===
            String((hotel as any)?.hotelCode || (hotel as any)?.hotelId || '').trim().toLowerCase() ||
            String(candidate?.hotelName || '').trim().toLowerCase() === String((hotel as any)?.hotelName || '').trim().toLowerCase()),
      ).length;
      const nights = Math.max(
        Number((hotel as any).numberOfNights || (hotel as any).nights || (hotel as any).stayNights || 0),
        Array.isArray((hotel as any).routeIds) ? (hotel as any).routeIds.length : 0,
        Array.isArray((hotel as any).availableDates) ? (hotel as any).availableDates.length : 0,
        offlineFallbackStayNights,
        1,
      );
      return Number((getHotelAmountWithRooms(hotel) / nights).toFixed(2));
    }
    return getHotelAmountWithRooms(selectedRow || hotel);
  };

  const getActiveTabTotal = (): number => {
    if (activeGroupType === null) return 0;
    // Shared inventory supplies display-only fallback rows for unresolved
    // groups. Those rows are the same across every recommendation group and
    // must never become the package subtotal. Use the committed group total;
    // getGroupTotal still switches to the current explicit selection after a
    // user changes a hotel in that group.
    return getGroupTotal(activeGroupType);
  };

  // Read-only and editable views must render the same committed package total.
  // localHotels can contain duplicated stay rows, candidates, or only a paged
  // subset, so summing it would create a second financial source of truth.
  const getOverallSelectedHotelTotal = (): number => getActiveTabTotal();

  // Keep the recommendation tab, Hotel Total, and overall cost aligned with
  // the exact rows and prices visible in the table.
  // Every recommendation tab must use the same route-scoped resolver. Using
  // currentHotelRows for the active tab and getGroupTotal for inactive tabs
  // made a tab's amount change merely because it lost focus.
const currentTabTotal = useMemo(
  () => getActiveTabTotal(),
  [activeGroupType, currentHotelRows, getGroupTotal],
);

useEffect(() => {
  if (activeGroupType === null || currentTabTotal <= 0) return;

  setObservedGroupTotals((previous) =>
    previous[activeGroupType] === currentTabTotal
      ? previous
      : { ...previous, [activeGroupType]: currentTabTotal },
  );
}, [activeGroupType, currentTabTotal]);

  const addOneDay = (date: string): string => {
    const raw = String(date || "").trim();
    if (!raw) return "";

    const parsed = new Date(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) return "";

    parsed.setUTCDate(parsed.getUTCDate() + 1);
    return parsed.toISOString().slice(0, 10);
  };

  const getSupplierRoomRateKey = (hotel: any): string => {
    return [
      String(hotel?.provider || "").trim().toLowerCase(),
      String(hotel?.hotelCode || hotel?.hotelId || "").trim().toLowerCase(),
      String(hotel?.roomId || "").trim().toLowerCase(),
      String(hotel?.rateId || "").trim().toLowerCase(),
      String(hotel?.roomType || hotel?.roomTypeName || "").trim().toLowerCase(),
      normalizeMealPlanLabel(hotel?.mealPlan).trim().toLowerCase(),
    ].join("|");
  };

  const buildHotelSelectionUpdate = (
    hotel: ItineraryHotelRow,
    groupType: number,
  ): HotelSelectionUpdate | null => {
    const routeId = toNumber((hotel as any).itineraryRouteId || (hotel as any).routeId, 0);
    if (!routeId) return null;

    const checkInDate = String((hotel as any).date || (hotel as any).checkInDate || "").trim();
    const checkOutDate =
      String((hotel as any).checkOutDate || "").trim() || addOneDay(checkInDate);
    const tboMultiBatchStay = getSavedTboMultiBatchStay(hotel);

    return {
      provider: String((hotel as any).provider || "tbo").trim().toLowerCase(),
      hotelCode: String((hotel as any).hotelCode || (hotel as any).hotelId || "").trim(),
      bookingCode: String((hotel as any).bookingCode || (hotel as any).searchReference || "").trim(),
      searchReference: String((hotel as any).searchReference || "").trim() || undefined,
      roomId: String((hotel as any).roomId || "").trim() || undefined,
      rateId: String((hotel as any).rateId || "").trim() || undefined,
      mealPlan: String((hotel as any).mealPlan || "").trim() || undefined,
      roomType: String((hotel as any).roomType || (hotel as any).roomTypeName || "Standard").trim(),
      netAmount: toMoneyNumber(getHotelDisplayAmount(hotel)),
      hotelName: String((hotel as any).hotelName || "").trim(),
      checkInDate,
      checkOutDate,
      // `hotel.groupType` identifies the shared inventory source. The parent
      // selection map must retain ownership by the active target package.
      groupType,
      ...(tboMultiBatchStay && {
        tboMultiBatchStay,
        itineraryPlanHotelDetailsId: getHotelDetailsId(hotel) || undefined,
      }),
      rateOptionId: String((hotel as any).rateOptionId || "").trim() || undefined,
      optionKey: String((hotel as any).optionKey || "").trim() || undefined,
    };
  };

  const mergeConsecutiveSupplierSelections = (
    selectedHotels: ItineraryHotelRow[],
    groupType: number,
  ): Record<number, HotelSelectionUpdate> => {
    const sortedHotels = [...selectedHotels].sort((a, b) =>
      getStaySortValue(a).localeCompare(getStaySortValue(b)),
    );

    const output: Record<number, HotelSelectionUpdate> = {};
    const consumedRouteIds = new Set<number>();

    for (let i = 0; i < sortedHotels.length; i += 1) {
      const currentHotel = sortedHotels[i];
      const currentRouteId = toNumber(
        (currentHotel as any).itineraryRouteId || (currentHotel as any).routeId,
        0,
      );

      if (!currentRouteId || consumedRouteIds.has(currentRouteId)) {
        continue;
      }

      const currentSelection = buildHotelSelectionUpdate(currentHotel, groupType);
      if (!currentSelection) {
        continue;
      }

      const provider = String(currentSelection.provider || "").toLowerCase();
      const canMergeProvider = provider === "staah" || provider === "axisrooms";

      if (!canMergeProvider) {
        output[currentRouteId] = currentSelection;
        consumedRouteIds.add(currentRouteId);
        continue;
      }

      const groupHotels = [currentHotel];
      let lastCheckOutDate = currentSelection.checkOutDate;
      const currentKey = getSupplierRoomRateKey(currentHotel);

      for (let j = i + 1; j < sortedHotels.length; j += 1) {
        const nextHotel = sortedHotels[j];
        const nextRouteId = toNumber(
          (nextHotel as any).itineraryRouteId || (nextHotel as any).routeId,
          0,
        );

        if (!nextRouteId || consumedRouteIds.has(nextRouteId)) {
          continue;
        }

        const nextSelection = buildHotelSelectionUpdate(nextHotel, groupType);
        if (!nextSelection) {
          continue;
        }

        const nextKey = getSupplierRoomRateKey(nextHotel);
        const isSameRoomRate = nextKey === currentKey;
        const isConsecutiveDate = nextSelection.checkInDate === lastCheckOutDate;

        if (!isSameRoomRate || !isConsecutiveDate) {
          break;
        }

        groupHotels.push(nextHotel);
        lastCheckOutDate = nextSelection.checkOutDate;
      }

      if (groupHotels.length === 1) {
        output[currentRouteId] = currentSelection;
        consumedRouteIds.add(currentRouteId);
        continue;
      }

      const routeIds = groupHotels
        .map((hotel) => toNumber((hotel as any).itineraryRouteId || (hotel as any).routeId, 0))
        .filter((routeId) => routeId > 0);

      const nightlyRates = groupHotels.map((hotel) => ({
        date: String((hotel as any).date || (hotel as any).checkInDate || "").trim(),
        amountAfterTax: toMoneyNumber(getHotelDisplayAmount(hotel)),
      }));

      const totalAmountAfterTax = nightlyRates.reduce(
        (sum, night) => sum + toMoneyNumber(night.amountAfterTax),
        0,
      );

      const stayKey = [
        provider,
        currentSelection.hotelCode,
        currentSelection.roomId || "",
        currentSelection.rateId || "",
        currentSelection.checkInDate,
        lastCheckOutDate,
      ].join(":");

      output[currentRouteId] = {
        ...currentSelection,
        checkOutDate: lastCheckOutDate,
        netAmount: totalAmountAfterTax,
        totalAmountAfterTax,
        multiNightBooking: true,
        routeIds,
        nights: routeIds.length,
        nightlyRates,
        stayKey,
      };

      routeIds.forEach((routeId) => consumedRouteIds.add(routeId));
    }

    return output;
  };

  const withCoveredRouteDeletes = (
    selections: Record<number, HotelSelectionUpdate>,
  ): Record<number, HotelSelectionUpdate | null> => {
    const next: Record<number, HotelSelectionUpdate | null> = { ...selections };

    Object.entries(selections).forEach(([routeIdText, selection]) => {
      const routeIds = Array.isArray(selection?.routeIds)
        ? selection.routeIds
            .map((id) => Number(id))
            .filter((id) => Number.isFinite(id) && id > 0)
        : [];

      if (!selection?.multiNightBooking || routeIds.length <= 1) {
        return;
      }

      const canonicalParentRouteId = routeIds[0];
      const currentRouteId = Number(routeIdText);

      if (currentRouteId !== canonicalParentRouteId) {
        delete next[currentRouteId];
      }

      routeIds.forEach((routeId) => {
        if (routeId !== canonicalParentRouteId) {
          next[routeId] = null;
        }
      });
    });

    return next;
  };

  // Keep parent selection state in sync with the currently selected hotels per stay.
  // Consecutive STAAH/AxisRooms rows with same hotel + room + rate are merged into
  // one multiNightBooking payload so supplier receives one continuous stay.
  useEffect(() => {
    if (!onHotelSelectionsChange || activeGroupType === null || readOnly) return;

    const selectedHotels = getSelectedHotelsForGroup(activeGroupType);
    const selections = withCoveredRouteDeletes(
      mergeConsecutiveSupplierSelections(selectedHotels, activeGroupType),
    );

    // The parent keeps selections across recommendation tabs so it can drive
    // quotation summaries. That is useful while staying on one tab, but it
    // also means a selection from the previous tab can survive when the next
    // tab has no hotel for the same route. Reconcile the complete current
    // route scope here so the parent represents exactly one active package.
    const currentRouteIds = new Set<number>(
      (hotelAvailability?.stayRoutes?.length
        ? hotelAvailability.stayRoutes.map((route) => toNumber(route.routeId, 0))
        : localHotels.map((hotel) => toNumber((hotel as any).itineraryRouteId ?? (hotel as any).routeId, 0))
      ).filter((routeId) => routeId > 0),
    );

    currentRouteIds.forEach((routeId) => {
      if (!Object.prototype.hasOwnProperty.call(selections, routeId)) {
        selections[routeId] = null;
      }
    });

    if (Object.keys(selections).length > 0) {
      const selectionFingerprint = JSON.stringify({
        groupType: activeGroupType,
        selections,
      });
      if (lastEmittedSelectionFingerprintRef.current === selectionFingerprint) return;
      lastEmittedSelectionFingerprintRef.current = selectionFingerprint;
      onHotelSelectionsChange(selections);
    }
  }, [
    onHotelSelectionsChange,
    activeGroupType,
    readOnly,
    selectedByGroup,
    userSelectedByGroup,
    localHotels,
    hotelAvailability?.stayRoutes,
  ]);

  const {
    handleRowClick,
    openConfirmDialogForAction,
    handleChooseOrUpdateHotel,
    getCheckedHotelCardQuote,
    handleConfirmHotelSelection,
    handleCancelHotelAction,
    saveAllHotelSelections,
  } = useHotelListActions({
    readOnly,
    getStayKey,
    expandedRowKey,
    setExpandedRowKey: setExpandedRowKeyFromUserAction,
    setLoadingRowKey,
    setRoomDetails,
    setSelectedHotelId,
    setHotelSearchQuery,
    setRoomTypeDropdownOpen,
    localHotels,
    localRestrictedHotels,
    sharedHotelInventory: hotelAvailability?.sharedHotelInventory || [],
    hotelIndex,
    getHotelsForStay,
    mergeHotelOptions,
    toNumber,
    activeGroupType,
    selectedByGroup,
    userSelectedByGroup,
    planId,
    roomCount,
    adultCount: itineraryAdultCount,
    childCount: itineraryChildCount,
    infantCount: itineraryInfantCount,
    extraBedCount,
    childWithBedCount,
    childWithoutBedCount,
    guestNationality,
    toast,
    formatCurrency,
    quoteId,
    unsavedSelections,
    setUnsavedSelections,
    setIsSyncing,
    ItineraryService,
    roomDetailsCache,
    setRoomDetailsCache,
    currentHotelRows,
    findManualRoomMealMismatchWarning,
    setPendingHotelAction,
    setShowConfirmDialog,
    getHotelDisplayAmount,
    toMoneyNumber,
    hasSelectableHotelIdentity,
    getExpandedRouteId,
    resolveHotelRestriction,
    setStayExtensionModalState,
    getHotelOptionKey,
    isSameHotelIdentity,
    setSelectedRoomTypeByHotel,
    setSelectedByGroup,
    setUserSelectedByGroup,
    setLocalHotels,
    setIsUpdatingHotel,
    setHotelActionPhase,
    isUpdatingHotel,
    onHotelSelectionsChange,
    onTotalChange,
    onGroupTypeChange,
    onTemporarySelectionCostPreview,
  onRefreshSelectedHotel,
  onRefreshHotelAvailability,
    pendingHotelAction,
    stayRoutes: hotelAvailability?.stayRoutes || [],
    mealPlanCode,
    searchRunId: hotelAvailability?.searchRunId,
    inventorySearchRunId: hotelAvailability?.inventorySearchRunId,
  });

  const closeExpandedHotelList = useCallback(() => {
    setExpandedRowKeyFromUserAction(null);
    setLoadingRowKey(null);
    setHotelSearchQuery('');
    setRoomTypeDropdownOpen(null);
  }, [setExpandedRowKeyFromUserAction]);

  const closeHotelChangeDialog = useCallback((selectionApplied = false) => {
    setHotelChangeDialogOpen(false);
    setHotelChangeDialogTarget(null);
    setHotelChangePaneHost(null);
    onHotelChangeRequestHandled?.();
    onHotelChangeDialogClosed?.(selectionApplied);
  }, [onHotelChangeDialogClosed, onHotelChangeRequestHandled]);


  // DVI_HOTEL_OUTSIDE_ONLY_V9: only clicks outside the expanded hotel row dismiss it.
  // All internal actions, including non-interactive card space, stay open.
  useEffect(() => {
    if (!expandedRowKey || hotelChangeDialogOpen || showConfirmDialog || isUpdatingHotel) return;
    const onHotelClickAway = (event: MouseEvent) => {
      const clicked = event.target;
      if (!(clicked instanceof Element)) return;
      // Allow a different itinerary day to open in a single click.
      const clickedStay = clicked.closest<HTMLElement>('[data-testid="hotel-row"]');
      if (clickedStay && clickedStay.dataset.hotelPaneKey !== expandedRowKey) return;
      // DVI_HOTEL_OUTSIDE_ONLY_V9: EVERY click inside the expanded Hotel List is safe,
      // including empty space, hotel cards, search, room type and meal plan.
      if (clicked.closest('[data-dvi-expanded-hotel-options="true"]')) return;
      // Dropdowns and dialogs can render outside the table via React portals.
      // Treat those as interactions with the opened list, not outside clicks.
      if (clicked.closest('[data-radix-popper-content-wrapper], [role="listbox"], [role="menu"], [role="dialog"], [cmdk-root]')) return;
      // Only a genuine click on the surrounding page closes the Hotel List.
      closeExpandedHotelList();
    };
    // Register after the opening click has completed, never during it.
    const attachTimer = window.setTimeout(() => {
      document.addEventListener('click', onHotelClickAway, true);
    }, 0);
    return () => {
      window.clearTimeout(attachTimer);
      document.removeEventListener('click', onHotelClickAway, true);
    };
  }, [expandedRowKey, hotelChangeDialogOpen, showConfirmDialog, isUpdatingHotel, closeExpandedHotelList]);

  const requestChangeHotelHoldRemoval = useCallback(async (action: PendingHotelAction): Promise<boolean> => {
    const target = hotelChangeDialogTarget;
    if (!hotelChangeDialogOpen || !target) return true;

    const oldHotelName = String(target.row.hotelName || "").trim();
    const newHotelName = String(action.newHotelName || (action.room as any)?.hotelName || "").trim();
    const normalizeName = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!oldHotelName || normalizeName(oldHotelName) === normalizeName(newHotelName)) return true;

    const selectionIds = new Set([
      ...(Array.isArray(target.row.hotelDetailsIds) ? target.row.hotelDetailsIds : []),
      Number(target.row.itineraryPlanHotelDetailsId || 0),
    ].map(Number).filter((id) => id > 0));
    let currentHoldRequests = hotelHoldRequests as readonly Record<string, unknown>[];
    if (onRefreshHotelHoldRequests) {
      try {
        currentHoldRequests = await onRefreshHotelHoldRequests(Number(target.row.groupType || 0));
      } catch {
        toast.error("Could not verify the current hotel hold. Refresh the page and try changing the hotel again.");
        return false;
      }
    }
    const matchingRequest = findActiveHotelHoldRequestForSelection(currentHoldRequests, [...selectionIds]);
    if (!matchingRequest) return true;

    const channel = String(matchingRequest.confirmationChannel || matchingRequest.confirmation_channel || "").trim().toUpperCase();
    const provider = String(matchingRequest.provider || "").trim().toUpperCase();
    const isOffline = channel === "OFFLINE_HOLD" || provider === "OFFLINE";
    const savedHotelierContact = matchingRequest.hotelierContact && typeof matchingRequest.hotelierContact === "object"
      ? matchingRequest.hotelierContact as Record<string, unknown>
      : {};
    const phoneOptions = splitHotelierPhoneOptions(
      savedHotelierContact.phone,
      savedHotelierContact.mobile,
      matchingRequest.hotelierPhone,
      matchingRequest.hotelier_phone,
    );
    const contactPhone = phoneOptions[0] || "";
    setChangeHoldConfirmation({
      request: matchingRequest,
      hotelName: String(matchingRequest.hotelName || matchingRequest.hotel_name || oldHotelName),
      isOffline,
      contactName: String(savedHotelierContact.name || savedHotelierContact.contactName || matchingRequest.hotelierContactName || matchingRequest.hotelier_contact_name || matchingRequest.contactName || matchingRequest.contact_name || oldHotelName),
      contactPhone,
      phoneOptions,
      selectedPhoneOption: phoneOptions.length > 1 ? contactPhone : OTHER_HOTELIER_PHONE_OPTION,
      confirmedContact: false,
    });
    return new Promise<boolean>((resolve) => {
      changeHoldConfirmationResolverRef.current = resolve;
    });
  }, [hotelChangeDialogOpen, hotelChangeDialogTarget, hotelHoldRequests, onRefreshHotelHoldRequests]);

  const finishChangeHotelHoldRemoval = useCallback(async () => {
    if (!changeHoldConfirmation || isRemovingChangeHold) return;
    const { request, isOffline, contactName, contactPhone, confirmedContact } = changeHoldConfirmation;
    if (isOffline && (!confirmedContact || !contactName.trim() || !contactPhone.trim())) {
      toast.error("Confirm you contacted the hotelier and enter their name and phone number before removing the hold.");
      return;
    }
    const requestId = Number(request.id || request.requestId || request.request_id || 0);
    if (!requestId || !onCancelHotelHold) {
      toast.error("This hotel hold cannot be removed right now. The hotel selection was not changed.");
      return;
    }
    setIsRemovingChangeHold(true);
    try {
      await onCancelHotelHold(requestId, isOffline ? { name: contactName.trim(), phone: contactPhone.trim() } : undefined);
      setChangeHoldConfirmation(null);
      changeHoldConfirmationResolverRef.current?.(true);
      changeHoldConfirmationResolverRef.current = null;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to remove the existing hotel hold. The hotel selection was not changed.");
    } finally {
      setIsRemovingChangeHold(false);
    }
  }, [changeHoldConfirmation, isRemovingChangeHold, onCancelHotelHold]);

  const dismissChangeHotelHoldRemoval = useCallback(() => {
    if (isRemovingChangeHold) return;
    setChangeHoldConfirmation(null);
    changeHoldConfirmationResolverRef.current?.(false);
    changeHoldConfirmationResolverRef.current = null;
  }, [isRemovingChangeHold]);

  const handledHotelChangeRequestRef = useRef(0);
  useEffect(() => {
    if (!hotelChangeRequest || readOnly || !hotelChangeRequest.requestId) return;
    if (handledHotelChangeRequestRef.current === hotelChangeRequest.requestId) return;

    const requestedRouteId = Number(hotelChangeRequest.routeId || 0);
    const targetRow = findHotelRowForChangeRequest(
      currentHotelRows,
      requestedRouteId,
      hotelChangeRequest.routeDate,
    ) || findHotelRowForChangeRequest(
      completeHotelsForList,
      requestedRouteId,
      hotelChangeRequest.routeDate,
    );

    if (!targetRow) {
      handledHotelChangeRequestRef.current = hotelChangeRequest.requestId;
      toast.info('Hotel options for this stay are not available in the Hotel List yet.');
      onHotelChangeRequestHandled?.();
      onHotelChangeDialogClosed?.(false);
      return;
    }

    handledHotelChangeRequestRef.current = hotelChangeRequest.requestId;
    const targetPaneKey = getHotelPaneKey(targetRow);
    void (async () => {
      setHotelChangeDialogTarget({ paneKey: targetPaneKey, row: targetRow as ItineraryHotelRow });
      setHotelChangeDialogOpen(true);
      if (expandedRowKey !== targetPaneKey) {
        await handleRowClick(targetRow);
      }
      onHotelChangeRequestHandled?.();
    })();
  }, [
    hotelChangeRequest,
    readOnly,
    currentHotelRows,
    completeHotelsForList,
    expandedRowKey,
    handleRowClick,
    onHotelChangeRequestHandled,
    onHotelChangeDialogClosed,
  ]);

  const mealPlanStateResetKey = 0;
  const previousGlobalMealPlanRef = useRef<string | null>(null);

  const normalizedGlobalMealPlanCode = getMealPlanCodeOnly(mealPlanCode || "") || "";
  useEffect(() => {
    if (previousGlobalMealPlanRef.current === null) {
      previousGlobalMealPlanRef.current = normalizedGlobalMealPlanCode;
      return;
    }
    if (previousGlobalMealPlanRef.current === normalizedGlobalMealPlanCode) return;

    previousGlobalMealPlanRef.current = normalizedGlobalMealPlanCode;
  }, [normalizedGlobalMealPlanCode]);

  // Expose save function to parent via callback
  React.useEffect(() => {
    if (onGetSaveFunction) {
      onGetSaveFunction(saveAllHotelSelections);
    }
  }, [onGetSaveFunction]);

  // ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Notify parent when active group total changes (active groupType only)
  // Parent selections are now synced explicitly on user choose/update action above.


  // ---------- RENDER ----------
  const effectiveRoutePagination = useMemo(() => {
    const paginationByRoute = routePagination || {};
    return Object.fromEntries(
      Object.entries(paginationByRoute).map(([key, meta]) => {
        const loadedPage = Math.max(0, Number(hotelPageByGroupRoute[key] || 0));
        const apiPage = Math.max(0, Number(meta?.page || 0));
        const effectivePage = Math.max(loadedPage, apiPage);
        const pageSize = Math.max(1, Number(meta?.pageSize || 20));
        const total = Math.max(0, Number(meta?.total || 0));
        return [
          key,
          {
            ...meta,
            page: effectivePage,
            hasMore: effectivePage * pageSize < total && Boolean(meta?.hasMore),
          },
        ];
      }),
    );
  }, [hotelPageByGroupRoute, routePagination]);

  const tableContext = {
    houseboatPreferences: hotelAvailability?.houseboatPreferences || {},
    planId,
    quoteId,
    styles,
    hotelRatesVisibilityStore,
    showOfflineHotels,
    offlineVisibleRouteIds: Array.from(offlineVisibleRouteIdSet),
    emptyStayBlocks: hotelAvailability?.emptyStayBlocks || [],
    stayRoutes: hotelAvailability?.stayRoutes || [],
    mealPlanAutoSelectionBlocks: hotelAvailability?.mealPlanAutoSelectionBlocks || [],
    sharedHotelInventory: hotelAvailability?.sharedHotelInventory || [],
    vsrHotelCardLimit: hotelAvailability?.vsrHotelCardLimit ?? 50,
    hotelSelectionState,
    offlineFetch: hotelAvailability?.offlineFetch,
    onShowOfflineHotels: (routeId?: number) => fetchOfflineHotels(routeId, routeId ? [routeId] : []),
    isFetchingOfflineHotels,
    currentHotelRows,
    getStayKey,
    expandedRowKey,
    closeExpandedHotelList,
    hotelChangeDialogPaneKey: hotelChangeDialogOpen ? hotelChangeDialogTarget?.paneKey ?? null : null,
    hotelChangePaneHost: hotelChangeDialogOpen ? hotelChangePaneHost : null,
    onHotelChangeSelectionApplied: hotelChangeDialogOpen ? () => {
      closeHotelChangeDialog(true);
      closeExpandedHotelList();
    } : undefined,
    onBeforeConfirmHotelChange: requestChangeHotelHoldRemoval,
    isExternalStayRow,
    getHotelAmountWithRooms,
    getResolvedDestination,
    getEffectiveRoomCount,
    roomCount,
    extraBedCount,
    childWithBedCount,
    childWithoutBedCount,
    toNumber,
    normalizeHotelStarCategory,
    getRoomTypeDisplay,
    formatCurrency,
    showHotelMargins,
    getHotelBaseAmount,
    getMealPlanDisplay,
    MealPlanCell,
    readOnly,
    isExpiredItinerary,
    onCancelVoucher,
    onBulkCancelVouchers,
    hotelHoldRequests,
    onViewHotelVoucher,
    onCancelHotelHold,
    toast,
    hotelSearchQuery,
    setHotelSearchQuery,
    searchHobseHotels,
    hobseSearchResultsByPane,
    hobseSearchStatusByPane,
    handleRowClick,
    isSyncing,
    loadingRowKey,
    activeGroupType,
    selectedByGroup,
    userSelectedByGroup,
    localHotels,
    localRestrictedHotels,
    getHotelsForStay,
    mergeHotelOptions,
    getHotelOptionKey,
    getHotelDisplayAmount,
    getHotelDisplayAmountPerRoom,
    getHotelBaseAmountPerRoom,
    normalizeMealPlanLabel,
    isSelectableHotel,
    getExpandedRouteId,
    getStaySortValue,
    selectedRoomTypeByHotel,
    setSelectedRoomTypeByHotel,
    isSameHotelIdentity,
    isSameRoomMealIdentity,
    getAutoSkipRoomMealMismatchMessage,
    getSelectedHotelAmount,
    getLowestRoomTypeAmount,
    getLowestRoomTypeBaseAmount,
    pickListFromKeys,
    normalizeTextList,
    routePagination: effectiveRoutePagination,
    isLoadingMore,
    hotelPaginationMessage,
    onLoadMore: handleHotelLoadMoreForList,
    handleChooseOrUpdateHotel,
    getCheckedHotelCardQuote,
    onRefreshSelectedHotel,
    allowSelectedRateRefresh,
    requestHotelRemoval: (payload: {
      hotelDetailsId: number;
      routeId: number;
      routeIds?: number[];
      groupType: number;
      hotelName?: string;
      routeDate?: string;
    }) => {
      setPendingHotelRemoval({
        hotelDetailsId: payload.hotelDetailsId,
        routeId: payload.routeId,
        routeIds: Array.from(new Set([payload.routeId, ...(payload.routeIds || [])].filter((id) => Number(id) > 0))),
        groupType: payload.groupType,
        hotelName: String(payload.hotelName || ''),
        routeDate: String(payload.routeDate || ''),
      });
    },
    isUpdatingHotel,
    pendingHotelAction,
    selectedHotelId,
    setRoomSelectionModal,
    getOverallSelectedHotelTotal,
    currentTabTotal,
    mealPlanCode,
    selectionResetKey: mealPlanStateResetKey,
    searchRunId: hotelAvailability?.searchRunId || '',
    roomDetails,
    Button,
    Loader2,
    ArrowUp,
    ArrowDown,
    Edit,
  };

  // Keep one mounted table per recommendation group. The table owns editor
  // state, while this parent owns authoritative selection and persistence
  // state. Inactive tables are hidden instead of being rebuilt on tab clicks.
  const mountedGroupTypes = useMemo(() => {
    const groupTypes = new Set<number>();
    (hotelTabs || []).forEach((tab, index) => {
      const groupType = toNumber(tab.groupType, index + 1);
      if (groupType > 0) groupTypes.add(groupType);
    });
    [1, 2, 3, 4].forEach((groupType) => groupTypes.add(groupType));
    return Array.from(groupTypes).sort((a, b) => a - b);
  }, [hotelTabs]);

  const groupTotalsByType = useMemo(() => {
    return mountedGroupTypes.reduce<Record<number, number>>((totals, groupType) => {
      if (groupType === activeGroupType) {
        totals[groupType] = getActiveTabTotal();
        return totals;
      }
      if (observedGroupTotals[groupType] > 0) {
        totals[groupType] = observedGroupTotals[groupType];
        return totals;
      }
      // Do not sum shared display-only inventory here. It is intentionally
      // identical across groups; the API's committed group total is the
      // source of truth until this group receives an explicit user change.
      totals[groupType] = getGroupTotal(groupType);
      return totals;
    }, {});
  }, [
    mountedGroupTypes,
    activeGroupType,
    currentHotelRows,
    hotelRowsByGroup,
    getActiveTabTotal,
    getGroupTotal,
    observedGroupTotals,
    selectedByGroup,
    userSelectedByGroup,
  ]);

  useEffect(() => {
  if (!quoteId) {
    return;
  }

  const validTotals =
    Object.fromEntries(
      Object.entries(
        groupTotalsByType,
      )
        .map(
          ([
            groupType,
            total,
          ]) => [
            groupType,
            Number(total || 0),
          ],
        )
        .filter(
          ([, total]) =>
            Number.isFinite(
              Number(total),
            ) &&
            Number(total) >
              0,
        ),
    );

  window.localStorage.setItem(
    `public-itinerary-hotel-totals:${quoteId}`,
    JSON.stringify(
      validTotals,
    ),
  );
}, [
  quoteId,
  groupTotalsByType,
]);

const tboBatchStaysByGroup = useMemo(() => {
  if (!supportsTboRoomBatches) return {};
  return Object.fromEntries([1, 2, 3, 4].map((groupType) => [
    groupType,
    new Map(getTboStayBlocks(
      hotelAvailability?.stayRoutes || [], committedHotelSelectionState || [], groupType,
    ).filter(canChooseTboStay).flatMap((stay) => stay.routeIds.map((routeId) => [routeId, stay] as const))),
  ]));
}, [supportsTboRoomBatches, hotelAvailability?.stayRoutes, committedHotelSelectionState]);

const tableContextsByGroup: Record<number, Record<string, any>> = {};

mountedGroupTypes.forEach((groupType) => {
  const groupTotal = Number(groupTotalsByType[groupType] || 0);

  tableContextsByGroup[groupType] = {
    ...tableContext,
    tboBatchStays: tboBatchStaysByGroup[groupType],
    onChooseTboBatchOffer: chooseTboRecommendation,
    isDraftTboGroup: draftRecommendationGroup === groupType,
    activeGroupType: groupType,
    isActiveView: groupType === toNumber(draftRecommendationGroup ?? activeGroupType, -1),
    currentHotelRows: hotelRowsByGroup[groupType] || [],
    currentTabTotal: groupTotal,
    getOverallSelectedHotelTotal: () =>
      groupType === activeGroupType
        ? getActiveTabTotal()
        : groupTotal,
  };
});

  const formatChangeValue = (value: unknown): string => {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "number") return formatCurrency(value);
    return String(value);
  };

  const formatChangeDay = (value: unknown): string => {
    const day = String(value ?? "").trim();
    if (!day) return "—";
    return /^day\s/i.test(day) ? day : `Day ${day}`;
  };

  const changeLabel = (changeType: string): string => ({
    AUTO_SELECTION_CHANGED: "Auto-selected hotel changed",
    PRICE_CHANGED: "Hotel price changed",
    ROOM_TYPE_CHANGED: "Room type changed",
    MEAL_PLAN_CHANGED: "Meal plan changed",
    RATE_CHANGED: "Hotel rate changed",
    BOOKING_TERMS_CHANGED: "Booking terms changed",
    SELECTION_UNAVAILABLE: "Selected hotel unavailable",
    BECAME_AVAILABLE: "Selected hotel available again",
    OFFLINE_APPROVAL_CHANGED: "Offline approval changed",
    SELECTION_DEDUPED: "Duplicate selection removed",
    SELECTION_REPLACED: "Selected hotel replaced",
  }[changeType] || changeType);

  const finishBatchFareReview = (approved: boolean) => {
    const resolve = batchFareReviewResolver.current;
    batchFareReviewResolver.current = null;
    setBatchFareReview(null);
    resolve?.(approved);
  };

  async function chooseTboRecommendation({
    routeId, hotelCode, hotelName, roomType, mealPlan, checkInDate, stayRouteIds, targetGroupType, expectedBatchFare,
  }: {
    routeId: number; hotelCode: string; hotelName: string; roomType: string;
    mealPlan: string; checkInDate: string; targetGroupType?: number;
    stayRouteIds?: number[];
    expectedBatchFare?: { amount: number | null; currency: string };
  }): Promise<boolean> {
    const chosenGroupType = Number(targetGroupType || activeGroupType || selectedGroupType || 1);
    if (!Number.isInteger(chosenGroupType) || chosenGroupType < 1 || chosenGroupType > 4) {
      throw new Error("Recommendation group must be between 1 and 4.");
    }

    if (readOnly || isExpiredItinerary || !planId) throw new Error("This itinerary cannot be edited.");
    if (isUpdatingHotel || batchSelectionInFlight.current) throw new Error("A hotel selection is already in progress.");
    batchSelectionInFlight.current = true;
    setIsUpdatingHotel(true);
    try {
      const request = {
        planId, routeId,
        groupType: chosenGroupType,
        selectionIntent: "ROOM_TYPE" as const, provider: "tbo",
        hotelCode, providerHotelCode: hotelCode,
        hotelName, roomType, mealPlanCode: mealPlan,
        routeDate: checkInDate,
      };
      const preview = await ItineraryService.previewHotelIntent(request);
      if (preview.status !== "AVAILABLE") {
        throw new Error(preview.message || "This hotel is unavailable for the complete stay.");
      }
      const selections = preview.selections || [];
      const affected = preview.affectedRouteIds || [];
      const currency = selections[0]?.currency?.toUpperCase();
      const confirmedMeal = String(selections[0]?.mealPlan || selections[0]?.mealPlanCode || '').toUpperCase();
      if (confirmedMeal !== mealPlan.toUpperCase() || selections.some(selection =>
        String(selection.mealPlan || selection.mealPlanCode || '').toUpperCase() !== confirmedMeal)) {
        throw new Error(`The requested ${mealPlan} meal plan is unavailable for the complete stay.`);
      }
      if (!currency || !/^[A-Z]{3}$/.test(currency) || !affected.includes(routeId) ||
          selections.length !== affected.length || new Set(affected).size !== affected.length ||
          (stayRouteIds && (stayRouteIds.length !== affected.length || stayRouteIds.some((id) => !affected.includes(id)))) ||
          selections.some((selection) => !affected.includes(selection.routeId) ||
            selection.currency?.toUpperCase() !== currency || !Number.isFinite(selection.totalPrice) || selection.totalPrice <= 0) ||
          new Set(selections.map((selection) => selection.routeId)).size !== affected.length) {
        throw new Error("Could not verify the hotel rate for every night of the stay.");
      }
      const checkedAmount = selections.reduce((sum, selection) => sum + Math.round(selection.totalPrice * 100), 0) / 100;
      const savedRoutes = committedHotelSelectionState?.find((group) => Number(group.groupType) === chosenGroupType)?.routes || [];
      const savedSelections = affected.map((id) =>
        savedRoutes.find((route) => route.routeId === id && route.selectionStatus === "SELECTED")?.selected,
      );
      const savedPrices = savedSelections.map((selection) => selection ? getSelectedHotelRoutePayable(selection) : 0);
      const savedTotal = savedPrices.every((price) => Number.isFinite(price) && price > 0)
        ? savedPrices.reduce((sum, price) => sum + Math.round(price * 100), 0) / 100
        : null;
      const savedDetails = (field: "hotelName" | "roomType" | "mealPlan") =>
        [...new Set(savedSelections.flatMap((selection) => selection?.[field] ? [selection[field]] : []))].join(" / ");
      const previousSelection = savedSelections.some(Boolean) ? {
        hotelName: savedDetails("hotelName"), roomType: savedDetails("roomType"), mealPlan: savedDetails("mealPlan"),
        totalPrice: savedTotal,
      } : null;
      const checkedMeals = selections.reduce((sum, selection) => sum + Math.round(Number(selection.hotelMealPlanCost || 0) * 100), 0) / 100;
      const approveFare = (amount: number, offerCurrency: string, previousAmount: number | null, mealSupplement: number,
        roomBatchPrices: BatchHotelFareReview["roomBatchPrices"]): Promise<boolean> => {
        return new Promise((resolve) => {
          batchFareReviewResolver.current = resolve;
          setBatchFareReview({
            action: {
              previousSelection,
              previousHotelName: previousSelection?.hotelName || "",
              newHotelName: hotelName,
              routeDate: checkInDate,
              isReplacing: Boolean(previousSelection),
              room: { hotelName, roomType, mealPlan, totalPrice: amount, provider: "tbo" },
            },
            currency: offerCurrency,
            mealSupplement,
            roomBatchPrices,
            estimatedTotal: previousAmount,
            stayLabel: affected.length > 1 && preview.logicalStay?.checkOutDate
              ? `${formatDisplayDate(checkInDate)} to ${formatDisplayDate(preview.logicalStay.checkOutDate)} · ${affected.length} nights`
              : checkInDate,
          });
        });
      };
      const priorAmount = expectedBatchFare?.currency.toUpperCase() === currency ? expectedBatchFare.amount : null;
      if (!await approveFare(checkedAmount, currency, priorAmount, checkedMeals, preview.roomBatchPrices)) return false;
      const save = (amount: number, offerCurrency: string) => ItineraryService.selectHotelIntent({
        ...request, expectedBatchFare: { amount, currency: offerCurrency },
      });
      const result = await save(checkedAmount, currency).catch(async (error: unknown) => {
        const payload = error instanceof ApiError && error.status === 409
          ? error.payload as { code?: string; amount?: number; currency?: string; mealPlan?: string; mealSupplement?: number;
              roomBatchPrices?: BatchHotelFareReview["roomBatchPrices"] } | null
          : null;
        if (payload?.code !== "TBO_BATCH_CARD_FARE_CHANGED" || typeof payload.amount !== "number" ||
            !Number.isFinite(payload.amount) || payload.amount <= 0 || !/^[A-Z]{3}$/.test(payload.currency || "")) throw error;
        if (payload.mealPlan && payload.mealPlan.toUpperCase() !== confirmedMeal) throw error;
        const updatedCurrency = payload.currency!;
        const updatedMeals = payload.mealSupplement ?? checkedMeals;
        if (!await approveFare(payload.amount, updatedCurrency, updatedCurrency === currency ? checkedAmount : null,
          updatedMeals, payload.roomBatchPrices)) return null;
        return save(payload.amount, updatedCurrency);
      });
      if (!result) return false;
      const resolved = result as {
        status?: string;
        selections?: Array<Record<string, unknown>>;
        affectedRouteIds?: number[];
        financialSummary?: { overallCost?: number | string | null; costBreakdown?: any };
      };
      if (resolved.status !== "AVAILABLE" || !Array.isArray(resolved.selections) ||
          resolved.selections.length === 0 ||
          resolved.selections.length !== resolved.affectedRouteIds?.length) {
        throw new Error("The server did not save every night of the same-hotel selection.");
      }
      if (onHotelSelectionsChange) {
        const updated = Object.fromEntries(resolved.selections.map((selection) => [
          Number(selection.routeId), {
            ...selection, provider: "tbo", hotelCode,
            bookingCode: "", hotelName,
            netAmount: Number(selection.baseTotalPrice || 0),
            roomType: String(selection.roomType || roomType),
            checkInDate, checkOutDate: String((selection.tboMultiBatchStay as any)?.checkOutDate || ""),
            groupType: chosenGroupType,
          },
        ])) as Record<number, HotelSelectionUpdate>;
        onHotelSelectionsChange(updated, resolved.financialSummary);
      }
      toast.success(hotelName + " selected for all rooms and nights.");
      // Read the saved selection and financial summary afresh; no stale
      // preview or unsaved client-only room totals survive the reload.
      window.location.reload();
      return true;
    } finally {
      batchSelectionInFlight.current = false;
      setIsUpdatingHotel(false);
    }
  }

  return (
    <Card className="border-none shadow-none bg-white relative">
      <CardContent className="pt-2">
        {/* Header + Display Rates toggle */}
        <div className="flex flex-wrap justify-between items-center gap-2 py-2 mb-1">
          {/* ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Read-only mode: Show simple "Hotel Details (ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹ total)" like PHP */}
          {readOnly ? (
            <h2 className="text-lg font-semibold text-[#4a4260]">
              Hotel Details ({formatCurrency(getOverallSelectedHotelTotal())})
            </h2>
          ) : (
            <h2 className="text-sm font-bold tracking-wider text-[#5d5f65]">HOTEL LIST</h2>
          )}

          {/* PHP-style toggle switch */}
          <div className="flex flex-wrap items-center gap-3">
            {!readOnly && isValidatingAvailability && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#6b6380]" role="status" aria-live="polite">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Validating hotel availability…
              </div>
            )}
            {readOnly && onBulkCancelVouchers && Object.keys(selectedVoucherRows).length > 0 && (
              <Button
                size="sm"
                variant="destructive"
                className="text-xs"
                onClick={() => onBulkCancelVouchers(Object.values(selectedVoucherRows))}
              >
                Cancel Selected ({Object.keys(selectedVoucherRows).length})
              </Button>
            )}
            {!readOnly && onRefreshHotelAvailability && (
              <Button
                ref={checkAvailabilityButtonRef}
                type="button"
                size="sm"
                variant="outline"
                className="text-xs"
                disabled={isValidatingAvailability}
                onClick={checkHotelAvailability}
              >
                Check Availability
              </Button>
            )}
            {!readOnly && onResetHotels && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-xs"
                disabled={isValidatingAvailability}
                onClick={() => void onResetHotels()}
              >
                Reset Hotels
              </Button>
            )}
                    {!isAgentLogin && (
              <>
                <HotelRatesToggle store={hotelRatesVisibilityStore} styles={styles} />
              </>
            )}

            {!readOnly && (getAuthenticatedRoleId() === USER_ROLES.ADMIN || isTravelExpertUIAccount()) && (
              <OfflineHotelBookingDialog
                key={planId}
                planId={planId}
                groupType={activeGroupType}
                groupLabel={hotelTabs.find((tab) => Number(tab.groupType) === activeGroupType)?.label}
                rows={currentHotelRows}
                loadFreshHotelDetails={loadOfflineBookingHotelDetails}
                savedRoutes={committedHotelSelectionState.find((group) => group.groupType === activeGroupType)?.routes}
                destinations={routeDestinationFallback}
                roomCount={roomCount}
                occupancy={{ extraBedCount, childWithBedCount, childWithoutBedCount }}
                groupChanging={isChangingHotelGroup}
                bottomTriggerContainer={
                  isTravelExpertUIAccount() && !isExpiredItinerary
                    ? bottomOfflineBookingTriggerContainer
                    : null
                }
              />
            )}
          </div>
        </div>

        {/* ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ Unsaved Changes Indicator */}
        {unsavedSelections.size > 0 && (
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2">
            <span className="text-amber-600 font-medium">Warning: {unsavedSelections.size} unsaved hotel selection(s)</span>
            <span className="text-amber-600 text-sm">- Changes will be saved when you confirm the quotation</span>
          </div>
        )}

        {hotelSearchRecoveryMessage && !readOnly && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p className="font-medium">{hotelSearchRecoveryMessage}</p>
            <p className="mt-1 text-xs">Vehicle readiness is independent. Hotel availability is verified automatically.</p>
          </div>
        )}

        {/* Recommended Hotel Groups ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“ based on real backend groups */}
        {/* ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ IN READ-ONLY MODE: Hide tabs completely, no group type display */}
        {!readOnly && (hotelTabs?.length > 0 || draftGroupTypes.length > 0) ? (
          <HotelRecommendationTabs
            hotelTabs={hotelTabs}
            mountedGroupTypes={mountedGroupTypes}
            activeGroupType={activeGroupType ?? mountedGroupTypes[0] ?? 1}
            isPending={isChangingHotelGroup}
            setIsPending={setIsChangingHotelGroup}
            groupTotalsByType={groupTotalsByType}
            tableContextsByGroup={tableContextsByGroup}
            styles={styles}
            formatCurrency={formatCurrency}
            onTotalChange={onTotalChange}
            previewRecommendations={tboRecommendationPreviews}
            duplicateSavedGroups={duplicateSavedRecommendationGroups}
            recommendationIdentityWarning={recommendationIdentityWarning}
            draftGroupTypes={draftGroupTypes}
            stayDestinations={stayBlocksForRecommendation.map((stay) => stay.destination)}
            activeDraftGroup={draftRecommendationGroup}
            onDraftGroupChange={setDraftRecommendationGroup}
            onChoosePreview={async (offer) => {
              await chooseTboRecommendation({
                routeId: offer.routeId, hotelCode: offer.hotelCode,
                hotelName: offer.hotelName, roomType: offer.roomType,
                mealPlan: offer.mealPlan, checkInDate: offer.checkInDate,
                targetGroupType: offer.groupType,
              });
            }}
            onGroupChange={async (groupType, tabTotal) => {
              if (onGroupTypeChange) return onGroupTypeChange(groupType, tabTotal);
              setLocalGroupType(groupType);
              return tabTotal;
            }}
          />
        ) : (
          <HotelListTable context={supportsTboRoomBatches ? tableContextsByGroup[activeGroupType ?? 1] : tableContext} />
        )}
      </CardContent>

      <HotelListDialogs
        batchFareReview={batchFareReview}
        onBatchFareDecision={finishBatchFareReview}
        context={{
          stayExtensionModalState,
          setStayExtensionModalState,
          formatDisplayDate,
          formatCurrency,
          openConfirmDialogForAction,
          setPendingHotelAction,
          setShowConfirmDialog,
          showConfirmDialog,
          pendingHotelAction,
          isUpdatingHotel,
          hotelActionPhase,
          handleConfirmHotelSelection,
          handleCancelHotelAction,
          setRoomSelectionModal,
          roomSelectionModal,
           toast,
           onRefreshSelectedHotel,
           pendingHotelRemoval,
           setPendingHotelRemoval,
           isRemovingHotel,
           handleConfirmHotelRemoval,
        }}
      />

      <Dialog
        open={hotelChangeDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeHotelChangeDialog(false);
            closeExpandedHotelList();
          }
        }}
      >
        <DialogContent
          data-testid="change-hotel-dialog"
          className="max-h-[92vh] max-w-6xl overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>Change Hotel</DialogTitle>
            <DialogDescription>
              {hotelChangeDialogTarget
                ? `Choose an available hotel for ${String(hotelChangeDialogTarget.row.day || 'this stay')}.`
                : 'Choose an available hotel for this stay.'}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-16 overflow-x-auto">
            <table className="w-full">
              <tbody ref={setHotelChangePaneHost} data-testid="change-hotel-pane-host" />
            </table>
          </div>
        </DialogContent>
      </Dialog>

      <HotelierContactDialog
        open={Boolean(changeHoldConfirmation)}
        title="Remove existing hotel hold?"
        description={<>Changing from <strong>{changeHoldConfirmation?.hotelName}</strong> will remove its active hold before the new hotel is saved.{changeHoldConfirmation?.isOffline
          ? " Confirm you contacted the hotelier and enter the contact details used for the release."
          : " Confirm to continue with the hotel change and provider-specific hold cancellation."}</>}
        contactName={changeHoldConfirmation?.contactName || ""}
        onContactNameChange={(contactName) => setChangeHoldConfirmation((current) => current ? { ...current, contactName } : current)}
        contactPhone={changeHoldConfirmation?.contactPhone || ""}
        onContactPhoneChange={(contactPhone) => setChangeHoldConfirmation((current) => current ? { ...current, contactPhone } : current)}
        phoneOptions={changeHoldConfirmation?.phoneOptions || []}
        selectedPhoneOption={changeHoldConfirmation?.selectedPhoneOption || OTHER_HOTELIER_PHONE_OPTION}
        onPhoneOptionChange={(selectedPhoneOption) => setChangeHoldConfirmation((current) => current ? {
          ...current,
          selectedPhoneOption,
          contactPhone: selectedPhoneOption === OTHER_HOTELIER_PHONE_OPTION ? "" : selectedPhoneOption,
        } : current)}
        showContactFields={Boolean(changeHoldConfirmation?.isOffline)}
        confirmed={Boolean(changeHoldConfirmation?.confirmedContact)}
        onConfirmedChange={(confirmedContact) => setChangeHoldConfirmation((current) => current ? { ...current, confirmedContact } : current)}
        confirmationText={changeHoldConfirmation?.isOffline
          ? "I confirm that I contacted the hotelier and they agreed to release this hold."
          : undefined}
        isSubmitting={isRemovingChangeHold}
        cancelLabel="Keep Hold"
        confirmLabel="Confirm Removal & Continue"
        submittingLabel="Removing Hold…"
        confirmClassName="bg-red-600 hover:bg-red-700"
        onClose={dismissChangeHotelHoldRemoval}
        onConfirm={() => void finishChangeHotelHoldRemoval()}
      />

      <Dialog
        open={!readOnly && unchangedRatesQuoteId === quoteId}
        onOpenChange={(open) => {
          if (!open) setUnchangedRatesQuoteId(null);
        }}
      >
        <DialogContent
          hideClose
          className="w-[calc(100%-2rem)] rounded-lg sm:max-w-sm"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            checkAvailabilityButtonRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Hotel rates unchanged</DialogTitle>
            <DialogDescription>No rate changes were found for the selected hotels.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button">OK</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Availability refreshes update the Hotel List in place and show one
          old-versus-new reconciliation item for each affected selection. */}
      <HotelAvailabilityReviewDialog
        open={Boolean(changeSummaryForModal?.hasChanges)}
        onOpenChange={(open) => {
          if (!open) setChangeSummaryForModal(null);
        }}
        description="Review the saved and proposed hotel details. Changes that require approval are applied when you approve them."
        actions={<>
          {hasChangesToApprove && (
            <Button
              type="button"
              variant="outline"
              disabled={isAcknowledgingAvailabilityChanges}
              onClick={() => {
                dismissedAvailabilitySummaryKeyRef.current = getAvailabilitySummaryKey(changeSummaryForModal);
                setChangeSummaryForModal(null);
              }}
            >
              Keep saved prices
            </Button>
          )}
          {onRefreshHotelAvailability && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                dismissedAvailabilitySummaryKeyRef.current = null;
                setChangeSummaryForModal(null);
                void checkHotelAvailability();
              }}
              disabled={isAcknowledgingAvailabilityChanges || isValidatingAvailability}
            >
              {isValidatingAvailability && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Refresh availability
            </Button>
          )}
          <Button onClick={acknowledgeAvailabilityChanges} disabled={isAcknowledgingAvailabilityChanges}>
            {isAcknowledgingAvailabilityChanges && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {hasChangesToApprove ? "Approve changes" : "Close"}
          </Button>
        </>}
      >
          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {(changeSummaryForModal?.changes || []).map((change) => {
              const unavailable = change.changeType === "SELECTION_UNAVAILABLE";
              const previousClass = unavailable ? "line-through text-red-700" : "";
              return (
              <div key={`${change.changeType}-${change.routeId}-${change.groupType}-${change.date || "no-date"}-${change.previous?.optionKey || "none"}-${change.current?.optionKey || "none"}`} className="rounded-lg border border-[#ddd6fe] bg-[#faf9ff] p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#4a4260]">{changeLabel(change.changeType)}</p>
                    <p className="text-xs text-[#6b6380]">
                      {change.selectionOrigin === "USER_SELECTED" ? "Manually selected" : "Auto-selected"}
                    </p>
                  </div>
                  <span className="text-xs text-[#6b6380]">{formatChangeDay(change.day)} · {change.date || "—"} · {change.destination || "—"} · Group {change.groupType}</span>
                </div>
                {change.changeType === "SELECTION_UNAVAILABLE" && change.selectionOrigin === "USER_SELECTED" && (
                  <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-800">
                    This manual selection was not changed. Choose another available hotel or room from the hotel pane.
                  </p>
                )}
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <div className={`rounded border p-2 ${change.changeType === "SELECTION_UNAVAILABLE" ? "border-red-300 bg-red-50" : "bg-white"}`}>
                    <p className="text-xs font-semibold uppercase text-[#81768e]">Previous</p>
                    <p className={previousClass}>{formatChangeValue(change.previous?.hotelName)}</p>
                    <p className={`text-xs text-[#6b6380] ${previousClass}`}>{formatChangeValue(change.previous?.roomType)} · {formatChangeValue(change.previous?.mealPlan)}</p>
                    <p className={`text-xs text-[#6b6380] ${previousClass || (change.priceDelta !== null && change.priceDelta !== undefined && change.priceDelta !== 0 ? "line-through" : "")}`}>Price: {formatChangeValue(change.previousPrice ?? change.previous?.totalPrice)}</p>
                  </div>
                  <div className="rounded border bg-white p-2">
                    <p className="text-xs font-semibold uppercase text-[#81768e]">{unavailable ? "Suggested" : "Proposed"}</p>
                    <p>{formatChangeValue(change.current?.hotelName)}</p>
                    {change.current?.roomBatchPrices?.length ? (
                      <>
                        <p className="text-xs text-[#6b6380]">{formatChangeValue(change.current.mealPlan)}</p>
                        <HotelRoomBatchPrices prices={change.current.roomBatchPrices} nights={change.current.roomBatchPriceNights} />
                      </>
                    ) : (
                      <p className="text-xs text-[#6b6380]">{formatChangeValue(change.current?.roomType)} · {formatChangeValue(change.current?.mealPlan)}</p>
                    )}
                    <p className="text-xs text-[#6b6380]">Price: {formatChangeValue(change.currentPrice ?? change.current?.totalPrice)}</p>
                  </div>
                </div>
                {change.bookingTermChanges?.map((term) => (
                  <p key={term.label} className="mt-2 break-words text-xs text-[#6b6380]">
                    <strong>{term.label}</strong> changed from {term.previous} to {term.current}.
                  </p>
                ))}
                {change.priceDelta !== null && change.priceDelta !== undefined && change.priceDelta !== 0 && (
                  <p className={`mt-2 text-xs font-semibold ${change.priceDelta > 0 ? "text-red-700" : "text-emerald-700"}`}>
                    Price delta: {change.priceDelta > 0 ? "+" : ""}{formatCurrency(change.priceDelta)}
                  </p>
                )}
              </div>
              );
            })}
          </div>
      </HotelAvailabilityReviewDialog>

    </Card>
  );
};
