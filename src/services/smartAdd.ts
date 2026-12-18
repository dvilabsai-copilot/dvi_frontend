import { api } from "@/lib/api";
import type { MapStop, RoadShape } from "@/pages/itinerary-details/components/ProposedRouteMap";

export type Suggestion = {
  id: number; name: string; type: string; priority: number; duration: number; gallery: string[];
  windows: { start: number; end: number; lastEntry?: number }[]; hours: string; reason: string;
};
export type SmartDay = {
  day: number; date: string; pickup: string; destination: string; arrival: number | null; plannedArrival?: number;
  margin: number; target: number; deadline: number; warnings: string[];
  parking?: number; entry?: number; mapStops?: MapStop[];
  timeline: { name: string; kind: string; start: number; end: number; hotspotId?: number; km: number | null; road: number | null;
    openingWindows?: { start: number; end: number; lastEntry?: number }[]; hoursStatus?: string }[];
};
export type Review = {
  selectedHotspotIds: number[]; feasible: boolean; requestVersion: number; conflicts: string[]; alternative: number[];
  reviewId?: number; fingerprint?: string; expiresAt?: string; after?: SmartDay; roads?: RoadShape[];
};
export type OtherDays = {
  days: { day: number; route: number; matches: { id: number; venueId: number }[] }[];
  unchecked: number[];
};
export type Suggestions = {
  dayCount?: number;
  remaining?: { id: number; venueId: number; name: string; reason: string; scheduledDays: number[]; gallery: string[] }[];
  sessionId: number; recommendedIds: number[]; candidates: Suggestion[]; four: number[]; five: number[];
  before: SmartDay; source: "ai" | "rules"; conflicts: string[]; initial: Review | null;
};
export type Capability = {
  enabled: boolean;
  wholeTrip?: boolean;
  undo?: { applicationId: number; routeId: number; reviewId?: number } | null;
  restoredApplicationId?: number;
};
const path = (plan: number, route: number) => "itineraries/" + plan + "/routes/" + route + "/smart-add/";
export const smartAdd = {
  capability: (plan: number, signal: AbortSignal): Promise<Capability> => api("itineraries/" + plan + "/smart-add", { signal }),
  suggestions: (plan: number, route: number, signal: AbortSignal): Promise<Suggestions> =>
    api(path(plan, route) + "suggestions", { method: "POST", body: { targetCount: 4, maxCandidates: 8 }, signal }),
  alternatives: (plan: number, route: number, sessionId: number, signal: AbortSignal): Promise<OtherDays> =>
    api(path(plan, route) + "alternatives", { method: "POST", body: { sessionId }, signal }),
  preview: (plan: number, route: number, sessionId: number, selectedHotspotIds: number[], requestVersion: number, signal: AbortSignal): Promise<Review> =>
    api(path(plan, route) + "preview", { method: "POST", body: { sessionId, selectedHotspotIds, requestVersion }, signal }),
  commit: (plan: number, route: number, id: number, undo: boolean): Promise<{ id: number }> =>
    api(path(plan, route) + (undo ? "applications/" + id + "/undo" : "reviews/" + id + "/confirm"),
      { method: "POST", body: { confirmed: true }, signal: AbortSignal.timeout(25000) }),
};
