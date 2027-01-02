import { createPortal } from 'react-dom';
import { Component, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CalendarDays, MapPin, Sparkles } from 'lucide-react';
import { Changes, Margin, Photo, Timeline, type TimelineEditRequest } from './SmartPlan';
import {
  dateLabel,
  duration,
  source,
  visits,
  type Labels,
  type PlanOption,
} from '../utils/smartPlanFacts';

export class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">The map could not load. The timeline is still available.</p>
    ) : (
      this.props.children
    );
  }
}
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type {
  ElasticApproval,
  ElasticConfirmInput,
  ElasticReviewResponse,
  ElasticAction,
} from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';
import { ProposedRouteMap } from './ProposedRouteMap';
import { routeMap } from '../utils/elasticRouteMap';

function approvalLabel(approval: ElasticApproval, review: ElasticReviewResponse, option?: PlanOption, labels?: Labels) {
  switch (approval.type) {
    case 'TIMELINE': return 'Approve the edited timeline for Day ' + review.days.find(day => day.routeId === approval.routeId)?.day;
    case 'EARLY_START':
    case 'LATE_START':
      return (
        'Approve Day ' +
        review.days.find((day) => day.routeId === approval.routeId)?.day +
        ' departure at ' +
        clock(approval.value)
      );
    case 'LATE_RETURN':
      return (
        'Approve Day ' +
        review.days.find((day) => day.routeId === approval.routeId)?.day +
        ' cutoff at ' +
        clock(approval.value)
      );
    case 'RETIME_LEGACY': {
      const move = review.legacyRetimings?.find(item => item.rowId === approval.rowId && item.routeId === approval.routeId) ?? review.legacyRetiming;
      return move
        ? 'Approve moving ' +
            move.name +
            ' from ' +
            clock(move.oldStart) +
            '–' +
            clock(move.oldEnd) +
            ' to ' +
            clock(move.start) +
            '–' +
            clock(move.end)
        : 'Approve changing the saved visit time';
    }
    case 'MOVE':
      return (
        'Approve moving ' +
        (labels?.names[option?.moves.find(move => move.rowId === approval.rowId)?.venueId ?? 0] ?? 'saved visit #' + approval.rowId) +
        ' to Day ' +
        review.days.find((day) => day.routeId === approval.toRouteId)?.day
      );
    case 'REMOVE': {
      const removal = option?.removed.find(visit => visit.rowId === approval.rowId);
      return 'Approve removing ' + (removal?.name ?? labels?.names[removal?.venueId ?? 0] ?? 'saved visit #' + approval.rowId);
    }
    case 'OMIT':
      return 'Approve leaving out ' +
        (review.omissionReasons?.find(entry => entry.venueId === approval.venueId)?.name ?? 'hotspot #' + approval.venueId);
    case 'PRICE':
      return 'Approve the reviewed charge changes';
  }
}

const money = (value: number) => value.toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

export function DayRouteSummary({day, count, km, driving, verified, detail, note}: {day: {day:number; date?:string; pickup?:string; destination?:string}; count:number; km:number|null; driving:number|null; verified:boolean; detail?:string; note?:string}) { return (
            <div className="rounded-xl border bg-white p-3 space-y-3" aria-label="Selected day route summary">
              <div className="flex flex-wrap items-center gap-2">
                <CalendarDays className="h-5 w-5 text-violet-700" />
                <strong>Day {day.day}{dateLabel(day.date) ? ' · ' + dateLabel(day.date) : ''}</strong>
                <div className="ml-auto flex flex-wrap gap-2">
                  {verified ? <><small className="rounded-full bg-green-100 px-2 py-1 text-green-800">Roads checked</small><small className="rounded-full bg-green-100 px-2 py-1 text-green-800">Arrival checked</small></> : <small className="rounded-full bg-amber-100 px-2 py-1 text-amber-900">Saved · verification pending</small>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                <MapPin className="h-5 w-5 shrink-0 text-violet-700" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-500">Starting location</div>
                  <strong className="break-words">{day.pickup ?? 'Pickup not available'}</strong>
                </div>
                <span aria-hidden="true" className="text-xl text-violet-700">→</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-500">Ending location</div>
                  <strong className="break-words">{day.destination ?? 'Destination not available'}</strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t pt-2 text-sm">
                <span>{count} hotspots · {km == null ? "—" : km.toFixed(2)} km · {driving == null ? "—" : duration(driving)} driving</span>
                <small className="text-slate-500">{detail}</small>
                <small className="text-slate-500">{note}</small>
              </div>
            </div>
); }

export function ElasticExactReview({
  removableRequestIds = [],
  onRemoveRequest,
  savedDays,
  review,
  confirm,
  dismiss,
  busy: parentBusy,
  manual,
  labels,
  option,
  error: parentError,
  onOptimizeRoute,
  onTimelineActions,
  timingEditor,
  onDiscardDraft,
  actionHost,
  timelineActionHost,
  selectedHotelName,
  embedded = false,
  activeRouteId,
  close,
}: {
  removableRequestIds?: number[];
  onRemoveRequest?: (id: number) => void;
  savedDays?: import('@/services/smartAdd').StayDay[];
  manual?: () => void;
  labels?: Labels;
  option?: PlanOption;
  error?: string;
  mapInitially?: boolean;
  onOptimizeRoute?: () => void;
  onTimelineActions?: (actions: ElasticAction[]) => void;
  timingEditor?: (routeId: number) => ReactNode;
  onDiscardDraft?: () => void;
  actionHost?: HTMLElement | null;
  timelineActionHost?: HTMLElement | null;
  selectedHotelName?: string;
  embedded?: boolean;
  activeRouteId?: number;
  close?: () => void;
  review: ElasticReviewResponse;
  confirm: (input: ElasticConfirmInput) => Promise<void>;
  dismiss: () => void;
  busy: boolean;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const submissionLock = useRef(false);
  const busy = parentBusy || submitting;
  const error = parentError || submitError;
  const [expired, setExpired] = useState(Date.parse(review.expiresAt) <= Date.now());
  const [index, setIndex] = useState(0);
  const [lineEdit, setLineEdit] = useState<TimelineEditRequest>();
  const [lineValue, setLineValue] = useState('');
  const [showDayTiming, setShowDayTiming] = useState(false);
  const [mapId, setMapId] = useState<number | undefined>();
  const [approvalOpen, setApprovalOpen] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const mapTrigger = useRef<HTMLButtonElement>(null);
  const applyTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!embedded) title.current?.focus();
  }, []);
  const mutation = useRef<{ key: string; id: string }>();
  useEffect(() => {
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(review.expiresAt) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [review.expiresAt]);
  const submit = async () => {
    if (submissionLock.current || busy || expired || Date.parse(review.expiresAt) <= Date.now()) return;
    submissionLock.current = true;
    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const key = JSON.stringify([review.reviewId, review.version, review.fingerprint]);
      if (mutation.current?.key !== key) mutation.current = { key, id: crypto.randomUUID() };
      await confirm({
        confirmed: true,
        version: review.version,
        fingerprint: review.fingerprint,
        mutationId: mutation.current.id,
        approvals: [...review.required],
      });
    } catch (failure) {
      setSubmitError(failure instanceof Error ? failure.message : 'Unable to save the plan. Please retry.');
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };
  const day = activeRouteId == null ? review.days[index] : review.days.find(d => d.routeId === activeRouteId);
  useEffect(() => { setLineEdit(undefined); }, [day?.routeId]);
  const canEditLine = (Boolean(day?.timelineEditable && onTimelineActions && !busy)) && !expired;
  function openLineEdit(request: TimelineEditRequest) {
    setLineEdit(request);
    setLineValue(request.minutes ? String(request.value) : clock(request.value));
  }
  function commitLineEdit() {
    if (!lineEdit || !canEditLine || !day || !lineValue.trim()) return;
    const value = lineEdit.minutes ? Number(lineValue) :
      /^([01]\d|2[0-3]):[0-5]\d$/.test(lineValue)
        ? Number(lineValue.slice(0, 2)) * 60 + Number(lineValue.slice(3)) - (lineEdit.offset ?? 0)
        : NaN;
    if (!Number.isSafeInteger(value) || value < 0 || value >= 1440 ||
      (lineEdit.field === 'visit-duration' && value < 1)) return;
    onTimelineActions?.([{ type: 'timeline', routeId: day.routeId, ref: lineEdit.ref, field: lineEdit.field, value }]);
    setLineEdit(undefined);
  }
  const timingControl = day
    ? timingEditor?.(day.routeId)
    : undefined;
  const map = day && routeMap(day, review.maps?.find(candidate => candidate.routeId === day.routeId)?.legs);

  const places = labels ?? { existing: [], confirmed: [], names: {}, photos: {} };
  const total = review.days.reduce((n, d) => n + visits(d).length, 0);
  return (
    <section
      className={embedded ? "sa-review sa-review-embedded" : "sa-review"}
      aria-label="Exact route review"
    >
      {!embedded && <header className="sa-head">
        <Sparkles />
        <div>
          <DialogTitle tabIndex={-1} ref={title}>
            Review Selected Plan
          </DialogTitle>
          <DialogDescription>Check the schedule and charges before applying this plan.</DialogDescription>
        </div>
        <strong className="sa-pill">{review.required.length ? 'Approval required' : 'Route verified'}</strong>
        {close && (
          <Button variant="ghost" disabled={busy} aria-label="Close" onClick={close}>
            ✕
          </Button>
        )}
      </header>}
      <div className="sa-scroll">
        {day && (
          <>
            {!timelineActionHost && <DayRouteSummary day={{...day, destination: day.stops.find(stop => stop.kind === 'end')?.name ?? day.destination}} count={visits(day).length} km={day.roadKm} driving={day.roadMinutes} verified detail={`${total} places across ${review.days.length} reviewed ${review.days.length === 1 ? 'day' : 'days'}`} note={option?.legacyRetiming ? 'Saved visit rescheduled' : option?.timeChanges.length ? 'Adjusted hours' : option?.omitted.length ? 'Partial plan' : 'Selected route'}/>}
            {activeRouteId == null && review.days.length > 1 && (
              <nav className="sa-line">
                {review.days.map((d, i) => (
                  <Button
                    key={d.routeId}
                    variant={i === index ? 'default' : 'outline'}
                    onClick={() => setIndex(i)}
                  >
                    Day {d.day} · {dateLabel(d.date)}
                  </Button>
                ))}
              </nav>
            )}
            <div className="sa-split" style={embedded ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}>
              {!embedded && <section className="sa-card">
                <h3>Selected Places · {visits(day).length}</h3>
                {[false, true].map((isNew) => {
                  const list = visits(day).filter(
                    (s) => (source(s.venueId ?? s.id!, places, option) === 'New') === isNew,
                  );
                  return (
                    list.length > 0 && (
                      <section key={String(isNew)}>
                        <h4 className={isNew ? 'sa-purple' : 'sa-blue'}>
                          {isNew ? 'Requested to add' : 'Existing in itinerary'} · {list.length}
                        </h4>
                        {list.map((s) => {
                          const id = s.venueId ?? s.id!;
                          return (
                            <div className="sa-item" key={id}>
                              <Photo image={places.photos[s.id!] ?? places.photos[id]} />
                              <div>
                                <strong>
                                  {visits(day).indexOf(s) + 1}. {s.name}
                                </strong>
                                <p>{duration(s.end - s.start)}</p>
                              </div>
                              <small className={isNew ? 'sa-purple' : 'sa-blue'}>
                                {source(id, places, option)}
                              </small>
                            </div>
                          );
                        })}
                      </section>
                    )
                  );
                })}
              </section>}
              <section className="sa-card sa-final-timeline">
                <div className="sa-line sa-final-timeline-heading">
                  <h3>Finalized Timeline</h3>
                  {selectedHotelName && <strong className="sa-day-hotel" aria-label="Selected day hotel">{selectedHotelName}</strong>}
                  {timelineActionHost ? createPortal(<>
                    {onOptimizeRoute && (
                    <Button type="button" className="ml-auto shrink-0" variant="outline"
                      disabled={busy || expired} onClick={onOptimizeRoute}>
                      <Sparkles size={16} /> Optimize Route
                    </Button>
                  )}
                  {map && (
                    <Button ref={mapTrigger} type="button" className={onOptimizeRoute ? "shrink-0" : "ml-auto shrink-0"} variant="outline"
                    aria-haspopup="dialog" aria-expanded={mapId === day.routeId}
                    onClick={() => setMapId(day.routeId)}>
                    Show map for Day {day.day}
                  </Button>
                  )}
                    {canEditLine && <><Button variant="outline" size="sm" disabled={!!day.lunchRequired && !!day.lunch}
                      title={day.lunchRequired ? 'This route requires a protected lunch break' : undefined}
                      onClick={() => onTimelineActions?.([{ type: 'timeline', routeId: day.routeId,
                        ref: 'lunch', field: 'lunch', value: day.lunch ? 0 : 1 }])}>
                      {day.lunch ? 'Remove lunch break' : 'Add lunch break'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onTimelineActions?.([{ type: 'timeline-clear', routeId: day.routeId }])}>
                      Reset timeline edits
                    </Button></>}
                  </>, timelineActionHost) : <>{onOptimizeRoute && (
                    <Button type="button" className="ml-auto shrink-0" variant="outline"
                      disabled={busy || expired} onClick={onOptimizeRoute}>
                      <Sparkles size={16} /> Optimize Route
                    </Button>
                  )}
                  {map && (
                    <Button ref={mapTrigger} type="button" className={onOptimizeRoute ? "shrink-0" : "ml-auto shrink-0"} variant="outline"
                    aria-haspopup="dialog" aria-expanded={mapId === day.routeId}
                    onClick={() => setMapId(day.routeId)}>
                    Show map for Day {day.day}
                  </Button>
                  )}</>}
                </div>

                {canEditLine && (!timelineActionHost || day.lunchRequired) && (
                  <div className="sa-line mt-2 mb-2">
                    {!timelineActionHost && <><Button variant="outline" size="sm" disabled={!!day.lunchRequired && !!day.lunch}
                      title={day.lunchRequired ? 'This route requires a protected lunch break' : undefined}
                      onClick={() => onTimelineActions?.([{ type: 'timeline', routeId: day.routeId,
                        ref: 'lunch', field: 'lunch', value: day.lunch ? 0 : 1 }])}>
                      {day.lunch ? 'Remove lunch break' : 'Add lunch break'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onTimelineActions?.([{ type: 'timeline-clear', routeId: day.routeId }])}>
                      Reset timeline edits
                    </Button></>}
                    {day.lunchRequired && <small>Lunch required for this route</small>}
                  </div>
                )}
                {lineEdit && canEditLine && (
                  <form className="sa-card my-2" onSubmit={event => { event.preventDefault(); commitLineEdit(); }}>
                    <label className="sa-line">
                      {lineEdit.label}
                      <input type={lineEdit.minutes ? 'number' : 'time'} required
                        min={lineEdit.minutes ? 0 : undefined} max={lineEdit.minutes ? 720 : undefined}
                        value={lineValue} onChange={event => setLineValue(event.target.value)} autoFocus />
                    </label>
                    <small>Measured drive time and protected travel buffers are preserved. The route will be checked again.</small>
                    <div className="sa-line">
                      <Button type="submit">Recalculate timeline</Button>
                      <Button type="button" variant="outline" onClick={() => setLineEdit(undefined)}>Cancel</Button>
                    </div>
                  </form>
                )}
                <Timeline
                  removals={option?.removed.filter(r => review.required.some(a => a.type === 'REMOVE' && a.rowId === r.rowId))}
                  removalNames={labels?.names}
                  savedDay={savedDays?.find(d => d.routeId === day.routeId)}
                  removableIds={removableRequestIds}
                  onRemoveRequest={!busy && !expired ? onRemoveRequest : undefined} day={day} newlyAddedIds={option?.included.filter(id => !labels?.existing.includes(id))}
                  onEditDeparture={timingControl && !busy && !expired
                    ? () => setShowDayTiming(value => !value)
                    : undefined}
                 onTimelineEdit={canEditLine ? openLineEdit : undefined}
                  onTimingActions={canEditLine && !expired ? onTimelineActions : undefined}
                  departureEditor={canEditLine && !expired ? timingControl : undefined} />

                {showDayTiming && timingControl && (
                  <div className="mt-3 rounded-lg border bg-white p-3">
                    {timingControl}
                  </div>
                )}
                <Margin day={day} />
                {!map && <p>Map unavailable for this day.</p>}

              </section>
            </div>
          </>
        )}

      </div>

      {day && map && mapId === day.routeId && (
        <Dialog open onOpenChange={open => { if (!open) setMapId(undefined); }}>
          <DialogContent hideClose data-smart-add-fullscreen-map
            overlayClassName="z-[1110] bg-black/55"
            className="z-[1111] flex h-[94dvh] w-[96vw] max-w-none flex-col gap-3 overflow-hidden rounded-xl p-4 sm:p-5"
            onCloseAutoFocus={event => { if (mapTrigger.current?.isConnected) { event.preventDefault(); mapTrigger.current.focus({ preventScroll: true }); } }}>
            <div className="flex shrink-0 items-center justify-between gap-3 border-b pb-3">
              <div>
                <DialogTitle>Route map · Day {day.day}</DialogTitle>
                <DialogDescription>{dateLabel(day.date)} · {day.roadKm.toFixed(2)} km</DialogDescription>
              </div>
              <Button type="button" variant="outline" onClick={() => setMapId(undefined)}>Close map ✕</Button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto overscroll-contain" aria-label="Full route map">
              <MapBoundary key={mapId}>
                <ProposedRouteMap
                  stops={map.stops}
                  roads={map.legs}
                  clock={clock}
                  onRetry={() => { setMapId(undefined); dismiss(); }}
                  mapId={'elastic-review-fullscreen-' + day.routeId}
                />
              </MapBoundary>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {approvalOpen && (
        <Dialog open onOpenChange={open => { if (!open && !busy) setApprovalOpen(false); }}>
          <DialogContent hideClose data-smart-add-approval-dialog
            overlayClassName="z-[1110] bg-black/45"
            className="z-[1111] flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl flex-col gap-3 rounded-xl p-5"
            onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
            onPointerDownOutside={event => { if (busy) event.preventDefault(); }}
            onCloseAutoFocus={event => { if (applyTrigger.current?.isConnected) { event.preventDefault(); applyTrigger.current.focus({ preventScroll: true }); } }}>
            <DialogTitle>Confirm plan changes</DialogTitle>
            <DialogDescription>Review the changes below. Confirm and apply approves all displayed changes.</DialogDescription>
            <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain text-sm">


          {review.days.map((d) => (
            <p key={d.routeId}>
              Day {d.day} · Arrival {d.previousArrival != null && clock(d.previousArrival) + ' → '}
              {clock(d.arrival)}
              {d.previousKm != null &&
                ' · ' + d.previousKm.toFixed(2) + ' → ' + d.roadKm.toFixed(2) + ' km'} · {duration(d.waiting)}{' '}
              waiting
            </p>
          ))}
          {option && <Changes option={{
            ...option, days: review.days, legacyRetiming: review.legacyRetiming, legacyRetimings: review.legacyRetimings,
            omissionReasons: review.omissionReasons ?? option.omissionReasons,
          }} labels={places} />}
          {review.price && (
            <p className="text-sm">
              Entry {money(review.price.entryBefore)} → {money(review.price.entryAfter)} · Parking{' '}
              {money(review.price.parkingBefore)} → {money(review.price.parkingAfter)}
              {review.price.vehicleBefore !== undefined &&
                review.price.vehicleAfter !== undefined &&
                (review.price.vehicleBefore !== 0 || review.price.vehicleAfter !== 0) && (
                  <>
                    <br />
                    Vehicle total (includes parking) {money(review.price.vehicleBefore)} →{' '}
                    {money(review.price.vehicleAfter)}
                  </>
                )}
            </p>
          )}
          {review.required.map((item, index) => {
            if (item.type === 'REMOVE' && option?.removed.some(visit => visit.rowId === item.rowId)) return null;
            if (item.type === 'PRICE' && review.price) return null;
            return <p key={index}>{approvalLabel(item, review, option, labels)?.replace(/^Approve /, 'Review: ')}</p>;
          })}
          {expired && (
            <p role="alert" className="text-sm text-red-800">
              Review expired. Return to the preview to check the current route again.
            </p>
          )}

              {error && <p role="alert" className="text-red-800">{error}</p>}
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setApprovalOpen(false)}>Cancel</Button>
              <Button type="button" disabled={busy || expired || !day}
                className="bg-violet-700 text-white hover:bg-violet-800" onClick={submit}>
                {busy ? 'Saving…' : 'Confirm and apply'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
<div className="sa-review-alerts">
        {expired && <p role="alert">Review expired. Return to the preview to check the current route again.</p>}
        {error && <p role="alert">{error}</p>}
</div>
      {actionHost ? createPortal(<div className={actionHost ? "sa-header-actions" : "sa-foot"}>
        {!actionHost && <Button variant="outline" disabled={busy} onClick={dismiss}>
          AI Route Combinations
        </Button>}
        {onDiscardDraft && <Button type="button" variant="ghost" disabled={busy} onClick={onDiscardDraft}>Discard draft</Button>}
        {manual && (
          <Button variant="outline" disabled={busy} onClick={manual}>
            Edit manually
          </Button>
        )}
        <Button
          ref={applyTrigger}
          type="button"
          className="sa-primary"
          disabled={busy || expired || !day}
          aria-haspopup={review.required.length ? 'dialog' : undefined}
          onClick={() => { if (review.required.length) setApprovalOpen(true); else submit(); }}
        >
          {busy ? 'Saving…' : 'Apply this plan'}
        </Button>
      </div>, actionHost) : <div className={actionHost ? "sa-header-actions" : "sa-foot"}>
        {!actionHost && <Button variant="outline" disabled={busy} onClick={dismiss}>
          AI Route Combinations
        </Button>}
        {onDiscardDraft && <Button type="button" variant="ghost" disabled={busy} onClick={onDiscardDraft}>Discard draft</Button>}
        {manual && (
          <Button variant="outline" disabled={busy} onClick={manual}>
            Edit manually
          </Button>
        )}
        <Button
          ref={applyTrigger}
          type="button"
          className="sa-primary"
          disabled={busy || expired || !day}
          aria-haspopup={review.required.length ? 'dialog' : undefined}
          onClick={() => { if (review.required.length) setApprovalOpen(true); else submit(); }}
        >
          {busy ? 'Saving…' : 'Apply this plan'}
        </Button>
      </div>}
    </section>
  );
}
