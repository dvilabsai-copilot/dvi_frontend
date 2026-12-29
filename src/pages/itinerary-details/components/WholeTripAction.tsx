import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Route, CalendarDays, MapPin, ArrowRight, Car, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import type { SmartDay } from "@/services/smartAdd";
import { clock } from "../utils/smartAddTime";
import { ProposedRouteMap, type RoadShape } from "./ProposedRouteMap";
import { ElasticSmartAddPanel } from "./ElasticSmartAddPanel";
import type { SmartWorkflow } from "../hooks/useSmartAdd";
import { ELASTIC_CONTRACT_VERSION } from "@/services/elasticSmartAddContract";
import { RouteSummary, RouteSwitch, type RouteView } from "./RouteSummary";

type TripDay = {
  day: number; before: SmartDay; after: SmartDay | null;
  roads: RoadShape[]; beforeRoads: RoadShape[];
  added: number[]; movedIn: number[]; movedOut: number[];
  status: "verified" | "provisional" | "unchanged" | "protected"; reason?: string;
};
type TripPreview = { quote: string; fingerprint: string; proposalHash: string; canReview: boolean; warnings: string[]; days: TripDay[] };
const visits = (day: SmartDay) => day.timeline.filter(row => row.kind === "Visit");
const distance = (day: SmartDay) => day.timeline.reduce((sum, row) => sum + (row.km ?? 0), 0);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const status = { verified: "Verified", provisional: "Needs review", unchanged: "Unchanged", protected: "Protected" };

function Timeline({ saved, data, heading, source, refresh, choose, smartAdd, apply, canApply, retained }: {
  saved: boolean; data: SmartDay; heading: string;
  source: TripDay; refresh: () => void; choose?: () => void; smartAdd?: () => void; apply?: () => void; canApply?: boolean; retained?: boolean;
}) {
  const [showMap, setShowMap] = useState(false);

  const end = data.plannedArrival ?? data.arrival;
  const roadTime = data.timeline.filter(
    r => r.km != null || r.kind === "Drive"
  );
  const waits = data.timeline.filter(
    r => r.kind === "Break" && /wait/i.test(r.name)
  );

  const duration = (start: number, end: number) =>
    (end - start + 1440) % 1440;

  const schedule = (rows: SmartDay["timeline"]) =>
    rows.reduce((sum, r) => sum + duration(r.start, r.end), 0);

  const formatDuration = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h ? `${h} h ${m} min` : `${m} min`;
  };

  return (
    <section className="min-w-0 space-y-3">

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{heading || (saved ? "Current Route" : "Proposed Route")}</h3>
        {heading && (saved ? <Button type="button" aria-pressed={!!retained} className={retained ? "bg-green-800 text-white hover:bg-green-900" : "bg-green-600 text-white hover:bg-green-700"} onClick={choose}>{retained ? "✓ Current Route Selected" : "Choose Current Route"}</Button>
          : <Button type="button" disabled={!canApply} onClick={apply} title={canApply ? "Review and save the proposed itinerary" : "Only a fully verified route can be saved"}>Choose Proposed Route</Button>)}
      </div>

      <div className="rounded-2xl border bg-white p-4 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <CalendarDays className="h-5 w-5 text-violet-700" />
            Day {source.day} · {data.date}
          </div>

          <span className={`rounded-full px-3 py-1 text-xs ${
            source.status === "verified" && !saved
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}>
            {saved ? "Saved itinerary" : status[source.status]}
          </span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 py-4">

          <div className="flex items-center gap-3">
            <MapPin className="h-5 w-5 shrink-0 text-violet-700" />
            <div className="min-w-0">
              <div className="text-xs text-slate-500">
                Starting location
              </div>
              <div className="break-words font-bold text-slate-900">
                {data.pickup}
              </div>
            </div>
          </div>

          <ArrowRight className="h-5 w-5 text-violet-700" />

          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              Ending location
            </div>
            <div className="break-words font-bold text-slate-900">
              {data.destination}
            </div>
          </div>

        </div>

        <div className="flex flex-wrap gap-4 border-t pt-3 text-sm">
          <span>
            {visits(data).length} hotspots ·{" "}
            {distance(data).toFixed(2)} km ·{" "}
            {formatDuration(schedule(roadTime))} driving
          </span>

          <span className="text-slate-500">
            {saved ? "Saved itinerary" : "Proposed itinerary"}
          </span>
        </div>

      </div>

      <div className="rounded-2xl border bg-white p-4 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">
              {saved || source.status === "verified"
                ? "Finalized Timeline"
                : "Proposed Timeline"}
            </h3>

            <span className="text-xs text-slate-600">
              Visits {formatDuration(schedule(visits(data)))} ·
              Drive {formatDuration(schedule(roadTime))} ·
              {" "}{distance(data).toFixed(2)} km
            </span>
          </div>

          <div className="flex flex-wrap gap-2">

            <Button
              type="button"
              variant="outline"
              onClick={refresh}
              className="rounded-xl"
            >
              <Sparkles className="mr-2 h-4 w-4" />
              Recheck Entire Trip
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={!data.mapStops?.length}
              onClick={() => setShowMap(true)}
              className="rounded-xl"
            >
              {`Show map for Day ${source.day}`}
            </Button>
            {smartAdd && <Button type="button" className="bg-violet-700 text-white hover:bg-violet-800" onClick={smartAdd}><Sparkles className="mr-2 h-4 w-4" />AI Smart Add</Button>}

          </div>

        </div>





                {showMap && !!data.mapStops?.length && (
          <Dialog open={showMap} onOpenChange={setShowMap}>
            <DialogContent
              overlayClassName="z-[1160]"
              className="z-[1161] flex h-[90dvh] w-[96vw] max-w-none flex-col gap-3 overflow-hidden rounded-xl p-5"
              hideClose
            >
              <div className="flex shrink-0 items-center justify-between border-b pb-3">
                <div>
                  <DialogTitle>
                    Route map · Day {source.day}
                  </DialogTitle>
                  <DialogDescription>
                    {saved ? "Saved route" : "Proposed route"}
                  </DialogDescription>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => setShowMap(false)}
                >
                  Close map ×
                </Button>
              </div>

              <div className="min-h-0 flex-1 overflow-auto">
                <ProposedRouteMap
              expanded
              saved={saved}
              stops={data.mapStops}
              selectedIds={source.added}
              roads={(saved ? source.beforeRoads : source.roads) ?? null}
              clock={clock}
              onRetry={refresh}
            />
              </div>
            </DialogContent>
          </Dialog>
        )}

        <ol className="relative ml-3 mt-5 space-y-2 border-l-2 border-violet-200 pl-5">

          {data.timeline.map((row, i) => {
            const visit = row.kind === "Visit";
            const drive = row.kind === "Drive" || row.km != null;
            const id = visit ? row.hotspotId : undefined;

            const added =
              !saved && id != null && source.added.includes(id);

            const moved =
              id != null &&
              (saved ? source.movedOut : source.movedIn).includes(id);

            return (
              <li
                key={i}
                className={`relative grid min-h-11 grid-cols-1 items-center gap-2 rounded-xl px-3 py-3 text-sm sm:grid-cols-[110px_minmax(0,1fr)_90px_120px] ${
                  added
                    ? "bg-emerald-50 text-emerald-900"
                    : moved
                      ? "bg-blue-50 text-blue-900"
                      : drive
                        ? "bg-violet-50 text-slate-700"
                        : "bg-white text-slate-900"
                }`}
              >

                {!drive && (
                  <span className="absolute -left-[29px] top-4 h-4 w-4 rounded-full border-[3px] border-violet-600 bg-white" />
                )}

                <span className="whitespace-nowrap font-bold tabular-nums text-violet-950">
                  {clock(row.start)}–{clock(row.end)}
                </span>

                <div className="flex min-w-0 flex-wrap items-center gap-2 font-semibold">

                  {drive && <Car className="h-4 w-4 shrink-0" />}

                  <span className="break-words">{row.name}</span>

                  {added && (
                    <strong className="rounded bg-emerald-100 px-2 py-1 text-xs">
                      NEW
                    </strong>
                  )}

                  {moved && (
                    <strong className="rounded bg-blue-100 px-2 py-1 text-xs">
                      {saved ? "MOVED OUT" : "MOVED IN"}
                    </strong>
                  )}

                </div>

                <span className="text-xs">
                  {row.km != null ? `${row.km.toFixed(2)} km` : ""}
                </span>

                <span className="text-xs sm:text-right">
                  {formatDuration(duration(row.start, row.end))}
                  {drive ? " drive" : ""}
                </span>

              </li>
            );
          })}

        </ol>

        <div className="mt-5 border-t pt-4">

          <RouteSummary metrics={{
            arrival: end,
            km: roadTime.length ? distance(data) : null,
            driveMinutes: roadTime.length ? schedule(roadTime) : null,
            waitingMinutes: schedule(waits),
            marginMinutes: end == null ? null : data.deadline - end
          }} />

          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
            <span>
              Target {clock(data.target)} · Cutoff {clock(data.deadline)}
            </span>

            {data.entry != null && data.parking != null && (
              <span>
                Entry {money.format(data.entry)} ·
                Parking {money.format(data.parking)}
              </span>
            )}
          </div>

        </div>

      </div>

    </section>
  );
}
function Comparison({ day, days, refresh, launch, apply, canApply, retained, choose }: { day: TripDay; days: TripDay[]; refresh: () => void; launch?: () => void; apply?: (day: number) => void; canApply: boolean; retained: boolean; choose: (day: number) => void }) {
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
      {after && view !== "after" && <Timeline heading={view === "compare" ? "Current Route" : ""}
        data={before} source={day} saved refresh={refresh} choose={() => choose(day.day)} retained={retained} smartAdd={!after ? launch : undefined} />}
      {(!after || view !== "before") && <Timeline heading={after && view === "compare" ? "Proposed Route" : ""}
        data={after ?? before} source={day} saved={!after} refresh={refresh} choose={() => choose(day.day)} retained={retained} smartAdd={launch} apply={() => apply?.(day.day)} canApply={canApply && !!after && (day.status === "verified" || day.status === "provisional")} />}
    </div>
  </div>;
}

function Overview({ trip, requestedId, refresh, selectedDay, launch, apply, canApply, retainedDays, choose }: { trip: TripPreview; requestedId?: number; refresh: () => void; selectedDay?: number; launch?: (day: number) => void; apply?: (day: number) => void; canApply: boolean; retainedDays: number[]; choose: (day: number) => void }) {
  const { days } = trip;
  const requested = requestedId && days.find(d => d.added.includes(requestedId) || d.movedIn.includes(requestedId));
  const [item, setItem] = useState(days.find(d => d.day === selectedDay) || requested || days.find(d => d.after) || days[0]);
  const panel = useRef<HTMLDivElement>(null);
  return <>

    {!!trip.warnings.length && <details className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 p-2 text-sm"><summary>Planning warnings ({trip.warnings.length})</summary><ul className="max-h-24 list-disc overflow-auto pl-5">{trip.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></details>}
    {requestedId && <p className="text-sm">{requested ? `Your selected stop is proposed on Day ${requested.day}.`
      : "No placement found for your selected stop."}</p>}

    <div className="grid gap-4 min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)]">
      <nav aria-label="Travel days" className="flex min-w-0 gap-2 overflow-x-auto pb-1 flex-row shrink-0">
        {days.map(d => <button key={d.day} type="button" aria-pressed={d.day === item.day}
          onClick={() => { setItem(d); if (panel.current) panel.current.scrollTop = 0; }}
          className={`min-w-[150px] shrink-0 rounded-xl border px-3 py-2 text-left text-sm lg:w-auto ${item.day === d.day
            ? "border-violet-600 bg-violet-50" : "bg-white hover:border-violet-400"}`}>
          <strong>Day {d.day}</strong>
          <span className="mt-1 block truncate">{d.before.pickup} → {d.before.destination}</span>
          <span className="text-xs text-slate-600">{retainedDays.includes(d.day) ? "✓ Current Route Selected" : status[d.status]}
            {d.added.length > 0 && ` · ${d.added.length} new`}
            {!!(d.movedIn.length || d.movedOut.length) && " · Moved"}
          </span>
        </button>)}
      </nav>
      <div ref={panel} className="min-w-0 overflow-y-auto pr-2">
        <Comparison key={item.day} day={item} days={days} refresh={refresh} launch={launch ? () => launch(item.day) : undefined} apply={apply} canApply={canApply} retained={retainedDays.includes(item.day)} choose={choose} />
      </div>
    </div>
  </>;
}

export type TripLauncher = { open: (requestedId?: number) => void };
export const WholeTripAction = forwardRef<TripLauncher, { plan: number; quote: string; hideLauncher?: boolean; workflow?: SmartWorkflow; routeForDay?: (day: number) => number | undefined; onSaved?: () => void }>(function WholeTripAction({ plan, quote, hideLauncher = false, workflow, routeForDay, onSaved }, ref) {
  const [request, setRequest] = useState<{ requestedId?: number; flexible: boolean; retainedDays?: number[] } | null>(null);
  const [trip, setTrip] = useState<TripPreview>();
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<{ day: number; route: number }>();
  const [returnDay, setReturnDay] = useState<number>();
  const [applyDay, setApplyDay] = useState<number>();
  const [saving, setSaving] = useState(false);
  const proposedIds = new Set(trip?.days.flatMap(day => visits(day.after ?? day.before)
    .map(row => row.hotspotId).filter((id): id is number => typeof id === "number")) ?? []);
  const removedVisits = trip?.days.flatMap(day => visits(day.before)
    .filter(row => typeof row.hotspotId === "number" && !proposedIds.has(row.hotspotId))
    .map(row => ({ id: row.hotspotId as number, name: row.name, day: day.day }))) ?? [];
  const approvedRemovals = [...new Set(removedVisits.map(row => row.id))].sort((a, b) => a - b);
  async function save() {
    if (!trip || !request || applyDay == null || saving || !trip.canReview) return;
    setSaving(true);
    setError("");
    try {
      await api(`itineraries/${plan}/whole-trip/apply`, { method: "POST", cache: "no-store",
        redirectOnForbidden: false, body: { fingerprint: trip.fingerprint, proposalHash: trip.proposalHash,
          day: applyDay, ...(request.retainedDays?.length && { retainedDays: request.retainedDays }), ...(request.flexible && { flexible: true, confirmedFlexible: true }), ...(request.requestedId && { requestedId: request.requestedId }), approvedRemovals } });
      setApplyDay(undefined);
      setRequest(null);
      (onSaved ?? (() => window.location.reload()))();
    } catch (reason) {
      setApplyDay(undefined);
      setError(reason instanceof Error ? reason.message : "Unable to save. Refresh the proposed route and try again.");
    } finally { setSaving(false); }
  }
  function open(requestedId?: number, flexible = false, retainedDays: number[] = []) {
    setTrip(undefined);
    setError("");
    setRequest({ requestedId, flexible, retainedDays });
  }
  useImperativeHandle(ref, () => ({ open: requestedId => { setReturnDay(undefined); open(requestedId); } }), []);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { requestedId, flexible, retainedDays } = request;
    api(`itineraries/${plan}/whole-trip/preview`, { method: "POST", signal: controller.signal, cache: "no-store",
      redirectOnForbidden: false, body: { ...(requestedId && { requestedId }), ...(flexible && { flexible }), ...(retainedDays?.length && { retainedDays }) } })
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
  const refresh = () => open(request?.requestedId, request?.flexible, request?.retainedDays);
  function choose(day: number) {
    if (!request || saving) return;
    const retained = request.retainedDays ?? [];
    const selected = retained.includes(day);
    if (!window.confirm(selected ? `Allow optimization of Day ${day} again?` : `Keep the saved route for Day ${day}? Other proposals will be recalculated.`)) return;
    setReturnDay(day);
    open(request.requestedId, request.flexible, selected ? retained.filter(n => n !== day) : [...retained, day].sort((a,b) => a-b));
  }
  const launch = workflow?.commitElastic && workflow.elasticSmartAddV3 === ELASTIC_CONTRACT_VERSION && !workflow.busy && routeForDay ? (day: number) => {
    const route = routeForDay(day);
    if (!route) { setError("No matching saved route. Reload the itinerary."); return; }
    setReturnDay(day);
    setEditor({ day, route });
  } : undefined;
  return <Dialog open={!!request} onOpenChange={value => { if (value) { setReturnDay(undefined); open(); } else if (!saving) { setRequest(null); setReturnDay(undefined); setApplyDay(undefined); setEditor(undefined); } }}>
    {!hideLauncher && <DialogTrigger asChild>
      <Button type="button" size="sm" variant="outline" className="h-8 text-violet-800 hover:text-violet-950">
        <Route className="mr-2 h-4 w-4" />Optimize Entire Trip
      </Button>
    </DialogTrigger>}
    <DialogContent overlayClassName="z-[1120]" className="z-[1121] flex h-[100dvh] w-screen max-w-none rounded-none flex-col gap-3 overflow-hidden p-4 sm:p-6">
      <div className="shrink-0 pr-8">
        <DialogTitle>Optimize Entire Trip</DialogTitle>
        <DialogDescription className="mt-1">{quote} · Review the proposed itinerary before saving.</DialogDescription>
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 accent-violet-700" checked={!!request?.flexible}
            onChange={event => open(request?.requestedId, event.target.checked, request?.retainedDays)} />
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
      {trip && <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
        <Overview trip={trip} requestedId={request?.requestedId} refresh={refresh} selectedDay={returnDay} launch={launch} apply={setApplyDay} canApply={trip.canReview && !saving} retainedDays={request?.retainedDays ?? []} choose={choose} />
      </div>}
      <Dialog open={applyDay != null} onOpenChange={value => { if (!value && !saving) setApplyDay(undefined); }}>
        <DialogContent overlayClassName="z-[1140]" className="z-[1141] max-w-lg">
          <DialogTitle>Save all affected proposed days?</DialogTitle>
          <DialogDescription>The proposed itinerary updates {trip?.days.filter(day => day.after).length ?? 0} day(s) together.
            Your itinerary will refresh after saving.</DialogDescription>
          {request?.flexible && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <strong>Confirm revised departure and lunch availability for every affected day.</strong>
            <ul className="mt-2 list-disc pl-5">{trip?.days.filter(day => day.after && day.status === "provisional").map(day => <li key={day.day}>Day {day.day}: {day.reason}</li>)}</ul>
            By clicking Confirm and save, you confirm these arrangements are available.
          </div>}
          {!!removedVisits.length && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <strong>Visits that will be removed</strong>
            <ul className="mt-2 list-disc pl-5">{removedVisits.map(row =>
              <li key={`${row.day}-${row.id}`}>Day {row.day}: {row.name}</li>)}</ul>
          </div>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setApplyDay(undefined)}>Cancel</Button>
            <Button type="button" disabled={saving} onClick={save}>{saving ? "Saving…" : "Confirm and save"}</Button>
          </div>
        </DialogContent>
      </Dialog>
      {editor && workflow && <Dialog open onOpenChange={value => { if (!value && !workflow.busy) { setEditor(undefined); refresh(); } }}>
        <DialogContent overlayClassName="z-[1140]" className="z-[1141] flex h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0" hideClose onPointerDownOutside={event => event.preventDefault()}>
          <DialogTitle className="sr-only">Edit saved day with AI Smart Add</DialogTitle>
          <DialogDescription className="sr-only">Changes are saved to the current itinerary before recalculating the whole-trip proposal.</DialogDescription>
          <ElasticSmartAddPanel plan={plan} route={editor.route} day={editor.day} workflow={workflow} close={() => { setEditor(undefined); refresh(); }} />
        </DialogContent>
      </Dialog>}
    </DialogContent>
  </Dialog>;
});
