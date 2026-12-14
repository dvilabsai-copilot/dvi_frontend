/**
 * Travel Expert Via Route search + master-create guards.
 * This module intentionally has no React, storage or network dependencies.
 */
import type { CreateLocationPayload } from "@/services/locations";

export type PlaceSearchResult = {
  kind: "success" | "unavailable";
  names: string[];
};

export function evaluateViaPlaceSearch(
  phrase: string,
  responses: readonly PromiseSettledResult<string[]>[],
): PlaceSearchResult {
  // An incomplete set of required searches cannot establish that a place is absent.
  if (!responses.length || responses.some(response => response.status !== "fulfilled")) {
    return { kind: "unavailable", names: [] };
  }

  const normalized = phrase.trim().toLocaleLowerCase();
  const names = new Map<string, string>();
  for (const response of responses) {
    if (response.status !== "fulfilled") continue;
    for (const raw of response.value) {
      const name = String(raw ?? "").trim();
      const key = name.toLocaleLowerCase();
      if (name && key.includes(normalized) && !names.has(key)) {
        names.set(key, name);
      }
    }
  }

  return {
    kind: "success",
    names: Array.from(names.values()).sort((a, b) => {
      const rank = (name: string) => {
        const key = name.toLocaleLowerCase();
        return key === normalized ? 0 : key.startsWith(normalized) ? 1 : 2;
      };
      return rank(a) - rank(b) || a.localeCompare(b);
    }).slice(0, 40),
  };
}

// Retain acknowledged POST payloads across dialog close/reopen and component remounts.
// A failed dropdown refresh must never cause another POST during this page session.
const postedMasterLocations = new Map<string, CreateLocationPayload>();
const locationKey = (name: string) => name.trim().toLocaleLowerCase();

export function rememberPostedViaMasterLocation(payload: CreateLocationPayload): void {
  if (!locationKey(payload.source_location)) return;
  postedMasterLocations.set(locationKey(payload.source_location), { ...payload });
}

export function getPostedViaMasterLocation(name: string): CreateLocationPayload | null {
  const payload = postedMasterLocations.get(locationKey(name));
  return payload ? { ...payload } : null;
}
