/* eslint-disable @typescript-eslint/no-explicit-any */
import { getAuthenticatedRoleId, getAuthenticatedUser } from "@/services/accessControl";
import type {
  LocationOption,
  MealPlanOption,
  SimpleOption,
  VehicleEligibilityRoute,
  DraftVehicleQuote,
} from "@/services/itineraryDropdownsMock";
import type { RoomRow as TravellerRoomRow } from "./useRoomsAndTravellers";

export type VehicleRow = {
  id: number;
  vehicle_details_id?: number;
  type: string;
  count: number;
};

export const DEFAULT_ITINERARY_START_TIME = "12:00";
export const DEFAULT_ITINERARY_END_TIME = "14:00";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

// âœ… Use UTC so "2025-12-10T11:00:00.000Z" shows as 11:00 instead of 16:30 in IST
export function safeTimeFromISO(iso?: string | null, fallback = ""): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function safeDateFromISO(iso?: string | null, fallback = ""): string {
  if (!iso) return fallback;

  const raw = String(iso).trim();
  const ymdMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const [, year, month, day] = ymdMatch;
    return `${day}/${month}/${year}`;
  }

  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}


function csvToStringArray(v: unknown): string[] {
  if (!v) return [];
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string")
    return v.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

function csvToNumberArray(v: unknown): number[] {
  return csvToStringArray(v)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
}

export function resolveFirstNonEmptyNumberList(...values: unknown[]): number[] {
  for (const value of values) {
    const ids = csvToNumberArray(value);
    if (ids.length > 0) {
      return ids;
    }
  }

  return [];
}

export function resolveFirstNonEmptyStringList(...values: unknown[]): string[] {
  for (const value of values) {
    const items = csvToStringArray(value);
    if (items.length > 0) {
      return items;
    }
  }

  return [];
}

function normalizeRouteLocationList(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const trimmed = String(value ?? "").trim();
    if (!trimmed) continue;

    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

function simplifyVehicleLocationName(value: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  // Example: "Kanchipuram, Tamil Nadu, India" -> "Kanchipuram"
  const beforeComma = raw.split(",")[0]?.trim();
  if (beforeComma && beforeComma !== raw) {
    return beforeComma;
  }

  // Example: "Chennai International Airport" -> "Chennai"
  const airportMatch = raw.match(/^(.+?)\s+(?:International\s+)?Airport$/i);
  if (airportMatch?.[1]) {
    return airportMatch[1].trim();
  }

  // Example: "Madurai Airport" -> "Madurai"
  const simpleAirportMatch = raw.match(/^(.+?)\s+Airport$/i);
  if (simpleAirportMatch?.[1]) {
    return simpleAirportMatch[1].trim();
  }

  // Example: "Kanchipuram Railway Station" -> "Kanchipuram"
  const railwayMatch = raw.match(/^(.+?)\s+(?:Railway Station|Central)$/i);
  if (railwayMatch?.[1]) {
    return railwayMatch[1].trim();
  }

  return raw;
}

export function buildVehicleRouteLocationPayload({
  rows,
  arrivalLocation,
  departureLocation,
  simplify = false,
}: {
  rows: any[];
  arrivalLocation: string;
  departureLocation: string;
  simplify?: boolean;
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const pairs: Array<{ source: string; next: string }> = [];
  const routes: VehicleEligibilityRoute[] = [];
  const seen = new Set<string>();

  const pushPair = (sourceValue: string, nextValue: string) => {
    let source = String(sourceValue || "").trim();
    let next = String(nextValue || "").trim();

    if (simplify) {
      source = simplifyVehicleLocationName(source);
      next = simplifyVehicleLocationName(next);
    }

    if (!source || !next) return;

    const key = `${source.toLowerCase()}|${next.toLowerCase()}`;
    if (seen.has(key)) return;

    seen.add(key);
    pairs.push({ source, next });
  };

  // âœ… Customize safety:
  // Sometimes routeDetails has not been fully synced yet,
  // but arrival/departure are already selected.
  // So do not keep vehicle dropdown permanently disabled.
  if (safeRows.length === 0) {
    pushPair(arrivalLocation, departureLocation);

    return {
      sourceLocation: pairs.map((pair) => pair.source),
      nextVisitingLocation: pairs.map((pair) => pair.next),
      routes,
    };
  }

  const lastIndex = safeRows.length - 1;

  safeRows.forEach((row, index) => {
    let source = String(row?.source || "").trim();
    let next = String(row?.next || "").trim();

    if (index === 0 && !source) {
      source = String(arrivalLocation || "").trim();
    }

    if (index === lastIndex && !next) {
      next = String(departureLocation || "").trim();
    }

    pushPair(source, next);
    const dateParts = String(row?.date || "").match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
    if (!dateParts || !source || !next) return;
    routes.push({
      date: `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}`,
      source,
      destination: next,
      via: Array.isArray(row.via_routes)
        ? row.via_routes
            .map((via: { itinerary_via_location_name?: string }) => String(via.itinerary_via_location_name || "").trim())
            .filter(Boolean)
        : [],
    });
  });

  return {
    sourceLocation: pairs.map((pair) => pair.source),
    nextVisitingLocation: pairs.map((pair) => pair.next),
    routes,
  };
}

/** Only complete, continuous day-wise form routes can receive a route-only estimate. */
export function buildDraftVehicleQuote(args: {
  rows: any[]; tripStartDate: string; tripEndDate: string; arrivalLocation: string; departureLocation: string;
  startTime: string; endTime: string; departureType: string | number;
}): DraftVehicleQuote | undefined {
  const toYmd = (value: unknown) => {
    const match = String(value ?? "").match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
    if (!match) return "";
    const ymd = `${match[3]}-${match[2]}-${match[1]}`;
    const date = new Date(`${ymd}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === ymd ? ymd : "";
  };
  const start = toYmd(args.tripStartDate), end = toYmd(args.tripEndDate);
  const departureType = Number(args.departureType);
  if (!start || !end || ![1, 2, 3].includes(departureType) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(args.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(args.endTime)) return;
  const expected = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (!Array.isArray(args.rows) || args.rows.length !== expected || expected < 1) return;
  const routes = args.rows.map((row) => ({
    date: toYmd(row.date), source: String(row.source ?? "").trim(), destination: String(row.next ?? "").trim(),
    via: Array.isArray(row.via_routes) ? row.via_routes.map((v: any) => String(v.itinerary_via_location_name ?? "").trim()).filter(Boolean) : [],
  }));
  if (routes.some((r, i) => !r.date || Date.parse(r.date) !== Date.parse(start) + i * 86400000 ||
      !r.source || !r.destination || (i > 0 && routes[i - 1].destination !== r.source) ||
      (String(args.rows[i].via ?? "").trim() && r.via.length === 0))) return;
  if (routes[0].source !== args.arrivalLocation.trim() || routes[routes.length - 1].destination !== args.departureLocation.trim()) return;
  return { routes, startTime: args.startTime, endTime: args.endTime, departureType };
}

/** A reference transfer uses only the user's selected locations and arrival date.
 * It is NOT a quotation for the full multi-day itinerary. */
export function buildReferenceVehicleQuote(args: {
  tripStartDate: string; arrivalLocation: string; departureLocation: string;
  startTime: string; departureType: string | number;
}): DraftVehicleQuote | undefined {
  const date = String(args.tripStartDate ?? "").match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  const source = String(args.arrivalLocation ?? "").trim();
  const destination = String(args.departureLocation ?? "").trim();
  const departureType = Number(args.departureType);
  if (!date || !source || !destination || ![1, 2, 3].includes(departureType) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(args.startTime)) return;
  const ymd = `${date[3]}-${date[2]}-${date[1]}`;
  const parsed = new Date(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== ymd) return;
  // endTime is unused for reference transfers: the backend derives it from stored duration.
  return { scope: "reference-transfer", routes: [{ date: ymd, source, destination, via: [] }],
    startTime: args.startTime, endTime: args.startTime, departureType };
}

export function getTravellerCountsFromRooms(rooms: TravellerRoomRow[]) {
  return (rooms || []).reduce(
    (acc, room) => {
      const adults = Number(room?.adults || 0);
      const children = Number(room?.children || 0);
      const infants = Number(room?.infants || 0);

      acc.totalAdults += Number.isFinite(adults) ? adults : 0;
      acc.totalChildren += Number.isFinite(children) ? children : 0;
      acc.totalInfants += Number.isFinite(infants) ? infants : 0;

      return acc;
    },
    {
      totalAdults: 0,
      totalChildren: 0,
      totalInfants: 0,
    }
  );
}

export function getTotalTravellingPaxFromCounts(counts: {
  totalAdults: number;
  totalChildren: number;
  totalInfants: number;
}) {
  return (
    Number(counts.totalAdults || 0) +
    Number(counts.totalChildren || 0) +
    Number(counts.totalInfants || 0)
  );
}

export function getVehicleTypeIdsFromOptions(options: unknown): string[] {
  if (!Array.isArray(options)) return [];

  return options
    .map((item: any) => String(item?.id ?? "").trim())
    .filter(Boolean);
}

function getPositiveNumber(value: unknown): number | null {
  const numeric = Number(value);

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }

  return numeric;
}

export function getVehicleOptionCapacity(option?: SimpleOption): number | null {
  const capacity = option?.capacity;
  return typeof capacity === "number" &&
    Number.isSafeInteger(capacity) && capacity > 0
    ? capacity
    : null;
}

export function getVehicleOptionCalculatedCost(
  option?: SimpleOption
): number | null {
  if (!option) return null;

  const item = option as any;

  return getPositiveNumber(
    item.calculatedCost ??
      item.calculated_cost ??
      item.vehicle_grand_total ??
      item.estimatedCost ??
      item.estimated_cost
  );
}

export function compareVehicleCapacityPreference(
  a: { option: SimpleOption; capacity: number | null },
  b: { option: SimpleOption; capacity: number | null },
  _requiredPax = 0
): number {
  const aSeats = a.capacity ?? Number.POSITIVE_INFINITY;
  const bSeats = b.capacity ?? Number.POSITIVE_INFINITY;
  if (aSeats !== bSeats) return aSeats < bSeats ? -1 : 1;
  return String(a.option.id).localeCompare(String(b.option.id));
}

/** Without a verified quote set, this is a provisional capacity suggestion only. */
export function getRecommendedVehicleTypeIdForPax({
  vehicleTypes,
  totalTravellingPax,
  verifiedSingleVehiclePrices,
}: {
  vehicleTypes: SimpleOption[];
  totalTravellingPax: number;
  verifiedSingleVehiclePrices?: ReadonlyMap<string, number | null>;
}): string {
  if (!Number.isSafeInteger(totalTravellingPax) || totalTravellingPax <= 0) {
    return "";
  }

  // Do not fall back to capacity when a requested price comparison is incomplete.
  if (verifiedSingleVehiclePrices !== undefined) {
    return getLowestPricedVehicleTypeIdForPax({
      vehicleTypes,
      totalTravellingPax,
      verifiedSingleVehiclePrices,
    });
  }

  const suitable = vehicleTypes
    .map((option) => ({ option, capacity: getVehicleOptionCapacity(option) }))
    .filter((item) => item.capacity !== null && item.capacity >= totalTravellingPax)
    .sort((a, b) => compareVehicleCapacityPreference(a, b, totalTravellingPax));

  return suitable[0] ? String(suitable[0].option.id) : "";
}

/** Only pass prices independently verified for the same current trip and quantity 1. */
export function getLowestPricedVehicleTypeIdForPax({
  vehicleTypes,
  totalTravellingPax,
  verifiedSingleVehiclePrices,
}: {
  vehicleTypes: SimpleOption[];
  totalTravellingPax: number;
  verifiedSingleVehiclePrices: ReadonlyMap<string, number | null>;
}): string {
  if (!Number.isSafeInteger(totalTravellingPax) || totalTravellingPax <= 0) {
    return "";
  }

  const options = vehicleTypes.map((option) => ({
    id: String(option.id),
    capacity: getVehicleOptionCapacity(option),
  }));

  // Unknown capacities may conceal a suitable vehicle; do not claim a minimum.
  if (options.some(({ capacity }) => capacity === null)) return "";

  const suitable = options.filter(
    (item): item is { id: string; capacity: number } =>
      item.capacity !== null && item.capacity >= totalTravellingPax
  );

  const priced: Array<{ id: string; capacity: number; price: number }> = [];
  for (const item of suitable) {
    const price = verifiedSingleVehiclePrices.get(item.id);
    // In the current API, null is not proof that a quotation is unavailable.
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
      return "";
    }
    priced.push({ ...item, price });
  }

  priced.sort((a, b) =>
    a.price - b.price || a.capacity - b.capacity || a.id.localeCompare(b.id)
  );
  return priced[0]?.id ?? "";
}

/** Route-only price order. Never use historical calculatedCost for this comparison. */
export function getDraftVehicleRecommendation(vehicleTypes: SimpleOption[], pax: number): string {
  if (!Number.isSafeInteger(pax) || pax <= 0) return "";
  const candidates = vehicleTypes.flatMap((option) => {
    const capacity = getVehicleOptionCapacity(option);
    const cost = option.draftQuoteCost;
    return capacity !== null && capacity >= pax && typeof cost === "number" && Number.isFinite(cost) && cost > 0
      && option.draftQuoteStatus === "quoted"
      ? [{ id: String(option.id), capacity, cost }] : [];
  });
  return candidates.sort((a, b) => a.cost - b.cost || a.capacity - b.capacity || a.id.localeCompare(b.id))[0]?.id ?? "";
}

export function getVehiclePaxValidationError({
  vehicles,
  vehicleTypes,
  eligibleVehicleTypeIds,
  totalTravellingPax,
}: {
  vehicles: VehicleRow[];
  vehicleTypes: SimpleOption[];
  eligibleVehicleTypeIds: string[];
  totalTravellingPax: number;
}) {
  if (totalTravellingPax <= 0) return "";

  const selectedVehicles = (vehicles || []).filter((vehicle) => !!vehicle.type);
  if (selectedVehicles.length === 0) return "";

  let allSelectedCapacitiesKnown = true;
  let totalSelectedVehicleCapacity = 0;

  for (const vehicle of selectedVehicles) {
    const selectedVehicleType = (vehicleTypes || []).find(
      (item) => String(item.id) === String(vehicle.type)
    );

    const capacityPerVehicle = getVehicleOptionCapacity(selectedVehicleType);

    if (capacityPerVehicle === null) {
      allSelectedCapacitiesKnown = false;
      break;
    }

    const vehicleCount = Math.max(
      1,
      Math.floor(Number(vehicle.count || 1)) || 1
    );

    totalSelectedVehicleCapacity += capacityPerVehicle * vehicleCount;
  }

  if (allSelectedCapacitiesKnown) {
    if (totalSelectedVehicleCapacity < totalTravellingPax) {
      return `Selected vehicle capacity is ${totalSelectedVehicleCapacity} pax, but total travelling pax is ${totalTravellingPax}. Please increase vehicle count or select a bigger vehicle.`;
    }

    return "";
  }

  const apiEligibleVehicleTypeIds = new Set(
    (eligibleVehicleTypeIds || []).map((id) => String(id))
  );

  const selectedVehicleNotEligible =
    apiEligibleVehicleTypeIds.size > 0 &&
    selectedVehicles.some(
      (vehicle) => !apiEligibleVehicleTypeIds.has(String(vehicle.type))
    );

  if (selectedVehicleNotEligible) {
    return `Selected vehicle is not sufficient for ${totalTravellingPax} travelling pax. Please select an eligible vehicle.`;
  }

  return "";
}

export function resolveMealPlanCodeFromPlan(plan: any, mealPlans: MealPlanOption[]): string {
  const codeFromPlan = typeof plan?.meal_plan_code === "string" ? plan.meal_plan_code.trim() : "";
  if (codeFromPlan) {
    const matchedByCode = (mealPlans || []).find((mp) => mp.code === codeFromPlan);
    return matchedByCode?.code || codeFromPlan;
  }

  const breakfast = Number(plan?.meal_plan_breakfast ?? 0) ? 1 : 0;
  const lunch = Number(plan?.meal_plan_lunch ?? 0) ? 1 : 0;
  const dinner = Number(plan?.meal_plan_dinner ?? 0) ? 1 : 0;
  const hasExplicitFlags = breakfast === 1 || lunch === 1 || dinner === 1;

  if (!hasExplicitFlags) {
    const cpMealPlan = (mealPlans || []).find(
      (mp) => String(mp.code || '').trim().toUpperCase() === 'CP',
    );
    return cpMealPlan?.code || 'CP';
  }

  const matchedByFlags = (mealPlans || []).find(
    (mp) =>
      Number(mp.includesBreakfast) === breakfast &&
      Number(mp.includesLunch) === lunch &&
      Number(mp.includesDinner) === dinner,
  );

  return matchedByFlags?.code || 'CP';
}

function mapPhpBedTypeToUiValue(bedType: unknown): "Without Bed" | "With Bed" {
  return Number(bedType) === 2 ? "With Bed" : "Without Bed";
}

export function buildRoomsFromTravellers(travellers: any[]): TravellerRoomRow[] {
  if (!Array.isArray(travellers) || travellers.length === 0) {
    return [
      {
        id: 1,
        roomCount: 1,
        adults: 2,
        children: 0,
        infants: 0,
        extraBeds: 0,
        childrenDetails: [],
      },
    ];
  }

  const roomMap = new Map<number, TravellerRoomRow>();

  const getRoom = (roomId: number) => {
    if (!roomMap.has(roomId)) {
      roomMap.set(roomId, {
        id: roomId,
        roomCount: 0,
        adults: 0,
        children: 0,
        infants: 0,
        extraBeds: 0,
        childrenDetails: [],
      });
    }

    return roomMap.get(roomId)!;
  };

  for (const t of travellers) {
    const roomId = Number(t?.room_id ?? 0);
    if (roomId <= 0) continue;

    const room = getRoom(roomId);
    const type = Number(t?.traveller_type ?? 0);

    if (type === 1) {
      room.adults += 1;
      continue;
    }

    if (type === 2) {
      room.children += 1;
      room.childrenDetails.push({
        age:
          t?.traveller_age !== null &&
          t?.traveller_age !== undefined &&
          String(t.traveller_age).trim() !== "" &&
          !Number.isNaN(Number(t.traveller_age))
            ? Number(t.traveller_age)
            : "",
        bedType: mapPhpBedTypeToUiValue(t?.child_bed_type),
      });
      continue;
    }

    if (type === 3) {
      room.infants += 1;
    }
  }

  const rooms = Array.from(roomMap.values()).sort((a, b) => a.id - b.id);
  const totalRoomCount = rooms.length || 1;

  return rooms.map((room) => {
    const totalPeople =
      Number(room.adults || 0) +
      Number(room.children || 0) +
      Number(room.infants || 0);

    return {
      ...room,
      roomCount: totalRoomCount,
      adults: totalPeople >= 2 ? room.adults : room.adults + (2 - totalPeople),
    };
  });
}
export function buildRoomsFromPlanSummary(plan: any): TravellerRoomRow[] {
 const roomCount = Math.max(Number(plan?.preferred_room_count ?? 1) || 1, 1);
const minimumAdultsForRooms = roomCount * 2;
const totalAdults = Math.max(
  Number(plan?.total_adult ?? minimumAdultsForRooms) || minimumAdultsForRooms,
  minimumAdultsForRooms,
);
  const totalChildren = Math.max(Number(plan?.total_children ?? 0) || 0, 0);
  const totalInfants = Math.max(Number(plan?.total_infants ?? 0) || 0, 0);
  const childrenWithBed = Math.max(Number(plan?.total_child_with_bed ?? 0) || 0, 0);
  const childrenWithoutBed = Math.max(Number(plan?.total_child_without_bed ?? 0) || 0, 0);

  const rooms: TravellerRoomRow[] = Array.from({ length: roomCount }, (_, idx) => ({
    id: idx + 1,
    roomCount,
    adults: 0,
    children: 0,
    infants: 0,
    extraBeds: 0,
    childrenDetails: [],
  }));

  for (let i = 0; i < totalAdults; i++) {
    rooms[i % roomCount].adults += 1;
  }

  for (let i = 0; i < totalChildren; i++) {
    const room = rooms[i % roomCount];
    room.children += 1;
    const isWithoutBed = i < childrenWithoutBed;
    const isWithBed = i >= childrenWithoutBed && i < childrenWithoutBed + childrenWithBed;
    room.childrenDetails.push({
      age: "",
      bedType: isWithoutBed ? "Without Bed" : isWithBed ? "With Bed" : "Without Bed",
    });
  }

  for (let i = 0; i < totalInfants; i++) {
    rooms[i % roomCount].infants += 1;
  }

  const totalExtraBeds = Math.max(Number(plan?.total_extra_bed ?? 0) || 0, 0);
  for (let i = 0; i < totalExtraBeds; i++) {
    rooms[i % roomCount].extraBeds += 1;
  }

  return rooms;
}


// Helper function to calculate number of days between two DD/MM/YYYY date strings
export function calculateDaysBetweenDates(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 1;
  try {
    // Parse DD/MM/YYYY format
    const [startDay, startMonth, startYear] = startDate.split("/").map(Number);
    const [endDay, endMonth, endYear] = endDate.split("/").map(Number);

    const start = new Date(startYear, startMonth - 1, startDay);
    const end = new Date(endYear, endMonth - 1, endDay);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;

    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, diffDays);
  } catch {
    return 1;
  }
}

export function parseDDMMYYYY(value: string): Date | null {
  if (!value) return null;
  const [day, month, year] = value.split("/").map(Number);
  if (!day || !month || !year) return null;

  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDDMMYYYY(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function addDaysToDDMMYYYY(value: string, daysToAdd: number): string {


  const date = parseDDMMYYYY(value);
  if (!date) return "";

  const next = new Date(date);
  next.setDate(next.getDate() + daysToAdd);
  return formatDDMMYYYY(next);
}

export function getLoggedInUserContext(): { role: number | null; agentId: number | null } {
  // Read the same session (including admin impersonation) as other DVI pages.
  const user = getAuthenticatedUser();
  const role = getAuthenticatedRoleId(user);
  const claims = user as (typeof user & {
    agent_id?: string | number;
    agent_ID?: string | number;
  }) | null;
  // user.id/sub identifies the login user, NOT necessarily an Agent record.
  const rawAgentId = claims?.agentId ?? claims?.agent_id ?? claims?.agent_ID ?? null;
  const agentId = Number(rawAgentId);

  return {
    role: role > 0 ? role : null,
    agentId: Number.isInteger(agentId) && agentId > 0 ? agentId : null,
  };
}
