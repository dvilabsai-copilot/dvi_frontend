/* eslint-disable @typescript-eslint/no-explicit-any */
import React from "react";
import { getHotelCardPricing } from "./hotelCardPricing";
import { getVerifiedTboSupplierOffer } from "./tboSupplierBatchOffer.util";
import { getTboSupplierCodeFromRate, getVerifiedTboRatePropertyCode } from "./tboAvailabilityHotelCode.util";
import { getSavedTboAssignedRoomTypes, getSavedTboMultiBatchStay } from "../itinerary-details/utils/tboMultiBatchBookingSelection.utils";
import type { TboStayBlock } from "./tboMultiDestinationStay.util";
import { ItineraryService } from '@/services/itinerary';
import { Image as ImageIcon, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { AutoSuggestSelect } from "@/components/AutoSuggestSelect";
import type { ItineraryHotelRow } from "../ItineraryDetails";
import type { HotelRoomDetail } from "./hotelList.types";
import { HotelStayPanePresentation } from "./HotelStayPanePresentation";
import { HotelRowPriceTooltip } from "./HotelRowPriceTooltip";
import {
  getHotelCardProviderDisplayName,
  isHoldableVsrRate,
  isDirectApiTboRate,
  replaceStaahBrandForDisplay,
} from "@/utils/hotelProviderDisplay";
import { resolveUploadUrl } from "@/lib/api";
import { HotelGalleryDialog } from "@/components/hotels/HotelGalleryDialog";
import { HotelActionsMenu } from "../itinerary-details/components/HotelActionsMenu";
import { getHotelDetailsIds } from "../itinerary-details/utils/hotelHoldEligibility.utils";
import {
  filterHotelsByMealPlan,
  filterHotelsByRoomType,
  getSelectableMealPlanFilterOptions,
  getMealPlanFilterOptions,
  getRoomTypeFilterOptions,
  getRoomSelectionDisplayLabel,
  getRoomCategoryEditorTarget,
  getSelectedRoomTypeLabels,
  shouldShowRoomTypeEditor,
  getRoomTypeEditorProvider,
  getVisibleHotelCardOptions,
  getHotelsForStay,
  getMealPlanCodes,
  getSelectableMealPlanCodes,
  getMealPlanDisplayLabel,
  getHotelMealPlanValue,
  getHotelRoomTypeValue,
  getAuthoritativeSelectedHotelForCards,
  getAuthoritativeSelectedOccupancyAmount,
  applySelectedPriceSnapshotOverride,
  getCompactSelectionRoomPricing,
  getIdentitySafeSelectedPriceSnapshot,
  getHotelCardGroupingIdentity,
  getHotelSupplierPropertyCode,
  isSameHotelCardIdentity,
  isSameHotelPropertyIdentity,
  isSameHotelRateIdentity,
  isSameHotelSelectionIdentity,
  isMixedAxisRoomsSelection,
  findHotelSelectionForStay,
  mergeHotelCardOptions,
  mergeHotelOptions,
  getHotelPaneKey,
  normalizeHotelIdentity,
  normalizeHotelDisplayName,
  normalizeRoomTypeFilterLabel,
  isPlaceholderHotel,
  isVsrHotel,
  usesAuthoritativeOccupancyPricing,
  isOwnStayRow,
  capVsrHotelCards,
  getHotelCardLimitForPage,
  filterHotelsBySearchQuery,
  canRefreshSelectedTboRate,
} from "./hotelList.utils";

type HotelListTableContext = Record<string, any>;

type HotelListTableProps = { context: HotelListTableContext };
const HOTEL_CARD_BATCH_SIZE = 20;

function LoadVsrCardRooms({ scope, routeId, groupType, codes, load }: {
  scope: string;
  routeId: number;
  groupType: number;
  codes: string;
  load: (scope: string, routeId: number, groupType: number, codes: string) => void;
}) {
  React.useEffect(() => {
    if (codes) load(scope, routeId, groupType, codes);
  }, [scope, routeId, groupType, codes, load]);
  return null;
}

const parseHoldSelectionIds = (value: unknown): number[] => {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = value.split(",");
    }
  }
  if (typeof parsed === "number" && Number.isInteger(parsed) && parsed > 0) return [parsed];
  if (!Array.isArray(parsed)) return [];
  return Array.from(new Set(parsed.map(Number).filter((id) => Number.isInteger(id) && id > 0)));
};

const getHotelGalleryImages = (
  hotel: HotelRoomDetail,
  options: HotelRoomDetail[] = [],
): string[] => Array.from(new Set(
  [
    hotel.primaryImageUrl,
    ...(Array.isArray(hotel.images) ? hotel.images : []),
    ...options.flatMap((option) => [
      option.primaryImageUrl,
      ...(Array.isArray(option.images) ? option.images : []),
    ]),
  ]
    .map((image) => String(image || "").trim())
    .filter(Boolean),
));

/**
 * Category fallback reasons are persisted as numeric category buckets by the
 * API. Keep that identity intact, but use the business label in the table.
 */
const formatCategoryFallbackReason = (reason: unknown): string => {
  const value = String(reason ?? '').trim();
  if (!value) return '';
  return value.replace(/\b2\*\s+selected\b/gi, 'Budget selected');
};

const formatHotelCategoryLabel = (
  hotel: Record<string, unknown> | null | undefined,
  normalizeStar: (value: unknown) => number | null,
): string => {
  const categoryValues = [
    hotel?.hotelCategoryName,
    hotel?.hotelCategoryCode,
    hotel?.category,
    hotel?.hotelCategory,
    hotel?.hotel_category,
  ];
  if (hotel?.isHouseboat === true || categoryValues.some((value) => /house\s*boat/i.test(String(value ?? '')))) {
    return 'Houseboat';
  }
  const star = normalizeStar(categoryValues.find((value) => value !== undefined && value !== null && String(value).trim() !== '') ?? hotel?.rating);
  return star ? `${star}*` : '';
};

// A failed preview invalidates the displayed property for the clicked route,
// not just the transient nested rate object. Keep the key at property scope so
// a rebuilt card cannot become clickable again because its option object was
// normalized differently.
const getIntentUnavailableCardKey = (hotel: any, routeIdOverride?: number): string => {
  const routeId = Number(
    routeIdOverride ?? hotel?.itineraryRouteId ?? hotel?.itinerary_route_id ?? hotel?.routeId ?? 0,
  ) || 0;
  const provider = String(hotel?.provider || '').trim().toLowerCase();
  const property = String(
    hotel?.canonicalHotelId ??
      hotel?.canonical_hotel_id ??
      hotel?.providerHotelCode ??
      hotel?.provider_hotel_code ??
      hotel?.hotelCode ??
      hotel?.hotel_code ??
      hotel?.hotelId ??
      hotel?.hotel_id ??
      hotel?.hotelName ??
      '',
  ).trim().toLowerCase();
  return [routeId, provider, property].join('|');
};

export const HotelListTable: React.FC<HotelListTableProps> = ({ context }) => {
  // The day header is an editor for the persisted hotel-rate selection.
  // It must never behave as a recommendation-wide card filter.
  const [editingFieldByStay, setEditingFieldByStay] = React.useState<
    Record<string, "hotel" | "roomType" | "mealPlan" | null>
  >({});
  // Keep a card's temporary meal-plan choice independent of the persisted
  // selected row. This allows a non-selected card to be configured before
  // the user clicks Choose.
  const [selectedMealPlanByHotel, setSelectedMealPlanByHotel] =
  React.useState<Record<string, string>>({});

const [editingCardMealPlanByHotel, setEditingCardMealPlanByHotel] =
  React.useState<Record<string, boolean>>({});
  // Keep the visible room label alongside the rate key. Availability refreshes
  // can rebuild rate objects and change their serialized identity, even though
  // the user's room choice is still the same.
  const [selectedRoomTypeValueByHotel, setSelectedRoomTypeValueByHotel] = React.useState<Record<string, string>>({});
  // Keep the property identity stable while a card-level room/meal choice is
  // being previewed. Supplier rate rows can contain a different or incomplete
  // hotel identity than the property card that owns them.
  const [cardPropertyIdentityByHotel, setCardPropertyIdentityByHotel] = React.useState<Record<string, Record<string, unknown>>>({});
  const [mealPlanPreviewAmountByHotel, setMealPlanPreviewAmountByHotel] = React.useState<Record<string, { optionKey: string; amount: number }>>({});
  const [mealPlanPreviewKey, setMealPlanPreviewKey] = React.useState<string | null>(null);
  const [refreshedOptionsByStay, setRefreshedOptionsByStay] = React.useState<Record<string, HotelRoomDetail[]>>({});
  const [refreshingStayKey, setRefreshingStayKey] = React.useState<string | null>(null);
  const stayRefreshSequenceRef = React.useRef(0);
  const [hotelCardLimit, setHotelCardLimit] = React.useState(HOTEL_CARD_BATCH_SIZE);
  const [galleryHotel, setGalleryHotel] = React.useState<{ name: string; images: string[] } | null>(null);
  const [pendingBatchCard, setPendingBatchCard] = React.useState<string | null>(null);
  const [batchSelectionError, setBatchSelectionError] = React.useState<{ key: string; message: string } | null>(null);
  const [intentUnavailableByCard, setIntentUnavailableByCard] = React.useState<Record<string, { message: string; dates: string[] }>>({});
  const [offlineTarget, setOfflineTarget] = React.useState<{ key: string; quoteId: string; paneKey: string; routeId: number } | null>(null);
  const [offlineResult, setOfflineResult] = React.useState<{ key: string; hotels: ItineraryHotelRow[]; failed?: boolean } | null>(null);
  const previousExpandedRowKeyRef = React.useRef<string | null>(null);

  const {
    styles,
    hotelRatesVisibilityStore,
    currentHotelRows,
    getStayKey,
    expandedRowKey,
    hotelChangeDialogPaneKey,
    hotelChangePaneHost,
    onHotelChangeSelectionApplied,
    onBeforeConfirmHotelChange,
    isExternalStayRow,
    getHotelAmountWithRooms,
    getResolvedDestination,
    getEffectiveRoomCount,
    roomCount,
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
    hotelHoldRequests = [],
    onViewHotelVoucher,
    onCancelHotelHold,
    toast,
    hotelSearchQuery,
    setHotelSearchQuery,
    searchHobseHotels,
    hobseSearchResultsByPane = {},
    hobseSearchStatusByPane = {},
    handleRowClick,
    closeExpandedHotelList,
    loadingRowKey,
    activeGroupType,
    selectedByGroup,
    userSelectedByGroup,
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
    pickListFromKeys,
    normalizeTextList,
    routePagination,
    isLoadingMore,
    hotelPaginationMessage,
    onLoadMore,
    handleChooseOrUpdateHotel,
    getCheckedHotelCardQuote,
    onTemporarySelectionCostPreview,
    onRefreshSelectedHotel,
    allowSelectedRateRefresh = false,
     requestHotelRemoval,
    isUpdatingHotel,
   pendingHotelAction,
selectedHotelId,
getOverallSelectedHotelTotal,
currentTabTotal,
mealPlanCode,
roomDetails,
setRoomSelectionModal,
    Button,
    Loader2,
    ArrowUp,
    ArrowDown,
    roomDetailsCache = {},
    localHotels = [],
    localRestrictedHotels = [],
    roomCount: contextRoomCount,
    extraBedCount: contextExtraBedCount = 0,
    childWithBedCount: contextChildWithBedCount = 0,
    childWithoutBedCount: contextChildWithoutBedCount = 0,
    costBreakdown: contextCostBreakdown,
    planId: contextPlanId,
    quoteId: contextQuoteId,
    selectionResetKey,
    searchRunId: contextSearchRunId = '',
    mealPlanAutoSelectionBlocks = [],
    sharedHotelInventory = [],
    vsrHotelCardLimit = 50,
    hotelIndex = [],
    hotelSelectionState = [],
  } = context;
  const requestedVsrRooms = React.useMemo(() => new Set<string>(), [
    contextQuoteId, contextSearchRunId, selectionResetKey,
  ]);
  const [vsrRoomOptions, setVsrRoomOptions] = React.useState<Record<string, Record<string, HotelRoomDetail[] | null>>>({});
  const loadVsrCardRooms = React.useCallback((scope: string, routeId: number, groupType: number, codes: string) => {
    const newCodes = codes.split(',').filter(code => !requestedVsrRooms.has(`${scope}/${code}`));
    if (newCodes.length === 0) return;
    newCodes.forEach(code => requestedVsrRooms.add(`${scope}/${code}`));
    const setBatch = (options: Record<string, HotelRoomDetail[] | null>) => {
      setVsrRoomOptions(previous => ({ ...previous, [scope]: { ...previous[scope], ...options } }));
    };
    setBatch(Object.fromEntries(newCodes.map(code => [code, null])));
    for (let start = 0; start < newCodes.length; start += HOTEL_CARD_BATCH_SIZE) {
      const batch = newCodes.slice(start, start + HOTEL_CARD_BATCH_SIZE);
      const roomsByCode: Record<string, HotelRoomDetail[]> = Object.fromEntries(batch.map(code => [code, []]));
      void ItineraryService.getVsrRoomOptions(contextQuoteId, routeId, groupType, batch)
        .then(({ hotels }) => {
          for (const rate of hotels || []) {
            const code = getVerifiedTboRatePropertyCode(rate);
            if (isVsrHotel(rate) && roomsByCode[code]) roomsByCode[code].push(rate);
          }
          setBatch(roomsByCode);
        })
        .catch(() => setBatch(roomsByCode));
    }
  }, [contextQuoteId, requestedVsrRooms]);

  React.useEffect(() => {
    if (!offlineTarget || offlineTarget.quoteId !== contextQuoteId ||
      (offlineTarget.paneKey !== expandedRowKey && offlineTarget.paneKey !== hotelChangeDialogPaneKey)) return;
    const controller = new AbortController();
    setOfflineResult(null);
    void ItineraryService.getOfflineHotelCatalogue(offlineTarget.quoteId, offlineTarget.routeId, controller.signal)
      .then(({ hotels }) => {
        if (!controller.signal.aborted) setOfflineResult({ key: offlineTarget.key, hotels });
      })
      .catch(() => {
        if (!controller.signal.aborted) setOfflineResult({ key: offlineTarget.key, hotels: [], failed: true });
      });
    return () => controller.abort();
  }, [contextQuoteId, offlineTarget, expandedRowKey, hotelChangeDialogPaneKey]);
  const markIntentUnavailable = React.useCallback((failedRoom: HotelRoomDetail, preview: any, fallbackRouteId: number) => {
    const affectedRouteIds = Array.isArray(preview?.affectedRouteIds) && preview.affectedRouteIds.length > 0
      ? preview.affectedRouteIds.map((id: unknown) => Number(id)).filter((id: number) => Number.isFinite(id) && id > 0)
      : [fallbackRouteId];
    const message = String(
      preview?.message || 'This hotel is no longer available for the selected stay. Refresh hotel availability and try again.',
    ).trim();
 const keys: string[] = Array.from(new Set<string>(
  affectedRouteIds.map((affectedRouteId: number) =>
    getIntentUnavailableCardKey(failedRoom, affectedRouteId)
  ),
));
    setIntentUnavailableByCard((previous) => {
      const next = { ...previous };
      keys.forEach((key) => {
        next[key] = {
          message,
          dates: Array.isArray(preview?.failedDates)
            ? preview.failedDates.filter(Boolean).map(String)
            : Array.isArray(preview?.logicalStay?.stayDates)
            ? preview.logicalStay.stayDates.filter(Boolean).map(String)
            : [],
        };
      });
      return next;
    });
  }, []);
  const showRates = React.useSyncExternalStore(
    hotelRatesVisibilityStore.subscribe,
    hotelRatesVisibilityStore.getSnapshot,
    hotelRatesVisibilityStore.getSnapshot,
  );
  const contextHotelMarginPercentage = Number(contextCostBreakdown?.hotelPresentation?.hotelMarginPercentage || 0);
const quoteIdFromPath = React.useMemo(() => {
  if (typeof window === "undefined") return "";

  const pathParts = window.location.pathname
    .split("/")
    .filter(Boolean);

  return String(pathParts[pathParts.length - 1] || "").trim();
}, []);

const profitStorageKey = quoteIdFromPath
  ? `public-itinerary-profit:${quoteIdFromPath}`
  : "";

const [profitAmount, setProfitAmount] = React.useState(() => {
  if (
    typeof window === "undefined" ||
    !profitStorageKey
  ) {
    return "";
  }

  const savedProfit =
    window.localStorage.getItem(profitStorageKey);

  if (savedProfit === null) {
    return "";
  }

  const numericProfit = Number(savedProfit);

  return Number.isFinite(numericProfit) &&
    numericProfit >= 0
    ? savedProfit
    : "";
});

React.useEffect(() => {
  if (!profitStorageKey) return;

  const handleProfitSync = (
    event: Event,
  ) => {
    const customEvent = event as CustomEvent<{
      key: string;
      value: string;
    }>;

    if (
      customEvent.detail?.key !==
      profitStorageKey
    ) {
      return;
    }

    setProfitAmount(
      customEvent.detail.value,
    );
  };

  window.addEventListener(
    "dvi-profit-change",
    handleProfitSync,
  );

  return () => {
    window.removeEventListener(
      "dvi-profit-change",
      handleProfitSync,
    );
  };
}, [profitStorageKey]);

const handleProfitAmountChange = React.useCallback(
  (value: string) => {
    if (value !== "") {
      const numericValue = Number(value);

      if (
        !Number.isFinite(numericValue) ||
        numericValue < 0
      ) {
        return;
      }
    }

    setProfitAmount(value);

    if (!profitStorageKey) return;

    if (value === "") {
      window.localStorage.removeItem(
        profitStorageKey,
      );
    } else {
      window.localStorage.setItem(
        profitStorageKey,
        value,
      );
    }

    window.dispatchEvent(
      new CustomEvent(
        "dvi-profit-change",
        {
          detail: {
            key: profitStorageKey,
            value,
          },
        },
      ),
    );
  },
  [profitStorageKey],
);
  // New API payloads keep route/date identity in hotelSelectionState.routes
  // while compact recommendation rows may omit `day` and `date`. Build a
  // stable route-date lookup so those rows still render the correct itinerary
  // day and all subsequent inventory lookups use the same stay date.
  const routeDateMeta = React.useMemo(() => {
    const byRoute = new Map<number, { day: string; date: string }>();
    const selectionStateRoutes = (hotelSelectionState || []).flatMap((group: any) => group?.routes || []);
    const apiStayRoutes = Array.isArray(context?.stayRoutes) ? context.stayRoutes : [];
    const routes = [...selectionStateRoutes, ...apiStayRoutes]
      .map((route: any) => ({
        routeId: Number(route?.routeId || route?.itineraryRouteId || 0),
        date: String(route?.routeDate || route?.date || '').slice(0, 10),
      }))
      .filter((route: any) => route.routeId > 0 && route.date)
      .sort((a: any, b: any) => a.date.localeCompare(b.date));
    const dayByDate = new Map<string, number>();
    routes.forEach((route: any) => {
      if (!dayByDate.has(route.date)) dayByDate.set(route.date, dayByDate.size + 1);
    });
    routes.forEach((route: any) => {
      if (!byRoute.has(route.routeId)) {
        byRoute.set(route.routeId, {
          day: `Day ${dayByDate.get(route.date)} | ${route.date}`,
          date: route.date,
        });
      }
    });
    return byRoute;
  }, [context?.stayRoutes, hotelSelectionState]);
  const orderedHotelRows = React.useMemo(() => (
    [...(currentHotelRows || [])].sort((a: any, b: any) => {
      const dateA = String(a?.date || routeDateMeta.get(Number(a?.itineraryRouteId || a?.routeId || 0))?.date || '').slice(0, 10);
      const dateB = String(b?.date || routeDateMeta.get(Number(b?.itineraryRouteId || b?.routeId || 0))?.date || '').slice(0, 10);
      return dateA.localeCompare(dateB) || String(a?.day || '').localeCompare(String(b?.day || ''));
    })
  ), [currentHotelRows, routeDateMeta]);

  // DVI_HOTEL_PANE_STAY_OPEN_V7: the row's display date can be rehydrated
  // from a different API field after interacting with a card. Never mistake
  // that presentation-only key change for an intentional close action.
  const exactExpandedPanePresent = Boolean(expandedRowKey && orderedHotelRows.some(
    (row) => getHotelPaneKey(row) === expandedRowKey,
  ));
  const expandedRouteId = Number(String(expandedRowKey || '').split('::')[0]) || 0;
  const firstExpandedRouteRow = !exactExpandedPanePresent && expandedRouteId > 0
    ? orderedHotelRows.find((row) =>
        Number(row.itineraryRouteId || row.routeId || 0) === expandedRouteId,
      )
    : null;

  // Use the same ordered rows that are rendered below. The previous code
  // compared an index from currentHotelRows with an index from
  // orderedHotelRows, so sorting could silently suppress the Day 0 row.
  const firstEarlyCheckInRowKey = React.useMemo(() => {
    const firstEarlyRow = orderedHotelRows.find((row: any) => (
      Boolean(row?.previousDayBilling?.date) && row?.previousDayBillingSynthetic !== true
    ));
    return firstEarlyRow ? getStayKey(firstEarlyRow) : null;
  }, [getStayKey, orderedHotelRows]);

  const sharedSelectionInventory = React.useMemo(() => (
    (hotelSelectionState || []).flatMap((group: any) => (
      (group?.routes || [])
        .filter((route: any) => route?.selectionStatus === 'SELECTED' && route?.selected)
        .map((route: any) => {
          const selected = route.selected || {};
          const snapshot = selected.selectedPriceSnapshot && typeof selected.selectedPriceSnapshot === 'object'
            ? selected.selectedPriceSnapshot
            : {};
          const provider = String(selected.provider || snapshot.provider || 'tbo').trim().toLowerCase();
          const hotelCode = String(
            selected.hotelCode || selected.providerHotelCode || snapshot.hotelCode || snapshot.providerHotelCode || selected.canonicalHotelId || '',
          ).trim();
          const totalPrice = Number(selected.totalPrice || snapshot.totalPrice || 0);
          const pricePerNight = Number(selected.pricePerNight || snapshot.pricePerNight || totalPrice || 0);
          return {
            ...snapshot,
            groupType: 0,
            itineraryRouteId: Number(route.routeId || 0),
            routeId: Number(route.routeId || 0),
            date: String(route.routeDate || '').slice(0, 10),
            checkInDate: String(route.routeDate || '').slice(0, 10),
            hotelId: Number(selected.canonicalHotelId || snapshot.canonicalHotelId || 0),
            canonicalHotelId: Number(selected.canonicalHotelId || snapshot.canonicalHotelId || 0) || null,
            hotelCode,
            providerHotelCode: String(selected.providerHotelCode || snapshot.providerHotelCode || hotelCode),
            hotelName: String(selected.hotelName || snapshot.hotelName || '').trim(),
            category: Number(selected.category || snapshot.category || 0),
            roomType: String(selected.roomType || snapshot.roomType || '').trim(),
            mealPlan: String(selected.mealPlan || snapshot.mealPlan || '').trim(),
            pricePerNight,
            totalPrice,
            cardQuote: selected.cardQuote,
            totalHotelCost: totalPrice || pricePerNight,
            provider,
            requestedCategory: Number(selected.requestedCategory || snapshot.requestedCategory || 0) || null,
            selectedCategory: Number(selected.selectedCategory || snapshot.selectedCategory || selected.category || snapshot.category || 0) || null,
            categoryFallbackApplied: Boolean(selected.categoryFallbackApplied ?? snapshot.categoryFallbackApplied),
            categoryFallbackReason: String(selected.categoryFallbackReason || snapshot.categoryFallbackReason || '').trim() || null,
            isBookable: true,
            isLiveBookable: true,
            isSelectable: true,
            isSelected: false,
            selectionStatus: 'AVAILABLE',
            rateOptionId: String(selected.rateOptionId || snapshot.rateOptionId || selected.selectionKey || '').trim(),
          };
        })
    )).filter((hotel: any) => hotel.hotelName && hotel.itineraryRouteId > 0)
  ), [hotelSelectionState]);

React.useEffect(() => {
  setEditingFieldByStay({});
  setSelectedMealPlanByHotel({});
  setEditingCardMealPlanByHotel({});
  setSelectedRoomTypeValueByHotel({});
    setMealPlanPreviewAmountByHotel({});
    setMealPlanPreviewKey(null);
    setRefreshedOptionsByStay({});
    stayRefreshSequenceRef.current += 1;
    setRefreshingStayKey(null);
    setHotelCardLimit(HOTEL_CARD_BATCH_SIZE);
    setIntentUnavailableByCard({});
  }, [selectionResetKey, contextSearchRunId]);

  React.useEffect(() => {
    stayRefreshSequenceRef.current += 1;
    setRefreshingStayKey(null);
    setIntentUnavailableByCard({});
  }, [contextQuoteId, activeGroupType]);

  React.useEffect(() => {
    // Pagination can temporarily clear and restore the expanded key while
    // the parent merges the next API page. Do not treat that transient
    // null/restore as a new pane, or the appended cards remain hidden behind
    // the initial 20-card render window. Reset only when the user opens a
    // different stay.
    if (!expandedRowKey) return;
    const previousExpandedRowKey = previousExpandedRowKeyRef.current;
    if (previousExpandedRowKey && previousExpandedRowKey !== expandedRowKey) {
      setHotelCardLimit(HOTEL_CARD_BATCH_SIZE);
    }
    previousExpandedRowKeyRef.current = expandedRowKey;
  }, [expandedRowKey]);

  // The row editor is entered by clicking the pencil, before the nested
  // selector necessarily opens.  Close that editor when the user clicks
  // anywhere outside the active row so the pencil is restored.  The card
  // inventory and selection state remain untouched.
  React.useEffect(() => {
    const hasActiveEditor = Object.values(editingFieldByStay).some(Boolean);
    if (!hasActiveEditor) return;

    const handleOutsidePointerDown = (event: globalThis.MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const activeEditorRow = Array.from(
        document.querySelectorAll<HTMLElement>('[data-hotel-editor-row]'),
      ).find((row) => row.contains(target));
      if (activeEditorRow) return;
      setEditingFieldByStay((previous) => {
        const next = { ...previous };
        let changed = false;
        Object.keys(next).forEach((key) => {
          if (next[key]) {
            next[key] = null;
            changed = true;
          }
        });
        return changed ? next : previous;
      });
    };

    document.addEventListener('mousedown', handleOutsidePointerDown);
    return () => document.removeEventListener('mousedown', handleOutsidePointerDown);
  }, [editingFieldByStay]);

const formatDateOnly = (value?: string | null): string => {
  const datePart = String(value || '').slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return '-';
  }

  const [year, month, day] = datePart.split('-');

  return `${day}/${month}/${year}`;
};

const formatAvailabilityDate = (value?: string | null): string => {
  const datePart = String(value || '').slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return '-';
  }

  const [year, month, day] = datePart.split('-');

  return `${day}/${month}/${year}`;
};

  const formatGuestArrivalTime = (value?: string | null): string => {
    if (!value) return 'early morning';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'early morning';
    return parsed
      .toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'UTC',
      })
      .replace(':00', '');
  };

  const getSelectedHotelMatch = (
  hotel: HotelRoomDetail,
  selectedHotel: ItineraryHotelRow | HotelRoomDetail | null | undefined
): boolean => {
    if (!selectedHotel) return false;

    const hotelRouteId = Number((hotel as any).itineraryRouteId || (hotel as any).routeId || 0);
    const selectedRouteIds = [
      Number((selectedHotel as any).itineraryRouteId || (selectedHotel as any).routeId || 0),
      ...(((selectedHotel as any).routeIds || []) as unknown[]).map((id) => Number(id)),
    ].filter((id) => Number.isFinite(id) && id > 0);
    if (hotelRouteId > 0 && selectedRouteIds.length > 0 && !selectedRouteIds.includes(hotelRouteId)) return false;

    const hotelGroup = Number((hotel as any).groupType || 0);
    const selectedGroup = Number((selectedHotel as any).groupType || 0);
    if (hotelGroup > 0 && selectedGroup > 0 && hotelGroup !== selectedGroup) return false;

    const hotelProvider = String((hotel as any).provider || '').trim().toLowerCase();
    const selectedProvider = String((selectedHotel as any).provider || '').trim().toLowerCase();
    if (hotelProvider && selectedProvider && hotelProvider !== selectedProvider) return false;

    const hotelCode = String((hotel as any).hotelCode || (hotel as any).hotelId || '').trim().toLowerCase();
    const selectedCode = String((selectedHotel as any).hotelCode || (selectedHotel as any).hotelId || '').trim().toLowerCase();
    if (hotelCode && selectedCode && hotelCode === selectedCode) return true;

    return normalizeHotelDisplayName((hotel as any).hotelName).toLowerCase() ===
      normalizeHotelDisplayName((selectedHotel as any).hotelName).toLowerCase();
  };

  // This handler runs before the expanded-card helpers are created inside the
  // row renderer. Keep its price ordering dependency at component scope so a
  // meal-plan change can select and persist a candidate without relying on an
  // out-of-scope local function.
  const sortHotelOptionsByPrice = (options: HotelRoomDetail[]): HotelRoomDetail[] =>
    [...options].sort((a, b) => {
      const priceA = getHotelDisplayAmount(a);
      const priceB = getHotelDisplayAmount(b);
      if (priceA !== priceB) return priceA - priceB;
      return getHotelOptionKey(a).localeCompare(getHotelOptionKey(b));
    });

const cancelHotelSearch = (rowKey: string) => {
  setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: null }));
};

const refreshCardHotelRates = async (
  targetHotel: HotelRoomDetail,
  stayKey: string,
) => {
  if (!onRefreshSelectedHotel || isUpdatingHotel) return;

  const routeId = Number(
    (targetHotel as any).itineraryRouteId ||
    (targetHotel as any).routeId ||
    0
  );

  const provider = String(
    (targetHotel as any).provider || ""
  ).trim().toLowerCase();

  const hotelCode = String(
    (targetHotel as any).providerHotelCode ||
    (targetHotel as any).hotelCode ||
    ""
  ).trim();

  if (!routeId || !provider || !hotelCode) {
    toast.warning("Cannot refresh room rates: hotel identity is incomplete.");
    return;
  }

  const requestId = ++stayRefreshSequenceRef.current;
  setRefreshingStayKey(stayKey);

  try {
  const response = await onRefreshSelectedHotel({
  routeId,
  provider,
  hotelCode,
  groupType: Number(activeGroupType || targetHotel.groupType || 1),
});

    if (!response || requestId !== stayRefreshSequenceRef.current) return;
    const returnedHotels = Array.isArray(response.hotels)
      ? response.hotels as HotelRoomDetail[]
      : [];

    const normalizeProvider = (value: unknown) => {
      const key = String(value || "").trim().toLowerCase();
      return key === "vsr" ? "tbo" : key === "ax" ? "axisrooms" : key;
    };

    const matchingHotels = returnedHotels.filter((candidate) => {
      const sameProvider =
        normalizeProvider((candidate as any).provider) ===
        normalizeProvider(provider);

      const candidateCode = String(
        (candidate as any).providerHotelCode ||
        (candidate as any).hotelCode ||
        ""
      ).trim();

      return sameProvider && (
        provider === 'offline'
          ? isSameHotelPropertyIdentity(candidate, targetHotel)
          : candidateCode === hotelCode
      );
    });

    const flattenedOptions = matchingHotels.flatMap((parent) => {
      const nestedOptions = Array.isArray((parent as any).rateOptions)
        ? (parent as any).rateOptions
        : [];

      return nestedOptions.length > 0
        ? nestedOptions.map((rate: any) => ({
            ...parent,
            ...rate,
            provider: parent.provider,
            hotelCode: parent.hotelCode,
            providerHotelCode: parent.providerHotelCode,
            hotelName: parent.hotelName,
            itineraryRouteId: routeId,
            rateOptions: undefined,
            roomType: rate.roomType || rate.roomTypeName || parent.roomType,
            roomTypeName:
              rate.roomTypeName || rate.roomType || parent.roomTypeName,
            mealPlan: rate.mealPlan || rate.mealPlanCode || parent.mealPlan,
          } as HotelRoomDetail))
        : [parent];
    });

    if (flattenedOptions.length === 0) {
      toast.warning("No additional room or meal rates were returned.");
      return;
    }

    setRefreshedOptionsByStay((previous) => ({
      ...previous,
      [stayKey]: mergeHotelOptions(
        previous[stayKey] || [],
        flattenedOptions,
      ),
    }));

  } catch (error) {
    console.error("[HotelCardRates] Refresh failed", error);
    toast.error("Unable to refresh hotel room and meal rates.");
  } finally {
    if (requestId === stayRefreshSequenceRef.current) setRefreshingStayKey(null);
  }
};

  const hasConfirmedHotel = hotelHoldRequests.some((request: any) => String(request?.status || '').trim().toUpperCase() === 'CONFIRMED');
  const tableColumnCount = (showRates ? 6 : 5) + (hasConfirmedHotel ? 1 : 0);
  const tableHeaderClass = 'border-b border-[#dbdade] bg-[#f4f3f8]/80 px-3 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.04em] text-[#797a81]';
  const tableCellClass = 'px-3 py-3 align-top text-[12px] text-[#4f5159]';

  return (
    <>
        {/* Hotel Table */}
        <div className="overflow-hidden border border-[#8e59cf]/30 rounded-lg bg-white shadow-sm">
          <div className="overflow-x-auto">
          <table
            data-testid="hotel-list-table"
            data-group-type={String(activeGroupType || 1)}
            className="w-full min-w-[980px] border-collapse text-left"
          >
            <thead>
              <tr>
                <th className={`${tableHeaderClass} w-[135px]`}>
                  DAY
                </th>
                <th className={`${tableHeaderClass} w-[125px]`}>
                  DESTINATION
                </th>
                <th className={`${tableHeaderClass} min-w-[220px]`}>
                  HOTEL
                </th>
                <th className={`${tableHeaderClass} min-w-[150px]`}>
                  ROOM TYPE
                </th>
                {showRates && (
                  <th className={`${tableHeaderClass} whitespace-nowrap`}>
                    PRICE
                  </th>
                )}
                <th className={`${tableHeaderClass} whitespace-nowrap`}>
                  MEAL PLAN
                </th>
                {hasConfirmedHotel && (
                  <th className={`${tableHeaderClass} w-[190px] text-right`}>
                    ACTION
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {orderedHotelRows.map((hotel, idx) => {
                const rowKey = getStayKey(hotel);
                const paneKey = getHotelPaneKey(hotel);
                // A stay key is shared by rows that belong to the same
                // continuous stay. React still needs a unique key for every
                // rendered row, so suffix repeated stay keys without changing
                // the base key used by selection and expansion state.
                const duplicateStayIndex = orderedHotelRows
                  .slice(0, idx)
                  .filter((candidate) => getStayKey(candidate) === rowKey)
                  .length;
                const renderRowKey = `${rowKey}::${duplicateStayIndex}`;
                const holdRequest = hotelHoldRequests.find((request: any) => {
                  const status = String(request?.status || '').trim().toUpperCase();
                  if (!status || ['CANCELLED', 'SUPERSEDED'].includes(status)) return false;
                  const requestName = String(request?.hotelName || request?.hotel_name || '').trim().toLowerCase();
                  return requestName && requestName === String(hotel.hotelName || '').trim().toLowerCase();
                }) as Record<string, unknown> | undefined;
                const holdStatus = String(holdRequest?.status || '').trim().toUpperCase();
                const isConfirmedHold = holdStatus === 'CONFIRMED';
                const holdRequestId = Number(holdRequest?.id || 0);
                const canEditHotelRow = !readOnly && !isConfirmedHold && !context.isDraftTboGroup;
                const isExpanded = !isConfirmedHold && (
                  expandedRowKey === paneKey ||
                  (expandedRouteId > 0 && firstExpandedRouteRow === hotel)
                );
                const isExternalStay = isExternalStayRow(hotel);
                const isEmptyStay = !String(hotel.hotelName || '').trim();
                const resolvedDestination = getResolvedDestination(hotel);
                const effectiveRooms = getEffectiveRoomCount(hotel, roomCount);
                const rowRouteId = Number(hotel.itineraryRouteId || hotel.routeId || 0);
                const batchStay = (context.tboBatchStays as Map<number, TboStayBlock> | undefined)?.get(rowRouteId);
               const routeMeta = routeDateMeta.get(rowRouteId);

const rawDisplayDay =
  String(hotel.day || '').trim() ||
  routeMeta?.day ||
  '';

const displayDay = rawDisplayDay.replace(
  /\b(\d{4})-(\d{2})-(\d{2})\b/g,
  '$3/$2/$1',
);

const routeDate = String(
  hotel.date || routeMeta?.date || '',
).slice(0, 10);
                const rowGroupType = Number(activeGroupType || hotel.groupType || 1);
                const mealPlanSelectionNotice = mealPlanAutoSelectionBlocks.find((notice: any) =>
                  Number(notice?.routeId || 0) === rowRouteId &&
                  Number(notice?.groupType || 0) === rowGroupType,
                );
                const hasMealPlanSelectionNotice = Boolean(
                  hotel.autoSelectionBlocked || mealPlanSelectionNotice,
                );
                const rowSelection = findHotelSelectionForStay(
                  selectedByGroup[rowGroupType],
                  hotel,
                  getStayKey,
                ) || findHotelSelectionForStay(
                  userSelectedByGroup?.[rowGroupType],
                  hotel,
                  getStayKey,
                );
                const rowSelectionOrigin = String(
                  (rowSelection as any)?.selectionOrigin ||
                  (rowSelection as any)?.selection_origin ||
                  '',
                ).trim().toUpperCase();
                const isExplicitPerDaySelection = Boolean(rowSelection) && (
                    (rowSelection as any)?.isSelected === true ||
                    Number((rowSelection as any)?.selectionId || 0) > 0 ||
                    rowSelectionOrigin === 'USER_SELECTED'
                );
                const requestedMealPlan = normalizeMealPlanLabel(String(mealPlanCode || ''));
                const selectedRowMealPlan = getHotelMealPlanValue(rowSelection as Record<string, unknown>);
                // MAP -> CP/EP are supported fallbacks. Persisted selections
                // from older snapshots may not carry selectionOrigin, so the
                // meal-plan identity itself must also authorize this fallback.
                // Otherwise the card can show CP while the row header falls
                // back to the itinerary request (MAP).
                const isMapMealPlanFallback = Boolean(
                  rowSelection &&
                  requestedMealPlan === 'MAP' &&
                  (selectedRowMealPlan === 'CP' || selectedRowMealPlan === 'EP'),
                );
                const isAutoSelectedMealPlanFallback = Boolean(
                  rowSelection &&
                  rowSelectionOrigin === 'AUTO_SELECTED' &&
                  requestedMealPlan === 'MAP' &&
                  (selectedRowMealPlan === 'CP' || selectedRowMealPlan === 'EP'),
                );
                // A client-side automatic candidate can still be present in
                // the inventory map after the API reports no active selection.
                // Only the supported MAP -> CP fallback is authoritative here;
                // unrelated automatic candidates must not leak their meal plan
                // into the row header.
                const effectiveRowSelection = rowSelection && (
                  isExplicitPerDaySelection ||
                  isMapMealPlanFallback ||
                  isAutoSelectedMealPlanFallback ||
                  !requestedMealPlan ||
                  !selectedRowMealPlan ||
                  selectedRowMealPlan === requestedMealPlan
                ) ? rowSelection : undefined;
                const rowHotelDetailsIds = new Set([
                  ...getHotelDetailsIds(hotel as Record<string, unknown>),
                  ...getHotelDetailsIds((effectiveRowSelection || rowSelection || {}) as Record<string, unknown>),
                ]);
                const activeHoldRequest = hotelHoldRequests.find((request: any) => {
                  const status = String(request?.status || "").trim().toUpperCase();
                  if (!['HOLD', 'BLOCKED'].includes(status)) return false;
                  if (request?.paidConfirmedAt || request?.paid_confirmed_at) return false;
                  const releaseStatus = String(request?.releaseStatus || request?.release_status || "")
                    .trim()
                    .toUpperCase();
                  if (["REQUESTED", "ACKNOWLEDGED"].includes(releaseStatus)) return false;
                  const cutoffValue = request?.cutoffAt || request?.cutoff_at || request?.holdUntil;
                  if (cutoffValue) {
                    const cutoffTime = new Date(String(cutoffValue)).getTime();
                    if (!Number.isFinite(cutoffTime) || cutoffTime <= Date.now()) return false;
                  }
                  const requestIds = parseHoldSelectionIds(
                    request?.selectionIds ?? request?.selection_ids,
                  );
                  return requestIds.some((id) => rowHotelDetailsIds.has(id));
                }) as Record<string, unknown> | undefined;
                const isActiveHold = Boolean(activeHoldRequest);
                const holdCutoff = activeHoldRequest?.cutoffAt || activeHoldRequest?.cutoff_at || activeHoldRequest?.holdUntil;
                const holdTooltip = holdCutoff
                  ? `Hotel is on hold until ${new Date(String(holdCutoff)).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`
                  : "Hotel hold is active";
                const isOfflineFallback = String((hotel as any).provider || '').trim().toLowerCase() === 'offline';
                const isDisplayOnlyFallback = Boolean(
                  (hotel as any).isDisplayOnlyFallback === true && !effectiveRowSelection && !isOfflineFallback,
                );
                const positiveRate = (...values: unknown[]): number => {
                  for (const value of values) {
                    const amount = Number(value);
                    if (Number.isFinite(amount) && amount > 0) return amount;
                  }
                  return 0;
                };
                // The current availability card is authoritative for supplier
                // supplements. An older persisted selection must not bring an
                // extra-bed/child charge back when this card has no such rate.
                const currentCardExtraBedRate = positiveRate(
                  (hotel as any).extraBedRate,
                  (hotel as any).extra_bed_rate,
                );
                const currentCardChildWithBedRate = positiveRate(
                  (hotel as any).childWithBedRate,
                  (hotel as any).child_with_bed_rate,
                );
                const currentCardChildWithoutBedRate = positiveRate(
                  (hotel as any).childWithoutBedRate,
                  (hotel as any).child_without_bed_rate,
                );
                const selectedPriceSnapshot = (() => {
                  const raw = (effectiveRowSelection as any)?.selectedPriceSnapshot ??
                    (effectiveRowSelection as any)?.selected_price_snapshot;
                  let parsedSnapshot: Record<string, unknown> = {};
                  if (raw && typeof raw === 'object') parsedSnapshot = raw as Record<string, unknown>;
                  if (typeof raw === 'string' && raw.trim()) {
                    try {
                      const parsed = JSON.parse(raw);
                      if (parsed && typeof parsed === 'object') parsedSnapshot = parsed as Record<string, unknown>;
                    } catch { /* malformed snapshot is ignored */ }
                  }
                  const pending = parsedSnapshot.pendingAvailabilityChange;
                  const pendingOption = pending && typeof pending === 'object' &&
                    (pending as any).option && typeof (pending as any).option === 'object'
                    ? (pending as any).option as Record<string, unknown>
                    : null;
                  return pendingOption ? { ...parsedSnapshot, ...pendingOption } : parsedSnapshot;
                })();
                // A continuous stay must expose one hotel selector for the
                // complete stay, not a different selector for each night.
                // The persisted availability snapshot is authoritative for
                // that boundary (for example Munnar has [11530, 11531]).
                // Intersect property identities across every route in that
                // stay so a hotel available for only one night cannot be
                // selected for both nights.
                const continuousStayRouteIds = Array.from(new Set([
                  ...(Array.isArray((selectedPriceSnapshot as any).authoritativeRouteIds)
                    ? (selectedPriceSnapshot as any).authoritativeRouteIds
                    : []),
                  ...(Array.isArray((selectedPriceSnapshot as any).completeStayRouteIds)
                    ? (selectedPriceSnapshot as any).completeStayRouteIds
                    : []),
                  ...(Array.isArray((effectiveRowSelection as any)?.routeIds)
                    ? (effectiveRowSelection as any).routeIds
                    : []),
                  Number(hotel.itineraryRouteId || hotel.routeId || 0),
                ].map((value) => Number(value)).filter((value) => Number.isFinite(value) && value > 0)));
                const continuousStayRouteDates = continuousStayRouteIds
                  .map((routeId) => ({
                    routeId,
                    date: routeDateMeta.get(routeId)?.date ||
                      (routeId === rowRouteId ? routeDate : ''),
                  }))
                  .filter((route) => Boolean(route.date));
                const selectedApiValue = (...keys: string[]) => positiveRate(
                  ...keys.flatMap((key) => [
                    (effectiveRowSelection as any)?.[key],
                    selectedPriceSnapshot[key],
                    (hotel as any)[key],
                  ]),
                );
                const selectedExtraBedRate = selectedApiValue('extraBedRate', 'extra_bed_rate');
                const selectedProvider = String(
                  (effectiveRowSelection as any)?.provider ||
                  selectedPriceSnapshot.provider ||
                  (hotel as any).provider ||
                  '',
                ).trim().toLowerCase();
                const selectedExtraBedAmount = getAuthoritativeSelectedOccupancyAmount(
                  selectedProvider,
                  selectedPriceSnapshot,
                  effectiveRowSelection as Record<string, unknown> | null,
                  hotel as Record<string, unknown>,
                  ['extraBedAmount', 'extra_bed_amount', 'totalExtraBedCost', 'total_extra_bed_cost'],
                  ['totalExtraBedCost', 'total_extra_bed_cost', 'extraBedAmount', 'extra_bed_amount'],
                );
                const selectedChildWithBedRate = selectedApiValue('childWithBedRate', 'child_with_bed_rate');
                const selectedChildWithBedAmount = selectedApiValue(
                  'totalChildWithBedCost', 'total_childwith_bed_cost', 'childWithBedAmount', 'child_with_bed_amount',
                );
                const selectedChildWithoutBedRate = selectedApiValue('childWithoutBedRate', 'child_without_bed_rate');
                const selectedChildWithoutBedAmount = getAuthoritativeSelectedOccupancyAmount(
                  selectedProvider,
                  selectedPriceSnapshot,
                  effectiveRowSelection as Record<string, unknown> | null,
                  hotel as Record<string, unknown>,
                  ['childWithoutBedAmount', 'child_without_bed_amount', 'extraChildAmount', 'extra_child_amount', 'totalChildWithoutBedCost', 'total_child_without_bed_cost', 'total_childwithout_bed_cost'],
                  ['totalChildWithoutBedCost', 'total_childwithout_bed_cost', 'childWithoutBedAmount', 'child_without_bed_amount'],
                );
                const selectedExtraBedCount = selectedApiValue('extraBedCount', 'extra_bed_count');
                const selectedChildWithBedCount = selectedApiValue('childWithBedCount', 'child_with_bed_count');
                const selectedChildWithoutBedCount = selectedApiValue('childWithoutBedCount', 'child_without_bed_count');
                // The table row can come from the availability list while the
                // selected option is stored separately. Display rates must use
                // that authoritative selected option, otherwise the row can
                // show its old/base amount while the group total uses the new
                // selected amount.
                // The recommendation selection state is intentionally a
                // compact representation. It can contain the selected total
                // price while omitting the persisted supplement breakdown
                // (extra bed/child amounts). Keep the persisted row as the
                // source for those fields when the compact selection has no
                // positive value, otherwise the tooltip shows a requested
                // count with ₹0.00.
                const pricedRow = effectiveRowSelection
                  ? (() => {
                      // A card row can carry a pricing snapshot from a
                      // different API projection. Keep only the selected
                      // response's snapshot, if one was supplied.
                      const selectedRow = applySelectedPriceSnapshotOverride(
                        { ...hotel, ...effectiveRowSelection, ...getCompactSelectionRoomPricing(hotel, effectiveRowSelection as Record<string, unknown>) },
                        selectedPriceSnapshot,
                        effectiveRowSelection as Record<string, unknown>,
                      );

                      return {
                        ...selectedRow,
                        // Offline API rows expose the authoritative one-room
                        // rate separately from the selected compact snapshot.
                        // Do not let that snapshot replace ₹3,675 with an
                        // occupancy-scoped amount such as ₹18,375/₹91,875.
                        ...(isOfflineFallback && Number((hotel as any).startingFromBaseAmount || 0) > 0
                          ? {
                              startingFromBaseAmount: Number((hotel as any).startingFromBaseAmount),
                              basePricePerNight: Number((hotel as any).basePricePerNight || 0),
                              baseTotalPrice: Number((hotel as any).baseTotalPrice || 0),
                            }
                          : {}),
                        // The selected API snapshot is authoritative when the
                        // pane row is only a compact inventory projection. Do
                        // not erase a server-supplied supplement just because
                        // that projection omitted the rate. Conversely, a
                        // selected API zero remains zero when no positive API
                        // amount exists; the browser never derives a charge.
                        totalExtraBedCost: selectedExtraBedAmount,
                        totalChildWithBedCost: selectedChildWithBedAmount,
                        totalChildWithoutBedCost: selectedChildWithoutBedAmount,
                        extraBedCount: selectedExtraBedCount,
                        childWithBedCount: selectedChildWithBedCount,
                        childWithoutBedCount: selectedChildWithoutBedCount,
                        roomRate: selectedApiValue('roomRate', 'room_rate'),
                        hotelMarginAmount: Number((effectiveRowSelection as any).hotelMarginAmount || 0) || Number((hotel as any).hotelMarginAmount || 0),
                        hotelMarginBaseAmount: Number((effectiveRowSelection as any).hotelMarginBaseAmount || 0) || Number((hotel as any).hotelMarginBaseAmount || 0),
                        hotelMarginPercentage: Number((effectiveRowSelection as any).hotelMarginPercentage || 0) || Number((hotel as any).hotelMarginPercentage || 0),
                        extraBedRate: selectedExtraBedRate || currentCardExtraBedRate,
                        childWithBedRate: selectedChildWithBedRate || currentCardChildWithBedRate,
                        childWithoutBedRate: selectedChildWithoutBedRate || currentCardChildWithoutBedRate,
                      };
                    })()
                  : (isDisplayOnlyFallback ? null : hotel);
                // The API owns the payable row amount. The table only renders
                // it; it must not multiply rooms, nights, supplements, or
                // margin on the client.
                const authoritativeRow = pricedRow || hotel;
                const aggregateRowTotal = getHotelAmountWithRooms(authoritativeRow);
                // The table price is the per-night amount for the complete
                // room allocation. VSR's API amount is already the total for
                // all requested rooms; only hotel-card "starting from" values
                // use the per-room display helper.
                const rowTotal = aggregateRowTotal;
                const apiRouteSelection = (hotelSelectionState || [])
  .find((group: any) =>
    Number(group.groupType) === rowGroupType
  )
  ?.routes?.find((route: any) =>
    Number(route.routeId) === rowRouteId &&
    String(route.routeDate || '').slice(0, 10) === routeDate &&
    route.selectionStatus === 'SELECTED'
  )?.selected;

const apiSelectionMatchesRow =
  apiRouteSelection &&
  !readOnly &&
  !selectedPriceSnapshot.pendingAvailabilityChange &&
  ['tbo', 'vsr'].includes(
    String(apiRouteSelection.provider || '').toLowerCase()
  ) &&
  isSameHotelPropertyIdentity(
    authoritativeRow,
    apiRouteSelection
  ) &&
  Boolean(apiRouteSelection.rateOptionId) &&
  apiRouteSelection.rateOptionId ===
    (authoritativeRow as any).rateOptionId &&
  Math.round(Number(apiRouteSelection.totalPrice) * 100) ===
    Math.round(rowTotal * 100) &&
  apiRouteSelection.hotelMarginAmount != null &&
  Number.isFinite(Number(apiRouteSelection.hotelMarginAmount));

const tooltipHotel = apiSelectionMatchesRow
  ? {
      ...authoritativeRow,
      hotelMarginAmount:
        apiRouteSelection.hotelMarginAmount,
      hotelMarginTotalAmount:
        apiRouteSelection.hotelMarginAmount,
      hotelMarginBaseAmount:
        apiRouteSelection.hotelMarginBaseAmount,
      hotelMarginPercentage:
        apiRouteSelection.hotelMarginPercentage,
    }
  : authoritativeRow;
                // The row's automatic hotel may have any supplier meal plan
                // when the itinerary has no global meal-plan preference. That
                // automatic choice must not become the visible user filter;
                // after Reset the initial filter is therefore "All meal
                // plans". Only an explicit per-day user selection overrides
                // the itinerary-level default.
                // Once a concrete per-day rate has been persisted, its meal plan
                // is authoritative. The itinerary preference is only the fallback
                // while the requested plan is unpriced and no alternative has
                // been explicitly confirmed.
                const hasAuthoritativeMealPlanSelection =
                  (isExplicitPerDaySelection || isMapMealPlanFallback || isAutoSelectedMealPlanFallback) &&
                  Boolean(getHotelMealPlanValue(effectiveRowSelection as Record<string, unknown>));
                const rowMealPlanSource = (hasAuthoritativeMealPlanSelection
                  ? rowSelection || hotel
                  : {}) as Record<string, unknown>;
                const rowMealPlan = getHotelMealPlanValue(rowMealPlanSource) ||
                  normalizeMealPlanLabel(String(mealPlanCode || ''));
                // An unresolved row is represented by the cheapest visible
                // inventory option, but that option is not selected. Its meal
                // plan must not leak into the row header; show the itinerary
                // request until the user/API persists an explicit selection.
                const rowMealPlanDisplay = hasAuthoritativeMealPlanSelection
                  ? getHotelMealPlanValue(effectiveRowSelection as Record<string, unknown>) || rowMealPlan
                  : normalizeMealPlanLabel(String(mealPlanCode || '')) ||
                    getHotelMealPlanValue(effectiveRowSelection as Record<string, unknown>) ||
                    rowMealPlan;
                const sharedStayOptions = getHotelsForStay(
                  // The API's shared inventory is authoritative when
                  // complete, but older/partial snapshots can contain only
                  // the options persisted for one package. Union it with all
                  // rows already loaded for the itinerary so every pane
                  // still exposes the complete city/day inventory.
                  mergeHotelOptions(sharedHotelInventory, localHotels, sharedSelectionInventory) as unknown as ItineraryHotelRow[],
                  Number(hotel.itineraryRouteId || hotel.routeId || 0),
                  routeDate,
                  0,
                  Number(contextPlanId || 0),
                  Number(contextRoomCount || roomCount || 1),
                );
                // The inventory snapshot is shared, but a property already
                // selected by another recommendation group is not a manual
                // choice for this group. Automatic fallback reuse remains
                // represented by selectedByGroup and is never removed here;
                // only the manual picker surfaces apply this exclusion.
                const persistedStayOptions = mergeHotelOptions(
                  sharedStayOptions,
                  getHotelsForStay(
                    localHotels,
                    Number(hotel.itineraryRouteId || hotel.routeId || 0),
                    routeDate,
                    0,
                    Number(contextPlanId || 0),
                    Number(contextRoomCount || roomCount || 1),
                  ),
                  getHotelsForStay(
                    localRestrictedHotels,
                    Number(hotel.itineraryRouteId || hotel.routeId || 0),
                    routeDate,
                    0,
                    Number(contextPlanId || 0),
                    Number(contextRoomCount || roomCount || 1),
                  ),
                );
                const refreshedStayOptions = refreshedOptionsByStay[rowKey] || [];
                // The expanded panel may have been opened before a selection
                // or availability update changed localHotels. Keep the latest
                // persisted options authoritative, while retaining any fresh
                // room details loaded for the currently expanded stay.
                const paneSearchQuery = String(hotelSearchQuery || '').trim();
                const offlineKey = JSON.stringify([contextQuoteId, paneKey, rowRouteId, routeDate]);
                const isOfflineCatalogue = offlineTarget?.key === offlineKey;
                const currentOfflineResult = offlineResult?.key === offlineKey ? offlineResult : null;
                const houseboatPreference: boolean | undefined = context.houseboatPreferences?.[rowRouteId];
                const offlineCatalogueOptions = currentOfflineResult
                  ? getHotelsForStay(currentOfflineResult.hotels, rowRouteId, routeDate, 0, Number(contextPlanId || 0), effectiveRooms)
                  : [];
                const isHobsePaneSearchActive = !isOfflineCatalogue && paneSearchQuery.length >= 3;
                const hobsePaneSearchOptions = isHobsePaneSearchActive
                  ? (hobseSearchResultsByPane[paneKey] || [])
                  : [];
                const providerRowOptions = isExpanded
                  ? mergeHotelOptions(mergeHotelOptions(persistedStayOptions, refreshedStayOptions), roomDetails)
                  : mergeHotelOptions(persistedStayOptions, refreshedStayOptions);
                // HOBSE is an additive inline search. Keep the current
                // provider inventory visible and append HOBSE results rather
                // than replacing the row with the HOBSE-only response.
                const rowOptions = isHobsePaneSearchActive
                  ? mergeHotelOptions(providerRowOptions, hobsePaneSearchOptions)
                  : providerRowOptions;

const selectedStayHotel = {
  ...hotel,
  ...(effectiveRowSelection || {}),
  // A prior availability row may belong to another hotel or
  // rate. Reuse its financial snapshot only when provider,
  // hotel identity, and rate-option identity all match.
  selectedPriceSnapshot: getIdentitySafeSelectedPriceSnapshot(
    effectiveRowSelection as any,
    hotel as any,
  ),
} as HotelRoomDetail;

                const canRefreshSelectedRate = canRefreshSelectedTboRate({
                  enabled: allowSelectedRateRefresh === true,
                  editable: canEditHotelRow,
                  externalStay: isExternalStay,
                  provider: selectedStayHotel.provider,
                  hotelCode: (selectedStayHotel as any).providerHotelCode || selectedStayHotel.hotelCode,
                });

const isOwnStay = isOwnStayRow(hotel) || isOwnStayRow(selectedStayHotel);
                const canOpenBatchStay = batchStay && !readOnly && !isConfirmedHold &&
                  !isOwnStay && !isExternalStay &&
                  (context.isDraftTboGroup || isEmptyStay || !selectedStayHotel.hotelName);


                // Continuous rows can receive a stale merged selection after
                // a room-category commit. Prefer the provider on the
                // rendered route row so a non-VSR row is not suppressed by
                // metadata from another selection snapshot.
                const rowIsVsrHotel = isVsrHotel(hotel);
                const authoritativeSelectedStayHotel = getAuthoritativeSelectedHotelForCards(
                  selectedStayHotel,
                  effectiveRowSelection as Record<string, unknown> | undefined,
                );
                const roomTypeFilter = getHotelRoomTypeValue(
                  selectedStayHotel as Record<string, unknown>,
                );
                const savedAssignedRoomTypes = getSavedTboAssignedRoomTypes(
                  selectedStayHotel,
                  effectiveRooms,
                );
                const openRoomCategoryEditor = (
                  property: HotelRoomDetail,
                  displayedRoomType: string,
                  assignedRoomTypes?: string[],
                ) => {
                  setRoomSelectionModal({
                    open: true,
                    ...getRoomCategoryEditorTarget(
                      hotel as Record<string, unknown>,
                      property as Record<string, unknown>,
                      Number(context.planId || 0),
                      rowGroupType,
                    ),
                    selected_room_type_title: displayedRoomType.trim() || undefined,
                     assignedRoomTypes,
                  });
                };
                const mealPlanFilter = getHotelMealPlanValue(authoritativeSelectedStayHotel as Record<string, unknown> | undefined) || rowMealPlan;
                // One API/DB-backed property list is shared by the row editor
                // and the expanded pane. Keep the persisted property when a
                // refresh temporarily omits its availability record.
                const persistedHotelForSharedList = isSelectableHotel(authoritativeSelectedStayHotel)
                  ? [authoritativeSelectedStayHotel as HotelRoomDetail]
                  : [];
                // Manual selection is an explicit override. Keep properties
                // selected in other recommendation groups visible and
                // selectable; automatic group diversity is resolved upstream.
                const sharedHotelOptions = getVisibleHotelCardOptions(
                  rowOptions,
                  persistedHotelForSharedList,
                ) as HotelRoomDetail[];
                // An empty table row can be a route placeholder created while
                // the availability response is being reconciled. It must not
                // hide a real expanded inventory pane: the pane and the row
                // can legitimately be populated from the shared stay
                // inventory at different stages of reconciliation. Show the
                // empty-state warning only when that authoritative inventory
                // is also empty.
                const noMatchingHotelCards = !isExternalStay &&
                  sharedHotelOptions.length === 0;
                // A route row may temporarily be a blank placeholder while
                // its shared stay inventory is already available to the pane.
                // The inventory is authoritative: never advertise “no
                // hotels” when the same stay has at least one card. For a
                // non-empty persisted row, only the expanded editor can show
                // the filtered-inventory warning.
                const showAvailabilityWarning = noMatchingHotelCards &&
                  (isEmptyStay || (isExpanded && houseboatPreference === undefined));
                // Keep every selectable rate for the persisted hotel here.
                // Card-level room/meal dropdowns are built from this complete
                // set; visibility de-duplication must not hide header choices.
                const priorSelectionForOptions = findHotelSelectionForStay(
                  selectedByGroup[rowGroupType],
                  hotel,
                  getStayKey,
                ) || findHotelSelectionForStay(
                  userSelectedByGroup?.[rowGroupType],
                  hotel,
                  getStayKey,
                );
          const belongsToSelectedHotel = (option: HotelRoomDetail): boolean => {
  const selectedProvider = String(selectedStayHotel.provider || "")
    .trim()
    .toLowerCase()
    .replace("vsr", "tbo");

  const optionProvider = String(option.provider || "")
    .trim()
    .toLowerCase()
    .replace("vsr", "tbo");

  const selectedCode = String(
    (selectedStayHotel as any).providerHotelCode ||
    selectedStayHotel.hotelCode ||
    ""
  ).trim();

  const optionCode = String(
    (option as any).providerHotelCode ||
    option.hotelCode ||
    ""
  ).trim();

  if (selectedProvider !== optionProvider) return false;

  // Supplier-managed hotels must have an exact supplier property match.
  if (selectedProvider === "tbo") {
    return Boolean(
      selectedCode &&
      optionCode &&
      selectedCode === optionCode
    );
  }

  return isSameHotelIdentity(option, selectedStayHotel);
};

const selectedHotelSourceOptions = mergeHotelOptions(
  rowOptions.filter(belongsToSelectedHotel),
  sharedHotelOptions.filter(belongsToSelectedHotel),
  (refreshedOptionsByStay[rowKey] || []).filter(belongsToSelectedHotel),
  priorSelectionForOptions &&
    belongsToSelectedHotel(priorSelectionForOptions as HotelRoomDetail)
      ? [priorSelectionForOptions as HotelRoomDetail]
      : [],
) as HotelRoomDetail[];

const selectedHotelOptions = mergeHotelOptions(
  selectedHotelSourceOptions,
  selectedHotelSourceOptions.flatMap((parent) => {
    const rates = Array.isArray((parent as any).rateOptions)
      ? (parent as any).rateOptions
      : [];

    return rates
      .map((rate: any) => ({
        ...parent,
        ...rate,
        provider: parent.provider,
        providerHotelCode:
          (parent as any).providerHotelCode || parent.hotelCode,
        hotelCode: parent.hotelCode,
        hotelName: parent.hotelName,
        itineraryRouteId:
          (parent as any).itineraryRouteId || rowRouteId,
        roomType: String(
          rate.roomType || rate.roomTypeName || ""
        ).trim(),
        roomTypeName: String(
          rate.roomTypeName || rate.roomType || ""
        ).trim(),
        mealPlan: String(
          rate.mealPlan || rate.mealPlanCode || parent.mealPlan || ""
        ).trim(),
        rateOptions: undefined,
      }))
      .filter(
        (option: HotelRoomDetail) =>
          Boolean(getHotelRoomTypeValue(option as Record<string, unknown>)) &&
          belongsToSelectedHotel(option)
      );
  }),
) as HotelRoomDetail[];
                if (selectedHotelOptions.length === 0 && isSelectableHotel(selectedStayHotel)) {
                  selectedHotelOptions.push(selectedStayHotel);
                }
                const roomTypeFilterOptions = getRoomTypeFilterOptions(
                  selectedHotelOptions as Array<Record<string, unknown>>,
                );
                const roomSelectionDisplayLabel = getRoomSelectionDisplayLabel(
                  selectedStayHotel as Record<string, unknown>,
                  roomTypeFilter,
                  effectiveRooms,
                );
                const rowRoomSelectionDisplayLabel = getRoomSelectionDisplayLabel(
                  hotel as Record<string, unknown>,
                  getHotelRoomTypeValue(hotel as Record<string, unknown>),
                  effectiveRooms,
                );
                const sameHotelAs = (candidate: any) =>
                  Number(candidate?.hotelId || candidate?.canonicalHotelId || 0) > 0 &&
                  Number(candidate?.hotelId || candidate?.canonicalHotelId || 0) === Number(hotel?.hotelId || hotel?.canonicalHotelId || 0) &&
                  String(candidate?.hotelName || '').trim().toLowerCase() === String(hotel?.hotelName || '').trim().toLowerCase();
                const relatedRoomTypeOptions = mergeHotelOptions(
                  sharedHotelInventory,
                  localHotels,
                  localRestrictedHotels,
                  sharedSelectionInventory,
                  // Opening the room-category editor loads the complete
                  // inventory for the selected stay into roomDetails. Keep
                  // that inventory available to continuous sibling rows
                  // after confirmation as well.
                  roomDetails,
                )
                  .filter((candidate) => isSameHotelIdentity(candidate, selectedStayHotel))
                  .flatMap((candidate: any) => [
                    ...(Array.isArray(candidate?.availableRoomTypeCategories)
                      ? candidate.availableRoomTypeCategories
                      : []),
                    getHotelRoomTypeValue(candidate as Record<string, unknown>),
                  ])
                  .filter(Boolean);
                const selectedHotelNameKey = normalizeHotelDisplayName(String((selectedStayHotel as any).hotelName || '')).trim().toLowerCase();
                const selectedHotelProviderKey = getRoomTypeEditorProvider(selectedStayHotel as Record<string, unknown>);
                const loadedRoomTypeOptionsForStay = roomDetails
                  .filter((candidate: any) => {
                    const candidateNameKey = normalizeHotelDisplayName(String(candidate?.hotelName || '')).trim().toLowerCase();
                    const candidateProviderKey = getRoomTypeEditorProvider(candidate as Record<string, unknown>);
                    return candidateNameKey === selectedHotelNameKey &&
                      (!selectedHotelProviderKey || !candidateProviderKey || candidateProviderKey === selectedHotelProviderKey);
                  })
                  .flatMap((candidate: any) => [
                    ...(Array.isArray(candidate?.availableRoomTypeCategories)
                      ? candidate.availableRoomTypeCategories
                      : []),
                    getHotelRoomTypeValue(candidate as Record<string, unknown>),
                  ]).filter(Boolean)
                  ;
                const hasMixedRoomAllocation = roomSelectionDisplayLabel.includes('\n') ||
                  rowRoomSelectionDisplayLabel.includes('\n') ||
                  [orderedHotelRows[idx - 1], orderedHotelRows[idx + 1]]
                    .filter((candidate) => sameHotelAs(candidate))
                    .some((candidate: any) => getRoomSelectionDisplayLabel(
                      candidate as Record<string, unknown>,
                      getHotelRoomTypeValue(candidate as Record<string, unknown>),
                      getEffectiveRoomCount(candidate, roomCount),
                    ).includes('\n'));
                const hasMultipleSelectedRoomCategories = [selectedStayHotel, hotel]
                  .some((candidate: any) => {
                    const rawSelections = candidate?.roomSelections ?? candidate?.room_selections ?? candidate?.selection?.roomSelections;
                    if (!Array.isArray(rawSelections)) return false;
                    const labels = rawSelections
                      .map((room: any) => normalizeRoomTypeFilterLabel(
                        room?.roomTypeTitle ?? room?.room_type_title ?? room?.roomTypeName ?? room?.room_type_name ?? room?.roomType,
                      ))
                      .filter(Boolean);
                    return new Set(labels.map((label) => normalizeRoomTypeFilterLabel(label).toLowerCase())).size > 1;
                  }) || [selectedStayHotel, hotel]
                    .some((candidate: any) => getSelectedRoomTypeLabels(candidate as Record<string, unknown>).length > 1);
              const canEditRoomType = (
  roomTypeFilterOptions.length > 1 ||
  shouldShowRoomTypeEditor(
                    effectiveRooms,
                    Array.isArray((selectedStayHotel as any).availableRoomTypeCategories) &&
                      (selectedStayHotel as any).availableRoomTypeCategories.length > 0
                      ? [
                        ...(selectedStayHotel as any).availableRoomTypeCategories,
                        ...relatedRoomTypeOptions,
                        ...loadedRoomTypeOptionsForStay,
                      ]
                      : [...roomTypeFilterOptions, ...relatedRoomTypeOptions, ...loadedRoomTypeOptionsForStay],
                    getRoomTypeEditorProvider(selectedStayHotel as Record<string, unknown>),
                  ) ||
                  // Continuous non-VSR rows can contain the authoritative
                  // per-room allocation even when this particular route row
                  // has only one reconstructed inventory option. The visible
                  // multi-line allocation proves that room editing is needed;
                  // the modal will load/validate the complete local categories.
                  hasMixedRoomAllocation ||
                  hasMultipleSelectedRoomCategories
                );const mealPlanHotelOptions = mergeHotelOptions(
                    selectedHotelOptions,
                    rowOptions.filter(belongsToSelectedHotel),
                    roomDetails.filter(belongsToSelectedHotel),
                    sharedHotelInventory.filter(belongsToSelectedHotel),
                    (refreshedOptionsByStay[rowKey] || []).filter(
                      belongsToSelectedHotel
                    ),
                  );


                    const roomTypeScopedOptions = filterHotelsByRoomType(
                      mealPlanHotelOptions,
                      roomTypeFilter,
                    );

                    const selectableMealPlanOptions = roomTypeScopedOptions.filter(
                      (option) =>
                        isSelectableHotel(option) &&
                        getHotelDisplayAmount(option) > 0
                    );

                   const mealPlanFilterOptions = getMealPlanFilterOptions(
  selectableMealPlanOptions,
  true,
);

                // A persisted/automatic CP fallback can arrive without the
                // backend blocker metadata when the selection was already
                // saved. Infer the same user-facing notice from the selected
                // hotel's actual selectable rate plans, but only when MAP is
                // absent. This keeps an explicitly chosen CP quiet when MAP
                // is genuinely available for that hotel.
                const requestedMealPlanCode = normalizeMealPlanLabel(String(mealPlanCode || '')).toUpperCase();
                const getPricedOptionMealPlan = (option: HotelRoomDetail) => {
                  const optionRecord = option as Record<string, unknown>;
                  const selectableCodes = getSelectableMealPlanCodes(optionRecord)
                    .map((value) => normalizeMealPlanLabel(value).toUpperCase());
                  const pricedFallbackCode = getMealPlanCodes(optionRecord)
                    .map((value) => normalizeMealPlanLabel(value).toUpperCase())
                    .find((value) => value === 'CP' || value === 'EP');
                  // The persisted parent row may say MAP while the concrete
                  // priced card rate is CP/EP. Keep MAP as an actual priced
                  // choice only when it is an explicit selectable code;
                  // otherwise use the concrete CP/EP card code.
                  return pricedFallbackCode ||
                    selectableCodes.find((value) => value === 'MAP') ||
                    selectableCodes[0] ||
                    normalizeMealPlanLabel(getHotelMealPlanValue(optionRecord)).toUpperCase() ||
                    '';
                };
                const getPricedOptionAmount = (option: HotelRoomDetail) => Math.max(
                  getHotelDisplayAmount(option),
                  Number((option as any).startingFromAmount) || 0,
                  Number((option as any).pricePerNight) || 0,
                  Number((option as any).totalPrice) || 0,
                  Number((option as any).totalAmount) || 0,
                );
                const selectedHotelRateOptions = mergeHotelOptions(
                  roomTypeScopedOptions,
                  sharedHotelOptions.filter((option) => isSameHotelIdentity(option, selectedStayHotel)),
                );
                const hasPricedRequestedMealPlan = selectedHotelRateOptions.some((option) =>
                  isSelectableHotel(option) &&
                  normalizeMealPlanLabel(getPricedOptionMealPlan(option)).toUpperCase() === requestedMealPlanCode &&
                  getPricedOptionAmount(option) > 0,
                );
                const pricedMapFallbackMealPlan = requestedMealPlanCode === 'MAP' && !hasPricedRequestedMealPlan
                  ? selectedHotelRateOptions
                      .filter((option) => isSelectableHotel(option) && getPricedOptionAmount(option) > 0)
                      .map(getPricedOptionMealPlan)
                      .find((option) => {
                        const code = normalizeMealPlanLabel(option).toUpperCase();
                        return code === 'CP' || code === 'EP';
                      }) || ''
                  : '';
                const hasExplicitUserMapSelection = Boolean(
                  isExplicitPerDaySelection &&
                  requestedMealPlanCode === 'MAP' &&
                  normalizeMealPlanLabel(selectedRowMealPlan).toUpperCase() === 'MAP',
                );
                const displayMealPlanFilter = hasExplicitUserMapSelection
                  ? 'MAP'
                  : pricedMapFallbackMealPlan || mealPlanFilter;
                const displayMealPlan = hasExplicitUserMapSelection
                  ? rowMealPlanDisplay
                  : pricedMapFallbackMealPlan || rowMealPlanDisplay;
                const inferredMealPlanFallback =
                  requestedMealPlanCode === 'MAP' &&
                  (normalizeMealPlanLabel(displayMealPlan).toUpperCase() === 'CP' ||
                    normalizeMealPlanLabel(displayMealPlan).toUpperCase() === 'EP') &&
                  !hasPricedRequestedMealPlan;
                const showMealPlanFallbackNotice =
                  (hasAuthoritativeMealPlanSelection || Boolean(authoritativeSelectedStayHotel)) &&
                  (normalizeMealPlanLabel(displayMealPlan).toUpperCase() === 'CP' ||
                    normalizeMealPlanLabel(displayMealPlan).toUpperCase() === 'EP') &&
                  (hasMealPlanSelectionNotice || inferredMealPlanFallback);
                const hotelChoicesByIdentity = new Map<string, HotelRoomDetail>();
                // The row-header editor is scoped to the persisted selection
                // for this exact route/stay.  The selected hotel can be absent
                // from the current recommendation-card page (for example
                // after switching tabs or after a refresh), so using
                // `hotelChoices[0]` as a fallback silently changed Pine Tree
                // to the first visible hotel (Jays Inn) when the pencil was
                // opened.  Always keep the authoritative row selection in the
                // dropdown options before adding recommendation inventory.
                // The property editor must read the API's complete route/day
                // inventory directly. Card visibility may intentionally hide
                // a duplicate rate/property, but it must not remove a valid
                // hotel from the row-level hotel selector.
                const directSharedStayOptions = getHotelsForStay(
                  sharedHotelInventory,
                  Number(hotel.itineraryRouteId || hotel.routeId || 0),
                  routeDate,
                  0,
                  Number(contextPlanId || 0),
                  Number(contextRoomCount || roomCount || 1),
                );
                const indexedStayOptions = getHotelsForStay(
                  (hotelIndex || []).map((option: any) => ({
                    ...option,
                    itineraryRouteId: option.itineraryRouteId || option.routeId,
                    date: option.date || option.checkInDate,
                  })),
                  Number(hotel.itineraryRouteId || hotel.routeId || 0),
                  routeDate,
                  0,
                  Number(contextPlanId || 0),
                  Number(contextRoomCount || roomCount || 1),
                );
                const hotelEditorOptions = mergeHotelOptions(
                  sharedHotelOptions,
                  directSharedStayOptions,
                  indexedStayOptions,
                );
                const continuousStayInventory = mergeHotelOptions(
                  sharedHotelInventory,
                  localHotels,
                  localRestrictedHotels,
                  sharedSelectionInventory,
                  (hotelIndex || []).map((option: any) => ({
                    ...option,
                    itineraryRouteId: option.itineraryRouteId || option.routeId,
                    date: option.date || option.checkInDate,
                  })),
                );
                const continuousStayHotelOptions = continuousStayRouteDates.length > 1
                  ? (() => {
                      let intersection: HotelRoomDetail[] | null = null;
                      continuousStayRouteDates.forEach(({ routeId, date }) => {
                        const routeOptions = getHotelsForStay(
  continuousStayInventory as unknown as ItineraryHotelRow[],
                          routeId,
                          date,
                          0,
                          Number(contextPlanId || 0),
                          Number(contextRoomCount || roomCount || 1),
                        );
                        const byIdentity = new Map<string, HotelRoomDetail>();
                        routeOptions.forEach((option) => {
                          const identity = String(normalizeHotelIdentity(option) || '').trim() ||
                            normalizeHotelDisplayName(option.hotelName).toLowerCase();
                          if (identity && !byIdentity.has(identity)) byIdentity.set(identity, option);
                        });
                        const routeIdentities = new Set(byIdentity.keys());
                        intersection = intersection === null
                          ? Array.from(byIdentity.values())
                          : intersection.filter((option) => {
                              const identity = String(normalizeHotelIdentity(option) || '').trim() ||
                                normalizeHotelDisplayName(option.hotelName).toLowerCase();
                              return routeIdentities.has(identity);
                            });
                      });
                      return intersection || [];
                    })()
                  : [];
const orderedHotelEditorOptions = sortHotelOptionsByPrice(
                  continuousStayHotelOptions.length > 0
                    ? continuousStayHotelOptions
                    : continuousStayRouteDates.length > 1
                      ? []
                      : hotelEditorOptions,
                );
                if (isSelectableHotel(selectedStayHotel) &&
                  !orderedHotelEditorOptions.some((option) => isSameHotelIdentity(option, selectedStayHotel))) {
                  orderedHotelEditorOptions.unshift(selectedStayHotel);
                }
                orderedHotelEditorOptions.forEach((option) => {
                  const identity = String(normalizeHotelIdentity(option) || '').trim() ||
                    normalizeHotelDisplayName(option.hotelName).toLowerCase();
                  if (identity && !hotelChoicesByIdentity.has(identity)) {
                    hotelChoicesByIdentity.set(identity, option);
                  }
                });
                const hotelChoices = Array.from(hotelChoicesByIdentity.values());
                const hotelSelectOptions = hotelChoices.map((option) => ({
                  value: getHotelOptionKey(option),
                  label: replaceStaahBrandForDisplay(normalizeHotelDisplayName(option.hotelName)),
                }));
                const selectedHotelOption = hotelChoices.find((option) =>
                  isSameHotelIdentity(option, selectedStayHotel),
                ) || hotelChoices[0];
                const selectedHotelOptionKey = selectedHotelOption
                  ? getHotelOptionKey(selectedHotelOption)
                  : '';
                const editingField = editingFieldByStay[rowKey] || null;
                const isRefreshingSelectedHotel = refreshingStayKey === rowKey;
                const handleHotelChange = async (selectedHotel: HotelRoomDetail) => {
                  if (isUpdatingHotel || isRefreshingSelectedHotel) return;
                  // The API owns refresh, continuity, rate matching, and the
                  // final persistence. Do not select a stale browser option
                  // or refresh a whole snapshot from this handler.
                  await handleChooseOrUpdateHotel(selectedHotel, {
                    selectionIntent: 'HOTEL',
                    keepExpanded: true,
                    onSelectionUnavailable: (failedRoom, preview) => markIntentUnavailable(failedRoom, preview, rowRouteId),
                    onSelectionApplied: () => {
                      setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: null }));
                    },
                  });
                };

                const handleRefreshSelectedRate = async () => {
                  if (!canRefreshSelectedRate || isUpdatingHotel || isRefreshingSelectedHotel) return;
                  const savedStay = getSavedTboMultiBatchStay(pricedRow || selectedStayHotel);
                  if (savedStay && context.onChooseTboBatchOffer) {
                    // Review the full saved stay using the same approval as a split hotel card.
                    setRefreshingStayKey(rowKey);
                    try {
                      const saved = await context.onChooseTboBatchOffer({
                        routeId: savedStay.anchorRouteId,
                        hotelCode: savedStay.hotelCode,
                        hotelName: selectedStayHotel.hotelName,
                        roomType: savedStay.roomType,
                        mealPlan: savedStay.dviMealSupplement?.mealPlan || savedStay.mealPlan,
                        checkInDate: savedStay.checkInDate,
                        stayRouteIds: savedStay.routeIds,
                        targetGroupType: rowGroupType,
                      });
                      if (saved) onHotelChangeSelectionApplied?.();
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Unable to refresh hotel rates.");
                    } finally {
                      setRefreshingStayKey(previous => previous === rowKey ? null : previous);
                    }
                    return;
                  }
                  await handleChooseOrUpdateHotel(selectedStayHotel, {
                    selectionIntent: 'ROOM_TYPE',
                    keepExpanded: true,
                    requireExactRefreshedRate: true,
                    onSelectionUnavailable: (failedRoom, preview) => markIntentUnavailable(failedRoom, preview, rowRouteId),
                  });
                };

                const handleRoomTypeChange = async (selectedRoomType: string) => {
                  console.log('[HotelList continuity] room type changed', {
                    rowKey,
                    selectedRoomType,
                    isUpdatingHotel,
                    selectedHotel: selectedStayHotel,
                  });
                  if (!selectedRoomType || isUpdatingHotel) return;
                  // The label is only for display. Preserve the concrete
                  // inventory roomTypeId so the backend resolves the rate for
                  // this exact room, rather than choosing another room with
                  // the same/ambiguous label from the supplier response.
                  const selectedRoomTypeKey = normalizeRoomTypeFilterLabel(selectedRoomType).toLowerCase();
                  const selectedRoomOption = selectedHotelOptions.find((option) =>
                    getHotelRoomTypeValue(option as Record<string, unknown>).trim().toLowerCase() ===
                    selectedRoomType.trim().toLowerCase(),
                  ) || selectedHotelOptions.find((option) =>
                    normalizeRoomTypeFilterLabel(getHotelRoomTypeValue(option as Record<string, unknown>)).toLowerCase() ===
                    selectedRoomTypeKey,
                  );
                 if (!selectedRoomOption || !belongsToSelectedHotel(selectedRoomOption)) {
  console.error("[RoomType] Invalid hotel/room combination", {
    selectedHotel: selectedStayHotel.hotelName,
    selectedHotelCode:
      (selectedStayHotel as any).providerHotelCode ||
      selectedStayHotel.hotelCode,
    requestedRoom: selectedRoomType,
    matchedRoomHotel: selectedRoomOption?.hotelName,
    matchedRoomHotelCode:
      (selectedRoomOption as any)?.providerHotelCode ||
      selectedRoomOption?.hotelCode,
  });

  toast.error(
    "This room type does not belong to the selected hotel. " +
    "Please choose the correct hotel first."
  );
  return;
}

const canonicalRoomType = String(
  (selectedRoomOption as any)?.roomTypeName ||
  (selectedRoomOption as any)?.roomType ||
  selectedRoomType,
).trim();
                  await handleChooseOrUpdateHotel({
                    ...selectedStayHotel,
                    ...(selectedRoomOption || {}),
                    // Use the inventory option's canonical title. The value
                    // shown by an older persisted row may be a legacy alias.
                    roomType: canonicalRoomType,
                    roomTypeName: canonicalRoomType,
                    roomTypeId: Number((selectedRoomOption as any)?.roomTypeId ?? (selectedRoomOption as any)?.room_type_id ?? (selectedStayHotel as any)?.roomTypeId ?? 0) || undefined,
                  }, {
                    selectionIntent: 'ROOM_TYPE',
                    keepExpanded: true,
                    onSelectionUnavailable: (failedRoom, preview) => markIntentUnavailable(failedRoom, preview, rowRouteId),
                  });
                };
const handleOpenSelectedRateEditor = async (field: 'mealPlan' | 'roomType' = 'mealPlan') => {
  if (isUpdatingHotel || refreshingStayKey === rowKey) return;

  setEditingFieldByStay((previous) => ({
    ...previous,
    [rowKey]: field,
  }));


if (!onRefreshSelectedHotel) {
  console.error(
    "[MealPlanRefresh] Missing onRefreshSelectedHotel callback",
    { rowKey, rowRouteId }
  );
  toast.error("Hotel rate refresh is unavailable");
  return;
}


  const provider = String(
    selectedStayHotel.provider || ""
  ).trim();

const hotelCode = String(
  selectedStayHotel.providerHotelCode ||
  selectedStayHotel.hotelCode ||
  ""
).trim();


if (!rowRouteId || !provider || !hotelCode) {
  console.error("[MealPlanRefresh] Missing hotel identity", {
    rowRouteId,
    provider,
    hotelCode,
  });
  toast.error("Cannot refresh rates: hotel details are incomplete");
  return;
}


  const requestId = ++stayRefreshSequenceRef.current;
  setRefreshingStayKey(rowKey);

  try {
    const response = await onRefreshSelectedHotel({
      routeId: rowRouteId,
      provider,
      hotelCode,
    });

    if (!response || requestId !== stayRefreshSequenceRef.current) return;
    const refreshedHotels = Array.isArray(
      (response as any).hotels
    )
      ? (response as any).hotels as HotelRoomDetail[]
      : [];
console.info("[MealPlanRefresh]", {
  routeId: rowRouteId,
  provider,
  hotelCode,
  responseHotelCount: refreshedHotels.length,
  returnedHotels: refreshedHotels.map((hotel) => ({
    hotelCode: hotel.providerHotelCode || hotel.hotelCode,
    hotelName: hotel.hotelName,
    roomType: hotel.roomType,
    mealPlan: hotel.mealPlan,
    rateOptionIdPresent: Boolean(hotel.rateOptionId),
    totalHotelCost: hotel.totalHotelCost,
    nestedRateCount: Array.isArray(hotel.rateOptions)
      ? hotel.rateOptions.length
      : 0,
    nestedRates: (
  Array.isArray(hotel.rateOptions) ? hotel.rateOptions : []
).map((rate: any) => ({
      roomType: rate.roomType || rate.roomTypeName,
      mealPlan: rate.mealPlan || rate.mealPlanCode,
      hasRateIdentity: Boolean(
        rate.rateOptionId ||
        rate.bookingCode ||
        rate.searchReference ||
        rate.rateId
      ),
      amount:
        rate.totalAmountAfterTax ??
        rate.totalPrice ??
        rate.totalStayPrice ??
        rate.netAmount ??
        rate.price,
    })),
  })),
});
const normalizeProvider = (value: unknown) => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  if (normalized === "vsr") return "tbo";
  if (normalized === "ax") return "axisrooms";

  return normalized;
};

const selectedHotelCodes = new Set(
  [
    selectedStayHotel.providerHotelCode,
    selectedStayHotel.hotelCode,
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean),
);

const matchingRefreshedHotels = refreshedHotels.filter((hotel) => {
  const refreshedCodes = [
    hotel.providerHotelCode,
    hotel.hotelCode,
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  return (
    normalizeProvider(hotel.provider) ===
      normalizeProvider(provider) &&
    refreshedCodes.some((code) => selectedHotelCodes.has(code))
  );
});

const refreshedRates = matchingRefreshedHotels.flatMap((parent) => {

      const parentOptions = Array.isArray(
        (parent as any).rateOptions
      )
        ? (parent as any).rateOptions
        : [];

      const variants = parentOptions
        .filter((rate: any) => {
          if (!rate || typeof rate !== "object") return false;

          const rateIdentity = String(
            rate.rateOptionId ||
            rate.bookingCode ||
            rate.searchReference ||
            rate.rateId ||
            ""
          ).trim();

          const rateAmount = Number(
  rate.totalAmountAfterTax ??
  rate.totalPrice ??
  rate.totalStayPrice ??
  rate.netAmount ??
  rate.price ??
  0
);

const payableAmount = Number(rate.totalHotelCost ?? 0);

return Boolean(rateIdentity) && (
  (Number.isFinite(rateAmount) && rateAmount > 0) ||
  (Number.isFinite(payableAmount) && payableAmount > 0)
);
        })
        .map((rate: any) => ({
          ...parent,
          ...rate,
          rateOptions: undefined,
          roomType: rate.roomType || parent.roomType,
          mealPlan: rate.mealPlan || rate.mealPlanCode,
          totalHotelCost: Number(
            rate.totalHotelCost ??
            rate.totalAmountAfterTax ??
            rate.totalPrice ??
            rate.totalStayPrice ??
            rate.netAmount ??
            rate.price
          ),
        })) as HotelRoomDetail[];

      return variants.length > 0 ? variants : [parent];
    });

setRefreshedOptionsByStay((previous) => ({
  ...previous,
  [rowKey]: refreshedRates,
}));
  } catch (error) {
    console.error("Failed to refresh selected hotel rates", error);
    toast.error("Unable to refresh hotel meal-plan rates");
  } finally {
    if (requestId === stayRefreshSequenceRef.current) setRefreshingStayKey(null);
  }
};

                const handleMealPlanChange = async (selectedMealPlan: string) => {
                  if (!selectedMealPlan || isUpdatingHotel || isRefreshingSelectedHotel) {
                    return;
                  }

                  const normalizedSelectedMealPlan = normalizeMealPlanLabel(
                    selectedMealPlan
                  ).toUpperCase();

                const matchingRateOptions = selectableMealPlanOptions.filter(
  (option) =>
    getSelectableMealPlanCodes(
      option as Record<string, unknown>
    ).some(
      (code) =>
        normalizeMealPlanLabel(code).toUpperCase() ===
        normalizedSelectedMealPlan
    )
);

const matchingRateOption = [...matchingRateOptions].sort(
  (a, b) =>
    getHotelDisplayAmount(a) - getHotelDisplayAmount(b)
)[0];

                  if (!matchingRateOption) {
                    toast.error("Selected meal plan rate is not available");
                    return;
                  }

                  await handleChooseOrUpdateHotel({
                    ...selectedStayHotel,
                    ...matchingRateOption,
                    // A refreshed rate may have no search run. Never send it
                    // with the automatic selection's older inventory snapshot.
                    searchRunId: (matchingRateOption as any).searchRunId,
                    mealPlan: selectedMealPlan,
                    mealPlanCode: selectedMealPlan,
                  }, {
                    selectionIntent: 'MEAL_PLAN',
                    keepExpanded: true,
                    onSelectionUnavailable: (failedRoom, preview) => markIntentUnavailable(failedRoom, preview, rowRouteId),
                    onSelectionApplied: () => {
                      setEditingFieldByStay((previous) => ({
                        ...previous,
                        [rowKey]: null,
                      }));
                    },
                  });
                };


                const normalizedHotelDetailsIds = Array.isArray((hotel as any).hotelDetailsIds)
                  ? (hotel as any).hotelDetailsIds
                      .map((id: any) => Number(id))
                      .filter((id: number) => Number.isFinite(id) && id > 0)
                  : [];

                const fallbackHotelDetailsId = Number(hotel.itineraryPlanHotelDetailsId || 0);

                const cancelHotelDetailsIds = normalizedHotelDetailsIds.length > 0
                  ? normalizedHotelDetailsIds
                  : fallbackHotelDetailsId > 0
                    ? [fallbackHotelDetailsId]
                    : [];

                const parsedDayNumber = Number(
                  String(hotel.day || '').match(/Day\s*(\d+)/i)?.[1] || 0,
                );
                const isFirstEarlyCheckInRow = Boolean(
                  hotel.previousDayBilling?.date &&
                  hotel.previousDayBillingSynthetic !== true &&
                  getStayKey(hotel) === firstEarlyCheckInRowKey,
                );

                const rowVoucherPayload = {
                  routeId: Number(hotel.itineraryRouteId || 0),
                  hotelId: Number(hotel.hotelId || 0),
                  hotelName: String(hotel.hotelName || ''),
                  hotelEmail: '',
                  hotelStateCity: resolvedDestination === '-' ? '' : resolvedDestination,
                  routeDates: [routeDate],
                  dayNumbers: parsedDayNumber > 0 ? [parsedDayNumber] : [],
                  hotelDetailsIds: cancelHotelDetailsIds,
                };

                const canShowHotelCancelAction =
                  readOnly &&
                  Boolean(onCancelVoucher || onBulkCancelVouchers) &&
                  !isExternalStay &&
                  Boolean(String(hotel.hotelName || '').trim()) &&
                  (
                    Number(rowVoucherPayload.routeId || 0) > 0 ||
                    rowVoucherPayload.hotelDetailsIds.length > 0
                  );

                return (
                  <React.Fragment key={renderRowKey}>
                    {isFirstEarlyCheckInRow && hotel.previousDayBilling && (
                      <tr
                        className={`border-t border-amber-200 bg-amber-50 ${
                          canEditHotelRow && loadingRowKey === null && !isEmptyStay
                            ? 'cursor-pointer hover:bg-amber-100/70'
                            : 'cursor-default'
                        }`}
                        data-previous-day-billing-row=""
                        onClick={() => {
                          if (canEditHotelRow && loadingRowKey === null && !isEmptyStay) {
                            handleRowClick(hotel);
                          }
                        }}
                        aria-label="Open early-arrival hotel options"
                        role={canEditHotelRow ? 'button' : undefined}
                        tabIndex={canEditHotelRow ? 0 : undefined}
                        onKeyDown={(event) => {
                          if (
                            canEditHotelRow &&
                            loadingRowKey === null &&
                            !isEmptyStay &&
                            (event.key === 'Enter' || event.key === ' ')
                          ) {
                            event.preventDefault();
                            handleRowClick(hotel);
                          }
                        }}
                      >
                        <td className={`${tableCellClass} font-medium text-amber-900`}>
                          Day 0 | {formatDateOnly(hotel.previousDayBilling.date)}
                        </td>
                        <td className={`${tableCellClass} text-amber-900`}>
                          {resolvedDestination}
                        </td>
                        <td className={`${tableCellClass} font-medium text-amber-900`}>
                          <div className="flex items-center gap-2 leading-5">
                            <span>
                              {hotel.hotelName
                                ? (() => {
                                    const categoryLabel = formatHotelCategoryLabel(hotel as any, normalizeHotelStarCategory);
                                    const name = replaceStaahBrandForDisplay(normalizeHotelDisplayName(hotel.hotelName));
                                    return categoryLabel ? `${name} -${categoryLabel}` : name;
                                  })()
                                : '-'}
                            </span>
                            {canEditHotelRow && (hotelChoices.length > 1 || isDisplayOnlyFallback) && (
                              <button
                                type="button"
                                aria-label="Edit early-arrival hotel"
                                title="Edit the early-arrival hotel"
                                className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                                disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: 'hotel' }));
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <span className="mt-1 inline-flex rounded-full bg-[#fbe7f6] px-2 py-1 text-[11px] font-semibold text-[#ad2e8b]">
                            Early check-in
                          </span>
                        </td>
                        <td className={`${tableCellClass} text-amber-900`}>
                          <div className="flex items-center gap-2">
                            <span>{getRoomTypeDisplay(hotel)}</span>
                            {canEditHotelRow && !rowIsVsrHotel && (canEditRoomType || isDisplayOnlyFallback) && (
                              <button
                                type="button"
                                aria-label="Edit early-arrival room type"
                                title="Edit the early-arrival room type"
                                className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                                disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                            onClick={(event) => {
                              event.stopPropagation();
                              setEditingFieldByStay((previous) => ({
                                ...previous,
                                [rowKey]: 'roomType',
                              }));

                              if ((!canEditRoomType || isDisplayOnlyFallback) && expandedRowKey !== paneKey) {
                                void handleRowClick(hotel);
                              }
                            }}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                        {showRates && (
                          <td className={`${tableCellClass} whitespace-nowrap font-bold text-amber-900`}>
                            {hotel.previousDayBilling.earlyCheckInPaymentStatus === 'RATE_VERIFIED'
                              ? 'Included in stay total'
                              : hotel.previousDayBilling.earlyCheckInPaymentStatus === 'RATE_PENDING'
                                || !hotel.previousDayBilling.earlyCheckInExtraPaymentApplicable
                                ? 'Availability pending'
                                : rowTotal > 0 ? formatCurrency(rowTotal) : '—'}
                          </td>
                        )}
                        <td className={`${tableCellClass} text-amber-900`}>
                          {rowMealPlanDisplay || '-'}
                        </td>
                      </tr>
                    )}
                    {isFirstEarlyCheckInRow && hotel.previousDayBilling && hotel.previousDayBilling.date.length === 0 && (
                      <>
                        <tr
                          className={`border-t border-amber-200 bg-amber-50/50 ${
                            canEditHotelRow && loadingRowKey === null
                              ? "cursor-pointer hover:bg-amber-100/70"
                              : readOnly
                                ? "cursor-default"
                                : "cursor-not-allowed opacity-50"
                          }`}
                          onClick={() => {
                            // Day 0 is the billing/blocking date, but the supplier
                            // room inventory is keyed to the real guest-arrival
                            // route. Delegate to the real early-arrival row so the
                            // existing room selection, continuity preview, and
                            // restriction workflow are reused without creating a
                            // duplicate stay or price line.
                            if (canEditHotelRow && loadingRowKey === null && !isEmptyStay) {
                              handleRowClick(hotel);
                            }
                          }}
                          aria-label="Open early-arrival hotel options"
                          role={canEditHotelRow ? "button" : undefined}
                          tabIndex={canEditHotelRow ? 0 : undefined}
                          onKeyDown={(event) => {
                            if (
                              canEditHotelRow &&
                              loadingRowKey === null &&
                              (event.key === "Enter" || event.key === " ")
                            ) {
                              event.preventDefault();
                              handleRowClick(hotel);
                            }
                          }}
                        >
                          <td className={`${tableCellClass} font-medium`}>
                            <div>Day 0 | {formatDateOnly(hotel.hotelCheckInDate)}</div>
                          </td>
                          <td className={`${tableCellClass} font-medium`}>
                            {resolvedDestination}
                          </td>
                          <td className={tableCellClass}>
                            <div className="flex items-center gap-2 font-medium leading-5 text-[#3f4149]">
                             {hotel.hotelName
                                 ? (() => {
                                     const categoryLabel = formatHotelCategoryLabel(hotel as any, normalizeHotelStarCategory);
                                     const name = replaceStaahBrandForDisplay(normalizeHotelDisplayName(hotel.hotelName));
                                     return categoryLabel ? `${name} -${categoryLabel}` : name;
                                   })()
                                 : '-'}
                             {canEditHotelRow && (hotelChoices.length > 1 || isDisplayOnlyFallback) && (
                               <button
                                 type="button"
                                 aria-label="Edit continuous hotel for early arrival"
                                 title="Edit the continuous hotel stay"
                                 className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                                 disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                 onClick={(event) => {
                                   event.stopPropagation();
                                   if (hotelChoices.length > 1) {
                                     // Day 0 is a projection of the real arrival
                                     // row. Reuse its stay key so the existing
                                     // hotel editor updates the continuous stay.
                                     setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: 'hotel' }));
                                   } else {
                                     void handleRowClick(hotel);
                                   }
                                 }}
                               >
                                 <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                               </button>
                             )}
                            </div>
                            <span className="mt-1 inline-flex rounded-full bg-[#fbe7f6] px-2 py-1 text-[11px] font-semibold text-[#ad2e8b]">
                              Early check-in room block
                            </span>
                          </td>
                          <td className={tableCellClass}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="whitespace-pre-line">{getRoomTypeDisplay(hotel)}</span>
                              {canEditHotelRow &&
                                !rowIsVsrHotel && (isDisplayOnlyFallback || isSelectableHotel(selectedStayHotel)) &&
                                (canEditRoomType || isDisplayOnlyFallback) && (
                                  <button
                                    type="button"
                                    aria-label="Edit continuous room type for early arrival"
                                    title="Edit the continuous room type"
                                    className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                                    disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      if (effectiveRooms > 1) {
                                        openRoomCategoryEditor(selectedStayHotel, String(roomTypeFilter || getRoomTypeDisplay(selectedStayHotel) || ''));
                                        return;
                                      }
                                      setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: 'roomType' }));
                                      if ((!canEditRoomType || isDisplayOnlyFallback) && expandedRowKey !== paneKey) {
                                        void handleRowClick(hotel);
                                      }
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                            </div>
                          </td>
                          {showRates && (
                            <td className={`${tableCellClass} whitespace-nowrap text-[#81768e]`}>
                              {hotel.earlyCheckIn ? (
                                <>
                                  <div className="font-bold text-[#303238]">
                                    <HotelRowPriceTooltip hotel={tooltipHotel} grandTotal={aggregateRowTotal} routeDate={routeDate} roomCount={Number(contextRoomCount || roomCount || 1)} extraBedCount={Number(contextExtraBedCount)} childWithBedCount={Number(contextChildWithBedCount)} childWithoutBedCount={Number(contextChildWithoutBedCount)} hotelMarginPercentage={contextHotelMarginPercentage}>
                                      {formatCurrency(aggregateRowTotal)}
                                    </HotelRowPriceTooltip>
                                    {showHotelMargins && getHotelBaseAmountPerRoom(pricedRow || hotel, effectiveRooms) > 0 && (
                                      <span className="ml-1 text-[11px] font-normal text-gray-500">
                                        ({formatCurrency(getHotelBaseAmountPerRoom(pricedRow || hotel, effectiveRooms))})
                                      </span>
                                    )}
                                  </div>
                                  <span className="mt-1 inline-block text-[10px] leading-4 text-[#81768e]">
                                    Included in Day 1 total
                                  </span>
                                </>
                              ) : "—"}
                            </td>
                          )}
                          <td className={tableCellClass}>
                            <div className="flex items-center justify-between gap-2">
                              {isExternalStay ? getMealPlanDisplay(hotel) : <MealPlanCell mealPlanText={rowMealPlanDisplay} selectedCode={mealPlanCode} />}
                              {!readOnly && !isExternalStay && Boolean(selectedStayHotel.hotelName) && (
                                <button
                                  type="button"
                                  aria-label="Edit continuous meal plan for early arrival"
                                  title="Edit the continuous meal plan"
                                  className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                    onClick={(event) => {event.stopPropagation();
                                      void handleOpenSelectedRateEditor();
                                    }}

                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        <tr className="border-t border-amber-200 bg-amber-50">
                          <td
                            colSpan={tableColumnCount}
                            className="px-6 py-3 text-sm text-amber-900"
                          >
                            <span className="font-semibold">Note for hotelier:</span>{' '}
                            Guest has opted for early morning check-in at {formatGuestArrivalTime(hotel.actualGuestArrivalAt)} with extra payment. Room to be blocked from the previous night, with actual guest arrival/check-in on the next day early morning.
                          </td>
                        </tr>
                      </>
                    )}

                    {/* MAIN ROW */}
                    {/* ✅ IN READ-ONLY MODE: Make row non-clickable */}
                    <tr
                      data-testid="hotel-row"
                      data-hotel-row-key={rowKey}
                      data-hotel-pane-key={paneKey}
                      data-hotel-group-type={String(rowGroupType)}
                      data-hotel-route-id={String(hotel.itineraryRouteId || (hotel as any).routeId || '')}
                      data-hotel-date={String(hotel.date || (hotel as any).checkInDate || (hotel as any).itineraryRouteDate || '')}
                      data-hotel-editor-row={editingField ? '' : undefined}
                      className={`border-t ${
                        isActiveHold ? "border-y border-orange-400 bg-orange-50/40" : ""
                      } ${
                        canEditHotelRow && !isEmptyStay
                          ? isActiveHold ? "cursor-pointer hover:bg-orange-100/70" : "cursor-pointer hover:bg-[#f8f5fc]"
                          : "cursor-default"
                      }`}
                      onClick={() => {
                        // handleRowClick owns the open/close toggle. Do not
                        // block a second click while inventory is loading;
                        // the user must be able to close the pane immediately.
                        if (canEditHotelRow && !isEmptyStay) {
                          handleRowClick(hotel);
                        }
                      }}
                    >
                      <td className={`${tableCellClass} font-medium ${isActiveHold ? "border-y border-l border-orange-300" : ""}`}>
                        <div>{displayDay}</div>
                      </td>
                      <td className={`${tableCellClass} font-medium ${isActiveHold ? "border-y border-orange-300" : ""}`}>
                        {resolvedDestination}
                      </td>
                      <td className={`${tableCellClass} ${isActiveHold ? "border-y border-orange-300" : ""}`}>
                        <div>
                          <div className="font-medium leading-5 text-[#3f4149]">
                            {isOwnStay ? (
                              <div className="flex items-center gap-2">
                                <span>Own Stay</span>
                                {canEditHotelRow && (
                                  <button
                                    type="button"
                                    aria-label={`Choose hotel for ${hotel.day || 'this stay'}`}
                                    title="Choose a hotel for this stay"
                                    className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                                    disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      void handleRowClick(hotel);
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            ) : showAvailabilityWarning ? (
                              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                                <div className="font-semibold">
                                  {isEmptyStay && houseboatPreference !== undefined
                                    ? `No ${houseboatPreference ? 'houseboat' : 'regular hotel'} was auto-selected for this stay.`
                                    : isEmptyStay
                                    ? (roomCount >= 7
                                        ? `No hotel selected for this stay${resolvedDestination !== '-' ? ` (${resolvedDestination})` : ''}`
                                        : `No live or offline hotels are available for this place${resolvedDestination !== '-' ? ` (${resolvedDestination})` : ''}`)
                                    : 'No hotel options are available for this stay'}
                                </div>
                                <div className="mt-1 text-xs text-amber-800">
                                  {isEmptyStay
                                    ? (roomCount >= 7 ? 'Use Check Availability for fresh rates.' : String(hotel.availabilityMessage || 'No hotel options were found for this stay. Try another destination or route date.'))
                                    : `No live or offline hotel cards are available for ${[
                                        roomTypeFilter ? `room type “${roomTypeFilter}”` : '',
                                        displayMealPlanFilter ? `meal plan “${displayMealPlanFilter}”` : '',
                                      ].filter(Boolean).join(' and ') || 'the current filters'}. Try “All room types”, “All meal plans”, or refresh availability.`}
                                </div>
                              </div>
                            ) : isDisplayOnlyFallback && hasMealPlanSelectionNotice ? (
                              <span className="text-gray-500">Not selected</span>
                            ) : selectedStayHotel.hotelName
                              ? editingField === 'hotel' ? (
                                  <div className="min-w-0" onClick={(event) => event.stopPropagation()}>
                                    <AutoSuggestSelect
                                      mode="single"
                                      value={selectedHotelOptionKey}
                                      options={hotelSelectOptions}
                                      placeholder="Choose Hotel"
                                      disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                      stackingZIndex={60}
                                      onOpenChange={(open) => {
                                        if (!open && editingFieldByStay[rowKey] === 'hotel') {
                                          cancelHotelSearch(rowKey);
                                        }
                                      }}
                                      onChange={(value) => {
                                        const selectedKey = String(value || '');
                                        const selectedOption = hotelChoices.find(
                                          (option) => getHotelOptionKey(option) === selectedKey,
                                        );
                                        if (selectedOption) void handleHotelChange(selectedOption);
                                      }}
                                    />
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <span>
                                      {(() => {
                                const categoryLabel = formatHotelCategoryLabel(selectedStayHotel as any, normalizeHotelStarCategory);
                                const name = replaceStaahBrandForDisplay(normalizeHotelDisplayName(selectedStayHotel.hotelName));
                                return categoryLabel ? `${name} -${categoryLabel}` : name;
                                })()}
                                    </span>
                                    {String((selectedStayHotel as any).provider || '').trim().toLowerCase() === 'offline' && (
                                      <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800" title="Offline hotel - subject to hotel approval">
                                        OFFLINE
                                      </span>
                                    )}
                                    {isActiveHold && (
                                      <span
                                        className="inline-flex shrink-0 rounded-full border border-orange-300 bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-800"
                                        title={holdTooltip}
                                      >
                                        ON HOLD
                                      </span>
                                    )}
                                    {Boolean((selectedStayHotel as any).categoryFallbackApplied || (selectedStayHotel as any).selectedPriceSnapshot?.categoryFallbackApplied) && (
                                      <span className="ml-2 text-[11px] font-semibold text-amber-700">
                                        {formatCategoryFallbackReason((selectedStayHotel as any).categoryFallbackReason || (selectedStayHotel as any).selectedPriceSnapshot?.categoryFallbackReason)}
                                      </span>
                                    )}
                                    {isRefreshingSelectedHotel && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7c3aed]" aria-label="Refreshing hotel availability" />}
                                     {canEditHotelRow && !isExternalStay && Boolean(String(selectedStayHotel.hotelName || '').trim()) && <button type="button" aria-label={`Edit hotel for ${hotel.day || 'day'}`} className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50" disabled={isUpdatingHotel || isRefreshingSelectedHotel} onClick={(event) => { event.stopPropagation(); if (hotelChoices.length > 1) { setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: 'hotel' })); } else { void handleRowClick(hotel); } }}><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>}
                                     {canRefreshSelectedRate && <button type="button" aria-label={`Refresh rate for ${selectedStayHotel.hotelName}`} title="Refresh the selected VSR rate" className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50" disabled={isUpdatingHotel || isRefreshingSelectedHotel} onClick={(event) => { event.stopPropagation(); void handleRefreshSelectedRate(); }}><RefreshCw className={`h-3.5 w-3.5 ${isRefreshingSelectedHotel ? 'animate-spin' : ''}`} aria-hidden="true" /></button>}
                                     {canEditHotelRow && !isExternalStay && requestHotelRemoval && Number((selectedStayHotel as any).itineraryPlanHotelDetailsId || (selectedStayHotel as any).itinerary_plan_hotel_details_ID || 0) > 0 && (
                                       <button
                                         type="button"
                                         aria-label={`Remove hotel for ${hotel.day || 'day'}`}
                                         title="Remove hotel; traveler will arrange it independently"
                                         className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                                         disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                                         onClick={(event) => {
                                           event.stopPropagation();
                                           const rawSelectedSnapshot = (selectedStayHotel as any).selectedPriceSnapshot || (selectedStayHotel as any).selected_price_snapshot;
                                           const selectedSnapshot = (() => {
                                             if (!rawSelectedSnapshot) return {};
                                             if (typeof rawSelectedSnapshot === 'object') return rawSelectedSnapshot;
                                             try { return JSON.parse(String(rawSelectedSnapshot)); } catch { return {}; }
                                           })();
                                           requestHotelRemoval({
                                             hotelDetailsId: Number((selectedStayHotel as any).itineraryPlanHotelDetailsId || (selectedStayHotel as any).itinerary_plan_hotel_details_ID || 0),
                                             routeId: Number((selectedStayHotel as any).itineraryRouteId || (selectedStayHotel as any).routeId || hotel.itineraryRouteId || 0),
                                             routeIds: [
                                               ...((selectedStayHotel as any).routeIds || []),
                                               ...(selectedSnapshot.authoritativeRouteIds || []),
                                               ...(selectedSnapshot.completeStayRouteIds || []),
                                               ...(selectedSnapshot.removedRouteIds || []),
                                             ].map(Number),
                                             groupType: Number((selectedStayHotel as any).groupType || activeGroupType || 0),
                                             hotelName: String((selectedStayHotel as any).hotelName || ''),
                                             routeDate: String((selectedStayHotel as any).checkInDate || (selectedStayHotel as any).date || hotel.date || ''),
                                           });
                                         }}
                                       >
                                         <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                       </button>
                                     )}
                                  </div>
                                )
                              : batchStay ? "No hotel selected" : "-"}
                          </div>
                          {canOpenBatchStay && (
                            <button
                              type="button"
                              aria-label={`Choose hotel for ${hotel.day || 'this stay'}`}
                              title="Choose a hotel for this stay"
                              className="mt-1 inline-flex min-h-6 min-w-6 items-center justify-center rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                              aria-expanded={isExpanded}
                              disabled={isUpdatingHotel || loadingRowKey !== null}
                              onClick={(event) => {
                                event.stopPropagation();
                                void handleRowClick(hotel);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {isExternalStay && !isOwnStay && (
                            <span className="mt-1 inline-flex text-xs px-2 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200">
                              Stay arranged externally
                            </span>
                          )}
                          {isExternalStay && hotel.availabilityMessage && (
                            <div className="text-xs text-amber-700 mt-1">
                              {hotel.availabilityMessage}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className={`${tableCellClass} ${isActiveHold ? "border-y border-orange-300" : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          {isExternalStay ? (
                            getRoomTypeDisplay(hotel)
                          ) : editingField === 'roomType' && canEditRoomType ? (
                            <select
                              autoFocus
                              aria-label={`Select room type for ${hotel.day || 'day'}`}
                              title="Room types available for the selected hotel."
                              className="max-w-full truncate rounded-md border border-[#8e59cf] bg-white px-2 py-1 text-xs font-semibold text-[#4a4260] outline-none"
                              value={normalizeRoomTypeFilterLabel(roomTypeFilter)}
                              disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                              onClick={(event) => event.stopPropagation()}
                              onBlur={() => setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: null }))}
                              onChange={(event) => {
                                event.stopPropagation();
                                void handleRoomTypeChange(event.target.value);
                              }}
                            >
                              {roomTypeFilterOptions.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="whitespace-pre-line">
                                      {isDisplayOnlyFallback && !savedAssignedRoomTypes
                                        ? (roomTypeFilter || getRoomTypeDisplay(selectedStayHotel) || 'Not selected')
                                        : getRoomSelectionDisplayLabel(
                                            selectedStayHotel as Record<string, unknown>,
                                            roomTypeFilter,
                                            effectiveRooms,
                                            savedAssignedRoomTypes,
                                          )}
                              </span>
                              {canEditHotelRow && (canEditRoomType || savedAssignedRoomTypes) && <button type="button" aria-label={`${savedAssignedRoomTypes ? 'View room categories' : 'Edit room type'} for ${hotel.day || 'day'}`} className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50" disabled={isUpdatingHotel || isRefreshingSelectedHotel} onClick={(event) => {
                                event.stopPropagation();
                                if (effectiveRooms > 1) {
                                  openRoomCategoryEditor(selectedStayHotel, String(roomTypeFilter || getRoomTypeDisplay(selectedStayHotel) || ''), savedAssignedRoomTypes);
                                  return;
                                }
                                // Persisted rows contain only the selected rate. Load
                                // this property's current rooms just as for meal edits.
                                void handleOpenSelectedRateEditor('roomType');
                              }}><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>}
                            </div>
                          )}
                        </div>
                      </td>
                      {showRates && (
                        <td data-testid="hotel-row-total" className={`${tableCellClass} whitespace-nowrap font-bold text-[#303238] ${isActiveHold ? "border-y border-orange-300" : ""}`}>
                          <HotelRowPriceTooltip hotel={tooltipHotel} grandTotal={aggregateRowTotal} routeDate={routeDate} roomCount={Number(contextRoomCount || roomCount || 1)} extraBedCount={Number(contextExtraBedCount)} childWithBedCount={Number(contextChildWithBedCount)} childWithoutBedCount={Number(contextChildWithoutBedCount)} hotelMarginPercentage={contextHotelMarginPercentage}>
                            {rowTotal > 0 ? formatCurrency(rowTotal) : '—'}
                          </HotelRowPriceTooltip>
                          {showHotelMargins && getHotelBaseAmountPerRoom(pricedRow || hotel, effectiveRooms) > 0 && (
                            <span className="ml-1 text-[11px] font-normal text-gray-500">
                              ({formatCurrency(getHotelBaseAmountPerRoom(pricedRow || hotel, effectiveRooms))})
                            </span>
                          )}
                        </td>
                      )}
                      <td className={`${tableCellClass} ${isActiveHold ? `border-y border-orange-300 ${hasConfirmedHotel ? "" : "border-r"}` : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          {isExternalStay ? (
                            getMealPlanDisplay(hotel)
                                  ) : editingField === 'mealPlan' ? (
                            <select
                              autoFocus
                              aria-label={`Select meal plan for ${hotel.day || 'day'}`}
                              title="Meal plans available for the selected hotel and room type."
                              className="max-w-full truncate rounded-md border border-[#8e59cf] bg-white px-2 py-1 text-xs font-semibold text-[#4a4260] outline-none"
                              value={displayMealPlanFilter || ''}
                              disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                              onClick={(event) => event.stopPropagation()}
                              onBlur={() => setEditingFieldByStay((previous) => ({ ...previous, [rowKey]: null }))}
                              onChange={(event) => {
                                event.stopPropagation();
                                void handleMealPlanChange(event.target.value);
                              }}
                            >
                              {mealPlanFilterOptions.map((option) => {
  const available = selectableMealPlanOptions.some((rate) =>
    getSelectableMealPlanCodes(rate as Record<string, unknown>)
      .some((code) =>
        normalizeMealPlanLabel(code).toUpperCase() ===
        normalizeMealPlanLabel(option).toUpperCase()
      )
  );

  const current =
    normalizeMealPlanLabel(option).toUpperCase() ===
    normalizeMealPlanLabel(displayMealPlanFilter).toUpperCase();

  return (
    <option
      key={option}
      value={option}
      disabled={!available && !current}
    >
      {option}{available ? "" : " - Rate unavailable"}
    </option>
  );
})}
                            </select>
                          ) : (
                            <div className="flex items-center gap-2">
                              <MealPlanCell mealPlanText={displayMealPlan} selectedCode={displayMealPlan || mealPlanCode} />
                              {showMealPlanFallbackNotice && (
                                <div className="mt-1 text-xs font-semibold text-amber-700">
                                  MAP requested — price unavailable.
                                </div>
                              )}
                      {canEditHotelRow && !isExternalStay && Boolean(selectedStayHotel.hotelName) && (
                        <button
                          type="button"
                          aria-label={`Edit meal plan for ${hotel.day || 'day'}`}
                          title="Edit meal plan"
                          className="rounded p-1 text-[#7c3aed] hover:bg-[#f1e9fb] disabled:cursor-not-allowed disabled:opacity-50"
                          disabled={isUpdatingHotel || isRefreshingSelectedHotel}
                              onClick={(event) => {
                                event.stopPropagation();
                                void handleOpenSelectedRateEditor();
                              }}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}

                            </div>
                          )}
                          {canShowHotelCancelAction && isExpiredItinerary ? (
                            <span className="ml-2 text-xs font-semibold text-amber-700">
                              Expired
                            </span>
                          ) : canShowHotelCancelAction ? (
                          hotel.voucherCancelled ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="ml-2 border-gray-400 text-gray-500 cursor-not-allowed text-xs"
                              disabled
                            >
                              Voucher Cancelled
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="ml-2 border-[#d546ab] text-[#d546ab] hover:bg-[#fdf6ff] text-xs"
                              onClick={(e) => {
                                e.stopPropagation();

                                if (onCancelVoucher) {
                                  void onCancelVoucher(rowVoucherPayload);
                                  return;
                                }

                                if (onBulkCancelVouchers) {
                                  void onBulkCancelVouchers([rowVoucherPayload]);
                                  return;
                                }

                                toast.error('Cancel voucher action is not available');
                              }}
                            >
                              Cancel Voucher
                            </Button>
                          )
                          ) : null}
                        </div>
                      </td>
                      {hasConfirmedHotel && (
                        <td className={`${tableCellClass} text-right ${isActiveHold ? "border-y border-r border-orange-300" : ""}`}>
                          {isConfirmedHold && (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                className="inline-flex rounded-md border border-[#5c24e5] bg-white px-3 py-1.5 text-[10px] font-semibold text-[#5c24e5] transition hover:bg-[#f3eeff]"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onViewHotelVoucher?.(rowVoucherPayload);
                                }}
                              >
                                View Voucher
                              </button>
                              <HotelActionsMenu
                                onViewDetails={() => {
                                  document.getElementById('hotel-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }}
                                onViewVoucher={() => onViewHotelVoucher?.(rowVoucherPayload)}
                                onCancelHotel={holdRequestId > 0 && onCancelHotelHold
                                  ? () => onCancelHotelHold(holdRequestId)
                                  : undefined}
                              />
                            </div>
                          )}
                        </td>
                      )}
                    </tr>

                    {/* EXPANDED ROW WITH ROOM CARDS */}
                    {isExpanded && (
                      <HotelStayPanePresentation
                        inDialog={hotelChangeDialogPaneKey === paneKey && context.isActiveView !== false}
                        dialogTableBody={hotelChangePaneHost || null}
                      >
                      <tr className="bg-[#fdf6ff] border-t" data-dvi-expanded-hotel-options="true" onClick={(event) => event.stopPropagation()}>
                        <td
                          colSpan={tableColumnCount}
                          className="px-4 py-3 text-sm text-[#4a4260]"
                        >
                          {contextQuoteId && rowRouteId > 0 && !readOnly && (
                            <div className="mb-3 flex items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant={isOfflineCatalogue ? 'outline' : 'secondary'}
                                aria-pressed={!isOfflineCatalogue}
                                onClick={() => setOfflineTarget(null)}
                              >
                                All hotels
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant={isOfflineCatalogue ? 'secondary' : 'outline'}
                                aria-pressed={isOfflineCatalogue}
                                onClick={() => {
                                  if (!isOfflineCatalogue) {
                                    setOfflineResult(null);
                                    setOfflineTarget({ key: offlineKey, quoteId: contextQuoteId, paneKey, routeId: rowRouteId });
                                  }
                                }}
                              >
                                Offline catalogue
                              </Button>
                            </div>
                          )}
                          {isOfflineCatalogue && !currentOfflineResult ? (
                            <p className="py-4 text-center" role="status">Loading offline rates…</p>
                          ) : isOfflineCatalogue && currentOfflineResult?.failed ? (
                            <div className="py-4 text-center">
                              <p role="status">Offline rates could not be loaded.</p>
                              <Button type="button" variant="outline" onClick={() => {
                                setOfflineResult(null);
                                setOfflineTarget({ key: offlineKey, quoteId: contextQuoteId, paneKey, routeId: rowRouteId });
                              }}>Retry offline catalogue</Button>
                            </div>
                          ) : isOfflineCatalogue && offlineCatalogueOptions.length === 0 ? (
                            <p className="py-4 text-center" role="status">No offline rates found for this stay.</p>
                          ) : !isOfflineCatalogue && loadingRowKey === paneKey ? (
                            <div className="flex items-center justify-center gap-2 py-4 text-[#6c6c6c]" role="status">
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              Loading room details…
                            </div>
                          ) : isHobsePaneSearchActive && hobseSearchStatusByPane[paneKey] === 'loading' ? (
                            <div className="py-4 text-[#6c6c6c]">
                              <div className="text-center mb-3">Searching HOBSE hotels…</div>
                              <input
                                type="text"
                                placeholder="Search Hotel..."
                                data-hotel-search-pane={paneKey}
                                value={hotelSearchQuery}
                                onChange={(e) => {
                                  const query = e.target.value;
                                  setHotelSearchQuery(query);
                                  searchHobseHotels?.({ query, paneKey, row: hotel });
                                }}
                                className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg text-sm focus:outline-none focus:border-[#7c3aed]"
                              />
                            </div>
                          ) : !isOfflineCatalogue && rowOptions.length === 0 ? (
                            <div className="py-4 text-[#6c6c6c]">
                              <div className="text-center mb-3">
                                {String(hotelSearchQuery || '').trim().length >= 3
                                  ? 'No HOBSE hotels matched this search.'
                                  : 'No room details available for this day.'}
                              </div>
                              <input
                                type="text"
                                placeholder="Search Hotel..."
                                data-hotel-search-pane={paneKey}
                                value={hotelSearchQuery}
                                onChange={(e) => {
                                  const query = e.target.value;
                                  setHotelSearchQuery(query);
                                  searchHobseHotels?.({ query, paneKey, row: hotel });
                                }}
                                className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg text-sm focus:outline-none focus:border-[#7c3aed]"
                              />
                            </div>
                          ) : (
                            <>
                              {/* Search Box + Sync Button */}
                              <div className="flex justify-between items-center mb-4 gap-3">
                                <div className="text-xs text-[#6c6380] whitespace-nowrap">
                                  {houseboatPreference === undefined
                                    ? `Showing ${displayMealPlanFilter || 'all meal plans'}`
                                    : 'Showing houseboats and hotels'}
                                </div>
                                <input
                                  type="text"
                                  placeholder="Search Hotel..."
                                  data-hotel-search-pane={paneKey}
                                  value={hotelSearchQuery}
                                  onChange={(e) => {
                                    const query = e.target.value;
                                    setHotelSearchQuery(query);
                                    if (!isOfflineCatalogue) searchHobseHotels?.({ query, paneKey, row: hotel });
                                  }}
                                  className="flex-1 px-3 py-2 border border-[#e5d9f2] rounded-lg text-sm focus:outline-none focus:border-[#7c3aed]"
                                />
                              </div>
                              
                              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:grid-cols-4">
                              {(() => {
                                const groupType = activeGroupType || 1;
                                // A displayed row is only a summary. Do not
                                // treat it as selected when there is no actual
                                // persisted or user selection for the stay.
                                // Use the exact selection already resolved for
                                // the table row above. Re-resolving this from
                                // selectedByGroup inside the card renderer can
                                // select a stale nested rate and make the card
                                // disagree with the header (for example,
                                // header=Deluxe while card=Suite).
                                // The selected hotel identity must still drive
                                // card ordering when its room/rate details are
                                // temporarily incomplete (the header may show
                                // "Not selected" while the hotel itself is
                                // already persisted). Requiring the full row
                                // to be selectable here caused another live
                                // card, such as STAAH, to appear first.
                                const hasPersistedHotelIdentity = Boolean(
                                  effectiveRowSelection && (
                                    String((effectiveRowSelection as any).hotelName || '').trim() ||
                                    Number((effectiveRowSelection as any).hotelId || (effectiveRowSelection as any).hotel_id || 0) > 0 ||
                                    String((effectiveRowSelection as any).hotelCode || (effectiveRowSelection as any).hotel_code || '').trim()
                                  ),
                                );
                                 const selectedForStay = hasPersistedHotelIdentity
                                   ? authoritativeSelectedStayHotel
                                   // The table row is itself the persisted/automatic
                                   // stay selection when no separate selection map is
                                   // available. Keeping that row as the fallback makes
                                   // the matching card selected instead of leaving it
                                   // later in the list with a Choose action.
                                   : String((selectedStayHotel as any).hotelName || '').trim()
                                     ? selectedStayHotel
                                     : undefined;
                                const selectedHotelId = Number((selectedForStay as any)?.hotelId || 0);
                                const selectedBookingCode = String((selectedForStay as any)?.bookingCode || '').trim();

                                const selectedOptionKey = selectedForStay ? getHotelOptionKey(selectedForStay) : '';
                                // Header values describe the persisted selected rate;
                                // they must not filter the recommendation-wide card list.
                                // Card-level room and meal controls remain scoped to each
                                // hotel's own options below.
                                // The expanded picker must browse the complete
                                // route/day inventory, not only the properties
                                // that survived card visibility de-duplication.
                                // `directSharedStayOptions` and
                                // `indexedStayOptions` are already normalized
                                // to this route/date for the row editor and
                                // include supplier rows such as AxisRooms
                                // results that may not have a recommendation
                                // card yet.
                                const getHotelProviderScope = (option: any): 'hobse' | 'supplier' => {
                                  const provider = String(
                                    option?.provider || option?.hotel_provider ||
                                    option?.providerDisplayName || '',
                                  ).trim().toLowerCase();
                                  return provider === 'hobse' || provider === 'hb' ? 'hobse' : 'supplier';
                                };
                                const pickerInventoryOptions = mergeHotelOptions(
                                  rowOptions,
                                  directSharedStayOptions,
                                  indexedStayOptions,
                                );
                                const visibleRoomDetails = isOfflineCatalogue
                                  ? offlineCatalogueOptions
                                  : mergeHotelOptions(pickerInventoryOptions, selectedForStay ? [selectedForStay] : []);

                                // The query is applied to the complete merged
                                // list. HOBSE results are additive, so the
                                // existing supplier inventory must be filtered
                                // by the same hotel-name query rather than
                                // remaining visible as an unfiltered block.
                                const filtered = filterHotelsBySearchQuery(
                                  visibleRoomDetails
                                    .filter((hotel) => !isPlaceholderHotel(hotel)),
                                  hotelSearchQuery,
                                );
                                // A zero-priced supplier option is not a selectable
                                // inventory result.  Filtering only at the button level
                                // left its hotel group visible with an unavailable card,
                                // and could also let the group fallback select that same
                                // zero-rate option.  Keep positively priced options visible
                                // even when they are unavailable for a separate reason so
                                // the card can explain the restriction to the user.
                                const pricedHotelCandidates = filtered.filter((hotel) =>
                                  getHotelDisplayAmount(hotel) > 0,
                                );

                        const groupRows = (currentHotelRows || []).filter(
  (candidate: any) =>
    Number(
      candidate?.groupType ||
      candidate?.group_type ||
      0
    ) === rowGroupType,
);

const normalizeCategory = (
  value: unknown,
): number | null => {
  if (/^budget$/i.test(String(value ?? '').trim())) {
    return 2;
  }

  const star = normalizeHotelStarCategory(value);

  return star === 1 ? 2 : star;
};

const firstCategory = (
  values: unknown[],
): number | undefined =>
  values
    .map(normalizeCategory)
    .find(
      (value): value is number =>
        value !== null &&
        [2, 3, 4, 5].includes(value),
    );

// Prefer the requested category over any selected fallback hotel.
const groupCategory = firstCategory([
  (selectedForStay as any)?.requestedCategory,
  selectedPriceSnapshot.requestedCategory,
  (hotel as any)?.requestedCategory,

  ...groupRows.map(
    (candidate: any) => candidate?.requestedCategory,
  ),

  (selectedForStay as any)?.selectedCategory,
  (hotel as any)?.selectedCategory,

  ...groupRows.map(
    (candidate: any) => candidate?.selectedCategory,
  ),

  formatHotelCategoryLabel(
    selectedForStay as any,
    normalizeHotelStarCategory,
  ),

  ...groupRows.map(
    (candidate: any) => candidate?.category,
  ),
]) ?? 2;

const categoryPriority = (
  category: unknown,
): number => {
  const normalized = normalizeCategory(category) ?? 0;

  const order = groupCategory === 5
    ? [5, 4, 3, 2]
    : groupCategory === 4
      ? [4, 5, 3, 2]
      : groupCategory === 3
        ? [3, 4, 5, 2]
        : [2, 3, 4, 5];

  const index = order.indexOf(normalized);

  return index >= 0 ? index : order.length;
};
                                // Category priority is a presentation rule for the
                                // active recommendation group. Keep the selected
                                // manual/automatic property first within that group.
                                const sorted = [...pricedHotelCandidates].sort((a, b) => {
                                  const aIsOffline = String(a.provider || '').trim().toLowerCase() === 'offline';
                                  const bIsOffline = String(b.provider || '').trim().toLowerCase() === 'offline';
                                  const selectedHotelName = normalizeHotelDisplayName(
                                    String((selectedForStay as any)?.hotelName || ''),
                                  ).trim().toLowerCase();
                                  const selectedCardIdentity = selectedForStay
                                    ? getHotelCardGroupingIdentity(selectedForStay as any)
                                    : '';
                                  const isSelectedCard = (candidate: any): boolean => {
                                    const candidateCardIdentity = getHotelCardGroupingIdentity(candidate);
                                    if (candidateCardIdentity && selectedCardIdentity) {
                                      return candidateCardIdentity === selectedCardIdentity;
                                    }
                                    return getSelectedHotelMatch(candidate, selectedForStay) ||
                                      Boolean(selectedForStay && isSameHotelIdentity(candidate, selectedForStay)) ||
                                      Boolean(
                                        selectedHotelName &&
                                        normalizeHotelDisplayName(String(candidate?.hotelName || '')).trim().toLowerCase() === selectedHotelName,
                                      );
                                  };
                                  const aSelected = isSelectedCard(a);
                                  const bSelected = isSelectedCard(b);
                                  if (aSelected !== bSelected) return aSelected ? -1 : 1;
                                  if (aIsOffline !== bIsOffline) return aIsOffline ? 1 : -1;
                                  const categoryDifference = categoryPriority(
                                    (a as any).category ?? (a as any).hotelCategory ?? (a as any).rating,
                                  ) - categoryPriority(
                                    (b as any).category ?? (b as any).hotelCategory ?? (b as any).rating,
                                  );
                                  if (categoryDifference !== 0) return categoryDifference;
                                  const amountDifference = getHotelDisplayAmount(a) - getHotelDisplayAmount(b);
                                  return amountDifference || getHotelOptionKey(a).localeCompare(getHotelOptionKey(b));
                                });

                                // Hide offline duplicates when the same property has a live result.
                                // Keep a selected offline option visible so an existing choice is never lost.
                                const getHotelPropertyIdentityKey = (h: any) => {
                                   const hotelName = normalizeHotelDisplayName(h.hotelName)
                                     .toLowerCase()
                                     .replace(/[^a-z0-9]+/g, '');
                                  if (hotelName) return `name:${hotelName}`;

                                  const canonicalId = String(
                                    h.canonicalHotelId || h.hotelId || h.hotelCode || '',
                                  ).trim().toLowerCase();
                                  return canonicalId ? `id:${canonicalId}` : '';
                                };

                                const livePropertyKeys = new Set(
                                  sorted
                                    .filter((hotel) => String(hotel.provider || '').trim().toLowerCase() !== 'offline')
                                    .map(getHotelPropertyIdentityKey)
                                    .filter(Boolean),
                                );

                                const filteredDuplicateOfflineHotels = sorted.filter((hotel) => {
                                  const isOffline = String(hotel.provider || '').trim().toLowerCase() === 'offline';
                                  if (!isOffline) return true;

                                  const propertyKey = getHotelPropertyIdentityKey(hotel);
                                   const isSelectedOffline = getSelectedHotelMatch(hotel, selectedForStay);
                                  return !propertyKey || !livePropertyKeys.has(propertyKey) || isSelectedOffline;
                                });

                                // Group by hotel identity while keeping card state isolated by
                                // recommendation group and logical stay.
                                const getHotelIdentityKey = (h: any) => {
                                  const groupType = Number(activeGroupType || h.groupType || 1);
                                  // The pane is a property picker, not a rate-row
                                  // list. VSR may return the same displayed hotel
                                  // with inconsistent supplier/internal ids across
                                  // room rates. Collapse that property before the
                                  // card map is built so one hotel cannot render
                                  // once per rate row.
                                  const displayPropertyName = normalizeHotelDisplayName(String(h.hotelName || ''))
                                    .trim()
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]+/g, '');
                                  const propertyIdentity = displayPropertyName
                                    ? `name:${displayPropertyName}`
                                    : getHotelCardGroupingIdentity(h) ||
                                    `unresolved:${getHotelOptionKey(h)}`;
                                  return `${getHotelProviderScope(h)}|${groupType}|${rowKey}|${propertyIdentity}`;
                                };

                                const hotelGroups = new Map<string, HotelRoomDetail[]>();
                                filteredDuplicateOfflineHotels.forEach((h) => {
                                  const identKey = getHotelIdentityKey(h);
                                  if (!hotelGroups.has(identKey)) hotelGroups.set(identKey, []);
                                  hotelGroups.get(identKey)!.push(h);
                                });

                                const sortOptionsByPrice = (options: HotelRoomDetail[]) =>
                                  [...options].sort((a, b) => {
                                    const priceA = getHotelDisplayAmount(a);
                                    const priceB = getHotelDisplayAmount(b);
                                    if (priceA !== priceB) return priceA - priceB;
                                    return getHotelOptionKey(a).localeCompare(getHotelOptionKey(b));
                                  });

                                const filterOptions = (
                                  options: HotelRoomDetail[],
                                  preferredRoomType?: string,
                                  preferredMealPlan?: string,
                                ) => {
                                  const normalizedRoomType = String(preferredRoomType || '').trim().toLowerCase();
                                  const normalizedMealPlan = normalizeMealPlanLabel(preferredMealPlan).trim().toLowerCase();

                                  const filteredByRoomType = normalizedRoomType
                                    ? options.filter((option) =>
                                        String(option.roomTypeName || option.roomType || '').trim().toLowerCase() === normalizedRoomType,
                                      )
                                    : options;

                                  const filteredByMealPlan = normalizedMealPlan
                                    ? filteredByRoomType.filter((option) => {
                                        const optionMealPlans = getSelectableMealPlanCodes(option as Record<string, unknown>)
                                          .map((value) => normalizeMealPlanLabel(value).trim().toLowerCase());
                                        const explicitMealPlan = normalizeMealPlanLabel(option.mealPlan).trim().toLowerCase();
                                        return optionMealPlans.includes(normalizedMealPlan) || explicitMealPlan === normalizedMealPlan;
                                      })
                                    : filteredByRoomType;

                                  return {
                                    filteredByRoomType,
                                    filteredByMealPlan,
                                  };
                                };

                                const findBestOption = (
                                  options: HotelRoomDetail[],
                                  preferredRoomType?: string,
                                  preferredMealPlan?: string,

                                ) => {
                                  const { filteredByRoomType, filteredByMealPlan } = filterOptions(
                                    options,
                                    preferredRoomType,
                                    preferredMealPlan,
                                  );

                                  const candidatePool = filteredByMealPlan.length > 0
                                    ? filteredByMealPlan
                                    : filteredByRoomType.length > 0
                                    ? filteredByRoomType
                                    : options;

                                  const selectablePool = candidatePool.filter((option) => isSelectableHotel(option));
                                  const pool = selectablePool.length > 0 ? selectablePool : candidatePool;

                                  return sortOptionsByPrice(pool)[0];
                                };

                                const findExactOption = (
                                  options: HotelRoomDetail[],
                                  preferredRoomType?: string,
                                  preferredMealPlan?: string,
                                ) => {
                                  const { filteredByMealPlan } = filterOptions(
                                    options,
                                    preferredRoomType,
                                    preferredMealPlan,
                                  );

                                  const selectableOptions = filteredByMealPlan.filter(
                                    (option) => isSelectableHotel(option),
                                  );
                                  const candidatePool = selectableOptions.length > 0
                                    ? selectableOptions
                                    : filteredByMealPlan;

                                  return sortOptionsByPrice(candidatePool)[0];
                                };

                                const getPreviousSelectedHotelForStay = (hotel: any): ItineraryHotelRow | null => {
                                  const currentRouteId = toNumber(
                                    hotel?.itineraryRouteId ||
                                      hotel?.routeId ||
                                      getExpandedRouteId(),
                                    0,
                                  );

                                  const currentDate = String(
                                    hotel?.date ||
                                      hotel?.checkInDate ||
                                      '',
                                  ).trim();

                                  return currentHotelRows
                                    .filter((row: any) => {
                                      const rowRouteId = toNumber(row.itineraryRouteId || row.routeId, 0);
                                      const rowDate = String(row.date || row.checkInDate || '').trim();

                                      if (!rowRouteId || rowRouteId === currentRouteId) {
                                        return false;
                                      }

                                      if (currentDate && rowDate && rowDate >= currentDate) {
                                        return false;
                                      }

                                      return isSelectableHotel(row);
                                    })
                                    .sort((a: any, b: any) => getStaySortValue(b).localeCompare(getStaySortValue(a)))[0] || null;
                                };

                                // One card per hotel. A persisted selection is the default, but an
                                // explicit room/meal choice made in the card must win until the
                                // user clicks Update. Otherwise the select visually changes and
                                // the next render silently switches back to the persisted option.
                                const deduped = Array.from(hotelGroups.entries()).map(([identKey, options]) => {
                                  const persistedCardOption = selectedForStay &&
                                    isSameHotelCardIdentity(options[0], selectedForStay) &&
                                    !options.some((option) => getHotelOptionKey(option) === getHotelOptionKey(selectedForStay as any))
                                    ? selectedForStay as HotelRoomDetail
                                    : undefined;
                              const cardPropertyAnchor = options[0];

const matchingRefreshedOptions = (refreshedOptionsByStay[rowKey] || [])
  .filter((option) =>
    isSameHotelIdentity(option, cardPropertyAnchor) ||
    (
      String(option.provider || "").trim().toLowerCase() ===
        String(cardPropertyAnchor.provider || "").trim().toLowerCase() &&
      normalizeHotelDisplayName(String(option.hotelName || ""))
        .trim().toLowerCase() ===
      normalizeHotelDisplayName(String(cardPropertyAnchor.hotelName || ""))
        .trim().toLowerCase()
    )
  );

const cardProvider = String(
  (cardPropertyAnchor as any).provider || "",
).trim().toLowerCase();

const cardSupplierCode = String(
  (cardPropertyAnchor as any).providerHotelCode ||
  (cardPropertyAnchor as any).hotelCode ||
  "",
).trim();

const belongsToCardProperty = (option: HotelRoomDetail): boolean => {
  // The visual property group can also contain offline catalog rates. AX room
  // controls must expose only rates belonging to this supplier property.
  if (cardProvider === "axisrooms" || cardProvider === "ax" || cardProvider === "offline") {
    return isSameHotelIdentity(option, cardPropertyAnchor);
  }
  if (cardProvider !== "tbo" && cardProvider !== "vsr") {
    return true;
  }

  const optionProvider = String(
    (option as any).provider || "",
  ).trim().toLowerCase();

  if (
    optionProvider &&
    optionProvider !== "tbo" &&
    optionProvider !== "vsr"
  ) {
    return false;
  }

  const optionCode = getVerifiedTboRatePropertyCode(option);

  return Boolean(
    cardSupplierCode &&
    optionCode &&
    cardSupplierCode === optionCode
  );
};

const savedCardOption = selectedForStay &&
  (isVsrHotel(selectedForStay) || (hasPersistedHotelIdentity && isMixedAxisRoomsSelection(selectedForStay))) &&
  isSameHotelCardIdentity(cardPropertyAnchor, selectedForStay) &&
  belongsToCardProperty(selectedForStay as HotelRoomDetail)
  ? selectedForStay as HotelRoomDetail
  : undefined;

const { cardOptions, selectedOption: savedOptionMatch } = mergeHotelCardOptions(
  savedCardOption,
  options.filter(belongsToCardProperty),
  matchingRefreshedOptions.filter(belongsToCardProperty),
  persistedCardOption && belongsToCardProperty(persistedCardOption)
    ? [persistedCardOption]
    : [],
);
                                  const manualKey = selectedRoomTypeByHotel[identKey];
                                  const manualMealPlan = normalizeMealPlanLabel(selectedMealPlanByHotel[identKey] || '').trim().toLowerCase();

                                const selectedOption = savedOptionMatch ?? (selectedForStay
                                  ? cardOptions.find((option) => isSameHotelRateIdentity(option, selectedForStay))
                                  : undefined);

                                  const manualOption =
                                    manualKey
                                      ? cardOptions.find((o) => getHotelOptionKey(o) === manualKey)
                                      : undefined;

                                  const manualMealOption = manualMealPlan
                                    ? cardOptions.find((option) =>
                                        getSelectableMealPlanCodes(option as Record<string, unknown>)
                                          .some((value) => normalizeMealPlanLabel(value).trim().toLowerCase() === manualMealPlan),
                                      )
                                    : undefined;

                                  const previousSelectedHotelForThisCard = getPreviousSelectedHotelForStay(cardOptions[0]);

                                  const fairSelectableOption = previousSelectedHotelForThisCard
                                    ? cardOptions.find((option) =>
                                        isSelectableHotel(option) &&
                                        isSameHotelCardIdentity(option, previousSelectedHotelForThisCard) &&
                                        isSameRoomMealIdentity(option, previousSelectedHotelForThisCard))
                                    : undefined;

                                 const preserveCardPropertyIdentity = (
  option?: HotelRoomDetail,
): HotelRoomDetail | undefined => {
  if (!option) return option;

  const supplierCode = (value: HotelRoomDetail): string => {
    if (String(value.provider || '').trim().toLowerCase() === 'axisrooms') {
      return getHotelSupplierPropertyCode(value);
    }
    if (cardProvider === 'tbo' || cardProvider === 'vsr') {
      return getVerifiedTboRatePropertyCode(value);
    }
    return getTboSupplierCodeFromRate(value) || String(
      (value as any).providerHotelCode ||
      (value as any).hotelCode ||
      "",
    ).trim();
  };

  const cardCode = supplierCode(cardPropertyAnchor);
  const optionCode = supplierCode(option);

  const propertyMismatch = cardProvider === 'offline'
    ? !isSameHotelPropertyIdentity(cardPropertyAnchor, option)
    : (cardProvider === 'axisrooms' && !isSameHotelIdentity(cardPropertyAnchor, option)) ||
      Boolean(cardCode && optionCode && cardCode !== optionCode);
  if (propertyMismatch) {
    console.error("[HotelCard] Cross-hotel rate rejected", {
      cardHotel: cardPropertyAnchor.hotelName,
      cardCode,
      optionHotel: option.hotelName,
      optionCode,
    });

    return undefined;
  }

  return {
    ...option,
    provider:
      (cardPropertyAnchor as any).provider || option.provider,
    providerHotelCode:
      (cardPropertyAnchor as any).providerHotelCode ||
      (cardPropertyAnchor as any).hotelCode ||
      (option as any).providerHotelCode,
    hotelCode:
      (cardPropertyAnchor as any).hotelCode ||
      (option as any).hotelCode,
    canonicalHotelId:
      (cardPropertyAnchor as any).canonicalHotelId ??
      (option as any).canonicalHotelId,
    hotelId:
      (cardPropertyAnchor as any).hotelId ??
      (option as any).hotelId,
    hotelName:
      (cardPropertyAnchor as any).hotelName || option.hotelName,
  } as HotelRoomDetail;
};
                                  const active = preserveCardPropertyIdentity(
                                    manualOption ||
                                    manualMealOption ||
                                    selectedOption ||
                                    fairSelectableOption ||
                                    findBestOption(cardOptions, undefined, requestedMealPlan) ||
                                    cardOptions[0],
                                  );
                                  // The selected API rate is authoritative for
                                  // price, room, meal plan, and booking identity.
                                  // Never overwrite it with a display-only meal
                                  // label from rate conditions.
                                  return { identKey, active, options: cardOptions, selectedOption };
                                });

                                // Final render guard: supplier/internal identity
                                // fields are not reliable enough to define a
                                // visual property card. If separate groups still
                                // resolve to the same displayed hotel for this
                                // stay, merge them before rendering. Their room
                                // and rate rows remain available in one card.
                                const dedupedByDisplayProperty = new Map<string, {
                                  identKey: string;
                                  active: HotelRoomDetail;
                                  options: HotelRoomDetail[];
                                  selectedOption?: HotelRoomDetail;
                                }>();
                            deduped.forEach((card) => {
  // A rejected cross-hotel rate may leave this card
  // without an active option. Do not render it.
  if (!card.active) return;

  const displayPropertyKey = normalizeHotelDisplayName(
    String(card.active.hotelName || '')
  )
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
                                  const mergeKey = displayPropertyKey
                                    ? `${getHotelProviderScope(card.active)}|name:${displayPropertyKey}`
                                    : card.identKey;
                                  const existing = dedupedByDisplayProperty.get(mergeKey);
                                  if (!existing) {
                                    dedupedByDisplayProperty.set(mergeKey, card);
                                    return;
                                  }
                                  const mergedOptions = mergeHotelOptions(existing.options, card.options);
                                  const selectedOption = existing.selectedOption || card.selectedOption;
                                  const active = selectedOption || existing.active || card.active;
                                  dedupedByDisplayProperty.set(mergeKey, {
                                    ...existing,
                                    active,
                                    options: mergedOptions,
                                    selectedOption,
                                  });
                                });
                                const finalDeduped = Array.from(dedupedByDisplayProperty.values());
                                const cappedVsrCards = capVsrHotelCards(
                                  finalDeduped,
                                  vsrHotelCardLimit,
                                  (card) => ({
                                    ...card.active,
                                    rateOptions: card.options,
                                  }),
                                  (card) => {
                                    const hotel = {
                                      ...card.active,
                                      rateOptions: card.options,
                                    } as HotelRoomDetail;
                                    const selectedHotelName = normalizeHotelDisplayName(
                                      String((selectedForStay as any)?.hotelName || ''),
                                    ).trim().toLowerCase();
                                    const hotelCardIdentity = getHotelCardGroupingIdentity(hotel);
                                    const selectedCardIdentity = selectedForStay
                                      ? getHotelCardGroupingIdentity(selectedForStay as any)
                                      : '';
                                    if (hotelCardIdentity && selectedCardIdentity) {
                                      return hotelCardIdentity === selectedCardIdentity;
                                    }
                                    return Boolean(selectedForStay && (
                                      getSelectedHotelMatch(hotel, selectedForStay) ||
                                      isSameHotelIdentity(hotel, selectedForStay) ||
                                      Boolean(
                                        selectedHotelName &&
                                        normalizeHotelDisplayName(String(hotel.hotelName || '')).trim().toLowerCase() === selectedHotelName,
                                      )
                                    ));
                                  },
                                );
                                const hasHotelSearch = hotelSearchQuery.trim().length > 0;
                                // The parent owns the authoritative loaded page. Derive the
                                // render window from it as well as the local optimistic state,
                                // because pagination can rerender this table while the local
                                // state is still being reconciled.
                                const loadedPage = Number(
                                  routePagination?.[`${rowGroupType}-${rowRouteId}`]?.page || 1,
                                );
                                const effectiveHotelCardLimit = Math.max(
                                  hotelCardLimit,
                                  getHotelCardLimitForPage(loadedPage, HOTEL_CARD_BATCH_SIZE),
                                );
                            // Category is the final display priority, before pagination.
// Keep the existing supplier/price order within each category.
const categoryOrderedCards =
  isOfflineCatalogue || houseboatPreference === true
    ? cappedVsrCards
    : [...cappedVsrCards].sort(
        (a, b) =>
          categoryPriority(
            formatHotelCategoryLabel(
              a.active as any,
              normalizeHotelStarCategory,
            ),
          ) -
          categoryPriority(
            formatHotelCategoryLabel(
              b.active as any,
              normalizeHotelStarCategory,
            ),
          ),
      );

const visibleHotelCards =
  hasHotelSearch || isOfflineCatalogue
    ? categoryOrderedCards
    : categoryOrderedCards.slice(
        0,
        effectiveHotelCardLimit,
      );
                                const roomOptionsScope = JSON.stringify([
                                  contextQuoteId, contextSearchRunId, selectionResetKey, rowRouteId, rowGroupType, routeDate,
                                ]);
                                const visibleVsrHotelCodes = context.isActiveView !== false &&
                                  contextQuoteId && rowRouteId > 0 && effectiveRooms === 1 &&
                                  !readOnly && !isExpiredItinerary && !isOfflineCatalogue
                                  ? Array.from(new Set(visibleHotelCards
                                      .filter(({ active }) => isVsrHotel(active) && isSelectableHotel(active))
                                      .map(({ active }) => getVerifiedTboRatePropertyCode(active))
                                      .filter(code => /^\d{1,15}$/.test(code)))).sort().join(',')
                                  : '';
                                const preferredTypeAvailable = pricedHotelCandidates.some(option =>
                                  (option.houseboatOnly === true || option.isHouseboat === true) === houseboatPreference &&
                                  (isSelectableHotel(option) || Boolean(getVerifiedTboSupplierOffer(option, effectiveRooms))));
                                return (<>
                                  <LoadVsrCardRooms
                                    scope={roomOptionsScope}
                                    routeId={rowRouteId}
                                    groupType={rowGroupType}
                                    codes={visibleVsrHotelCodes}
                                    load={loadVsrCardRooms}
                                  />
                                  {houseboatPreference !== undefined && !isOfflineCatalogue && !hasHotelSearch &&
                                    !preferredTypeAvailable && (
                                      <p className="col-span-full text-sm text-amber-800" role="status">
                                        {houseboatPreference ? 'No houseboat rate covers this stay.' : 'No regular hotel rate covers this stay.'}
                                        {' Choose from the available options below.'}
                                      </p>
                                    )}
                                  {isOfflineCatalogue && visibleHotelCards.length === 0 && (
                                    <p className="col-span-full py-4 text-center" role="status">No offline hotels match this search.</p>
                                  )}
                                  {visibleHotelCards.map(({ identKey, active: hotel, options: originalRoomOptions, selectedOption }) => {
                                const backgroundRoomOptions = isVsrHotel(hotel)
                                  ? vsrRoomOptions[roomOptionsScope]?.[getVerifiedTboRatePropertyCode(hotel)]
                                  : undefined;
                                // Add live options after the property card and its default rate are chosen.
                                const roomTypeOptions = backgroundRoomOptions?.length
                                  ? mergeHotelOptions(originalRoomOptions, backgroundRoomOptions)
                                  : originalRoomOptions;
                                const roomKey = `hotel-${identKey}`;
                                const galleryImages = getHotelGalleryImages(hotel, roomTypeOptions);
                                // A rate identity is not a property identity. VSR can
                                // reuse the same room/meal/rate references across
                                // different hotel cards, so establish the property
                                // boundary before comparing the selected rate.
                                const hotelCardIdentity = getHotelCardGroupingIdentity(hotel);
                                const selectedCardIdentity = selectedForStay
                                  ? getHotelCardGroupingIdentity(selectedForStay as any)
                                  : '';
                                // A shared supplier hotel code is not enough to
                                // identify a displayed property: VSR can return
                                // different hotel cards with the same code. When
                                // both cards have the provider/name grouping key,
                                // that boundary is authoritative. Keep the legacy
                                // identity matcher only for incomplete rows that
                                // do not have enough grouping data.
                                const selectedPropertyMatches = Boolean(selectedForStay) && (
                                  hotelCardIdentity && selectedCardIdentity
                                    ? hotelCardIdentity === selectedCardIdentity
                                    : getSelectedHotelMatch(hotel, selectedForStay as any)
                                );
                                const hasExactSelectedOption = selectedOptionKey !== '' &&
                                  selectedPropertyMatches &&
                                  originalRoomOptions.some((option) => isSameHotelSelectionIdentity(option, selectedForStay as any));
                                const activeOptionKey = getHotelOptionKey(hotel);
                                const persistedOptionKey = selectedOptionKey ||
                                  (selectedForStay ? getHotelOptionKey(selectedForStay as any) : '');
                                 const selectedHasRateIdentity = Boolean(
                                   selectedForStay && (
                                     getHotelRoomTypeValue(selectedForStay as Record<string, unknown>) ||
                                     getHotelMealPlanValue(selectedForStay as Record<string, unknown>)
                                   ),
                                 );
                                const isSelected = Boolean(selectedForStay && selectedPropertyMatches) && (hasExactSelectedOption
                                     ? Boolean(selectedOption && isSameHotelSelectionIdentity(hotel, selectedForStay as any))
                                     : persistedOptionKey && selectedHasRateIdentity
                                     // When a saved room/meal/rate identity is
                                     // present, property-level matching is not
                                     // enough. A restricted or mismatched rate
                                     // must not inherit Selected merely because
                                     // its hotel name is the same.
                                     ? Boolean(selectedOption && isSameHotelSelectionIdentity(hotel, selectedForStay as any))
                                     : Boolean(selectedForStay && getHotelCardGroupingIdentity(hotel) &&
                                       getHotelCardGroupingIdentity(hotel) === getHotelCardGroupingIdentity(selectedForStay)));
                                const isSameSelectedHotel = Boolean(
                                   selectedForStay && isSameHotelCardIdentity(hotel, selectedForStay),
                                );
                                const hasTemporaryRateUpdate = Boolean(
                                  selectedRoomTypeByHotel[identKey] || selectedMealPlanByHotel[identKey],
                                );
                                const isUpdatingThisCard = Boolean(
                                  isUpdatingHotel &&
                                  pendingHotelAction?.room &&
                                  getHotelOptionKey(pendingHotelAction.room) === getHotelOptionKey(hotel),
                                );
                                const cardAvailabilitySource = (hotel as any)?.hotelStayCompleteStayBookable !== undefined
                                  ? hotel as any
                                  : hotel;
                                const availableDates = Array.isArray(cardAvailabilitySource?.hotelStayAvailableDates)
                                  ? cardAvailabilitySource.hotelStayAvailableDates.map(String)
                                  : Array.isArray((hotel as any)?.availableDates)
                                  ? (hotel as any).availableDates.map(String)
                                  : [];
                                const unavailableDates = Array.isArray(cardAvailabilitySource?.hotelStayUnavailableDates)
                                  ? cardAvailabilitySource.hotelStayUnavailableDates.map(String)
                                  : Array.isArray((hotel as any)?.unavailableDates)
                                  ? (hotel as any).unavailableDates.map(String)
                                  : [];
                                const actionMessage = String((cardAvailabilitySource?.hotelStayAvailabilityMessage ?? (hotel as any)?.availabilityMessage) || '').trim();
                                const availabilityStatus = String((cardAvailabilitySource?.hotelStayAvailabilityStatus ?? (hotel as any)?.availabilityStatus) || '').trim().toUpperCase();
                                const requiresHotelApproval = String(hotel.provider || '').trim().toLowerCase() === 'offline' ||
                                  availabilityStatus === 'OFFLINE_APPROVAL_REQUIRED' ||
                                  hotel.bookingMode === 'MANUAL_APPROVAL' || hotel.requiresHotelApproval === true;
                                const hasStructuredAvailability = availableDates.length > 0 || unavailableDates.length > 0;
                                // Structured dates are authoritative. A stale
                                // legacy message must not turn a complete
                                // stay into NOT AVAILABLE when every requested
                                // date is explicitly available.
                                const hasPartialStayMessage = !hasStructuredAvailability &&
                                  /available on\b[\s\S]*not available on\b/i.test(actionMessage);
                                const hasDateAvailabilityRestriction = unavailableDates.length > 0 ||
                                  (!hasStructuredAvailability && (
                                    availabilityStatus === 'NOT_BOOKABLE' ||
                                    availabilityStatus === 'NO_AVAILABILITY'
                                  )) ||
                                  hasPartialStayMessage;
                                const completeStayBookable = cardAvailabilitySource?.hotelStayCompleteStayBookable !== undefined
                                  ? cardAvailabilitySource.hotelStayCompleteStayBookable === true
                                  : (hotel as any)?.completeStayBookable !== false &&
                                  !hasDateAvailabilityRestriction;
                                const hasConfiguredSupplementRate = (...values: unknown[]): boolean =>
                                  values.some((value) => Number.isFinite(Number(value)) && Number(value) > 0);
                                // Supplier rate fields can be present on the
                                // concrete room option rather than the hotel
                                // wrapper. Validate the option that the card
                                // will actually submit, otherwise a valid card
                                // is incorrectly rendered as unavailable and
                                // an invalid card reaches the API and returns
                                // 400.
                                const activeRoomType = String(
                                  getHotelRoomTypeValue(hotel as Record<string, unknown>) || '',
                                ).trim().toLowerCase();
                                const activeMealPlan = normalizeMealPlanLabel(
                                  getHotelMealPlanValue(hotel as Record<string, unknown>) || requestedMealPlan || '',
                                ).trim().toLowerCase();
                                // The selected row returned by select-intent can
                                // be a lightweight authoritative row and may
                                // not repeat the supplement columns.  The
                                // pane already contains the authoritative
                                // room/rate option for the same hotel, room and
                                // meal plan; use it to validate supplements
                                // after hydration as well as before selection.
                                const matchingCardRateSources = roomTypeOptions.filter((option) => {
                                  const optionRoomType = String(
                                    getHotelRoomTypeValue(option as Record<string, unknown>) || '',
                                  ).trim().toLowerCase();
                                  const optionMealPlan = normalizeMealPlanLabel(
                                    getHotelMealPlanValue(option as Record<string, unknown>) || '',
                                  ).trim().toLowerCase();
                                  return (!activeRoomType || optionRoomType === activeRoomType) &&
                                    (!activeMealPlan || !optionMealPlan || optionMealPlan === activeMealPlan);
                                });
                                const cardRateSources = [
                                  selectedOption,
                                  hotel,
                                  ...matchingCardRateSources,
                                ].filter(Boolean) as any[];
                                const isVsrCard = isVsrHotel(hotel) || Boolean(selectedOption && isVsrHotel(selectedOption));
                                const usesAuthoritativeOccupancyRate =
                                  usesAuthoritativeOccupancyPricing(hotel) ||
                                  Boolean(selectedOption && usesAuthoritativeOccupancyPricing(selectedOption));
                                const supplementAvailabilityReasons: string[] = [];
                                if (!usesAuthoritativeOccupancyRate && Number(contextExtraBedCount) > 0 && !hasConfiguredSupplementRate(
                                  ...cardRateSources.flatMap((source) => [source.extraBedRate, source.extra_bed_rate]),
                                )) {
                                  supplementAvailabilityReasons.push('Extra bed not available');
                                }
                                if (!usesAuthoritativeOccupancyRate && Number(contextChildWithBedCount) > 0 && !hasConfiguredSupplementRate(
                                  ...cardRateSources.flatMap((source) => [source.childWithBedRate, source.child_with_bed_rate]),
                                )) {
                                  supplementAvailabilityReasons.push('Child with bed not available');
                                }
                                if (!usesAuthoritativeOccupancyRate && Number(contextChildWithoutBedCount) > 0 && !hasConfiguredSupplementRate(
                                  ...cardRateSources.flatMap((source) => [source.childWithoutBedRate, source.child_without_bed_rate]),
                                )) {
                                  supplementAvailabilityReasons.push('Child without bed not available');
                                }
                                const supplementAvailabilityMessage = supplementAvailabilityReasons.join('; ');
                                const hasSupplementAvailabilityRestriction = supplementAvailabilityReasons.length > 0;
                                 const intentUnavailable = intentUnavailableByCard[getIntentUnavailableCardKey(hotel, rowRouteId)];
                                 const hasAvailabilityRestriction = !completeStayBookable || hasSupplementAvailabilityRestriction || Boolean(intentUnavailable);
                                const batchSource = !intentUnavailable && effectiveRooms > 6 &&
                                  ['tbo', 'vsr'].includes(String(hotel.provider || '').toLowerCase())
                                  ? [hotel, ...(refreshedOptionsByStay[rowKey] || []), ...roomTypeOptions].find(option =>
                                    isVsrHotel(option) &&
                                    String(option.providerHotelCode || option.hotelCode || '').trim() ===
                                      String(hotel.providerHotelCode || hotel.hotelCode || '').trim() &&
                                    String(option.roomType || '').trim().toLowerCase() === String(hotel.roomType || '').trim().toLowerCase() &&
                                    getVerifiedTboSupplierOffer(option, effectiveRooms),
                                  )
                                  : undefined;
                                const batchOffer = batchSource ? getVerifiedTboSupplierOffer(batchSource, effectiveRooms) : null;
                                const batchMealPlans = batchSource?.batchMealPlanQuotes || [];
                                const isHouseboatBatch = batchSource?.houseboatOnly === true;
                                const preferredBatchMeal = isHouseboatBatch ? 'AP' : normalizeMealPlanLabel(
                                  selectedMealPlanByHotel[identKey] || (isSameSelectedHotel ? selectedForStay?.mealPlan : mealPlanCode) || '',
                                ).toUpperCase();
                                const batchMealQuote = batchMealPlans.find(quote => quote.mealPlan === preferredBatchMeal) ||
                                  batchMealPlans.find(quote => quote.mealPlan === (batchOffer?.needsBreakfastSupplement ? 'CP' : batchOffer?.mealPlan.toUpperCase()));
                                const canChooseBatchOffer = Boolean(batchOffer && batchStay && !readOnly &&
                                  !isExpiredItinerary && !isConfirmedHold && context.onChooseTboBatchOffer &&
                                  (!batchOffer.needsBreakfastSupplement || batchMealQuote) &&
                                  (!isHouseboatBatch || batchMealQuote?.mealPlan === 'AP'));
                                const batchSupplierQuote = batchMealQuote || batchSource?.batchSupplierQuote;
                                const batchMealPlan = batchMealQuote?.mealPlan || batchOffer?.mealPlan.toUpperCase();
                                const batchRateDisplay = batchSupplierQuote && Number.isFinite(batchSupplierQuote.amount) &&
                                  batchSupplierQuote.amount > 0 && /^[A-Z]{3}$/i.test(batchSupplierQuote.currency)
                                  ? new Intl.NumberFormat('en-IN', {
                                      style: 'currency', currency: batchSupplierQuote.currency,
                                    }).format(batchSupplierQuote.amount)
                                  : null;
                                const isUpdatingBatchCard = pendingBatchCard === identKey;
                                const cardAvailabilityIsComplete = cardAvailabilitySource?.hotelStayCompleteStayBookable === true;
                                const cardAvailabilityStatus = String(cardAvailabilitySource?.hotelStayAvailabilityStatus ?? (hotel as any)?.availabilityStatus ?? '').trim().toUpperCase();
                                const cardSelectableHotel = {
                                  ...(hotel as any),
                                  completeStayBookable: cardAvailabilitySource?.hotelStayCompleteStayBookable ?? (hotel as any)?.completeStayBookable,
                                  // A strict nested option may still be marked
                                  // unavailable while the hotel-level
                                  // property has complete coverage.  HOTEL
                                  // selection is intentionally allowed to use
                                  // another room on another night, so do not
                                  // let that nested status disable the card.
                                  availabilityStatus: cardAvailabilityIsComplete &&
                                    ['NOT_BOOKABLE', 'NO_AVAILABILITY', 'UNAVAILABLE', 'RESTRICTED', 'STALE', 'UNKNOWN'].includes(cardAvailabilityStatus)
                                    ? 'AVAILABLE'
                                    : (cardAvailabilitySource?.hotelStayAvailabilityStatus ?? (hotel as any)?.availabilityStatus),
                                  availabilityMessage: cardAvailabilitySource?.hotelStayAvailabilityMessage ?? (hotel as any)?.availabilityMessage,
                                  isSelectable: cardAvailabilitySource?.hotelStayIsSelectable ?? (hotel as any)?.isSelectable,
                                };
                                const isSelectable = canChooseBatchOffer ||
                                  (!context.isDraftTboGroup && isSelectableHotel(cardSelectableHotel as any) && !hasAvailabilityRestriction);
                                // A persisted selection does not override the
                                // current card's availability. If the current
                                // supplier has no required supplement rate,
                                // render it as unavailable even when an older
                                // selection still points at this hotel.
                                const previousSelectedHotelForCard = getPreviousSelectedHotelForStay(hotel);
                                const roomMealMismatchMessage = getAutoSkipRoomMealMismatchMessage(
                                  hotel,
                                  selectedForStay,
                                  previousSelectedHotelForCard,
                                );
                                // A complete multi-night availability result
                                // remains selected even when the room/meal
                                // differs from the previous night's option.
                                // That difference is only a continuity note,
                                // not an availability restriction.
                                 // The persisted row remains selected while a
                                 // dropdown change is only being previewed. The
                                 // draft must take precedence so the user can
                                 // explicitly apply the new room/meal rate.
                                 const isPendingRateUpdate = Boolean(
                                   selectedForStay && isSameSelectedHotel && hasTemporaryRateUpdate,
                                 );
                                 // A card update must preserve the property when
                                 // only its room or meal dropdown changed. The
                                 // HOTEL intent is reserved for choosing a
                                 // different property card; using it here lets
                                 // the backend resolve another hotel.
                                 const cardSelectionIntent = selectedMealPlanByHotel[identKey]
                                   ? 'MEAL_PLAN'
                                   : selectedRoomTypeByHotel[identKey]
                                   ? 'ROOM_TYPE'
                                   : 'HOTEL';
                                 const isCurrentlySelected = batchOffer
                                   ? Boolean(isSameSelectedHotel && selectedForStay &&
                                     normalizeMealPlanLabel(selectedForStay.mealPlan || '').toUpperCase() === batchMealPlan &&
                                     String(selectedForStay.roomType || '').trim().toLowerCase() === batchOffer.roomType.toLowerCase())
                                   : isSelected && !hasAvailabilityRestriction && !isPendingRateUpdate;
                                 const cardAssignedRoomTypes = (isCurrentlySelected ? savedAssignedRoomTypes : undefined) ??
                                   batchOffer?.assignedRoomTypes;
                                const visibleRoomMealMismatchMessage = isCurrentlySelected
                                  ? ''
                                  : roomMealMismatchMessage;
                                 const activeCardOptionKey = String(
                                   selectedRoomTypeByHotel[identKey] || (isCurrentlySelected ? selectedOptionKey : ''),
                                 ).trim();
                                 const temporaryRoomTypeValue = String(selectedRoomTypeValueByHotel[identKey] || '').trim().toLowerCase();
                                 const activeCardOption = activeCardOptionKey
                                   ? roomTypeOptions.find((option) => getHotelOptionKey(option) === activeCardOptionKey) ||
                                     (temporaryRoomTypeValue
                                       ? roomTypeOptions.find((option) => String(
                                           option.roomTypeName || option.roomType || '',
                                         ).trim().toLowerCase() === temporaryRoomTypeValue)
                                       : undefined)
                                   : undefined;
                                // HOTEL selection is previewed by the API before
                                // the user confirms it. The API may resolve the
                                // property to a different, cheaper common room
                                // than the card's display/default option. Keep
                                // the card synchronized with that authoritative
                                // pending choice so its room, price, and delta
                                // describe the same offer as the confirmation
                                // dialog. This is display-only until Confirm
                                // Update succeeds.
                                const pendingCardOption = (() => {
                                  const pendingRoom = pendingHotelAction?.room as HotelRoomDetail | undefined;
                                  if (!pendingRoom) return undefined;
                                  const pendingHotelName = normalizeHotelDisplayName(String(pendingRoom.hotelName || '')).trim().toLowerCase();
                                  const cardHotelName = normalizeHotelDisplayName(String(hotel.hotelName || '')).trim().toLowerCase();
                                  const sameDisplayedHotel = pendingHotelName && cardHotelName && pendingHotelName === cardHotelName;
                                  if (!isSameHotelCardIdentity(pendingRoom, hotel) && !sameDisplayedHotel) return undefined;

                                  const pendingRouteIds = [
                                    Number((pendingRoom as any).itineraryRouteId || (pendingRoom as any).routeId || 0),
                                    ...(((pendingRoom as any).routeIds || []) as unknown[]).map((id) => Number(id)),
                                  ].filter((id) => Number.isFinite(id) && id > 0);
                                  if (pendingRouteIds.length > 0 && rowRouteId > 0 && !pendingRouteIds.includes(rowRouteId)) {
                                    return undefined;
                                  }

                                  const pendingDate = String(
                                    pendingHotelAction?.routeDate ||
                                      (pendingRoom as any).date ||
                                      (pendingRoom as any).checkInDate ||
                                      '',
                                  ).slice(0, 10);
                                  if (pendingDate && routeDate && pendingDate !== routeDate && pendingRouteIds.length === 0) {
                                    return undefined;
                                  }

                                  // The preview response exposes the route's
                                  // authoritative payable amount as totalPrice.
                                  // A stale totalStayPrice can remain on the
                                  // normalized card option, so align the
                                  // display-only option with the same amount
                                  // used by the confirmation dialog.
                                  const pendingTotal = Number(
                                    (pendingRoom as any).totalPrice ??
                                      (pendingRoom as any).totalAmountAfterTax ??
                                      (pendingRoom as any).totalAmount ??
                                      (pendingRoom as any).pricePerNight ??
                                      0,
                                  );
                                  return Number.isFinite(pendingTotal) && pendingTotal > 0
                                    ? {
                                        ...pendingRoom,
                                        totalPrice: pendingTotal,
                                        totalStayPrice: pendingTotal,
                                        totalAmount: pendingTotal,
                                        totalAmountAfterTax: pendingTotal,
                                      }
                                    : pendingRoom;
                                })();
                                // A card is a hotel-level container. Submit the
                                 // concrete option chosen in its room-type dropdown,
                                 // including that option's rate identity and price.
                                 const selectedCardOption = pendingCardOption || activeCardOption || hotel;
                                 const cardBadgeWasHoldable = Boolean(hotel.provider && isHoldableVsrRate(
                                   String(hotel.provider).trim().toLowerCase(),
                                   hotel as Record<string, unknown>,
                                   selectedOption as Record<string, unknown> | null | undefined,
                                   ...roomTypeOptions.map((option) => option as Record<string, unknown>),
                                 ));
                                 // A room/meal option is nested inventory data and
                                 // may carry stale or supplier-specific property
                                 // fields. For rate-only changes, keep the
                                 // property identity from the rendered card and
                                 // take only the changed rate fields from the
                                 // selected option. Otherwise the server can
                                 // legitimately resolve the request to another
                                 // hotel when the option's identity is incomplete.
                                 const cardPropertyIdentity = cardPropertyIdentityByHotel[identKey] || (hotel as Record<string, unknown>);
                                  const cardSelectionOption = cardSelectionIntent === 'HOTEL'
                                    ? {
                                        ...selectedCardOption,
                                        searchRunId: (selectedCardOption as any).searchRunId || (hotel as any).searchRunId,
                                      }
                                   : {
                                       ...selectedCardOption,
                                       provider: cardPropertyIdentity.provider || (selectedCardOption as any).provider,
                                       providerHotelCode:
                                         cardPropertyIdentity.providerHotelCode ||
                                         cardPropertyIdentity.provider_hotel_code ||
                                         (selectedCardOption as any).providerHotelCode ||
                                         (selectedCardOption as any).provider_hotel_code,
                                       hotelCode: cardPropertyIdentity.hotelCode || (selectedCardOption as any).hotelCode,
                                       canonicalHotelId:
                                         cardPropertyIdentity.canonicalHotelId ??
                                         cardPropertyIdentity.canonical_hotel_id ??
                                         (selectedCardOption as any).canonicalHotelId,
                                       hotelId: cardPropertyIdentity.hotelId ?? (selectedCardOption as any).hotelId,
                                       hotelName: cardPropertyIdentity.hotelName || (selectedCardOption as any).hotelName,
                                        searchRunId: (selectedCardOption as any).searchRunId || (hotel as any).searchRunId,
                                     };
                                 const chooseHotel = async () => {
                                  if (!isSelectable || isUpdatingHotel) return;
                                  if (canChooseBatchOffer && batchOffer && batchStay) {
                                    setPendingBatchCard(identKey);
                                    setBatchSelectionError(null);
                                    try {
                                      const saved = await context.onChooseTboBatchOffer({
                                        routeId: batchStay.firstRouteId,
                                        hotelCode: String(hotel.hotelCode || '').trim(),
                                        hotelName: String(hotel.hotelName || '').trim(),
                                        roomType: batchOffer.roomType,
                                        mealPlan: batchMealPlan || batchOffer.mealPlan,
                                        checkInDate: batchStay.checkInDate,
                                        stayRouteIds: batchStay.routeIds,
                                        targetGroupType: rowGroupType,
                                        expectedBatchFare: {
                                          amount: batchSupplierQuote?.amount ?? null,
                                          currency: batchSupplierQuote?.currency || batchOffer.currency,
                                        },
                                      });
                                      if (saved) {
                                        onHotelChangeSelectionApplied?.();
                                        closeExpandedHotelList?.();
                                      }
                                    } catch (error) {
                                      setBatchSelectionError({
                                        key: identKey,
                                        message: error instanceof Error ? error.message : 'Could not choose this hotel. Check availability and try again.',
                                      });
                                    } finally {
                                      setPendingBatchCard(null);
                                    }
                                    return;
                                  }
                                  handleChooseOrUpdateHotel(cardSelectionOption, {
                                    // DVI_HOTEL_CLICK_AWAY_V8: finish saving before closing this hotel pane.
                                    keepExpanded: false,
                                    // Choosing a hotel card selects the property. The
                                    // room/meal dropdowns are the explicit rate intents;
                                    // using RATE_OPTION here pins the card's default
                                    // one-night option and can falsely reject a valid
                                    // multi-night stay when that room is unavailable on
                                    // another night.
                                    selectionIntent: cardSelectionIntent,
                                    reuseCheckedCardRate: true,
                                    onSelectionUnavailable: (failedRoom, preview) => markIntentUnavailable(failedRoom, preview, rowRouteId),
                                    onSelectionApplied: () => {
                                      // The server-confirmed selection is
                                      // authoritative now; remove only
                                      // this card's temporary dropdown
                                      // choice so it returns to Selected.
                                      setSelectedRoomTypeByHotel((previous) => {
                                        const next = { ...previous };
                                        delete next[identKey];
                                        return next;
                                      });
                                      setCardPropertyIdentityByHotel((previous) => {
                                        const next = { ...previous };
                                        delete next[identKey];
                                        return next;
                                      });
                                      setSelectedMealPlanByHotel((previous) => {
                                        const next = { ...previous };
                                        delete next[identKey];
                                        return next;
                                      });
                                      onHotelChangeSelectionApplied?.();
                                    },
                                    onBeforeSelectionConfirm: onBeforeConfirmHotelChange,
                                  });
                                 };
                                 const checkedCardQuote = !isCurrentlySelected
                                   ? getCheckedHotelCardQuote(cardSelectionOption, cardSelectionIntent)
                                   : undefined;
                                 const { startingFromAmount, startingFromBaseAmount, priceDifference } = getHotelCardPricing(
                                   batchOffer ? hotel : checkedCardQuote
                                     ? { ...selectedCardOption, cardQuote: checkedCardQuote }
                                     : selectedCardOption as Record<string, unknown>,
                                   selectedForStay as Record<string, unknown> | undefined,
                                   { routeId: rowRouteId, date: routeDate, roomCount: Math.max(effectiveRooms, 1) },
                                   isCurrentlySelected && !pendingCardOption,
                                 );
                                 const showDifferenceBadge = !batchOffer && !isSelected && priceDifference !== null;
                                // The active nested option is the only valid
                                // source for the card identity. The parent
                                // hotel row may describe another/default rate.
                                const activeRoomTypeValue = String(
                                  selectedCardOption.roomTypeName || selectedCardOption.roomType || 'Standard',
                                ).trim();
                                const activeMealPlanValue =
                                  (String(selectedMealPlanByHotel[identKey] || '').trim()
                                    ? normalizeMealPlanLabel(selectedMealPlanByHotel[identKey])
                                    : '') ||
                                  ((isSelected || isSameSelectedHotel)
                                    ? normalizeMealPlanLabel(displayMealPlan)
                                    : '') ||
                                  ((isSameSelectedHotel ||
                                    (selectedForStay && (
                                      identKey.endsWith(`|${getHotelCardGroupingIdentity(selectedForStay)}`) ||
                                      normalizeHotelDisplayName(String((selectedForStay as any).hotelName || '')).toLowerCase() ===
                                        normalizeHotelDisplayName(String((hotel as any).hotelName || '')).toLowerCase() ||
                                      normalizeHotelDisplayName(String((selectedStayHotel as any).hotelName || '')).toLowerCase() ===
                                        normalizeHotelDisplayName(String((hotel as any).hotelName || '')).toLowerCase()
                                    )))
                                    ? normalizeMealPlanLabel(displayMealPlan)
                                    : '') ||
                                  getMealPlanCodes(selectedCardOption as Record<string, unknown>)[0] ||
                                  normalizeMealPlanLabel(selectedCardOption.mealPlan);
                                const hasOptionRequiredSupplementRates = (option: HotelRoomDetail): boolean =>
                                  (usesAuthoritativeOccupancyRate || usesAuthoritativeOccupancyPricing(option) || isVsrCard || Number(contextExtraBedCount) <= 0 || positiveRate(option.extraBedRate, (option as any).extra_bed_rate) > 0) &&
                                  (usesAuthoritativeOccupancyRate || usesAuthoritativeOccupancyPricing(option) || isVsrCard || Number(contextChildWithBedCount) <= 0 || positiveRate(option.childWithBedRate, (option as any).child_with_bed_rate) > 0) &&
                                  (usesAuthoritativeOccupancyRate || usesAuthoritativeOccupancyPricing(option) || isVsrCard || Number(contextChildWithoutBedCount) <= 0 || positiveRate(option.childWithoutBedRate, (option as any).child_without_bed_rate) > 0);
                                // Only room types with a complete, priced stay
                                // belong in the card dropdown. Inventory-only
                                // or partial-stay options must remain hidden
                                // here even when their room name is present.
                                const validRoomTypeOptions = [
                                  ...roomTypeOptions.filter((option) =>
                                    isSelectableHotel(option) && hasOptionRequiredSupplementRates(option),
                                  ),
                                  ...(pendingCardOption && isSelectableHotel(pendingCardOption)
                                    ? [pendingCardOption]
                                    : []),
                                ].filter((option, index, options) =>
                                  options.findIndex((candidate) => getHotelOptionKey(candidate) === getHotelOptionKey(option)) === index,
                                );
                                const shownRoomTypeOptions = isVsrCard && effectiveRooms === 1 && activeMealPlanValue
                                  ? filterOptions(validRoomTypeOptions, undefined, activeMealPlanValue).filteredByMealPlan
                                  : validRoomTypeOptions;
                                const roomTypeVariants = Array.from(
                                  new Map(
                                    shownRoomTypeOptions.map((option) => {
                                      const roomTypeValue = String(option.roomTypeName || option.roomType || 'Standard').trim();
                                      return [roomTypeValue.toLowerCase(), roomTypeValue];
                                    }),
                                  ).values(),
                                );
                                const refreshedVsrRoomRates = isVsrCard
                                  ? [...refreshedStayOptions, ...(backgroundRoomOptions || [])].filter((option) =>
                                      isSameHotelIdentity(option, hotel) &&
                                      normalizeMealPlanLabel(String(option.mealPlan || '')) === activeMealPlanValue &&
                                      isSelectableHotel(option),
                                    )
                                  : [];
                                const hasMultipleRoomTypeCategories = shouldShowRoomTypeEditor(
                                  effectiveRooms,
                                  Array.isArray((selectedStayHotel as any).availableRoomTypeCategories) &&
                                    (selectedStayHotel as any).availableRoomTypeCategories.length > 0
                                    ? (selectedStayHotel as any).availableRoomTypeCategories
                                    : roomTypeVariants,
                                  getRoomTypeEditorProvider(selectedStayHotel as Record<string, unknown>),
                                );
                                const roomTypeScopedOptions = validRoomTypeOptions.filter((option) =>
                                  String(option.roomTypeName || option.roomType || 'Standard').trim().toLowerCase() === activeRoomTypeValue.toLowerCase(),
                                );
                                const rateBackedRoomTypeOptions = roomTypeScopedOptions.filter((option) =>
                                  isSelectableHotel(option) && hasOptionRequiredSupplementRates(option),
                                );
                                const restrictedRoomTypeOptions = roomTypeOptions.filter((option) =>
                                  ![option.hotelStayAvailabilityStatus, option.availabilityStatus].includes('BATCH_SEARCH_MATCH') &&
                                  (!isSelectableHotel(option) || !hasOptionRequiredSupplementRates(option)),
                                );
                                const unavailableRoomTypeSources = restrictedRoomTypeOptions.filter((option) => {
                                  const optionRoomType = String(
                                    option.roomTypeName || option.roomType || 'Standard',
                                  ).trim().toLowerCase();
                                  return optionRoomType === activeRoomTypeValue.toLowerCase();
                                });
                                const roomTypeRestrictionSource = unavailableRoomTypeSources[0] as any;
                                const roomTypeUnavailableDates = Array.from(new Set(
                                  unavailableRoomTypeSources.flatMap((option: any) =>
                                    Array.isArray(option.hotelStayUnavailableDates)
                                      ? option.hotelStayUnavailableDates.map(String)
                                      : Array.isArray(option.unavailableDates)
                                        ? option.unavailableDates.map(String)
                                        : [],
                                  ),
                                ));
                                const roomTypeActionMessage = String(
                                  roomTypeRestrictionSource?.hotelStayAvailabilityMessage ||
                                  roomTypeRestrictionSource?.availabilityMessage ||
                                  '',
                                ).trim();
                                const roomTypeAvailabilityMessage = unavailableRoomTypeSources.length > 0
                                  ? roomTypeActionMessage || (roomTypeUnavailableDates.length > 0
                                    ? `Not available on ${roomTypeUnavailableDates.map(formatAvailabilityDate).join(', ')}.`
                                    : 'Not available for the complete continuous stay: a required rate or inventory is missing on one or more dates.')
                                  : '';
                                const unavailableRoomTypeSummaries = Array.from(
                                  new Map(
                                    restrictedRoomTypeOptions
                                      .map((option: any) => {
                                        const optionRoomType = String(option.roomTypeName || option.roomType || 'Standard').trim();
                                        const optionDates = Array.from(new Set(
                                          (Array.isArray(option.hotelStayUnavailableDates)
                                            ? option.hotelStayUnavailableDates
                                            : Array.isArray(option.unavailableDates) ? option.unavailableDates : []
                                          ).map(String),
                                        ));
                                        const optionMessage = String(
                                          option.hotelStayAvailabilityMessage || option.availabilityMessage || '',
                                        ).trim();
                                        const reason = optionMessage || (optionDates.length > 0
                                          ? `Not available on ${optionDates.map(formatAvailabilityDate).join(', ')}.`
                                          : 'Not available for the complete continuous stay.');
                                        return [optionRoomType.toLowerCase(), `${optionRoomType}: ${reason}`] as const;
                                      }),
                                  ).values(),
                                );
                               const mealPlanVariants = getMealPlanFilterOptions(
  rateBackedRoomTypeOptions,
  true,
);
                                const hotelData = hotel as Record<string, unknown>;
                                const activeCardMealBreakdown = String(hotelData.provider || '').trim().toLowerCase() === 'offline'
                                  ? ((selectedCardOption as any).mealPlanBreakdown || hotelData.mealPlanBreakdown) as Record<string, unknown> | undefined
                                  : undefined;
                                const activeCardMealLines: Array<[string, number]> = activeCardMealBreakdown
                                  ? ([
                                      ['Breakfast', Number(activeCardMealBreakdown.totalBreakfastCost || 0)],
                                      ['Lunch', Number(activeCardMealBreakdown.totalLunchCost || 0)],
                                      ['Dinner', Number(activeCardMealBreakdown.totalDinnerCost || 0)],
                                    ] as Array<[string, number]>).filter(([, value]) => Number.isFinite(value) && value > 0)
                                  : [];
                                const baseInclusions = pickListFromKeys(hotelData, [
                                  'inclusions',
                                  'Inclusions',
                                  'inclusion',
                                  'Inclusion',
                                  'facilities',
                                  'Facilities',
                                ]);
                                const roomLevelInclusions = normalizeTextList(
                                  (hotel as any)?.rooms?.[0]?.inclusion ||
                                  (hotel as any)?.rooms?.[0]?.Inclusion ||
                                  (hotel as any)?.Rooms?.[0]?.Inclusion ||
                                  (hotel as any)?.Rooms?.[0]?.inclusion,
                                );
                                const displayInclusions = Array.from(
                                  new Set([...baseInclusions, ...roomLevelInclusions]),
                                ).slice(0, 4);
                                const displayAmenities = pickListFromKeys(hotelData, [
                                  'amenities',
                                  'Amenities',
                                ]).slice(0, 4);
                                const roomLevelCancellation = normalizeTextList(
                                  (hotel as any)?.rooms?.[0]?.cancellationPolicy ||
                                  (hotel as any)?.rooms?.[0]?.CancellationPolicy ||
                                  (hotel as any)?.Rooms?.[0]?.CancellationPolicy ||
                                  (hotel as any)?.roomTypes?.[0]?.cancellationPolicy,
                                );
                                const displayCancellationPolicies = Array.from(
                                  new Set([
                                    ...pickListFromKeys(hotelData, [
                                      'cancellationPolicy',
                                      'cancellationPoliciesText',
                                      'CancelPolicies',
                                      'CancellationPolicy',
                                    ]),
                                    ...roomLevelCancellation,
                                  ]),
                                ).slice(0, 3);
                                const supplementLines = pickListFromKeys(hotelData, [
                                  'mandatorySupplements',
                                  'MandatorySupplements',
                                  'normalizedSupplements',
                                  'supplements',
                                ]);
                                const supplementSummary = (hotel as any).supplementSummary as
                                  | {
                                      hasSupplements?: boolean;
                                      supplementCount?: number;
                                      atPropertyChargeCount?: number;
                                      requiresReview?: boolean;
                                    }
                                  | undefined;
                                const hasSupplementData =
                                  (supplementSummary?.hasSupplements ?? false) || supplementLines.length > 0;

                                return (
                                <div
                                  key={roomKey}
                                  className={`bg-white rounded-lg shadow-md border overflow-hidden h-full flex flex-col ${
                                    isCurrentlySelected ? 'border-[#22c55e] ring-1 ring-[#22c55e]/40' : 'border-[#e5d9f2]'
                                  }`}
                                >
                                  {/* Hotel Image/Header */}
                                  <div className="relative h-40 bg-gradient-to-r from-[#7c3aed] to-[#a855f7]">
                                    {(() => {
                                      const heroImage = String(
                                        (hotel as any).primaryImageUrl ||
                                        (Array.isArray((hotel as any).images) ? (hotel as any).images[0] : '') ||
                                        '',
                                      ).trim();
                                      return heroImage ? (
                                        <img
                                          src={resolveUploadUrl(heroImage)}
                                          alt={String(hotel.hotelName || 'Hotel')}
                                          className="absolute inset-0 h-full w-full object-cover"
                                        />
                                      ) : null;
                                    })()}
                                    {/* Gallery action + provider badge */}
                                    <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-1">
                                      <div className="flex items-center gap-2">
                                        <button
                                        type="button"
                                        data-testid="hotel-gallery-trigger"
                                        aria-label={`View gallery for ${String(hotel.hotelName || 'hotel')}`}
                                        title="View hotel gallery"
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/95 text-slate-700 shadow-md transition hover:bg-white hover:text-[#7c3aed] focus:outline-none focus:ring-2 focus:ring-white"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setGalleryHotel({
                                            name: String(hotel.hotelName || "Hotel"),
                                            images: galleryImages,
                                          });
                                        }}
                                      >
                                        <ImageIcon className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                        {hotel.provider && (() => {
                                          const providerKey = String(hotel.provider || '').trim().toLowerCase();
                                          const isPriorityVsr = Boolean(hotel.isPriority) ||
                                            roomTypeOptions.some((option) => Boolean(option.isPriority));
                                          const isDirectApiRate = isDirectApiTboRate(
                                            hotel as Record<string, unknown>,
                                            selectedOption as Record<string, unknown> | null | undefined,
                                          );
                                          const providerBadgeText =
                                            providerKey === 'tbo' || providerKey === 'staah'
                                              ? getHotelCardProviderDisplayName(providerKey, undefined, isPriorityVsr, isDirectApiRate)
                                              : providerKey === 'resavenue' ? 'RS'
                                              : providerKey === 'axisrooms' ? 'AX'
                                              : providerKey === 'hobse' ? 'HB'
                                              : providerKey === 'offline' ? 'OFFLINE'
                                              : String(hotel.provider || '').toUpperCase();
                                          const providerBadgeClass =
                                            providerKey === 'offline'
                                              ? 'bg-amber-500 text-white'
                                              : providerKey === 'resavenue'
                                                ? 'bg-emerald-500 text-white'
                                                : providerKey === 'tbo'
                                                  ? 'bg-blue-500 text-white'
                                                  : providerKey === 'axisrooms'
                                                    ? 'bg-amber-500 text-white'
                                                    : providerKey === 'hobse'
                                                      ? 'bg-fuchsia-500 text-white'
                                                      : 'bg-gray-500 text-white';
                                          return (
                                            <span
                                              className={`px-2 py-1 rounded-full text-xs font-semibold ${providerBadgeClass}`}
                                            >
                                              {providerBadgeText}
                                            </span>
                                          );
                                        })()}
                                      </div>
                                      {cardBadgeWasHoldable && (
                                        <span
                                          data-testid="hotel-holdable-label"
                                          title={hotelChangeDialogPaneKey === paneKey && context.isActiveView !== false
                                            ? "Final VSR holdability is checked by PreBook before confirming this hotel change."
                                            : undefined}
                                          className="rounded-full bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white shadow-sm"
                                        >
                                          Holdable
                                        </span>
                                      )}
                                    </div>
                                    {!isSelectable && !batchOffer && (
                                      <div className="absolute top-2 left-2 z-10">
                                        <span className="px-2 py-1 rounded-full text-[11px] font-semibold bg-amber-400 text-amber-950">
                                          UNAVAILABLE
                                        </span>
                                      </div>
                                    )}
                                    <div className="absolute inset-0 flex flex-col justify-end p-3 bg-black/30">
                                      <h3 className="text-white font-semibold text-sm">
                                  {replaceStaahBrandForDisplay(normalizeHotelDisplayName(hotel.hotelName))}
                                      </h3>
                                      <p className="text-white/90 text-xs">
                                        Category: {formatHotelCategoryLabel(hotel as any, normalizeHotelStarCategory) || "-"}
                                      </p>
                                      <p className="mt-1 text-white text-xs font-semibold">
                                        {batchOffer
                                          ? batchRateDisplay
                                            ? <>Estimated stay total <span className="tabular-nums">{batchRateDisplay}</span> · {effectiveRooms} rooms</>
                                            : 'Price checked when you choose'
                                          : startingFromAmount === null ? "Price on confirmation"
                                            : <>{checkedCardQuote ? "Checked rate" : "starting from"} {formatCurrency(startingFromAmount)}/d</>}
                                        {!batchOffer && showHotelMargins && startingFromBaseAmount > 0 && (
                                            <span className="ml-1 text-white/80 font-normal">
                                              ({formatCurrency(startingFromBaseAmount)})
                                            </span>
                                        )}
                                      </p>
                                      {showDifferenceBadge && (
                                        <div
                                          className={`absolute right-3 bottom-3 inline-flex items-center gap-1 rounded px-2 py-1 text-[12px] font-bold shadow-sm ${
                                            priceDifference >= 0
                                              ? 'bg-white text-emerald-600'
                                              : 'bg-white text-red-600'
                                          }`}
                                        >
                                          {priceDifference >= 0 ? (
                                            <ArrowUp className="h-3 w-3" />
                                          ) : (
                                            <ArrowDown className="h-3 w-3" />
                                          )}
                                          <span>
                                            {priceDifference >= 0 ? '+' : '-'}
                                            {formatCurrency(Math.abs(priceDifference))}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                    </div>

                                  <div className="p-4 flex-1 flex flex-col">
                                    <div className="grid grid-cols-2 gap-2 mb-3 pb-3 border-b">
                                      <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-full bg-[#f3e8ff] flex items-center justify-center">
                                          <span className="text-[#7c3aed] text-xs">📥</span>
                                        </div>
                                        <div>
                                          <p className="text-xs font-semibold text-[#4a4260]">02:00 PM</p>

                                          <p className="text-xs text-gray-500">Check In</p>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-full bg-[#f3e8ff] flex items-center justify-center">
                                          <span className="text-[#7c3aed] text-xs">📤</span>
                                        </div>
                                        <div>
                                          <p className="text-xs font-semibold text-[#4a4260]">12:00 PM</p>
                                          <p className="text-xs text-gray-500">Check Out</p>
                                        </div>
                                      </div>
                                    </div>

                                    {(batchOffer || !hasAvailabilityRestriction) && (
                                      <>
                                    <div className="mb-3">
                                      <div className="mb-1 flex items-center justify-between gap-2">
                                        <label className="block text-xs font-medium text-[#4a4260]">
                                          Room Type{isCurrentlySelected ? ` - ${effectiveRooms} Room${effectiveRooms === 1 ? '' : 's'} Selected` : ''}
                                        </label>
                                         {!readOnly && (cardAssignedRoomTypes || (!isVsrCard && effectiveRooms > 1 && hasMultipleRoomTypeCategories)) && (
                                          <button
                                            type="button"
                                            className="text-xs font-semibold text-[#7c3aed] underline underline-offset-2 hover:text-[#5b21b6]"
                                            aria-label={cardAssignedRoomTypes ? 'View room categories' : 'Edit room categories'}
                                            title={cardAssignedRoomTypes ? 'View room categories' : 'Edit room categories'}
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              openRoomCategoryEditor(hotel, String(hotel.roomType || hotel.roomTypeName || ''), cardAssignedRoomTypes);
                                            }}
                                          >
                                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                          </button>
                                        )}
                                      </div>
                                      {effectiveRooms === 1 && roomTypeVariants.length > 0 ? (
  <select
    aria-label={`Room type for ${hotel.hotelName}`}
    className="w-full max-w-full truncate rounded-md border border-[#e5d9f2] bg-white px-2 py-1 text-[11px] font-semibold text-[#4a4260] outline-none focus:border-[#7c3aed]"
    value={activeRoomTypeValue}
  disabled={
  hasAvailabilityRestriction ||
  isUpdatingHotel
}
                                        onClick={(e) => {
  e.stopPropagation();

  if (!isVsrCard && refreshingStayKey !== rowKey) {
    void refreshCardHotelRates(hotel, rowKey);
  }
}}
onChange={(e) => {
  const selectedOption = findExactOption(
    validRoomTypeOptions,
    e.target.value,
    activeMealPlanValue,
  );

  if (
    !selectedOption ||
    !isSelectableHotel(selectedOption) ||
    !hasOptionRequiredSupplementRates(selectedOption)
  ) {
    toast.warning(
      `${e.target.value} with ${activeMealPlanValue} is not available for the complete stay.`,
    );
    return;
  }
                                            const matchesCommittedSelection = Boolean(
                                              selectedForStay &&
                                              isSameHotelSelectionIdentity(selectedOption, selectedForStay as any),
                                            );
                                            if (matchesCommittedSelection) {
                                              setCardPropertyIdentityByHotel(prev => {
                                                const next = { ...prev };
                                                delete next[identKey];
                                                return next;
                                              });
                                              setSelectedRoomTypeByHotel(prev => {
                                                const next = { ...prev };
                                                delete next[identKey];
                                                return next;
                                              });
                                              setSelectedRoomTypeValueByHotel(prev => {
                                                const next = { ...prev };
                                                delete next[identKey];
                                                return next;
                                              });
                                            } else {
                                              setCardPropertyIdentityByHotel(prev => ({
                                                ...prev,
                                                [identKey]: {
                                                  provider: (hotel as any).provider,
                                                  providerHotelCode: (hotel as any).providerHotelCode || (hotel as any).provider_hotel_code,
                                                  hotelCode: (hotel as any).hotelCode,
                                                  canonicalHotelId: (hotel as any).canonicalHotelId || (hotel as any).canonical_hotel_id,
                                                  hotelId: (hotel as any).hotelId,
                                                  hotelName: (hotel as any).hotelName,
                                                },
                                              }));
                                              setSelectedRoomTypeByHotel(prev => ({ ...prev, [identKey]: getHotelOptionKey(selectedOption) }));
                                              setSelectedRoomTypeValueByHotel(prev => ({
                                                ...prev,
                                                [identKey]: String(
                                                  selectedOption.roomTypeName || selectedOption.roomType || e.target.value,
                                                ).trim(),
                                              }));
                                            }
                                          }}
                                        >
                                          {roomTypeVariants.map((roomTypeValue) => {
                                            const rate = findExactOption(refreshedVsrRoomRates, roomTypeValue, activeMealPlanValue);
                                            const stayTotal = Number(rate?.totalPrice || 0);
                                            return (
                                              <option key={roomTypeValue} value={roomTypeValue}>
                                                {stayTotal > 0 ? `${roomTypeValue} · ${formatCurrency(stayTotal)} total` : roomTypeValue}
                                              </option>
                                            );
                                          })}
                                        </select>
                                      ) : (
                                         <p className="whitespace-pre-line text-sm text-[#4a4260] font-medium">
                                             {isExternalStayRow(hotel) && !cardAssignedRoomTypes
                                               ? getRoomTypeDisplay(hotel)
                                               : getRoomSelectionDisplayLabel(
                                                 selectedCardOption as Record<string, unknown>,
                                                 // The persisted row's room type is
                                                 // authoritative only for the selected
                                                 // card (or a card with a pending update).
                                                 // Passing it to every card makes all
                                                 // recommendation cards display the
                                                 // selected hotel's room category.
                                                 isCurrentlySelected || pendingCardOption
                                                   ? getHotelRoomTypeValue(selectedCardOption as Record<string, unknown>) || roomTypeFilter
                                                   : '',
                                                 effectiveRooms,
                                                  cardAssignedRoomTypes,
                                                )}
                                        </p>
                                      )}
                                      {backgroundRoomOptions === null && (
                                        <p className="mt-1 text-xs text-gray-500" role="status">Loading room types…</p>
                                      )}
                                      {isVsrCard && effectiveRooms === 1 && !batchOffer && !readOnly &&
                                        !isExpiredItinerary && !hasAvailabilityRestriction && onRefreshSelectedHotel &&
                                        backgroundRoomOptions?.length === 0 && (
                                          <button
                                            type="button"
                                            className="mt-1 text-xs font-semibold text-[#7c3aed] underline underline-offset-2 disabled:opacity-50"
                                            aria-label={`Load more room types for ${hotel.hotelName}`}
                                            disabled={isUpdatingHotel || refreshingStayKey === rowKey}
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              void refreshCardHotelRates(hotel, rowKey);
                                            }}
                                          >
                                            {refreshingStayKey === rowKey ? 'Checking rates…' : 'Load more room types'}
                                          </button>
                                        )}
                                      {unavailableRoomTypeSummaries.length > 0 && !hasAvailabilityRestriction && (
                                        <p className="mt-2 text-xs leading-5 text-amber-700">
                                          {unavailableRoomTypeSummaries.join(' ')}
                                        </p>
                                      )}
                                    </div>
                                    <div className="mb-3">
                                            <div className="mb-1 flex items-center gap-2">
                                              <label className="block text-xs font-medium text-[#4a4260]">
                                                Meal Type
                                              </label>

                                              {(!batchOffer || batchMealPlans.length > 1) && !readOnly && !isExpiredItinerary && (
                                                <button
                                                  type="button"
                                                  title="Edit meal plan"
                                                  aria-label={`Edit meal plan for ${hotel.hotelName}`}
                                                  className="text-violet-600 hover:text-violet-800"
                                                 onClick={(event) => {
  event.stopPropagation();

  const isOpening = !editingCardMealPlanByHotel[identKey];

  setEditingCardMealPlanByHotel((previous) => ({
    ...previous,
    [identKey]: isOpening,
  }));

  if (isOpening && !batchOffer && refreshingStayKey !== rowKey) {
    void refreshCardHotelRates(hotel, rowKey);
  }
}}
                                                >
                                                  <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                              )}
                                            </div>

                                            {batchOffer && editingCardMealPlanByHotel[identKey] && batchMealPlans.length > 1 ? (
                                              <select
                                                aria-label={`Meal plan for ${hotel.hotelName}`}
                                                className="w-full rounded-md border border-[#e5d9f2] bg-white px-2 py-1 text-sm"
                                                disabled={isUpdatingHotel}
                                                value={batchMealPlan}
                                                onChange={(event) => {
                                                  const mealPlan = event.target.value;
                                                  setSelectedMealPlanByHotel(previous => ({ ...previous, [identKey]: mealPlan }));
                                                  setEditingCardMealPlanByHotel(previous => ({ ...previous, [identKey]: false }));
                                                }}
                                              >
                                                {batchMealPlans.map(quote => (
                                                  <option key={quote.mealPlan} value={quote.mealPlan}>
                                                    {quote.mealPlan}{quote.dviMealSupplement > 0 ? ' · DVI meals' : ''}
                                                  </option>
                                                ))}
                                              </select>
                                            ) : !batchOffer && editingCardMealPlanByHotel[identKey] ? (
                                        <select
                                          className="w-full max-w-full truncate rounded-md border border-[#e5d9f2] bg-white px-2 py-1 text-[11px] font-semibold text-[#4a4260] outline-none focus:border-[#7c3aed]"
                                          value={activeMealPlanValue}
                                         disabled={
                                    hasAvailabilityRestriction ||
                                    isUpdatingHotel ||
                                    refreshingStayKey === rowKey
                                  }
                                          onClick={(e) => e.stopPropagation()}
                                          onChange={(e) => {
                                            const selectedMealPlan = e.target.value;
                                            const selectedOption = findExactOption(
                                              roomTypeScopedOptions,
                                              activeRoomTypeValue,
                                              selectedMealPlan,
                                            );

                                            if (!selectedOption || !isSelectableHotel(selectedOption)) {
                                              toast.warning(
                                                `${selectedMealPlan} for ${activeRoomTypeValue} is not available for the complete continuous stay.`,
                                              );
                                              return;
                                            }

                                            const previousMealPlan = selectedMealPlanByHotel[identKey] || activeMealPlanValue;
                                            const routeId = toNumber(
                                              (selectedOption as any).itineraryRouteId ||
                                                (selectedOption as any).itinerary_route_id ||
                                                (selectedOption as any).routeId ||
                                                (hotel as any).itineraryRouteId ||
                                                (hotel as any).itinerary_route_id ||
                                                (hotel as any).routeId,
                                              0,
                                            );
                                            const previewAmount = getHotelDisplayAmount(selectedOption);
                                            const previewCheckInDate = String(
                                              (selectedOption as any).checkInDate ||
                                                (selectedOption as any).date ||
                                                (hotel as any).checkInDate ||
                                                (hotel as any).date ||
                                                '',
                                            ).trim();
                                            const previewCheckOutDate = String(
                                              (selectedOption as any).checkOutDate ||
                                                (hotel as any).checkOutDate ||
                                                '',
                                            ).trim() || (() => {
                                              if (!/^\d{4}-\d{2}-\d{2}$/.test(previewCheckInDate)) return '';
                                              const nextDate = new Date(`${previewCheckInDate}T00:00:00.000Z`);
                                              nextDate.setUTCDate(nextDate.getUTCDate() + 1);
                                              return nextDate.toISOString().slice(0, 10);
                                            })();
                                            const selectionPreview = {
                                              provider: String((selectedOption as any).provider || (hotel as any).provider || '').trim().toLowerCase(),
                                              hotelCode: String(
                                                (selectedOption as any).hotelCode ||
                                                  (selectedOption as any).providerHotelCode ||
                                                  (selectedOption as any).hotelId ||
                                                  (hotel as any).hotelCode ||
                                                  (hotel as any).providerHotelCode ||
                                                  '',
                                              ).trim(),
                                              bookingCode: String(
                                                (selectedOption as any).bookingCode ||
                                                  (selectedOption as any).searchReference ||
                                                  '',
                                              ).trim(),
                                              rateOptionId: String((selectedOption as any).rateOptionId || '').trim() || undefined,
                                              optionKey: String(getHotelOptionKey(selectedOption) || '').trim() || undefined,
                                              roomType: String(
                                                (selectedOption as any).roomTypeName ||
                                                  (selectedOption as any).roomType ||
                                                  activeRoomTypeValue,
                                              ).trim(),
                                              mealPlan: String(
                                                (selectedOption as any).mealPlan || selectedMealPlan,
                                              ).trim(),
                                              netAmount: previewAmount,
                                              totalAmountAfterTax: previewAmount,
                                              totalPrice: previewAmount,
                                              pricePerNight: previewAmount,
                                              hotelName: String((selectedOption as any).hotelName || hotel.hotelName || '').trim(),
                                              checkInDate: previewCheckInDate,
                                              checkOutDate: previewCheckOutDate,
                                              // The option may originate from another recommendation package;
                                              // preview ownership always follows the active target tab.
                                              groupType: Number(activeGroupType),
                                              routeId,
                                              searchReference: String((selectedOption as any).searchReference || '').trim() || undefined,
                                              roomId: String((selectedOption as any).roomId || '').trim() || undefined,
                                              rateId: String((selectedOption as any).rateId || '').trim() || undefined,
                                              // Availability rows may contain a stale single-room
                                              // value; price previews must use itinerary occupancy.
                                              roomCount: Math.max(Number(contextRoomCount ?? roomCount ?? (hotel as any).noOfRooms ?? 1), 1),
                                              roomSelections: Array.isArray((selectedOption as any).roomSelections)
                                                ? (selectedOption as any).roomSelections
                                                : undefined,
                                            };

                                            const matchesCommittedSelection = Boolean(
                                              selectedForStay &&
                                              isSameHotelSelectionIdentity(selectedOption, selectedForStay as any),
                                            );
                                            if (matchesCommittedSelection) {
                                              setCardPropertyIdentityByHotel(prev => {
                                                const next = { ...prev };
                                                delete next[identKey];
                                                return next;
                                              });
                                              setSelectedMealPlanByHotel(prev => {
                                                const next = { ...prev };
                                                delete next[identKey];
                                                return next;
                                              });
                                              setSelectedRoomTypeByHotel(prev => {
                                                const next = { ...prev };
                                                delete next[identKey];
                                                return next;
                                              });
                                            } else {
                                              setCardPropertyIdentityByHotel(prev => ({
                                                ...prev,
                                                [identKey]: {
                                                  provider: (hotel as any).provider,
                                                  providerHotelCode: (hotel as any).providerHotelCode || (hotel as any).provider_hotel_code,
                                                  hotelCode: (hotel as any).hotelCode,
                                                  canonicalHotelId: (hotel as any).canonicalHotelId || (hotel as any).canonical_hotel_id,
                                                  hotelId: (hotel as any).hotelId,
                                                  hotelName: (hotel as any).hotelName,
                                                },
                                              }));
                                              setSelectedMealPlanByHotel(prev => ({
                                                ...prev,
                                                [identKey]: selectedMealPlan,
                                              }));
                                              setSelectedRoomTypeByHotel(prev => ({
                                                ...prev,
                                                [identKey]: getHotelOptionKey(selectedOption),
                                              }));
                                            }
                                            setMealPlanPreviewAmountByHotel(prev => ({
                                              ...prev,
                                              [identKey]: {
                                                optionKey: getHotelOptionKey(selectedOption),
                                                amount: previewAmount,
                                              },
                                            }));

                                            // Changing a meal plan must be priced by the API. Keep this as a
                                            // preview only: a non-selected hotel must not become selected just
                                            // because its card dropdown was changed. The existing Choose/Confirm
                                            // flow remains responsible for persistence.
                                            if (onTemporarySelectionCostPreview && routeId > 0 && selectionPreview.provider && selectionPreview.hotelCode) {
                                              const previewKey = `${identKey}:${getHotelOptionKey(selectedOption)}`;
                                              setMealPlanPreviewKey(previewKey);
                                              void onTemporarySelectionCostPreview(
                                                { [routeId]: selectionPreview },
                                                { mode: "display" },
                                              )
                                                .then((result: any) => {
                                                  if (!result) throw new Error('Meal-plan price preview failed');
                                                  const selections = result && typeof result === 'object' && 'selections' in result
                                                    ? result.selections
                                                    : result;
                                                  const refreshed = selections?.[routeId];
                                                  if (refreshed) {
                                                    const amount = Number(
                                                      refreshed.totalAmountAfterTax ??
                                                        refreshed.totalPrice ??
                                                        refreshed.netAmount ??
                                                        previewAmount,
                                                    );
                                                    if (Number.isFinite(amount) && amount >= 0) {
                                                      setMealPlanPreviewAmountByHotel(prev => ({
                                                        ...prev,
                                                        [identKey]: {
                                                          optionKey: getHotelOptionKey(selectedOption),
                                                          amount,
                                                        },
                                                      }));
                                                    }
                                                  }
                                                })
                                                .catch(() => {
                                                  setSelectedMealPlanByHotel(prev => ({ ...prev, [identKey]: previousMealPlan }));
                                                  setSelectedRoomTypeByHotel(prev => ({
                                                    ...prev,
                                                    [identKey]: getHotelOptionKey(
                                                      findExactOption(roomTypeScopedOptions, activeRoomTypeValue, previousMealPlan) || hotel,
                                                    ),
                                                  }));
                                                })
                                                .finally(() => setMealPlanPreviewKey(current => current === previewKey ? null : current));
                                            }
                                          }}
                                        >
                                       {mealPlanVariants.map((mealPlanValue) => {
  const matchingOption = findExactOption(
    roomTypeScopedOptions,
    activeRoomTypeValue,
    mealPlanValue,
  );

  const isMealPlanSelectable = Boolean(
    matchingOption && isSelectableHotel(matchingOption)
  );

  const isCurrentPlan =
    mealPlanValue === activeMealPlanValue;

  return (
    <option
      key={mealPlanValue}
      value={mealPlanValue}
      disabled={!isMealPlanSelectable && !isCurrentPlan}
    >
      {mealPlanValue}
      {!isMealPlanSelectable ? " - Rate unavailable" : ""}
    </option>
  );
})}
                                    </select>
                                              ) : (
                                                <p className="text-sm text-[#4a4260] font-medium">
                                                  {batchOffer
                                                    ? batchMealPlan === 'CP' ? 'Breakfast included' : batchMealPlan === 'EP' ? 'Room only' : batchMealPlan
                                                    : activeMealPlanValue || getMealPlanDisplay(hotel)}
                                                </p>
                                              )}
                                          {batchMealQuote && batchMealQuote.dviMealSupplement > 0 && (
                                            <p className="text-xs text-slate-600">
                                              DVI {batchMealPlan === 'CP' ? 'breakfast' : 'meals'} included · {formatCurrency(batchMealQuote.dviMealSupplement)}
                                            </p>
                                          )}

                                          {!batchOffer && editingCardMealPlanByHotel[identKey] &&
  rateBackedRoomTypeOptions.length <= 1 && (
    <p className="mt-1 text-xs text-amber-700">
      Meal plans without an available hotel rate
      cannot be selected.
    </p>
  )}
                                      {!batchOffer && activeCardMealLines.length > 0 && (
                                        <div className="mt-2 rounded-md bg-[#faf7ff] px-2 py-1.5 text-[11px] text-[#4a4260]">
                                          <div className="font-semibold">Meal Details</div>
                                          {activeCardMealLines.map(([label, amount]) => (
                                            <div key={label} className="flex justify-between">
                                              <span>{label}</span>
                                              <span>₹ {amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                      </>
                                    )}

                                    {!batchOffer && hasAvailabilityRestriction && (
                                      <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-3">
                                        <div className="mb-2 rounded bg-red-600 px-3 py-1.5 text-center text-sm font-bold tracking-wide text-white">
                                          NOT AVAILABLE
                                        </div>
                                        {supplementAvailabilityMessage && (
                                          <p className="text-xs leading-5 text-red-700">
                                            {supplementAvailabilityMessage}
                                          </p>
                                        )}
                                        {roomTypeAvailabilityMessage && (
                                          <p className="text-xs leading-5 text-red-700">
                                            <span className="font-semibold">{activeRoomTypeValue}:</span>{' '}
                                            {roomTypeAvailabilityMessage}
                                          </p>
                                        )}
                                        {availableDates.length > 0 && (
                                          <p className="text-xs leading-5 text-emerald-700">
                                            <span className="font-semibold">Available on:</span>{' '}
                                            {availableDates.map(formatAvailabilityDate).join(', ')}
                                          </p>
                                        )}
                                        {unavailableDates.length > 0 && (
                                          <p className="text-xs leading-5 text-red-700">
                                            <span className="font-semibold">Not available on:</span>{' '}
                                            {unavailableDates.map(formatAvailabilityDate).join(', ')}
                                          </p>
                                        )}
                                        {actionMessage && !supplementAvailabilityMessage && availableDates.length === 0 && unavailableDates.length === 0 && (
                                          <p className="mt-1 text-xs leading-5 text-red-700">{actionMessage}</p>
                                        )}
                                         {intentUnavailable && (
                                           <p className="mt-1 text-xs leading-5 text-red-700">{intentUnavailable.message}</p>
                                         )}
                                      </div>
                                    )}

                                    {completeStayBookable && (
                                      (isOfflineCatalogue && requiresHotelApproval) ||
                                      (actionMessage && (!hasStructuredAvailability || unavailableDates.length > 0))
                                    ) && (
                                      <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                                        <p className="text-xs font-semibold text-amber-900">
                                          {requiresHotelApproval ? 'Hotel approval required' : 'Restricted for this stay'}
                                        </p>
                                        {actionMessage && <p className="mt-1 text-xs leading-5 text-amber-800">{actionMessage}</p>}
                                      </div>
                                    )}

                                    {!actionMessage && visibleRoomMealMismatchMessage && (
                                      <div className="mb-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2">
                                        <p className="text-xs leading-5 text-blue-800">
                                          {visibleRoomMealMismatchMessage}
                                        </p>
                                      </div>
                                    )}

                                    {hasSupplementData && (
                                      <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-2">
                                        <p className="text-xs font-medium text-amber-800">Supplements</p>
                                        <p className="text-xs text-amber-700 mt-1">
                                          {supplementSummary?.supplementCount || supplementLines.length} charge(s)
                                          {supplementSummary?.atPropertyChargeCount
                                            ? `, ${supplementSummary.atPropertyChargeCount} at property`
                                            : ''}
                                          {supplementSummary?.requiresReview ? ' (review required)' : ''}
                                        </p>
                                      </div>
                                    )}

                                    {displayCancellationPolicies.length > 0 && (
                                      <div className="mb-3 rounded-md border border-red-200 bg-red-50 p-2">
                                        <p className="text-xs font-medium text-red-700 mb-1">Cancellation Policy</p>
                                        <div className="space-y-1">
                                          {displayCancellationPolicies.map((item, idx) => (
                                            <p key={`cp-${roomKey}-${idx}`} className="text-xs text-red-700 line-clamp-2">
                                              {item}
                                            </p>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {!hasAvailabilityRestriction && displayAmenities.length > 0 && (
                                      <div className="mb-3">
                                        <p className="text-xs font-medium text-[#4a4260] mb-2">Amenities</p>
                                        <div className="flex flex-wrap gap-1">
                                          {displayAmenities.map((item, idx) => (
                                            <span
                                              key={`amen-${roomKey}-${idx}`}
                                              className="inline-block bg-sky-50 text-sky-700 text-xs px-2 py-1 rounded"
                                            >
                                              {item}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    <div className="mt-auto pt-2">
                                      <button
                                        type="button"
                                        className={`w-full py-2 px-4 font-medium rounded-md transition-colors text-sm ${
                                          (!isSelectable || (isUpdatingHotel && !isUpdatingBatchCard))
                                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                        : isCurrentlySelected
                                            ? 'bg-[#22c55e] text-white cursor-default'
                                            : isPendingRateUpdate
                                            ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                            : isSelectable
                                            ? 'bg-[#7c3aed] hover:bg-[#6d28d9] text-white'
                                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                        }`}
                                        onClick={chooseHotel}
                                        aria-label={canChooseBatchOffer ? "Choose " + hotel.hotelName : undefined}
                                        disabled={(isCurrentlySelected && !isPendingRateUpdate) || !isSelectable || isUpdatingHotel || isUpdatingBatchCard}
                                      >
                                        {isUpdatingBatchCard
                                          ? 'Checking rates…'
                                          : isUpdatingThisCard
                                          ? 'Updating...'
                                          : canChooseBatchOffer
                                          ? isCurrentlySelected ? 'Selected' : isPendingRateUpdate ? 'Update' : 'Choose'
                                          : batchOffer
                                          ? 'Selection unavailable'
                                          : hasAvailabilityRestriction
                                          ? 'UNAVAILABLE'
                                          : isCurrentlySelected
                                          ? 'Selected'
                                          : isPendingRateUpdate
                                          ? 'Update'
                                          : isSelectable
                                          ? 'Choose'
                                          : 'UNAVAILABLE'}
                                      </button>
                                      {batchSelectionError?.key === identKey && (
                                        <p role="alert" className="mt-2 text-xs text-red-700">{batchSelectionError.message}</p>
                                      )}

                                      <details className="mt-3 pt-3 border-t border-[#e9dcfb]">
                                        <summary className="cursor-pointer text-xs font-medium text-[#4a4260] select-none">
                                          Inclusions ({displayInclusions.length})
                                        </summary>
                                        {displayInclusions.length > 0 ? (
                                          <div className="mt-2 flex flex-wrap gap-1">
                                            {displayInclusions.map((item, idx) => (
                                              <span
                                                key={`inc-${roomKey}-${idx}`}
                                                className="inline-block bg-indigo-50 text-indigo-700 text-xs px-2 py-1 rounded"
                                              >
                                                {item}
                                              </span>
                                            ))}
                                          </div>
                                        ) : (
                                          <p className="mt-2 text-xs text-gray-500">No inclusions returned</p>
                                        )}
                                      </details>
                                    </div>
                                  </div>
                                </div>
                              );
                                })}
                                </>);
                              })()}
                            </div>

                              {!readOnly && activeGroupType !== null && (() => {
                                if (isOfflineCatalogue) return null;
                                const routeId = Number(hotel.itineraryRouteId || 0);
                               const routeMeta = Object.values(
  (routePagination || {}) as Record<string, {
    groupType?: number;
    hasMore?: boolean;
    total?: number;
    page?: number;
    pageSize?: number;
  }>
)
  .filter((meta) =>
    Number(meta?.groupType || 0) > 0 &&
    Boolean(meta?.hasMore) &&
    routePagination?.[`${Number(meta?.groupType || 0)}-${routeId}`] === meta,
  )
  .sort(
    (left, right) =>
      Number(left?.groupType || 0) - Number(right?.groupType || 0),
  )[0];
                                if (!routeMeta) {
                                  const scopedMessage = hotelPaginationMessage?.routeId === routeId
                                    && hotelPaginationMessage?.groupType === Number(activeGroupType)
                                    ? hotelPaginationMessage.message
                                    : null;
                                  return scopedMessage ? (
                                    <div className="mt-4 flex justify-center">
                                      <p role="status" className="text-xs text-amber-700">
                                        {scopedMessage}
                                      </p>
                                    </div>
                                  ) : null;
                                }

                                const paginationGroupType = Number(routeMeta.groupType || activeGroupType);

                                const remaining = Math.max(
                                  0,
                                  Number(routeMeta?.total || 0) - Number(routeMeta?.page || 1) * Number(routeMeta?.pageSize || 20),
                                );

                                return (
                                  (() => {
                                    const scopedMessage = hotelPaginationMessage?.routeId === routeId
                                      && hotelPaginationMessage?.groupType === paginationGroupType
                                      ? hotelPaginationMessage.message
                                      : null;
                                    return (
                                  <div className="mt-4 flex flex-col items-center gap-2">
                                    <Button
                                      variant="outline"
                                      disabled={isLoadingMore || remaining <= 0}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const nextPage = Number(routeMeta?.page || 1) + 1;
                                        // The API pagination appends the next page to the
                                        // pane inventory. Increase the local render window
                                        // at the same boundary; otherwise the new rows are
                                        // present in state but remain hidden behind the
                                        // initial 20-card client cap.
                                        setHotelCardLimit((currentLimit) => Math.max(
                                          currentLimit,
                                          getHotelCardLimitForPage(nextPage, HOTEL_CARD_BATCH_SIZE),
                                        ));
                                        onLoadMore?.(paginationGroupType, routeId, nextPage);
                                      }}
                                      className="border-[#7c3aed] text-[#7c3aed] hover:bg-[#f3eeff]"
                                    >
                                      {isLoadingMore ? (
                                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading…</>
                                      ) : (
                                        `Load More for this day (${remaining} remaining)`
                                      )}
                                    </Button>
                                    {scopedMessage && (
                                      <p role="status" className="text-xs text-amber-700">
                                        {scopedMessage}
                                      </p>
                                    )}
                                  </div>
                                    );
                                  })()
                                );
                              })()}
                            </>
                          )}
                        </td>
                      </tr>
                      </HotelStayPanePresentation>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>

        <HotelGalleryDialog
          open={Boolean(galleryHotel)}
          onOpenChange={(open) => {
            if (!open) setGalleryHotel(null);
          }}
          hotelName={galleryHotel?.name}
          images={galleryHotel?.images || []}
        />

    </>
  );
};
