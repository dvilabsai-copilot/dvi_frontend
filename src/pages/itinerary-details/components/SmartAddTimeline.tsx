import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { useEffect, useRef, useState } from "react";
import { Map, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Review, SmartDay } from "@/services/smartAdd";
import { focusRouteStop, ProposedRouteMap, type MapStop } from "./ProposedRouteMap";

import { Photo } from "./SmartPlan";
import { clock, roadTotal } from "../utils/smartAddTime";
const duration = (m: number) => (m < 0 ? "−" : "") + Math.floor(Math.abs(m) / 60) + "h " + Math.floor(Math.abs(m) % 60) + "m";
const distance = (km: number | null) => km == null ? "—" : km.toFixed(2) + " km";
const money = (value: number) => value.toLocaleString("en-IN", { style: "currency", currency: "INR" });

export function SavedMap({
  plan, route, initiallyShown = false, hideToggle = false, onStopSelect
}: {
  plan: number;
  route: number;
  initiallyShown?: boolean;
  hideToggle?: boolean;
  onStopSelect?: (stop: MapStop) => void;
}) {
  const [shown, setShown] = useState(initiallyShown);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof elasticSmartAdd.savedMap>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const controller = new AbortController();
    setFailed(false);
    setResult(undefined);
    elasticSmartAdd.savedMap(plan, route, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (data.routeId !== route || !data.stops?.length) setFailed(true);
      else setResult(data);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [plan, route, shown, attempt]);
  return <>
    {!hideToggle && <Button variant="outline" aria-expanded={shown} onClick={()=>setShown(!shown)}>{shown?'Hide map':'Show map'}</Button>}
    {shown && (failed ? <Button variant="link" onClick={()=>retry(n=>n+1)}>Map unavailable. Retry</Button> :
      result?.routeId === route ? <ProposedRouteMap saved expanded={!onStopSelect} onStopSelect={onStopSelect} stops={result.stops} roads={result.roads}
        mapId={'saved-'+route} clock={clock} onRetry={()=>retry(n=>n+1)} /> : <span role="status">Loading route…</span>)}
  </>;
}

export function SmartAddTimeline({ savedMap, dayNumber, before, review, reload, movedIds = [], mapShown = false, showCosts = true, photos }: {
  savedMap?: { plan: number; route: number };
  mapShown?: boolean; showCosts?: boolean; photos?: Record<number, string>;
  dayNumber: number; before: SmartDay; review: Review | null; reload: () => void;
  movedIds?: number[];
}) {
  const timeline = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState(false);
  const after = review?.feasible ? review.after : undefined;
  const day = after || before;
  const arrival = after?.plannedArrival ?? day.arrival;
  const km = roadTotal(day,"km"), previous = roadTotal(before,"km"), driving = roadTotal(day,"road");
  const delta = km == null || previous == null ? null : km - previous;
  const additions = review?.selectedHotspotIds || [];
  const scheduledDrive = day.timeline.reduce((minutes, row) => row.km === null ? minutes : minutes + Math.max(0, row.end - row.start), 0);
  const visitCount = day.timeline.filter(row => row.kind === "Visit").length;
  const visitLabel = visitCount === 1 ? "visit" : "visits";
  return <section className="min-w-0 space-y-3" aria-label="Day comparison">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">
        {after ? `Proposed Day ${dayNumber} · ${visitCount} total ${visitLabel} (${additions.length - movedIds.length} new${movedIds.length ? ", " + movedIds.length + " moved" : ""})`
          : `Saved Day ${dayNumber} · ${visitCount} ${visitLabel}`}
      </h3>
      {!mapShown && !!after?.mapStops?.length && <Button type="button" variant="outline" size="sm" aria-expanded={map} onClick={() => setMap(!map)}>
        <Map className="mr-1 h-4 w-4" />{map ? "Hide map" : "Show map"}</Button>}
    </div>
    <p className="text-sm">{day.pickup} → {day.destination} · {day.date}</p>
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-violet-50 p-3 text-xs text-violet-950 sm:grid-cols-4">
      <div>Arrival<strong className="mt-1 block text-sm">{after && before.arrival != null && clock(before.arrival) + " → "}{arrival == null ? "—" : clock(arrival)}</strong></div>
      <div className={arrival != null && arrival > day.target ? "text-amber-900" : ""}>
        {arrival != null && arrival > day.target ? "Past target" : "Spare to target"}
        <strong className="mt-1 block text-sm">{arrival == null ? "—" : duration(Math.abs(day.target - arrival))}</strong>
      </div>
      <div>Road distance<strong className="mt-1 block text-sm">{distance(km)}</strong>{after && delta != null && <span>{delta >= 0 ? "+" : ""}{distance(delta)} vs saved</span>}</div>
      <div>Road time<strong className="mt-1 block text-sm">{driving == null ? "—" : duration(driving)}</strong>
        <span>{duration(scheduledDrive)} scheduled with buffers</span></div>
    </div>
    <p className="text-xs text-slate-600">Target {clock(day.target)} · {day.margin} min protected margin · Cutoff {clock(day.deadline)}</p>
    {showCosts && after && before.entry != null && after.entry != null && before.parking != null && after.parking != null &&
      <p className="rounded-lg border p-2 text-xs">Entry {money(before.entry)} → {money(after.entry)} · Parking {money(before.parking)} → {money(after.parking)}</p>}
    {!mapShown && map && !!after?.mapStops?.length && <ProposedRouteMap expanded stops={after.mapStops} selectedIds={additions} roads={review?.roads} onRetry={reload} clock={clock} />}
    {day.warnings.map(w => <p className="text-xs text-amber-900" key={w}>{w}</p>)}
    {after && <details><summary className="cursor-pointer text-sm font-medium text-violet-800">Saved timeline · {distance(previous)}</summary>
      <Rows day={before} /></details>}
    <div className={mapShown ? "sa-route-columns" : undefined}>
      <div ref={timeline}>
        <Rows day={day} before={after ? before : undefined} additions={after ? additions : []} movedIds={movedIds} photos={photos} />
      </div>
      {!after && savedMap && <aside className="sa-inline-map">
        <SavedMap key={savedMap.route} {...savedMap} initiallyShown={mapShown}
          onStopSelect={mapShown ? stop => focusRouteStop(timeline.current, stop) : undefined} />
      </aside>}
    </div>
  </section>;
}

function Rows({ day, before, additions = [], movedIds = [], photos }: { day: SmartDay; before?: SmartDay; additions?: number[]; movedIds?: number[]; photos?: Record<number, string> }) {
  return <ol className={photos ? "sa-rail sa-saved-rail" : "divide-y rounded-xl border bg-white"}>
    {[...day.timeline].sort((a, b) => a.start - b.start || a.end - b.end).map((r,i) => {
      const added = r.hotspotId && additions.includes(r.hotspotId);
      const old = r.hotspotId ? before?.timeline.find(s => s.hotspotId === r.hotspotId) : undefined;
      const moved = old && (old.start !== r.start || old.end !== r.end);
      const kind = r.kind.toLowerCase().replace('arrival', 'end');
      const mapStop = r.kind === 'Visit' && r.hotspotId ? 'visit-' + r.hotspotId : kind + '-' + r.start;
      return <li key={i} data-map-stop={mapStop} tabIndex={-1} className={"flex items-start gap-3 px-3 py-2 text-xs " +
        (added ? "bg-emerald-50 text-emerald-900" : r.kind === "Visit" ? "text-slate-900" : "text-slate-600")}>
        <span className="w-20 shrink-0 tabular-nums">{clock(r.start)}–{clock(r.end)}</span>
        {photos && r.kind === "Visit" && <Photo image={photos[r.hotspotId ?? 0]} />}
        <div className="min-w-0">{r.kind === "Drive" && <ArrowRight className="mr-1 inline h-3 w-3" />}
          <span className={r.kind === "Visit" ? "font-semibold" : ""}>{r.name}</span>
          {r.km != null && <span> · {r.km.toFixed(2)} km</span>}
          {added && <strong className="ml-2 rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] text-white">{movedIds.includes(r.hotspotId) ? "MOVED" : "NEW"}</strong>}
          {!!r.openingWindows?.length && <span className="block text-slate-600">Open {r.openingWindows.map(window =>
            clock(window.start) + "–" + clock(window.end) + (window.lastEntry != null && window.lastEntry < window.end ? " (last entry " + clock(window.lastEntry) + ")" : "")).join(", ")}</span>}
          {moved && <span className="block text-amber-800">Previously {clock(old.start)}–{clock(old.end)}</span>}
        </div>
      </li>;
    })}
  </ol>;
}
