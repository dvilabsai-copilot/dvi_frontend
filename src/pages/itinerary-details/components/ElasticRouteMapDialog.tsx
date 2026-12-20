import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { elasticSmartAdd, type ElasticDetourMap } from '@/services/elasticSmartAdd';
import type { ElasticPreviewResponse, ElasticReviewInput, ElasticReviewResponse } from '@/services/elasticSmartAddContract';
import { ProposedRouteMap } from './ProposedRouteMap';
import { routeMap } from '../utils/elasticRouteMap';
import { clock } from '../utils/smartAddTime';
import { dateLabel } from '../utils/smartPlanFacts';

export type RouteMapRequest = {
  title: string; trigger: HTMLButtonElement; initialRoute: number;
} & (
  { kind: 'option'; optionId: string; proof: ElasticReviewInput; included: number[] } |
  { kind: 'detour'; previewId: string; venueId: number; reason: string;
    routes: NonNullable<ElasticPreviewResponse['detourDays']>[number]['routes'] }
);

function signed(value: number) {
  return value > 0 ? '+' + value : String(value);
}

function DetourEvidence({ result, retry }: { result: ElasticDetourMap; retry: () => void }) {
  const { details, stops, roads, pin, detourRoads } = result;
  const insertion = details.insertion;
  const [zoomed, setZoomed] = useState(false);
  const edge = insertion && detourRoads?.length ? stops.findIndex((stop, index) =>
    stop.name === insertion.from && stops[index + 1]?.name === insertion.to) : -1;
  const focused = zoomed && edge >= 0;
  return <>
    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-semibold">{details.reason}</p>
      {details.windows.length > 0 && <p>Opening hours {details.windows.map(({ start, end, lastEntry }) =>
        clock(start) + '–' + clock(end) + (lastEntry === undefined ? '' : ' (last entry ' + clock(lastEntry) + ')')).join(', ')}</p>}
      {details.gap && <p>
        {details.gap.start !== undefined && details.gap.end !== undefined
          ? <>Longest open gap {clock(details.gap.start)}–{clock(details.gap.end)}. </> : null}
        The visit alone exceeds the gap by {details.gap.shortfall} min before driving or lunch.
      </p>}
    </div>
    {details.groupDrive ? <section className="space-y-2 text-sm" aria-label="Measured drive for the requested combination">
      <p className="font-semibold">{details.groupDrive.from} → {details.groupDrive.to}</p>
      <p>Drive {clock(details.groupDrive.departure)}–{clock(details.groupDrive.arrival)} · {details.groupDrive.minutes} min with buffers · {details.groupDrive.km} km</p>
    </section> : insertion ? <section className="space-y-2 text-sm" aria-label="Attempted insertion">
      <p className="font-semibold">{insertion.from} → {details.name} → {insertion.to}</p>
      <p>Measured road difference for this insertion {signed(insertion.minutes)} min · {signed(insertion.km)} km</p>
      {insertion.visit && <p>Visit in this insertion {clock(insertion.visit.start)}–{clock(insertion.visit.end)}</p>}
      {insertion.conflicts.length > 0 && <ul className="list-disc space-y-1 pl-5 text-red-800">
        {insertion.conflicts.map((item, index) => <li key={index}>
          {item.name} · {item.reason}
        </li>)}
      </ul>}
    </section> : <p className="text-sm">Detour could not be measured.</p>}
    {edge >= 0 && <Button size="sm" variant="outline" aria-pressed={focused} onClick={() => setZoomed(value => !value)}>
      {focused ? 'Show whole route' : 'Zoom to detour'}
    </Button>}
    {(stops.length > 0 || pin) ? <ProposedRouteMap
      saved expanded stops={focused ? stops.slice(edge, edge + 2) : stops}
      roads={focused ? roads?.slice(edge, edge + 1) ?? null : roads} mapId={'elastic-detour-' + details.routeId}
      detour={{ name: details.name, point: pin, roads: detourRoads }} clock={clock} onRetry={retry}
    /> : <p className="text-sm">Map coordinates are unavailable for this day.</p>}
  </>;
}

export function ElasticRouteMapDialog({ plan, route, request, dismiss }: {
  plan: number; route: number; request: RouteMapRequest; dismiss: () => void;
}) {
  const [dayRoute, setDayRoute] = useState(request.initialRoute);
  const [attempt, retry] = useState(0);
  const [review, setReview] = useState<ElasticReviewResponse>();
  const [detour, setDetour] = useState<ElasticDetourMap>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (request.kind === 'option' && review) return;
    const controller = new AbortController();
    setError('');
    setDetour(undefined);
    const read = async () => {
      if (request.kind === 'detour') {
        const result = await elasticSmartAdd.detour(plan, route, request.previewId, dayRoute, request.venueId, controller.signal);
        if (result.details.routeId !== dayRoute || result.details.venueId !== request.venueId) throw new Error('This map does not match the selected place.');
        if (!controller.signal.aborted) setDetour(result);
        return;
      }
      const result = await elasticSmartAdd.review(plan, route, request.optionId, request.proof, controller.signal);
      if (result.optionId !== request.optionId || result.previewId !== request.proof.previewId ||
          result.stateHash !== request.proof.stateHash || result.version !== request.proof.version) {
        throw new Error('The route changed. Check the latest option.');
      }
      if (!controller.signal.aborted) setReview(result);
    };
    void read().catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Unable to load the route map.');
    });
    return () => controller.abort();
  }, [attempt, dayRoute, plan, request, review, route]);

  const days = request.kind === 'detour' ? request.routes : review?.days;
  const day = review?.days.find(item => item.routeId === dayRoute) ?? review?.days[0];
  const map = day && routeMap(day, review?.maps?.find(item => item.routeId === day.routeId)?.legs);
  const currentDetour = detour?.details.routeId === dayRoute ? detour : undefined;
  const retryMap = () => { setReview(undefined); retry(count => count + 1); };
  return <Dialog open onOpenChange={open => { if (!open) dismiss(); }}>
    <DialogContent
      overlayClassName="z-[1110] bg-black/45"
      className="z-[1111] flex max-h-[94dvh] w-[calc(100%_-_1.25rem)] max-w-6xl flex-col gap-3 rounded-xl p-4 sm:p-5"
      onCloseAutoFocus={event => {
        if (request.trigger.isConnected) {
          event.preventDefault();
          request.trigger.focus({ preventScroll: true });
        }
      }}
    >
      <DialogTitle className="pr-8">{request.title}</DialogTitle>
      <DialogDescription>
        {request.kind === 'detour' ? 'Saved route and attempted insertion' : 'Proposed route'}
      </DialogDescription>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain" tabIndex={0} aria-label="Map and route details">
        {days && days.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Map day">
          {days.map(item => <Button key={item.routeId} type="button" size="sm" variant={(day?.routeId ?? dayRoute) === item.routeId ? 'default' : 'outline'}
            aria-pressed={(day?.routeId ?? dayRoute) === item.routeId} onClick={() => setDayRoute(item.routeId)}>
            Day {item.day} · {dateLabel(item.date)}
          </Button>)}
        </div>}
        {request.kind === 'detour' && <p className="text-sm font-medium">
          {dateLabel(days?.find(item => item.routeId === dayRoute)?.date)}
        </p>}
        {request.kind === 'detour' && !currentDetour && <p className="text-sm text-amber-900">{request.reason}</p>}
        {error ? <p role="alert">{error} <Button variant="link" onClick={retryMap}>Retry map</Button></p> :
          currentDetour ? <DetourEvidence key={currentDetour.details.routeId} result={currentDetour} retry={retryMap} /> :
          review ? map && day && request.kind === 'option' ?
            <ProposedRouteMap expanded stops={map.stops} roads={map.legs} mapId={'elastic-option-map-' + day.routeId}
              selectedIds={day.stops.flatMap(stop => stop.id != null && request.included.includes(stop.venueId ?? stop.id) ? [stop.id] : [])}
              clock={clock} onRetry={retryMap} /> :
            <p>Map unavailable for this day. <Button variant="link" onClick={retryMap}>Retry map</Button></p> :
          <p role="status">Loading route map…</p>}
      </div>
      <div className="flex justify-end pt-1">
        <Button type="button" variant="outline" onClick={dismiss}>Close map</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
