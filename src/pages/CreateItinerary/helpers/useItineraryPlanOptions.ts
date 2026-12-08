import { useEffect, useMemo, useState } from "react";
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
  const [matched, setMatched] = useState<{ source: string; rows: LocationOption[] } | null>(null);
  useEffect(() => {
    let active = true;
    setMatched(null);
    if (arrival) {
      void fetchLocations("destination", arrival)
        .then((rows) => { if (active) setMatched({ source: arrival, rows }); })
        .catch(() => { if (active) setMatched({ source: arrival, rows: [] }); });
    }
    return () => { active = false; };
  }, [arrival]);
  const matchingDestinations = matched?.source === arrival ? matched.rows : EMPTY_MATCHED_DESTINATIONS;

  return useMemo(() => ({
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
}
