// REPLACE-WHOLE-FILE: src/services/itinerary.ts
import { api } from "@/lib/api";
import type { ItineraryDetailsResponse, ItineraryHotelDetailsResponse } from "@/pages/itinerary-details/itinerary-details.types";
import {
  downloadAuthenticatedFile,
  fetchPdfDocument,
} from "./itineraryPdf";
export type { PdfDocumentOptions, PdfDocumentResult } from "./itineraryPdf";
import type { PdfDocumentOptions, PdfDocumentResult } from "./itineraryPdf";
import { itineraryRouteActions } from "./itineraryRouteActions";

// Share concurrent checks for the same quote so lifecycle callers cannot
// create competing reconciliation previews.
const inFlightHotelAvailabilityRequests = new Map<string, Promise<unknown>>();

// VSR is the UI name for the TBO supplier. Keep the internal supplier name
// out of browser request payloads; the API normalizes VSR back to TBO.
const providerForHotelRequest = (provider: unknown): string => {
  const normalized = String(provider ?? "").trim().toLowerCase();
  return normalized === "tbo" ? "vsr" : normalized;
};

import {
  addIncidentalExpense,
  deleteIncidentalHistory,
  downloadHotelVoucherPdf,
  downloadInvoicePdf,
  downloadPluckCardPdf,
  downloadVehicleVoucherPdf,
  downloadVoucherPdf,
  getAccountsItineraries,
  getCancelledItineraries,
  getConfirmedAgents,
  getConfirmedGuideAssignments,
  getConfirmedItineraries,
  getConfirmedItineraryDetails,
  getConfirmedLocations,
  getHotelInfo,
  getIncidentalAvailableComponents,
  getIncidentalAvailableMargin,
  getIncidentalHistory,
  getInvoiceData,
  getLatestAgents,
  getLatestLocations,
  getPluckCardData,
  getPluckCardDataByConfirmedId,
  getRoomAvailability,
  getVoucherDetails,
  searchHotels,
  searchTboRoomBatches,
  cancelConfirmedGuideSlot,
  type AccountsItineraryListParams,
  type CancelledItineraryListParams,
  type ConfirmedItineraryListParams,
  type HotelSearchParams,
  type TboBatchSearchParams,
} from "./itineraryBackOffice";

export type ItinerarySaveType =
  | "itineary_basic_info"
  | "itineary_basic_info_with_optimized_route"
  | undefined;

export type ItineraryClipboardMode = "recommended" | "highlights" | "para";

export type LearnRoadEstimate = { km: number; minutes: number };
export type LearnTimeline = { road: LearnRoadEstimate | null; stops: {
  id: number | null; name: string; kind: string; start: number | null; end: number | null; priority: number | null;
  fixed: boolean; windows?: { start: number; end: number }[];
}[] };
export type LearnComparison = {
  decisionId: number; saved: boolean; rolledBack: boolean; reason: string;
  before: LearnRoadEstimate | null; after: LearnRoadEstimate | null;
  winner?: 'saved' | 'rules' | 'reuse' | 'ai' | 'manual'; candidateSource?: 'rules' | 'reuse' | 'ai' | 'manual';
  baselineIssue?: string | null; rulesIssue?: string | null; candidateIssue?: string | null;
  days: { day: number; date: string; rules: boolean; baseline: LearnTimeline; reviewed: LearnTimeline;
    savedBefore?: LearnTimeline; deterministic?: LearnTimeline | null; candidate?: LearnTimeline | null; persisted?: LearnTimeline;
    changes: { name: string; type: string; reason: string }[] }[];
};

export type RouteMetrics = {
  km: number | null; driveMinutes: number | null; waitingMinutes: number | null;
  arrival: number | null; marginMinutes: number | null;
};
export type LearnSelection = {
  nightRouteDecision?: string;
  skipCheckAt?: string;
  needsSkipCheck?: boolean;
  runId: number | null; version: string | null; source: string;
  metrics: RouteMetrics; previousMetrics?: RouteMetrics;
  selected: { id: number; name: string; reason: string; source: string; score: number | null; locked: boolean;
    details?: string[]; fit?: string; originalReasonMissing?: boolean; replayed?: boolean; admissionPending?: boolean;
    nightDecision?: string }[];
  rejected: { id: number; name: string; reason: string; reasonCode?: string }[];
  history: { id: number; createdAt: string; changed: boolean }[];
};
export type LearnMapContext = { quoteId: string; day: number; versions: { id: number; label: string }[]; selection?: LearnSelection };
export type HotspotScenarioMarkdownResponse = {
  selection?: LearnSelection;
  mapVersions?: LearnMapContext['versions'];
  quoteId: string;
  dayNo: number | null;
  markdown: string;
  sourceFile: string;
  heading: string;
  comparison?: LearnComparison;
};

export type HotelArrivalPolicyRequest = {
  itineraryPlanId?: number;
  itineraryRouteId?: number;
  routeDayNumber?: number;
  routeDate?: string;
  arrivalDateTime?: string;
  arrivalCityName?: string;
  routeSourceCityName?: string;
  nightStayCityName?: string;
  arrivalCityId?: number;
  routeSourceCityId?: number;
  nightStayCityId?: number;
  previousDayBillingDecisionProvided?: boolean;
  previousDayBillingConfirmed?: boolean;
};

export type HotelArrivalPolicyResponse = {
  resolutionStatus: string;
  arrivalWindow: string;
  requiresPreviousDayBillingConfirmation: boolean;
  shouldOpenHotelSearch: boolean;
  hotelSearchMode: "SAME_DAY" | "PREVIOUS_DAY";
  hotelFlowAction: "DIRECT_HOTEL" | "DIRECT_SIGHTSEEING";
  deferHotelToEndOfDay: boolean;
  goToHotelImmediately: boolean;
  effectiveCheckInDate: string;
  effectiveCheckOutDate: string;
  sameCityArrival: boolean;
  normalizationApplied: boolean;
  message?: string;
  debug?: Record<string, unknown>;
};

export interface StayExtensionPreviewRequest {
  routeId: number;
  provider: 'staah' | 'axisrooms' | 'tbo' | 'offline';
  hotelCode: string;
  hotelName?: string;
  roomId?: string;
  rateId?: string;
  roomType?: string;
  mealPlan?: string;
  checkInDate: string;
  groupType?: number;
  roomSelections?: Array<Record<string, unknown>>;
}

export interface StayExtensionPreviewResponse {
  canBookSingleNight: boolean;
  canBookMultiNight: boolean;
  blocked: boolean;
  provider: 'staah' | 'axisrooms' | 'tbo' | 'offline';
  hotelName?: string;
  roomType?: string;
  mealPlan?: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  routeIds: number[];
  stayKey?: string;
  restrictionConflicts: Array<{
    date?: string;
    type: string;
    message: string;
  }>;
  warnings: Array<{
    type: string;
    message: string;
  }>;
  nightlyRates: Array<{
    date: string;
    amountAfterTax: number;
    baseAmount?: number;
    extraAdultCount?: number;
    extraChildCount?: number;
    extraAdultRate?: number;
    extraChildRate?: number;
  }>;
  totalAmountAfterTax: number;
  continuityStatus?: 'EXACT' | 'MIXED_ROOM_MEAL' | 'BLOCKED';
  continuityWarning?: {
    type: 'ROOM_MEAL_MISMATCH';
    message: string;
    existing?: string;
    selected?: string;
  };
}

export interface HotelIntentPreviewSelection {
  routeId: number;
  routeDate: string;
  provider: string;
  hotelCode: string;
  providerHotelCode?: string;
  canonicalHotelId?: number | null;
  hotelId?: number | null;
  hotelName: string;
  roomType: string;
  mealPlan: string;
  selectedRateOptionId?: string;
  rateOptionId?: string;
  optionKey?: string;
  selectionKey?: string;
  supplierBookingCode?: string;
  roomId?: string | number;
  roomTypeId?: number;
  rateId?: string | number;
  pricePerNight: number;
  totalPrice: number;
  currency: string;
  [key: string]: unknown;
}

export interface HotelIntentPreviewResponse {
  roomBatchPrices?: import("@/pages/itinerary-details/itinerary-details.types").HotelRoomBatchPrice[];
  status: 'AVAILABLE' | 'NO_AVAILABILITY' | 'REFRESH_FAILED' | 'SEARCH_REQUIRED';
  checkedRateSearchedAt?: string;
  checkedRateExpiresAt?: string | null;
  retryable?: boolean;
  message?: string;
  code?: string;
  planId?: number;
  groupType?: number;
  selectionIntent?: 'HOTEL' | 'ROOM_TYPE' | 'MEAL_PLAN' | 'RATE_OPTION';
  affectedRouteIds?: number[];
  canBookSingleNight?: boolean;
  canBookMultiNight?: boolean;
  blocked?: boolean;
  reason?: string;
  failedDates?: string[];
  failedIdentity?: Record<string, unknown>;
  searchRunId?: string;
  restriction?: Partial<StayExtensionPreviewResponse>;
  restrictionConflicts?: Array<{ date?: string; type: string; message: string }>;
  warnings?: Array<{ type: string; message: string }>;
  logicalStay?: {
    routeIds: number[];
    stayDates: string[];
    nights: number;
    checkInDate: string;
    checkOutDate: string;
    stayKey?: string;
  };
  selections?: HotelIntentPreviewSelection[];
}

export interface HotelSelectionCostPreviewResponse {
  temporary: true;
  pricingSource: "selected_hotel_rate";
  projectedHotelAmount: number;
  selectedHotelBreakdown?: NonNullable<ItineraryDetailsResponse["costBreakdown"]["hotelRateBreakdown"]>;
  itinerary: ItineraryDetailsResponse;
}

export type HotspotAnchorPayload = {
  anchorType?: "after_travel" | "BETWEEN_ROWS";
  anchorIndex?: number;
};

export type MatrixPreferredSlotPayload = {
  fromHotspotId?: number;
  toHotspotId?: number;
  slotIndex?: number;
  source?: "BEST_FIT";
};

export type ManualFitHerePreviewPayload = {
  routeId: number;
  selectedHotspotId: number;
  anchor: any;
  allowP3Removal?: boolean;
  allowP1P2Removal?: boolean;
};

export type ManualFitHereAutoPreviewPayload = {
  routeId: number;
  selectedHotspotId: number;
  anchors: any[];
  allowP3Removal?: boolean;
  allowP1P2Removal?: boolean;
};

export type LatestItineraryListRow = {
  modify: number;
  itinerary_quote_ID: string | null;
  itinerary_booking_ID: string | number | null;
  arrival_location: string;
  departure_location: string;
  username: string;
  trip_start_date_and_time: string;
  trip_end_date_and_time: string;
  createdon: string;
  itinerary_preference: number;
  no_of_days_and_nights: string;
  total_adult: number;
  total_children: number;
  total_infants: number;
};

type LatestItineraryParams = {
  page: number;            // 1-based
  pageSize: number;        // length
  search?: string;
  startDate?: string;      // "DD/MM/YYYY" (from filter)
  endDate?: string;        // "DD/MM/YYYY"
  sourceLocation?: string; // arrival_location
  destinationLocation?: string; // departure_location
  agentId?: number | null;
  staffId?: number | null;
};

export const ItineraryService = {
async createPublicLink(itineraryPlanId: number, groupType: number) {
  return api("public-itinerary-links", {
    method: "POST",
    body: {
      itineraryPlanId,
      groupType,
    },
  });
},

async getPublicItinerary(token: string) {
  return api(
    `public-itinerary-links/${encodeURIComponent(token)}`,
    {
      method: "GET",
      auth: false,
      cache: "no-store",
    },
  );
},

  async fetchPdfDocument(
    path: string,
    fallbackFileName: string,
    options: PdfDocumentOptions = {},
  ): Promise<PdfDocumentResult> {
    return fetchPdfDocument(path, fallbackFileName, options);
  },

  async downloadAuthenticatedFile(path: string, fallbackFileName: string) {
    return downloadAuthenticatedFile(path, fallbackFileName);
  },

  async create(data: any, type?: ItinerarySaveType) {
    const url = type
      ? `itineraries/?type=${encodeURIComponent(type)}`
      : "itineraries";
    return api(url, {
      method: "POST",
      body: data,
    });
  },

  async update(id: number, data: any, type?: ItinerarySaveType) {
    const url = type
      ? `itineraries/${id}?type=${encodeURIComponent(type)}`
      : `itineraries/${id}`;

    return api(url, {
      method: "PUT",
      body: data,
    });
  },

  async getOne(id: number) {
    return api(`itineraries/edit/${id}`, {
      method: "GET",
    });
  },

  async saveReusableTemplate(planId: number, templateName?: string) {
    return api("itineraries/templates/save", {
      method: "POST",
      body: { planId, templateName },
    });
  },

  async getReusableTemplateMatch(
    sourceLocation: string,
    destinationLocation: string,
    dayCount: number,
  ) {
    const qs = new URLSearchParams();
    qs.set("sourceLocation", sourceLocation);
    qs.set("destinationLocation", destinationLocation);
    qs.set("dayCount", String(dayCount));
    qs.set("scope", "routes");

    return api(`itineraries/templates/match?${qs.toString()}`, {
      method: "GET",
      cache: "no-store",
    });
  },

  // ---------------------------------------------------------------------------
  // Latest itineraries listing (SP-free Prisma API)
  // Maps React pagination -> DataTables-style query params
  // ---------------------------------------------------------------------------
  async getLatest(params: LatestItineraryParams) {
    const { page, pageSize } = params;
    const start = (page - 1) * pageSize;
    const length = pageSize;

    const qs = new URLSearchParams();

    // DataTables-style params
    qs.set("draw", "1");
    qs.set("start", String(start));
    qs.set("length", String(length));

    if (params.search && params.search.trim()) {
      qs.set("search[value]", params.search.trim());
    }

    if (params.startDate) qs.set("start_date", params.startDate);
    if (params.endDate) qs.set("end_date", params.endDate);

    if (params.sourceLocation) {
      qs.set("source_location", params.sourceLocation);
    }
    if (params.destinationLocation) {
      qs.set("destination_location", params.destinationLocation);
    }

    if (params.agentId != null && params.agentId > 0) {
      qs.set("agent_id", String(params.agentId));
    }
    if (params.staffId != null && params.staffId > 0) {
      qs.set("staff_id", String(params.staffId));
    }

    const url = `itineraries/latest?${qs.toString()}`;

    return api(url, {
      method: "GET",
      redirectOnForbidden: false,
    });
  },

  async getDetails(quoteId: string, groupType?: number) {
    const url = groupType !== undefined 
      ? `itineraries/details/${encodeURIComponent(quoteId)}?groupType=${groupType}`
      : `itineraries/details/${encodeURIComponent(quoteId)}`;
    return api(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });
  },

  async saveHotelRecommendation(planId: number, groupType: number): Promise<ItineraryDetailsResponse> {
    return api(`itineraries/${planId}/hotel-recommendation`, {
      method: "PATCH",
      body: { groupType },
      redirectOnForbidden: false,
    });
  },

  async getGuideAssignments(planId: number) {
    return api(`itineraries/${planId}/guides`, {
      method: "GET",
      cache: "no-store",
    });
  },

  async getGuideAssignmentOptions(planId: number, routeGuideId?: number) {
    const suffix = routeGuideId ? `?routeGuideId=${routeGuideId}` : "";
    return api(`itineraries/${planId}/guides/options${suffix}`, {
      method: "GET",
      cache: "no-store",
    });
  },

  async saveGuideAssignment(
    planId: number,
    data: {
      routeGuideId?: number;
      routeId?: number;
      routeDate?: string;
      guideType?: number;
      guideLanguage: number;
      guideSlots?: number[];
    },
  ) {
    return api(`itineraries/${planId}/guides`, {
      method: "POST",
      body: data,
    });
  },

  async deleteGuideAssignment(planId: number, routeGuideId: number, routeId?: number) {
    const suffix = routeId ? `?routeId=${routeId}` : "";
    return api(`itineraries/${planId}/guides/${routeGuideId}${suffix}`, {
      method: "DELETE",
    });
  },

  async buildPermitsSync(planId: number) {
    return api(`itineraries/${planId}/permit-build-sync`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });
  },

  async buildVehiclesSync(planId: number) {
    return api(`itineraries/${planId}/vehicle-build-sync`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });
  },

  async getHotelDetails(
    quoteId: string,
    page?: number,
    pageSize?: number,
    groupType?: number,
    itineraryRouteId?: number,
  ): Promise<ItineraryHotelDetailsResponse> {
    const qs = new URLSearchParams();
    if (page && page > 0) qs.set("page", String(page));
    if (pageSize && pageSize > 0) qs.set("pageSize", String(pageSize));
    if (groupType && groupType > 0) qs.set("groupType", String(groupType));
    if (itineraryRouteId && itineraryRouteId > 0) qs.set("itineraryRouteId", String(itineraryRouteId));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}${suffix}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });
  },

  async getPersistedHotelDetails(
    quoteId: string,
    page?: number,
    pageSize?: number,
    groupType?: number,
    itineraryRouteId?: number,
    includeInventory?: boolean,
  ): Promise<ItineraryHotelDetailsResponse> {
    const qs = new URLSearchParams();
    if (page && page > 0) qs.set("page", String(page));
    if (pageSize && pageSize > 0) qs.set("pageSize", String(pageSize));
    if (groupType && groupType > 0) qs.set("groupType", String(groupType));
    if (itineraryRouteId && itineraryRouteId > 0) qs.set("itineraryRouteId", String(itineraryRouteId));
    if (includeInventory) qs.set("includeInventory", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/persisted${suffix}`, {
      method: "GET",
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
  },

  async checkHotelAvailability(quoteId: string, reconciliation = false, reset = false) {
    const requestKey = `${String(quoteId).trim()}|${reconciliation ? "reconciliation" : "normal"}|${reset ? "reset" : "no-reset"}`;
    const inFlight = inFlightHotelAvailabilityRequests.get(requestKey);
    if (inFlight) return inFlight;

    const request = api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/check-availability`, {
      method: "POST",
      body: { ...(reconciliation ? { reconciliation: true } : {}), ...(reset ? { reset: true } : {}) },
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
    inFlightHotelAvailabilityRequests.set(requestKey, request);
    void request.then(
      () => {
        if (inFlightHotelAvailabilityRequests.get(requestKey) === request) inFlightHotelAvailabilityRequests.delete(requestKey);
      },
      () => {
        if (inFlightHotelAvailabilityRequests.get(requestKey) === request) inFlightHotelAvailabilityRequests.delete(requestKey);
      },
    );
    return request;
  },

  async removeHotelSelection(quoteId: string, hotelDetailsId: number) {
    return api<{ removed: boolean; hotelDetailsId: number; routeIds: number[]; groupType: number }>(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/remove`, {
      method: "POST",
      body: { hotelDetailsId },
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
  },

  async acknowledgeHotelAvailabilityChanges(quoteId: string, selectionIds: number[], previewId?: string) {
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/acknowledge-changes`, {
      method: "POST",
      body: { selectionIds, ...(previewId ? { previewId } : {}) },
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    }) as Promise<{
      appliedCount: number;
      selectionIds: number[];
      previewId?: string;
      hotelDetails?: ItineraryHotelDetailsResponse;
      financialSummary?: {
        overallCost?: number | null;
        costBreakdown?: ItineraryDetailsResponse["costBreakdown"] | null;
      };
    }>;
  },

  async refreshSelectedHotelRates(
    quoteId: string,
    payload: { routeId: number; provider: string; hotelCode: string },
  ) {
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/selected-hotel-refresh`, {
      method: "POST",
      body: { ...payload, provider: providerForHotelRequest(payload.provider) },
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
  },

  async selectHotelIntent(payload: {
    planId: number;
    routeId: number;
    groupType: number;
    selectionIntent: 'HOTEL' | 'ROOM_TYPE' | 'MEAL_PLAN' | 'RATE_OPTION';
    provider?: string;
    hotelCode?: string;
    providerHotelCode?: string;
    hotelName?: string;
    hotelId?: number;
    canonicalHotelId?: number;
    roomTypeId?: number;
    roomType?: string;
    mealPlanCode?: string;
    rateOptionId?: string;
    optionKey?: string;
    selectionKey?: string;
    bookingCode?: string;
    searchReference?: string;
    pricePerNight?: number;
    totalPrice?: number;
    roomId?: string | number;
    rateId?: string;
    ratePlanId?: string;
    searchRunId?: string;
    reusePreviewSnapshot?: boolean;
    isRefundable?: boolean | null;
    IsRefundable?: boolean | null;
    expectedBatchFare?: { amount: number | null; currency: string };
    routeDate?: string;
    tboRoomNightBreakdown?: Array<Record<string, unknown>>;
  }) {
    console.log('[HotelIntent] POST /itineraries/hotels/select-intent', {
      selectionIntent: payload.selectionIntent,
      planId: payload.planId,
      routeId: payload.routeId,
      groupType: payload.groupType,
      provider: providerForHotelRequest(payload.provider),
      hotelCode: payload.hotelCode,
      providerHotelCode: payload.providerHotelCode,
      roomType: payload.roomType,
      mealPlanCode: payload.mealPlanCode,
      rateOptionId: payload.rateOptionId,
    });
    return api('itineraries/hotels/select-intent', {
      method: 'POST',
      body: { ...payload, provider: providerForHotelRequest(payload.provider) },
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
  },

  async previewHotelIntent(payload: {
    planId: number;
    routeId: number;
    groupType: number;
    selectionIntent: 'HOTEL' | 'ROOM_TYPE' | 'MEAL_PLAN' | 'RATE_OPTION';
    provider?: string;
    hotelCode?: string;
    providerHotelCode?: string;
    hotelId?: number;
    canonicalHotelId?: number;
    roomTypeId?: number;
    hotelName?: string;
    roomType?: string;
    mealPlanCode?: string;
    rateOptionId?: string;
    optionKey?: string;
    selectionKey?: string;
    bookingCode?: string;
    searchReference?: string;
    pricePerNight?: number;
    totalPrice?: number;
    roomId?: string | number;
    rateId?: string;
    ratePlanId?: string;
    searchRunId?: string;
    reuseCheckedRateOnly?: boolean;
    routeDate?: string;
  }, signal?: AbortSignal) {
    return api('itineraries/hotels/select-intent-preview', {
      method: 'POST',
      signal,
      body: { ...payload, provider: providerForHotelRequest(payload.provider) },
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    }) as Promise<HotelIntentPreviewResponse>;
  },

  async getOfflineHotelCatalogue(quoteId: string, routeId: number, signal?: AbortSignal) {
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/offline-catalogue/${routeId}`, {
      method: 'GET',
      cache: 'no-store',
      signal,
    }) as Promise<Pick<ItineraryHotelDetailsResponse, "hotels">>;
  },

  async getVsrRoomOptions(quoteId: string, routeId: number, groupType: number, hotelCodes: string[]) {
    const query = new URLSearchParams({ groupType: String(groupType), hotelCodes: hotelCodes.join(',') });
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/vsr-room-options/${routeId}?${query}`, {
      method: 'GET',
      cache: 'no-store',
    }) as Promise<Pick<ItineraryHotelDetailsResponse, 'hotels'>>;
  },

  async bulkSaveHotels(planId: number, hotels: Array<Record<string, unknown>>) {
    return api('itineraries/hotels/bulk-save', {
      method: 'POST',
      body: { planId, hotels },
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
  },

  async resetHotelAvailability(quoteId: string) {
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/reset`, {
      method: "POST",
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
  },

  async fetchOfflineHotelAvailability(quoteId: string, routeId?: number) {
    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/offline-availability`, {
      method: "POST",
      body: routeId && routeId > 0 ? { routeId } : {},
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
  },

  async rebuildHotelDetails(
    quoteId: string,
    page?: number,
    pageSize?: number,
    groupType?: number,
  ) {
    const qs = new URLSearchParams();
    if (page && page > 0) qs.set('page', String(page));
    if (pageSize && pageSize > 0) qs.set('pageSize', String(pageSize));
    if (groupType && groupType > 0) qs.set('groupType', String(groupType));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    return api(`itineraries/hotel_details/${encodeURIComponent(quoteId)}/rebuild${suffix}`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
    });
  },

  async resolveHotelArrivalPolicy(payload: HotelArrivalPolicyRequest) {
    return api("itineraries/hotel-arrival-policy", {
      method: "POST",
      body: payload,
    }) as Promise<HotelArrivalPolicyResponse>;
  },

  async previewHotelStayExtension(
    planId: number,
    payload: StayExtensionPreviewRequest,
  ) {
    return api(`itineraries/${planId}/hotels/stay-extension-preview`, {
      method: "POST",
      body: { ...payload, provider: providerForHotelRequest(payload.provider) },
    }) as Promise<StayExtensionPreviewResponse>;
  },

  async previewHotelSelectionCost(
    planId: number,
    selections: Record<number, Record<string, unknown> | null>,
    groupType?: number,
  ) {
    return api(`itineraries/${planId}/hotels/selection-cost-preview`, {
      method: "POST",
      body: { selections, groupType },
    }) as Promise<HotelSelectionCostPreviewResponse>;
  },

  async getClipboardContent(
    quoteId: string,
    mode: ItineraryClipboardMode,
    groupTypes: number[],
  ): Promise<{ html: string; plainText: string }> {
    const endpoint =
      mode === "highlights"
        ? "clipboard-highlights"
        : mode === "para"
        ? "clipboard-para"
        : "clipboard";

    const params = new URLSearchParams();
    const normalizedGroups = Array.from(
      new Set(
        groupTypes
          .map((g) => Number(g))
          .filter((g) => Number.isInteger(g) && g >= 1 && g <= 4),
      ),
    );

    normalizedGroups.forEach((groupType) => {
      params.append("groupType", String(groupType));
    });

    const recommendedKeys = ["recommended1", "recommended2", "recommended3", "recommended4"];
    normalizedGroups.slice(0, 4).forEach((groupType, idx) => {
      params.append(recommendedKeys[idx], String(groupType));
    });

    const qs = params.toString();
    const url = `itineraries/${endpoint}/${encodeURIComponent(quoteId)}${qs ? `?${qs}` : ""}`;

    return api(url, {
      method: "GET",
    });
  },

  async getHotspotScenarioMarkdown(quoteId: string, dayNo?: number) {
    const qs = new URLSearchParams();
    if (dayNo && dayNo > 0) {
      qs.set("day", String(dayNo));
    }

    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    const path = `itineraries/hotspot-scenario-md/${encodeURIComponent(quoteId)}`;
    const result = await api(path + suffix, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    }) as HotspotScenarioMarkdownResponse;
    return result;
  },

  async checkOtherHotspots(quoteId: string, day: number) {
    return await api("itineraries/hotspot-scenario-md/" + encodeURIComponent(quoteId) + "/check-skips/" + day,
      { method: "POST", cache: "no-store", redirectOnForbidden: false }) as HotspotScenarioMarkdownResponse;
  },

  async getAutomaticSightseeing(quoteId: string, run: number, signal: AbortSignal) {
    return api(`itineraries/${encodeURIComponent(quoteId)}/automatic-sightseeing?run=${run}`, {
      method: "GET", cache: "no-store", signal,
    }) as Promise<import("@/pages/itinerary-details/itinerary-details.types").AutomaticSightseeingRun | null>;
  },

  async improveSightseeingWithAi(planId: number) {
    return api(`itineraries/${planId}/automatic-sightseeing/improve`, {
      method: "POST",
    }) as Promise<import("@/pages/itinerary-details/itinerary-details.types").AutomaticSightseeingRun>;
  },

  async addAutomaticSightseeing(planId: number, routeId: number, hotspotIds: number[]) {
    return api(`itineraries/${planId}/automatic-sightseeing`, {
      method: "POST", body: JSON.stringify({ routeId, hotspotIds }),
    }) as Promise<import("@/pages/itinerary-details/itinerary-details.types").AutomaticSightseeingRun>;
  },

  async getConfirmedItinerary(confirmedId: number) {
    return api(`itineraries/confirmed/${confirmedId}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  },

// inside ItineraryService
  async getHotelRoomDetails(quoteId: string, itineraryRouteId?: number, clearCache: boolean = false) {
    // âœ… Add timestamp to URL to bust browser cache
    const timestamp = Date.now();
    
    // âœ… Build URL with clearCache parameter to force backend to bypass its memory cache
    let url = `/itineraries/hotel_room_details/${quoteId}?_ts=${timestamp}`;
    if (itineraryRouteId) {
      url += `&itineraryRouteId=${itineraryRouteId}`;
    }
    if (clearCache) {
      url += `&clearCache=true`; // âœ… Tell backend to clear its memory cache
    }
    
    // âœ… Force bypass browser cache with cache-busting headers and no-store cache policy
    const res = await api(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0"
      }
    });
    return res; // api() already returns the JSON response directly
  },

  ...itineraryRouteActions,

  async getCustomerInfoForm(planId: number) {
    return api(`itineraries/customer-info/${planId}`, {
      method: "GET",
    });
  },

  async checkWalletBalance(agentId: number) {
    return api(`itineraries/wallet-balance/${agentId}`, {
      method: "GET",
    });
  },

  async confirmQuotation(data: {
    itinerary_plan_ID: number;
    agent: number;
    primary_guest_salutation: string;
    primary_guest_name: string;
    primary_guest_contact_no: string;
    primary_guest_age: string;
    primary_guest_alternative_contact_no?: string;
    primary_guest_email_id?: string;
    adult_name?: string[];
    adult_age?: string[];
    child_name?: string[];
    child_age?: string[];
    infant_name?: string[];
    infant_age?: string[];
    arrival_date_time: string;
    arrival_place: string;
    arrival_flight_details?: string;
    departure_date_time: string;
    departure_place: string;
    departure_flight_details?: string;
    price_confirmation_type: string;
    hotel_group_type?: string;
    vsrBatchFareApprovalToken?: string;
    offlineHotelPaymentConfirmations?: Array<{
      requestId: number;
      confirmed: boolean;
      hotelierName?: string;
      hotelierPhone?: string;
    }>;
    selected_hotel_route_ids?: number[];
    external_stay_route_ids?: number[];
    tbo_hotels?: Array<{
      routeId: number;
      hotelCode: string;
      bookingCode: string;
      roomType: string;
      checkInDate: string;
      checkOutDate: string;
      numberOfRooms: number;
      guestNationality: string;
      netAmount: number;
      searchInitiatedAt?: string;
      passengers: Array<{
        title: string;
        firstName: string;
        lastName: string;
        nationality?: string;
        email?: string;
        paxType: number;
        leadPassenger: boolean;
        age: number;
        panNo?: string;
        passportNo?: string;
        passportIssueDate?: string;
        passportExpDate?: string;
        phoneNo?: string;
      }>;
    }>;
    // âœ… NEW: Multi-provider hotel bookings (TBO, ResAvenue, HOBSE, etc.)
    hotel_bookings?: Array<{
      routeId: number;
      provider: string; // "TBO" | "ResAvenue" | "HOBSE"
      hotelCode: string;
      hotelName?: string;
      bookingCode: string;
      searchReference?: string;
      roomId?: string;
      rateId?: string;
      roomSelections?: Array<Record<string, unknown>>;
      mealPlan?: string;
      roomType: string;
      checkInDate: string;
      checkOutDate: string;
      numberOfRooms: number;
      batchIndex?: number;
      startRoomIndex?: number;
      roomPassengerIndices?: number[][];
      occupancies?: Array<{ adults: number; children: number; childrenAges?: number[] }>;
      guestNationality: string;
      netAmount: number;
      searchInitiatedAt?: string;
      multiNightBooking?: boolean;
      stayKey?: string;
      routeIds?: number[];
      nights?: number;
      nightlyRates?: Array<{
        date: string;
        amountAfterTax: number;
        baseAmount?: number;
        extraAdultCount?: number;
        extraChildCount?: number;
        extraAdultRate?: number;
        extraChildRate?: number;
      }>;
      totalAmountAfterTax?: number;
      passengers: Array<{
        title: string;
        firstName: string;
        lastName: string;
        nationality?: string;
        email?: string;
        paxType: number;
        leadPassenger: boolean;
        age: number;
        panNo?: string;
        passportNo?: string;
        passportIssueDate?: string;
        passportExpDate?: string;
        phoneNo?: string;
      }>;
      prebookContext?: any;
    }>;
    // âœ… NEW: Primary guest fallback (used by backend if lead passenger missing)
    primaryGuest?: {
      salutation: string;
      name: string;
      phone: string;
      email?: string;
    };
    endUserIp?: string;
    confirmedHotelDetails?: {
      quoteId?: string;
      planId?: number;
      hotelRatesVisible?: boolean;
      showHotelMargins?: boolean;
      hotelTabs?: any[];
      hotels?: any[];
      hotelAvailability?: any;
    };
  }) {
    return api("itineraries/confirm-quotation", {
      method: "POST",
      body: data,
    });
  },

  async holdHotelGroup(data: {
    itineraryPlanId: number;
    groupType: number;
    hotelDetailsIds?: number[];
    hotelierContact?: { name: string; phone: string };
    guest?: { name?: string; email?: string; phone?: string };
    tboHoldBookings?: Array<{
      hotelDetailsIds?: number[];
      selection?: Record<string, unknown>;
      priceApprovalToken?: string;
    }>;
  }) {
    return api("hotel-blocks/hold-group", {
      method: "POST",
      body: data,
      cache: "no-store",
    });
  },

  async getHotelHoldPolicy(checkIn: string) {
    return api(`hotel-blocks/policy?checkIn=${encodeURIComponent(checkIn)}`, {
      method: "GET",
      cache: "no-store",
    });
  },

  async getHotelBlockGuestDetails(planId: number) {
    return api(`hotel-blocks/guest-details/${planId}`, {
      method: "GET",
      cache: "no-store",
    });
  },

  async saveHotelBlockGuestDetails(planId: number, data: Record<string, unknown>) {
    return api(`hotel-blocks/guest-details/${planId}`, {
      method: "POST",
      body: data,
      cache: "no-store",
    });
  },

  async getHotelBlockRequests(planId: number, groupType?: number) {
    const query = groupType ? `?groupType=${encodeURIComponent(String(groupType))}` : "";
    return api(`hotel-blocks/itinerary/${planId}${query}`, {
      method: "GET",
      cache: "no-store",
    });
  },

  async getPublicHotelBlock(token: string) {
    return api(`public/hotel-blocks/${encodeURIComponent(token)}`, {
      method: "GET",
      auth: false,
      cache: "no-store",
    });
  },

  async respondPublicHotelBlock(token: string, data: Record<string, unknown>) {
    return api(`public/hotel-blocks/${encodeURIComponent(token)}/respond`, {
      method: "POST",
      auth: false,
      body: data,
      cache: "no-store",
    });
  },

  async recordHotelBlockResponse(requestId: number, data: Record<string, unknown>) {
    return api(`hotel-blocks/${requestId}/manual-response`, {
      method: "POST",
      body: data,
      cache: "no-store",
    });
  },

  async cancelHotelBlock(requestId: number, hotelierContact?: { name: string; phone: string }) {
    return api(`hotel-blocks/${requestId}/cancel`, {
      method: "POST",
      body: hotelierContact ? { hotelierContact } : {},
      cache: "no-store",
    });
  },

  async acknowledgeHotelBlockRelease(requestId: number) {
    return api(`hotel-blocks/${requestId}/release-acknowledged`, {
      method: "POST",
      body: {},
      cache: "no-store",
    });
  },

  async resendHotelBlockEmail(requestId: number) {
    return api(`hotel-blocks/${requestId}/resend-email`, {
      method: "POST",
      body: {},
      cache: "no-store",
    });
  },

  async updateHotelBlockCutoff(requestId: number, cutoffAt: string) {
    return api(`hotel-blocks/${requestId}/update-cutoff`, {
      method: "POST",
      body: { cutoffAt },
      cache: "no-store",
    });
  },

  async confirmManualQuotation(data: Record<string, unknown>) {
    return api("itineraries/manual-confirm-quotation", {
      method: "POST",
      body: data,
      cache: "no-store",
    });
  },

  async prebookHotels(data: {
    itinerary_plan_ID: number;
    hotel_bookings: Array<{
      routeId: number;
      provider: string;
      hotelCode: string;
      hotelName?: string;
      bookingCode: string;
      searchReference?: string;
      roomId?: string;
      rateId?: string;
      roomType: string;
      checkInDate: string;
      checkOutDate: string;
      numberOfRooms: number;
      batchIndex?: number;
      startRoomIndex?: number;
      roomPassengerIndices?: number[][];
      occupancies?: Array<{ adults: number; children: number; childrenAges?: number[] }>;
      guestNationality: string;
      netAmount: number;
      searchInitiatedAt?: string;
      passengers: Array<{
        title: string;
        firstName: string;
        lastName: string;
        nationality?: string;
        email?: string;
        paxType: number;
        leadPassenger: boolean;
        age: number;
        panNo?: string;
        passportNo?: string;
        passportIssueDate?: string;
        passportExpDate?: string;
        phoneNo?: string;
      }>;
    }>;
    endUserIp?: string;
  }) {
    return api("itineraries/hotels/prebook", {
      method: "POST",
      body: data,
    });
  },

  async checkHotelHoldEligibility(data: {
    itinerary_plan_ID: number;
    hotel_bookings: Array<{
      routeId: number;
      routeIds?: number[];
      provider: string;
      hotelCode: string;
      hotelName?: string;
      bookingCode: string;
      roomType: string;
      checkInDate: string;
      checkOutDate: string;
      numberOfRooms: number;
      guestNationality: string;
      netAmount: number;
      searchInitiatedAt?: string;
      occupancies?: Array<{ adults: number; children: number; childrenAges?: number[] }>;
    }>;
  }) {
    return api("itineraries/hotels/hold-eligibility", {
      method: "POST",
      body: data,
    });
  },

    async cancelItinerary(data: {
    itinerary_plan_ID: number;
    reason?: string;
    cancellation_percentage?: number;
    cancel_guide?: boolean;
    cancel_hotspot?: boolean;
    cancel_activity?: boolean;
    cancel_hotel?: boolean;
    cancel_vehicle?: boolean;
    cancellation_options?: {
      modify_guide?: boolean;
      modify_hotspot?: boolean;
      modify_activity?: boolean;
      modify_hotel?: boolean;
      modify_vehicle?: boolean;
    };
  }) {
    return api("itineraries/cancel", {
      method: "POST",
      body: data,
    });
  },

  async getItineraryCancellationOptions(itineraryPlanId: number) {
    return api(`itineraries/${itineraryPlanId}/cancellation-options`, {
      method: "GET",
    });
  },

  async getConfirmedItineraries(params: ConfirmedItineraryListParams) {
    return getConfirmedItineraries(params);
  },

  async getConfirmedItineraryDetails(id: string) {
    return getConfirmedItineraryDetails(id);
  },

  async getConfirmedGuideAssignments(confirmedId: number) {
    return getConfirmedGuideAssignments(confirmedId);
  },

  async cancelConfirmedGuideSlot(
    confirmedId: number,
    data: {
      routeGuideId: number;
      guideSlotCostDetailsId: number;
      itineraryRouteId?: number;
      cancellationPercentage?: number;
      defectType?: string;
      reason?: string;
    },
  ) {
    return cancelConfirmedGuideSlot(confirmedId, data);
  },

  async getCancelledItineraries(params: CancelledItineraryListParams) {
    return getCancelledItineraries(params);
  },

  async getAccountsItineraries(params: AccountsItineraryListParams) {
    return getAccountsItineraries(params);
  },

  async getConfirmedAgents() {
    return getConfirmedAgents();
  },

  async getConfirmedLocations() {
    return getConfirmedLocations();
  },

  async getLatestAgents() {
    return getLatestAgents();
  },

  async getLatestLocations() {
    return getLatestLocations();
  },

  async getVoucherDetails(id: number) {
    return getVoucherDetails(id);
  },

  async downloadVoucherPdf(id: number) {
    return downloadVoucherPdf(id);
  },

  async downloadHotelVoucherPdf(id: number) {
    return downloadHotelVoucherPdf(id);
  },

  async downloadVehicleVoucherPdf(id: number) {
    return downloadVehicleVoucherPdf(id);
  },

  async getPluckCardData(id: number) {
    return getPluckCardData(id);
  },

  async downloadPluckCardPdf(id: number) {
    return downloadPluckCardPdf(id);
  },

  async getPluckCardDataByConfirmedId(confirmedId: number) {
    return getPluckCardDataByConfirmedId(confirmedId);
  },

  async getInvoiceData(id: number) {
    return getInvoiceData(id);
  },

  async downloadInvoicePdf(id: number, type: "tax" | "proforma" = "tax") {
    return downloadInvoicePdf(id, type);
  },

  // Incidental Expenses
  async getIncidentalAvailableComponents(itineraryPlanId: number) {
    return getIncidentalAvailableComponents(itineraryPlanId);
  },

  async getIncidentalAvailableMargin(itineraryPlanId: number, componentType: number, componentId?: number) {
    return getIncidentalAvailableMargin(itineraryPlanId, componentType, componentId);
  },

  async addIncidentalExpense(data: {
    itineraryPlanId: number;
    componentType: number;
    componentId: number;
    amount: number;
    reason: string;
    createdBy: number;
  }) {
    return addIncidentalExpense(data);
  },

  async getIncidentalHistory(itineraryPlanId: number) {
    return getIncidentalHistory(itineraryPlanId);
  },

  async deleteIncidentalHistory(id: number) {
    return deleteIncidentalHistory(id);
  },

  // Real-time hotel search
  async searchHotels(searchParams: HotelSearchParams) {
    return searchHotels(searchParams);
  },

  // Explicit only. Do not auto-map TBO batches into a single legacy hotel rate.
  async searchTboRoomBatches(searchParams: TboBatchSearchParams) {
    return searchTboRoomBatches(searchParams);
  },

  // Get detailed information for a specific hotel (TBO API)
  async getHotelInfo(hotelCode: string) {
    return getHotelInfo(hotelCode);
  },

  // Get room availability for specific hotel
  async getRoomAvailability(
    hotelCode: string,
    checkInDate: string,
    checkOutDate: string,
  ) {
    return getRoomAvailability(hotelCode, checkInDate, checkOutDate);
  },
};

