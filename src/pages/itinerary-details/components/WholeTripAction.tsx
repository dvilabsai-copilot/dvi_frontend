import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import type { SmartDay } from "@/services/smartAdd";
import { clock } from "../utils/smartAddTime";
import { ProposedRouteMap, type RoadShape } from "./ProposedRouteMap";
import { RouteSummary, RouteSwitch, type RouteView } from "./RouteSummary";

type TripDay = {
  day: number; before: SmartDay; after: SmartDay | null;
  roads: RoadShape[]; beforeRoads: RoadShape[];
  added: number[]; movedIn: number[]; movedOut: number[];
  status: "verified" | "provisional" | "unchanged" | "protected"; reason?: string;
};
type TripPreview = { quote: string; warnings: string[]; days: TripDay[] };
const visits = (day: SmartDay) => day.timeline.filter(row => row.kind === "Visit");
const distance = (day: SmartDay) => day.timeline.reduce((sum, row) => sum + (row.km ?? 0), 0);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const status = { verified: "Verified", provisional: "Needs review", unchanged: "Unchanged", protected: "Protected" };

function Timeline({ saved, data, heading, source, refresh }: {
  saved: boolean; data: SmartDay; heading: string; source: TripDay; refresh: () => void;
}) {
  const end = data.plannedArrival ?? data.arrival;
  const roadTime = data.timeline.filter(r => r.km != null || r.kind === "Drive");
  const waits = data.timeline.filter(r => r.kind === "Break" && /wait/i.test(r.name));
  const schedule = (rows: SmartDay["timeline"]) => rows.reduce((sum,r) => sum + (r.end - r.start + 1440) % 1440, 0);
  let index = 0;
  return <section className="min-w-0 space-y-3">
    {heading && <h3 className="text-sm font-semibold">{heading}</h3>}
    <RouteSummary metrics={{ arrival: end, km: roadTime.length ? distance(data) : null, driveMinutes: roadTime.length ? schedule(roadTime) : null,
      waitingMinutes: schedule(waits), marginMinutes: end == null ? null : data.deadline - end }} />
    <div className="flex flex-wrap gap-2 text-xs">
      <span>Target {clock(data.target)} · Cutoff {clock(data.deadline)}</span>
      {data.entry != null && data.parking != null && <span>Entry {money.format(data.entry)} · Parking {money.format(data.parking)}</span>}
    </div>
    {data.warnings.map((warning,i) => <p key={i} className="text-xs text-amber-900">{warning}</p>)}
    {!!data.mapStops?.length && <ProposedRouteMap expanded saved={saved} stops={data.mapStops}
      selectedIds={source.added} roads={(saved ? source.beforeRoads : source.roads) ?? null} clock={clock} onRetry={refresh} />}
    <ol className="divide-y rounded-xl border bg-white">
      {data.timeline.map((row,i) => {
        const visit = row.kind === "Visit";
        const id = visit ? row.hotspotId : undefined;
        const added = !saved && id != null && source.added.includes(id);
        const moved = id != null && (saved ? source.movedOut : source.movedIn).includes(id);
        return <li key={i} className={`flex flex-wrap gap-x-3 px-3 py-2 text-xs ${added ? "bg-emerald-50 text-emerald-900" :
          moved ? "bg-blue-50 text-blue-900" : visit ? "" : "text-slate-600"}`}>
          <span className="whitespace-nowrap tabular-nums">{clock(row.start)}–{clock(row.end)}</span>
          <span className="min-w-[8rem] flex-1 break-words">
            <span className={visit ? "font-semibold" : ""}>{visit && `${++index}. `}{row.name}</span>
            {row.km != null && ` · ${row.km.toFixed(2)} km`}
            {added && <strong className="ml-2">NEW</strong>}
            {moved && <strong className="ml-2">{saved ? "MOVED OUT" : "MOVED IN"}</strong>}
          </span>
        </li>;
      })}
    </ol>
  </section>;
}

function Comparison({ day, days, refresh }: { day: TripDay; days: TripDay[]; refresh: () => void }) {
  const [view, setView] = useState<RouteView>("after");
  const { before, after } = day;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">Day {day.day} · {before.date} · {status[day.status]}</h3>
      <RouteSwitch temporary changed={!!after} view={view} onChange={setView} />
    </div>
    {day.reason && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{day.reason}</p>}
    {after && day.movedIn.map(id => {
      const previous = days.find(d => d.movedOut.includes(id));
      const name = visits(after).find(row => row.hotspotId === id)?.name;
      return <p key={id} className="rounded-lg bg-blue-50 p-2 text-sm text-blue-900">
        {name ?? "Visit"} moved {previous && `from Day ${previous.day} `}to Day {day.day}.
      </p>;
    })}
    <div className={view === "compare" ? "grid items-start gap-4 xl:grid-cols-2" : ""}>
      {(!after || view !== "after") && <Timeline heading={view === "compare" ? "Current Route" : ""}
        data={before} source={day} saved refresh={refresh} />}
      {after && view !== "before" && <Timeline heading={view === "compare" ? "Proposed Route" : ""}
        data={after} source={day} saved={false} refresh={refresh} />}
    </div>
  </div>;
}

function Overview({ trip, requestedId, refresh }: { trip: TripPreview; requestedId?: number; refresh: () => void }) {
  const { days } = trip;
  const requested = requestedId && days.find(d => d.added.includes(requestedId) || d.movedIn.includes(requestedId));
  const [item, setItem] = useState(requested || days.find(d => d.after) || days[0]);
  const before = days.map(d => d.before);
  const after = days.map(d => d.after ?? d.before);
  const km = (list: SmartDay[]) => list.reduce((sum,day) => sum + distance(day),0).toFixed(2);
  const panel = useRef<HTMLDivElement>(null);
  const changed = days.some(d => d.after);
  return <>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-950">
      <strong>Visits {before.flatMap(visits).length}{changed && ` → ${after.flatMap(visits).length}`}</strong>
      <span className="font-semibold text-emerald-800">{days.flatMap(d => d.added).length} new</span>
      <span className="font-semibold text-blue-800">{days.flatMap(d => d.movedIn).length} moved</span>
      <span>Distance {km(before)}{changed && ` → ${km(after)}`} km</span>
    </div>
    {requestedId && <p className="text-sm">{requested ? `Your selected stop is proposed on Day ${requested.day}.`
      : "No placement found for your selected stop."}</p>}
    {!!trip.warnings.length && <ul className="max-h-24 shrink-0 list-disc overflow-auto rounded-lg bg-amber-50 py-2 pl-7 pr-3 text-sm text-amber-950">
      {trip.warnings.map((message, i) => <li key={i}>{message}</li>)}
    </ul>}
    <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(13rem,22%)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <nav aria-label="Travel days" className="flex min-w-0 gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-y-auto lg:pr-2">
        {days.map(d => <button key={d.day} type="button" aria-pressed={d.day === item.day}
          onClick={() => { setItem(d); if (panel.current) panel.current.scrollTop = 0; }}
          className={`w-52 shrink-0 rounded-xl border px-3 py-2 text-left text-sm lg:w-full ${item.day === d.day
            ? "border-violet-600 bg-violet-50" : "bg-white hover:border-violet-400"}`}>
          <strong>Day {d.day}</strong>
          <span className="mt-1 block truncate">{d.before.pickup} → {d.before.destination}</span>
          <span className="text-xs text-slate-600">{status[d.status]}
            {d.added.length > 0 && ` · ${d.added.length} new`}
            {!!(d.movedIn.length || d.movedOut.length) && " · Moved"}
          </span>
        </button>)}
      </nav>
      <div ref={panel} className="min-w-0 lg:overflow-y-auto lg:pr-2">
        <Comparison key={item.day} day={item} days={days} refresh={refresh} />
      </div>
    </div>
  </>;
}

export type TripLauncher = { open: (requestedId?: number) => void };
export const WholeTripAction = forwardRef<TripLauncher, { plan: number; quote: string; hideLauncher?: boolean }>(function WholeTripAction({ plan, quote, hideLauncher = false }, ref) {
  const [request, setRequest] = useState<{ requestedId?: number; flexible: boolean } | null>(null);
  const [trip, setTrip] = useState<TripPreview>();
  const [error, setError] = useState("");
  function open(requestedId?: number, flexible = false) {
    setTrip(undefined);
    setError("");
    setRequest({ requestedId, flexible });
  }
  useImperativeHandle(ref, () => ({ open }), []);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { requestedId, flexible } = request;
    api(`itineraries/${plan}/whole-trip/preview`, { method: "POST", signal: controller.signal, cache: "no-store",
      redirectOnForbidden: false, body: { ...(requestedId && { requestedId }), ...(flexible && { flexible }) } })
      .then((result: TripPreview) => {
        if (controller.signal.aborted) return;
        if (result.quote !== quote || !result.days.length) {
          setError("No matching travel days were returned. Reload this quote before trying again.");
          return;
        }
        setTrip(result);
      }).catch(reason => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error && !/internal server|failed to fetch|not found/i.test(reason.message)
          ? reason.message : "The route check was interrupted. Retry to compare the latest itinerary.");
      });
    return () => controller.abort();
  }, [plan, quote, request]);
  const refresh = () => open(request?.requestedId, request?.flexible);
  return <Dialog open={!!request} onOpenChange={value => value ? open() : setRequest(null)}>
    {!hideLauncher && <DialogTrigger asChild>
      <Button type="button" size="sm" variant="outline" className="h-8 text-violet-800 hover:text-violet-950">
        <Route className="mr-2 h-4 w-4" />Optimize Entire Trip
      </Button>
    </DialogTrigger>}
    <DialogContent overlayClassName="z-[1120]" className="z-[1121] flex h-[94dvh] w-[96vw] max-w-[100rem] flex-col gap-3 overflow-hidden p-4 sm:p-6">
      <div className="shrink-0 pr-8">
        <DialogTitle>Optimize Entire Trip</DialogTitle>
        <DialogDescription className="mt-1">{quote} · Temporary preview. No itinerary changes are saved.</DialogDescription>
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 accent-violet-700" checked={!!request?.flexible}
            onChange={event => open(request?.requestedId, event.target.checked)} />
          <span>Try flexible lunch and an earlier start
            {request?.flexible && <span className="block text-xs text-amber-900">
              Depart up to 30 minutes earlier and assume lunch at a stop with no extra drive. Verify the lunch venue.
            </span>}
          </span>
        </label>
      </div>
      {!trip && !error && <p role="status" className="m-auto text-center text-sm text-violet-800">Checking roads, opening hours and schedules across all days…</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900">{error}
        <Button type="button" variant="link" onClick={refresh}>Retry</Button></p>}
      {trip && <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto lg:overflow-hidden">
        <Overview trip={trip} requestedId={request?.requestedId} refresh={refresh} />
      </div>}
    </DialogContent>
  </Dialog>;
});
