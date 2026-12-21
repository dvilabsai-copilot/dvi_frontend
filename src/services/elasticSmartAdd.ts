import { api } from '@/lib/api';
import type { MapStop, RoadShape } from '@/pages/itinerary-details/components/ProposedRouteMap';
import type { StayDay, StayVenue } from './smartAdd';
import {
  ELASTIC_CONTRACT_VERSION,
  type ElasticDiscardInput, type ElasticDraft, type ElasticEventsInput, type ElasticMode, type ElasticOpenInput,
  type ElasticPreviewInput, type ElasticPreviewResponse,
  type ElasticQuickPickInput, type ElasticQuickPickResponse,
  type ElasticConfirmInput, type ElasticReviewInput, type ElasticReviewResponse,
  type ElasticDetourDetails,
  type NightPreview, type NightConsent, type NightRequest, type NightReceipt, type NightRoutePlan,
  type ElasticProofInput, type ElasticUsageResponse,
} from './elasticSmartAddContract';
import { ItineraryService } from './itinerary';

export type ElasticOpen = {
  version: typeof ELASTIC_CONTRACT_VERSION;
  draft: ElasticDraft;
  mode: ElasticMode;
  beforeDays: StayDay[];
  counts: { remaining: number; selectable: number; requested: number };
  catalogue: StayVenue[];
  requestedVenues: { id: number; name: string }[];
  scopedRequestIds?: number[];
  warnings: string[];
  manualEditing?: boolean;
  covers?: Record<number, string>;
  aiAvailable?: boolean;
  aiCapability?: { mode: 'off' | 'shadow' | 'assist'; usable: boolean; reason?: string };
  paging: { total: number; offset: number; limit: number };
  selectionLimit: number;
  expiresAt: string;
};

const prefix = (plan: number, route: number) => `itineraries/${plan}/routes/${route}/smart-add/elastic/`;
export type ElasticDetourMap = {
  details: ElasticDetourDetails; stops: MapStop[]; roads: (RoadShape | null)[] | null;
  pin: MapStop['point']; detourRoads: RoadShape[] | null;
};
export const elasticSmartAdd = {
  night: (plan: number, route: number, body: NightRequest, signal: AbortSignal): Promise<NightPreview> =>
    api(prefix(plan, route) + 'night', {method:'POST', body, signal}),
  applyNight: (plan: number, route: number, body: NightConsent & { routePlan: NightRoutePlan }): Promise<NightReceipt> =>
    ItineraryService.create({ smartAddExtraNight: { ...body, planId: plan, routeId: route } }),
  undoNight: (plan: number, route: number, receipt: NightReceipt) =>
    api(prefix(plan, route) + 'night/' + receipt.child + '/' + receipt.operationId + '/undo', {method:'POST', body:{confirmed:true}}),
  savedMap: (plan: number, route: number, signal: AbortSignal):
    Promise<{ routeId: number; stops: MapStop[]; roads: RoadShape[] | null }> =>
    api(prefix(plan, route) + 'saved-map', { method: 'GET', signal }),
  detour: (plan: number, route: number, previewId: string, dayRoute: number, venueId: number, signal: AbortSignal):
    Promise<ElasticDetourMap> =>
    api(prefix(plan, route) + `previews/${encodeURIComponent(previewId)}/detours/${dayRoute}/${venueId}`, { signal }),
  open: (plan: number, route: number, body: ElasticOpenInput, signal: AbortSignal): Promise<ElasticOpen> =>
    api(prefix(plan, route) + 'open', { method: 'POST', body, signal }),
  events: (plan: number, route: number, draftId: string, body: ElasticEventsInput): Promise<ElasticDraft> =>
    api(prefix(plan, route) + `drafts/${encodeURIComponent(draftId)}/events`, { method: 'POST', body }),
  discard: (plan: number, route: number, draftId: string, body: ElasticDiscardInput): Promise<ElasticDraft> =>
    api(prefix(plan, route) + `drafts/${encodeURIComponent(draftId)}/discard`, { method: 'POST', body }),
  preview: (plan: number, route: number, draftId: string, body: ElasticPreviewInput, signal: AbortSignal): Promise<ElasticPreviewResponse> =>
    api(prefix(plan, route) + `drafts/${encodeURIComponent(draftId)}/preview`, { method: 'POST', body, signal }),
  quickPick: (plan: number, route: number, draftId: string, body: ElasticQuickPickInput, signal: AbortSignal): Promise<ElasticQuickPickResponse> =>
    api(prefix(plan, route) + `drafts/${encodeURIComponent(draftId)}/quick-pick`, { method: 'POST', body, signal }),
  review: (plan: number, route: number, optionId: string, body: ElasticReviewInput, signal: AbortSignal): Promise<ElasticReviewResponse> =>
    api(prefix(plan, route) + `options/${encodeURIComponent(optionId)}/review`, { method: 'POST', body, signal }),
  confirm: (plan: number, route: number, reviewId: string, body: ElasticConfirmInput): Promise<{ id: number }> =>
    api(prefix(plan, route) + `reviews/${encodeURIComponent(reviewId)}/confirm`,
      { method: 'POST', body, signal: AbortSignal.timeout(35_000) }),
  recommend: (plan: number, route: number, draftId: string, body: ElasticProofInput & { previewId: string },
    signal: AbortSignal): Promise<ElasticPreviewResponse> =>
    api(prefix(plan, route) + `drafts/${encodeURIComponent(draftId)}/recommend`, { method: 'POST', body, signal }),
  usage: (plan: number, route: number, signal: AbortSignal): Promise<ElasticUsageResponse> =>
    api(prefix(plan, route) + 'usage', { signal }),
};
