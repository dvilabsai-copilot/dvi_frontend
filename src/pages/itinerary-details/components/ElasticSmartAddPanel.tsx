import { useEffect, useRef, useState } from 'react';
import { Sparkles, X, BedDouble, CalendarDays, Clock3, ChevronRight, PlusCircle, Map as MapIcon, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { StayVenue } from '@/services/smartAdd';
import { Changes, Gallery, Photo } from './SmartPlan';
import { comparisonCards, comparisonChoices, dateLabel, duration, restoredVisits, status, visits, visitTime, type Labels } from '../utils/smartPlanFacts';
import { Evidence, ManualControls, Tip, type ExtraNightEvidence } from './SmartPlanControls';
import { NightChoice, NightReview } from './SmartNight';
import type { NightOffer, NightPreview } from '@/services/elasticSmartAddContract';
import './smart-plan.css';
import { useElasticSmartAdd } from '../hooks/useElasticSmartAdd';
import { clock } from '../utils/smartAddTime';
import { SmartAddTimeline } from './SmartAddTimeline';
import { useElasticPreview } from '../hooks/useElasticPreview';
import { ElasticExactReview } from './ElasticExactReview';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type {
  ElasticConfirmInput,
  ElasticReviewResponse,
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
      <input type="checkbox" aria-label={item.name} checked={checked} disabled={disabled} onChange={toggle} />
    </label>
  );
}
export function ElasticSmartAddPanel({
  plan,
  route,
  day,
  close,
  workflow,
}: {
  plan: number;
  route: number;
  day: number;
  close: () => void;
  workflow: SmartWorkflow;
}) {
  const editor = useElasticSmartAdd(plan, route);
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
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState('');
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
    setCombinedReviewWorkspace(true);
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
  const [applyNightImmediately, setApplyNightImmediately] = useState(false);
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
  const [combinedReviewWorkspace, setCombinedReviewWorkspace] = useState(true);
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
  const otherDays = pendingIds.length - newIds.length;
  const capacity = (open?.selectionLimit ?? 0) - pendingIds.length;
  useEffect(() => {
    setPicking(false);
    return () => pickRead.current?.abort();
  }, [proof?.stateHash, editor.mode]);
  async function pick(count: number, search?: string) {
    if (!proof || blocked || editor.pending || pickRead.current) return;
    const { draftId, ...version } = proof;
    const request = new AbortController();
    pickRead.current = request;
    setPicking(true);
    setPickMessage('');
    try {
      const result = await elasticSmartAdd.quickPick(plan, route, draftId, { ...version, count, mode: editor.mode, search }, request.signal);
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

  const catalogue = open ? (
            <aside className="sa-left" aria-label="Hotspot catalogue">
              <div className="sa-tools">
                <strong>
                  {open.counts.remaining} remaining · {open.counts.selectable} available to check
                </strong>
                <p>
                  {newIds.length} of {open.selectionLimit} new places requested
                </p>
                {otherDays > 0 && <p>{otherDays} {otherDays === 1 ? 'request' : 'requests'} for other days</p>}
                <label className="sa-search">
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
                </label>
                <div className="sa-line">
                  {([3, 5] as const).map(count => (
                    <Button size="sm" key={count} variant="outline" className={count === 3 ? 'sa-primary' : undefined}
                      disabled={blocked || !open.counts.selectable || capacity <= 0 || editor.pending || picking}
                      onClick={() => void pick(count)}>Pick {count}</Button>
                  ))}
                  <Button size="sm" variant="outline"
                    disabled={blocked || !open.counts.selectable || capacity <= 0 || editor.pending || picking}
                    onClick={() => void pick(open.selectionLimit, editor.search)}>
                    Select up to {open.selectionLimit}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={blocked || !newIds.length || picking}
                    onClick={() => editor.edit(newIds.map((venueId) => ({ type: 'remove', venueId })))}
                  >
                    Clear
                  </Button>
                </div>
              </div>
              <details className="sa-availability" open={availability} onToggle={e => setAvailability(e.currentTarget.open)}>
                <summary>Opening hours &amp; availability</summary>
                <p>Available to check means a visit can be requested. A route still needs to fit the opening hours, road times and saved commitments.</p>
              </details>
              {(picking || pickMessage) && <p role="status">{picking ? 'Checking groups of places…' : pickMessage}</p>}
              {open.catalogue.map(item => (
                <Venue
                  key={item.id}
                  item={item}
                  checked={newIds.includes(item.id) || confirmed.includes(item.id)}
                  disabled={blocked || picking || (selected.includes(item.id) && !newIds.includes(item.id)) ||
                    (!selected.includes(item.id) && (!item.requestable || capacity <= 0))}
                  toggle={() => editor.toggle(item.id)}
                />
              ))}
              {!open.catalogue.length && <p>No places found.</p>}
              {open.paging.total > open.paging.limit && (
                <div className="sa-line">
                  <Button
                    variant="outline"
                    disabled={!editor.offset || blocked || editor.pending}
                    onClick={() => editor.setOffset(Math.max(0, editor.offset - open.paging.limit))}
                  >
                    Previous page
                  </Button>
                  <Button
                    variant="outline"
                    disabled={blocked || editor.pending || editor.offset + open.paging.limit >= open.paging.total}
                    onClick={() => editor.setOffset(editor.offset + open.paging.limit)}
                  >
                    Add More Places
                  </Button>
                </div>
              )}
            </aside>
  ) : null;

  return (
    <div className="sa-work" data-tab={tab}>
      {routeMapRequest && <ElasticRouteMapDialog plan={plan} route={route} request={routeMapRequest}
        dismiss={() => setRouteMapRequest(undefined)} />}
      {night && proof && (
        <NightReview
          plan={plan}
          route={route}
          proof={proof}
          offer={night}
          quote={workflow.quote}
          applyImmediately={applyNightImmediately}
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
        <section className="sa-combined">
          <header className="sa-head">
            <Sparkles />
            <div>
              <DialogTitle>Review Selected Plan</DialogTitle>
              <DialogDescription>
                Select hotspots and review the timeline and map.
              </DialogDescription>
            </div>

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

          <div className="sa-combined-body">
            {catalogue ?? (
              <aside className="sa-left">
                <p role="status">Loading hotspots...</p>
              </aside>
            )}

            <div className="sa-combined-main">
              {exact ? (
                <ElasticExactReview
                  onOptimizeRoute={!blocked && !editor.pending && !reviewing && !planner.checking && !previewExpired ? () => {
                    reviewRead.current?.abort();
                    setReview(undefined);
                    setReviewError('');
                    setReviewing(false);
                    planner.compare();
                  } : undefined}
                  onTimelineActions={actions => { reviewRead.current?.abort(); setReview(undefined); editor.edit(actions); }}
                  timingEditor={(routeId) => {
                    const day = days.find(d => d.routeId === routeId);

                    if (
                      !open?.manualEditing ||
                      !editor.draft ||
                      !day?.bounds ||
                      day.protectedBy.length
                    ) return null;

                    return (
                      <fieldset disabled={
                        blocked || editor.pending || reviewing || workflow.busy
                      }>
                        <ManualControls
                          draft={editor.draft}
                          days={[day]}
                          labels={labels}
                          hoursOnly
                          edit={actions => {
                            reviewRead.current?.abort();
                            setReview(undefined);
                            editor.edit(actions);
                          }}
                        />
                      </fieldset>
                    );
                  }}
                  embedded
                  key={exact.reviewId}
                  review={exact}
                  busy={workflow.busy}
                  labels={labels}
                  option={selectedOption}
                  error={reviewError}
                  mapInitially={true}
                  close={close}
                  dismiss={() => returnToOptions()}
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

                    {(editor.loading || editor.pending ||
                      planner.checking || reviewing) && (
                      <p role="status" className="sa-notice">
                        Checking the latest itinerary and route...
                      </p>
                    )}

                    {planner.error && (
                      <p role="alert">
                        {planner.error}
                        <Button variant="link" onClick={planner.retry}>
                          Retry
                        </Button>
                      </p>
                    )}

                    {reviewError && (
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

                    <div className="sa-card">
                      <h3>Saved Itinerary Timeline</h3>
                    {selectedPreview?.blockers?.map((blocker, i) => <p role="alert" key={i}>{blocker.reason}</p>)}
                {Boolean(editor.draft?.timeline?.length) && (
                  <div className="sa-notice" role="status">
                    The edited timings require a new verified route.
                    <Button variant="outline" disabled={editor.pending || blocked}
                      onClick={() => editor.edit([{ type: 'timeline-clear', routeId: null }])}>
                      Reset timeline edits
                    </Button>
                  </div>
                )}

                      <p className="text-sm">
                        {newIds.length
                          ? 'The saved itinerary remains visible until the new route is verified.'
                          : 'Select hotspots to generate an updated timeline and map.'}
                      </p>

                      {current && (
                        <SmartAddTimeline
                          key={current.routeId}
                          dayNumber={current.day}
                          before={current}
                          review={null}
                          reload={editor.reload}
                          mapShown={true}
                          savedMap={open?.manualEditing
                            ? { plan, route: current.routeId }
                            : undefined}
                        />
                      )}
                    </div>

                    {selectedPreview && !canReview &&
                      !reviewing && !editor.pending && (
                      <p className="sa-notice">
                        Open the route options if no verified
                        route is available.
                      </p>
                    )}
                  </div>

                  <footer className="sa-foot">
                    <Button
                      variant="outline"
                      onClick={() => returnToOptions()}
                      disabled={workflow.busy}
                    >
                      Back to options
                    </Button>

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
                  </footer>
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
              {open.warnings.map((w) => (
                <p className="sa-notice" key={w}>
                  {w}
                </p>
              ))}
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
                  <Button variant="link" onClick={planner.retry}>
                    Retry
                  </Button>
                </p>
              )}
              {previewExpired && (
                <p role="status" className="sa-notice">
                  This comparison expired. <Button variant="link" onClick={planner.retry}>Check the latest routes</Button>
                </p>
              )}
              {selectedPreview && (
                <>
                  {selectedPreview.coverage !== 'complete' && (
                    <p className="sa-notice">
                      {selectedPreview.coverage === 'limited'
                        ? 'Search incomplete. Other routes may fit.'
                        : 'Some road or venue evidence is missing.'}
                      <Button variant="link" onClick={planner.retry}>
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
                review={(offer, apply) => {
                  setApplyNightImmediately(Boolean(apply));
                  setMapInitially(false);
                  setNight(offer);
                }}
                labels={labels}
              />
              {current && (
                <details open={!selected.length && !selectedOption}>
                  <summary>Saved Day {current.day} · Timeline and map</summary>
                  <SmartAddTimeline
                    savedMap={open.manualEditing ? { plan, route: current.routeId } : undefined}
                    key={current.routeId}
                    dayNumber={current.day}
                    before={current}
                    review={null}
                    reload={editor.reload}
                  />
                </details>
              )}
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
          <Button
            variant="ghost"
            disabled={!canReview && !(nightProof && availableNight?.maps?.length)}
            onClick={() => {
              if (nightProof && availableNight?.maps?.length) { setApplyNightImmediately(false); setMapInitially(true); setNight(availableNight); return; }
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
              if (nightProof && availableNight) { setApplyNightImmediately(false); setMapInitially(false); setNight(availableNight); return; }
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
