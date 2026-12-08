import { useCallback, useEffect, useMemo, useState } from "react";
import type { AutoSuggestOption } from "@/components/AutoSuggestSelect";
import type { AgentOption } from "@/services/accountsManagerApi";
import { fetchLocations, type LocationOption, type SimpleOption } from "@/services/itineraryDropdownsMock";
import { mergeCompleteDepartureLocationOptions } from "./mergeCompleteDepartureLocationOptions";

const EMPTY_MATCHED_DESTINATIONS: LocationOption[] = [];

type UseItineraryPlanOptionsArgs = {
  arrivalLocation: string;
  agents: AgentOption[];
  locations: LocationOption[];
  hotelCategoryOptions: SimpleOption[];
  hotelFacilityOptions: SimpleOption[];
  nationalities: SimpleOption[];
};

export function useItineraryPlanOptions({
  arrivalLocation,
  agents,
  locations,
  hotelCategoryOptions,
  hotelFacilityOptions,
  nationalities,
}: UseItineraryPlanOptionsArgs) {
  // DVI_ALL_MATCHING_DEPARTURE_FROM_SERVER_V3: fetch every server-approved direct destination for this Arrival.
  // Combine it with the COMPLETE Source master (do not replace or narrow the master).
  const arrival = String(arrivalLocation ?? "").trim();
  // DVI_PR1212_DEPARTURE_ROUTE_RETRY_20261208: distinguish network failure from valid zero destinations; retry safely.
  type MatchState = { source: string; status: "loading" | "success" | "error"; rows: LocationOption[] };
  const [matched, setMatched] = useState<MatchState | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const retryDepartureLocationOptions = useCallback(() => setRetryCount((number) => number + 1), []);
  useEffect(() => {
    let active = true;
    setMatched(arrival ? { source: arrival, status: "loading", rows: [] } : null);
    if (arrival) {
      void fetchLocations("destination", arrival)
        .then((rows) => { if (active) setMatched({ source: arrival, status: "success", rows }); })
        .catch(() => { if (active) setMatched({ source: arrival, status: "error", rows: [] }); });
    }
    return () => { active = false; };
  }, [arrival, retryCount]);
  const currentMatch = matched?.source === arrival ? matched : null;
  const matchingDestinations = currentMatch?.status === "success" ? currentMatch.rows : EMPTY_MATCHED_DESTINATIONS;
  const departureLocationLoading = Boolean(arrival) && (!currentMatch || currentMatch.status === "loading");
  const departureLocationError = currentMatch?.status === "error";

  const memoizedOptions = useMemo(() => ({
agentOptions: agents.map((agent): AutoSuggestOption => {
  const details = [
    agent.agentPersonName,
    agent.companyName,
    agent.email,
    agent.mobile,
  ]
    .flatMap((value) => String(value ?? "").split("|"))
    .map((value) => value.trim())
    .filter(Boolean);

  const uniqueDetails = details.filter(
    (value, index) =>
      details.findIndex(
        (item) => item.toLowerCase() === value.toLowerCase()
      ) === index
  );

  return {
    value: String(agent.id),
    label: uniqueDetails.length
      ? uniqueDetails.join(" | ")
      : agent.name,
    primarySearchText: String(agent.agentPersonName || agent.name || ""),
    companySearchText: String(agent.companyName ?? ''),
    searchText: [
      agent.name,
      ...uniqueDetails,
    ].join(" "),
  };
}),
    locationOptions: locations.map((location): AutoSuggestOption => ({
      value: location.name,
      label: location.name,
    })),
    departureLocationOptions: mergeCompleteDepartureLocationOptions(locations, matchingDestinations, arrival),
hotelCategoryAutoOptions: hotelCategoryOptions
  .filter((item) => item.label?.trim().toUpperCase() !== "STD")
  .map((item): AutoSuggestOption => ({
    value: String(item.id),
    label: item.label,
  })),
    hotelFacilityAutoOptions: hotelFacilityOptions.map((item): AutoSuggestOption => ({
      value: String(item.id),
      label: item.label,
    })),
    nationalityOptions: nationalities.map((item): AutoSuggestOption => ({
      value: String(item.id),
      label: item.label,
    })),
  }), [agents, locations, hotelCategoryOptions, hotelFacilityOptions, nationalities, matchingDestinations, arrival]);
  return { ...memoizedOptions, departureLocationLoading, departureLocationError, retryDepartureLocationOptions };
}
