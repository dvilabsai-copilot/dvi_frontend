import type { ItineraryHotelRow } from "../ItineraryDetails";
import type { HotelRoomDetail } from "./hotelList.types";
import { getSavedTboAssignedRoomTypes } from "../itinerary-details/utils/tboMultiBatchBookingSelection.utils";

export type HotelLike = Partial<ItineraryHotelRow> & Record<string, unknown>;

/** Legacy compact selections have no rate snapshot; retain their own persisted
 * room cost only when property, meal plan and payable amount still agree. */
export const getCompactSelectionRoomPricing = (row: HotelLike, selected: HotelLike): Record<string, number> => {
  const rowId = Number(row.canonicalHotelId || row.hotelId || 0);
  const selectedId = Number(selected.canonicalHotelId || selected.hotelId || 0);
  const sameMeal = String(row.mealPlan || row.mealPlanCode || '') === String(selected.mealPlan || selected.mealPlanCode || '');
  const sameTotal = Math.abs(Number(row.totalHotelCost) - Number(selected.totalPrice)) < 0.01;
  const persistedRoomCost = Number(row.totalRoomCost);
  if (selected.provider || selected.rateOptionId || selected.supplierBookingCode || selected.selectedPriceSnapshot ||
    rowId <= 0 || rowId !== selectedId || !sameMeal || !sameTotal || Number(selected.totalRoomCost) > 0 || !Number.isFinite(persistedRoomCost) || persistedRoomCost <= 0) return {};
  return { totalRoomCost: persistedRoomCost };
};

export const canRefreshSelectedTboRate = (input: {
  enabled: boolean;
  editable: boolean;
  externalStay: boolean;
  provider: unknown;
  hotelCode: unknown;
}): boolean => {
  const provider = String(input.provider ?? '').trim().toLowerCase();
  return input.enabled
    && input.editable
    && !input.externalStay
    && (provider === 'tbo' || provider === 'vsr')
    && Boolean(String(input.hotelCode ?? '').trim());
};

/**
 * Return the selected occupancy amount without allowing a legacy flattened
 * row field to override the API's rate-specific snapshot. Offline and
 * AxisRooms snapshots carry the authoritative amount for the selected rate;
 * supplier rows keep the existing selection -> snapshot -> card fallback.
 */
export const getAuthoritativeSelectedOccupancyAmount = (
  provider: unknown,
  snapshot: Record<string, unknown> = {},
  selection: Record<string, unknown> | null = null,
  card: Record<string, unknown> = {},
  snapshotKeys: string[] = [],
  fallbackKeys: string[] = [],
): number => {
  const toAmount = (value: unknown): number | null => {
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  };
  const readSnapshotAmount = snapshotKeys
    .map((key) => toAmount(snapshot[key]))
    .find((amount): amount is number => amount !== null);
  const normalizedProvider = String(provider ?? '').trim().toLowerCase();
  if ((normalizedProvider === 'offline' || normalizedProvider === 'axisrooms') && readSnapshotAmount !== undefined) {
    return readSnapshotAmount;
  }

  for (const key of fallbackKeys) {
    for (const source of [selection, snapshot, card]) {
      const amount = source ? toAmount(source[key]) : null;
      if (amount !== null && amount > 0) return amount;
    }
  }
  return 0;
};

/**
 * Keep a selected row from inheriting a pricing snapshot that belongs to the
 * availability card. The selected row's flattened API amounts remain usable
 * when the selected API response does not include a snapshot.
 */
export const applySelectedPriceSnapshotOverride = <T extends Record<string, unknown>>(
  row: T,
  selectedSnapshot: Record<string, unknown> = {},
  authoritativeSelection?: Record<string, unknown> | null,
): T => {
  const normalized = { ...row } as Record<string, unknown>;
  delete normalized.selectedPriceSnapshot;
  delete normalized.selected_price_snapshot;
  // The compact selection sends saved batches at the top level. An inventory
  // row from before the selection can carry batches for a different rate.
  delete normalized.tboMultiBatchStay;
  if (authoritativeSelection?.tboMultiBatchStay) {
    normalized.tboMultiBatchStay = authoritativeSelection.tboMultiBatchStay;
  }
  // Room-night rates belong to a specific supplier rate. The base row may be
  // an inventory card for the previous hotel, so never carry its breakdown
  // into a newly selected row. Rehydrate only the breakdown persisted with
  // the selected rate's identity-safe snapshot.
  delete normalized.tboRoomNightBreakdown;
  delete normalized.tbo_room_night_breakdown;
  if (Object.keys(selectedSnapshot).length > 0) {
    normalized.selectedPriceSnapshot = selectedSnapshot;
    const snapshotBreakdown = getSelectedVsrRoomNightBreakdown(selectedSnapshot);
    if (snapshotBreakdown) normalized.tboRoomNightBreakdown = snapshotBreakdown;
  }
  // Selection responses also expose the selected rate's breakdown at the top
  // level. Keep that server-authored value when snapshot identity metadata is
  // incomplete, but never fall back to the old inventory row's breakdown.
  if (!Array.isArray(normalized.tboRoomNightBreakdown)) {
    const selectedBreakdown = getSelectedVsrRoomNightBreakdown(authoritativeSelection);
    if (selectedBreakdown) normalized.tboRoomNightBreakdown = selectedBreakdown;
  }
  return normalized as T;
};

/** Build the immutable property identity sent for both preview and commit.
 * Supplier property codes (for example STAAH's property ID) must never be
 * replaced by the internal DVI hotel ID between the two requests. */
export const getHotelIntentIdentity = (hotel: HotelLike) => {
  const provider = String(hotel.provider ?? '').trim().toLowerCase();
  const isOffline = provider === 'offline';
  const localHotelCode = String(hotel.hotelCode ?? '').trim();
  const supplierHotelCode = String(hotel.providerHotelCode ?? '').trim();
  const legacyHotelCode = String(hotel.hotelId ?? '').trim();
  // Offline catalog rows use the local hotel_code. Never prefer a numeric
  // providerHotelCode from an older card shape over that local identity.
  const providerHotelCode = isOffline
    ? (localHotelCode || supplierHotelCode)
    : (supplierHotelCode || localHotelCode || legacyHotelCode);
  const canonicalHotelIdValue = Number(hotel.canonicalHotelId ?? hotel.hotelId ?? 0);
  const canonicalHotelId = Number.isFinite(canonicalHotelIdValue) && canonicalHotelIdValue > 0
    ? canonicalHotelIdValue
    : undefined;
  const hotelIdValue = Number(hotel.hotelId ?? hotel.canonicalHotelId ?? 0);
  const hotelId = Number.isFinite(hotelIdValue) && hotelIdValue > 0
    ? hotelIdValue
    : undefined;

  return {
    provider: provider || undefined,
    providerHotelCode: providerHotelCode || undefined,
    hotelCode: isOffline ? (localHotelCode || providerHotelCode) : (providerHotelCode || localHotelCode || legacyHotelCode),
    canonicalHotelId,
    hotelId,
    roomTypeId: Number(hotel.roomTypeId ?? hotel.room_type_id ?? 0) || undefined,
    roomId: hotel.roomId ?? hotel.room_id ?? undefined,
    mealPlanCode: String(hotel.mealPlanCode ?? hotel.mealPlan ?? '').trim() || undefined,
    rateId: String(hotel.rateId ?? hotel.rate_id ?? '').trim() || undefined,
    ratePlanId: String(hotel.ratePlanId ?? hotel.rateplanId ?? hotel.rateplan_id ?? '').trim() || undefined,
    rateOptionId: String(hotel.rateOptionId ?? hotel.optionKey ?? '').trim() || undefined,
    selectionKey: String(hotel.selectionKey ?? hotel.rateOptionId ?? hotel.optionKey ?? '').trim() || undefined,
    searchRunId: String(hotel.searchRunId ?? '').trim() || undefined,
  };
};

/** Manual selections are owned by the active recommendation tab, never by the
 * recommendation package that supplied the shared inventory row. */
export const resolveTargetGroupType = (activeGroupType: unknown): number => {
  const targetGroupType = Number(activeGroupType);
  if (!Number.isInteger(targetGroupType) || targetGroupType < 1 || targetGroupType > 4) {
    throw new Error('A valid active recommendation group is required to select a hotel.');
  }
  return targetGroupType;
};

export const normalizeManualHotelSelection = <T extends Record<string, unknown>>(
  room: T,
  targetGroupType: number,
): T & { groupType: number } => ({
  ...room,
  groupType: resolveTargetGroupType(targetGroupType),
});

export const getMissingAuthoritativeSelectionFields = (
  selection: Record<string, unknown>,
): string[] => {
  const missing: string[] = [];
  const hasText = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== '';
  if (!hasText(selection.provider)) missing.push('provider');
  if (!hasText(selection.hotelName)) missing.push('hotelName');
  if (![selection.hotelCode, selection.providerHotelCode, selection.canonicalHotelId, selection.hotelId].some(hasText)) {
    missing.push('hotelCode/canonicalHotelId');
  }
  if (![selection.selectedRateOptionId, selection.rateOptionId].some(hasText)) missing.push('selectedRateOptionId');
  if (!hasText(selection.pricePerNight)) missing.push('pricePerNight');
  if (!hasText(selection.totalPrice)) missing.push('totalPrice');
  return missing;
};

const parsePricingSnapshot = (value: unknown): Record<string, unknown> | null => {
  if (value && typeof value === 'object') return value as Record<string, unknown>;
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
};

const normalizedRateIdentity = (value?: Record<string, unknown> | null) => {
  const snapshot = parsePricingSnapshot(
    value?.selectedPriceSnapshot ?? value?.selected_price_snapshot,
  ) || {};
  const normalize = (candidate: unknown) => String(candidate ?? '').trim().toLowerCase();
  return {
    provider: normalize(value?.provider ?? value?.hotel_provider ?? snapshot.provider),
    canonicalHotelId: normalize(
      value?.canonicalHotelId ?? value?.hotelId ?? snapshot.canonicalHotelId ?? snapshot.hotelId,
    ),
    providerHotelCode: normalize(
      value?.providerHotelCode ?? value?.provider_hotel_code ??
      snapshot.providerHotelCode ?? snapshot.provider_hotel_code,
    ),
    legacyHotelCode: normalize(value?.hotelCode ?? value?.hotel_code ?? snapshot.hotelCode),
    rate: normalize(
      value?.selectedRateOptionId ?? value?.selected_rate_option_id ?? value?.rateOptionId ?? value?.optionKey ??
      snapshot.rateOptionId ?? snapshot.optionKey,
    ),
  };
};

export const pricingSnapshotMatchesSelection = (
  snapshotValue: unknown,
  selection: Record<string, unknown>,
): boolean => {
  const snapshot = parsePricingSnapshot(snapshotValue);
  if (!snapshot) return false;
  const selectedIdentity = normalizedRateIdentity(selection);
  const snapshotIdentity = normalizedRateIdentity(snapshot);
  return Boolean(
    selectedIdentity.provider && selectedIdentity.rate &&
    snapshotIdentity.provider === selectedIdentity.provider &&
    isSameHotelPropertyIdentity(selection, snapshot) &&
    snapshotIdentity.rate === selectedIdentity.rate
  );
};

/** Return only a pricing snapshot proven to belong to the selected rate. */
export const getIdentitySafeSelectedPriceSnapshot = (
  selection?: Record<string, unknown> | null,
  fallbackRow?: Record<string, unknown> | null,
): Record<string, unknown> | null => {
  const target = selection || fallbackRow;
  if (!target) return null;
  const candidates = [
    selection?.selectedPriceSnapshot,
    selection?.selected_price_snapshot,
    fallbackRow?.selectedPriceSnapshot,
    fallbackRow?.selected_price_snapshot,
  ];
  for (const candidate of candidates) {
    if (pricingSnapshotMatchesSelection(candidate, target)) return parsePricingSnapshot(candidate);
  }
  return null;
};

const getSelectedVsrRoomNightBreakdown = (
  selection?: Record<string, unknown> | null,
): unknown[] | null => {
  if (!selection) return null;
  const provider = normalizePropertyProvider(selection.provider ?? selection.hotel_provider ?? selection.providerDisplayName);
  const rate = normalizedRateIdentity(selection).rate;
  const breakdown = selection.tboRoomNightBreakdown ?? selection.tbo_room_night_breakdown;
  if (provider !== 'tbo' || !rate || !Array.isArray(breakdown) || breakdown.length === 0) return null;
  if (!breakdown.every((item) => (
    Boolean(item && typeof item === 'object') &&
    Number.isFinite(Number((item as Record<string, unknown>).allInAmount))
  ))) return null;
  return breakdown;
};

/**
 * Build post-selection state without inheriting financial metadata from the
 * previously rendered hotel/rate. Route and itinerary presentation fields are
 * structural; every rate identity and amount comes from the server response.
 */
export const buildAuthoritativeSelectedHotelRow = <T extends Record<string, unknown>>(
  base: Record<string, unknown>,
  serverSelection: T,
): T & Record<string, unknown> => {
  const structuralFields = [
    'day', 'destination', 'itineraryRouteLocation', 'itinerary_route_location',
    'itineraryPlanId', 'itineraryRouteId', 'routeId', 'groupType', 'date',
    'checkInDate', 'hotelCheckInDate', 'checkOutDate', 'actualGuestArrivalAt',
    'earlyCheckIn', 'earlyCheckInExtraPaymentApplicable', 'earlyCheckInPaymentStatus',
    'hotelierEarlyCheckInNote', 'previousDayBillingSynthetic', 'hotelDistance',
    'noOfRooms', 'roomCount', 'extraBedCount', 'childWithBedCount', 'childWithoutBedCount',
    // Availability for the selected row is still owned by the current
    // inventory snapshot. The select-intent response intentionally returns
    // authoritative price/identity fields, but not the pane's property-level
    // continuity metadata. Preserve that metadata so a successful HOTEL
    // selection is not re-rendered as unavailable after hydration.
    'hotelStayAvailableDates', 'hotelStayUnavailableDates',
    'hotelStayCompleteStayBookable', 'hotelStayCompleteStayRouteIds',
    'hotelStayAvailabilityMessage', 'hotelStayAvailabilityStatus',
    'hotelStayIsSelectable',
  ] as const;
  const structural: Record<string, unknown> = {};
  for (const field of structuralFields) {
    if (Object.prototype.hasOwnProperty.call(base, field)) structural[field] = base[field];
  }
  const row: Record<string, unknown> = { ...structural, ...serverSelection };
  const snapshot = getIdentitySafeSelectedPriceSnapshot(serverSelection, null);
  delete row.tboRoomNightBreakdown;
  delete row.tbo_room_night_breakdown;
  const selectedBreakdown = getSelectedVsrRoomNightBreakdown(serverSelection);
  if (snapshot) {
    row.selectedPriceSnapshot = snapshot;
    const snapshotBreakdown = getSelectedVsrRoomNightBreakdown(snapshot);
    if (snapshotBreakdown) row.tboRoomNightBreakdown = snapshotBreakdown;
  } else delete row.selectedPriceSnapshot;
  if (!Array.isArray(row.tboRoomNightBreakdown) && selectedBreakdown) {
    row.tboRoomNightBreakdown = selectedBreakdown;
  }
  delete row.selected_price_snapshot;
  return row as T & Record<string, unknown>;
};

/**
 * Read the backend's payable amount for the selected route/night.
 * `pricePerNight` is a supplier/unit-rate field for some persisted
 * selections; it must not override the route aggregate when the API has
 * already supplied `totalHotelCost` or `totalPrice`.
 */
export const getSelectedHotelRoutePayable = (
  selection: Record<string, unknown>,
  fallback = 0,
): number => {
  const candidates = [
    selection.totalHotelCost,
    selection.total_hotel_cost,
    selection.totalPrice,
    selection.total_price,
    selection.totalAmountAfterTax,
    selection.selectedTotalPrice,
    selection.selected_total_price,
    selection.selectedPricePerNight,
    selection.selected_price_per_night,
    selection.pricePerNight,
    selection.price_per_night,
  ];
  const payable = candidates
    .map((value) => Number(value))
    .find((value) => Number.isFinite(value) && value > 0);
  return payable ?? fallback;
};

/**
 * Supplier booking/search fields are credentials, not aliases for a stable
 * commercial rate identity. In particular, a TBO selectionKey/rateOptionId
 * must never be copied into bookingCode when the API did not return a fresh
 * opaque supplier token.
 */
export const getSupplierCredentialFields = (
  serverSelection: Record<string, unknown>,
): { bookingCode: string; searchReference: string } => {
  const supplierBookingCode = String(serverSelection.supplierBookingCode || '').trim();
  return {
    bookingCode: supplierBookingCode,
    searchReference: supplierBookingCode,
  };
};

/**
 * Merge a freshly refreshed supplier option without carrying a stale rate
 * identity from the option that triggered the refresh.  The refresh response
 * is authoritative for rate-level fields; route/group context remains owned
 * by the caller.
 */
export const applyAuthoritativeRefreshedRateIdentity = <T extends Record<string, unknown>>(
  previous: T,
  fresh: Record<string, unknown>,
): T => {
  const rateFields = [
    'rateOptionId', 'selectedRateOptionId', 'selected_rate_option_id',
    'optionKey', 'bookingCode', 'searchReference', 'roomId', 'roomTypeId',
    'roomType', 'roomTypeName', 'rateId', 'mealPlan', 'mealPlanCode',
    'pricePerNight', 'totalPrice', 'totalStayPrice', 'currency',
    'checkInDate', 'checkOutDate', 'routeDate', 'date', 'provider',
    'hotelCode', 'providerHotelCode', 'canonicalHotelId', 'hotelId',
  ] as const;
  const merged: Record<string, unknown> = { ...previous };
  for (const field of rateFields) {
    if (Object.prototype.hasOwnProperty.call(fresh, field)) merged[field] = fresh[field];
  }
  // Preserve non-rate presentation/route context, while taking every other
  // fresh supplier field (taxes, bed supplements, meal labels, etc.).
  return { ...merged, ...fresh } as T;
};

/**
 * Availability responses can carry a legacy stayKey after a route/date edit.
 * Selection state must therefore be resolvable by the current route/date
 * identity as well as by the serialized key.
 */
export const getHotelLogicalStayKey = (hotel?: Record<string, unknown> | null): string => {
  if (!hotel) return '';
  const routeIds = [
    hotel.itineraryRouteId,
    hotel.routeId,
    ...(Array.isArray(hotel.routeIds) ? hotel.routeIds : []),
  ]
    .map((value) => Number(value || 0))
    .filter((value, index, values) => Number.isFinite(value) && value > 0 && values.indexOf(value) === index)
    .sort((left, right) => left - right);
  const rawDate = String(
    hotel.date || hotel.checkInDate || hotel.itineraryRouteDate || hotel.itinerary_route_date || '',
  ).trim();
  const date = rawDate.match(/\d{4}-\d{2}-\d{2}/)?.[0] || rawDate.slice(0, 10);
  return `${routeIds.join(',')}::${date}`;
};

export const findHotelSelectionForStay = <T extends object>(
  selections: Record<string, T> | undefined,
  hotel: Record<string, unknown>,
  getStayKey: (value: any) => string,
): T | undefined => {
  if (!selections) return undefined;
  const exactKey = getStayKey(hotel);
  if (exactKey && selections[exactKey]) return selections[exactKey];
  const logicalKey = getHotelLogicalStayKey(hotel);
  if (logicalKey) {
    const logicalMatch = Object.values(selections).find((selection) =>
    getHotelLogicalStayKey(selection as Record<string, unknown>) === logicalKey,
    );
    if (logicalMatch) return logicalMatch;
  }

  // A continuous-stay availability row can carry both route IDs while the
  // authoritative selection is persisted against its anchor night only.
  // Match that selection by the shared route/date identity instead of
  // falling back to whichever supplier row happens to be first in inventory.
  const hotelRouteIds = new Set(
    [hotel.itineraryRouteId, hotel.routeId, ...(Array.isArray(hotel.routeIds) ? hotel.routeIds : [])]
      .map((value) => Number(value || 0))
      .filter((value) => Number.isFinite(value) && value > 0),
  );
  const hotelDate = String(
    hotel.date || hotel.checkInDate || hotel.itineraryRouteDate || hotel.itinerary_route_date || '',
  ).match(/\d{4}-\d{2}-\d{2}/)?.[0] || '';
  return Object.values(selections).find((selection: any) => {
    const selectionRouteIds = [
      selection?.itineraryRouteId,
      selection?.routeId,
      ...(Array.isArray(selection?.routeIds) ? selection.routeIds : []),
    ]
      .map((value) => Number(value || 0))
      .filter((value) => Number.isFinite(value) && value > 0);
    const selectionDate = String(
      selection?.date || selection?.checkInDate || selection?.itineraryRouteDate || selection?.itinerary_route_date || '',
    ).match(/\d{4}-\d{2}-\d{2}/)?.[0] || '';
    return selectionRouteIds.some((routeId) => hotelRouteIds.has(routeId)) &&
      (!hotelDate || !selectionDate || hotelDate === selectionDate);
  });
};

export const MEAL_CODE_LABEL: Record<string, string> = { CP: "CP", EP: "EP", MAP: "MAP", AP: "AP" };

export const normalizeHotelDisplayName = (value?: string | null): string =>
  String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&#38;|&#x26;/gi, "&")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Filters the final card list by the inline hotel-name search query. */
export const filterHotelsBySearchQuery = <T extends Record<string, unknown>>(
  hotels: T[] = [],
  searchQuery?: unknown,
): T[] => {
  const normalizedQuery = String(searchQuery ?? '').trim().toLowerCase();
  if (!normalizedQuery) return hotels;

  return hotels.filter((hotel) =>
    normalizeHotelDisplayName(String(hotel.hotelName || ''))
      .toLowerCase()
      .includes(normalizedQuery),
  );
};

export const normalizeMealPlanLabel = (value?: string | null): string => {
  const mealPlanLabelByCode: Record<string, string> = {
    CP: "CP",
    EP: "EP",
    MAP: "MAP",
    AP: "AP",
  };

  const raw = String(value || "").trim();
  if (!raw || raw === "-") return "UNKNOWN";

  const upper = raw.toUpperCase();
  if (upper === "CP" || upper.includes("CONTINENTAL PLAN")) return mealPlanLabelByCode.CP;
  if (upper === "MAP" || upper.includes("MODIFIED AMERICAN PLAN")) return mealPlanLabelByCode.MAP;
  if (upper === "AP" || upper === "AMERICAN PLAN") return mealPlanLabelByCode.AP;
  if (upper === "EP" || upper.includes("EUROPEAN PLAN") || upper.includes("ROOM ONLY") || upper.includes("NO MEAL")) {
    return mealPlanLabelByCode.EP;
  }
  if (upper.includes("ALL MEALS") || upper.includes("FULL BOARD") || upper.includes("FULLBOARD")) return mealPlanLabelByCode.AP;
  if (upper.includes("HALF BOARD") || upper.includes("HALFBOARD")) return mealPlanLabelByCode.MAP;

  const hasBreakfast = upper.includes("BREAKFAST");
  const hasLunch = upper.includes("LUNCH");
  const hasDinner = upper.includes("DINNER");
  if (hasBreakfast && hasLunch && hasDinner) return mealPlanLabelByCode.AP;
  if ((hasBreakfast && hasLunch) || (hasBreakfast && hasDinner) || (hasLunch && hasDinner)) return mealPlanLabelByCode.MAP;
  if (hasBreakfast) return mealPlanLabelByCode.CP;
  return "UNKNOWN";
};

/**
 * Reads the canonical meal-plan value from both live rows and persisted
 * selection metadata. Persisted selections can arrive with the value nested
 * under `selection` or serialized in `selectedPriceSnapshot` after a reload.
 */
export const getHotelMealPlanValue = (hotel?: Record<string, unknown> | null): string => {
  if (!hotel) return "";

  let snapshot: Record<string, unknown> = {};
  const rawSnapshot = hotel.selectedPriceSnapshot ?? hotel.selected_price_snapshot;
  if (rawSnapshot && typeof rawSnapshot === "object") {
    snapshot = rawSnapshot as Record<string, unknown>;
  } else if (typeof rawSnapshot === "string" && rawSnapshot.trim()) {
    try {
      const parsed = JSON.parse(rawSnapshot);
      if (parsed && typeof parsed === "object") snapshot = parsed as Record<string, unknown>;
    } catch {
      // Ignore malformed legacy snapshots and continue with the row fields.
    }
  }

  const selection = hotel.selection && typeof hotel.selection === "object"
    ? hotel.selection as Record<string, unknown>
    : {};
  const candidates = [
    // A persisted user selection is authoritative. Supplier/base row fields
    // can continue to report the original CP label after a MAP update.
    snapshot.mealPlan,
    snapshot.meal_plan,
    snapshot.mealPlanCode,
    selection.mealPlan,
    selection.meal_plan,
    hotel.selectedMealPlan,
    hotel.mealPlanCode,
    hotel.meal_plan_code,
    hotel.mealPlan,
    hotel.meal_plan,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeMealPlanLabel(String(candidate ?? ""));
    if (normalized !== "UNKNOWN") return normalized;
  }

  return "";
};

/**
 * A displayed itinerary row may be backed by an availability fallback even
 * when the API has no active selection for that stay. Card selection styling
 * must only use the row after the selection has passed the authoritative
 * persisted/user-selection checks performed by HotelListTable.
 */
export const getAuthoritativeSelectedHotelForCards = <T>(
  displayedHotel: T,
  effectiveSelection?: Record<string, unknown> | null,
): T | undefined => effectiveSelection ? displayedHotel : undefined;

/**
 * Reads the canonical room-type label from supplier rows and persisted
 * selections. Some supplier payloads expose the value as roomTypeName,
 * while older/persisted rows use roomType or availableRoomTypes.
 */
export const getHotelRoomTypeValue = (hotel?: Record<string, unknown> | null): string => {
  if (!hotel) return "";

  const selection = hotel.selection && typeof hotel.selection === "object"
    ? hotel.selection as Record<string, unknown>
    : {};
  const directCandidates = [
    hotel.roomTypeName,
    hotel.roomType,
    hotel.room_type,
    hotel.selectedRoomTypeName,
    hotel.selectedRoomType,
    selection.roomTypeName,
    selection.roomType,
    selection.room_type,
  ];

  for (const candidate of directCandidates) {
    const normalized = normalizeHotelDisplayName(String(candidate ?? ""));
    if (normalized && normalized !== "-") return normalized;
  }

  const availableRoomTypes = hotel.availableRoomTypes ?? hotel.available_room_types;
  if (Array.isArray(availableRoomTypes)) {
    const firstRoom = availableRoomTypes.find((room) => room && typeof room === "object") as Record<string, unknown> | undefined;
    const fallback = normalizeHotelDisplayName(String(
      firstRoom?.roomTypeTitle ?? firstRoom?.roomTypeName ?? firstRoom?.room_type_title ?? "",
    ));
    if (fallback && fallback !== "-") return fallback;
  }

  return "";
};

/**
 * Creates a compact, user-facing room-type grouping label.
 *
 * Supplier room names commonly append presentation-only qualifiers such as
 * "City View" or "Non-Smoking" and vary the spelling of bed counts. Those
 * differences make the filter unusably long, but the raw room name and rate
 * identity must remain untouched for selection and booking.
 *
 * Bed configuration is deliberately retained. For example, a king room and
 * a twin room must never be grouped into the same filter option.
 */
export const normalizeRoomTypeFilterLabel = (value?: unknown): string => {
  let label = normalizeHotelDisplayName(String(value ?? ""));
  if (!label || label === "-") return "";

  label = label
    .replace(/\bnon[- ]?smoking\b/gi, "")
    .replace(/\bsmoking\b/gi, "")
    .replace(/\b(?:partial|side|full)?\s*(?:city|garden|pool|park|valley|sea|ocean|mountain|lake|river|courtyard|beach)\s+view\b/gi, "")
    .replace(/\bview\b/gi, "")
    .replace(/\broom\s+only\b/gi, "")
    .replace(/\b(\d+)\s+(king|queen|double|twin|single)\s+beds?\b/gi, (_match, count: string, bedType: string) =>
      `${count} ${bedType} ${count === "1" ? "Bed" : "Beds"}`,
    )
    .replace(/\b(king|queen|double|twin|single)\s+bed\b/gi, "$1 Bed")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*([,/-])\s*/g, "$1 ")
    .replace(/(?:,\s*){2,}/g, ", ")
    .replace(/^\s*[,/-]\s*|\s*[,/-]\s*$/g, "")
    .trim();

  return label;
};

const normalizeRoomTypeFilterKey = (value?: unknown): string =>
  normalizeRoomTypeFilterLabel(value).toLowerCase();

/** Returns unique room types present in the supplied selectable options. */
export const getRoomTypeFilterOptions = (hotels: Array<Record<string, unknown>> = []): string[] => {
  const options = new Map<string, string>();
  hotels.forEach((hotel) => {
    // Room-type controls are stay-level booking controls. Do not expose a
    // room merely because its name exists in inventory: the option must have
    // a positive base payable amount and be valid for the complete linked
    // stay (including required supplements).
    const hasAvailabilityMetadata = [
      'provider', 'isSelectable', 'isBookable', 'availabilityStatus',
      'completeStayBookable', 'totalHotelCost', 'totalPrice', 'rateOptions',
    ].some((key) => hotel[key] !== undefined);
    // Preserve the legacy pure-label helper contract for callers that pass
    // presentation-only objects. Real API rows always carry availability
    // metadata and are therefore subject to the complete-stay predicate.
    if (hasAvailabilityMetadata && !isSelectableHotel(hotel as HotelLike)) return;
    const rawLabel = getHotelRoomTypeValue(hotel);
    const key = normalizeRoomTypeFilterKey(rawLabel);
    const label = normalizeRoomTypeFilterLabel(rawLabel);
    if (key && label && !options.has(key)) options.set(key, label);
  });

  return Array.from(options.values()).sort((a, b) => a.localeCompare(b));
};

/**
 * Returns the room categories explicitly assigned to each room in a
 * multi-room selection. Older payloads do not include roomSelections; callers
 * should then fall back to the persisted row room type.
 */
export const getSelectedRoomTypeLabels = (hotel: Record<string, unknown> = {}): string[] => {
  const selection = hotel.selection && typeof hotel.selection === "object"
    ? hotel.selection as Record<string, unknown>
    : {};
  const rawSelections = hotel.roomSelections ?? hotel.room_selections ?? selection.roomSelections;
  if (!Array.isArray(rawSelections)) return [];

  const labels = new Map<string, string>();
  rawSelections.forEach((room) => {
    if (!room || typeof room !== "object") return;
    const value = room as Record<string, unknown>;
    const rawLabel = value.roomTypeTitle ?? value.room_type_title ?? value.roomTypeName ?? value.room_type_name ?? value.roomType;
    const label = normalizeRoomTypeFilterLabel(rawLabel);
    const key = normalizeRoomTypeFilterKey(label);
    if (key && !labels.has(key)) labels.set(key, label);
  });

  return Array.from(labels.values());
};

export const isMixedAxisRoomsSelection = (hotel: HotelLike): boolean =>
  normalizePropertyProvider(hotel.provider ?? hotel.hotel_provider) === 'axisrooms' &&
  getSelectedRoomTypeLabels(hotel).length > 1;

/**
 * Displays a concrete room type when all assigned rooms use the same
 * category. The generic room-count label is reserved for mixed assignments.
 */
export const getRoomSelectionDisplayLabel = (
  hotel: Record<string, unknown>,
  roomTypeFilter: string,
  effectiveRooms: number,
  assignedRoomTypes = getSavedTboAssignedRoomTypes(hotel, effectiveRooms),
): string => {
  const selection = hotel.selection && typeof hotel.selection === "object"
    ? hotel.selection as Record<string, unknown>
    : {};
  const rawSelections = assignedRoomTypes
    ? assignedRoomTypes.map((roomTypeTitle) => ({ roomTypeTitle }))
    : hotel.roomSelections ?? hotel.room_selections ?? selection.roomSelections;
  if (Array.isArray(rawSelections)) {
    const counts = new Map<string, { label: string; count: number }>();
    rawSelections.forEach((room) => {
      if (!room || typeof room !== "object") return;
      const value = room as Record<string, unknown>;
      const rawLabel = value.roomTypeTitle ?? value.room_type_title ?? value.roomTypeName ?? value.room_type_name ?? value.roomType;
      const label = normalizeRoomTypeFilterLabel(rawLabel);
      const key = normalizeRoomTypeFilterKey(label);
      if (!key) return;
      const existing = counts.get(key);
      counts.set(key, existing ? { ...existing, count: existing.count + 1 } : { label, count: 1 });
    });

    if (counts.size > 1) {
      return Array.from(counts.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        .map(({ label, count }) => `${count} ${count === 1 ? 'Room' : 'Rooms'} ${label}`)
        .join('\n');
    }
    if (counts.size === 1) return Array.from(counts.values())[0].label;
  }

  const selectedLabels = getSelectedRoomTypeLabels(hotel);
  if (selectedLabels.length === 1) return selectedLabels[0];
  return roomTypeFilter || getHotelRoomTypeValue(hotel) || 'Not selected';
};

/**
 * Show the editor only when more than one distinct room category is
 * available. VSR/TBO rate rows may differ only by view/bed qualifiers while
 * still belonging to one category.
 */
const getRoomTypeEditorCategoryKey = (value: unknown, provider?: unknown): string => {
  const label = normalizeRoomTypeFilterLabel(value);
  if (!label) return '';
  const providerKey = String(provider ?? '').trim().toLowerCase();
  return normalizeRoomTypeFilterKey(
    providerKey === 'tbo' || providerKey === 'vsr' ? label.split(',')[0] : label,
  );
};
export const shouldShowRoomTypeEditor = (
  roomCount: number,
  roomTypeOptions: string[] = [],
  provider?: unknown,
): boolean => {
  const providerKey = String(provider ?? '').trim().toLowerCase();
  if (providerKey !== 'tbo' && providerKey !== 'vsr' && providerKey !== 'vrs') return roomTypeOptions.length > 1;
  return new Set(
    roomTypeOptions
      .map((option) => getRoomTypeEditorCategoryKey(option, provider))
      .filter(Boolean),
  ).size > 1;
};

/** Resolves the supplier label used by room-category rules from live and
 * persisted row shapes. VSR is commonly present as providerDisplayName while
 * the persisted supplier identity is tbo. */
export const getRoomTypeEditorProvider = (hotel?: Record<string, unknown> | null): string =>
  String(
    hotel?.provider ||
    hotel?.hotel_provider ||
    hotel?.providerDisplayName ||
    '',
  ).trim().toLowerCase();

/** Applies a room-type filter without mutating the supplied hotel rows. */
export const filterHotelsByRoomType = <T extends Record<string, unknown>>(
  hotels: T[],
  selectedRoomType?: string,
): T[] => {
  const normalizedFilter = normalizeRoomTypeFilterKey(selectedRoomType);
  if (!normalizedFilter) return hotels;

  return hotels.filter((hotel) =>
    normalizeRoomTypeFilterKey(getHotelRoomTypeValue(hotel)) === normalizedFilter,
  );
};

/**
 * Keeps the room-type filter aligned with the cards that can actually be
 * shown for a stay. Availability snapshots may contain both live and offline
 * copies of the same property; the card list hides the offline copy when a
 * live copy exists, so the row filter must apply the same rule.
 */
export const getVisibleHotelCardOptions = <T extends Record<string, unknown>>(
  hotels: T[] = [],
  selectedHotels: T[] = [],
): T[] => {
  const getPropertyKey = (hotel: Record<string, unknown>): string => {
    const name = normalizeHotelDisplayName(String(hotel.hotelName || ""))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
    if (name) return `name:${name}`;
    const id = String(hotel.canonicalHotelId || hotel.hotelId || hotel.hotelCode || "")
      .trim()
      .toLowerCase();
    return id ? `id:${id}` : "";
  };

  const candidates = [...hotels, ...selectedHotels]
    .filter((hotel, index, values) => {
      const soldOutForCompleteStay = hotel.completeStayBookable === false;
      if (!soldOutForCompleteStay && !isSelectableHotel(hotel)) return false;
      const optionIdentity = String(
        hotel.optionKey || hotel.rateOptionId || hotel.bookingCode || hotel.searchReference || "",
      ).trim().toLowerCase();
      const identity = optionIdentity
        ? `${getPropertyKey(hotel)}|${optionIdentity}`
        : "";
      return !identity || values.findIndex((value) => {
        const valueIdentity = String(
          value.optionKey || value.rateOptionId || value.bookingCode || value.searchReference || "",
        ).trim().toLowerCase();
        return `${getPropertyKey(value)}|${valueIdentity}` === identity;
      }) === index;
    });

  const livePropertyKeys = new Set(
    candidates
      .filter((hotel) => String(hotel.provider || "").trim().toLowerCase() !== "offline")
      .map(getPropertyKey)
      .filter(Boolean),
  );
  const selectedPropertyKeys = new Set(selectedHotels.map(getPropertyKey).filter(Boolean));

  // A live and offline record for the same property is one property, not two
  // cards. Keep the offline copy only when it is the explicitly selected
  // property; distinct offline properties remain visible after live cards.
  return candidates.filter((hotel) => {
    const isOffline = String(hotel.provider || "").trim().toLowerCase() === "offline";
    const propertyKey = getPropertyKey(hotel);
    if (!isOffline || !propertyKey || !livePropertyKeys.has(propertyKey)) return true;
    return selectedPropertyKeys.has(propertyKey);
  });
};

export const normalizedLabelToCode = (label: string): string | null => {
  const normalized = String(label || "").trim().toUpperCase();
  if (normalized.startsWith("CP")) return "CP";
  if (normalized.startsWith("EP")) return "EP";
  if (normalized.startsWith("MAP")) return "MAP";
  if (normalized.startsWith("AP")) return "AP";
  return null;
};

export const toMoneyNumber = (value: number | string | undefined | null): number => {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Number(num.toFixed(2));
};

export const formatCurrency = (value: number | string | undefined | null): string =>
  `\u20B9 ${toMoneyNumber(value).toFixed(2)}`;

export const formatDisplayDate = (value?: string | null): string => {
  if (!value) return "";
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const stripHtml = (value: string): string =>
  String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export const normalizeTextList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => {
        if (typeof item === "string") return [stripHtml(item)];
        if (typeof item === "number") return [String(item)];
        if (item && typeof item === "object") {
          const record = item as Record<string, unknown>;
          const candidate =
            record.description ??
            record.text ??
            record.title ??
            record.name ??
            record.type;
          return candidate ? [stripHtml(String(candidate))] : [];
        }
        return [];
      })
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return [];
    if ((text.startsWith("[") && text.endsWith("]")) || (text.startsWith("{") && text.endsWith("}"))) {
      try {
        return normalizeTextList(JSON.parse(text));
      } catch {
        // Fall through to plain text parsing.
      }
    }
    return text.split(/\r?\n|\||;/).map(stripHtml).map((part) => part.trim()).filter(Boolean);
  }

  if (typeof value === "number") return [String(value)];
  return [];
};

/**
 * Returns the canonical meal plans that can be inferred from a hotel option.
 *
 * Some AxisRooms rows do not populate `mealPlan`; they only send the
 * supported plans in `rateConditions`. Those conditions are useful display
 * metadata, but must not overwrite an explicit rate-level meal plan.
 */
export const getMealPlanCodes = (hotel: Record<string, unknown> | null | undefined): string[] => {
  if (!hotel) return [];

  const explicitValues = [hotel.mealPlan, hotel.meal_plan, hotel.mealPlanCode, hotel.meal_plan_code]
    .flatMap((value) => normalizeTextList(value));
  const conditionValues = [hotel.rateConditions, hotel.RateConditions, hotel.rate_conditions]
    .flatMap((value) => normalizeTextList(value));

  return Array.from(new Set(
    [...explicitValues, ...conditionValues]
      .map((value) => normalizeMealPlanLabel(value))
      .filter((value) => value !== "UNKNOWN"),
  ));
};

/**
 * Returns meal plans backed by the option's actual selectable rate identity.
 *
 * `rateConditions` are descriptive metadata and can list MAP/AP even when
 * the selected rate is actually CP. Header editors must not use those values
 * as selectable choices.
 */
export const getSelectableMealPlanCodes = (hotel: Record<string, unknown> | null | undefined): string[] => {
  if (!hotel) return [];

  const explicitCodes = [hotel.mealPlan, hotel.meal_plan, hotel.mealPlanCode, hotel.meal_plan_code]
    .flatMap((value) => normalizeTextList(value))
    .map((value) => normalizeMealPlanLabel(value))
    .filter((value) => value !== "UNKNOWN");
  const rateIdentityText = [
    hotel.rateOptionId,
    hotel.rateId,
    hotel.optionKey,
    hotel.bookingCode,
    hotel.searchReference,
    hotel.ratePlanCode,
    hotel.ratePlanName,
  ].map((value) => String(value || "").trim().toUpperCase()).join("|");
  const identityCodes = Array.from(rateIdentityText.matchAll(/(?:^|[^A-Z0-9])(CP|EP|MAP|AP)_PLAN(?:$|[^A-Z0-9])/g))
    .map((match) => match[1]);

  if (identityCodes.length > 0) {
    const identitySet = new Set(identityCodes);
    return Array.from(new Set(explicitCodes.filter((code) => identitySet.has(code))));
  }

  return Array.from(new Set(explicitCodes));
};

export const getSelectableMealPlanFilterOptions = (
  hotels: Array<unknown> = [],
): string[] => Array.from(new Set(
  hotels.flatMap((hotel) => {
    const record = hotel && typeof hotel === "object" ? hotel as Record<string, unknown> : {};
    return getSelectableMealPlanCodes(record);
  }),
)).sort((a, b) => a.localeCompare(b));

/** Display fallback for supplier rows whose meal plan is only in conditions. */
export const getMealPlanDisplayLabel = (hotel: Record<string, unknown> | null | undefined): string => {
  const codes = getMealPlanCodes(hotel);
  return codes.length > 0 ? codes.join(" / ") : "UNKNOWN";
};

export const pickListFromKeys = (source: Record<string, unknown>, keys: string[]): string[] => {
  for (const key of keys) {
    const values = normalizeTextList(source[key]);
    if (values.length > 0) return Array.from(new Set(values));
  }
  return [];
};

export const normalizeHotelStarCategory = (value: unknown): number | null => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const starLabelMatch = raw.match(/([1-5])\s*(?:\*|STAR)?/i);
  if (starLabelMatch) {
    const parsed = Number(starLabelMatch[1]);
    if (parsed >= 1 && parsed <= 5) return parsed;
  }
  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) return null;
  if (numeric >= 1 && numeric <= 5) return numeric;
  const lastDigit = Math.floor(numeric) % 10;
  if (numeric >= 10 && numeric < 100 && lastDigit >= 1 && lastDigit <= 5) return lastDigit;
  return null;
};

export const toNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const getStayKey = (hotel: Pick<ItineraryHotelRow, "itineraryRouteId" | "date" | "day"> & { stayKey?: string; routeIds?: number[] }): string => {
  const persistedStayKey = String((hotel as any).stayKey || "").trim();
  if (persistedStayKey) return persistedStayKey;
  const routeIds = Array.isArray((hotel as any).routeIds)
    ? (hotel as any).routeIds.map((id: unknown) => toNumber(id, 0)).filter((id: number) => id > 0)
    : [];
  if (routeIds.length > 1) {
    return `${routeIds.join(",")}|${String(hotel.date || hotel.day || "").trim()}`;
  }
  return `${toNumber(hotel.itineraryRouteId, 0)}::${String(hotel.date || hotel.day || "").trim()}`;
};

/** Continuous stays share selection identity, but panes are route/date scoped. */
export const getHotelPaneKey = (hotel: Pick<ItineraryHotelRow, "itineraryRouteId" | "date" | "day"> & { routeId?: number }): string => {
  const routeId = toNumber((hotel as any).itineraryRouteId ?? (hotel as any).routeId, 0);
  return `${routeId}::${String((hotel as any).date || (hotel as any).day || "").trim()}`;
};

export const findHotelRowForChangeRequest = <T extends Record<string, unknown>>(
  rows: readonly T[],
  routeId: number,
  routeDate: string,
): T | null => {
  const routeRows = rows.filter((row) =>
    toNumber(row.itineraryRouteId ?? row.itinerary_route_id ?? row.routeId, 0) === Number(routeId),
  );
  const normalizedDate = String(routeDate || '').slice(0, 10);
  const selectedRow = routeRows.find((row) =>
    String(
      row.date || row.checkInDate || row.hotelCheckInDate || row.hotel_check_in_date ||
      row.itineraryRouteDate || row.itinerary_route_date || '',
    ).slice(0, 10) === normalizedDate,
  );
  if (!selectedRow) return null;

  // Normalize legacy API row keys before passing the row into the existing
  // pane key and selection handlers, both of which use the camelCase shape.
  const selectedRouteId = Number(
    selectedRow.itineraryRouteId ?? selectedRow.itinerary_route_id ?? selectedRow.routeId ?? routeId,
  );
  const selectedDate = String(
    selectedRow.date || selectedRow.checkInDate || selectedRow.hotelCheckInDate ||
    selectedRow.hotel_check_in_date || selectedRow.itineraryRouteDate ||
    selectedRow.itinerary_route_date || '',
  );
  return {
    ...selectedRow,
    itineraryRouteId: selectedRouteId,
    date: selectedDate,
  } as T;
};

const normalizeRateIdentityText = (value: unknown): string => String(value ?? "").trim().toLowerCase();

const normalizeRateIdentityMoney = (value: unknown): number => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? Number(amount.toFixed(2)) : 0;
};

const normalizeNightlyRatesForIdentity = (value: unknown): Array<Record<string, unknown>> => {
  if (!Array.isArray(value)) return [];

  return (value as Array<Record<string, unknown>>).map((night) => ({
    date: normalizeRateIdentityText(night?.date),
    amountAfterTax: normalizeRateIdentityMoney(night?.amountAfterTax ?? night?.totalAmountAfterTax),
    baseAmount: normalizeRateIdentityMoney(night?.baseAmount),
    extraAdultCount: normalizeRateIdentityMoney(night?.extraAdultCount),
    extraChildCount: normalizeRateIdentityMoney(night?.extraChildCount),
    extraAdultRate: normalizeRateIdentityMoney(night?.extraAdultRate),
    extraChildRate: normalizeRateIdentityMoney(night?.extraChildRate),
  }));
};

/** Complete room/rate identity used for pending-vs-confirmed comparisons. */
export const getHotelRateIdentity = (hotel: HotelLike): string => JSON.stringify({
  canonicalHotelId: normalizeRateIdentityMoney(hotel.canonicalHotelId),
  provider: normalizeRateIdentityText(hotel.provider),
  hotelCode: normalizeRateIdentityText(hotel.hotelCode || hotel.hotelId),
  hotelName: normalizeRateIdentityText(hotel.hotelName),
  bookingCode: normalizeRateIdentityText(hotel.bookingCode),
  searchReference: normalizeRateIdentityText(hotel.searchReference),
  rateOptionId: normalizeRateIdentityText(hotel.rateOptionId ?? hotel.selectedRateOptionId),
  selectedRateOptionId: normalizeRateIdentityText(hotel.selectedRateOptionId),
  roomType: normalizeRateIdentityText(hotel.roomType || hotel.roomTypeName),
  mealPlan: normalizeRateIdentityText(normalizeMealPlanLabel(String(hotel.mealPlan || ""))),
  rateId: normalizeRateIdentityText(hotel.rateId),
  roomId: normalizeRateIdentityText(hotel.roomId),
  amountAfterTax: normalizeRateIdentityMoney(
    hotel.totalAmountAfterTax ??
      hotel.totalAmount ??
      hotel.netAmount ??
      (Number(hotel.totalHotelCost ?? hotel.pricePerNight ?? 0) + Number(hotel.totalHotelTaxAmount ?? hotel.taxAmount ?? 0)),
  ),
  routeIds: Array.isArray(hotel.routeIds)
    ? hotel.routeIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
    : [],
  nightlyRates: normalizeNightlyRatesForIdentity(hotel.nightlyRates),
});

export const getHotelOptionKey = (hotel: HotelLike): string => getHotelRateIdentity(hotel);

const getHotelRateReferences = (hotel: HotelLike): Set<string> => new Set(
  [hotel.selectedRateOptionId, hotel.rateOptionId, hotel.optionKey, hotel.searchReference, hotel.bookingCode]
    .map((value) => String(value ?? "").trim().toLowerCase())
    .filter(Boolean),
);

const getHotelStrongRateReferences = (hotel: HotelLike): Set<string> => new Set(
  [hotel.selectedRateOptionId, hotel.rateOptionId, hotel.optionKey]
    .map((value) => String(value ?? "").trim().toLowerCase())
    .filter(Boolean),
);

/**
 * Compares commercial rate identity before comparing the complete UI option
 * shape. Persisted selections may use a provider-prefixed hotel code while
 * the shared card uses the supplier's numeric code; the rateOptionId still
 * identifies the exact room/meal/rate and must win that alias difference.
 */
export const isSameHotelRateIdentity = (left: HotelLike, right: HotelLike): boolean => {
  const leftReferences = getHotelRateReferences(left);
  const rightReferences = getHotelRateReferences(right);
  if (leftReferences.size > 0 && rightReferences.size > 0) {
    for (const reference of leftReferences) {
      if (rightReferences.has(reference)) return true;
    }
    return false;
  }
  return getHotelOptionKey(left) === getHotelOptionKey(right);
};

/**
 * Compare the rate currently shown in a card with the committed selection.
 *
 * `isSameHotelRateIdentity` intentionally accepts any shared supplier
 * reference because persisted rows and availability rows can use different
 * aliases. That is useful for reconciliation, but it is too permissive for
 * the card button: suppliers can reuse a booking/search reference across
 * room or meal variants. The UI must therefore compare room and meal values
 * explicitly and require the strong rate reference to agree when both sides
 * provide one. Pricing fields are deliberately excluded because a refreshed
 * price does not itself mean that the user selected a different rate.
 */
export const isSameHotelSelectionIdentity = (left: HotelLike, right: HotelLike): boolean => {
  const leftRoomType = normalizeHotelDisplayName(getHotelRoomTypeValue(left)).toLowerCase();
  const rightRoomType = normalizeHotelDisplayName(getHotelRoomTypeValue(right)).toLowerCase();
  if (leftRoomType && rightRoomType && leftRoomType !== rightRoomType) return false;

  const leftMealPlan = getHotelMealPlanValue(left);
  const rightMealPlan = getHotelMealPlanValue(right);
  if (leftMealPlan && rightMealPlan && leftMealPlan !== rightMealPlan) return false;

  const leftStrongReferences = getHotelStrongRateReferences(left);
  const rightStrongReferences = getHotelStrongRateReferences(right);
  if (leftStrongReferences.size > 0 && rightStrongReferences.size > 0) {
    return Array.from(leftStrongReferences).some((reference) => rightStrongReferences.has(reference));
  }

  const leftRoomId = normalizeRateIdentityText(left.roomId);
  const rightRoomId = normalizeRateIdentityText(right.roomId);
  if (leftRoomId && rightRoomId && leftRoomId !== rightRoomId) return false;

  const leftRateId = normalizeRateIdentityText(left.rateId);
  const rightRateId = normalizeRateIdentityText(right.rateId);
  if (leftRateId && rightRateId && leftRateId !== rightRateId) return false;

  const leftReferences = getHotelRateReferences(left);
  const rightReferences = getHotelRateReferences(right);
  if (leftReferences.size > 0 && rightReferences.size > 0) {
    return Array.from(leftReferences).some((reference) => rightReferences.has(reference));
  }

  return Boolean(leftRoomType || leftMealPlan || leftRoomId || leftRateId) &&
    Boolean(rightRoomType || rightMealPlan || rightRoomId || rightRateId);
};

/**
 * Resolve the persisted row for a selected room without silently substituting
 * another rate from the same property. Supplier booking references are
 * route/date/rate scoped (especially TBO), so matching only by hotel name or
 * hotel code can persist the wrong night's reference and trigger the backend's
 * stale-rate guard.
 */
export const findRouteHotelForSelection = (
  hotels: ItineraryHotelRow[],
  selectedHotel: HotelLike,
  routeId: number,
  groupType: number,
): ItineraryHotelRow | null => {
  const candidates = hotels.filter((hotel) =>
    toNumber(hotel.itineraryRouteId || hotel.routeId, 0) === Number(routeId) &&
    (!groupType || toNumber(hotel.groupType, 0) === Number(groupType)),
  );
  if (candidates.length === 0) return null;

  const selectedReferences = getHotelRateReferences(selectedHotel);
  const rateMatch = candidates.find((candidate) => {
    const candidateReferences = getHotelRateReferences(candidate);
    return Array.from(selectedReferences).some((reference) => candidateReferences.has(reference));
  });
  if (rateMatch) return rateMatch;

  const selectedOptionKey = getHotelOptionKey(selectedHotel);
  const optionKeyMatches = candidates.filter((candidate) => getHotelOptionKey(candidate) === selectedOptionKey);
  if (optionKeyMatches.length === 1) return optionKeyMatches[0];

  const selectedDate = String(selectedHotel.date || selectedHotel.checkInDate || "").trim();
  const selectedAmount = getHotelDisplayAmount(selectedHotel);
  const sameStayMatches = candidates.filter((candidate) => {
    const candidateDate = String(candidate.date || candidate.checkInDate || "").trim();
    const dateMatches = !selectedDate || !candidateDate || candidateDate === selectedDate;
    const sameProperty = isSameHotelIdentity(candidate, selectedHotel);
    const sameRoomMeal = isSameRoomMealIdentity(candidate, selectedHotel);
    const candidateAmount = getHotelDisplayAmount(candidate);
    const amountMatches = selectedAmount <= 0 || candidateAmount <= 0 || Math.abs(candidateAmount - selectedAmount) <= 0.01;
    return dateMatches && sameProperty && sameRoomMeal && amountMatches;
  });

  // A unique fallback is safe; an arbitrary first row is not.
  return sameStayMatches.length === 1 ? sameStayMatches[0] : null;
};

const normalizeIdentityPart = (value: unknown): string => String(value ?? '').trim().toLowerCase();

const normalizePropertyIdentityPart = (value: unknown): string => {
  const normalized = normalizeIdentityPart(value);
  if (!normalized) return '';
  const numeric = Number(normalized);
  return Number.isFinite(numeric) && numeric <= 0 ? '' : normalized;
};

const normalizePropertyProvider = (value: unknown): string => {
  const provider = normalizeIdentityPart(value);
  // VSR is the display/provider alias used by the frontend for TBO rows.
  // Treat both labels as the same supplier namespace for property identity.
  return provider === 'vsr' ? 'tbo' : provider;
};

/** Normalize only the API's local AX alias when the canonical ID proves it. */
export const getHotelSupplierPropertyCode = (hotel: HotelLike): string => {
  const code = normalizePropertyIdentityPart(
    hotel.providerHotelCode ?? hotel.provider_hotel_code ?? hotel.hotelCode ?? hotel.hotel_code,
  );
  const provider = normalizePropertyProvider(hotel.provider ?? hotel.hotel_provider);
  const canonical = normalizePropertyIdentityPart(hotel.canonicalHotelId ?? hotel.hotelId);
  const localAlias = code.match(/^ax_dvi_hotel_(\d+)$/);
  return provider === 'axisrooms' && canonical && localAlias?.[1] === canonical ? canonical : code;
};

export const normalizeHotelIdentity = (hotel: HotelLike): string => {
  const provider = normalizeIdentityPart(hotel.provider ?? hotel.hotel_provider);
  const canonicalHotelId = normalizeIdentityPart(hotel.canonicalHotelId ?? hotel.hotelId);
  const providerHotelCode = normalizeIdentityPart(hotel.providerHotelCode ?? hotel.provider_hotel_code);
  const legacyHotelCode = normalizeIdentityPart(hotel.hotelCode ?? hotel.hotel_code);
  const property = canonicalHotelId
    ? `canonical:${canonicalHotelId}`
    : providerHotelCode
      ? `provider:${providerHotelCode}`
      : legacyHotelCode
        ? `legacy:${legacyHotelCode}`
        : 'unresolved';
  return `${provider}|${property}`;
};

/**
 * Stable identity for grouping supplier inventory into one property card.
 * The picker intentionally combines options from multiple recommendation
 * groups. Prefer the supplier property code because it is stable across the
 * rate rows returned by VSR/TBO; internal canonical IDs can differ when the
 * same supplier property is normalized more than once. Canonical IDs remain
 * the fallback when a supplier code is absent.
 */
export const getHotelCardGroupingIdentity = (hotel: HotelLike): string => {
  const provider = normalizeIdentityPart(hotel.provider ?? hotel.hotel_provider);
  if (!provider) return '';

  // Supplier responses can contain the same property with different internal
  // ids/codes across room and rate rows. The card represents the displayed
  // property, so use the normalized provider name as the stable grouping key
  // when it is available. This prevents one VSR hotel from becoming one card
  // per rate row while still keeping equal names from different providers
  // separate.
  const displayName = normalizeHotelDisplayName(String(hotel.hotelName || ''))
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  if (displayName) return `${provider}|name:${displayName}`;

  // All of these fields are supplier property-code aliases.  They must not
  // create different card namespaces merely because one normalization stage
  // populated providerHotelCode and another populated hotelCode.
  const supplierHotelCode = normalizeIdentityPart(
    hotel.providerHotelCode || hotel.provider_hotel_code || hotel.hotelCode || hotel.hotel_code,
  );
  if (supplierHotelCode) return `${provider}|supplier:${supplierHotelCode}`;

  const canonicalHotelId = normalizeIdentityPart(hotel.canonicalHotelId ?? hotel.hotelId);
  return canonicalHotelId ? `${provider}|canonical:${canonicalHotelId}` : '';
};

/**
 * Compare the identity of two rendered property cards.
 *
 * The generic property matcher intentionally treats a supplier code as
 * authoritative when canonical IDs are present. That is valid for rate and
 * persistence matching, but it is too broad for presentation: VSR/TBO can
 * return different displayed properties with the same supplier code. A
 * selected option must therefore be copied into a card only when the
 * displayed property is the same. Names are preferred when available; codes
 * are a fallback only when neither side has a name.
 */
export const isSameHotelCardIdentity = (a: HotelLike, b: HotelLike): boolean => {
  const providerA = normalizeIdentityPart(a.provider ?? a.hotel_provider);
  const providerB = normalizeIdentityPart(b.provider ?? b.hotel_provider);
  if (!providerA || !providerB || providerA !== providerB) return false;

  const displayNameA = normalizeHotelDisplayName(String(a.hotelName || ''))
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const displayNameB = normalizeHotelDisplayName(String(b.hotelName || ''))
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  if (displayNameA || displayNameB) return Boolean(displayNameA && displayNameB && displayNameA === displayNameB);

  const canonicalA = normalizePropertyIdentityPart(a.canonicalHotelId ?? a.hotelId);
  const canonicalB = normalizePropertyIdentityPart(b.canonicalHotelId ?? b.hotelId);
  if (canonicalA || canonicalB) return Boolean(canonicalA && canonicalB && canonicalA === canonicalB);

  const supplierCodeA = normalizePropertyIdentityPart(
    a.providerHotelCode ?? a.provider_hotel_code ?? a.hotelCode ?? a.hotel_code,
  );
  const supplierCodeB = normalizePropertyIdentityPart(
    b.providerHotelCode ?? b.provider_hotel_code ?? b.hotelCode ?? b.hotel_code,
  );
  return Boolean(supplierCodeA && supplierCodeB && supplierCodeA === supplierCodeB);
};

/** Compare explicit property namespaces without treating an internal hotel ID
 * as though it were a supplier property code. Hotel names are never identity. */
export const isSameHotelPropertyIdentity = (a: HotelLike, b: HotelLike): boolean => {
  const providerA = normalizePropertyProvider(a.provider ?? a.hotel_provider ?? a.providerDisplayName);
  const providerB = normalizePropertyProvider(b.provider ?? b.hotel_provider ?? b.providerDisplayName);
  if (!providerA || !providerB || providerA !== providerB) return false;

  const supplierCodeA = getHotelSupplierPropertyCode(a);
  const supplierCodeB = getHotelSupplierPropertyCode(b);
  const canonicalA = normalizePropertyIdentityPart(a.canonicalHotelId ?? a.hotelId);
  const canonicalB = normalizePropertyIdentityPart(b.canonicalHotelId ?? b.hotelId);
  if (providerA === 'offline' && canonicalA && canonicalB) {
    // Old saved cards can use the local master ID in place of the catalog
    // code. Accept that alias only for the same verified local property.
    return canonicalA === canonicalB && (
      !supplierCodeA || !supplierCodeB || supplierCodeA === supplierCodeB ||
      supplierCodeA === canonicalA || supplierCodeB === canonicalB
    );
  }
  if (providerA === 'axisrooms' && supplierCodeA === supplierCodeB &&
      [a, b].some(row => normalizePropertyIdentityPart(
        row.providerHotelCode ?? row.provider_hotel_code ?? row.hotelCode ?? row.hotel_code,
      ) !== getHotelSupplierPropertyCode(row)) &&
      (!canonicalA || !canonicalB || canonicalA !== canonicalB)) return false;
  // Supplier property codes are authoritative for supplier inventory. The
  // canonical hotelId may be a shared/internal row id and must not hide every
  // unrelated supplier property that happens to carry that same id.
  if (supplierCodeA && supplierCodeB) return supplierCodeA === supplierCodeB;

  return Boolean(canonicalA && canonicalB && canonicalA === canonicalB);
};

export const normalizeRoomMealIdentity = (hotel: HotelLike): string => [
  String(hotel.roomId || "").trim().toLowerCase(),
  String(hotel.rateId || "").trim().toLowerCase(),
  String(hotel.roomType || hotel.roomTypeName || "").trim().toLowerCase(),
  normalizeMealPlanLabel(String(hotel.mealPlan || "")).trim().toLowerCase(),
].join("|");

export const isSameHotelIdentity = (a: HotelLike, b: HotelLike): boolean =>
  isSameHotelPropertyIdentity(a, b);

export function getRoomCategoryEditorTarget(
  row: HotelLike, selected: HotelLike, planId: number, groupType: number,
) {
  const routeFor = (hotel: HotelLike) => Number(hotel.itineraryRouteId || hotel.routeId || hotel.itinerary_route_id || 0);
  const targetRoute = routeFor(row) || routeFor(selected);
  // A continuous stay shares its selected rate across rows. Its room detail
  // parent, however, belongs to a single itinerary route.
  const parent = [selected, row].find(candidate => {
    const candidateGroup = Number(candidate.groupType || candidate.group_type || groupType);
    return routeFor(candidate) === targetRoute && candidateGroup === groupType &&
      (candidate === selected || isSameHotelPropertyIdentity(candidate, selected)) &&
      Number(candidate.itineraryPlanHotelDetailsId || candidate.itinerary_plan_hotel_details_ID) > 0;
  });
  return {
    itinerary_plan_hotel_details_ID: Number(parent?.itineraryPlanHotelDetailsId || parent?.itinerary_plan_hotel_details_ID || 0),
    itinerary_plan_id: Number(row.itineraryPlanId || row.itinerary_plan_id || selected.itineraryPlanId || selected.itinerary_plan_id || planId),
    itinerary_route_id: targetRoute,
    hotel_id: Number(selected.hotelId || selected.hotel_id || selected.canonicalHotelId || 0),
    group_type: groupType,
    hotel_name: String(selected.hotelName || ''),
    hotel_code: String(selected.providerHotelCode || selected.provider_hotel_code || selected.hotelCode || selected.hotel_code || '').trim() || undefined,
    provider: String(selected.provider || selected.hotel_provider || '').trim().toLowerCase() || undefined,
  };
}

/**
 * Returns true when a property is already selected by another recommendation
 * group for the same logical stay.  Automatic recommendations may reuse a
 * property as a last-resort fallback, so this helper is intentionally only
 * used by manual selection surfaces and the manual-selection action guard.
 */
export const isHotelSelectedInAnotherGroup = (
  candidate: HotelLike,
  currentGroupType: number,
  selectedByGroup: Record<number, Record<string, HotelLike>> = {},
  userSelectedByGroup: Record<number, Record<string, HotelLike>> = {},
  getStayKey: (hotel: HotelLike) => string,
): boolean => {
  return getHotelSelectedInAnotherGroupType(
    candidate,
    currentGroupType,
    selectedByGroup,
    userSelectedByGroup,
    getStayKey,
  ) !== null;
};

export const getHotelSelectedInAnotherGroupType = (
  candidate: HotelLike,
  currentGroupType: number,
  selectedByGroup: Record<number, Record<string, HotelLike>> = {},
  userSelectedByGroup: Record<number, Record<string, HotelLike>> = {},
  getStayKey: (hotel: HotelLike) => string,
): number | null => {
  const candidateStayKey = String(getStayKey(candidate) || '').trim();
  const candidateLogicalStayKey = getHotelLogicalStayKey(candidate);
  const hasCandidateLogicalStay = Boolean(
    candidateLogicalStayKey &&
    candidateLogicalStayKey !== '::' &&
    candidateLogicalStayKey !== '0::',
  );
  if (!candidateStayKey && !candidateLogicalStayKey) return null;

  const groups = new Set([
    ...Object.keys(selectedByGroup || {}),
    ...Object.keys(userSelectedByGroup || {}),
  ]);

  for (const groupKey of groups) {
    if (Number(groupKey) === Number(currentGroupType)) continue;
    const selections = [
      ...Object.values(selectedByGroup?.[Number(groupKey)] || {}),
      ...Object.values(userSelectedByGroup?.[Number(groupKey)] || {}),
    ];
    if (selections.some((selection) =>
      (
        String(getStayKey(selection) || '').trim() === candidateStayKey ||
        (
          hasCandidateLogicalStay &&
          getHotelLogicalStayKey(selection) === candidateLogicalStayKey
        )
      ) &&
      isSameHotelPropertyIdentity(candidate, selection),
    )) return Number(groupKey);
  }

  return null;
};

export const isSameRoomMealIdentity = (a: HotelLike, b: HotelLike): boolean =>
  normalizeRoomMealIdentity(a) === normalizeRoomMealIdentity(b);

export const getStaySortValue = (hotel: HotelLike): string => [
  String(hotel.date || hotel.checkInDate || ""),
  String(hotel.day || ""),
  String(hotel.itineraryRouteId || hotel.routeId || ""),
].join("|");

export const sortStayGroupsByDate = (groups: ItineraryHotelRow[][]): ItineraryHotelRow[][] =>
  [...groups].sort((a, b) => getStaySortValue(a[0]).localeCompare(getStaySortValue(b[0])));

export const getEffectiveRoomCount = (hotel: Pick<ItineraryHotelRow, "noOfRooms">, roomCount: number): number =>
  Math.max(toNumber(roomCount, 0) || toNumber(hotel.noOfRooms, 1) || 1, 1);

export const getHotelBaseAmount = (hotel: HotelLike): number => toNumber(
  hotel.baseHotelCost ?? hotel.basePricePerNight ?? hotel.baseAmount ?? 0,
);

/** VSR returns the selected occupancy price for all requested rooms. */
export const isVsrHotel = (hotel: HotelLike): boolean => {
  const provider = String(
    (hotel as any).provider ?? (hotel as any).hotel_provider ?? '',
  ).trim().toLowerCase();
  const hotelCode = String(
    (hotel as any).providerHotelCode ??
    (hotel as any).hotelCode ??
    (hotel as any).hotel_code ??
    '',
  ).trim().toUpperCase();

  // AxisRooms rows can inherit a stale `tbo` provider from a merged
  // selection snapshot after a continuous-stay room update. The explicit
  // supplier identity/code is stronger than that legacy fallback.
  if (provider === 'axisrooms' || hotelCode.startsWith('AX_')) return false;

  return String((hotel as any).providerDisplayName ?? '').trim().toLowerCase() === 'vsr' ||
    provider === 'tbo';
};

export const DEFAULT_VSR_HOTEL_CARD_LIMIT = 50;

export const getHotelCardLimitForPage = (page: number, batchSize = 20): number => {
  const normalizedPage = Math.max(1, Math.floor(Number(page) || 1));
  const normalizedBatchSize = Math.max(1, Math.floor(Number(batchSize) || 1));
  return normalizedPage * normalizedBatchSize;
};

/**
 * Enforce the VSR property-card limit and the card ordering contract.
 * The first bucket combines priority VSR with other live providers, followed
 * by non-priority VSR and then offline inventory. Each bucket is ordered by
 * its live/display price.
 */
export const capVsrHotelCards = <T>(
  cards: T[],
  configuredLimit: unknown,
  getHotel: (card: T) => HotelLike,
  isSelectedCard?: (card: T) => boolean,
): T[] => {
  const parsedLimit = Number(configuredLimit);
  const limit = Number.isInteger(parsedLimit) && parsedLimit > 0
    ? Math.min(parsedLimit, 500)
    : DEFAULT_VSR_HOTEL_CARD_LIMIT;
  const isPriorityCard = (card: T): boolean => {
    const hotel = getHotel(card) || {};
    return Boolean(hotel.isPriority) || Boolean((hotel as any).rateOptions?.some?.((option: any) => option?.isPriority));
  };
  const propertyKey = (card: T): string => {
    const hotel = getHotel(card) || {};
    const name = normalizeHotelDisplayName(String(hotel.hotelName || ''))
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
    const code = String(
      hotel.providerHotelCode || hotel.hotelCode || hotel.hotelId || hotel.canonicalHotelId || '',
    ).trim().toLowerCase();
    return `${name || code || 'unknown'}|${String(hotel.provider || '').trim().toLowerCase()}`;
  };

  const vsrCards: T[] = [];
  const seenVsr = new Set<string>();
  cards.forEach((card) => {
    const hotel = getHotel(card) || {};
    if (!isVsrHotel(hotel)) {
      return;
    }
    const key = propertyKey(card);
    if (seenVsr.has(key)) return;
    seenVsr.add(key);
    vsrCards.push(card);
  });

  const priorityCards = vsrCards.filter(isPriorityCard);
  const lowPriorityCards = vsrCards.filter((card) => !isPriorityCard(card));
  const selectedVsr = priorityCards.length >= limit
    ? priorityCards.slice(0, limit)
    : [...priorityCards, ...lowPriorityCards.slice(0, limit - priorityCards.length)];
  const allowed = new Set(selectedVsr.map(propertyKey));

  const retained = cards.filter((card) => !isVsrHotel(getHotel(card) || {}) || allowed.has(propertyKey(card)));
  const priceOf = (card: T): number => {
    const hotel = getHotel(card) || {};
    const price = Number(
      hotel.totalHotelCost ?? hotel.totalStayPrice ?? hotel.totalPrice ?? hotel.price ?? 0,
    );
    return Number.isFinite(price) ? price : Number.MAX_SAFE_INTEGER;
  };
  const bucketOf = (card: T): number => {
    const hotel = getHotel(card) || {};
    const provider = String(hotel.provider || hotel.hotel_provider || '').trim().toLowerCase();
    const providerName = String(hotel.providerDisplayName || '').trim().toLowerCase();
    const offline = provider === 'offline' || providerName === 'offline';
    if (offline) return 2;
    if (isVsrHotel(hotel)) return isPriorityCard(card) ? 0 : 1;
    return 0;
  };

  return retained
    .map((card, index) => ({ card, index }))
    .sort((left, right) =>
      Number(Boolean(isSelectedCard?.(right.card))) - Number(Boolean(isSelectedCard?.(left.card))) ||
      bucketOf(left.card) - bucketOf(right.card) ||
      priceOf(left.card) - priceOf(right.card) ||
      left.index - right.index,
    )
    .map(({ card }) => card);
};

export const getVsrRoomCount = (hotel: HotelLike, roomCount?: number): number =>
  Math.max(toNumber(roomCount, 0) || toNumber((hotel as any).roomCount, 0) || toNumber((hotel as any).noOfRooms, 1) || 1, 1);

/** Display-only amount. Package and persistence calculations must use the aggregate amount. */
export const getHotelDisplayAmountPerRoom = (hotel: HotelLike, roomCount?: number): number => {
  const amount = getHotelDisplayAmount(hotel);
  return isVsrHotel(hotel) ? amount / getVsrRoomCount(hotel, roomCount) : amount;
};

/** Display-only base amount for the hotel card. */
export const getHotelBaseAmountPerRoom = (hotel: HotelLike, roomCount?: number): number => {
  const amount = getHotelBaseAmount(hotel);
  return isVsrHotel(hotel) ? amount / getVsrRoomCount(hotel, roomCount) : amount;
};

const getDirectHotelAmount = (hotel: HotelLike): number => {
  // `totalHotelCost` is the API-calculated payable amount (room cost plus
  // supplements, margin, and any applicable tax).  `totalPrice`/`totalAmount`
  // can be a supplier/stay aggregate and must not replace that payable total
  // in the row header or package subtotal.
  const payableTotal = toNumber(
    hotel.totalHotelCost ?? (hotel as any).total_hotel_cost,
    0,
  );
  if (payableTotal > 0) return payableTotal;
  const directTotal = toNumber(hotel.totalAmount ?? hotel.totalPrice, 0);
  if (directTotal > 0) return directTotal;
  const totalHotelCost = toNumber(hotel.totalHotelCost ?? hotel.perNightAmount ?? hotel.pricePerNight, 0);
  const totalHotelTaxAmount = toNumber(hotel.totalHotelTaxAmount ?? hotel.taxAmount, 0);
  const computedAmount = totalHotelCost + totalHotelTaxAmount;
  return computedAmount > 0 ? computedAmount : totalHotelCost;
};

const getSelectionMetadata = (hotel: HotelLike): Record<string, unknown> => {
  const rawSnapshot = (hotel as any).selectedPriceSnapshot ?? (hotel as any).selected_price_snapshot;
  let snapshot: Record<string, unknown> = {};
  if (rawSnapshot && typeof rawSnapshot === 'object') {
    snapshot = rawSnapshot as Record<string, unknown>;
  } else if (typeof rawSnapshot === 'string' && rawSnapshot.trim()) {
    try {
      const parsed = JSON.parse(rawSnapshot);
      if (parsed && typeof parsed === 'object') snapshot = parsed as Record<string, unknown>;
    } catch {
      // Ignore malformed legacy snapshots and use the normalized row fields.
    }
  }
  const selection = (hotel as any).selection && typeof (hotel as any).selection === 'object'
    ? (hotel as any).selection as Record<string, unknown>
    : {};
  return { ...selection, ...snapshot };
};

/**
 * A persisted price is valid only for the same provider/rate currently being
 * rendered. Older rows can survive a supplier switch and otherwise make a
 * newly selected offline hotel inherit a previous TBO price.
 */
const hasCurrentSelectionIdentity = (hotel: HotelLike): boolean => {
  const metadata = getSelectionMetadata(hotel);
  const normalize = (value: unknown): string => String(value ?? '').trim().toLowerCase();
  const currentProvider = normalize((hotel as any).provider || (hotel as any).hotel_provider);
  const selectedProvider = normalize(metadata.provider || (hotel as any).selectedProvider);
  if (currentProvider && selectedProvider && currentProvider !== selectedProvider) return false;

  const currentOptionKey = normalize((hotel as any).optionKey);
  const selectedOptionKey = normalize(metadata.optionKey);
  const currentIdentities = [
    (hotel as any).rateOptionId,
    (hotel as any).bookingCode,
    (hotel as any).searchReference,
  ].map(normalize).filter(Boolean);
  const selectedIdentities = [
    metadata.rateOptionId,
    metadata.rateId,
    metadata.bookingCode,
    metadata.searchReference,
    (hotel as any).selectedRateOptionId,
    (hotel as any).selected_rate_option_id,
  ].map(normalize).filter(Boolean);

  // A persisted offline option key may omit the room ID while the current
  // availability key includes it. Compare the stable rate portion of the
  // composite key before declaring the persisted amount stale.
  const comparableOptionKey = (value: string): string => {
    const parts = value.split('|');
    return parts.length >= 5 ? parts.filter((_, index) => index !== 2).join('|') : value;
  };
  const hasSharedExplicitIdentity = currentIdentities.some((identity) => selectedIdentities.includes(identity));
  const optionKeysMatch = Boolean(
    currentOptionKey && selectedOptionKey &&
    comparableOptionKey(currentOptionKey) === comparableOptionKey(selectedOptionKey),
  );
  if ((currentIdentities.length > 0 || currentOptionKey) &&
      (selectedIdentities.length > 0 || selectedOptionKey) &&
      !hasSharedExplicitIdentity && !optionKeysMatch) {
    // The current row has a rate identity and it is not the persisted rate.
    // Same-property rows can still have different room/meal prices, so a
    // property match is not enough to reuse the old payable total.
    return false;
  }

  // Room IDs are not stable across all persisted supplier snapshots: some
  // offline rows include the room ID in the composite option key while the
  // persisted selection snapshot only contains the room-type label. Compare
  // IDs when both sides have them; otherwise compare room-type labels. This
  // keeps a valid payable selection (e.g. 4,389) while still rejecting a
  // genuinely different room.
  const currentRoomId = normalize((hotel as any).roomId);
  const selectedRoomId = normalize(metadata.roomId || metadata.room_id);
  if (currentRoomId && selectedRoomId && currentRoomId !== selectedRoomId) return false;
  const currentRoomType = normalize((hotel as any).roomType || (hotel as any).roomTypeName);
  const selectedRoomType = normalize(metadata.roomType || metadata.room_type || metadata.roomTypeName);
  if (currentRoomType && selectedRoomType && currentRoomType !== selectedRoomType) return false;
  const currentMeal = normalizeMealPlanLabel(String((hotel as any).mealPlan || '')).toLowerCase();
  const selectedMeal = normalizeMealPlanLabel(String(metadata.mealPlan || metadata.meal_plan || '')).toLowerCase();
  if (currentMeal && currentMeal !== 'unknown' && selectedMeal && selectedMeal !== 'unknown' && currentMeal !== selectedMeal) return false;
  return true;
};

/**
 * Returns the current availability amount for a row that contains nested
 * rate options. The parent row may also contain selected_* fields from an
 * older provider/rate; those fields must not win over the current option.
 */
const getCurrentRateOptionAmount = (hotel: HotelLike): number => {
  const rateOptions = Array.isArray((hotel as any).rateOptions)
    ? (hotel as any).rateOptions
    : [];
  if (rateOptions.length === 0) return 0;

  const normalize = (value: unknown): string => String(value ?? '').trim().toLowerCase();
  const rowIdentities = new Set(
    [
      (hotel as any).optionKey,
      (hotel as any).rateOptionId,
      (hotel as any).selectedRateOptionId,
      (hotel as any).selected_rate_option_id,
      (hotel as any).bookingCode,
      (hotel as any).searchReference,
    ].map(normalize).filter(Boolean),
  );
  const rowRoomId = normalize((hotel as any).roomId);
  const rowRoomType = normalize((hotel as any).roomType || (hotel as any).roomTypeName);
  const rowMealPlan = normalizeMealPlanLabel(String((hotel as any).mealPlan || '')).toLowerCase();

  const matchingOption = rateOptions.find((option: any) => {
    const optionIdentities = [
      option?.optionKey,
      option?.rateOptionId,
      option?.bookingCode,
      option?.searchReference,
    ].map(normalize).filter(Boolean);
    if (rowIdentities.size > 0 && optionIdentities.some((identity) => rowIdentities.has(identity))) {
      return true;
    }
    const optionRoomId = normalize(option?.roomId);
    const optionRoomType = normalize(option?.roomType || option?.roomTypeName);
    const optionMealPlan = normalizeMealPlanLabel(String(option?.mealPlan || '')).toLowerCase();
    return Boolean(
      rowRoomId && optionRoomId && rowRoomId === optionRoomId ||
      rowRoomType && optionRoomType && rowRoomType === optionRoomType &&
        (!rowMealPlan || !optionMealPlan || rowMealPlan === optionMealPlan),
    );
  });

  // A single current option is unambiguous even when legacy rows have no
  // option identity. With multiple options, never guess a rate.
  const option = matchingOption || (rateOptions.length === 1 ? rateOptions[0] : null);
  return option ? getDirectHotelAmount(option) : 0;
};

export const getHotelDisplayAmount = (hotel: HotelLike): number => {
  const apiPayableTotal = toNumber(
    (hotel as any).totalHotelCost ?? (hotel as any).total_hotel_cost,
    0,
  );
  const selectedPricePerNight = toNumber(
    (hotel as any).selectedPricePerNight ??
      (hotel as any).selected_price_per_night ??
      0,
    0,
  );
  const persistedTotal = selectedPricePerNight > 0
    ? selectedPricePerNight
    : toNumber(
        (hotel as any).selectedTotalPrice ??
          (hotel as any).selected_total_price ??
          (hotel as any).selection?.totalPrice ??
          0,
        0,
      );

  // A selected row is a financial record, not merely an availability card.
  // Prefer its current payable total over the card's base/rate-option amount.
  // The identity guard prevents an old provider/rate from leaking into a
  // newly displayed live/offline row.
  const hasSelectionMarker = Boolean(
    (hotel as any).isSelected === true ||
    String((hotel as any).selectionOrigin || '').trim().toUpperCase() === 'USER_SELECTED' ||
    Number((hotel as any).selectionId || 0) > 0,
  );
  const currentSelectionIdentity = hasCurrentSelectionIdentity(hotel);
  if (apiPayableTotal > 0 && hasSelectionMarker && currentSelectionIdentity) {
    return apiPayableTotal;
  }
  if (persistedTotal > 0 && hasSelectionMarker && currentSelectionIdentity) {
    return persistedTotal;
  }

  const currentRateOptionAmount = getCurrentRateOptionAmount(hotel);
  if (currentRateOptionAmount > 0) return currentRateOptionAmount;

  return getDirectHotelAmount(hotel);
};

export const getHotelAmountWithRooms = (hotel: HotelLike): number => getHotelDisplayAmount(hotel);

export const isPlaceholderHotel = (hotel?: HotelLike | null): boolean => {
  if (!hotel) return true;
  const name = String(hotel.hotelName || "").trim().toLowerCase();
  const provider = String(hotel.provider || "").trim().toLowerCase();
  const availabilityStatus = String(hotel.availabilityStatus || "").trim().toUpperCase();
  return name === "no hotel available" ||
    name === "no hotels available" ||
    name.includes("no hotel booked") ||
    name.includes("stay arranged externally") ||
    provider === "external" ||
    availabilityStatus === "NO_SUPPLIER_AVAILABILITY" ||
    availabilityStatus === "UNAVAILABLE" ||
    availabilityStatus === "RESTRICTED" ||
    availabilityStatus === "STALE" ||
    availabilityStatus === "UNKNOWN" ||
    hotel.externalStay === true;
};

export const isExternalStayRow = (hotel?: HotelLike | null): boolean => {
  if (!hotel) return false;
  const provider = String(hotel.provider || "").trim().toLowerCase();
  const hotelName = String(hotel.hotelName || "").trim().toLowerCase();
  const availabilityStatus = String(hotel.availabilityStatus || "").trim().toUpperCase();
  return hotel.externalStay === true ||
    provider === "external" || provider === "none" || provider === "self-arranged" ||
    availabilityStatus === "NO_SUPPLIER_AVAILABILITY" ||
    hotelName === "no hotel available" ||
    hotelName === "no hotels available" ||
    hotelName.includes("no hotel booked") ||
    hotelName.includes("no hotels available") ||
    hotelName.includes("stay arranged externally");
};

/** Returns true only for a stay explicitly removed by the user. */
export const isOwnStayRow = (hotel?: HotelLike | null): boolean => {
  if (!hotel) return false;
  const directOrigin = String(
    hotel.selectionOrigin ??
    hotel.selection_origin ??
    (hotel.selection as Record<string, unknown> | undefined)?.selectionOrigin ??
    (hotel.selection as Record<string, unknown> | undefined)?.selection_origin ??
    '',
  ).trim().toUpperCase();
  if (directOrigin === 'USER_REMOVED') return true;

  const snapshot = parsePricingSnapshot(
    hotel.selectedPriceSnapshot ?? hotel.selected_price_snapshot,
  );
  return String(snapshot?.selectionOrigin ?? snapshot?.selection_origin ?? '')
    .trim()
    .toUpperCase() === 'USER_REMOVED';
};

export const isSelectableHotel = (hotel?: HotelLike | null): boolean => {
  if (!hotel) return false;
  if (hotel.completeStayBookable === false) return false;
  // A rate can be bookable for one night but unavailable for the complete
  // multi-night stay. The card renderer uses these stay-level flags, so the
  // row/header selection predicate must apply them as well.
  if ((hotel as any).hotelStayCompleteStayBookable === false) return false;
  if ((hotel as any).hotelStayIsSelectable === false) return false;
  const availabilityStatus = String(hotel.availabilityStatus || "").trim().toUpperCase();
  const stayAvailabilityStatus = String((hotel as any).hotelStayAvailabilityStatus || "").trim().toUpperCase();
  const offlineApproval = availabilityStatus === "OFFLINE_APPROVAL_REQUIRED" ||
    String(hotel.provider || "").trim().toLowerCase() === "offline" ||
    hotel.bookingMode === "MANUAL_APPROVAL" ||
    hotel.requiresHotelApproval === true;
  if (["NOT_BOOKABLE", "NO_SUPPLIER_AVAILABILITY", "UNAVAILABLE", "RESTRICTED", "STALE", "UNKNOWN"].includes(availabilityStatus)) return false;
  if (["NOT_BOOKABLE", "NO_SUPPLIER_AVAILABILITY", "UNAVAILABLE", "RESTRICTED", "STALE", "UNKNOWN"].includes(stayAvailabilityStatus)) return false;
  if (hotel.externalStay === true) return false;
  if (!offlineApproval && (hotel.isBookable === false || hotel.isLiveBookable === false)) return false;
  if (offlineApproval && hotel.isSelectable === false) return false;
  const provider = String(hotel.provider || "").trim().toLowerCase();
  if (!provider || provider === "external" || provider === "none" || provider === "self-arranged") return false;
  // Supplements alone do not make a room selectable. A room type must have
  // a positive base occupancy rate (SINGLE/DOUBLE, resolved by the backend
  // for the itinerary occupancy); otherwise a suite-like supplement-only
  // option can appear in the dropdown and later produce a zero room cost.
  const baseRateFields = [
    (hotel as any).baseHotelCost,
    (hotel as any).basePricePerNight,
    (hotel as any).baseAmount,
    (hotel as any).roomRate,
  ];
  const hasExplicitBaseRate = baseRateFields.some((value) => value !== undefined && value !== null && value !== '');
  if (hasExplicitBaseRate && !baseRateFields.some((value) => Number(value) > 0)) return false;
  const amount = getHotelAmountWithRooms(hotel);
  return Number.isFinite(amount) && amount > 0;
};

/** Property changes can use a different room or rate on another night. */
export const isHotelDropdownOption = (hotel: HotelLike): boolean => {
  if (typeof hotel.hotelDropdownBookable === 'boolean') return hotel.hotelDropdownBookable;
  if (typeof hotel.hotelStayCompleteStayBookable === 'boolean') {
    return hotel.hotelStayCompleteStayBookable && hotel.hotelStayIsSelectable !== false;
  }
  return hotel.isSelectable !== false &&
    String(hotel.availabilityStatus ?? '').toUpperCase() !== 'NO_AVAILABILITY' &&
    !(hotel.unavailableDates?.length) &&
    isSelectableHotel(hotel);
};

/**
 * Returns true when the provider's room/rate response is the authoritative
 * occupancy price. Offline hotels are confirmed manually, and AxisRooms
 * returns occupancy pricing from its ARI rows; neither provider should be
 * rejected merely because the card does not expose separate supplement
 * columns. Their actual room-rate/date coverage is still validated elsewhere.
 */
export const usesAuthoritativeOccupancyPricing = (hotel?: HotelLike | null): boolean => {
  const provider = String(
    hotel?.provider ?? hotel?.hotel_provider ?? '',
  ).trim().toLowerCase();
  return ['tbo', 'vsr', 'offline', 'axisrooms', 'ax'].includes(provider);
};

export const findMatchingRoomMealInStay = (
  stayHotels: ItineraryHotelRow[],
  previousSelectedHotel?: ItineraryHotelRow | null,
): ItineraryHotelRow | null => {
  if (!previousSelectedHotel) return null;
  return stayHotels.find((hotel) =>
    isSelectableHotel(hotel) &&
    isSameHotelIdentity(hotel, previousSelectedHotel) &&
    isSameRoomMealIdentity(hotel, previousSelectedHotel),
  ) || null;
};

/**
 * Returns rows that may be selected automatically. Live supplier rows always
 * win; offline inventory is eligible only when this stay has no live option.
 * Persisted or user-selected rows are handled separately by the selection
 * state and are never overwritten here.
 */
export const getAutoSelectableHotelsRespectingPreviousRoomMeal = (
  stayHotels: ItineraryHotelRow[],
  previousSelectedHotel?: ItineraryHotelRow | null,
): ItineraryHotelRow[] => {
  const liveSelectableHotels = stayHotels.filter((hotel) =>
    isSelectableHotel(hotel) && String(hotel.provider || '').trim().toLowerCase() !== 'offline',
  );
  const selectableHotels = liveSelectableHotels.length > 0
    ? liveSelectableHotels
    : stayHotels.filter((hotel) => isSelectableHotel(hotel));

  if (!previousSelectedHotel || selectableHotels.length === 0) {
    return selectableHotels;
  }

  const fairCandidates = selectableHotels.filter((hotel) => {
    if (!isSameHotelIdentity(hotel, previousSelectedHotel)) return true;
    return isSameRoomMealIdentity(hotel, previousSelectedHotel);
  });

  return fairCandidates.length > 0 ? fairCandidates : selectableHotels;
};

export const getMealPlanCodeOnly = (value: unknown): string => {
  const code = normalizedLabelToCode(normalizeMealPlanLabel(String(value || "")));
  return code || String(value || "").trim() || "-";
};

const MEAL_PLAN_FILTER_ORDER = [
  "EP",
  "CP",
  "MAP",
  "AP",
];

/**
 * Meal-plan choices for a stay-level filter/selection.
 *
 * Keep the four supported plans visible even when the current supplier
 * snapshot has no matching rate. This makes the control a stable filter
 * contract; selecting an unavailable plan can then show an explicit empty
 * state instead of making the options appear/disappear between refreshes.
 */
export const getMealPlanFilterOptions = (
  hotels: Array<unknown> = [],
  includeDefaultPlans = true,
): string[] => {
  const options = new Set([
    ...(includeDefaultPlans ? MEAL_PLAN_FILTER_ORDER : []),
    ...hotels.flatMap((hotel) => {
      const record = hotel && typeof hotel === "object" ? hotel as Record<string, unknown> : {};
      return [
        normalizeMealPlanLabel(String(record.mealPlan ?? "")),
        ...getMealPlanCodes(record),
      ];
    }).filter((mealPlan) => mealPlan && mealPlan !== "UNKNOWN"),
  ]);

  return Array.from(options).sort((a, b) => {
    const aIndex = MEAL_PLAN_FILTER_ORDER.indexOf(a);
    const bIndex = MEAL_PLAN_FILTER_ORDER.indexOf(b);
    if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });
};

/** Applies a meal-plan filter without mutating the supplied hotel rows. */
export const filterHotelsByMealPlan = <T>(
  hotels: T[],
  selectedMealPlan?: string,
): T[] => {
  const normalizedFilter = normalizeMealPlanLabel(String(selectedMealPlan || "")).trim().toLowerCase();
  if (!normalizedFilter || normalizedFilter === "unknown") return hotels;

  return hotels.filter((hotel) => {
    const record = hotel && typeof hotel === "object"
      ? hotel as Record<string, unknown>
      : {};
    return getSelectableMealPlanCodes(record).some((value) =>
      normalizeMealPlanLabel(value).trim().toLowerCase() === normalizedFilter,
    );
  });
};

export type MealPlanSelectionFlags = {
  all: boolean;
  breakfast: boolean;
  lunch: boolean;
  dinner: boolean;
};

/**
 * Builds the legacy selection flags from the canonical meal-plan code.
 * The code/rate identity is authoritative; these flags are compatibility
 * fields only. MAP is represented as breakfast plus one major meal (the
 * canonical backend definition uses dinner as its deterministic flag form).
 */
export const getMealPlanSelectionFlags = (value: unknown): MealPlanSelectionFlags => {
  const code = normalizedLabelToCode(normalizeMealPlanLabel(String(value || "")));
  switch (code) {
    case "CP":
      return { all: false, breakfast: true, lunch: false, dinner: false };
    case "MAP":
      return { all: false, breakfast: true, lunch: false, dinner: true };
    case "AP":
      return { all: true, breakfast: true, lunch: true, dinner: true };
    case "EP":
      return { all: false, breakfast: false, lunch: false, dinner: false };
    default:
      return { all: false, breakfast: false, lunch: false, dinner: false };
  }
};

export const getRoomMealDisplayLabel = (hotel: HotelLike): string => {
  const roomType = String(hotel.roomType || hotel.roomTypeName || "Room").trim();
  return `${roomType} / ${getMealPlanCodeOnly(hotel.mealPlan)}`;
};

export const getAutoSkipRoomMealMismatchMessage = (
  hotel: HotelLike,
  selectedForStay?: HotelLike | null,
  previousSelectedHotel?: HotelLike | null,
): string => {
  if (!hotel || !previousSelectedHotel || !isSelectableHotel(hotel)) return "";
  if (selectedForStay && getHotelOptionKey(hotel) === getHotelOptionKey(selectedForStay)) return "";
  if (!isSameHotelIdentity(hotel, previousSelectedHotel) || isSameRoomMealIdentity(hotel, previousSelectedHotel)) return "";
  return [
    "Not auto-selected because the room type or meal plan is different from the previous night.",
    `Previous: ${getRoomMealDisplayLabel(previousSelectedHotel)}.`,
    `This option: ${getRoomMealDisplayLabel(hotel)}.`,
    "You can still choose this manually if you want.",
  ].join(" ");
};

export const hasSelectableHotelIdentity = (hotel: HotelLike): boolean => {
  const canonicalHotelId = Number(hotel.canonicalHotelId ?? hotel.canonical_hotel_id ?? NaN);
  if (Number.isFinite(canonicalHotelId) && canonicalHotelId > 0) return true;
  const hotelId = Number(hotel.hotelId ?? hotel.hotel_id ?? hotel.id ?? NaN);
  if (Number.isFinite(hotelId) && hotelId > 0) return true;
  return Boolean(String(hotel.bookingCode || "").trim() || String(hotel.searchReference || "").trim() || String(hotel.hotelName || "").trim());
};

export const getLowestRoomTypeAmount = (roomTypeOptions: HotelRoomDetail[]): number =>
  roomTypeOptions.reduce((lowest, option) => {
    const optionAmount = getHotelDisplayAmount(option);
    if (lowest === 0) return optionAmount;
    if (optionAmount <= 0) return lowest;
    return optionAmount < lowest ? optionAmount : lowest;
  }, 0);

export const getLowestRoomTypeBaseAmount = (roomTypeOptions: HotelRoomDetail[]): number =>
  roomTypeOptions.reduce((lowest, option) => {
    const optionAmount = getHotelBaseAmount(option);
    if (lowest === 0) return optionAmount;
    if (optionAmount <= 0) return lowest;
    return optionAmount < lowest ? optionAmount : lowest;
  }, 0);

export const getHotelsForStay = (
  sourceHotels: ItineraryHotelRow[],
  routeId: number,
  stayDate: string,
  groupType: number | undefined,
  planId: number,
  roomCount: number,
  stayDestination = '',
): HotelRoomDetail[] => {
  const normalizeStayDate = (value: unknown): string => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
    // Route timestamps are stored as UTC representations of India-local
    // midnight. Compare the business date, not the UTC calendar date.
    return new Date(parsed.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
  };
  const normalizedStayDate = normalizeStayDate(stayDate);
  const normalizeDestination = (value: unknown): string => String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const normalizedStayDestination = normalizeDestination(stayDestination);
  const destinationMatches = (hotel: ItineraryHotelRow): boolean => {
    if (!normalizedStayDestination) return true;
    const hotelDestination = normalizeDestination(hotel.destination);
    if (!hotelDestination) return true;
    return hotelDestination === normalizedStayDestination ||
      hotelDestination.includes(normalizedStayDestination) ||
      normalizedStayDestination.includes(hotelDestination);
  };
  const isIncompleteStayRow = (hotel: ItineraryHotelRow): boolean =>
    hotel.completeStayBookable === false;
  const routeMatches = (hotel: ItineraryHotelRow): boolean => {
    const primaryRouteId = toNumber(hotel.itineraryRouteId || hotel.routeId, 0);
    if (primaryRouteId === routeId) return true;
    const routeIds = [
      ...(Array.isArray((hotel as any).routeIds) ? (hotel as any).routeIds : []),
      ...(Array.isArray((hotel as any).completeStayRouteIds) ? (hotel as any).completeStayRouteIds : []),
    ];
    if (routeIds.some((candidateRouteId) => toNumber(candidateRouteId, 0) === routeId)) return true;
    return false;
  };
  const dateMatches = (hotel: ItineraryHotelRow): boolean => {
    const hotelDate = normalizeStayDate(hotel.date || hotel.checkInDate || hotel.itineraryRouteDate);
    if (hotelDate === normalizedStayDate) return true;
    const availableDates = [
      ...(Array.isArray((hotel as any).availableDates) ? (hotel as any).availableDates : []),
      ...(Array.isArray((hotel as any).completeStayDates) ? (hotel as any).completeStayDates : []),
    ];
    if (availableDates.some((availableDate) => normalizeStayDate(availableDate) === normalizedStayDate)) return true;
    if (!isIncompleteStayRow(hotel)) return false;
    return (Array.isArray(hotel.unavailableDates) ? hotel.unavailableDates : [])
      .some((unavailableDate) => normalizeStayDate(unavailableDate) === normalizedStayDate);
  };
  const hotelsForRoute = sourceHotels
    .filter(routeMatches)
    // groupType 0 is the shared supplier inventory used by every
    // recommendation tab. It must remain visible when a concrete tab is
    // active; otherwise paged rows disappear and the expanded pane closes.
    .filter((hotel) => !groupType || groupType <= 0 ||
      toNumber(hotel.groupType, 0) === 0 ||
      toNumber(hotel.groupType, 0) === toNumber(groupType, 0))
    .filter(dateMatches)
    .filter(destinationMatches)
    .flatMap((hotel) => {
      const rateOptions = Array.isArray((hotel as any).rateOptions)
        ? (hotel as any).rateOptions
        : [];

      // Supplier rows (especially TBO) can contain several meal-plan rates in
      // one `rateOptions` array. Expose each rate as a selectable UI option;
      // filtering only the parent row makes MAP/AP/EP appear to have no rates.
      // When rate options are present they are the current provider snapshot.
      // Do not also expose the parent row: it can carry selected_* pricing
      // from a previous hotel/rate and would otherwise become a duplicate
      // card with a stale amount.
      const expandedRows = (rateOptions.length > 0 ? rateOptions : [null]).map((rateOption: any) => rateOption ? ({
          ...hotel,
          ...rateOption,
          hotelId: hotel.hotelId,
          canonicalHotelId: hotel.canonicalHotelId,
          hotelCode: hotel.hotelCode,
          hotelName: hotel.hotelName,
          category: hotel.category,
          provider: rateOption.provider || hotel.provider,
          providerDisplayName: rateOption.providerDisplayName || hotel.providerDisplayName,
          groupType: hotel.groupType,
          itineraryRouteId: hotel.itineraryRouteId,
          routeIds: hotel.routeIds,
          date: hotel.date,
          day: hotel.day,
          destination: hotel.destination,
          mealPlan:
            rateOption.mealPlan ||
            rateOption.mealPlanCode ||
            rateOption.ratePlanName ||
            hotel.mealPlan,
          roomType: rateOption.roomType || hotel.roomType,
          // A nested option is authoritative for room/rate identity. Do not
          // fall back to the parent row here: parent rows can still contain
          // the previously selected room's booking code, roomId, rateId, or
          // price. That creates the recorded Suite/MAP versus Deluxe/CP mix.
          bookingCode: rateOption.bookingCode || rateOption.booking_code,
          searchReference: rateOption.searchReference || rateOption.search_reference,
          tboAvailabilityHotelCode: rateOption.tboAvailabilityHotelCode,
          rateOptionId: rateOption.rateOptionId || rateOption.rate_option_id,
          optionKey: rateOption.optionKey || rateOption.option_key,
          roomId: rateOption.roomId || rateOption.room_id,
          rateId: rateOption.rateId || rateOption.rate_id,
          roomTypeId: rateOption.roomTypeId || rateOption.room_type_id,
          pricePerNight: rateOption.pricePerNight ?? hotel.pricePerNight ?? hotel.totalHotelCost,
          totalStayPrice:
            rateOption.totalStayPrice ??
            rateOption.totalPrice ??
            rateOption.price ??
            hotel.totalStayPrice,
          totalHotelCost:
            rateOption.totalStayPrice ??
            rateOption.totalPrice ??
            rateOption.price ??
            hotel.totalHotelCost,
          totalHotelTaxAmount: rateOption.totalHotelTaxAmount ?? hotel.totalHotelTaxAmount,
          totalAmount:
            rateOption.totalStayPrice ??
            rateOption.totalPrice ??
            rateOption.price ??
            getHotelAmountWithRooms(hotel),
          // Availability is computed at the parent stay level for some
          // supplier snapshots. Preserve it when expanding a nested rate
          // option; otherwise a partial-stay Axis rate can lose the
          // unavailable dates and render as merely "Restricted".
          availableDates: rateOption.availableDates ?? hotel.availableDates,
          unavailableDates: rateOption.unavailableDates ?? hotel.unavailableDates,
          completeStayBookable: rateOption.completeStayBookable ?? hotel.completeStayBookable,
          completeStayRouteIds: rateOption.completeStayRouteIds ?? hotel.completeStayRouteIds,
          // A hotel-level card can remain selectable when the cheapest valid
          // room changes between nights. Keep the concrete option's strict
          // state above, but carry the server's property-level decision for
          // the card action.
          hotelStayAvailableDates: rateOption.hotelStayAvailableDates ?? hotel.hotelStayAvailableDates,
          hotelStayUnavailableDates: rateOption.hotelStayUnavailableDates ?? hotel.hotelStayUnavailableDates,
          hotelStayCompleteStayBookable: rateOption.hotelStayCompleteStayBookable ?? hotel.hotelStayCompleteStayBookable,
          hotelStayCompleteStayRouteIds: rateOption.hotelStayCompleteStayRouteIds ?? hotel.hotelStayCompleteStayRouteIds,
          hotelStayAvailabilityMessage: rateOption.hotelStayAvailabilityMessage ?? hotel.hotelStayAvailabilityMessage,
          hotelStayAvailabilityStatus: rateOption.hotelStayAvailabilityStatus ?? hotel.hotelStayAvailabilityStatus,
          hotelStayIsSelectable: rateOption.hotelStayIsSelectable ?? hotel.hotelStayIsSelectable,
          availabilityStatus: rateOption.availabilityStatus ?? hotel.availabilityStatus,
          availabilityMessage: rateOption.availabilityMessage ?? hotel.availabilityMessage,
          isSelectable: rateOption.isSelectable ?? hotel.isSelectable,
          // The expanded option is priced by the current snapshot. Clear
          // legacy selection fields inherited from the parent row so an old
          // provider selection cannot override this rate.
          selectedTotalPrice: undefined,
          selected_total_price: undefined,
          selectedPricePerNight: undefined,
          selected_price_per_night: undefined,
          selection: undefined,
          rateOptions: undefined,
        }) : hotel);

      return expandedRows.map((expandedHotel) => ({
        ...expandedHotel,
        itineraryPlanId: planId,
        hotelCategory: expandedHotel.category,
        pricePerNight: expandedHotel.pricePerNight ?? expandedHotel.totalHotelCost,
        perNightAmount: expandedHotel.totalHotelCost,
        taxAmount: expandedHotel.totalHotelTaxAmount || 0,
        totalAmount: getHotelAmountWithRooms(expandedHotel),
        noOfRooms: getEffectiveRoomCount(expandedHotel, roomCount),
        roomTypeName: expandedHotel.roomType,
        availableRoomTypes: expandedHotel.roomType
          ? [{ roomTypeId: 1, roomTypeTitle: expandedHotel.roomType }]
          : [],
      } as HotelRoomDetail));
    });

  const uniqueByRateOption = new Map<string, HotelRoomDetail>();
  hotelsForRoute.forEach((hotel) => {
    const key = [
      String(hotel.provider || ""), String(hotel.bookingCode || ""), String(hotel.searchReference || ""),
      String(hotel.hotelId || ""), String(hotel.roomType || ""), String(hotel.mealPlan || ""),
      String(hotel.availabilityStatus || ""), String(hotel.totalHotelCost || 0), String(hotel.totalHotelTaxAmount || 0),
    ].join("|");
    if (!uniqueByRateOption.has(key)) uniqueByRateOption.set(key, hotel);
  });
  return Array.from(uniqueByRateOption.values());
};

export const mergeHotelOptions = (...hotelGroups: HotelRoomDetail[][]): HotelRoomDetail[] => {
  const rows = hotelGroups.flat().filter(Boolean);
  // First-wins offer de-duplication preserves card order and selection identity,
  // but must not discard fresh quote metadata for that exact room/rate/date.
  const quoteKeys = (row: HotelRoomDetail): string[] => {
    const prefix = [
      String(row.provider || '').toLowerCase(),
      normalizeHotelDisplayName(String(row.hotelName || '')).toLowerCase(),
      String(row.roomType || row.roomTypeName || '').toLowerCase(),
      String(row.mealPlan || row.mealPlanCode || '').toLowerCase(),
      Number(row.itineraryRouteId || row.routeId || 0),
      String(row.date || row.checkInDate || '').slice(0, 10),
    ];
    return [...getHotelRateReferences(row)].map(reference => JSON.stringify([...prefix, reference]));
  };
  const quotes = new Map<string, { row: HotelRoomDetail; quote: unknown }>();
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(row, 'cardQuote')) {
      for (const key of quoteKeys(row)) quotes.set(key, { row, quote: row.cardQuote });
    }
  }
  const uniqueByRateOption = new Map<string, HotelRoomDetail>();
  rows.forEach((original) => {
    const keyWithQuote = quoteKeys(original).find(key => {
      const source = quotes.get(key);
      return source && isSameHotelSelectionIdentity(original, source.row);
    });
    const hotel = keyWithQuote ? { ...original, cardQuote: quotes.get(keyWithQuote)!.quote } : original;
    // A supplier rate identity is canonical.  Do not merge a fresh rate with
    // an older option merely because the property/room/meal/price happen to
    // look similar.  This is especially important for date-scoped offline
    // and AxisRooms references.
    const propertyIdentity = normalizeHotelDisplayName(String(hotel.hotelName || ""))
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "") ||
      String(hotel.canonicalHotelId || hotel.hotelId || hotel.hotelCode || "")
        .trim()
        .toLowerCase();
    const visibleOfferKey = propertyIdentity ? [
      String(hotel.provider || "").trim().toLowerCase(),
      propertyIdentity,
      String(hotel.roomType || hotel.roomTypeName || "").trim().toLowerCase(),
      String(hotel.mealPlan || "").trim().toLowerCase(),
      Number(hotel.totalHotelCost || hotel.totalStayPrice || hotel.totalPrice || hotel.pricePerNight || hotel.price || 0).toFixed(2),
    ].join("|") : "";
    const key = visibleOfferKey
      ? `visible:${visibleOfferKey}`
      : [
          "legacy",
          String(hotel.provider || ""), String(hotel.bookingCode || ""), String(hotel.searchReference || ""),
          String(hotel.hotelId || ""), String(hotel.roomType || hotel.roomTypeName || ""), String(hotel.mealPlan || ""),
          String(hotel.availabilityStatus || ""), String(hotel.totalHotelCost || hotel.pricePerNight || 0),
          String(hotel.totalHotelTaxAmount || hotel.taxAmount || 0),
        ].join("|");
    const existing = uniqueByRateOption.get(key);
    if (!existing) {
      uniqueByRateOption.set(key, hotel);
      return;
    }

    const options = [
      ...(Array.isArray(existing.rateOptions) ? existing.rateOptions : [existing]),
      ...(Array.isArray(hotel.rateOptions) ? hotel.rateOptions : [hotel]),
    ];
    const seenOptions = new Set<string>();
    const mergedOptions = options.filter((option: any) => {
      const optionKey = String(
        option?.rateOptionId || option?.selectedRateOptionId || option?.optionKey ||
        option?.bookingCode || option?.searchReference || "",
      ).trim().toLowerCase() || JSON.stringify(option);
      if (seenOptions.has(optionKey)) return false;
      seenOptions.add(optionKey);
      return true;
    });
    uniqueByRateOption.set(key, { ...existing, rateOptions: mergedOptions });
  });
  return Array.from(uniqueByRateOption.values());
};

export const mergeHotelCardOptions = (
  savedOption: HotelRoomDetail | undefined,
  ...hotelGroups: HotelRoomDetail[][]
): { cardOptions: HotelRoomDetail[]; selectedOption?: HotelRoomDetail } => {
  const cardOptions = mergeHotelOptions(...hotelGroups);
  if (!savedOption) return { cardOptions };

  if (isMixedAxisRoomsSelection(savedOption)) {
    // A supplier reference identifies one room rate. The saved selection
    // carries the full allocation and its route price across both categories.
    const savedKey = getHotelOptionKey(savedOption);
    return {
      cardOptions: [savedOption, ...cardOptions.filter((option) => getHotelOptionKey(option) !== savedKey)],
      selectedOption: savedOption,
    };
  }

  const matchingOption = cardOptions.find((option) =>
    isSameHotelRateIdentity(option, savedOption) &&
    isSameHotelSelectionIdentity(option, savedOption),
  );
  if (matchingOption) return { cardOptions, selectedOption: matchingOption };

  // A visually identical cached offer can hide the saved supplier reference
  // during deduplication. Preserve the saved rate alongside the live options.
  return { cardOptions: [savedOption, ...cardOptions], selectedOption: savedOption };
};
