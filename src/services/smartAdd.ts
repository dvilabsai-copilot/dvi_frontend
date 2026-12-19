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
export type Change = {
  day: number; before: SmartDay; after: SmartDay; roads: RoadShape[]; beforeRoads: RoadShape[];
  added: { id: number; name: string; from?: number }[];
  removed: { id: number; name: string; to?: number }[];
  reordered: boolean;
};
export type Review = {
  vehicleCosts?: {before:number;after:number}[]; changes?: Change[]; removalIds?: number[];
  selectedHotspotIds: number[]; feasible: boolean; requestVersion: number; conflicts: string[]; alternative: number[];
  reviewId?: number; fingerprint?: string; expiresAt?: string; after?: SmartDay; roads?: RoadShape[];
};
export type OtherDays = {
  days: { day: number; route: number; matches: { id: number; venueId: number }[] }[];
  unchecked: number[];
};
export type Suggestions = {
  dayCount?: number;
  current?: {id: number; name: string; rowId: number; locked: boolean; auto: boolean; source: string}[];
  remaining?: { id: number; venueId: number; name: string; reason: string; scheduledDays: number[];
    duration?: number; windows?: Suggestion["windows"]; requestable?: boolean; move?: boolean; blockedToday?: boolean; gallery: string[] }[];
  sessionId: number; recommendedIds: number[]; candidates: Suggestion[]; four: number[]; five: number[];
  before: SmartDay; source: "ai" | "rules"; conflicts: string[]; initial: Review | null;
};
export type Capability = {
  enabled: boolean;
  staySmartAddV2?: boolean;
  elasticSmartAddV3?: number;
  elasticUsage?: boolean;
  wholeTrip?: boolean;
  undo?: { applicationId: number; routeId: number; reviewId?: number; elasticReviewId?: string } | null;
  restoredApplicationId?: number;
};
export type StayMode = "stay" | "day";
export type StayVenue = Pick<Suggestion, "id" | "name" | "gallery" | "type" | "priority"> & {
  requestable: boolean;
  availability: {
    day: number; routeId: number; date: string; entranceId: number; duration: number | null;
    windows: Suggestion["windows"]; hours: string; pin: string; code: string; reason: string;
    requestable: boolean; membership: string[];
    roadCode?: "ROAD_CORRIDOR" | "ROAD_UNAVAILABLE" | "SHORTLIST_NOT_EVALUATED";
    fit?: "provisional" | "conditional" | "limited" | "unavailable" | "no-fit";
    detourMinutes?: number; detourKm?: number;
  }[];
};
export type StayDay = SmartDay & {
  routeId: number; start: number; spareMinutes: number | null; protectedBy: string[]; corridorWarning?: string;
  roadDiscovery?: { code: "ROAD_CORRIDOR" | "ROAD_UNAVAILABLE"; matched: number; outside: number; outsideCode: "OUTSIDE_CORRIDOR" };
  bounds?: { earliest: number; latest: number; latestStart?: number };
  controls: (NonNullable<Suggestions["current"]>[number] & { venueId?: number })[];
};
export type StaySuggestions = {
  mode: StayMode; anchorRouteId: number; sessionId: number; expiresAt: string; baseline: string;
  beforeDays: StayDay[]; total: number; offset: number; selectionLimit: number; requestable: number;
  candidates: StayVenue[]; recommendedIds: number[]; recommendedFitCount?: number; actions: { compare: boolean };
};
export type StayRequest = {
  sessionId: number; mode: StayMode; requestVersion: number; requestedIds: number[];
  allowMoves: boolean; earlier: boolean; release: number[];
};
export type StayOption = {
  optionId: string; status: "trial" | "conditional" | "limited" | "unavailable" | "no-fit";
  reasonCode?: string; limited?: boolean; variant?: "shorter-drive" | "earlier-arrival";
  included: number[]; missing: number[]; reasons: string[];
  moves: { id: number; name: string; from: number; to: number; rowId: number }[];
  removed: { id: number; name: string; day: number; rowId: number }[];
  retained: number; km: number | null; minutes: number | null; deltaKm: number | null; deltaMinutes: number | null;
  omitted?: { id: number; name: string; reason: string; reasonCode?: string }[];
  days: {day: number; arrival: number; spare: number; start: number; originalStart: number;
    earlierMinutes?: number; waitingMinutes?: number; savedWaitingMinutes?: number | null}[];
};
export type StayOptions = Pick<StayRequest, "requestVersion" | "requestedIds"> & { limited: boolean; options: StayOption[] };
export type StayConsent = { optionId: string; included: number[]; moves: { rowId: number; to: number }[] };
export type StayReview = Review & { consent?: StayConsent };
const path = (plan: number, route: number) => "itineraries/" + plan + "/routes/" + route + "/smart-add/";
export const smartAdd = {
  stay: (plan: number, route: number, mode: StayMode, signal: AbortSignal, sessionId?: number, offset = 0): Promise<StaySuggestions> =>
    api(path(plan, route) + "stay/suggestions", { method: "POST", body: { mode, sessionId, offset, limit: 50 }, signal }),
  options: (plan: number, route: number, body: StayRequest, signal: AbortSignal): Promise<StayOptions> =>
    api(path(plan, route) + "stay/options", { method: "POST", body, signal }),
  review: (plan: number, route: number, sessionId: number, requestVersion: number, optionId: string, signal: AbortSignal): Promise<StayReview> =>
    api(path(plan, route) + "stay/options/" + encodeURIComponent(optionId) + "/review",
      { method: "POST", body: { sessionId, requestVersion }, signal }),
  capability: (plan: number, signal: AbortSignal): Promise<Capability> => api("itineraries/" + plan + "/smart-add", { signal }),
  suggestions: (plan: number, route: number, signal: AbortSignal): Promise<Suggestions> =>
    api(path(plan, route) + "suggestions", { method: "POST", body: { targetCount: 4, maxCandidates: 8 }, signal }),
  alternatives: (plan: number, route: number, sessionId: number, signal: AbortSignal): Promise<OtherDays> =>
    api(path(plan, route) + "alternatives", { method: "POST", body: { sessionId }, signal }),
  arrange: (plan: number, route: number, sessionId: number, selectedHotspotIds: number[], requestVersion: number,
    release: number[], across: boolean, signal: AbortSignal): Promise<Review> =>
    api(path(plan,route) + "arrange", {method:"POST",body:{sessionId,selectedHotspotIds,requestVersion,release,across},signal}),
  preview: (plan: number, route: number, sessionId: number, selectedHotspotIds: number[], requestVersion: number, signal: AbortSignal): Promise<Review> =>
    api(path(plan, route) + "preview", { method: "POST", body: { sessionId, selectedHotspotIds, requestVersion }, signal }),
  commit: (plan: number, route: number, id: number, undo: boolean, approvedRemovals?: number[], consent?: StayConsent): Promise<{ id: number }> =>
    api(path(plan, route) + (undo ? "applications/" + id + "/undo" : "reviews/" + id + "/confirm"),
      { method: "POST", body: { confirmed: true, ...(approvedRemovals?.length && {approvedRemovals}), ...(consent && { consent }) }, signal: AbortSignal.timeout(25000) }),
};
