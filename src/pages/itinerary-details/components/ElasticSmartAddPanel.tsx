import type { ElasticAction } from '@/services/elasticSmartAddContract';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, X, BedDouble, CalendarDays, Clock3, ChevronRight, PlusCircle, Plus, Map as MapIcon, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { StayVenue } from '@/services/smartAdd';
import { elasticCatalogueCheckbox } from '../utils/elasticCatalogueCheckbox';
import { Changes, Gallery, Photo, Timeline, SavedTimeline } from './SmartPlan';
import { comparisonCards, comparisonChoices, dateLabel, duration, restoredVisits, status, visits, visitTime, type Labels } from '../utils/smartPlanFacts';
import { Evidence, ManualControls, Tip, type ExtraNightEvidence } from './SmartPlanControls';
import { NightChoice, NightReview } from './SmartNight';
import type { NightOffer, NightPreview } from '@/services/elasticSmartAddContract';
import './smart-plan.css';
import { useElasticSmartAdd } from '../hooks/useElasticSmartAdd';
import { clock } from '../utils/smartAddTime';
import { useElasticPreview } from '../hooks/useElasticPreview';
import { ProposedRouteMap } from './ProposedRouteMap';
import { routeMap } from '../utils/elasticRouteMap';
import { ElasticExactReview, MapBoundary } from './ElasticExactReview';
import { SavedMap } from './SmartAddTimeline';
import { elasticSmartAdd, type ElasticOpen } from '@/services/elasticSmartAdd';
import type {
  ElasticConfirmInput,
  ElasticReviewResponse,
  ElasticPreviewResponse,
} from '@/services/elasticSmartAddContract';
import { ELASTIC_PREFERENCES, type ElasticPreference } from '@/services/elasticSmartAddContract';
import type { SmartWorkflow } from '../hooks/useSmartAdd';
import { ElasticQuoteUsage } from './ElasticQuoteUsage';
import { ElasticRouteMapDialog, type RouteMapRequest } from './ElasticRouteMapDialog';
function Venue({
  item,
  checked,
  disabled,
  toggle,
}: {
  item: StayVenue;
  checked: boolean;
  disabled: boolean;
  toggle: () => void;
}) {
  return (
    <label className="sa-venue" data-checked={checked}>
      <Photo image={item.gallery[0]} />
      <span>
        <strong>{item.name}</strong>
        <span>
          {item.type?.replace(/_/g, ' ')} · Priority {item.priority || '—'}
        </span>
        {item.availability.map((a) => (
          <span key={a.routeId}>
            {item.availability.length > 1 && 'Day ' + a.day + ' · '}
            {a.duration ? a.duration + ' min · ' : ''}
            {a.windows.map((w) => clock(w.start) + '–' + clock(w.end)).join(', ') || 'Hours unavailable'}
            {!a.requestable && <span className="sa-tight">{a.reason}</span>}
          </span>
        ))}
      </span>
      <span className="sa-venue-choice"><input type="checkbox" aria-label={item.name} checked={checked} disabled={disabled} onChange={toggle} /><span aria-hidden="true" className="sa-venue-action">{checked ? "✓ Selected" : "+ Add"}</span></span>
    </label>
  );
}

// Compare verified routes conservatively: never trade away visits or commitments.
type OptimizationBaseline = Pick<ElasticReviewResponse, 'days' | 'required'> & { reviewId?: string };
function safeOptimization(before: OptimizationBaseline, after: ElasticReviewResponse) {
  if (before.days.length !== after.days.length) return false;
  const signature = (d: ElasticReviewResponse['days'][number]) => JSON.stringify({
    route: [d.routeId, d.date, d.pickup, d.destination, d.start, d.cutoff, d.target, d.lunch],
    visits: d.stops.map(s => JSON.stringify([s.kind, s.ref, s.id, s.venueId, s.name, s.end - s.start,
      ...(s.kind !== 'visit' ? [s.start, s.end] : [])])).sort(),
  });
  return before.days.every(d => after.days.some(a => signature(d) === signature(a) && a.arrival <= d.arrival)) &&
    after.required.every(a => before.required.some(b => JSON.stringify(a) === JSON.stringify(b)));
}
const routeTotals = (r: OptimizationBaseline) => r.days.reduce((a, d) => ({km: a.km + d.roadKm, minutes: a.minutes + d.roadMinutes, waiting: a.waiting + d.waiting}), {km: 0, minutes: 0, waiting: 0});


function SmartAddLoadingSkeleton({ catalogue = false }: { catalogue?: boolean }) {
  const bar = (width: string, height = 12) => <span className="dvi-sa-skeleton-bar" style={{ width, height }} />;
  return <div className="dvi-sa-skeleton" role="status" aria-label={catalogue ? 'Loading hotspots' : 'Preparing timeline'}>
    <style>{`@keyframes dvi-sa-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
    .dvi-sa-skeleton-bar { display:block; max-width:100%; border-radius:6px; background:linear-gradient(100deg,#eceaf0 20%,#f9f8fb 48%,#eceaf0 76%); background-size:200% 100%; animation:dvi-sa-shimmer 1.5s linear infinite; }
    .dvi-sa-skeleton { padding:16px; display:grid; gap:16px; } .dvi-sa-skeleton-row { display:flex; align-items:center; gap:12px; min-width:0; } .dvi-sa-skeleton-lines { flex:1; min-width:0; display:grid; gap:9px; }
    @media(prefers-reduced-motion:reduce){.dvi-sa-skeleton-bar{animation:none}}`}</style>
    {catalogue ? <>{bar('65%')}{bar('45%')}{bar('100%',38)}<div className="dvi-sa-skeleton-row">{bar('22%',34)}{bar('22%',34)}{bar('36%',34)}</div>
      {Array.from({length:6},(_,i)=><div className="dvi-sa-skeleton-row" key={i} style={{padding:'12px 0',borderBottom:'1px solid #eee'}}>{bar('27%',76)}<div className="dvi-sa-skeleton-lines">{bar('85%',15)}{bar('58%')}{bar('72%')}</div>{bar('18px',18)}</div>)}</> : <>
      <div className="dvi-sa-skeleton-row">{bar('34%',22)}<div style={{flex:1}}/>{bar('20%',36)}{bar('20%',36)}</div>
      <div className="dvi-sa-skeleton-row">{bar('24%',34)}{bar('24%',34)}</div>
      {Array.from({length:6},(_,i)=><div key={i} style={{display:'grid',gap:12}}><div className="dvi-sa-skeleton-row">{bar('12px',12)}{bar('16%',20)}{bar(i%2?'42%':'55%',18)}</div>{i<5&&<div style={{paddingLeft:24}}>{bar('100%',30)}</div>}</div>)}
    </>}
  </div>;
}

export function ElasticSmartAddPanel(props: Omit<import("react").ComponentProps<typeof ElasticSmartAddDayPanel>, 'onSelectDay'>) {
  const [active, setActive] = useState({ route: props.route, day: props.day, workspace: props.initialWorkspace, firstVisit: true });
  return <ElasticSmartAddDayPanel key={`${props.plan}/${active.route}`} {...props}
    route={active.route} day={active.day} initialWorkspace={active.workspace}
    initialSearch={active.firstVisit ? props.initialSearch : ''}
    createdHotspotId={active.firstVisit ? props.createdHotspotId : undefined}
    onSelectDay={(route, day) => setActive({ route, day, workspace: true, firstVisit: false })} />;
}

function ElasticSmartAddDayPanel({
  plan,
  route,
  day,
  close,
  workflow,
  initialSearch = '',
  createdHotspotId,
  initialWorkspace = false,
  onSelectDay,
}: {
  plan: number;
  route: number;
  day: number;
  close: () => void;
  workflow: SmartWorkflow;
  initialSearch?: string;
  createdHotspotId?: number;
  initialWorkspace?: boolean;
  onSelectDay?: (route: number, day: number) => void;
}) {
  const [actionHost, setActionHost] = useState<HTMLDivElement | null>(null);
  const [timelineActionHost, setTimelineActionHost] = useState<HTMLDivElement | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const editor = useElasticSmartAdd(plan, route, initialSearch);
  const planner = useElasticPreview(
    plan,
    route,
    editor.mode,
    editor.draft,
    editor.pending || editor.loading || Boolean(editor.error),
    editor.open?.aiAvailable,
  );
  const [visible, setVisible] = useState(route);
  const open = editor.open;
  const selected = editor.selected;
  const current = open?.beforeDays.find((item) => item.routeId === visible) ?? open?.beforeDays[0];
  const [names, setNames] = useState<Record<number, string>>({});
  const [review, setReview] = useState<ElasticReviewResponse>();
  const [optimization, setOptimization] = useState<{before: OptimizationBaseline; state: 'checking' | 'done' | 'none' | 'error'; after?: ElasticReviewResponse; preview?: ElasticPreviewResponse; message?: string}>();
  const optimizationRead = useRef<AbortController>();
  const optimizationDialog = useRef<HTMLDialogElement>(null);
  const optimizationOpen = Boolean(optimization);
  useEffect(() => {
    const dialog = optimizationDialog.current;
    if (optimizationOpen && dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    return () => { if (dialog?.open) { if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open'); } };
  }, [optimizationOpen]);
  const [baselineMap, setBaselineMap] = useState(false);
  useEffect(() => () => optimizationRead.current?.abort(), []);

  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState('');
  // One automatic refresh per failed preview sequence, never an unbounded retry loop.
  const automaticDraftRecovery = useRef<string>();
  const draftRecoveryScope = JSON.stringify([plan, route, editor.mode]);
  useEffect(() => {
    if (planner.preview && !planner.error) {
      automaticDraftRecovery.current = undefined;
      return;
    }
    if (!/The saved route or Smart Add draft changed/i.test(planner.error) ||
        editor.loading || editor.pending || editor.error || editor.discarding ||
        automaticDraftRecovery.current === draftRecoveryScope) return;
    if (editor.refreshPreviewDraft()) {
      automaticDraftRecovery.current = draftRecoveryScope;
      setReviewError('');
    }
  }, [planner.error, planner.preview, editor.loading, editor.pending, editor.error,
      editor.discarding, editor.refreshPreviewDraft, draftRecoveryScope]);
  const retrySmartAddPreview = () => {
    if (editor.pending || editor.loading) return;
    if (/The saved route or Smart Add draft changed/i.test(planner.error || reviewError)) {
      setReviewError('');
      if (editor.refreshPreviewDraft()) return;
    }
    planner.retry();
  };
  const [expiredOption, setExpiredOption] = useState<string>();
  const [usage, setUsage] = useState(false);
  const [routeMapRequest, setRouteMapRequest] = useState<RouteMapRequest>();
  const reviewRead = useRef<AbortController>();
  const selectedPreview = planner.preview;
  const selectedOption = planner.option;
  const expiry = selectedPreview?.expiresAt;
  const previewExpired = selectedPreview && (expiredOption === selectedPreview.previewId ||
    (!!expiry && Date.parse(expiry) <= Date.now()));
  useEffect(() => {
    if (!expiry || !selectedPreview?.previewId) return;
    const id = selectedPreview.previewId;
    const timer = window.setTimeout(() => setExpiredOption(id), Math.max(0, Date.parse(expiry) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiry, selectedPreview?.previewId]);
  const exact =
    !editor.pending &&
    review?.optionId === selectedOption?.optionId &&
    review?.previewId === selectedPreview?.previewId &&
    review?.stateHash === editor.draft?.stateHash
      ? review
      : undefined;
  const baselineDay = selectedOption?.status !== 'provisional' && !previewExpired && !editor.pending ? selectedOption?.days.find(d => d.routeId === visible) : undefined;
  const baseline = selectedOption && baselineDay && !previewExpired && !editor.pending ? {days: selectedOption.days, required: []} : undefined;
  const timelineScope = JSON.stringify([plan, route, editor.mode, editor.draft?.id]);
  const [lastVerified, setLastVerified] = useState<{scope: string; review: ElasticReviewResponse}>();
  useEffect(() => {
    if (exact && !previewExpired) setLastVerified(previous => previous?.scope === timelineScope && previous.review === exact ? previous : {scope: timelineScope, review: exact});
  }, [exact, previewExpired, timelineScope]);
  const retained = lastVerified?.scope === timelineScope ? lastVerified.review : undefined;
  const displayDay = baselineDay ?? retained?.days.find(d => d.routeId === visible);
  const savedFallback = !displayDay ? open?.beforeDays.find(d => d.routeId === visible) : undefined;
  const viewingUnchangedSavedDay = !!editor.draft && !editor.draft.requests.length && !editor.draft.timeline?.length;
  const showingRetained = !baselineDay && !!displayDay;
  const unchanged = /does not change the saved itinerary/i.test(reviewError);
  function detourButton(venueId: number, reason: string, place: string, group = false) {
    const routes = selectedPreview?.detourDays?.find(item => item.venueId === venueId)?.routes;
    if (!selectedPreview || !routes?.length) return null;
    return <Button type="button" variant="outline" size="sm" className="sa-option-map"
      aria-label={`Show Map for ${place}`} disabled={previewExpired || editor.pending}
      onClick={event => setRouteMapRequest({
        kind: 'detour', previewId: selectedPreview.previewId, venueId, routes, reason,
        title: (group ? 'Why the group doesn’t fit · ' : 'Why it doesn’t fit · ') + place, trigger: event.currentTarget,
        initialRoute: routes.find(item => item.routeId === visible)?.routeId ?? routes[0].routeId,
      })}>
      <MapIcon size={16} /> Show Map
    </Button>;
  }
  useEffect(() => {
    setReview(undefined);
    setReviewError('');
    setReviewing(false);
    return () => reviewRead.current?.abort();
  }, [selectedPreview?.previewId]);
  async function inspect(option = selectedOption, showMap = false) {
    if (!selectedPreview || !option || option.status === 'provisional' || !canInspect) return;
    const { draftId, version, stateHash, previewId } = selectedPreview;
    const { optionId } = option;
    // Full-plan reviews use the existing preview and its route, even after browsing manual day tabs.
    if (!combinedReviewWorkspace) showTimelineDay({routeId: route, day});
    automaticReviewKey.current = previewId + "/" + optionId;
    const controller = new AbortController();
    reviewRead.current?.abort();
    reviewRead.current = controller;
    setMapInitially(showMap);
    setReviewing(true);
    setReviewError('');
    try {
      const result = await elasticSmartAdd.review(
        plan,
        route,
        optionId,
        { draftId, version, stateHash, previewId },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (
        result.optionId !== optionId ||
        result.version !== version ||
        result.stateHash !== stateHash ||
        result.previewId !== previewId
      ) {
        throw new Error('The route changed. Review the latest option.');
      }
      setReview(result);
    } catch (error) {
      if (!controller.signal.aborted)
        setReviewError(error instanceof Error ? error.message : 'Unable to verify this route.');
    } finally {
      if (!controller.signal.aborted) setReviewing(false);
    }
  }
  async function optimizeRoute() {
    const before = exact ?? baseline;
    if (!before) { setReviewError('No route is available to optimize. Retry the timeline first.'); return; }
    if (!selectedPreview || editor.pending || workflow.busy) {
      setOptimization({before, state: 'error', message: 'The route is being updated. Please retry after verification completes.'});
      return;
    }
    const { draftId, version, stateHash } = selectedPreview;
    const controller = new AbortController();
    optimizationRead.current?.abort();
    optimizationRead.current = controller;
    setOptimization({before, state: 'checking'});
    try {
      if (editor.draft?.timeline?.length) {
        setOptimization({before, state: 'none', message: 'Manual timeline edits are protected. Reset them only if you want to search for a different route.'});
        return;
      }
      const candidate = await elasticSmartAdd.preview(plan, route, draftId, {mode: editor.mode, version, stateHash, alternatives: true, deeper: true}, controller.signal);
      if (controller.signal.aborted) return;
      if (candidate.draftId !== draftId || candidate.version !== version || candidate.stateHash !== stateHash || candidate.mode !== editor.mode || candidate.requestedIds.join(',') !== selectedPreview.requestedIds.join(',')) throw new Error('The selection changed. Please retry.');
      const base = routeTotals(before);
      let best: ElasticReviewResponse | undefined;
      for (const option of candidate.options.filter(o => o.status !== 'provisional').sort((a,b) => a.days.reduce((n,d)=>n+d.roadKm,0)-b.days.reduce((n,d)=>n+d.roadKm,0))) {
        const estimate = routeTotals({days: option.days, required: []});
        if (estimate.km >= base.km - 0.005 && estimate.minutes >= base.minutes && estimate.waiting >= base.waiting) continue;
        let result: ElasticReviewResponse;
        try {
          result = await elasticSmartAdd.review(plan, route, option.optionId, {draftId, version, stateHash, previewId: candidate.previewId}, controller.signal);
        } catch (failure) {
          if (failure instanceof Error && /does not change the saved itinerary/i.test(failure.message)) continue;
          throw failure;
        }
        if (controller.signal.aborted) return;
        if (result.optionId !== option.optionId || result.previewId !== candidate.previewId || result.version !== version || result.stateHash !== stateHash) throw new Error('The verified route changed. Please retry.');
        const t = routeTotals(result);
        if (safeOptimization(before,result) && t.km <= base.km + 0.000001 && t.minutes <= base.minutes && t.waiting <= base.waiting && (t.km < base.km - 0.005 || t.minutes < base.minutes || t.waiting < base.waiting)) {
          if (!best || t.km < routeTotals(best).km || (t.km === routeTotals(best).km && t.minutes < routeTotals(best).minutes)) best = result;
        }
      }
      if (!controller.signal.aborted) setOptimization(best ? {before, state:'done', after:best, preview:candidate} : {before, state:'none', message:'No better verified route was found without changing protected visits or commitments.'});
    } catch (e) {
      if (!controller.signal.aborted) setOptimization({before, state:'error', message:e instanceof Error ? e.message : 'Unable to optimize this route.'});
    }
  }
  function dismissOptimization() { optimizationRead.current?.abort(); setOptimization(undefined); }
  async function confirm(input: ElasticConfirmInput) {
    if (!exact || !workflow.commitElastic || workflow.busy) return;
    setReviewError('');
    try {
      if (await workflow.commitElastic(route, exact.reviewId, input)) close();
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : 'Unable to confirm this route.');
    }
  }
  useEffect(() => {
    if (!open) return;
    const entries = [
      ...open.catalogue,
      ...open.requestedVenues,
      ...open.beforeDays.flatMap((item) =>
        item.controls.flatMap((c) => (c.venueId ? [c, { ...c, id: c.venueId }] : [c])),
      ),
    ];
    setNames((existing) => ({ ...existing, ...Object.fromEntries(entries.map((item) => [item.id, item.name])) }));
  }, [open]);
  const blocked = editor.loading || editor.discarding || workflow.busy || !!editor.error;
  const [night, setNight] = useState<NightOffer & { fingerprint: string }>();
  const [nightSelection, setNightSelection] = useState<string>();
  const [nightResult, setNightResult] = useState<{ key: string; result: NightPreview | 'checking' }>();
  const [expiredNight, setExpiredNight] = useState<string>();
  const nightCheck = useRef<HTMLButtonElement>(null);
  const [savingNight, setSavingNight] = useState(false);
  const proof = editor.draft && {
    draftId: editor.draft.id,
    version: editor.draft.version,
    stateHash: editor.draft.stateHash,
  };
  const [tab, setTab] = useState('Places');
  const [manual, setManual] = useState(false);
  const [hoursOnly, setHoursOnly] = useState(false);
  const [availability, setAvailability] = useState(false);
  const [pickMessage, setPickMessage] = useState('');
  const [picking, setPicking] = useState(false);
  const pickRead = useRef<AbortController>();
  const [mapInitially, setMapInitially] = useState(false);
  const [combinedReviewWorkspace, setCombinedReviewWorkspace] = useState(initialWorkspace);
  function showTimelineDay(target: { routeId: number; day: number }) {
    if (target.routeId !== route && onSelectDay) {
      onSelectDay(target.routeId, target.day);
      return;
    }
    setVisible(target.routeId);
    setBaselineMap(false);
    setCombinedReviewWorkspace(true);
  }
  // The review can still cover a whole stay. The left catalogue in this workspace
  // is independently scoped to the selected saved route, including server paging.
  const separateCatalogue = combinedReviewWorkspace && editor.mode === 'stay';
  const routeCatalogueKey = separateCatalogue && editor.draft && !editor.loading && !editor.pending && !editor.error
    ? JSON.stringify([plan, route, editor.draft.id, editor.draft.version, editor.draft.stateHash, editor.search, editor.offset])
    : '';
  const [routeCatalogueResult, setRouteCatalogueResult] = useState<{key: string; result?: ElasticOpen; error?: string}>();
  const [routeCatalogueRetry, setRouteCatalogueRetry] = useState(0);
  useEffect(() => {
    if (!routeCatalogueKey) return;
    const controller = new AbortController();
    const [planId, routeId, id, version, stateHash, search, offset] = JSON.parse(routeCatalogueKey);
    elasticSmartAdd.open(planId, routeId, {mode: 'day', resumeId: id, search, offset}, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (result.mode !== 'day' || result.draft.id !== id || result.draft.version !== version || result.draft.stateHash !== stateHash)
          throw new Error('The draft changed. Refresh to check hotspots for this day.');
        setRouteCatalogueResult({key: routeCatalogueKey, result});
      })
      .catch(error => {
        if (!controller.signal.aborted) setRouteCatalogueResult({key: routeCatalogueKey,
          error: error instanceof Error ? error.message : 'Unable to load hotspots for this day.'});
      });
    return () => controller.abort();
  }, [routeCatalogueKey, routeCatalogueRetry]);
  const routeCatalogue = routeCatalogueResult?.key === routeCatalogueKey ? routeCatalogueResult : undefined;
  const catalogueOpen = separateCatalogue ? routeCatalogue?.result : open?.mode === editor.mode ? open : undefined;
  const catalogueBlocked = blocked || !catalogueOpen;
  const catalogueItems = (catalogueOpen?.catalogue ?? []).flatMap(item => {
    if (!combinedReviewWorkspace) return [item];
    const availability = item.availability.filter(slot => slot.routeId === route);
    return availability.length ? [{...item, availability, requestable: availability.some(slot => slot.requestable)}] : [];
  });
  useEffect(() => {
    if (!separateCatalogue || !catalogueOpen) return;
    setNames(old => ({...old, ...Object.fromEntries(catalogueOpen.catalogue.map(item => [item.id, item.name]))}));
    setPhotos(old => ({...old, ...Object.fromEntries(catalogueOpen.catalogue.filter(item => item.gallery[0]).map(item => [item.id, item.gallery[0]]))}));
  }, [separateCatalogue, catalogueOpen]);
  const automaticReviewKey = useRef<string>();
  const [photos, setPhotos] = useState<Record<number, string>>({});
  const reviewButton = useRef<HTMLButtonElement>(null);
  const center = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open)
      setPhotos((old) => ({
        ...old,
        ...open.covers,
        ...Object.fromEntries(open.catalogue.filter((c) => c.gallery[0]).map((c) => [c.id, c.gallery[0]])),
      }));
  }, [open]);
  const days = open?.beforeDays ?? [];
  const selectedHotelName = workflow.itineraryDayDetails
    ?.find(detail => Number(detail.id) === visible)
    ?.segments?.find(segment => segment.type === 'checkin' && segment.hotelName?.trim() && !/^(hotel|no hotels? available|not available|--|nil)$/i.test(segment.hotelName.trim()));
  const dayHotelName = selectedHotelName?.type === 'checkin' ? selectedHotelName.hotelName.trim() : undefined;
  const saved = days.flatMap((d) => d.controls);
  const anchor = days.find((d) => d.routeId === route);
  const date = dateLabel(anchor?.date) ?? 'Day ' + day;
  const confirmed = editor.draft?.confirmed ?? [];
  const pendingIds = selected.filter(id => !confirmed.includes(id));
  const newIds = pendingIds.filter(id => {
    if (editor.mode === 'stay' || !open?.scopedRequestIds) return true;
    const assigned = editor.draft?.placements?.[id];
    return assigned ? assigned === route : open.scopedRequestIds.includes(id) || open.catalogue.some(venue => venue.id === id);
  });
  const catalogueNewIds = separateCatalogue ? pendingIds.filter(id => {
    const assigned = editor.draft?.placements?.[id];
    return assigned ? assigned === route : catalogueOpen?.scopedRequestIds?.includes(id) || catalogueItems.some(item => item.id === id);
  }) : newIds;
  const otherDays = pendingIds.length - catalogueNewIds.length;
  const capacity = (open?.selectionLimit ?? 0) - pendingIds.length;
  useEffect(() => {
    setPicking(false);
    return () => pickRead.current?.abort();
  }, [proof?.stateHash, editor.mode]);
  async function pick(count: number, search?: string) {
    if (!proof || catalogueBlocked || editor.pending || pickRead.current) return;
    const { draftId, ...version } = proof;
    const request = new AbortController();
    pickRead.current = request;
    setPicking(true);
    setPickMessage('');
    try {
      const result = await elasticSmartAdd.quickPick(plan, route, draftId, { ...version, count, mode: combinedReviewWorkspace ? 'day' : editor.mode, search }, request.signal);
      if (request.signal.aborted) return;
      if (result.version !== version.version || result.stateHash !== version.stateHash) throw new Error('The selection changed. Check it again.');
      if (result.venueIds.length) editor.edit(result.venueIds.map(venueId => ({ type: 'add', venueId })));
      setPickMessage(result.reason ?? '');
    } catch (error) {
      if (!request.signal.aborted) setPickMessage(error instanceof Error ? error.message : 'Quick pick could not check this group.');
    } finally {
      if (pickRead.current === request) pickRead.current = undefined;
      if (!request.signal.aborted) setPicking(false);
    }
  }
  const labels: Labels = { names, photos, confirmed, existing: saved.map((c) => c.venueId ?? c.id) };
  const name = (id: number) => names[id] ?? 'Place #' + id;
  const cards = comparisonCards(selectedPreview);
  const options = selectedPreview?.options ?? [];
  const currentHoursOption = options.find(option => option.optionId === (cards[0].optionIds.includes(selectedOption?.optionId ?? '')
    ? selectedOption?.optionId : cards[0].preferredOptionId));
  const nightKey = proof && [proof.draftId, proof.version, proof.stateHash, editor.mode].join('/');
  const nightSelected = !!nightKey && nightSelection === nightKey;
  const checkedNight = nightResult?.key === nightKey ? nightResult?.result : undefined;
  const nightOffer = checkedNight && checkedNight !== 'checking' && 'fingerprint' in checkedNight ? checkedNight : undefined;
  const availableNight = nightSelected && nightOffer && nightOffer.fingerprint !== expiredNight &&
    Date.parse(nightOffer.expiresAt) > Date.now() ? nightOffer : undefined;
  useEffect(() => {
    if (!nightOffer) return;
    const timer = window.setTimeout(() => setExpiredNight(nightOffer.fingerprint),
      Math.max(0, Date.parse(nightOffer.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nightOffer]);
  let extraNight: ExtraNightEvidence | undefined;
  if (nightSelected) {
    if (availableNight) extraNight = { state: 'verified', offer: availableNight, requestedIds: pendingIds };
    else if (nightOffer) extraNight = { state: 'expired' };
    else if (checkedNight === 'checking') extraNight = { state: 'checking' };
    else if (checkedNight && 'reason' in checkedNight) extraNight = { state: 'unavailable', reason: checkedNight.reason };
    else extraNight = { state: 'pending' };
  }
  const nightProof = !blocked && !editor.pending && open?.manualEditing && workflow.elasticUsage ? proof : undefined;
  const active = cards.findIndex(card => card.optionIds.includes(selectedOption?.optionId ?? ''));
  const canInspect = !!workflow.commitElastic && !blocked && !reviewing && !editor.pending && !previewExpired;
  const canReview = !!selectedOption && selectedOption.status !== 'provisional' && canInspect && !nightSelected;
  const selectRoute = (id: string) => {
    setNightSelection(undefined);
    if (id === selectedOption?.optionId) return;
    reviewRead.current?.abort();
    setReview(undefined);
    setReviewError('');
    setReviewing(false);
    planner.choose(id);
  };
  const fitCurrent = selectedPreview && proof && selectedPreview.stateHash === proof.stateHash && selectedPreview.version === proof.version && !previewExpired && !planner.checking && !editor.pending && !blocked;
  const fitOption = selectedOption?.status !== 'provisional' ? selectedOption ?? currentHoursOption : currentHoursOption;
  const fitIds = fitCurrent ? newIds.filter(id => !fitOption?.included.includes(id) &&
    (fitOption?.omitted.includes(id) || selectedPreview?.reasons.some(r => r.venueId === id))) : [];
  const schedulingConflict = !!fitCurrent && (!!selectedPreview?.blockers?.length || fitIds.length > 0);
  const otherDayConflicts = separateCatalogue && catalogueOpen
    ? fitIds.filter(id => !catalogueNewIds.includes(id)) : [];
  const resolvingDisabled = blocked || editor.pending || reviewing || planner.checking || !!previewExpired;
  // The conflict view still holds a current, server-verified route option. A timing
  // change is a new draft mutation, never an approval or a direct itinerary save.
  const canEditTimeline = Boolean(open?.manualEditing && editor.draft && fitCurrent && baselineDay?.timelineEditable &&
    !resolvingDisabled && !showingRetained && !nightSelection &&
    days.some(d => d.routeId === visible && !d.protectedBy.length));
  const editTimeline = (actions: ElasticAction[]) => {
    if (!canEditTimeline) return;
    reviewRead.current?.abort(); setReview(undefined); setReviewError('');
    automaticReviewKey.current = undefined;
    editor.edit(actions);
  };
  const renderDepartureEditor = (routeId: number) => {
    const timingDay = days.find(d => d.routeId === routeId);
    if (!canEditTimeline || !editor.draft || !timingDay?.bounds || timingDay.protectedBy.length) return null;
    const bounds = timingDay.bounds;
    if (!(bounds.earliest < timingDay.start || (bounds.latestStart ?? timingDay.start) > timingDay.start || bounds.latest > timingDay.deadline)) return null;
    return <ManualControls draft={editor.draft} days={[timingDay]} labels={labels} hoursOnly edit={editTimeline}/>;
  };

  const canCheckNight = !!nightProof && visible === route && checkedNight !== 'checking' && !workflow.busy && !reviewing;
  const requestExtraNight = () => {
    if (!canCheckNight) return;
    if (nightOffer?.routePlan && nightOffer.fingerprint !== expiredNight && Date.parse(nightOffer.expiresAt) > Date.now()) {
      setNightSelection(nightKey); setMapInitially(false); setNight(nightOffer);
    } else { nightCheck.current?.click(); }
  };
  const timingAllowed = !!current?.bounds && (current.bounds.earliest < current.start ||
    (current.bounds.latestStart ?? current.start) > current.start || current.bounds.latest > current.deadline);
  const returnToOptions = (edit = false) => {
    setCombinedReviewWorkspace(false);
    reviewRead.current?.abort();
    setReviewing(false);
    setReview(undefined);
    setManual(edit);
    setHoursOnly(false);
    setTab('Options');
    setReviewError('');
    requestAnimationFrame(() => {
      if (edit) center.current?.querySelector('[data-manual-editor]')?.scrollIntoView({ block: 'nearest' });
      else reviewButton.current?.focus();
    });
  };
  const editOptions = () => {
    setManual(true);
    setHoursOnly(true);
    setTab('Options');
    requestAnimationFrame(() => center.current?.querySelector('[data-manual-editor]')?.scrollIntoView({ block: 'nearest' }));
  };
  useEffect(() => {
    if (
      !combinedReviewWorkspace ||
      (editor.draft?.version === 0 && !editor.draft.requests.length) ||
      night ||
      exact ||
      reviewing ||
      picking ||
      !canReview ||
      !selectedPreview ||
      !selectedOption
    ) return;

    const key = selectedPreview.previewId + "/" +
      selectedOption.optionId;

    if (automaticReviewKey.current === key) return;

    automaticReviewKey.current = key;
    void inspect(selectedOption, true);
  });





  // Search using the current draft proof; never apply a replacement automatically.
  const [replacementSearch, setReplacementSearch] = useState<{key: string; result?: ElasticPreviewResponse; error?: string}>();
  const [replacementAttempt, setReplacementAttempt] = useState(0);
  const replacementKey = fitCurrent && selectedPreview && fitIds.length && !editor.draft?.keepAll
    ? JSON.stringify([selectedPreview.draftId, selectedPreview.version, selectedPreview.stateHash, editor.mode, fitIds]) : '';
  useEffect(() => {
    if (!replacementKey || !selectedPreview) return;
    const controller = new AbortController();
    const {draftId, version, stateHash, requestedIds} = selectedPreview;
    setReplacementSearch({key: replacementKey});
    void elasticSmartAdd.preview(plan, route, draftId, {mode: editor.mode, version, stateHash, alternatives: true, deeper: true}, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (result.draftId !== draftId || result.version !== version || result.stateHash !== stateHash || result.mode !== editor.mode || result.requestedIds.join(',') !== requestedIds.join(',')) throw new Error('Selection changed. Check again.');
        setReplacementSearch({key: replacementKey, result});
      }).catch(error => { if (!controller.signal.aborted) setReplacementSearch({key: replacementKey, error: error instanceof Error ? error.message : 'Replacement check failed.'}); });
    return () => controller.abort();
  }, [replacementKey, replacementAttempt, plan, route]);
  const replacementResult = replacementKey && replacementSearch?.key === replacementKey ? replacementSearch.result : undefined;
  const replacementChoices = (id: number) => (replacementResult?.options ?? []).filter(option =>
    option.status !== 'provisional' && option.included.includes(id) && !option.omitted.length &&
    option.removed.length === 1 && option.removed[0].routeId === visible &&
    option.days.some(d => d.routeId === visible && d.stops.some(stop => stop.kind === 'visit' && stop.venueId === id)) &&
    !days.find(d => d.routeId === visible)?.protectedBy.length);
  const reviewReplacement = (optionId: string) => {
    if (!replacementResult || resolvingDisabled || Date.parse(replacementResult.expiresAt) <= Date.now()) return;
    reviewRead.current?.abort(); setReview(undefined); setReviewError(''); setNightSelection(undefined);
    automaticReviewKey.current = undefined;
    planner.adoptOptimization(replacementResult, optionId);
  };
  const renderPlaceConflict = (id: number, otherDay = false) => {
    if (!combinedReviewWorkspace || !fitIds.includes(id)) return null;
    const reason = fitOption?.omissionReasons?.find(r => r.venueId === id)?.reason ??
      selectedPreview?.reasons.find(r => r.venueId === id)?.reason ?? 'The selected route cannot include this request.';
    const explanation = /no measured route fits/i.test(reason)
      ? 'We could not find a route that fits this visit, its opening hours and your existing schedule.'
      : /no opening window fits/i.test(reason)
      ? 'The full visit cannot fit within the available opening hours.'
      : /unavailable in the current scope/i.test(reason)
      ? 'This place is not available for the days currently being checked.'
      : reason;
    return <section className="sa-inline-place-issue" aria-label={'Issue for ' + name(id)}>
      <div className="sa-conflict-message" role="status"><div>
        <strong>{name(id)} cannot fit the current plan.</strong>
        <p>{explanation}</p>
        <p>{otherDay
          ? 'Switch to the requested day to review alternatives, or remove this request.'
          : 'Your saved itinerary is unchanged. Review a verified replacement, check an extra night, or remove this request.'}</p>
        {!otherDay && (editor.draft?.keepAll ? <Button type="button" size="sm" variant="outline" disabled={resolvingDisabled || !open?.manualEditing} onClick={() => editor.edit([{type: 'keep-all', value: false}])}>Check possible replacements</Button> : <div className="space-y-2">
          {replacementChoices(id).filter((option, index, all) => all.findIndex(other => other.removed[0].rowId === option.removed[0].rowId) === index).map(option => {
            const removal = option.removed[0];
            const added = option.days.find(d => d.routeId === visible)?.stops.find(stop => stop.kind === 'visit' && stop.venueId === id);
            return <div key={option.optionId} className="rounded-lg border border-violet-200 bg-white p-2 text-sm text-slate-900">
              <strong>Possible replacement · Day {day}</strong>
              <p className="text-red-700">Remove: <s>{removal.name ?? name(removal.venueId)}</s></p>
              <p className="text-green-700">Add: {name(id)} {added && <>· {clock(added.start)}–{clock(added.end)}</>}</p>
              <Button type="button" size="sm" className="sa-primary" disabled={resolvingDisabled || !replacementResult || Date.parse(replacementResult.expiresAt) <= Date.now()} onClick={() => reviewReplacement(option.optionId)}>Review replacement</Button>
            </div>;
          })}
          {replacementKey && !replacementResult && replacementSearch?.key === replacementKey && replacementSearch.error ? <p role="alert">{replacementSearch.error} <Button type="button" variant="link" onClick={() => setReplacementAttempt(n => n + 1)}>Retry</Button></p> :
            replacementKey && !replacementResult ? <p role="status">Checking possible replacements…</p> :
            replacementResult && !replacementChoices(id).length ? <p>No verified single-place replacement found. {replacementResult.coverage !== 'complete' && 'The search was limited.'}</p> : null}
          {replacementResult && Date.parse(replacementResult.expiresAt) <= Date.now() && <Button type="button" variant="link" onClick={() => setReplacementAttempt(n => n + 1)}>Refresh replacements</Button>}
        </div>)}
        <div className="flex flex-wrap gap-2">
          {!otherDay && canCheckNight && <Button type="button" size="sm" className="sa-primary" onClick={requestExtraNight}>Check extra night</Button>}
          <Button type="button" size="sm" variant="outline" disabled={resolvingDisabled} onClick={() => editor.edit([{type: 'remove', venueId: id}])}>Remove request</Button>
        </div>
      </div></div>
    </section>;
  };
  const draftWarnings = open?.warnings.map(w => <p role="status" className="sa-notice" key={w}>{w}</p>);
  const catalogueSearch = (<label className="sa-search">
                  <Search size={16} />
                  <input
                    type="search"
                    aria-label="Search hotspots"
                    placeholder="Search hotspots"
                    maxLength={80}
                    value={editor.search}
                    onChange={(e) => editor.setSearch(e.target.value)}
                    disabled={editor.pending}
                  />
                </label>);
  const catalogueAvailability = (<details className="sa-availability" open={availability} onToggle={e => setAvailability(e.currentTarget.open)}>
                <summary>Opening hours &amp; availability</summary>
                <p>Available to check means a visit can be requested. A route still needs to fit the opening hours, road times and saved commitments.</p>
              </details>);
  const catalogue = open ? (
            <aside className="sa-left" aria-label="Hotspot catalogue">
              <div className="sa-tools">

                <div className="sa-catalogue-counts"><strong>
                  {catalogueOpen ? catalogueOpen.counts.remaining + ' remaining · ' + catalogueOpen.counts.selectable + ' available to check' : 'Loading day hotspots…'}
                </strong>
                <p>
                  {catalogueNewIds.length} of {open.selectionLimit} new places requested
                </p>
                {otherDays > 0 && <p>{otherDays} {otherDays === 1 ? 'request' : 'requests'} for other days</p>}</div>
                {!combinedReviewWorkspace && catalogueSearch}
                <div className="sa-line">
                  {([3, 5] as const).map(count => (
                    <Button size="sm" key={count} variant="outline" className={count === 3 ? 'sa-primary' : undefined}
                      disabled={catalogueBlocked || !catalogueOpen?.counts.selectable || capacity <= 0 || editor.pending || picking}
                      onClick={() => void pick(count)}>Pick {count}</Button>
                  ))}
                  <Button size="sm" variant="outline"
                    disabled={catalogueBlocked || !catalogueOpen?.counts.selectable || capacity <= 0 || editor.pending || picking}
                    onClick={() => void pick(open.selectionLimit, editor.search)}>
                    Select up to {open.selectionLimit}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={catalogueBlocked || !catalogueNewIds.length || picking}
                    onClick={() => editor.edit(catalogueNewIds.map((venueId) => ({ type: 'remove', venueId })))}
                  >
                    Clear
                  </Button>
                </div>
              </div>
              {combinedReviewWorkspace ? <div className="sa-catalogue-toolbar">
                {catalogueAvailability}
                {catalogueSearch}
              </div> : catalogueAvailability}
              {(picking || pickMessage) && <p role="status">{picking ? 'Checking groups of places…' : pickMessage}</p>}
              {separateCatalogue && !catalogueOpen && (routeCatalogue?.error ? <p role="alert">{routeCatalogue.error} <Button type="button" size="sm" variant="outline" onClick={() => { setRouteCatalogueResult(undefined); editor.refreshPreviewDraft(); setRouteCatalogueRetry(n => n + 1); }}>Retry</Button></p> : <SmartAddLoadingSkeleton catalogue />)}
              {catalogueItems.map(item => (
                <div key={item.id} className="sa-place-entry" data-place-id={item.id}>
                  <Venue
                  key={item.id}
                  item={item}
                  {...elasticCatalogueCheckbox({
                    selected: selected.includes(item.id), newRequest: catalogueNewIds.includes(item.id),
                    confirmed: confirmed.includes(item.id), savedInScope: labels.existing.includes(item.id),
                    keepAll: !!editor.draft?.keepAll, blocked: catalogueBlocked || picking,
                    requestable: item.requestable, capacity,
                  })}
                  toggle={() => editor.toggle(item.id)}
                />
                  {renderPlaceConflict(item.id)}
                </div>
              ))}
              {combinedReviewWorkspace && fitIds.some(id => catalogueNewIds.includes(id) && !catalogueItems.some(item => item.id === id)) &&
                <section className="sa-offpage-issues" aria-label="Selected places outside this list">
                  {fitIds.filter(id => catalogueNewIds.includes(id) && !catalogueItems.some(item => item.id === id)).map(id =>
                    <div key={id} data-place-id={id}>{renderPlaceConflict(id)}</div>)}
                </section>}

              {catalogueOpen && !catalogueItems.length && <p>No places found.</p>}
              {catalogueOpen && !catalogueItems.length && !editor.loading && (
                <Button type="button" variant="outline" disabled={blocked || editor.pending}
                  onClick={() => navigate('/hotspots/new', { state: { dviSmartAddReturn: {
                    returnTo: location.pathname + location.search, planId: plan, routeId: route,
                    searchQuery: editor.search.trim(),
                  } } })}>
                  <Plus className="mr-2 h-4 w-4" /> Add Hotspot
                </Button>
              )}
              {catalogueOpen && createdHotspotId && !editor.loading && !catalogueItems.some(item => item.id === createdHotspotId) && (
                <p role="status">The saved hotspot is not available for this day yet. Check its location and opening hours, then reopen Smart Add.</p>
              )}
              {catalogueOpen && catalogueOpen.paging.total > catalogueOpen.paging.limit && (
                <div className="sa-line">
                  <Button
                    variant="outline"
                    disabled={!editor.offset || blocked || editor.pending}
                    onClick={() => editor.setOffset(Math.max(0, editor.offset - catalogueOpen.paging.limit))}
                  >
                    Previous page
                  </Button>
                  <Button
                    variant="outline"
                    disabled={blocked || editor.pending || editor.offset + catalogueOpen.paging.limit >= catalogueOpen.paging.total}
                    onClick={() => editor.setOffset(editor.offset + catalogueOpen.paging.limit)}
                  >
                    Add More Places
                  </Button>
                </div>
              )}
            </aside>
  ) : null;

  return (
    <div className="sa-work" data-tab={tab}>

      {optimization && <dialog ref={optimizationDialog} aria-labelledby="sa-optimization-title"
        onCancel={event => { event.preventDefault(); dismissOptimization(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/50">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 id="sa-optimization-title" className="text-lg font-semibold">Route Optimization Results</h2><Button type="button" variant="ghost" aria-label="Close optimization results" onClick={dismissOptimization}><X size={20}/></Button></div>
          <p className="mb-4 text-sm text-muted-foreground">Compare verified routes before changing your itinerary.</p>
          {optimization.state === 'checking' && <p role="status">Analyzing routes and checking opening hours, road distances and commitments…</p>}
          {optimization.message && <p role={optimization.state === 'error' ? 'alert' : 'status'}>{optimization.message}</p>}
          {optimization.after && (() => {
            const before = routeTotals(optimization.before), after = routeTotals(optimization.after);
            return <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3"><strong>Before optimization</strong><p>{before.km.toFixed(2)} km</p><p>{duration(before.minutes)} driving · {duration(before.waiting)} waiting</p></div>
                <div className="rounded-lg border p-3"><strong>After optimization</strong><p>{after.km.toFixed(2)} km</p><p>{duration(after.minutes)} driving · {duration(after.waiting)} waiting</p></div>
              </div>
              <p className="font-semibold text-green-700">{(before.km-after.km).toFixed(2)} km saved · {before.minutes-after.minutes} min driving saved · {before.waiting-after.waiting} min waiting saved</p>
              <h3 className="font-semibold">What changed?</h3>
              {optimization.after.days.map(d => { const original = optimization.before.days.find(b => b.routeId === d.routeId)!; return <div key={d.routeId} className="rounded-lg border p-3">
                <strong>Day {d.day}</strong><p>Arrival: {clock(original.arrival)} → {clock(d.arrival)}</p>
                <p>Before: {visits(original).map(s => s.name + ' (' + clock(s.start) + ')').join(' → ')}</p>
                <p>After: {visits(d).map(s => s.name + ' (' + clock(s.start) + ')').join(' → ')}</p>
              </div>; })}
              <p>All visits and their durations retained. Protected lunch and fixed commitments preserved.</p>
            </>;
          })()}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={dismissOptimization}>{optimization.state === 'checking' ? 'Cancel' : 'Keep Current Route'}</Button>
            {optimization.after && optimization.preview && <Button disabled={exact?.reviewId !== optimization.before.reviewId || editor.pending || selectedPreview?.stateHash !== optimization.preview.stateHash || selectedPreview?.version !== optimization.preview.version || Date.parse(optimization.after.expiresAt) <= Date.now()} onClick={() => {
              if (!optimization.after || !optimization.preview || exact?.reviewId !== optimization.before.reviewId || selectedPreview?.stateHash !== optimization.preview.stateHash) return;
              planner.adoptOptimization(optimization.preview, optimization.after.optionId);
              automaticReviewKey.current = undefined;
              dismissOptimization();
            }}>Use Optimized Route</Button>}
          </div>
      </dialog>}

      {routeMapRequest && <ElasticRouteMapDialog plan={plan} route={route} request={routeMapRequest}
        dismiss={() => setRouteMapRequest(undefined)} />}
      {night && proof && (
        <NightReview
          plan={plan}
          route={route}
          proof={proof}
          offer={night}
          quote={workflow.quote}
          original={{ days: open?.beforeDays, itineraryDays: workflow.itineraryDays, dayDetails: workflow.itineraryDayDetails, catalogue: open?.catalogue,
            currentCost: workflow.itineraryCost, preview: fitCurrent ? selectedPreview : undefined,
            option: fitCurrent ? currentHoursOption : undefined }}
          busy={savingNight}
          setBusy={setSavingNight}
          back={() => setNight(undefined)}
          labels={labels}
          requested={pendingIds}
          mapInitially={mapInitially}
          edit={() => { setNight(undefined); returnToOptions(true); }}
        />
      )}
      {combinedReviewWorkspace && !night && (
        <section className="sa-combined sa-inline-conflicts">
          <header className="sa-head">
            <div>
              <DialogTitle>Review &amp; Optimize Plan</DialogTitle>
              <DialogDescription className="sr-only">
                Add, remove or rearrange places. Review feasibility before applying.
              </DialogDescription>
            </div>

            <div className="sa-timeline-header-actions" role="group" aria-label="Timeline actions" ref={setTimelineActionHost}/>
            <Button type="button" className="sa-opt-primary" data-header-extra-night disabled={!canCheckNight} onClick={requestExtraNight}>{checkedNight === 'checking' ? 'Checking routes…' : 'Add 1 Night'}</Button>
            <div className="sa-header-action-host" ref={setActionHost}/>
            {!(exact && exact.days.some(d => d.routeId === visible) && !schedulingConflict) && <div className="sa-header-actions">

                    <Button variant="ghost" disabled={!open || editor.pending || editor.discarding || workflow.busy} onClick={() => { void editor.discard().then(done => { if (done) close(); }); }}>Discard draft</Button>

                    <Button
                      variant="outline"
                      onClick={() => returnToOptions(true)}
                      disabled={workflow.busy}
                    >
                      Edit manually
                    </Button>

                    <Button className="sa-primary" disabled>
                      Apply this plan
                    </Button>
                  </div>}


            {exact && (
              <strong className="sa-pill">
                {exact.required.length
                  ? 'Approval required'
                  : 'Route verified'}
              </strong>
            )}

            <Button
              variant="ghost"
              aria-label="Close"
              disabled={workflow.busy}
              onClick={close}
            >
              <X size={20} />
            </Button>
          </header>

          <nav className="sa-opt-days" aria-label="Review days">
            {(workflow.itineraryDays?.length ? workflow.itineraryDays : days.length ? days : exact?.days ?? selectedOption?.days ?? []).map(d => <Button key={d.routeId} variant="outline" aria-label={'Day ' + d.day + ' · ' + (dateLabel(d.date?.replace(/^(\d{4}-\d{2}-\d{2})T.*$/, '$1')) ?? '') + ' · ' + d.pickup + ' → ' + d.destination} aria-pressed={visible === d.routeId} disabled={Boolean(editor.pending || editor.discarding || reviewing || workflow.busy)} onClick={() => showTimelineDay(d)}><span className="sa-day-heading"><strong>Day {d.day}</strong><small>{dateLabel(d.date?.replace(/^(\d{4}-\d{2}-\d{2})T.*$/, '$1'))}</small></span><small>{d.pickup} → {d.destination}</small></Button>)}
          </nav>
          <div className="sa-combined-body">
            {catalogue ?? (
              <aside className="sa-left">
                <SmartAddLoadingSkeleton catalogue />
              </aside>
            )}

            <div className="sa-combined-main">
              {draftWarnings}
              {otherDayConflicts.length > 0 && (
                <section className="sa-notice" aria-label="Conflicts on other days">
                  <strong>Resolve these requests on other days before applying the plan.</strong>
                  {otherDayConflicts.map(id => <div key={id}>{renderPlaceConflict(id, true)}</div>)}
                </section>
              )}
{checkedNight === 'checking' && <p role="status">Checking revised dates, opening hours and travel times…</p>}
{checkedNight && checkedNight !== 'checking' && 'reason' in checkedNight && <p role="alert" className="text-sm text-red-800">{checkedNight.reason}</p>}

              {schedulingConflict && fitIds.length === 0 && <div className="sa-notice" role="status">
                <strong>Some requested hotspots cannot fit current hours.</strong>
                <p>Your saved itinerary has not changed. Review the selected places or check an extra night.</p>

              </div>}
              {exact && exact.days.some(d => d.routeId === visible) && !schedulingConflict ? (
                <ElasticExactReview
                  savedDays={days}
                  removableRequestIds={pendingIds.filter(id => !labels.existing.includes(id))}
                  onRemoveRequest={!blocked && !editor.pending && !reviewing && !planner.checking && !previewExpired ? (id: number) => { if (blocked || editor.pending || reviewing || planner.checking || previewExpired || !pendingIds.includes(id)) return; reviewRead.current?.abort(); setReview(undefined); editor.edit([{type: 'remove', venueId: id}]); } : undefined}
                  onOptimizeRoute={!blocked && !editor.pending && !reviewing && !planner.checking && !previewExpired ? optimizeRoute : undefined}
                  onTimelineActions={canEditTimeline ? editTimeline : undefined}
                  timingEditor={renderDepartureEditor}
                  embedded
                  actionHost={actionHost}
                  timelineActionHost={timelineActionHost}
                  selectedHotelName={dayHotelName}
                  activeRouteId={visible}
                  key={exact.reviewId}
                  review={exact}
                  busy={workflow.busy}
                  labels={labels}
                  option={selectedOption}
                  error={reviewError}
                  mapInitially={false}
                  close={close}
                  dismiss={() => returnToOptions()}
                  onDiscardDraft={() => { void editor.discard().then(done => { if (done) close(); }); }}
                  manual={() => returnToOptions(true)}
                  confirm={confirm}
                />
              ) : (
                <section className="sa-review">
                  <div className="sa-scroll">
                    {editor.error && (
                      <div role="alert">
                        {editor.error}
                        <Button variant="link" onClick={editor.reload}>
                          Refresh draft
                        </Button>
                      </div>
                    )}

                    {(editor.loading || (!editor.error && (editor.pending || planner.checking || reviewing))) && (
                      <p role="status" className="sa-notice">
                        Checking the latest itinerary and route...
                      </p>
                    )}

                    {planner.error && (
                      <p role="alert">
                        {planner.error}
                        <Button variant="link" onClick={retrySmartAddPreview}>
                          Retry
                        </Button>
                      </p>
                    )}

                    {reviewError && !unchanged && (
                      <p role="alert">
                        {reviewError}
                        <Button
                          variant="link"
                          disabled={!canReview}
                          onClick={() => void inspect(selectedOption, true)}
                        >
                          Retry review
                        </Button>
                      </p>
                    )}

                    <div className="sa-card sa-final-timeline">
                      <div className="sa-line sa-final-timeline-heading"><h3>Finalized Timeline</h3>

                        {dayHotelName && <strong className="sa-day-hotel" aria-label="Selected day hotel">{dayHotelName}</strong>}
                      </div>
                      {timelineActionHost && createPortal(<>
                        {savedFallback && <><Button type="button" className="ml-auto shrink-0" variant="outline" disabled={blocked || reviewing || planner.checking || editor.pending || !!savedFallback.protectedBy.length} onClick={() => { automaticReviewKey.current = undefined; planner.retry(); }}><Sparkles size={16}/> Optimize Route</Button>
                          <Button type="button" className="shrink-0" variant="outline" onClick={() => setBaselineMap(true)}>Show map for Day {savedFallback.day}</Button></>}
                        {displayDay && <><Button variant="outline" disabled={!baseline || showingRetained || blocked || reviewing || planner.checking || !!previewExpired || schedulingConflict} onClick={optimizeRoute}> <Sparkles size={16}/> Optimize Route</Button>
                          <Button variant="outline" onClick={event => {
                            if (!showingRetained && !exact && selectedPreview && selectedOption && selectedOption.status !== 'provisional' && !previewExpired && (selectedOption.removed.length || selectedOption.moves.length || selectedOption.timeChanges.length || selectedOption.included.some(id => !labels.existing.includes(id)))) {
                              setRouteMapRequest({kind: 'option', optionId: selectedOption.optionId, proof: {draftId: selectedPreview.draftId, previewId: selectedPreview.previewId, version: selectedPreview.version, stateHash: selectedPreview.stateHash}, included: selectedOption.included, title: 'Route map · Day ' + displayDay.day, trigger: event.currentTarget, initialRoute: displayDay.routeId});
                            } else setBaselineMap(true);
                          }}>Show map for Day {displayDay.day}</Button></>}
                        {savedFallback && <Button variant="outline" size="sm" disabled title="Verify route before editing lunch">{savedFallback.timeline.some(row => /lunch/i.test(row.kind+' '+row.name)) ? 'Remove lunch break' : 'Add lunch break'}</Button>}
                        {Boolean(editor.draft?.timeline?.length) ? <Button variant="outline" disabled={editor.pending || blocked}
                      onClick={() => editor.edit([{ type: 'timeline-clear', routeId: null }])}>
                      Reset timeline edits
                    </Button> : savedFallback && <Button variant="outline" size="sm" disabled>Reset timeline edits</Button>}
                      </>, timelineActionHost)}
                      {displayDay && <>{showingRetained && <p role="status">Last verified route · current requests are not included until verified.</p>}<Timeline
                  removals={!showingRetained ? selectedOption?.removed : undefined}
                  removalNames={labels.names}
                  savedDay={days.find(d => d.routeId === displayDay.routeId)}
                  removableIds={pendingIds.filter(id => !labels.existing.includes(id))}
                  onRemoveRequest={!showingRetained && !blocked && !editor.pending && !reviewing && !planner.checking && !previewExpired ? (id: number) => { if (blocked || editor.pending || reviewing || planner.checking || previewExpired || !pendingIds.includes(id)) return; reviewRead.current?.abort(); setReview(undefined); editor.edit([{type: 'remove', venueId: id}]); } : undefined} day={displayDay} newlyAddedIds={showingRetained ? displayDay.stops.filter(stop => stop.kind === 'visit' && stop.venueId != null && !labels.existing.includes(stop.venueId)).map(stop => stop.venueId!) : selectedOption?.included.filter(id => !labels.existing.includes(id))}
                  onTimingActions={canEditTimeline ? editTimeline : undefined}
                  departureEditor={renderDepartureEditor(displayDay.routeId)}
                  key={visible + ':' + (proof?.stateHash ?? '') + ':' + (selectedOption?.optionId ?? '')}/></>}
                      {baselineMap && displayDay && <Dialog open onOpenChange={setBaselineMap}><DialogContent hideClose data-smart-add-fullscreen-map className="z-[1111] flex h-[94dvh] w-[96vw] max-w-none flex-col gap-3 overflow-hidden rounded-xl p-4 sm:p-5" overlayClassName="z-[1110] bg-black/55"><div className="flex shrink-0 items-center justify-between border-b pb-3"><div><DialogTitle>Route map · Day {displayDay.day}</DialogTitle><DialogDescription>{showingRetained ? 'Last verified route' : 'Route preview'}</DialogDescription></div><Button type="button" variant="outline" onClick={() => setBaselineMap(false)}>Close map ✕</Button></div><div className="min-h-0 flex-1 overflow-auto overscroll-contain"><MapBoundary key={displayDay.routeId}>{(() => {
                        const verified = showingRetained ? retained : exact;
                        const map = routeMap(displayDay, verified?.maps?.find(item => item.routeId === displayDay.routeId)?.legs);
                        if (map) return <ProposedRouteMap expanded stops={map.stops} roads={map.legs} clock={clock} onRetry={retrySmartAddPreview}/>;
                        return <><p className="mb-2 text-sm">Preview geometry is not available. Showing the saved route for reference, not the proposed changes.</p><SavedMap key={displayDay.routeId} plan={plan} route={displayDay.routeId} initiallyShown hideToggle/></>;
                      })()}</MapBoundary></div></DialogContent></Dialog>}
                    {schedulingConflict && selectedPreview?.blockers?.[0] && <p className="text-sm text-amber-800">{selectedPreview.blockers[0].reason}</p>}
                {Boolean(editor.draft?.timeline?.length) && (
                  <div className="sa-notice" role="status">
                    The edited timings require a new verified route.
                  </div>
                )}

                      {savedFallback && <>
                        {baselineMap && <Dialog open onOpenChange={setBaselineMap}><DialogContent hideClose data-smart-add-fullscreen-map overlayClassName="z-[1110] bg-black/55" className="z-[1111] flex h-[94dvh] w-[96vw] max-w-none flex-col gap-3 overflow-hidden rounded-xl p-4 sm:p-5"><div className="flex shrink-0 items-center justify-between gap-3 border-b pb-3"><div><DialogTitle>Route map · Day {savedFallback.day}</DialogTitle><DialogDescription>Saved route</DialogDescription></div><Button type="button" variant="outline" onClick={()=>setBaselineMap(false)}>Close map ✕</Button></div><div className="min-h-0 flex-1 overflow-auto overscroll-contain"><MapBoundary key={savedFallback.routeId}><SavedMap key={savedFallback.routeId} plan={plan} route={savedFallback.routeId} initiallyShown hideToggle/></MapBoundary></div></DialogContent></Dialog>}
                        <SavedTimeline day={savedFallback} hideVerificationNotice/>
                        {savedFallback.protectedBy.map((reason,i) => <p key={i} className="sa-notice">{reason}</p>)}
                      </>}
                      {!displayDay && !savedFallback && (planner.checking || reviewing || editor.pending || editor.loading
                        ? <SmartAddLoadingSkeleton />
                        : <p role="status">A verified timeline is not available yet.</p>)}
                      {!viewingUnchangedSavedDay && !schedulingConflict && !planner.checking && !reviewing && !editor.pending && !editor.loading && (
                        <Button variant="outline" disabled={blocked} onClick={() => {
                          automaticReviewKey.current = undefined;
                          planner.retry();
                        }}>Retry timeline</Button>
                      )}
                    </div>

                    {!viewingUnchangedSavedDay && !schedulingConflict && selectedPreview && !canReview &&
                      !reviewing && !editor.pending && (
                      <p className="sa-notice">
                        Open the route options if no verified
                        route is available.
                      </p>
                    )}
                  </div>


                </section>
              )}


  </div>

          </div>
        </section>
      )}
      <div className="sa-select" hidden={combinedReviewWorkspace || !!exact || !!night}>
        {!exact && !night && (
          <header className="sa-head">
            <Sparkles />
            <div>
              <DialogTitle>AI Smart Add – {date}</DialogTitle>
              <DialogDescription>
                {anchor?.destination} · Select places, compare routes and review before saving.
              </DialogDescription>
            </div>
            <nav>
              {(['stay', 'day'] as const).map((mode) => (
                <Button
                  key={mode}
                  variant="outline"
                  aria-pressed={editor.mode === mode}
                  disabled={editor.pending || reviewing || picking}
                  onClick={() => {
                    editor.setMode(mode);
                    setVisible(route);
                  }}
                >
                  {mode === 'day' ? date + ' only' : 'Whole stay'}
                </Button>
              ))}
            </nav>
            <Button variant="ghost" aria-label="Close" disabled={workflow.busy} onClick={close}>
              <X size={20} />
            </Button>
          </header>
        )}
        <nav className="sa-tabs">
          {['Places', 'Options', 'Checks'].map((t) => (
            <Button key={t} variant="ghost" aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </Button>
          ))}
        </nav>
        {editor.error && (
          <div role="alert">
            {editor.error}{' '}
            <Button variant="link" onClick={editor.reload}>
              Refresh draft
            </Button>
          </div>
        )}
        {editor.loading && !open && <p role="status">Loading the itinerary and catalogue…</p>}
        {open && (
          <div className="sa-grid">
            {!combinedReviewWorkspace && catalogue}
            <main ref={center} className="sa-center">
                {Boolean(editor.draft?.timeline?.length) && (
                  <div className="sa-notice" role="status">
                    The edited timings require a new verified route.
                    <Button variant="outline" disabled={editor.pending || blocked}
                      onClick={() => editor.edit([{ type: 'timeline-clear', routeId: null }])}>
                      Reset timeline edits
                    </Button>
                  </div>
                )}
              {days.length > 1 && (
                <nav className="sa-line">
                  {days.map((d) => (
                    <Button
                      size="sm"
                      key={d.routeId}
                      variant="outline"
                      aria-pressed={current?.routeId === d.routeId}
                      onClick={() => setVisible(d.routeId)}
                    >
                      Day {d.day} · {dateLabel(d.date)}
                    </Button>
                  ))}
                </nav>
              )}
              {!combinedReviewWorkspace && draftWarnings}
              {current?.protectedBy.map((w) => (
                <p className="sa-notice" key={w}>
                  {w}
                </p>
              ))}
              <div className="sa-preservation sa-line">
                <strong>Existing visits · {current?.controls.length ?? 0}</strong>
                <label className="sa-line">
                  <input type="checkbox" checked={!!editor.draft?.keepAll} disabled={blocked || editor.pending || !open.manualEditing}
                    onChange={event => editor.edit([{ type: 'keep-all', value: event.target.checked }])} />
                  Keep all saved visits
                </label>
              </div>
              <section className="sa-band sa-blue">
                <h3>
                  <CalendarDays size={20} /> Existing Places in Itinerary{' '}
                  <span>
                    {dateLabel(current?.date)} · {current?.controls.length}
                  </span>
                </h3>
                <ul className="sa-existing-strip" tabIndex={0} aria-label="Saved places for the selected day">
                  {current?.controls.map((c) => (
                    <li key={c.rowId}>
                      <Photo image={photos[c.id]} />
                      <div>
                        {c.name}
                        {confirmed.includes(c.venueId ?? c.id) && <small>Confirmed manual</small>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="sa-band sa-purple" aria-label="Requested hotspots">
                <h3>
                  <PlusCircle size={20} /> Requested to Add{' '}
                  <span>
                    {editor.mode === 'stay' ? 'Whole stay' : date} · {newIds.length}
                  </span>
                </h3>
                {!newIds.length && <p>Choose places to compare routes.</p>}
                <ol>
                  {newIds.map((id) => (
                    <li key={id}>
                      <Photo image={photos[id]} />
                      {name(id)}
                      <button
                        aria-label={'Remove ' + name(id)}
                        disabled={blocked}
                        onClick={() => editor.toggle(id)}
                      >
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
              {confirmed.length > 0 && (
                <details>
                  <summary>Confirmed requests · {confirmed.length}</summary>
                  {confirmed.map((id) => (
                    <label key={id} className="sa-line">
                      <input
                        type="checkbox"
                        checked={selected.includes(id)}
                        onChange={() => editor.toggle(id)}
                        disabled={blocked || editor.draft?.keepAll || !labels.existing.includes(id)}
                      />
                      {name(id)}
                    </label>
                  ))}
                </details>
              )}
              {manual && editor.draft && open.manualEditing && (
                <fieldset disabled={editor.pending || blocked} data-manual-editor>
                  <ManualControls draft={editor.draft} labels={labels} days={hoursOnly && current ? [current] : days}
                    edit={editor.edit} hoursOnly={hoursOnly}
                    visibleIds={editor.mode === 'day' ? [...newIds, ...confirmed.filter(id => labels.existing.includes(id))] : undefined} />
                </fieldset>
              )}
              <h3>
                <Sparkles size={19} /> AI Route Combinations (3 options)
              </h3>
              {planner.checking && (
                <p role="status">Still checking opening hours, roads and route combinations…</p>
              )}
              {planner.error && (
                <p role="alert">
                  {planner.error}{' '}
                  <Button variant="link" onClick={retrySmartAddPreview}>
                    Retry
                  </Button>
                </p>
              )}
              {previewExpired && (
                <p role="status" className="sa-notice">
                  This comparison expired. <Button variant="link" onClick={retrySmartAddPreview}>Check the latest routes</Button>
                </p>
              )}
              {selectedPreview && (
                <>
                  {selectedPreview.coverage !== 'complete' && (
                    <p className="sa-notice">
                      {selectedPreview.coverage === 'limited'
                        ? 'Search incomplete. Other routes may fit.'
                        : 'Some road or venue evidence is missing.'}
                      <Button variant="link" onClick={retrySmartAddPreview}>
                        Check again
                      </Button>
                    </p>
                  )}
                  {selectedPreview.blockers?.map((blocker) => (
                    <p key={blocker.code + blocker.day + blocker.reason} className="sa-notice">
                      Day {blocker.day} · {dateLabel(blocker.date)} · {blocker.reason}
                    </p>
                  ))}
                  {selectedPreview.reasons.map(r => (
                    <div key={r.venueId} className="sa-notice sa-map-notice">
                      <span>{r.code === 'GROUP_CONFLICT' ? r.reason : name(r.venueId) + ' · ' + r.reason}</span>
                      {detourButton(r.venueId, r.reason, name(r.venueId), r.code === 'GROUP_CONFLICT')}
                    </div>
                  ))}
                </>
              )}
              {comparisonChoices.slice(0, 2).map(({ kind, number, title }, index) => {
                const card = cards[index];
                const candidates = card.optionIds.flatMap(id => options.filter(option => option.optionId === id));
                const preferred = candidates.find(option => option.optionId === card.preferredOptionId) ?? candidates[0];
                const chosen = !nightSelected && candidates.find(option => option.optionId === selectedOption?.optionId);
                const shown = chosen || preferred;
                const restored = number === 2 && shown ? restoredVisits(currentHoursOption, shown, labels) : [];
                const label = !shown ? (!newIds.length ? 'Choose places' : planner.checking ? 'Checking' : card.state === 'unverified' ? 'Unverified' : 'Unavailable')
                  : shown.legacyRetiming ? 'Saved visit time change'
                    : shown.status !== 'provisional' && shown.timeChanges.length ? 'Possible with time change' : status(shown);
                return (
                  <section key={kind} className="sa-card sa-option" aria-label={`Option ${number} · ${title}`}
                    data-active={Boolean(chosen)} data-level={number === 1 && card.state === 'available' ? 'ok' : 'warn'}>
                    <div className="sa-option-head">
                      <label className="sa-line">
                        <input type="radio" name="route" checked={Boolean(chosen)} disabled={!preferred || editor.pending || blocked}
                          onChange={() => preferred && selectRoute(preferred.optionId)} />
                        <span className="sa-option-number">Option {number}</span>
                        <strong>{title}</strong>
                      </label>
                      <span className="sa-option-state">{shown && shown.status !== 'provisional' &&
                        shown.optionId === selectedPreview?.recommendedOptionId ? (planner.showingAdvice ? 'AI recommended · ' : 'Recommended · ') : ''}{label}</span>
                      {shown && shown.status !== 'provisional' && selectedPreview && (
                        <Button type="button" variant="outline" size="sm" className="sa-option-map"
                          aria-label={`Show Map for Option ${number}`} disabled={!canInspect}
                          onClick={event => setRouteMapRequest({
                            kind: 'option', title: 'Option ' + number + ' · ' + title, optionId: shown.optionId,
                            proof: { draftId: selectedPreview.draftId, previewId: selectedPreview.previewId,
                              version: selectedPreview.version, stateHash: selectedPreview.stateHash },
                            included: shown.included, initialRoute: visible, trigger: event.currentTarget,
                          })}>
                          <MapIcon size={16} /> Show Map
                        </Button>
                      )}
                    </div>
                    {!shown ? (newIds.length > 0 && (
                      <p>{planner.checking ? 'Checking travel and opening hours…' :
                        card.reason ?? (number === 1 ? 'No verified route fits within the saved hours.' : 'No different timing has been verified.')}</p>
                    )) : (
                      <>
                        <div className="sa-route-metrics">
                          <span>{shown.included.length} of {shown.included.length + shown.omitted.length} requests</span>
                          <span>Local {shown.days.reduce((sum, day) => sum + day.roadKm, 0).toFixed(2)} km</span>
                          <span>Drive {duration(shown.days.reduce((sum, day) => sum + day.roadMinutes, 0))}</span>
                          <span>Visit {duration(shown.days.reduce((sum, day) => sum + visitTime(day), 0))}</span>
                        </div>
                        {restored.length > 0 && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900">
                          <strong>Restored from Option 1:</strong> {restored.join(', ')}
                        </p>}
                        {number === 2 && shown.timeChanges.length > 0 && currentHoursOption &&
                          (currentHoursOption.removed.length > 0 || currentHoursOption.omitted.length > 0) &&
                          restored.length === 0 && <p>This timing change brings back none of the visits left out of Option 1.</p>}
                        <Changes option={shown} labels={labels} omissionAction={(venueId, reason, place) =>
                          selectedPreview?.reasons.some(item => item.venueId === venueId) ? null : detourButton(venueId, reason, place)} />
                        <Gallery option={shown} labels={labels} />
                        {candidates.length > 1 && (
                          <label className="sa-line">
                            Other routes for this option
                            <select disabled={blocked || editor.pending} value={shown.optionId} onChange={event => selectRoute(event.target.value)}>
                              {candidates.map((candidate, i) => (
                                <option key={candidate.optionId} value={candidate.optionId}>
                                  Route {i + 1} · {candidate.included.length} included · {candidate.legacyRetiming ? 'Saved visit time change' : status(candidate)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        {Boolean(chosen) && shown.status !== 'provisional' && shown.omitted.length > 0 && shown.removed.length === 0 && (
                          <Button variant="outline" disabled={blocked || editor.pending}
                            onClick={() => editor.edit(shown.omitted.map(venueId => ({ type: 'remove', venueId })))}>
                            Check these requests as a smaller group
                          </Button>
                        )}
                        {Boolean(chosen) && shown.timeChanges.some(t => t.required.length) && (
                          <Button variant="outline" disabled={blocked || editor.pending} onClick={() => editor.edit(shown.timeChanges.flatMap(t => [
                            { type: 'hours' as const, routeId: t.routeId, start: null, cutoff: null },
                            ...t.required.map(boundary => ({ type: 'decline' as const, routeId: t.routeId, boundary, declined: true })),
                          ]))}>
                            Keep normal hours
                          </Button>
                        )}
                      </>
                    )}
                    {number === 2 && shown && shown.timeChanges.length > 0 && shown.status !== 'provisional' && (
                      <Button className="sa-primary" disabled={!canInspect || reviewing} onClick={() => {
                        selectRoute(shown.optionId);
                        void inspect(shown);
                      }}>Apply New Timing</Button>
                    )}
                    {number === 2 && (!shown || shown.status === 'provisional') && open.manualEditing && timingAllowed && (
                      <Button variant="outline" disabled={blocked || editor.pending} onClick={editOptions}>Change Timing</Button>
                    )}
                  </section>
                );
              })}
              <NightChoice
                key={nightKey ?? 'no-draft'}
                plan={plan}
                route={route}
                proof={nightProof || undefined}
                selected={nightSelected}
                select={() => {
                  reviewRead.current?.abort();
                  setReviewing(false);
                  setNightSelection(nightKey);
                }}
                checkRef={nightCheck}
                onResult={result => {
                  if (nightKey) setNightResult({ key: nightKey, result });
                }}
                review={offer => {
                  setMapInitially(false);
                  setNight(offer);
                }}
                labels={labels}
              />

            </main>
            <aside className="sa-right" aria-label="Route feasibility and changes">
              <Evidence
                option={selectedOption}
                extraNight={extraNight}
                preview={selectedPreview}
                checking={planner.checking}
                saved={current}
              />
              <section className="sa-card sa-actions">
                <h3>Need a change?</h3>
                {open.manualEditing && (
                  <Button variant="outline" disabled={!timingAllowed || blocked || editor.pending} onClick={editOptions}>
                    <Clock3 size={19} /><span>Change Start Time<small>{dateLabel(current?.date)}</small></span><ChevronRight size={16} />
                  </Button>
                )}
                <Button variant="outline" disabled={!nightProof} onClick={() => nightCheck.current?.click()}>
                  <BedDouble size={19} /><span>Add 1 Night<small>Spread visits across 2 days</small></span><ChevronRight size={16} />
                </Button>
                {manual && editor.draft?.declined.map((d) => (
                  <Button
                    key={d.routeId + d.boundary}
                    variant="outline"
                    onClick={() => editor.edit([{ type: 'decline', ...d, declined: false }])}
                  >
                    Allow{' '}
                    {d.boundary === 'EARLY_START'
                      ? 'early start'
                      : d.boundary === 'LATE_START'
                        ? 'later departure'
                        : 'later return'}{' '}
                    · {dateLabel(days.find((s) => s.routeId === d.routeId)?.date)}
                  </Button>
                ))}
                {editor.draft && (
                  <label className="block text-sm">
                    Route preference
                    <select
                      className="ml-2 rounded border p-1"
                      disabled={blocked || editor.pending}
                      value={editor.draft?.preference ?? 'neutral'}
                      onChange={(event) => {
                        const value = event.target.value as ElasticPreference;
                        if (ELASTIC_PREFERENCES.includes(value)) editor.edit([{ type: 'preference', value }]);
                      }}
                    >
                      <option value="neutral">No preference</option>
                      <option value="earlier-return">Earlier return</option>
                      <option value="avoid-early">Avoid early departure</option>
                      <option value="less-waiting">Less waiting</option>
                      <option value="less-driving">Less driving</option>
                    </select>
                  </label>
                )}
                <Button
                  variant="outline"
                disabled={!selectedPreview || editor.pending || blocked}
                  onClick={() => {
                    planner.compare();
                    setTab('Options');
                  }}
                >
                  <Sparkles size={19} /><span>Re-Optimize Plan<small>Compare routes using your preference</small></span><ChevronRight size={16} />
                </Button>
                {planner.recommendation && !planner.showingAdvice && (
                  <Button variant="outline" onClick={() => {
                    setNightSelection(undefined);
                    planner.showAdvice(true);
                  }}>
                    View AI recommendation
                  </Button>
                )}
              </section>
              <Tip option={selectedOption} />
              {workflow.elasticUsage && (
                <details onToggle={(e) => setUsage(e.currentTarget.open)}>
                  <summary>Staff diagnostics</summary>
                  {open.aiCapability && (
                    <p>Advice mode {open.aiCapability.mode} · {open.aiCapability.usable
                      ? 'Provider configured. Check recorded attempts and adoption below.'
                      : ({ disabled: 'disabled', missing_key: 'no credential configured', unknown_rate: 'model rate is unavailable',
                        budget_off: 'the configured allowance is disabled' }[open.aiCapability.reason ?? ''] ?? 'provider unavailable')}</p>
                  )}
                  {usage && <ElasticQuoteUsage plan={plan} route={route} close={() => setUsage(false)} />}
                </details>
              )}
            </aside>
          </div>
        )}
        {reviewError && <p role="alert">{reviewError}</p>}
        <footer className="sa-foot">
          <strong aria-live="polite">
            {editor.pending
              ? 'Saving requests…'
              : nightSelected
                ? 'Option 3 · Add 1 Night'
                : selectedOption && active >= 0
                ? 'Option ' +
                  (active + 1) +
                  ' · ' +
                  selectedOption.days.reduce((n, d) => n + visits(d).length, 0) +
                  ' places · ' +
                  selectedOption.included.length +
                  ' of ' +
                  (selectedOption.included.length + selectedOption.omitted.length) +
                  ' requested'
                : newIds.length + ' requested'}
          </strong>
          <Button type="button" variant="outline" disabled={editor.pending || editor.discarding || reviewing || picking || workflow.busy}
            onClick={() => showTimelineDay(current ?? { routeId: route, day })}>Back to timeline</Button>
          <Button
            variant="ghost"
            disabled={!canReview && !(nightProof && availableNight?.maps?.length)}
            onClick={() => {
              if (nightProof && availableNight?.maps?.length) { setMapInitially(true); setNight(availableNight); return; }
              void inspect(selectedOption, true);
            }}
          >
            <MapIcon size={16} /> View Full Plan (Timeline &amp; Map)
          </Button>
          <Button
            variant="ghost"
            disabled={!open || editor.pending || editor.discarding || workflow.busy}
            onClick={() => {
              void editor.discard().then((done) => {
                if (done) close();
              });
            }}
          >
            Discard draft
          </Button>
          <Button
            variant="outline"
            disabled={editor.pending || editor.discarding || workflow.busy}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            ref={reviewButton}
            className="sa-primary"
            disabled={!canReview && !(nightProof && availableNight)}
            onClick={() => {
              if (nightProof && availableNight) { setMapInitially(false); setNight(availableNight); return; }
              void inspect();
            }}
          >
            {reviewing ? 'Verifying…' : 'Review Selected Plan'}
          </Button>
        </footer>
      </div>
    </div>
  );
}
