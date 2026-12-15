import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type RouteStatus = "daily_limit" | "location_limit" | "not_found" | "route_unavailable" | "restricted" | "source_required";
export type RouteDestinationStatus = { status: RouteStatus; limit?: number; distance?: number };

export async function checkRouteDestination(source: string, query: string, exact = false): Promise<RouteDestinationStatus> {
  const params = new URLSearchParams({ source, search: query, exact: String(exact) });
  return await api(`/itinerary-dropdowns/route-destination-status?${params.toString()}`) as RouteDestinationStatus;
}

export function routeDistanceWarning(result: RouteDestinationStatus, day: number): string | null {
  if (result.status === "daily_limit") {
    return `Day ${day}: This destination exceeds the maximum allowed travel distance of ${result.limit} km per day. Please select a closer destination or split your journey into multiple days.`;
  }
  if (result.status === "location_limit") {
    return `Day ${day}: This route exceeds the configured distance limit of ${result.limit} km between locations. Please select a closer destination.`;
  }
  return null;
}

// A unique one-character typo can suggest a stored name, but never select it.
export function suggestStoredDestination(query: string, names: string[]): string | undefined {
  const q = query.trim().toLowerCase();
  if (q.length < 5) return undefined;
  const unique = new Map(names.map(name => [name.trim().toLowerCase(), name.trim()]));
  if ([...unique.keys()].some(name => name.includes(q))) return undefined;
  function oneEdit(a: string, b: string) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length >= b.length) i++;
      if (b.length >= a.length) j++;
    }
    return edits + (i < a.length || j < b.length ? 1 : 0) === 1;
  }
  const matches = [...unique].filter(([name]) => oneEdit(q, name));
  return matches.length === 1 ? matches[0][1] : undefined;
}

export function RouteDestinationSearchNotice({ source, query, day, storedNames, missingMessage }: {
  source: string; query: string; day: number; storedNames: string[]; missingMessage: string;
}) {
  const suggestion = suggestStoredDestination(query, storedNames);
  const key = JSON.stringify([source, query, suggestion]);
  const [result, setResult] = useState<{ key: string; value: RouteDestinationStatus | null; suggestion?: string }>();
  useEffect(() => {
    if (!source || query.trim().length < 2) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        let value = await checkRouteDestination(source, query.trim());
        let corrected: string | undefined;
        if (value.status === "not_found" && suggestion) {
          const candidate = await checkRouteDestination(source, suggestion, true);
          if (candidate.status !== "not_found") { value = candidate; corrected = suggestion; }
        }
        if (active) setResult({ key, value, suggestion: corrected });
      } catch { if (active) setResult({ key, value: null }); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [key, source, query, suggestion]);
  if (!source) return <span>Select a source location first.</span>;
  if (query.trim().length < 2) return <span>Type at least two characters to search.</span>;
  if (result?.key !== key) return <span role="status">Checking destination availability…</span>;
  if (!result.value) return <span role="status">Unable to verify this location. Please try again.</span>;
  const warning = routeDistanceWarning(result.value, day);
  if (warning) return <div role="status" className="rounded-md bg-amber-50 p-2 text-xs leading-5 text-amber-900">
    <div className="font-semibold">{result.value.status === "daily_limit" ? "Daily distance limit exceeded" : "Route distance limit exceeded"}</div>
    {result.suggestion && <div>Did you mean {result.suggestion}?</div>}
    <div>{warning}</div>
  </div>;
  if (result.suggestion) return <span>Did you mean {result.suggestion}? Search using that name.</span>;
  if (result.value.status === "not_found") return <span>{missingMessage}</span>;
  if (result.value.status === "route_unavailable") return <span>This location exists, but a valid route distance from the selected source is unavailable. Please contact Admin to verify the route.</span>;
  return <span>This location exists, but is not available for the selected route or day.</span>;
}
