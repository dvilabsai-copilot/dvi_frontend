import { useEffect, useRef, useState } from 'react';
import { Sparkles, X, CalendarDays, PlusCircle, Map as MapIcon, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { StayVenue } from '@/services/smartAdd';
import { Changes, Gallery, Photo } from './SmartPlan';
import { dateLabel, status, visits, type Labels } from '../utils/smartPlanFacts';
import { Evidence, ManualControls, Tip } from './SmartPlanControls';
import { NightChoice, NightReview } from './SmartNight';
import type { NightOffer } from '@/services/elasticSmartAddContract';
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
  ElasticSavedVisit,
} from '@/services/elasticSmartAddContract';
import { ELASTIC_PREFERENCES, type ElasticPreference } from '@/services/elasticSmartAddContract';
import type { SmartWorkflow } from '../hooks/useSmartAdd';
import { ElasticQuoteUsage } from './ElasticQuoteUsage';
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
  const [usage, setUsage] = useState(false);
  const reviewRead = useRef<AbortController>();
  const selectedPreview = planner.preview;
  const selectedOption = planner.option;
  const exact =
    !editor.pending &&
    review?.optionId === selectedOption?.optionId &&
    review?.previewId === selectedPreview?.previewId &&
    review?.stateHash === editor.draft?.stateHash
      ? review
      : undefined;
  useEffect(() => {
    setReview(undefined);
    setReviewError('');
    setReviewing(false);
    return () => reviewRead.current?.abort();
  }, [selectedPreview?.previewId, selectedOption?.optionId]);
  async function inspect() {
    if (!selectedPreview || !selectedOption || selectedOption.status === 'provisional' || reviewing) return;
    const { draftId, version, stateHash, previewId } = selectedPreview;
    const optionId = selectedOption.optionId;
    const controller = new AbortController();
    reviewRead.current?.abort();
    reviewRead.current = controller;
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
  function changeRetiming(visit: ElasticSavedVisit, declined: boolean) {
    setReview(undefined);
    editor.edit([{ type: 'decline-retiming', rowId: visit.rowId, routeId: visit.routeId, declined }]);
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
  const [savingNight, setSavingNight] = useState(false);
  const proof = editor.draft && {
    draftId: editor.draft.id,
    version: editor.draft.version,
    stateHash: editor.draft.stateHash,
  };
  const [tab, setTab] = useState('Places');
  const [manual, setManual] = useState(false);
  const [mapInitially, setMapInitially] = useState(false);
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
  const newIds = selected.filter((id) => !confirmed.includes(id));
  const capacity = (open?.selectionLimit ?? 0) - newIds.length;
  const picks =
    open?.catalogue.filter((v) => v.requestable && !selected.includes(v.id)).slice(0, Math.max(0, capacity)) ?? [];
  const labels: Labels = { names, photos, confirmed, existing: saved.map((c) => c.venueId ?? c.id) };
  const name = (id: number) => names[id] ?? 'Place #' + id;
  const options =
    selectedPreview?.options
      .slice()
      .sort(
        (a, b) =>
          Number(b.optionId === selectedPreview.recommendedOptionId) -
          Number(a.optionId === selectedPreview.recommendedOptionId),
      ) ?? [];
  const canReview =
    !!selectedOption &&
    selectedOption.status !== 'provisional' &&
    !!workflow.commitElastic &&
    !blocked &&
    !reviewing &&
    !editor.pending;
  const active = options.findIndex((o) => o.optionId === selectedOption?.optionId);
  const returnToOptions = (edit = false) => {
    setReview(undefined);
    setManual(edit);
    setTab('Options');
    setReviewError('');
    requestAnimationFrame(() => {
      if (edit) center.current?.scrollTo(0, 0);
      else reviewButton.current?.focus();
    });
  };
  const editOptions = () => {
    setManual(!manual);
    setTab('Options');
    center.current?.scrollTo(0, 0);
  };
  return (
    <div className="sa-work" data-tab={tab}>
      {night && proof && (
        <NightReview
          plan={plan}
          route={route}
          proof={proof}
          offer={night}
          busy={savingNight}
          setBusy={setSavingNight}
          back={() => setNight(undefined)}
        />
      )}
      {exact && (
        <ElasticExactReview
          key={exact.reviewId}
          review={exact}
          busy={workflow.busy}
          labels={labels}
          option={selectedOption}
          error={reviewError}
          mapInitially={mapInitially}
          close={close}
          dismiss={() => returnToOptions()}
          manual={() => returnToOptions(true)}
          confirm={confirm}
          declineRetiming={exact.legacyRetiming ? () => changeRetiming(exact.legacyRetiming!, true) : undefined}
        />
      )}
      <div className="sa-select" hidden={!!exact || !!night}>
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
                  disabled={editor.pending || reviewing}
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
            <aside className="sa-left" aria-label="Hotspot catalogue">
              <div className="sa-tools">
                <strong>
                  {open.counts.remaining} remaining · {open.counts.selectable} available to check
                </strong>
                <p>
                  {newIds.length} of {open.selectionLimit} new places requested
                </p>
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
                  <Button
                    size="sm"
                    className="sa-primary"
                    disabled={blocked || !picks.length || editor.pending}
                    onClick={() => editor.edit(picks.map((v) => ({ type: 'add', venueId: v.id })))}
                  >
                    Check first {picks.length || 'available'} together
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={blocked || !newIds.length}
                    onClick={() => editor.edit(newIds.map((venueId) => ({ type: 'remove', venueId })))}
                  >
                    Clear requests
                  </Button>
                </div>
              </div>
              {open.catalogue.map((item) => (
                <Venue
                  key={item.id}
                  item={item}
                  checked={selected.includes(item.id)}
                  disabled={blocked || (!selected.includes(item.id) && (!item.requestable || capacity <= 0))}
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
                    Next page
                  </Button>
                </div>
              )}
            </aside>
            <main ref={center} className="sa-center">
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
              <section className="sa-band sa-blue">
                <h3>
                  <CalendarDays size={20} /> Existing places in itinerary{' '}
                  <span>
                    {dateLabel(current?.date)} · {current?.controls.length}
                  </span>
                </h3>
                <ul>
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
                  <PlusCircle size={20} /> Requested to add{' '}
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
                        disabled={blocked || !labels.existing.includes(id)}
                      />
                      {name(id)}
                    </label>
                  ))}
                </details>
              )}
              {manual && editor.draft && open.manualEditing && (
                <fieldset disabled={editor.pending || blocked}>
                  <ManualControls draft={editor.draft} labels={labels} days={days} edit={editor.edit} />
                </fieldset>
              )}
              <h3>
                <Sparkles size={19} /> Route combinations {options.length > 0 && '(' + options.length + ')'}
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
              {editor.draft?.declinedRetimings?.map((visit) => {
                const saved = open.beforeDays
                  .find((item) => item.routeId === visit.routeId)
                  ?.controls.find((item) => item.rowId === visit.rowId);
                return (
                  saved && (
                    <div key={visit.rowId} className="flex flex-wrap items-center gap-2 text-sm">
                      <span>Keeping the saved time for {saved.name}.</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={blocked || editor.pending}
                        onClick={() => changeRetiming(visit, false)}
                      >
                        Reconsider changing the time
                      </Button>
                    </div>
                  )
                );
              })}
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
                  {selectedPreview.reasons.filter((r) => r.code !== 'NO_FIT').map((r) => (
                    <p key={r.venueId} className="sa-notice">
                      {name(r.venueId)} · {r.reason}
                    </p>
                  ))}
                  {selectedPreview.reasons.some((r) => r.code === 'NO_FIT') && !selectedPreview.blockers?.length && (
                    <p className="sa-notice">
                      The requested group has no verified route in this scope. Check the opening windows
                      and saved commitments, try a different day, or review a smaller option.
                    </p>
                  )}
                  {options.map((o, i) => (
                    <section
                      className="sa-card sa-option"
                      data-active={i === active}
                      data-level={o.status === 'verified' ? 'ok' : 'warn'}
                      key={o.optionId}
                    >
                      <label className="sa-line">
                        <input
                          type="radio"
                          name="route"
                          checked={i === active}
                          onChange={() => planner.choose(o.optionId)}
                        />
                        <strong>Option {i + 1}</strong>
                        <small>
                          {o.optionId === selectedPreview.recommendedOptionId &&
                            o.status !== 'provisional' &&
                            (planner.showingAdvice ? 'AI recommended · ' : 'Recommended · ')}
                          {status(o)}
                        </small>
                        <span>
                          {o.included.length} of {o.included.length + o.omitted.length} requests
                        </span>
                        {i !== active && <span>Expand</span>}
                      </label>
                      {i !== active && (
                        <p>
                          {o.days
                            .map(
                              (d) =>
                                dateLabel(d.date) +
                                ' · ' +
                                d.roadKm.toFixed(1) +
                                ' km · ' +
                                d.roadMinutes +
                                ' min drive · arrive ' +
                                clock(d.arrival),
                            )
                            .join(' / ')}
                        </p>
                      )}
                      {i === active && <Gallery labels={labels} option={o} />}
                      {i === active && <Changes option={o} labels={labels} />}
                      {i === active && o.status === 'provisional' && o.omitted.length > 0 && o.removed.length === 0 && (
                        <Button variant="outline" disabled={blocked || editor.pending}
                          onClick={() => editor.edit(o.omitted.map((venueId) => ({ type: 'remove', venueId })))}>
                          Check these requests as a smaller group
                        </Button>
                      )}
                      {i === active && o.legacyRetiming && (
                        <Button variant="outline" onClick={() => changeRetiming(o.legacyRetiming!, true)}>
                          Keep saved visit time
                        </Button>
                      )}
                      {i === active && o.timeChanges.some((t) => t.required.length) && (
                        <Button
                          variant="outline"
                          onClick={() =>
                            editor.edit(
                              o.timeChanges.flatMap((t) => [
                                { type: 'hours' as const, routeId: t.routeId, start: null, cutoff: null },
                                ...t.required.map((boundary) => ({
                                  type: 'decline' as const,
                                  routeId: t.routeId,
                                  boundary,
                                  declined: true,
                                })),
                              ]),
                            )
                          }
                        >
                          Keep normal hours
                        </Button>
                      )}
                    </section>
                  ))}
                </>
              )}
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
            <aside className="sa-right">
              <Evidence
                option={selectedOption}
                preview={selectedPreview}
                checking={planner.checking}
                saved={current}
              />
              <section className="sa-card sa-actions">
                <h3>Need a change?</h3>
                {open.manualEditing && (
                  <Button variant="outline" onClick={editOptions}>
                    {manual ? 'Hide manual edits' : 'Change order, day or hours'}
                  </Button>
                )}
                {editor.draft?.declined.map((d) => (
                  <Button
                    key={d.routeId + d.boundary}
                    variant="outline"
                    onClick={() => editor.edit([{ type: 'decline', ...d, declined: false }])}
                  >
                    Reconsider{' '}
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
                  disabled={!selectedPreview || editor.pending}
                  onClick={() => {
                    planner.compare();
                    setTab('Options');
                  }}
                >
                  Re-optimize plan
                </Button>
                {planner.recommendation && (
                  <Button variant="outline" onClick={() => planner.showAdvice(!planner.showingAdvice)}>
                    {planner.showingAdvice ? 'Show DVi rules options' : 'Compare AI recommendation'}
                  </Button>
                )}
                {open.manualEditing && proof && !blocked && !editor.pending && workflow.elasticUsage && (
                  <NightChoice
                    key={proof.stateHash + editor.mode}
                    plan={plan}
                    route={route}
                    proof={proof}
                    review={setNight}
                  />
                )}
              </section>
              <Tip option={selectedOption} />
              {workflow.elasticUsage && (
                <details onToggle={(e) => setUsage(e.currentTarget.open)}>
                  <summary>Staff diagnostics</summary>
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
              : selectedOption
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
            disabled={!canReview}
            onClick={() => {
              setMapInitially(true);
              void inspect();
            }}
          >
            <MapIcon size={16} /> Timeline and map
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
            disabled={!canReview}
            onClick={() => {
              setMapInitially(false);
              void inspect();
            }}
          >
            {reviewing ? 'Verifying…' : 'Review selected plan'}
          </Button>
        </footer>
      </div>
    </div>
  );
}
