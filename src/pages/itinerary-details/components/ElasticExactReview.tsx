import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ElasticApproval, ElasticConfirmInput, ElasticReviewResponse } from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';
import { ProposedRouteMap, type MapStop } from './ProposedRouteMap';

function approvalLabel(approval: ElasticApproval, review: ElasticReviewResponse) {
  switch (approval.type) {
    case 'EARLY_START':
      return 'Approve Day ' + review.days.find(day => day.routeId === approval.routeId)?.day + ' departure at ' + clock(approval.value);
    case 'LATE_RETURN':
      return 'Approve Day ' + review.days.find(day => day.routeId === approval.routeId)?.day + ' cutoff at ' + clock(approval.value);
    case 'RETIME_LEGACY': {
      const move = review.legacyRetiming;
      return move ? 'Approve moving ' + move.name + ' from ' + clock(move.oldStart) + '–' + clock(move.oldEnd) +
        ' to ' + clock(move.start) + '–' + clock(move.end) : 'Approve changing the saved visit time';
    }
    case 'MOVE':
      return 'Approve moving saved visit #' + approval.rowId + ' to Day ' + review.days.find(day => day.routeId === approval.toRouteId)?.day;
    case 'REMOVE':
      return 'Approve removing saved visit #' + approval.rowId;
    case 'OMIT':
      return 'Approve omitting requested hotspot #' + approval.venueId;
    case 'PRICE':
      return 'Approve the reviewed charge changes';
  }
}

function routeMap(day: ElasticReviewResponse['days'][number], review: ElasticReviewResponse) {
  const legs = review.maps?.find(map => map.routeId === day.routeId)?.legs;
  if (!legs?.length || legs.length !== day.stops.length) return null;
  const point = (coordinate: [number, number] | undefined) => coordinate ? { lon: coordinate[0], lat: coordinate[1] } : null;
  const stops: MapStop[] = [{ kind: 'start', name: 'Pickup', hotspotId: null,
    point: point(legs[0].coordinates[0]), start: day.start, end: day.start, incoming: null }];
  for (const [index, item] of day.stops.entries()) {
    const kind = item.kind === 'end' || item.kind === 'fixed' || item.kind === 'via' ? item.kind : 'visit';
    stops.push({ kind, name: item.name, hotspotId: item.id, point: point(legs[index].coordinates.at(-1)),
      start: item.start, end: item.end, incoming: { start: item.departPrevious, end: item.arrive, km: item.km } });
  }
  return { stops, legs };
}
const money = (value: number) => value.toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

export function ElasticExactReview({ review, confirm, dismiss, declineRetiming, busy }: {
  declineRetiming?: () => void;
  review: ElasticReviewResponse; confirm: (input: ElasticConfirmInput) => Promise<void>; dismiss: () => void; busy: boolean;
}) {
  const [accepted, setAccepted] = useState<number[]>([]);
  const [expired, setExpired] = useState(Date.parse(review.expiresAt) <= Date.now());
  const [mapId, setMapId] = useState<number>();
  const mutation = useRef<string>();
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(review.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [review.expiresAt]);
  const submit = () => {
    if (busy || expired || accepted.length !== review.required.length) return;
    mutation.current ??= crypto.randomUUID();
    void confirm({ confirmed: true, version: review.version, fingerprint: review.fingerprint, mutationId: mutation.current,
      approvals: review.required.filter((_, index) => accepted.includes(index)) });
  };
  return <section className="space-y-3 rounded-lg border p-3" aria-label="Exact route review">
    <h3 className="font-semibold">Review the exact route</h3>
    {review.days.map(day => {
      const map = routeMap(day, review);
      return <div key={day.routeId} className="border-b pb-3">
        <p className="text-sm font-medium">Day {day.day} · Depart {clock(day.start)} · Arrive {clock(day.arrival)} · Cutoff {clock(day.cutoff)}</p>
        <p className="text-sm">{day.roadKm.toFixed(2)} km · {day.roadMinutes} min driving · {day.cutoff - day.arrival} min arrival margin</p>
        <ol className="text-sm">{day.stops.filter(stop => stop.id !== null).map((stop, index) =>
          <li key={stop.id + '/' + index}>{clock(stop.start)}–{clock(stop.end)} · {stop.name}</li>)}</ol>
        {map && <Button variant="outline" size="sm" onClick={() => setMapId(mapId === day.routeId ? undefined : day.routeId)}>
          {mapId === day.routeId ? 'Hide' : 'Show'} map for Day {day.day}</Button>}
        {mapId === day.routeId && map && <ProposedRouteMap stops={map.stops} roads={map.legs} clock={clock} onRetry={dismiss}
          mapId={'elastic-review-' + day.routeId} />}
      </div>;
    })}
    {review.price && <p className="text-sm">
      Entry {money(review.price.entryBefore)} → {money(review.price.entryAfter)} · Parking {money(review.price.parkingBefore)} → {money(review.price.parkingAfter)}
      {review.price.vehicleBefore !== undefined && review.price.vehicleAfter !== undefined &&
        (review.price.vehicleBefore !== 0 || review.price.vehicleAfter !== 0) && <>
          <br />Vehicle total (includes parking) {money(review.price.vehicleBefore)} → {money(review.price.vehicleAfter)}
        </>}
    </p>}
    {review.required.map((item, index) => <label key={index} className="flex items-start gap-2 text-sm">
      <input type="checkbox" disabled={expired || busy} checked={accepted.includes(index)}
        onChange={event => setAccepted(previous => event.target.checked ? [...previous, index] : previous.filter(id => id !== index))} />
      {approvalLabel(item, review)}
    </label>)}
    {expired && <p role="alert" className="text-sm text-red-800">Review expired. Return to the preview to check the current route again.</p>}
    <div className="flex gap-2">
      <Button variant="outline" disabled={busy} onClick={dismiss}>Back to options</Button>
      {review.legacyRetiming && declineRetiming && <Button variant="outline" disabled={busy} onClick={declineRetiming}>
        Keep saved visit time
      </Button>}
      <Button disabled={busy || expired || accepted.length !== review.required.length} onClick={submit}>
        {busy ? 'Saving…' : 'Confirm changes'}
      </Button>
    </div>
  </section>;
}
