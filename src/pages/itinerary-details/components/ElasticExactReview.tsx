import { Component, type ReactNode } from 'react';
import { DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CalendarDays, MapPin, Sparkles } from 'lucide-react';
import { Changes, Margin, Photo, Timeline } from './SmartPlan';
import {
  dateLabel,
  duration,
  source,
  visitTime,
  visits,
  type Labels,
  type PlanOption,
} from '../utils/smartPlanFacts';

class MapBoundary extends Component<{ children: ReactNode }> {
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
} from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';
import { ProposedRouteMap, type MapStop } from './ProposedRouteMap';

function approvalLabel(approval: ElasticApproval, review: ElasticReviewResponse) {
  switch (approval.type) {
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
      const move = review.legacyRetiming;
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
        'Approve moving saved visit #' +
        approval.rowId +
        ' to Day ' +
        review.days.find((day) => day.routeId === approval.toRouteId)?.day
      );
    case 'REMOVE':
      return 'Approve removing saved visit #' + approval.rowId;
    case 'OMIT':
      return 'Approve leaving out ' +
        (review.omissionReasons?.find(entry => entry.venueId === approval.venueId)?.name ?? 'hotspot #' + approval.venueId);
    case 'PRICE':
      return 'Approve the reviewed charge changes';
  }
}

function routeMap(day: ElasticReviewResponse['days'][number], review: ElasticReviewResponse) {
  const legs = review.maps?.find((map) => map.routeId === day.routeId)?.legs;
  if (!legs?.length || legs.length !== day.stops.length) return null;
  const point = (coordinate: [number, number] | undefined) =>
    coordinate ? { lon: coordinate[0], lat: coordinate[1] } : null;
  const stops: MapStop[] = [
    {
      kind: 'start',
      name: day.pickup ?? 'Pickup',
      hotspotId: null,
      point: point(legs[0].coordinates[0]),
      start: day.start,
      end: day.start,
      incoming: null,
    },
  ];
  for (const [index, item] of day.stops.entries()) {
    const kind = item.kind === 'end' || item.kind === 'fixed' || item.kind === 'via' ? item.kind : 'visit';
    stops.push({
      kind,
      name: item.name,
      hotspotId: item.id,
      point: point(legs[index].coordinates.at(-1)),
      start: item.start,
      end: item.end,
      incoming: { start: item.departPrevious, end: item.arrive, km: item.km },
    });
  }
  return { stops, legs };
}
const money = (value: number) => value.toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

export function ElasticExactReview({
  review,
  confirm,
  dismiss,
  declineRetiming,
  busy,
  manual,
  labels,
  option,
  error,
  mapInitially,
  close,
}: {
  manual?: () => void;
  labels?: Labels;
  option?: PlanOption;
  error?: string;
  mapInitially?: boolean;
  close?: () => void;
  declineRetiming?: () => void;
  review: ElasticReviewResponse;
  confirm: (input: ElasticConfirmInput) => Promise<void>;
  dismiss: () => void;
  busy: boolean;
}) {
  const [accepted, setAccepted] = useState<number[]>([]);
  const [expired, setExpired] = useState(Date.parse(review.expiresAt) <= Date.now());
  const [index, setIndex] = useState(0);
  const [mapId, setMapId] = useState<number | undefined>(mapInitially ? review.days[0]?.routeId : undefined);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  const mutation = useRef<string>();
  useEffect(() => {
    const timer = window.setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(review.expiresAt) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [review.expiresAt]);
  const submit = () => {
    if (busy || expired || accepted.length !== review.required.length) return;
    mutation.current ??= crypto.randomUUID();
    void confirm({
      confirmed: true,
      version: review.version,
      fingerprint: review.fingerprint,
      mutationId: mutation.current,
      approvals: review.required.filter((_, index) => accepted.includes(index)),
    });
  };
  const day = review.days[index];
  const map = day && routeMap(day, review);
  const places = labels ?? { existing: [], confirmed: [], names: {}, photos: {} };
  const total = review.days.reduce((n, d) => n + visits(d).length, 0);
  return (
    <section className="sa-review" aria-label="Exact route review">
      <header className="sa-head">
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
      </header>
      <div className="sa-scroll">
        {day && (
          <>
            <div className="sa-summary">
              <CalendarDays />
              {dateLabel(day.date) ?? 'Day ' + day.day} <MapPin />
              {day.destination ?? day.stops.at(-1)?.name}
              <span>
                {option?.legacyRetiming
                  ? 'Saved visit rescheduled'
                  : option?.timeChanges.length
                    ? 'Adjusted hours'
                    : option?.omitted.length
                      ? 'Partial plan'
                      : 'Selected route'}{' '}
                · {total} places across {review.days.length} reviewed {review.days.length === 1 ? 'day' : 'days'}
              </span>
              <small>Roads checked</small>
              <small>Arrival checked</small>
            </div>
            {review.days.length > 1 && (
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
            <div className="sa-split">
              <section className="sa-card">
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
              </section>
              <section className="sa-card">
                <div className="sa-line">
                  <h3>Finalized Timeline</h3>
                  <span>
                    Visits {duration(visitTime(day))} · Drive {duration(day.roadMinutes)} · {day.roadKm.toFixed(2)}{' '}
                    km
                  </span>
                </div>
                <Timeline day={day} />
                <Margin day={day} />
                {map ? (
                  <Button
                    variant="outline"
                    onClick={() => setMapId(mapId === day.routeId ? undefined : day.routeId)}
                  >
                    {mapId === day.routeId ? 'Hide' : 'Show'} map for Day {day.day}
                  </Button>
                ) : (
                  <p>Map unavailable for this day.</p>
                )}
                {mapId === day.routeId && map && (
                  <MapBoundary key={mapId}>
                    <ProposedRouteMap
                      stops={map.stops}
                      roads={map.legs}
                      clock={clock}
                      onRetry={dismiss}
                      mapId={'elastic-review-' + day.routeId}
                    />
                  </MapBoundary>
                )}
              </section>
            </div>
          </>
        )}
        <div className="sa-card sa-changes">
          <h3>What changed</h3>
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
            ...option, legacyRetiming: review.legacyRetiming,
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
          {review.required.map((item, index) => (
            <label key={index} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                disabled={expired || busy}
                checked={accepted.includes(index)}
                onChange={(event) =>
                  setAccepted((previous) =>
                    event.target.checked ? [...previous, index] : previous.filter((id) => id !== index),
                  )
                }
              />
              {approvalLabel(item, review)}
            </label>
          ))}
          {expired && (
            <p role="alert" className="text-sm text-red-800">
              Review expired. Return to the preview to check the current route again.
            </p>
          )}
        </div>
      </div>
      <footer className="sa-foot">
        {error && <p role="alert">{error}</p>}
        <Button variant="outline" disabled={busy} onClick={dismiss}>
          Back to options
        </Button>
        {manual && (
          <Button variant="outline" disabled={busy} onClick={manual}>
            Edit manually
          </Button>
        )}
        {review.legacyRetiming && declineRetiming && (
          <Button variant="outline" disabled={busy} onClick={declineRetiming}>
            Keep saved visit time
          </Button>
        )}
        <Button
          className="sa-primary"
          disabled={busy || expired || !day || accepted.length !== review.required.length}
          onClick={submit}
        >
          {busy ? 'Saving…' : 'Apply this plan'}
        </Button>
      </footer>
    </section>
  );
}
