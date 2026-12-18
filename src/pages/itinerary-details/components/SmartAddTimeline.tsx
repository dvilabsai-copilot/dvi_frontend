import { useState } from "react";
import { Map, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Review, SmartDay } from "@/services/smartAdd";
import { ProposedRouteMap } from "./ProposedRouteMap";

import { clock } from "../utils/smartAddTime";
const duration = (m: number) => (m < 0 ? "−" : "") + Math.floor(Math.abs(m) / 60) + "h " + Math.floor(Math.abs(m) % 60) + "m";
const total = (day: SmartDay, field: "km" | "road") => day.timeline.reduce((n,r) => n + (r[field] || 0), 0);
const money = (value: number) => value.toLocaleString("en-IN", { style: "currency", currency: "INR" });

export function SmartAddTimeline({ dayNumber, before, review, reload, movedIds = [] }: {
  dayNumber: number; before: SmartDay; review: Review | null; reload: () => void;
  movedIds?: number[];
}) {
  const [map, setMap] = useState(false);
  const after = review?.feasible ? review.after : undefined;
  const day = after || before;
  const arrival = after?.plannedArrival ?? day.arrival;
  const delta = total(day,"km") - total(before,"km");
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
      {after?.mapStops && <Button type="button" variant="outline" size="sm" aria-expanded={map} onClick={() => setMap(!map)}>
        <Map className="mr-1 h-4 w-4" />{map ? "Hide map" : "Show map"}</Button>}
    </div>
    <p className="text-sm">{day.pickup} → {day.destination} · {day.date}</p>
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-violet-50 p-3 text-xs text-violet-950 sm:grid-cols-4">
      <div>Arrival<strong className="mt-1 block text-sm">{after && before.arrival != null && clock(before.arrival) + " → "}{arrival == null ? "—" : clock(arrival)}</strong></div>
      <div className={arrival != null && arrival > day.target ? "text-amber-900" : ""}>
        {arrival != null && arrival > day.target ? "Past target" : "Spare to target"}
        <strong className="mt-1 block text-sm">{arrival == null ? "—" : duration(Math.abs(day.target - arrival))}</strong>
      </div>
      <div>Road distance<strong className="mt-1 block text-sm">{total(day,"km").toFixed(2)} km</strong>{after && <span>{delta >= 0 ? "+" : ""}{delta.toFixed(2)} km vs saved</span>}</div>
      <div>Road time<strong className="mt-1 block text-sm">{day.timeline.some(row => row.road != null) ? duration(total(day,"road")) : "—"}</strong>
        <span>{duration(scheduledDrive)} scheduled with buffers</span></div>
    </div>
    <p className="text-xs text-slate-600">Target {clock(day.target)} · {day.margin} min protected margin · Cutoff {clock(day.deadline)}</p>
    {after && before.entry != null && after.entry != null && before.parking != null && after.parking != null &&
      <p className="rounded-lg border p-2 text-xs">Entry {money(before.entry)} → {money(after.entry)} · Parking {money(before.parking)} → {money(after.parking)}</p>}
    {map && after?.mapStops && <ProposedRouteMap expanded stops={after.mapStops} selectedIds={additions} roads={review?.roads} onRetry={reload} clock={clock} />}
    {day.warnings.map(w => <p className="text-xs text-amber-900" key={w}>{w}</p>)}
    {after && <details><summary className="cursor-pointer text-sm font-medium text-violet-800">Saved timeline · {total(before,"km").toFixed(2)} km</summary>
      <Rows day={before} /></details>}
    <Rows day={day} before={after ? before : undefined} additions={after ? additions : []} movedIds={movedIds} />
  </section>;
}

function Rows({ day, before, additions = [], movedIds = [] }: { day: SmartDay; before?: SmartDay; additions?: number[]; movedIds?: number[] }) {
  return <ol className="divide-y rounded-xl border bg-white">
    {[...day.timeline].sort((a, b) => a.start - b.start || a.end - b.end).map((r,i) => {
      const added = r.hotspotId && additions.includes(r.hotspotId);
      const old = r.hotspotId ? before?.timeline.find(s => s.hotspotId === r.hotspotId) : undefined;
      const moved = old && (old.start !== r.start || old.end !== r.end);
      return <li key={i} className={"flex items-start gap-3 px-3 py-2 text-xs " +
        (added ? "bg-emerald-50 text-emerald-900" : r.kind === "Visit" ? "text-slate-900" : "text-slate-600")}>
        <span className="w-20 shrink-0 tabular-nums">{clock(r.start)}–{clock(r.end)}</span>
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
