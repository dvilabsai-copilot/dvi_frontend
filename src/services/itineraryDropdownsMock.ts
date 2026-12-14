// FILE: src/services/itineraryDropdownsMock.ts
import { api } from "@/lib/api";

// Generic simple option for most dropdowns
export type SimpleOption = {
  id: string;
  label: string;
  capacity?: number;
  calculatedCost?: number | null;
  draftQuoteCost?: number | null;
  draftQuoteStatus?: "quoted" | "incomplete";
  draftQuoteScope?: "reference-transfer" | "route-only";
};

// Location option for arrival/departure & route details
export type LocationOption = {
  id: number;
  name: string;
};

export type MealPlanOption = {
  id: string;
  label: string;
  code: string;
  description?: string;
  includesBreakfast: number;
  includesLunch: number;
  includesDinner: number;
};

/**
 * Normalizes any simple-option-like payload into { id, label }[]
 * Supports shapes like:
 *  - { id, label }
 *  - { id, name }
 *  - { hotel_category_id, hotel_category_title }
 *  - { value, text }
 */
function normalizeSimpleArray(payload: any): SimpleOption[] {
  if (!Array.isArray(payload)) return [];

  return payload
    .map((item: any, index: number): SimpleOption | null => {
      const rawId =
        item.id ??
        item.value ??
        item.hotel_category_id ??
        item.hotel_facility_id ??
        index + 1;

      const rawLabel =
        item.label ??
        item.name ??
        item.title ??
        item.hotel_category_title ??
        item.hotel_facility_title ??
        item.text ??
        "";

      const idStr = String(rawId ?? "").trim();
      const labelStr = String(rawLabel ?? "").trim();

      if (!labelStr) return null;

const rawCapacity = Number(
  item.capacity ??
    item.occupancy ??
    item.seating_capacity ??
    item.seat_capacity ??
    0
);

const rawCalculatedCost = Number(
  item.calculatedCost ??
    item.calculated_cost ??
    item.vehicle_grand_total ??
    0
);

return {
  id: idStr,
  label: labelStr,
  ...(Number.isFinite(rawCapacity) && rawCapacity > 0
    ? { capacity: rawCapacity }
    : {}),
  ...(Number.isFinite(rawCalculatedCost) && rawCalculatedCost > 0
    ? { calculatedCost: rawCalculatedCost }
    : {}),
  ...(item.draftQuoteStatus === "quoted" || item.draftQuoteStatus === "incomplete"
    ? { draftQuoteStatus: item.draftQuoteStatus as "quoted" | "incomplete",
        ...(item.draftQuoteScope === "reference-transfer" || item.draftQuoteScope === "route-only" ? { draftQuoteScope: item.draftQuoteScope as "reference-transfer" | "route-only" } : {}),
        draftQuoteCost: typeof item.draftQuoteCost === "number" && Number.isFinite(item.draftQuoteCost) && item.draftQuoteCost > 0 ? item.draftQuoteCost : null }
    : {}),
};
    })
    .filter((x): x is SimpleOption => x !== null);
}

/**
 * Normalizes location payload into { id, name }[]
 * Supports shapes like:
 *  - { id, name }
 *  - { location_id, location_name }
 *  - plain string array ["Cochin", "Munnar", ...]
 */
function normalizeLocationArray(payload: any): LocationOption[] {
  if (Array.isArray(payload)) {
    if (typeof payload[0] === "string") {
      return payload.map((name, idx) => ({
        id: idx + 1,
        name: String(name),
      }));
    }

    return payload
      .map((item: any, index: number): LocationOption | null => {
        const rawId = item.id ?? item.location_id ?? index + 1;
        const rawName =
          item.name ??
          item.location_name ??
          item.source_location ??
          item.city ??
          item.destination_location;

        const nameStr = String(rawName ?? "").trim();
        if (!nameStr) return null;

        const idNum = Number(rawId);
        return {
          id: Number.isFinite(idNum) ? idNum : index + 1,
          name: nameStr,
        };
      })
      .filter((x): x is LocationOption => x !== null);
  }

  return [];
}

/** Generic helper for simple dropdowns hitting /itinerary-dropdowns/* */
async function fetchSimple(path: string): Promise<SimpleOption[]> {
  const res = await api(`/itinerary-dropdowns${path}`, {
    method: "GET",
    auth: true,
  });

  return normalizeSimpleArray(res);
}

// ----------------- LOCATIONS -----------------

/**
 * Fetch locations.
 *
 * mode = "source"       -> distinct source locations (PHP: selectize_source_location)
 * mode = "destination"  -> destinations for a given source (PHP: route_destination)
 *
 * This matches:
 *   GET /api/v1/itinerary-dropdowns/locations?type=source
 *   GET /api/v1/itinerary-dropdowns/locations?type=destination&source=Chennai
 */
export async function fetchLocations(
  mode: "source" | "destination" = "source",
  sourceLocation?: string,
  options?: {
    dayNo?: number;
    totalNoOfDays?: number;
    departureLocation?: string;
  }
): Promise<LocationOption[]> {
  const params = new URLSearchParams();
  params.set("type", mode);

  if (mode === "destination" && sourceLocation) {
    params.set("source", sourceLocation);

    if (options?.dayNo != null) {
      params.set("day_no", String(options.dayNo));
    }

    if (options?.totalNoOfDays != null) {
      params.set("total_no_of_days", String(options.totalNoOfDays));
    }

    if (options?.departureLocation) {
      params.set("departure_location", options.departureLocation);
    }
  }

  const res = await api(
    `/itinerary-dropdowns/locations?${params.toString()}`,
    {
      method: "GET",
      auth: true,
    }
  );

  return normalizeLocationArray(res);
}

// ----------------- ITINERARY HEADER DROPDOWNS -----------------

export async function fetchItineraryTypes(): Promise<SimpleOption[]> {
  const fallback: SimpleOption[] = [
    { id: "1", label: "Default" },
    { id: "2", label: "Customize" },
  ];

  try {
    const options = await fetchSimple("/itinerary-types");
    return options.length > 0 ? options : fallback;
  } catch (error) {
    console.error("Failed to load itinerary types, using fallback:", error);
    return fallback;
  }
}

export async function fetchTravelTypes(): Promise<SimpleOption[]> {
  return fetchSimple("/travel-types");
}

export async function fetchEntryTicketOptions(): Promise<SimpleOption[]> {
  return fetchSimple("/entry-ticket-options");
}

export async function fetchGuideOptions(): Promise<SimpleOption[]> {
  return fetchSimple("/guide-options");
}

export async function fetchNationalities(): Promise<SimpleOption[]> {
  return fetchSimple("/nationalities");
}

export async function fetchFoodPreferences(): Promise<SimpleOption[]> {
  return fetchSimple("/food-preferences");
}

export async function fetchMealPlans(): Promise<MealPlanOption[]> {
  const res = await api("/itinerary-dropdowns/meal-plans", {
    method: "GET",
    auth: true,
  });

  if (!Array.isArray(res)) return [];

  return res
    .map((item: any): MealPlanOption | null => {
      const code = String(item?.code ?? item?.id ?? "").trim().toUpperCase();
      const label = String(item?.label ?? code).trim();
      if (!code || !label) return null;

      return {
        id: code,
        code,
        label,
        description: String(item?.description ?? "").trim() || undefined,
        includesBreakfast: Number(item?.includesBreakfast ?? 0) ? 1 : 0,
        includesLunch: Number(item?.includesLunch ?? 0) ? 1 : 0,
        includesDinner: Number(item?.includesDinner ?? 0) ? 1 : 0,
      };
    })
    .filter((x): x is MealPlanOption => x !== null);
}

export async function fetchVehicleTypes(): Promise<SimpleOption[]> {
  return fetchSimple("/vehicle-types");
}

export type VehicleEligibilityRoute = {
  date: string;
  source: string;
  destination: string;
  via: string[];
};

export type DraftVehicleQuote = {
  scope?: "reference-transfer" | "route-only";
  routes: Array<{ date: string; source: string; destination: string; via: string[] }>;
  startTime: string;
  endTime: string;
  departureType: number;
};

export async function fetchEligibleVehicleTypes(args: {
  sourceLocation: string[];
  nextVisitingLocation: string[];
  routes?: VehicleEligibilityRoute[];
  draftQuote?: DraftVehicleQuote;
  propagateError?: boolean;
  itineraryPlanId?: number | null;
}): Promise<{ vehicleTypes: SimpleOption[]; selectedVehicleIds: string[] }> {
  const sourceLocation = Array.isArray(args.sourceLocation)
    ? args.sourceLocation.map((value) => String(value ?? "").trim()).filter(Boolean)
    : [];
  const nextVisitingLocation = Array.isArray(args.nextVisitingLocation)
    ? args.nextVisitingLocation.map((value) => String(value ?? "").trim()).filter(Boolean)
    : [];

  if (sourceLocation.length === 0 || nextVisitingLocation.length === 0) {
    return { vehicleTypes: [], selectedVehicleIds: [] };
  }

  const payload = {
    itineraryPlanId: args.itineraryPlanId ?? null,
    sourceLocation,
    nextVisitingLocation,
    routes: args.routes,
    ...(args.draftQuote ? { draftQuote: args.draftQuote } : {}),
  };

  try {
    const res = await api("/itinerary-dropdowns/eligible-vehicle-types", {
      method: "POST",
      body: JSON.stringify(payload),
      auth: true,
    });

    const vehicleTypesRaw = res?.vehicleTypes ?? [];
    const selectedIds = res?.selectedVehicleIds ?? [];

    const vehicleTypes = normalizeSimpleArray(vehicleTypesRaw);
    const selectedVehicleIds = Array.isArray(selectedIds)
      ? selectedIds
          .map((id: any) => String(id ?? "").trim())
          .filter((id: string) => !!id)
      : [];

    return { vehicleTypes, selectedVehicleIds };
  } catch (error) {
    console.error("Error fetching eligible vehicle types:", error);
    if (args.propagateError) throw error;
    return { vehicleTypes: [], selectedVehicleIds: [] };
  }
}

// ----------------- HOTEL CATEGORY / FACILITY -----------------

/**
 * Hotel categories – maps PHP dvi_hotel_category:
 *   hotel_category_id, hotel_category_title
 * into:
 *   { id: string, label: string }  e.g. "3*"
 */
export async function fetchHotelCategories(): Promise<SimpleOption[]> {
  const res = await api("/itinerary-dropdowns/hotel-categories", {
    method: "GET",
    auth: true,
  });

  return normalizeSimpleArray(res);
}

/**
 * Hotel facilities – maps PHP facility master to:
 *   { id, label }
 */
export async function fetchHotelFacilities(): Promise<SimpleOption[]> {
  const res = await api("/itinerary-dropdowns/hotel-facilities", {
    method: "GET",
    auth: true,
  });

  return normalizeSimpleArray(res);
}

// ----------------- VIA ROUTES (Hotspots between source & destination) -----------------

export type ViaRouteFormResult = {
  options: SimpleOption[];
  existingLabels: string[];
  existingIds: string[]; // NEW – exact via_route_location IDs
};

/**
 * Full via-route form (options + existing selection) – Nest equivalent of
 * ajax_latest_itineary_via_route_form.php?type=show_form
 *
 * Backend response shape:
 *   { success: true, data: { existing: [...], options: [{ id, label }, ...] } }
 */
export async function fetchViaRouteForm(args: {
  dayNo?: number;
  source: string;
  next: string;
  date?: string;
  itineraryPlanId?: number | null;
  itineraryRouteId?: number | null;
}): Promise<ViaRouteFormResult> {
  const params = new URLSearchParams();

  if (args.dayNo != null) {
    params.set("DAY_NO", String(args.dayNo));
  }

  if (args.source) {
    params.set("selected_source_location", args.source);
  }

  if (args.next) {
    params.set("selected_next_visiting_location", args.next);
  }

  if (args.date) {
    params.set("itinerary_route_date", args.date);
  }

  // Only send itinerary_plan_ID when editing an existing itinerary
  if (args.itineraryPlanId != null) {
    params.set("itinerary_plan_ID", String(args.itineraryPlanId));
  }

  if (args.itineraryRouteId != null && Number.isSafeInteger(args.itineraryRouteId) && args.itineraryRouteId > 0) {
    params.set("itinerary_route_ID", String(args.itineraryRouteId));
  }

  const res = await api(
    `/itinerary-via-routes/form?${params.toString()}`,
    {
      method: "GET",
      auth: true,
    }
  );

  // api() usually returns the JSON body; handle both shapes:
  //  1) { success, data: { existing, options } }
  //  2) { existing, options }
  if ((res as any)?.success === false) throw new Error("Via Route form request failed");
  const raw = (res as any)?.data ?? (res as any) ?? {};
  if (raw.success === false) throw new Error("Via Route form request failed");

  const optionsRaw =
    raw.options ??
    raw.data?.options;
  if (!Array.isArray(optionsRaw)) throw new Error("Invalid Via Route options response");

  const existingRaw =
    raw.existing ??
    (raw.data && Array.isArray(raw.data.existing) ? raw.data.existing : []);

  const options = normalizeSimpleArray(optionsRaw);
  if (options.length !== optionsRaw.length) throw new Error("Invalid Via Route option");

  const existingLabels: string[] = (existingRaw as any[])
    .map((v: any) =>
      String(
        v.viaLocationName ??
          v.itinerary_via_location_name ??
          v.via_route_location ??
          ""
      ).trim()
    )
    .filter((s: string) => !!s);

  const existingIds: string[] = (existingRaw as any[])
    .map((v: any) =>
      String(
        v.viaLocationId ??
          v.itinerary_via_location_ID ??
          v.itinerary_via_location_id ??
          ""
      ).trim()
    )
    .filter((s: string) => !!s);

  return { options, existingLabels, existingIds };
}

/**
 * Simple helper if somewhere you only need the dropdown options.
 * Currently not used in CreateItinerary, but kept for reuse.
 */
export async function fetchViaRoutes(
  sourceLocation: string,
  nextLocation: string
): Promise<SimpleOption[]> {
  if (!sourceLocation || !nextLocation) return [];
  const { options } = await fetchViaRouteForm({
    source: sourceLocation,
    next: nextLocation,
  });
  return options;
}
