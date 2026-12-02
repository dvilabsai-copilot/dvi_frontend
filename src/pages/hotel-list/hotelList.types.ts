import type { AgentOption } from "@/services/accountsManagerApi";
import type { StayExtensionPreviewResponse } from "@/services/itinerary";
import type { ItineraryHotelRow, ItineraryHotelTab } from "../ItineraryDetails";
import type { ItineraryHotelDetailsResponse, ItineraryHotelIndexEntry, ItineraryHotelSelectionGroupState, TboBatchMealPlanQuote } from "../itinerary-details/itinerary-details.types";
import type { CostBreakdown, HotelAvailabilityChangeSummary, HotelAvailabilityMeta } from "../itinerary-details/itinerary-details.types";
import type { SavedTboMultiBatchStay } from "../itinerary-details/utils/tboMultiBatchBookingSelection.utils";
import type {
  HotelSelectionPreviewOptions,
  HotelSelectionPreviewResult,
} from "../itinerary-details/hooks/useHotelSelectionsChangeMutation";

export type HotelSelectionUpdate = {
  provider: string;
  hotelCode: string;
  bookingCode: string;
  roomType: string;
  netAmount: number;
  hotelName: string;
  hotelId?: number;
  checkInDate: string;
  checkOutDate: string;
  groupType: number;
  tboMultiBatchStay?: SavedTboMultiBatchStay;
  itineraryPlanHotelDetailsId?: number;
  mealPlan?: string;
  /** Supplier-specific rate identity used to match the current snapshot. */
  rateOptionId?: string;
  searchReference?: string;
  roomId?: string;
  rateId?: string;
  roomSelections?: Array<Record<string, unknown>>;
  multiNightBooking?: boolean;
  stayKey?: string;
  routeIds?: number[];
  nights?: number;
  nightlyRates?: StayExtensionPreviewResponse["nightlyRates"];
  totalAmountAfterTax?: number;
  totalPrice?: number;
  pricePerNight?: number;
  currency?: string;
  routeId?: number;
  manualRoomMealMismatchOverride?: boolean;
  optionKey?: string;
  roomCount?: number;
  extraBedCount?: number;
  childWithBedCount?: number;
  childWithoutBedCount?: number;
};

export type HotelListProps = {
  bottomOfflineBookingTriggerContainer?: HTMLSpanElement | null;
  // DVI SCRUM-466 fresh offline booking stays
  loadOfflineBookingHotelDetails?: () => Promise<import("../itinerary-details/itinerary-details.types").ItineraryHotelDetailsResponse>;
  hotelChangeRequest?: { routeId: number; routeDate: string; requestId: number } | null;
  onHotelChangeRequestHandled?: () => void;
  onHotelChangeDialogClosed?: (selectionApplied: boolean) => void;
  allowSelectedRateRefresh?: boolean;
  hotels: ItineraryHotelRow[];
  restrictedHotels?: ItineraryHotelRow[];
  hotelTabs: ItineraryHotelTab[];
  hotelSelectionState?: ItineraryHotelSelectionGroupState[];
  hotelIndex?: ItineraryHotelIndexEntry[];
  hotelRatesVisible: boolean;
  showHotelMargins?: boolean;
  hotelAvailability?: Pick<HotelAvailabilityMeta, "houseboatPreferences" | "inventorySearchRunId"> & {
    sharedHotelInventory?: ItineraryHotelRow[];
    vsrHotelCardLimit?: number;
    hasSupplierHotels: boolean;
    supplierHotelCount: number;
    placeholderRowCount: number;
    totalSearchRoutes: number;
    emptySearchRoutes: number;
    isPlaceholderOnly: boolean;
    message: string;
    availabilityState?: string;
    recommendationAlgorithm?: "v1" | "v2";
    recommendationGeneration?: {
      version: "v1" | "v2";
      algorithm: "LEGACY_PRICE_PACKAGE" | "TARGET_PRICE_DIVERSITY_BEAM_SEARCH";
      searchRunId?: string;
      generatedAt?: string;
      warnings: string[];
    };
    checkedAt?: string;
    searchRunId?: string;
    providerErrors?: Array<{ provider?: string; message?: string }>;
    emptyStayBlocks?: Array<{
      routeIds: number[];
      dayNumbers: number[];
      dates: string[];
      destination: string;
    }>;
    stayRoutes?: Array<{
      routeId: number;
      dayNumber: number;
      date: string;
      destination: string;
    }>;
    offlineFetch?: {
      requestedRouteIds: number[];
      fetchedHotelCount: number;
      noResultRouteIds: number[];
    };
    earlyArrivalMarkers?: Array<{
      routeId: number;
      groupType: number;
      blockedFromDate: string;
      location: string;
    }>;
    mealPlanAutoSelectionBlocks?: Array<{
      routeId: number;
      groupType: number;
      date: string;
      destination: string;
      requestedMealPlanCode: string;
      availableMealPlanCodes: string[];
      code: string;
      message: string;
    }>;
  };
  hotelAvailabilityChangeSummary?: HotelAvailabilityChangeSummary | null;
  hotelSearchRecoveryMessage?: string | null;
  isValidatingAvailability?: boolean;
  quoteId: string;
  planId: number;
  onToggleHotelRates?: (visible: boolean) => void;
  onRefreshSelectedHotel?: (payload: { routeId: number; provider: string; hotelCode: string; groupType?: number }) => Promise<unknown>;
  onRefreshCommittedHotelSelection?: () => Promise<ItineraryHotelDetailsResponse | null>;
  onRemoveHotelSelection?: (payload: { hotelDetailsId: number }) => Promise<unknown>;
  onResetHotels?: () => Promise<unknown>;
  onShowOfflineHotels?: (routeId?: number) => void | Promise<void>;
  onAcknowledgeAvailabilityChanges?: (selectionIds: number[], previewId?: string) => Promise<{ appliedCount: number; selectionIds: number[] }>;
  onRefreshHotelAvailability?: () => Promise<{ ratesUnchanged: boolean } | null>;
  offlineVisibleRouteIds?: number[];
  selectedGroupType?: number | null;
  onGroupTypeChange?: (groupType: number, tabTotal: number) => Promise<number | null>;
  onGetSaveFunction?: (saveFn: () => Promise<boolean>) => void;
  readOnly?: boolean;
  isExpiredItinerary?: boolean;
  onCreateVoucher?: (hotelData: {
    routeId: number;
    hotelId: number;
    hotelName: string;
    hotelEmail: string;
    hotelStateCity: string;
    routeDates: string[];
    dayNumbers: number[];
    hotelDetailsIds: number[];
  }) => void;
  onCancelVoucher?: (hotelData: {
    routeId: number;
    hotelId: number;
    hotelName: string;
    hotelEmail: string;
    hotelStateCity: string;
    routeDates: string[];
    dayNumbers: number[];
    hotelDetailsIds: number[];
  }) => void | Promise<void>;
  onBulkCancelVouchers?: (hotels: Array<{
    routeId: number;
    hotelId: number;
    hotelName: string;
    hotelEmail: string;
    hotelStateCity: string;
    routeDates: string[];
    dayNumbers: number[];
    hotelDetailsIds: number[];
  }>) => void | Promise<void>;
  /** Legacy display callback; authoritative totals come from the preview response. */
  onTotalChange?: (totalAmount: number) => void;
  roomCount?: number;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  guestNationality?: string;
  extraBedCount?: number;
  childWithBedCount?: number;
  childWithoutBedCount?: number;
  onHotelSelectionsChange?: (
    selections: Record<number, HotelSelectionUpdate | null>,
    financialSummary?: { overallCost?: number | string | null; costBreakdown?: CostBreakdown | null },
  ) => void;
  onTemporarySelectionCostPreview?: (
    selections: Record<number, HotelSelectionUpdate | null>,
    options?: HotelSelectionPreviewOptions,
  ) => Promise<HotelSelectionPreviewResult>;
  dayDestinationFallback?: Record<number, string>;
  pagination?: Record<number, { hasMore: boolean; page: number; pageSize: number; total: number }>;
  routePagination?: Record<string, { hasMore: boolean; page: number; pageSize: number; total: number; groupType: number }>;
  hotelPageByGroupRoute?: Record<string, number>;
  onLoadMore?: (groupType: number, routeId: number, nextPage: number) => void;
  isLoadingMore?: boolean;
  hotelPaginationMessage?: { groupType: number; routeId: number; message: string } | null;
  mealPlanCode?: string | null;
  hotelHoldRequests?: readonly Record<string, unknown>[];
  onRefreshHotelHoldRequests?: (groupType: number) => Promise<readonly Record<string, unknown>[]>;
  onViewHotelVoucher?: (hotelData: {
    routeId: number;
    hotelId: number;
    hotelName: string;
    hotelEmail: string;
    hotelStateCity: string;
    routeDates: string[];
    dayNumbers: number[];
    hotelDetailsIds: number[];
  }) => void;
  onCancelHotelHold?: (requestId: number, hotelierContact?: { name: string; phone: string }) => void | Promise<void>;
};

export type RoomTypeOption = {
  roomTypeId: number;
  roomTypeTitle: string;
};

export type HotelRoomDetail = {
  tboAvailabilityHotelCode?: string;
  itineraryPlanId?: number;
  itineraryRouteId?: number;
  itineraryPlanHotelRoomDetailsId?: number;
  hotelId?: number;
  hotelName?: string;
  hotelCode?: string;
  roomType?: string;
  houseboatOnly?: boolean;
  tboRoomBatches?: unknown;
  batchSupplierQuote?: { amount: number; currency: string } | null;
  batchMealPlanQuotes?: TboBatchMealPlanQuote[];
  images?: string[];
  primaryImageUrl?: string | null;
  hotelCategory?: number | null;
  roomTypeId?: number;
  roomTypeName?: string;
  availableRoomTypes?: RoomTypeOption[];
  availableRoomTypeCategories?: string[];
  noOfRooms?: number;
  adultCount?: number;
  childWithBed?: number;
  childWithoutBed?: number;
  extraBedCount?: number;
  extraBedRate?: number;
  extraBedAmount?: number;
  extraBedGstAmount?: number;
  perNightAmount?: number;
  pricePerNight?: number;
  taxAmount?: number;
  totalAmount?: number;
  groupType?: number;
  [key: string]: unknown;
};

export type ManualRoomMealMismatchWarning = {
  enabled: boolean;
  message: string;
  previousLabel?: string;
  selectedLabel?: string;
};

export type PendingHotelAction = {
  room: HotelRoomDetail;
  isReplacing: boolean;
  isRateUpdate?: boolean;
  previousSelection?: Record<string, unknown> | null;
  previousHotelName: string;
  newHotelName: string;
  routeDate: string;
  groupType?: number;
  multiNightPreview?: StayExtensionPreviewResponse | null;
  operationPricing?: { dates: string[] };
  skipCostPreview?: boolean;
  keepExpanded?: boolean;
  keepExpandedRowKey?: string | null;
  manualRoomMealMismatchWarning?: ManualRoomMealMismatchWarning | null;
  selectionIntent?: 'HOTEL' | 'ROOM_TYPE' | 'MEAL_PLAN' | 'RATE_OPTION';
  singleNightOnly?: boolean;
  onSelectionApplied?: () => void;
  onBeforeSelectionConfirm?: (action: PendingHotelAction) => Promise<boolean>;
};
