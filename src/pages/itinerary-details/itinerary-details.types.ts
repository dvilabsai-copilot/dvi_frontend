// Shared API/domain declarations for the itinerary details page.
// Keep these types independent from React state so extracted components can consume them.

export type StartSegment = {
  type: "start";
  title: string;
  timeRange: string; // "12:00 AM - 12:00 AM"
};

export type TravelSegment = {
  type: "travel";
  from: string;
  to: string;
  timeRange: string; // "06:30 AM - 06:45 AM"
  distance: string;
  duration: string; // "15 Min"
  note?: string | null;
  departureText?: string;
  isConflict?: boolean;
  conflictReason?: string | null;
};

export type BreakSegment = {
  type: "break";
  location: string;
  duration: string; // "1 Hour 30 Min"
  timeRange: string; // "12:00 PM - 01:30 PM"
};

export type Activity = {
  id: number;
  activityId: number;
  title: string;
  description: string;
  amount: number;
  startTime: string | null;
  endTime: string | null;
  duration: string | null;
  image: string | null;
  galleryImages?: string[];
};

export type AttractionSegment = {
  type: "attraction";
  name: string;
  description: string;
  disclaimer?: string | null;
  visitTime: string; // "06:45 AM - 08:45 AM"
  duration: string; // "2 Hours"
  priority?: number;
  amount: number | null; // Entry cost
  timings?: string;
  image: string | null;
  galleryImages?: string[];
  videoUrl?: string | null;
  planOwnWay?: boolean;
  activities?: Activity[];
  hasAvailableActivities?: boolean;
  hotspotId?: number;
  routeHotspotId?: number;
  locationId?: number | null;
  isConflict?: boolean;
  conflictReason?: string | null;
  isManual?: boolean;
  smartAddManual?: boolean;
  admissionPending?: boolean;
};

export type HotspotSegment = {
  type: "hotspot";
  text: string;
  locationId?: number;
  anchorType?: "BETWEEN_ROWS" | "after_travel";
  anchorIndex?: number;
  anchorFrom?: string;
  anchorTo?: string;
  anchorLabel?: string;
  anchorTimeRange?: string | null;
};

export type FitHereAnchorIntent = "AFTER_START" | "AFTER_ATTRACTION";

export type HotspotAnchor = {
  anchorType: "BETWEEN_ROWS" | "after_travel";
  anchorIndex: number;
  anchorIntent?: FitHereAnchorIntent;
  anchorFrom?: string;
  anchorTo?: string;
  anchorLabel?: string;
  anchorTimeRange?: string | null;
  afterRowType?: string;
  beforeRowType?: string;
  afterHotspotId?: number | null;
  afterRouteHotspotId?: number | null;
  beforeHotspotId?: number | null;
  beforeRouteHotspotId?: number | null;
  isBeforeHotel?: false;
};

export type CheckinSegment = {
  type: "checkin";
  hotelName: string;
  hotelAddress: string;
  time: string | null; // "06:00 PM"
};

export type ReturnSegment = {
  type: "return";
  title?: string;
  time: string; // "08:00 PM"
  note?: string | null;
};

export type ItinerarySegment =
  | StartSegment
  | TravelSegment
  | BreakSegment
  | AttractionSegment
  | HotspotSegment
  | CheckinSegment
  | ReturnSegment;

export type ViaRouteItem = {
  id: number;
  name: string;
};

export type AvailableHotspot = {
  id: number;
  name: string;
  amount: number;
  description: string;
  disclaimer?: string | null;
  timeSpend: number;
  /** Exact hotspot visit duration from the master record, in minutes. */
  durationMinutes?: number;
  locationMap: string | null;
  hotspot_location?: string | null;
  hotspot_to_location?: string | null;
  hotspotLocation?: string | null;
  hotspotToLocation?: string | null;
  image?: string | null;
  galleryImages?: string[];
  videoUrl?: string | null;
  timings?: string;
  visitAgain?: boolean;
  alreadyAdded?: boolean;
  alreadyAddedOnOtherRoute?: boolean;
  availabilityStatus?: 'AVAILABLE' | 'ACTIVE_THIS_ROUTE' | 'ACTIVE_OTHER_ROUTE' | 'EXCLUDED_BY_ROUTE' | 'MASTER_INACTIVE' | 'CLOSED_ON_ROUTE_DATE';
  availabilityReason?: string;
  actionDisabled?: boolean;
  buttonLabel?: string;
  isClosedOnRouteDate?: boolean;
  routeDayLabel?: string | null;
  routeDate?: string | null;
  closedDays?: string[];
  closedDaysLabel?: string | null;
  priority?: number;
  hotspotPriority?: number;
  hotspot_priority?: number;
  cityContext?:
  | 'SOURCE_CITY'
  | 'VIA_ROUTE'
  | 'DESTINATION_CITY'
  | 'UNKNOWN';
  routeHotspotId?: number | null;
  planOwnWay?: boolean;
  isManual?: boolean;
};

export type HotelSelectionSummary = {
  overallCost?: number | string | null;
  costBreakdown?: CostBreakdown | null;
  airportTransfer?: { day: ItineraryDay; arrivalDay?: ItineraryDay; vehicles?: ItineraryDetailsResponse["vehicles"] };
};

export type ItineraryDay = {
  id: number;
  dayNumber: number;
  preferHouseboats?: boolean;
  hillStationLongJourney?: boolean;
  date: string; // ISO
  departure: string | null;
  arrival: string | null;
  distance: string; // total distance
  intercityDistance?: string; // only main destination-to-destination distance
  sightseeingDistance?: string; // only sightseeing/local movement distance
  startTime: string; // "12:00 PM"
  endTime: string; // "08:00 PM"
  departureTime?: string | null; // actual departure time shown on final day
  airportLeisureFitHereEligible?: boolean; // server-owned eligibility; absent means unavailable
  viaRoutes?: ViaRouteItem[];
  segments: ItinerarySegment[];
  needsRebuild?: boolean;
  excludedHotspotIds?: number[];
};

export type TriedAnchorState = {
  anchorKey: string;
  status:
    | "DIRECT_FIT"
    | "REMOVES_OPTIONAL"
    | "P3_CONFIRMATION"
    | "PRIORITY_CONFLICT"
    | "CANNOT_FIT";
  label: string;
  attemptId?: string;
};

export type ItineraryGuideAssignment = {
  routeGuideId: number;
  planId: number;
  routeId: number | null;
  routeDate: string | null;
  guideType: number;
  guideId: number;
  guideName: string;
  guideLanguage: string;
  guideLanguageIds: number[];
  guideLanguageLabels: string[];
  guideSlot: string;
  guideSlotIds: number[];
  guideSlotLabels: string[];
  guideCost: number;
};

export type GuideModalOptions = {
  languages: Array<{ id: number; label: string }>;
  slots: Array<{ id: number; label: string }>;
  assignment?: ItineraryGuideAssignment | null;
};

export type GuideAvailabilityDay = {
  routeId: number;
  routeDate: string | null;
  available: boolean;
};

export type GuideAvailabilityResponse = {
  planId: number;
  wholeItineraryAvailable: boolean;
  hasAnyGuidePrice: boolean;
  days: GuideAvailabilityDay[];
};

// --------- HOTELS (matches backend DTO) ---------

export type TboBatchMealPlanQuote = {
  mealPlan: string;
  amount: number;
  currency: string;
  dviMealSupplement: number;
};

export type ItineraryHotelRow = {
  groupType: number;
  itineraryRouteId: number;
  houseboatOnly?: boolean;
  routeId?: number;
  itineraryRouteDate?: string;
  roomId?: string | number;
  rateId?: string | number;
  isDisplayOnlyFallback?: boolean;
  hotelStayAvailableDates?: string[];
  hotelStayUnavailableDates?: string[];
  hotelStayCompleteStayBookable?: boolean;
  hotelStayCompleteStayRouteIds?: number[];
  hotelStayAvailabilityMessage?: string | null;
  hotelStayAvailabilityStatus?: ItineraryHotelRow['availabilityStatus'];
  hotelStayIsSelectable?: boolean;
  routeIds?: number[];
  stayKey?: string;
  day: string;
  dayNumber?: number;
  sortOrder?: number;
  destination: string;
  hotelId: number;
  canonicalHotelId?: number | null;
  providerHotelCode?: string | null;
  tboAvailabilityHotelCode?: string;
  hotelName: string;
  hotelCode?: string;
  tboRoomBatches?: unknown;
  batchSupplierQuote?: { amount: number; currency: string } | null;
  batchMealPlanQuotes?: TboBatchMealPlanQuote[];
  category: number | string;
  roomType: string;
  roomTypeBreakdown?: Array<{
    roomNumber?: number;
    roomTypeId?: number;
    roomType?: string;
  }>;
  mealPlan: string;
  mealPlanCode?: string;
  mealPlanBreakdown?: {
    breakfast?: boolean;
    lunch?: boolean;
    dinner?: boolean;
    breakfastCostPerPerson?: number;
    lunchCostPerPerson?: number;
    dinnerCostPerPerson?: number;
    totalBreakfastCost?: number;
    totalLunchCost?: number;
    totalDinnerCost?: number;
    totalMealPlanCost?: number;
  };
  totalHotelCost: number;
  totalPrice?: number;
  totalHotelTaxAmount: number;
  baseHotelCost?: number;
  hotelMarginPercentage?: number;
  hotelMarginAmount?: number;
  hotelMarginGstAmount?: number;
  hotelRoomGstAmount?: number;
  hotelMealPlanCost?: number;
  hotelMealPlanGstAmount?: number;
  tboMapFallbackApplied?: boolean;
  tboMapFallbackTargetMealPlan?: string;
  tboMapFallbackLunchRate?: number;
  tboMapFallbackLunchPerNight?: number;
  tboMapFallbackLunchTotal?: number;
  tboMapFallbackDinnerComponentPerNight?: number;
  tboMapFallbackDinnerComponentTotal?: number;
  tboMapFallbackDinnerRate?: number;
  tboMapFallbackDinnerPerNight?: number;
  tboMapFallbackDinnerTotal?: number;
  totalExtraBedCost?: number;
  totalExtraBedCostGstAmount?: number;
  totalChildWithBedCost?: number;
  totalChildWithBedCostGstAmount?: number;
  totalChildWithoutBedCost?: number;
  totalChildWithoutBedCostGstAmount?: number;
  extraBedCount?: number;
  childWithBedCount?: number;
  childWithoutBedCount?: number;
  totalRoomCost?: number;
  noOfRooms?: number;
  provider?: string; // Provider source (tbo, resavenue, hobse)
  providerDisplayName?: string;
  images?: string[];
  primaryImageUrl?: string | null;
  isPriority?: boolean;
  voucherCancelled?: boolean; // Whether voucher is cancelled

  // Original draft hotel details ID. Existing cancellation API uses this.
  itineraryPlanHotelDetailsId?: number;

  // Confirmed hotel details table ID, useful for display/debug/future use.
  confirmedItineraryPlanHotelDetailsId?: number;

  // Normalized IDs passed into existing cancel flow.
  hotelDetailsIds?: number[];

  // Optional explicit flag from backend.
  canCancelVoucher?: boolean;

    date?: string;
  // ✅ HOBSE-specific fields (optional, used if provider === "HOBSE")
  bookingCode?: string; // HOBSE booking code
  searchReference?: string;
  checkInDate?: string; // YYYY-MM-DD format
  checkOutDate?: string; // YYYY-MM-DD format
  hotelCheckInDate?: string | null;
  actualGuestArrivalAt?: string | null;
  earlyCheckIn?: boolean;
  earlyCheckInExtraPaymentApplicable?: boolean;
  earlyCheckInPaymentStatus?: string | null;
  hotelierEarlyCheckInNote?: string | null;
  previousDayBillingSynthetic?: boolean;
  previousDayBilling?: {
    date: string;
    hotelCheckInDate?: string | null;
    actualGuestArrivalAt?: string | null;
    earlyCheckInExtraPaymentApplicable?: boolean;
    earlyCheckInPaymentStatus?: string | null;
    hotelierEarlyCheckInNote?: string | null;
  };
  // ✅ Hotel distance from route location (calculated via Haversine on backend)
   hotelDistance?: string | null;
  hotelAddress?: string | null;
  cancellationPolicy?: string[];
  cancellationPoliciesText?: string;
  bookingMode?: 'LIVE_API' | 'MANUAL_APPROVAL';
  priceSource?: 'LIVE_API' | 'DATABASE' | 'LEGACY_UNKNOWN';
  priceLabel?: string;
  pricePerNight?: number;
  totalStayPrice?: number;
  numberOfNights?: number;
  nightlyRates?: Array<{
    date: string;
    baseAmount: number;
    sellAmount: number;
  }>;
  requiresHotelApproval?: boolean;
  isLiveRate?: boolean;
  isLiveBookable?: boolean;
  isSelectable?: boolean;
  approvalStatus?: 'NOT_REQUESTED' | 'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  manualConfirmationStatus?: 'NOT_STARTED' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'FAILED' | 'CANCELLED';
  isBookable?: boolean;
  externalStay?: boolean;
  availabilityStatus?: 'AVAILABLE' | 'LIVE_AVAILABLE' | 'BATCH_SEARCH_MATCH' | 'OFFLINE_APPROVAL_REQUIRED' | 'NO_SUPPLIER_AVAILABILITY' | 'NO_AVAILABILITY' | 'NOT_BOOKABLE' | 'UNAVAILABLE' | 'RESTRICTED' | 'STALE' | 'UNKNOWN';
  availabilityState?: 'AVAILABLE' | 'UNAVAILABLE' | 'RESTRICTED' | 'STALE' | 'UNKNOWN' | 'OFFLINE_APPROVAL_REQUIRED';
  availabilityMessage?: string | null;
  availableDates?: string[];
  unavailableDates?: string[];
  completeStayBookable?: boolean;
  completeStayRouteIds?: number[];
  selectionReason?: string | null;
  distanceKm?: number | null;
  distanceStatus?: 'WITHIN_RADIUS' | 'OUTSIDE_RADIUS' | 'UNKNOWN';
  distanceReference?: 'HOTSPOT' | 'DESTINATION_CENTRE' | 'ROUTE_DESTINATION' | 'UNKNOWN';
  availableAgainFrom?: string | null;
  optionKey?: string;
  selectionKey?: string;
  rateOptionId?: string;
  supplierBookingCode?: string;
  isSelected?: boolean;
  selectionOrigin?: "AUTO_SELECTED" | "USER_SELECTED" | "USER_REMOVED";
  selectionStatus?: "AVAILABLE" | "UNAVAILABLE" | "REVIEW_REQUIRED";
  selection?: {
    hotelName?: string | null;
    category?: number | null;
    provider?: string | null;
    hotelCode?: string | number | null;
    roomType?: string | null;
    mealPlan?: string | null;
    totalPrice?: number | null;
    pricePerNight?: number | null;
    currency?: string | null;
    optionKey?: string | null;
    rateOptionId?: string | null;
    rateId?: string | null;
    bookingCode?: string | null;
    searchReference?: string | null;
    searchRunId?: string | null;
    availabilityStatus?: string | null;
    status?: string;
    selectionOrigin?: string;
    selectionId?: number;
  };
  selectionId?: number;
  requiresPriceReacceptance?: boolean;
  selectedPriceSnapshot?: unknown;
  displayRoomType?: string;
  displayMealPlan?: string;
  requestedMealPlanCode?: string;
  availableMealPlanCodes?: string[];
  autoSelectionBlocked?: boolean;
  autoSelectionBlockCode?: 'REQUESTED_MEAL_PLAN_PRICE_UNAVAILABLE';
  autoSelectionBlockMessage?: string;
};

export type ItineraryHotelTab = {
  groupType: number;
  label: string;
  totalAmount: number | null;
  partialTotal?: number;
  targetAmount?: number | null;
  complete?: boolean;
  diversityScore?: number;
  repeatedAcrossGroupsHotelIds?: string[];
  sameOptionAcrossGroups?: string[];
  duplicateWithinPackageHotelIds?: string[];
  repeatedFromGroups?: number[];
  stayResults?: Array<{
    stayKey: string;
    parentRouteId: number;
    routeIds: number[];
    destination: string;
    checkInDate: string;
    checkOutDate: string;
    nights: number;
    state: 'SELECTED' | 'OFFLINE_FALLBACK' | 'UNAVAILABLE';
    reason?: string;
    totalPrice?: number;
  }>;
};

export type HotelSelectionViewStatus = 'SELECTED' | 'UNRESOLVED' | 'UNAVAILABLE';

export type ItineraryHotelSelectedView = {
  provider: string | null;
  canonicalHotelId: number | null;
  providerHotelCode: string | null;
  hotelCode: string | null;
  hotelName: string | null;
  category?: string | null;
  roomType: string | null;
  mealPlan: string | null;
  selectionKey: string | null;
  rateOptionId: string | null;
  supplierBookingCode: string | null;
  pricePerNight: number;
  totalPrice: number;
  selectedPriceSnapshot: Record<string, unknown> | null;
};

export type ItineraryHotelSelectionRouteState = {
  routeId: number;
  routeDate: string;
  selectionStatus: HotelSelectionViewStatus;
  selected: (ItineraryHotelSelectedView & {
    authoritativeParentRouteId?: number;
    authoritativeRouteIds?: number[];
    authoritativeCheckInDate?: string;
    authoritativeCheckOutDate?: string;
    roomRate?: number;
    noOfRooms?: number;
    roomCount?: number;
    totalRooms?: number;
  }) | null;
};

export type ItineraryHotelSelectionGroupState = {
  groupType: number;
  label: string;
  totalAmount: number | null;
  selectionStatus: HotelSelectionViewStatus;
  routes: ItineraryHotelSelectionRouteState[];
};

export type HotelAvailabilityMeta = {
  houseboatPreferences?: Record<number, boolean>;
  inventorySearchRunId?: string;
  /** Complete route/day inventory shared by every recommendation pane. */
  sharedHotelInventory?: ItineraryHotelRow[];
  authoritativeRecommendationRows?: ItineraryHotelRow[];
  vsrHotelCardLimit?: number;
  hasSupplierHotels: boolean;
  supplierHotelCount: number;
  placeholderRowCount: number;
  totalSearchRoutes: number;
  emptySearchRoutes: number;
  isPlaceholderOnly: boolean;
  message: string;
  availabilityState?: "NOT_CHECKED" | "CHECKING" | "FRESH" | "STALE" | "PARTIAL" | "FAILED";
  recommendationAlgorithm?: "v1" | "v2";
  recommendationGeneration?: {
    version: "v1" | "v2";
    algorithm: "LEGACY_PRICE_PACKAGE" | "TARGET_PRICE_DIVERSITY_BEAM_SEARCH";
    searchRunId?: string;
    generatedAt?: string;
    warnings: string[];
  };
  searchRunId?: string;
  checkedAt?: string;
  expiresAt?: string | null;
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
  unavailableSelectionCount?: number;
  earlyArrivalMarkers?: Array<{
    routeId: number;
    groupType: number;
    blockedFromDate: string;
    location: string;
  }>;
};

export type ItineraryHotelIndexEntry = {
  provider?: string;
  hotelId?: number | string;
  hotelCode?: string;
  hotelName: string;
  hotelDropdownBookable?: boolean;
  category?: number | string;
  groupType?: number;
  routeId?: number;
  date?: string;
};

export type HotelRoomBatchPrice = {
  batchIndex: number;
  roomCount: number;
  roomType: string;
  amount: number;
  currency: string;
};

export type HotelAvailabilityChange = {
  changeType: string;
  bookingTermChanges?: Array<{ label: string; previous: string; current: string }>;
  selectionId?: number;
  requiresAcceptance?: boolean;
  routeId: number;
  day?: number | string | null;
  date?: string | null;
  destination?: string | null;
  groupType: number;
  previous?: Record<string, unknown> | null;
  current?: (Record<string, unknown> & {
    roomBatchPrices?: HotelRoomBatchPrice[];
    roomBatchPriceNights?: number;
  }) | null;
  previousPrice?: number | null;
  currentPrice?: number | null;
  priceDelta?: number | null;
  selectionOrigin?: string;
};

export type HotelAvailabilityChangeSummary = {
  hasChanges: boolean;
  totalChanges: number;
  changes: HotelAvailabilityChange[];
  previewId?: string;
};

export type VehicleCostBreakdownItem = {
  label: string;
  amount: string | number;
};

export type ItineraryVehicleRow = {
  vendorName: string | null;
  branchName: string | null;
  vehicleOrigin: string | null;
  totalQty: string;
  totalAmount: string;
  vehicleId?: number | null;
  vehicleIds?: number[];
  vehicleNumber?: string | null;
  vehicleNumbers?: string[];
  availableVehicleCount?: number;
  vehicleRegistrationNumber?: string | null;
  vehicleRegistrationStateCode?: string | null;
  vehicleRegistrationStateName?: string | null;

  // vehicle/vendor identity returned by the backend
  vendorEligibleId?: number;
  vendorId?: number;
  vendorBranchId?: number;
  vendorVehicleTypeId?: number;
  vehicleTypeId?: number;
  vehicleTypeName?: string;
  isAssigned?: boolean;
  rateAvailable?: boolean;
  missingRateTypes?: Array<'Local' | 'Outstation'>;
  rateAvailabilityMessage?: string | null;

  // per-vehicle charges (optional; fill from API)
  rentalCharges?: number | string;
  tollCharges?: number | string;
  parkingCharges?: number | string;
  driverCharges?: number | string;
  permitCharges?: number | string;
  before6amDriver?: number | string;
  before6amVendor?: number | string;
  after8pmDriver?: number | string;
  after8pmVendor?: number | string;
  breakdown?: VehicleCostBreakdownItem[];

  // UI fields for the image + distance row
  dayLabel?: string; // "Day-1 | 28 Nov 2025 | Outstation"
  fromLabel?: string; // "CHENNAI INTERNATIONAL AIRPORT"
  toLabel?: string; // "CHENNAI"
  packageLabel?: string; // "Outstation - 250KM"
  col1Distance?: string; // "30.22 KM"
  col1Duration?: string; // "0 Min"
  col2Distance?: string; // "0.00 KM"
  col2Duration?: string; // "0 Min"
  col3Distance?: string; // "30.22 KM"
  col3Duration?: string; // "0 Min"
  imageUrl?: string | null; // vehicle image if you ever have it
};

export type PackageIncludes = {
  description: string | null;
  houseBoatNote: string | null;
  rateNote: string | null;
  vehicleTermsCondition?: string | null;
};

export type EntryTicketTravellerBreakdown = {
  type: "adult" | "child" | "infant";
  label: string;
  quantity: number;
  unitCost: number;
  total: number;
};

export type EntryTicketBreakdown = {
  dayNumber: number;
  date: string | null;
  locationId: number;
  hotspotId: number;
  routeHotspotId: number;
  locationName: string;
  total: number;
  entryTicketRequired: boolean;
  nationality: number;
  travellers: EntryTicketTravellerBreakdown[];
};

export type CostBreakdown = {
  // Hotel costs
  hotelPresentation?: {
    roomCount: number;
    roomPaxCount: number;
    roomRatePerNight: number;
    oneNightRoomCost: number;
    roomCost: number;
    roomCostPerPerson: number;
    breakfastCost: number;
    extraBedCount: number;
    extraBedCost: number;
    childWithBedCost: number;
    childWithoutBedCost: number;
    hotelMarginPercentage: number;
    hotelMarginCost: number;
    serviceTax: number;
    grandTotal: number;
  } | null;
  totalRoomCost?: number | null;
  roomCostPerPerson?: number | null;
  hotelPaxCount?: number | null;
  totalAmenitiesCost?: number | null;
  extraBedCost?: number | null;
  childWithBedCost?: number | null;
  childWithoutBedCost?: number | null;
  hotelPricingSource?: "selected_hotel_rate" | "persisted_draft" | null;
  selectedHotelRateTotal?: number | null;
  hotelRateBreakdown?: Array<{
    routeId: number;
    currency?: string;
    date?: string | null;
    provider: string;
    hotelCode: string;
    hotelName: string;
    bookingCode?: string;
    searchReference?: string;
    roomId?: string;
    rateId?: string;
    groupType?: number;
    roomType?: string;
    mealPlan?: string;
    checkInDate?: string;
    checkOutDate?: string;
    baseAmount: number;
    roomGstAmount: number;
    marginAmount: number;
    marginGstAmount: number;
    totalAmount: number;
    extraBedCount?: number;
    extraBedRate?: number;
    extraBedAmount?: number;
    childWithBedCount?: number;
    childWithBedRate?: number;
    childWithBedAmount?: number;
    childWithoutBedCount?: number;
    childWithoutBedRate?: number;
    childWithoutBedAmount?: number;
    extraChildCount?: number;
    extraChildRate?: number;
    extraChildAmount?: number;
    tboMapFallbackApplied?: boolean;
    tboMapFallbackTargetMealPlan?: string;
    tboMapFallbackLunchRate?: number;
    tboMapFallbackLunchTotal?: number;
    tboMapFallbackDinnerRate?: number;
    tboMapFallbackDinnerTotal?: number;
  }>;
  hotelRoomBaseCost?: number | null;
  hotelRoomGstCost?: number | null;
  hotelMarginCost?: number | null;
  hotelMarginGstCost?: number | null;
  hotelMealPlanCost?: number | null;
  hotelMealPlanGstCost?: number | null;
  hotelMealPlanAllocatedCost?: number | null;
  tboMapFallbackDinnerRate?: number | null;
  tboMapFallbackDinnerCost?: number | null;
  tboMapFallbackBreakfastRate?: number | null;
  tboMapFallbackBreakfastCost?: number | null;
  tboMapFallbackDinnerComponentCost?: number | null;
  tboMapFallbackTargetMealPlan?: string | null;
  tboMapFallbackLunchRate?: number | null;
  tboMapFallbackLunchCost?: number | null;
  totalHotelAmount?: number | null;

  // Vehicle costs
  totalVehicleCost: number | null;
  totalVehicleAmount: number | null;
  totalVehicleQty?: number | null;

  // Activity/Guide costs
  totalGuideCost?: number | null;
  totalHotspotCost?: number | null;
  entryTicketBreakdown?: EntryTicketBreakdown[];
  totalActivityCost?: number | null;

  // Final calculations
  additionalMargin: number | null;
  totalAmount: number | null;
  couponDiscount: number | null;
  agentMargin: number | null;
  totalRoundOff: number | null;
  netPayable: number | null;
  companyName: string | null;
};

// ----------------- Main API response types -----------------

export type ItineraryPlanRouteOption = {
  label?: string;
  routeName?: string;
  quoteId?: string;
  quotationNo?: string;
  quotation_no?: string;
  routeQuoteId?: string;
  itinerary_quote_ID?: string;
  itinerary_quote_id?: string;
  quote_id?: string;
};

export type VehicleSelectionSource = "auto" | "manual";

export type VehicleSelection = {
  vehicleTypeId: number;
  selectedVendorEligibleId: number | null;
  assignedVendorEligibleIds: number[];
  selectionSource: VehicleSelectionSource;
};
export type VehiclePricingStateStatus = "READY" | "FAILED" | "NOT_REQUIRED" | "RECOVERY_REQUIRED";

export type VehiclePricingState = {
  status: VehiclePricingStateStatus;
  requestedVehicleTypeCount: number;
  usableVehicleDetailCount: number;
  selectedVehicleTypeCount: number;
  requiredSelectionCount: number;
  failureReason?: string;
};

export type AutomaticSightseeingRun = {
  id: number;
  state: "queued" | "running" | "finished" | "blocked";
  placed?: number[];
  missing?: number[];
  reason?: string;
  unresolved?: { days: number[]; reason: string }[];
  applied?: boolean;
  usedAi?: boolean;
  issue?: string;
};

export type ItineraryDetailsResponse = {
  onlineHotelCheckout?: { paymentEnabled: boolean; holdEnabled: boolean; state: string } | null;
  automaticOptimization?: { enabled: boolean; selectionEnabled?: boolean; run: AutomaticSightseeingRun | null };
  selectedHotelGroupType?: number | null;
  quoteRevision?: {
    historical: boolean;
    extraNightUndo?: import('@/services/elasticSmartAddContract').NightUndoReceipt;
    entries: Array<{
      quoteId: string;
      number: number;
      reasons: string[];
      changedAt: string;
      changedBy: string | null;
      overallCost: string | null;
      current: boolean;
    }>;
  };
  status?: string;
  agentSellingProfit?: number;
  mealPlan?: string | null;
  vehiclePricingState?: VehiclePricingState | null;
  // planId for routing back to create-itinerary
  planId?: number;

  // Continue Planning chain
  continuedFromPlanId?: number | null;
  continuedFromQuoteId?: string | null;
  continuationRootQuoteId?: string | null;

  itineraryPreference?: number;
  routeOptions?: ItineraryPlanRouteOption[];
  suggestedRoutes?: ItineraryPlanRouteOption[];
  siblingRoutes?: ItineraryPlanRouteOption[];
  confirmed_itinerary_plan_ID?: number;
  guideForItinerary?: number;
  isConfirmed?: boolean;
  special_instructions?: string | null;
  specialInstructions?: string | null;
  special_instruction?: string | null;
  specialInstruction?: string | null;
  transport_early_arrival_option?: string | null;
  transport_early_arrival_hotel_name?: string | null;
  transport_early_arrival_location_name?: string | null;
  transport_early_arrival_rest_minutes?: number | null;
  earlyArrivalPreferenceMessage?: string | null;
  quoteId: string;
  dateRange: string;
  dayCount?: number;
  nightCount?: number;
  roomCount: number;
  extraBed: number;
  childWithBed: number;
  childWithoutBed: number;
  adults: number;
  children: number;
  infants: number;
  overallCost: string | number; // API is giving "15000.00"
meal_plan_code?: string | null;

// Guest food preference from backend
food_type?: string | null;
foodType?: string | null;
food_type_name?: string | null;
foodTypeName?: string | null;
guest_food_preference?: string | null;
guestFoodPreference?: string | null;
guest_food_preference_name?: string | null;
guestFoodPreferenceName?: string | null;

days: ItineraryDay[];

  // VEHICLES
  vehicles: ItineraryVehicleRow[];
  vehicleSelections?: VehicleSelection[];
  vehicleRateAvailability?: Array<{
    vehicleTypeId: number;
    vehicleTypeName: string;
    message: string;
  }>;

  packageIncludes: PackageIncludes;
  costBreakdown: CostBreakdown;
};

// response shape from /itineraries/hotel_details/:quoteId
export type ItineraryHotelDetailsResponse = {
  mealPlanCode?: string | null;
  quoteId?: string;
  planId?: number;
  hotelRatesVisible: boolean;
  showHotelMargins?: boolean;
  hotelTabs: ItineraryHotelTab[];
  hotelSelectionState?: ItineraryHotelSelectionGroupState[];
  hotels: ItineraryHotelRow[];
  /** Identity-only hotel options used by the day header selector. */
  hotelIndex?: ItineraryHotelIndexEntry[];
  restrictedHotels?: ItineraryHotelRow[];
  hotelAvailability?: HotelAvailabilityMeta;
  recommendationAlgorithm?: 'v1' | 'v2';
  recommendationGeneration?: {
    version: 'v1' | 'v2';
    algorithm: 'LEGACY_PRICE_PACKAGE' | 'TARGET_PRICE_DIVERSITY_BEAM_SEARCH';
    searchRunId?: string;
    generatedAt?: string;
    warnings: string[];
  };
  pagination?: Record<number, { hasMore: boolean; page: number; pageSize: number; total: number }>;
  routePagination?: Record<string, { hasMore: boolean; page: number; pageSize: number; total: number; groupType: number }>;
};

export type ConfirmedHotelResponseShape = {
  quoteId?: string;
  planId?: number;
  hotelRatesVisible?: boolean;
  showHotelMargins?: boolean;
  hotelTabs?: ItineraryHotelTab[];
  hotelSelectionState?: ItineraryHotelSelectionGroupState[];
  hotels?: any[];
  hotelAvailability?: HotelAvailabilityMeta;
};

export interface ItineraryDetailsProps {
  readOnly?: boolean;
  presentationMode?: 'standard' | 'confirmed';
}

