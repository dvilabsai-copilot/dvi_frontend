import { api } from "@/lib/api";
import { getHotelRoomCategories } from "@/services/hotelRoomCategories";
import { replaceStaahBrandForDisplay } from "@/utils/hotelProviderDisplay";
import type { ItineraryHotelDetailsResponse, ItineraryHotelRow, ItineraryHotelSelectionRouteState } from "../itinerary-details/itinerary-details.types";
import { getHotelCodeForBooking, inferHotelProvider, normalizeHotelProvider } from "../itinerary-details/utils/hotelBookingNormalization.utils";
import { isSyntheticPreviousDayBillingRow } from "./earlyCheckInReconciliation";
import { buildAuthoritativeSelectedHotelRow, getSelectedHotelRoutePayable, isSameHotelPropertyIdentity, getEffectiveRoomCount, getHotelBaseAmountPerRoom, isOwnStayRow } from "./hotelList.utils";

export const offlineBookingStatusLabels = {
  pending: "Awaiting",
  waitinglist: "Waitinglist",
  blocked: "Blocked",
  confirmed: "Confirmed",
  sold_out: "Sold Out",
  cancelled: "Cancelled",
} as const;

export type OfflineBookingStatus = keyof typeof offlineBookingStatusLabels;

export type OfflineBookingRoom = {
  nightDate?: string;
  category: string;
  quantity: number;
  rate: number;
  extraBeds: number;
  extraBedRate: number;
  childrenWithoutBed: number;
  childWithoutBedRate: number;
};

export type OfflineBookingDetails = {
  confirmedBy: string;
  emails: string[];
  phone: string;
  status: OfflineBookingStatus;
  rooms: OfflineBookingRoom[];
  cancellationPolicies: Array<{ beforeDate: string; percentage: number }>;
  // DVI SCRUM-466 cancellation notes and voucher PDF
  cancellationNotes?: string;
  hotelResponse?: {
    status: OfflineBookingStatus;
    reservationNumber: string;
    verifiedBy: string;
    phone: string;
    email: string;
    remarks: string;
    submittedAt: string;
  };
};

export function offlineBookingContactRequirements(status: OfflineBookingStatus, previous?: OfflineBookingDetails) {
  const confirmed = status === "confirmed";
  return {
    email: confirmed,
    name: confirmed && (previous?.status !== "confirmed" || Boolean(previous.confirmedBy?.trim())),
    phone: confirmed && (previous?.status !== "confirmed" || Boolean(previous.phone?.trim())),
  };
}

export type OfflineStayIdentity = {
  routeId: number;
  hotelKey: string;
  checkIn: string;
  checkOut: string;
};

export type OfflineVoucherStay = OfflineStayIdentity & {
  hotelName: string;
  destination: string;
};

export type OfflineBookingStay = OfflineVoucherStay & {
  coveredRouteIds?: number[];
  mealPlanSegments?: Array<{ checkIn: string; checkOut: string; mealPlan: string }>;
  hotelId?: number;
  hotelDetailsId?: number;
  providerLabel: string;
  defaults: OfflineBookingDetails;
};

export type SavedOfflineBooking = OfflineStayIdentity & {
  details: OfflineBookingDetails;
  version: number;
};

export type OfflineHotelBookingDefaults = {
  confirmedBy: string;
  contacts: Record<string, Pick<OfflineBookingDetails, "emails" | "phone">>;
};

export type OfflineVoucherTemplate = "hotel-voucher";
export type ItineraryLeadGuest = { salutation: string; name: string; contactNo?: string };

export const offlineVoucherStay = ({ routeId, hotelKey, checkIn, checkOut, hotelName, destination }: OfflineBookingStay): OfflineVoucherStay => ({
  routeId, hotelKey, checkIn, checkOut, hotelName, destination: destination || "",
});

export const offlineBookingKey = ({ routeId, hotelKey, checkIn, checkOut }: OfflineStayIdentity) =>
  JSON.stringify([routeId, hotelKey, checkIn, checkOut]);

const endpoint = (planId: number, groupType: number) =>
  `/itineraries/${planId}/offline-hotel-bookings/${groupType}`;

export const offlineHotelBookingApi = {
  leadGuest: (planId: number, signal?: AbortSignal): Promise<ItineraryLeadGuest> =>
    api(`/hotel-blocks/lead-guest/${planId}`, { signal, cache: "no-store", redirectOnForbidden: false }),
  saveLeadGuest: (planId: number, guest: ItineraryLeadGuest): Promise<ItineraryLeadGuest> =>
    api(`/hotel-blocks/lead-guest/${planId}`, { method: "PUT", body: guest, redirectOnForbidden: false }),
  roomCategories: async (planId: number, groupType: number, stay: OfflineBookingStay, signal: AbortSignal) => {
    const delimiter = stay.hotelKey.indexOf(":");
    const { rooms } = await getHotelRoomCategories({
      itinerary_plan_hotel_details_ID: stay.hotelDetailsId ?? 0,
      itinerary_plan_id: planId,
      itinerary_route_id: stay.routeId,
      hotel_id: stay.hotelId ?? 0,
      group_type: groupType,
      provider: stay.hotelKey.slice(0, delimiter),
      hotel_code: stay.hotelKey.slice(delimiter + 1),
      hotel_name: stay.hotelName,
    }, signal);
    return rooms.flatMap(room => room.available_room_types.map(category => category.room_type_title));
  },
  list: (planId: number, groupType: number, signal?: AbortSignal): Promise<SavedOfflineBooking[]> =>
    api(endpoint(planId, groupType), { signal, cache: "no-store", redirectOnForbidden: false }),
  confirmedStays: (planId: number, groupType: number, signal?: AbortSignal): Promise<OfflineStayIdentity[]> =>
    api(`${endpoint(planId, groupType)}/confirmed-stays`, { signal, cache: "no-store", redirectOnForbidden: false }),
  defaults: (planId: number, groupType: number, hotelKeys: string[], signal?: AbortSignal): Promise<OfflineHotelBookingDefaults> =>
    api(`${endpoint(planId, groupType)}/contacts?includeConfirmedBy=true`, {
      method: "POST", body: { hotelKeys }, signal, redirectOnForbidden: false,
    }),
  save: (planId: number, groupType: number, booking: SavedOfflineBooking): Promise<SavedOfflineBooking> =>
    api(endpoint(planId, groupType), { method: "PUT", body: booking, redirectOnForbidden: false }),
  previewVoucher: (
    planId: number, groupType: number, template: OfflineVoucherTemplate, stay: OfflineVoucherStay, details: OfflineBookingDetails,
  ): Promise<{ subject: string; html: string }> =>
    api(`${endpoint(planId, groupType)}/voucher-preview`, {
      method: "POST", body: { template, stay, details }, redirectOnForbidden: false,
    }),
  sendVouchers: (
    planId: number, groupType: number, template: OfflineVoucherTemplate, stays: Array<OfflineVoucherStay & { version: number; recipientEmail?: string }>, // DVI SCRUM-466 selected primary recipient and preview notes
  ): Promise<{ results: Array<{
    key: string;
    status: "sent" | "demo" | "partial" | "failed" | "skipped";
    message?: string;
  }> }> =>
    // DVI SCRUM-466 bounded voucher delivery: no automatic retry when a send outcome is unknown.
    (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 150000 * Math.max(1, stays.length));
      try {
        return await api(`${endpoint(planId, groupType)}/voucher-emails`, {
          method: "POST", body: { template, stays }, redirectOnForbidden: false, signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted) throw new Error("Email delivery response timed out. Delivery is not confirmed. Check the recipient inbox and backend logs before retrying.");
        throw error;
      } finally { clearTimeout(timer); }
    })(),
};

const toDate = (value?: string | null) => value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? "";

function hotelKeyFor(entry: unknown, provider = normalizeHotelProvider(entry) || inferHotelProvider(entry)) {
  const hotel = entry as Partial<ItineraryHotelRow>;
  const property = provider === "offline" && Number(hotel.hotelId) > 0
    ? hotel.hotelId
    : hotel.providerHotelCode || getHotelCodeForBooking(hotel) || hotel.hotelName || "";
  return `${provider}:${String(property).trim().toLowerCase()}`;
}

export function hasOfflineConfirmation(hotel: unknown, date: string | undefined, confirmedStays: readonly OfflineStayIdentity[]) {
  if (!hotel || !date || !confirmedStays.length) return false;
  const night = toDate(date);
  const key = hotelKeyFor(hotel);
  return confirmedStays.some((stay) => stay.hotelKey === key && stay.checkIn <= night && night < stay.checkOut);
}

function nextDate(date: string) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return Number.isNaN(next.getTime()) ? "" : next.toISOString().slice(0, 10);
}

function positiveNumber(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && value != null && value !== ""
    ? number
    : fallback;
}

const money = (value: unknown, fallback = 0) => Number(positiveNumber(value, fallback).toFixed(2));
const count = (value: unknown, fallback = 0) => Math.floor(positiveNumber(value, fallback));

type BookingNight = { date: string; rooms: OfflineBookingRoom[] };

function roomsForNights(nights: BookingNight[]) {
  const firstRooms = nights[0].rooms;
  return nights.every(night => JSON.stringify(night.rooms) === JSON.stringify(firstRooms))
    ? firstRooms
    : nights.flatMap(({ date, rooms }) => rooms.map(room => ({ ...room, nightDate: date })));
}

function roomArrangement(rooms: OfflineBookingRoom[]) {
  return JSON.stringify(rooms.map(({ rate: _rate, ...room }) => room));
}

// DVI SCRUM-466 child-with-bed supplement mapping
export type OfflineBookingOccupancy = { extraBedCount?: number; childWithBedCount?: number; childWithoutBedCount?: number };

// The existing voucher has one extra-bed quantity/rate pair. Combine the
// independently recorded adult and child bed supplements without adding a
// second charge for occupancy already included in the supplier room fare.
// DVI SCRUM-466 recorded bed rate parity: carry only missing fields from a matched saved route; never use another hotel or invent a charge.
const recordedSupplementKeys = [
  'extraBedCount', 'extraBedRate', 'extraBedAmount', 'extraBedCost', 'totalExtraBedCost',
  'childWithBedCount', 'childWithBedRate', 'childWithBedAmount', 'childWithBedCost', 'totalChildWithBedCost',
  'childWithoutBedCount', 'childWithoutBedRate', 'childWithoutBedAmount', 'childWithoutBedCost', 'totalChildWithoutBedCost',
] as const;
function missingRecordedSupplements(preferred: Record<string, unknown>, fallback: Record<string, unknown>, ratesOnly = false) {
  const result: Record<string, unknown> = {};
  for (const key of recordedSupplementKeys) {
    if (ratesOnly && !/Count$|Rate$/.test(key)) continue;
    if (preferred[key] != null || fallback[key] == null) continue;
    const amountGroup = recordedSupplementKeys.filter(other => other !== key && /Amount$|Cost$/.test(other) &&
      other.replace(/^total/, '').replace(/Amount$|Cost$/, '').toLowerCase() === key.replace(/^total/, '').replace(/Amount$|Cost$/, '').toLowerCase());
    if (/Amount$|Cost$/.test(key) && amountGroup.some(other => preferred[other] != null)) continue;
    result[key] = fallback[key];
  }
  return result;
}

function bedSupplementDefaults(source: Record<string, unknown>, occupancy?: OfflineBookingOccupancy) {
  const supplement = (quantityValue: unknown, rateValue: unknown, amountValue: unknown, requested?: number) => {
    const recorded = count(quantityValue);
    const rate = money(rateValue);
    const amount = money(amountValue);
    // Requested counts are authoritative for an unitemized bundled fare.
    // Do not count a child bed a second time if the supplier put it in extraBedCount.
    const quantity = requested != null && rate === 0 && amount === 0 ? count(requested) : recorded;
    const paise = amount > 0 ? Math.round(amount * 100) : recorded * Math.round(rate * 100);
    if (paise > 0 && quantity === 0) throw new Error('A hotel supplement charge has no recorded quantity. Please check the selected room pricing.');
    return { quantity, paise };
  };
  const adult = supplement(source.extraBedCount, source.extraBedRate,
    source.extraBedAmount ?? source.extraBedCost ?? source.totalExtraBedCost, occupancy?.extraBedCount);
  const child = supplement(source.childWithBedCount, source.childWithBedRate,
    source.childWithBedAmount ?? source.childWithBedCost ?? source.totalChildWithBedCost, occupancy?.childWithBedCount);
  const without = supplement(source.childWithoutBedCount, source.childWithoutBedRate,
    source.childWithoutBedAmount ?? source.childWithoutBedCost ?? source.totalChildWithoutBedCost, occupancy?.childWithoutBedCount);
  const extraBeds = adult.quantity + child.quantity;
  const bedPaise = adult.paise + child.paise;
  // Do not round a blended per-bed rate if doing so changes the actual total.
  // The current two-decimal DTO cannot encode every possible mixed rate.
  if ((extraBeds && bedPaise % extraBeds !== 0) || (without.quantity && without.paise % without.quantity !== 0)) {
    throw new Error('Hotel supplement rates cannot be combined exactly into one two-decimal rate. Please review the room allocation.');
  }
  return { extraBeds, extraBedRate: extraBeds ? bedPaise / extraBeds / 100 : 0,
    childrenWithoutBed: without.quantity, childWithoutBedRate: without.quantity ? without.paise / without.quantity / 100 : 0 };
}

function readRoomDefaults(
  row: ItineraryHotelRow & { roomRate?: number; extraBedRate?: number; childWithoutBedRate?: number },
  roomCount: number,
  occupancy?: OfflineBookingOccupancy,
): OfflineBookingRoom[] {
  const snapshot = row.selectedPriceSnapshot;
  const snapshotRecord = snapshot && typeof snapshot === 'object' ? snapshot as Record<string, unknown> : {};
  const supplementSource = { ...row, ...missingRecordedSupplements(row as unknown as Record<string, unknown>, snapshotRecord, true) };
  const breakdown: unknown = snapshot && typeof snapshot === "object" && "roomTypeBreakdown" in snapshot
    ? snapshot.roomTypeBreakdown
    : row.roomTypeBreakdown;
  const rooms: OfflineBookingRoom[] = [];
  const provider = normalizeHotelProvider(row) || inferHotelProvider(row);
  // A bundled VSR fare can omit bed counts. Only use requested counts when
  // a single room category allocation is unambiguous; never copy counts into every room.
  const bundledOccupancy = provider === "tbo" || provider === "vsr" ? occupancy : undefined;
  const defaultRate = money(row.roomRate, getHotelBaseAmountPerRoom(row, roomCount));

  if (Array.isArray(breakdown)) {
    for (const room of breakdown) {
      const category = String(room?.roomType || room?.roomTypeTitle || "").trim();
      if (!category || category === "-") continue;
      const values = {
        category,
        quantity: Math.max(1, count(room.roomCount, 1)),
        rate: money(room.roomRate ?? room.roomCost, defaultRate),
        ...bedSupplementDefaults(breakdown.length === 1 ? { ...supplementSource, ...room } : room,
          breakdown.length === 1 ? bundledOccupancy : undefined),
      };
      const sameCategory = rooms.find((item) =>
        item.category === values.category && item.rate === values.rate &&
        item.extraBedRate === values.extraBedRate && item.childWithoutBedRate === values.childWithoutBedRate,
      );
      if (sameCategory) {
        sameCategory.quantity += values.quantity;
        sameCategory.extraBeds += values.extraBeds;
        sameCategory.childrenWithoutBed += values.childrenWithoutBed;
      } else {
        rooms.push(values);
      }
    }
  }
  if (rooms.length) return rooms;

  const category = String(row.displayRoomType || row.roomType || "").trim();
  return category && category !== "-" ? [{
    category,
    quantity: getEffectiveRoomCount(row, roomCount),
    rate: defaultRate,
    ...bedSupplementDefaults(supplementSource as unknown as Record<string, unknown>, bundledOccupancy),
  }] : [];
}

// DVI SCRUM-466 meal plan and calculation equals: display metadata only; do not change saved room pricing or booking payloads.
export function offlineRoomMealPlan(
  stay: Pick<OfflineBookingStay, "checkIn" | "checkOut" | "mealPlanSegments">,
  rooms: readonly Pick<OfflineBookingRoom, "nightDate">[],
): string {
  const dates = rooms.map(room => room.nightDate).filter((date): date is string => Boolean(date));
  const segments = (stay.mealPlanSegments ?? []).filter(segment =>
    segment.checkIn < stay.checkOut && segment.checkOut > stay.checkIn &&
    (!dates.length || dates.some(date => segment.checkIn <= date && date < segment.checkOut)));
  const plans = [...new Set(segments.map(segment => segment.mealPlan || "—"))];
  return plans.join(" / ") || "—";
}

export function getOfflineBookingStays(
  rows: ItineraryHotelRow[],
  roomCount: number,
  savedRoutes: ItineraryHotelSelectionRouteState[] = [],
  destinations: Record<number, string> = {},
  occupancy?: OfflineBookingOccupancy,
): OfflineBookingStay[] {
  const selectedRoutes = new Map(savedRoutes.filter(route => route.selectionStatus === "SELECTED")
    .map(route => [route.routeId, route]));
  const coveredRoutes = new Set<number>();
  const savedStays = savedRoutes.flatMap((route): OfflineBookingStay[] => {
    const selected = route.selected;
    if (route.selectionStatus !== "SELECTED" || !selected?.hotelName ||
      ["external", "none", "self-arranged"].includes(String(selected.provider).toLowerCase()) ||
      selected.authoritativeParentRouteId !== route.routeId) return [];

    const checkIn = toDate(selected.authoritativeCheckInDate);
    const checkOut = toDate(selected.authoritativeCheckOutDate);
    const routeIds = selected.authoritativeRouteIds || [];
    const hotelKey = hotelKeyFor(selected);
    if (!checkIn || checkOut <= checkIn || routeIds[0] !== route.routeId) return [];

    let date = checkIn;
    const nights: BookingNight[] = [];
    const mealPlanSegments: NonNullable<OfflineBookingStay["mealPlanSegments"]> = [];
    for (const routeId of routeIds) {
      const night = selectedRoutes.get(routeId);
      if (!night?.selected || toDate(night.routeDate) !== date ||
        night.selected.authoritativeParentRouteId !== route.routeId ||
        hotelKeyFor(night.selected) !== hotelKey ||
        toDate(night.selected.authoritativeCheckInDate) !== checkIn ||
        toDate(night.selected.authoritativeCheckOutDate) !== checkOut) return [];

      const selectedNight = { ...night.selected.selectedPriceSnapshot, ...night.selected };
      const matchedNight = rows.find(row => Number(row.itineraryRouteId || row.routeId) === routeId &&
        hotelKeyFor(row) === hotelKey && String(row.roomType || '').trim() === String(night.selected?.roomType || '').trim() &&
        String(row.mealPlanCode || row.mealPlan || '').trim().toUpperCase() === String(night.selected?.mealPlan || '').trim().toUpperCase() &&
        (night.selected?.rateOptionId ? row.rateOptionId === night.selected.rateOptionId :
          night.selected?.selectionKey ? row.selectionKey === night.selected.selectionKey : false));
      const rooms = readRoomDefaults({
        ...selectedNight,
        ...missingRecordedSupplements(selectedNight, (matchedNight || {}) as unknown as Record<string, unknown>),
        selectedPriceSnapshot: undefined,
        noOfRooms: night.selected.noOfRooms ?? night.selected.roomCount ?? night.selected.totalRooms,
      } as ItineraryHotelRow, roomCount, occupancy);
      nights.push({ date, rooms });
      const nextNight = nextDate(date);
      mealPlanSegments.push({ checkIn: date, checkOut: nextNight, mealPlan: String(night.selected.mealPlan || "").trim().toUpperCase() });
      date = nextNight;
    }
    if (date !== checkOut) return [];
    routeIds.forEach(routeId => coveredRoutes.add(routeId));

    const displayRow = rows.find(row => Number(row.itineraryRouteId || row.routeId) === route.routeId &&
      hotelKeyFor(row) === hotelKey);
    return [{
      routeId: route.routeId, checkIn, checkOut, hotelKey,
      coveredRouteIds: routeIds,
      mealPlanSegments,
      hotelId: selected.canonicalHotelId ?? displayRow?.hotelId,
      hotelDetailsId: displayRow?.itineraryPlanHotelDetailsId,
      hotelName: selected.hotelName,
      destination: destinations[route.routeId] || displayRow?.destination || "",
      providerLabel: replaceStaahBrandForDisplay(
        displayRow?.providerDisplayName || (selected.provider === "tbo" ? "VSR"
          : selected.provider === "offline" ? "Offline" : selected.provider),
      ),
      defaults: {
        confirmedBy: "",
        emails: [],
        phone: "",
        status: displayRow?.voucherCancelled || displayRow?.manualConfirmationStatus === "CANCELLED" ? "cancelled" : "pending",
        rooms: roomsForNights(nights),
        cancellationPolicies: [],
      },
    }];
  });

  type DatedStay = { stay: OfflineBookingStay; mealPlan: string; nights: BookingNight[] };
  const datedStays = rows.flatMap((row): DatedStay[] => {
    const hotelName = String(row.hotelName || "").trim();
    const provider = normalizeHotelProvider(row) || inferHotelProvider(row);
    const routeId = Number(row.itineraryRouteId || row.routeId);
    const routeDate = toDate(row.date) || toDate(row.itineraryRouteDate) || toDate(row.checkInDate) ||
      row.day?.match(/\d{4}-\d{2}-\d{2}/)?.[0] || "";
    if (!hotelName || !routeId || !routeDate || coveredRoutes.has(routeId) || row.isDisplayOnlyFallback || row.externalStay ||
      ["external", "none", "self-arranged"].includes(provider) ||
      isOwnStayRow(row) || isSyntheticPreviousDayBillingRow(row)) return [];

    const start = toDate(row.hotelCheckInDate) || toDate(row.checkInDate);
    const checkIn = start && start <= routeDate ? start : routeDate;
    const priceSnapshot = row.selectedPriceSnapshot;
    const storedNight = provider === "offline" && !row.earlyCheckIn &&
      priceSnapshot !== null && typeof priceSnapshot === "object" &&
      "pricingScope" in priceSnapshot && priceSnapshot.pricingScope === "ROUTE_NIGHT";
    const end = storedNight ? nextDate(routeDate) : toDate(row.checkOutDate);
    const checkOut = end > routeDate ? end : nextDate(routeDate);
    if (!checkOut) return [];
    const rooms = readRoomDefaults(row, roomCount, occupancy);
    const hotelId = row.canonicalHotelId || row.hotelId;
    const mealPlan = String(row.mealPlanCode || row.mealPlan || "").trim().toUpperCase();
    const stay: OfflineBookingStay = {
      routeId,
      checkIn,
      checkOut,
      mealPlanSegments: [{ checkIn, checkOut, mealPlan }],
      hotelKey: hotelKeyFor(row, provider),
      hotelId,
      hotelDetailsId: row.itineraryPlanHotelDetailsId,
      hotelName,
      destination: row.destination,
      providerLabel: replaceStaahBrandForDisplay(provider === "offline" ? "Offline" :
        row.providerDisplayName || (provider === "tbo" ? "VSR" : provider === "unknown" ? "" : provider)),
      defaults: {
        confirmedBy: "",
        emails: [],
        phone: "",
        status: row.voucherCancelled || row.manualConfirmationStatus === "CANCELLED" ? "cancelled" : "pending",
        rooms,
        cancellationPolicies: [],
      },
    };
    const isOfflineNight = provider === "offline" && !row.earlyCheckIn && hotelId > 0 && rooms.length > 0 &&
      checkIn === routeDate && checkOut === nextDate(routeDate);
    return [{
      stay,
      mealPlan,
      nights: isOfflineNight ? [{ date: routeDate, rooms }] : [],
    }];
  }).sort((a, b) => a.stay.checkIn.localeCompare(b.stay.checkIn) || a.stay.routeId - b.stay.routeId);

  const grouped: DatedStay[] = [];
  for (const current of datedStays) {
    const { stay, nights } = current;
    const last = grouped[grouped.length - 1];
    const previous = last?.stay;
    if (previous && previous.hotelKey === stay.hotelKey && previous.checkOut >= stay.checkIn) {
      // A provider may emit the complete interval on more than one day row.
      if (stay.checkIn < previous.checkOut && stay.checkOut <= previous.checkOut) continue;
      if (nights.length && last.nights.length) {
        // The nightly price can vary within one offline stay. Keep changes to
        // the room arrangement, destination, meal plan or status separate.
        if (previous.checkOut === stay.checkIn && previous.destination === stay.destination &&
          last.mealPlan === current.mealPlan && previous.defaults.status === stay.defaults.status &&
          roomArrangement(previous.defaults.rooms) === roomArrangement(stay.defaults.rooms)) {
          previous.checkOut = stay.checkOut;
          previous.mealPlanSegments = [...(previous.mealPlanSegments ?? []), ...(stay.mealPlanSegments ?? [])];
          previous.coveredRouteIds = [...(previous.coveredRouteIds ?? [previous.routeId]), stay.routeId];
          last.nights.push(...nights);
          continue;
        }
      } else if (previous.defaults.status === stay.defaults.status &&
        JSON.stringify(previous.defaults.rooms) === JSON.stringify(stay.defaults.rooms)) {
        previous.checkOut = stay.checkOut;
        previous.mealPlanSegments = [...(previous.mealPlanSegments ?? []), ...(stay.mealPlanSegments ?? [])];
        previous.coveredRouteIds = undefined;
        last.nights = [];
        continue;
      }
    }
    grouped.push(current);
  }
  const stays = grouped.map(({ stay, nights }) => {
    if (nights.length > 1) stay.defaults.rooms = roomsForNights(nights);
    return stay;
  });
  return [...savedStays, ...stays].sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.routeId - b.routeId);
}


// DVI SCRUM-466 fresh offline booking stays: use the persisted selection, not the compact create-page projection.
export function getPersistedOfflineBookingStays(
  data: ItineraryHotelDetailsResponse, groupType: number, roomCount: number,
  destinations: Record<number, string> = {},
  occupancy?: OfflineBookingOccupancy,
): OfflineBookingStay[] {
  const group = data.hotelSelectionState?.find(item => Number(item.groupType) === groupType);
  const groupRows = (data.hotels || []).filter(row => Number(row.groupType) === groupType &&
    !(row as ItineraryHotelRow & { deleted?: number }).deleted && !row.isDisplayOnlyFallback &&
    !isSyntheticPreviousDayBillingRow(row));
  const routeDestinations = { ...destinations, ...Object.fromEntries((data.hotelAvailability?.stayRoutes || [])
    .map(route => [route.routeId, route.destination])) };
  if (!group) {
    if (data.hotelSelectionState?.length) return [];
    // Legacy persisted snapshots: never select an inventory-only hotel.
    const selected = groupRows.filter(row => row.isSelected === true || Number(row.selectionId || 0) > 0 ||
      String(row.selectionOrigin || '').toUpperCase() === 'USER_SELECTED');
    const unique = new Map<number, ItineraryHotelRow>();
    for (const row of selected) {
      const id = Number(row.itineraryRouteId || row.routeId);
      if (unique.has(id)) throw new Error('Saved hotel selection is ambiguous. Please check the recommendation and retry.');
      unique.set(id, row);
    }
    return getOfflineBookingStays([...unique.values()], roomCount, [], routeDestinations, occupancy);
  }
  const rows = group.routes.flatMap((route): ItineraryHotelRow[] => {
    const selected = route.selected;
    if (route.selectionStatus !== 'SELECTED' || !selected?.hotelName) return [];
    const source = selected as unknown as Record<string, unknown>;
    const identity = String(selected.selectionKey || selected.rateOptionId || '').trim();
    const matching = groupRows.filter(row => Number(row.itineraryRouteId || row.routeId) === route.routeId &&
      isSameHotelPropertyIdentity(row as unknown as Record<string, unknown>, source) &&
      (identity ? [row.selectionKey, row.rateOptionId, row.optionKey].some(key => String(key || '').trim() === identity) :
        String(row.roomType || '').trim() === String(selected.roomType || '').trim() &&
        String(row.mealPlanCode || row.mealPlan || '').trim().toUpperCase() === String(selected.mealPlan || '').trim().toUpperCase()));
    const exact = matching.find(row => row.isSelected === true) || (matching.length === 1 ? matching[0] : undefined);
    const base = (exact || {}) as Record<string, unknown>;
    const authoritative = buildAuthoritativeSelectedHotelRow(base, source);
    const row = {
      ...authoritative,
      ...missingRecordedSupplements({ ...selected.selectedPriceSnapshot, ...source }, base),
      // Preserve matched persisted base pricing when the compact selection omits it.
      baseHotelCost: authoritative.baseHotelCost ?? exact?.baseHotelCost,
      roomRate: authoritative.roomRate ?? base.roomRate,
      roomTypeBreakdown: authoritative.roomTypeBreakdown ?? exact?.roomTypeBreakdown,
      groupType, itineraryRouteId: route.routeId, routeId: route.routeId,
      date: route.routeDate, day: exact?.day || '',
      destination: routeDestinations[route.routeId] || exact?.destination || '',
      hotelId: Number(selected.canonicalHotelId || exact?.hotelId || 0),
      hotelName: selected.hotelName,
      roomType: selected.roomType || '', mealPlan: selected.mealPlan || '',
      mealPlanCode: selected.mealPlan || '',
      category: exact?.category || 0,
      totalHotelCost: getSelectedHotelRoutePayable(source), totalHotelTaxAmount: 0,
      noOfRooms: selected.noOfRooms ?? selected.roomCount ?? selected.totalRooms ?? exact?.noOfRooms,
      itineraryPlanHotelDetailsId: exact?.itineraryPlanHotelDetailsId,
      isSelected: true,
      ...(exact?.voucherCancelled ? { voucherCancelled: true } : {}),
      ...(exact?.manualConfirmationStatus ? { manualConfirmationStatus: exact.manualConfirmationStatus } : {}),
    } as ItineraryHotelRow;
    return [row];
  });
  // The existing grouping function preserves authoritative multi-night ranges,
  // distinct nightly rates, split hotels, and previously saved booking identities.
  const stays = getOfflineBookingStays(rows, roomCount, group.routes, routeDestinations, occupancy);
  for (const route of group.routes) {
    const selected = route.selected;
    if (route.selectionStatus !== 'SELECTED' || !selected?.hotelName ||
      ['external', 'none', 'self-arranged'].includes(String(selected.provider).toLowerCase()) ||
      selected.authoritativeParentRouteId !== route.routeId || (selected.authoritativeRouteIds?.length || 0) < 2) continue;
    if (!stays.some(stay => stay.routeId === route.routeId && stay.checkIn === toDate(selected.authoritativeCheckInDate) &&
      stay.checkOut === toDate(selected.authoritativeCheckOutDate))) {
      throw new Error('The complete saved hotel stay is not ready yet. Please retry.');
    }
  }
  return stays;
}

export function retainExistingBookingRanges(stays: OfflineBookingStay[], bookings: SavedOfflineBooking[]): OfflineBookingStay[] {
  return stays.flatMap(stay => {
    if (!stay.coveredRouteIds || bookings.some(booking => offlineBookingKey(booking) === offlineBookingKey(stay))) {
      return [stay];
    }
    const existing = bookings.filter(booking =>
      booking.hotelKey === stay.hotelKey && stay.coveredRouteIds?.includes(booking.routeId) &&
      stay.checkIn <= booking.checkIn && booking.checkIn < booking.checkOut && booking.checkOut <= stay.checkOut)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    if (!existing.length) return [stay];

    const routesByDate = new Map<string, number>();
    let date = stay.checkIn;
    for (const routeId of stay.coveredRouteIds) {
      routesByDate.set(date, routeId);
      date = nextDate(date);
    }
    const ranges: OfflineBookingStay[] = [];
    const addUnbooked = (checkIn: string, checkOut: string) => {
      const routeId = routesByDate.get(checkIn);
      if (!routeId || checkIn >= checkOut) return;
      const rooms = stay.defaults.rooms.filter(room =>
        !room.nightDate || (checkIn <= room.nightDate && room.nightDate < checkOut));
      ranges.push({ ...stay, routeId, checkIn, checkOut, defaults: { ...stay.defaults, rooms } });
    };
    let availableFrom = stay.checkIn;
    for (const booking of existing) {
      addUnbooked(availableFrom, booking.checkIn);
      ranges.push({ ...stay, routeId: booking.routeId, checkIn: booking.checkIn, checkOut: booking.checkOut });
      if (booking.checkOut > availableFrom) availableFrom = booking.checkOut;
    }
    addUnbooked(availableFrom, stay.checkOut);
    return ranges;
  });
}
