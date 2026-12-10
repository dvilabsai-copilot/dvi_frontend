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

/** Local destinations must have an explicitly matching source/destination CITY.
 * Missing city metadata is NOT treated as a match. This never invents routes. */
export function localDestinationOptions(rows: readonly LocationRow[], source: string): AutoSuggestOption[] {
  const sourceName = normalize(source);
  const seen = new Set<string>();
  const result: AutoSuggestOption[] = [];
  for (const row of rows) {
    const sourceCity = normalize(row.source_city);
    const destinationCity = normalize(row.destination_city);
    const sourceState = normalize(row.source_state);
    const destinationState = normalize(row.destination_state);
    const destinationName = String(row.destination_location ?? "").trim();
    const key = normalize(destinationName);
    if (normalize(row.source_location) !== sourceName || !sourceCity || !destinationCity ||
        sourceCity !== destinationCity ||
        (sourceState && destinationState && sourceState !== destinationState) ||
        !key || seen.has(key)) continue;
    seen.add(key);
    result.push({ value: destinationName, label: destinationName });
  }
  return result;
}

/** Existing /locations list endpoint. Fetch all pages, never silently truncate local options. */
export async function getLocalDepartureOptions(source: string): Promise<AutoSuggestOption[]> {
  const all: LocationRow[] = [];
  const pageSize = 100;
  let complete = false;
  for (let page = 1; page <= 30; page++) {
    const response = await locationsApi.list({ source, page, pageSize });
    const rows = response.rows;
    all.push(...rows);
    if (!rows.length || all.length >= response.total) {
      complete = true;
      break;
    }
  }
  if (!complete) throw new Error("Local destinations exceed the available result pages.");
  return localDestinationOptions(all, source);
}

export function useTransportTripRouting({
  enabled,
  arrivalLocation,
  departureLocation,
  setDepartureLocation,
  standardOptions,
}: {
  enabled: boolean;
  arrivalLocation: string;
  departureLocation: string;
  setDepartureLocation: (value: string) => void;
  standardOptions: AutoSuggestOption[];
}) {
  // Preserve the legacy full destination list on existing bookings; Local is opt-in.
  const [tripType, setTripType] = useState<TransportTripType>("outstation");
  const [localLoad, setLocalLoad] = useState<LocalLoad | null>(null);
  const [retry, setRetry] = useState(0);
  const sourceKey = normalize(arrivalLocation);
  const previousSource = useRef(sourceKey);
  // Parent-side resets and restored drafts may change Arrival without the dropdown handler.
  // Only clear for an explicitly chosen non-legacy mode.
  useEffect(() => {
    if (enabled && tripType !== "outstation" && previousSource.current !== sourceKey && departureLocation) {
      setDepartureLocation("");
    }
    previousSource.current = sourceKey;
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
