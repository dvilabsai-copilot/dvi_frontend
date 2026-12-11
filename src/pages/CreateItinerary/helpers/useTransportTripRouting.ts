import { useEffect, useMemo, useRef, useState } from "react";
import type { AutoSuggestOption } from "@/components/AutoSuggestSelect";
import { locationsApi, type LocationRow } from "@/services/locations";

export type TransportTripType = "local" | "outstation" | "transfer";
type LocalLoad = {
  source: string;
  status: "loading" | "ready" | "error";
  options: AutoSuggestOption[];
};

const normalize = (value: unknown) =>
  String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();

type Geo = { name: string; city: string; state: string; cityId: number };
const validId = (id: unknown) => {
  const number = Number(id);
  return Number.isInteger(number) && number > 0 ? number : 0;
};
function locationsFromRow(row: LocationRow): Geo[] {
  return [
    { name: String(row.source_location || "").trim(), city: normalize(row.source_city), state: normalize(row.source_state), cityId: validId(row.source_city_id) },
    { name: String(row.destination_location || "").trim(), city: normalize(row.destination_city), state: normalize(row.destination_state), cityId: validId(row.destination_city_id) },
  ];
}
function sameCity(origin: Geo, candidate: Geo): boolean {
  // When both city IDs exist, those IDs are authoritative.
  if (origin.cityId && candidate.cityId) {
    if (origin.cityId !== candidate.cityId) return false;
    return !origin.state || !candidate.state || origin.state === candidate.state;
  }
  // A matching city name without both states is NOT sufficient evidence.
  return Boolean(origin.city && origin.state && candidate.city && candidate.state &&
    origin.city === candidate.city && origin.state === candidate.state);
}

/** Collect only real stored locations verified to belong to the pickup city.
 * Never infer a city from the location's name or fabricate a destination. */
export function localDestinationOptions(rows: readonly LocationRow[], source: string): AutoSuggestOption[] {
  const pickup = normalize(source);
  if (!pickup) return [];
  const contexts = rows.flatMap(locationsFromRow).filter((p) => normalize(p.name) === pickup && p.city);
  if (contexts.length === 0) return [];
  const origin = contexts.find((p) => p.cityId && p.state) || contexts.find((p) => p.cityId) || contexts.find((p) => p.state);
  if (!origin) return [];
  // A location label belonging to more than one city/state cannot be safely resolved.
  if (contexts.some((p) => !sameCity(origin, p))) return [];
  const found = new Map<string, AutoSuggestOption>();
  for (const row of rows) {
    const pair = locationsFromRow(row);
    // Rows with missing endpoint city metadata cannot verify local eligibility.
    if (!pair[0].city || !pair[1].city) continue;
    for (const candidate of pair) {
      const key = normalize(candidate.name);
      if (!key || key === pickup || found.has(key) || !sameCity(origin, candidate)) continue;
      found.set(key, { value: candidate.name, label: candidate.name });
    }
  }
  return Array.from(found.values()).sort((a, b) => a.label.localeCompare(b.label));
}

/** Backend GET /locations?search matches source/destination name AND city.
 * First resolve pickup metadata; then search the whole city, not only routes
 * whose source exactly matches the pickup. Verify all returned rows locally. */
export async function getLocalDepartureOptions(source: string): Promise<AutoSuggestOption[]> {
  const pickup = source.trim();
  if (!pickup) return [];
  const pageSize = 500; // Backend explicitly caps pageSize at 500.
  async function readPages(search: string) {
    const all: LocationRow[] = [];
    for (let page = 1; page <= 30; page++) {
      const response = await locationsApi.list({ search, page, pageSize });
      all.push(...response.rows);
      if (!response.rows.length || all.length >= response.total) return all;
    }
    throw new Error('Location search exceeded safe pagination limit; no partial Local list shown.');
  }
  const pickupRows = await readPages(pickup);
  const contexts = pickupRows.flatMap(locationsFromRow).filter((p) => normalize(p.name) === normalize(pickup) && p.city);
  const origin = contexts.find((p) => p.cityId && p.state) || contexts.find((p) => p.cityId) || contexts.find((p) => p.state);
  if (!origin) return [];
  const cityRows = await readPages(origin.city);
  return localDestinationOptions([...pickupRows, ...cityRows], pickup);
}

export function useTransportTripRouting({
  tripType,
  setTripType,
  enabled,
  arrivalLocation,
  departureLocation,
  setDepartureLocation,
  standardOptions,
}: {
  tripType: TransportTripType;
  setTripType: (value: TransportTripType) => void;
  enabled: boolean;
  arrivalLocation: string;
  departureLocation: string;
  setDepartureLocation: (value: string) => void;
  standardOptions: AutoSuggestOption[];
}) {
  // Preserve the legacy full destination list on existing bookings; Local is opt-in.
  const [localLoad, setLocalLoad] = useState<LocalLoad | null>(null);
  const [retry, setRetry] = useState(0);
  const sourceKey = normalize(arrivalLocation);
  const previousSource = useRef(sourceKey);
  const previousTripType = useRef(tripType);
  // Parent-side resets and restored drafts may change Arrival without the dropdown handler.
  // Only clear for an explicitly chosen non-legacy mode.
  useEffect(() => {
    if (enabled && tripType !== "outstation" && previousTripType.current === tripType && previousSource.current !== sourceKey && departureLocation) {
      setDepartureLocation("");
    }
    previousSource.current = sourceKey;
    previousTripType.current = tripType;
  }, [enabled, tripType, sourceKey, departureLocation, setDepartureLocation]);

  useEffect(() => {
    if (!enabled || tripType !== "local" || !sourceKey) {
      setLocalLoad(null);
      return;
    }
    let current = true;
    setLocalLoad({ source: sourceKey, status: "loading", options: [] });
    void getLocalDepartureOptions(arrivalLocation).then(
      (options) => {
        if (current) setLocalLoad({ source: sourceKey, status: "ready", options });
      },
      () => {
        if (current) setLocalLoad({ source: sourceKey, status: "error", options: [] });
      },
    );
    return () => { current = false; };
  }, [enabled, tripType, sourceKey, arrivalLocation, retry]);

  const currentLocal = localLoad?.source === sourceKey ? localLoad : null;
  const localLoading = enabled && tripType === "local" && Boolean(sourceKey) && (!currentLocal || currentLocal.status === "loading");
  const localError = enabled && tripType === "local" && currentLocal?.status === "error";
  const options = useMemo(() => {
    if (!enabled || tripType === "outstation") return standardOptions;
    if (tripType === "transfer") {
      // A one-way transfer has one distinct pickup and drop-off point.
      return standardOptions.filter((option) => normalize(option.value) !== sourceKey);
    }
    return currentLocal?.status === "ready" ? currentLocal.options : [];
  }, [enabled, tripType, sourceKey, standardOptions, currentLocal]);

  useEffect(() => {
    if (!enabled || !departureLocation) return;
    if (tripType === "transfer" && normalize(departureLocation) === sourceKey) {
      setDepartureLocation("");
    } else if (tripType === "local" && currentLocal?.status === "ready" &&
               !options.some((item) => normalize(item.value) === normalize(departureLocation))) {
      setDepartureLocation("");
    }
  }, [enabled, tripType, departureLocation, sourceKey, currentLocal, options, setDepartureLocation]);

  const changeTripType = (next: TransportTripType) => {
    if (next === tripType) return;
    // Switching to Local discards any previously selected outstation destination.
    if (next === "local" && departureLocation) setDepartureLocation("");
    if (next === "transfer" && normalize(departureLocation) === sourceKey && departureLocation) setDepartureLocation("");
    setTripType(next);
  };
  const changeArrival = (value: string, setArrivalLocation: (value: string) => void) => {
    if (enabled && tripType !== "outstation" && normalize(value) !== sourceKey && departureLocation) {
      setDepartureLocation("");
    }
    setArrivalLocation(value);
  };
  const changeDeparture = (value: string) => {
    if (enabled && tripType === "local" && value &&
        !options.some((item) => normalize(item.value) === normalize(value))) return;
    if (enabled && tripType === "transfer" && value && normalize(value) === sourceKey) return;
    setDepartureLocation(value);
  };

  return {
    tripType,
    changeTripType,
    changeArrival,
    changeDeparture,
    options,
    localLoading,
    localError,
    localReady: currentLocal?.status === "ready",
    retryLocal: () => setRetry((n) => n + 1),
  };
}
