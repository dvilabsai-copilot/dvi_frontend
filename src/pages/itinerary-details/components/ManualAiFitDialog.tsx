import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AttemptTimelinePreview } from "@/components/itinerary/manual-fit/ManualFitHerePreviewDialog";
import { api } from "@/lib/api";
import { ProposedRouteMap, type MapStop, type RoadShape } from "./ProposedRouteMap";

type TimelineRow = { kind: string; name: string; start: number; end: number; km: number | null;
  hotspotId?: number; openingWindows?: { start: number; end: number }[]; hoursStatus?: string };
type Day = { day: number; mapStops?: MapStop[]; entry: number; parking: number; arrival: number | null; plannedArrival?: number;
  target: number; timeline: TimelineRow[] };
type FitDayResult = { day?: number; fits: boolean; status?: "fits" | "does_not_fit" | "cannot_verify" | "already_scheduled";
  reason?: string; reasons: string[]; removed?: string[];
  order?: { id: number; name: string }[]; aiProposed?: boolean;
  review?: { id: number; state: string; after?: Day[]; before?: Day[] } };
export type ManualFitResult = FitDayResult & { nextDay?: FitDayResult };
const clock = (m: number) => [Math.floor(m / 60), m % 60].map(part => String(part).padStart(2, "0")).join(":");
const amount = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

function visitClock(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour % 24 < 12 ? "AM" : "PM"}`;
}

function FitReasons({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return <ul className="list-disc space-y-1 pl-5">
    {reasons.map((reason, i) => <li key={i}>{reason}</li>)}
  </ul>;
}

function DayWithoutFit({ day, next }: { day: FitDayResult; next?: boolean }) {
  const status = day.status === "already_scheduled" ? "Already scheduled" :
    day.status === "cannot_verify" ? "Could not verify a fit" : "No verified fit found";
  return <section className="space-y-2">
    <h3 className="font-semibold">{day.day ? `Day ${day.day}${next ? " (next day)" : ""} · ${status}` : status}</h3>
    <FitReasons reasons={day.reasons} />
    {!!day.order?.length && <p>Attempted order · {day.order.map(stop => stop.name).join(" → ")}</p>}
  </section>;
}

function openingHours(row: TimelineRow) {
  if (row.kind !== "Visit") return undefined;
  if (row.hoursStatus === "closed") return "Closed";
  if (!row.openingWindows?.length) return "Unavailable";
  if (row.openingWindows.some(w => w.start === 0 && w.end === 1440)) return "Open 24 hours";
  return row.openingWindows.map(w => `${clock(w.start)}–${clock(w.end)}`).join(", ");
}

export function ManualAiFitDialog({ name, selectedId, planId, result, failure, onClose }: {
  name: string; selectedId: number; planId: number; result?: ManualFitResult; failure?: string; onClose: () => void;
}) {
  const [confirmedRemoval, setConfirmedRemoval] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [roads, setRoads] = useState<RoadShape[] | null>();
  const roadPending = useRef(false);
  const proposal = result?.review?.after?.length ? result : result?.nextDay;
  const review = proposal?.review;
  const after = review?.after?.[0], before = review?.before?.[0];
  const mapStops = after?.mapStops;
  const selectedVisit = after?.timeline.find(row => row.kind === "Visit" && row.hotspotId === selectedId);
  const arrival = after?.plannedArrival ?? after?.arrival;
  const removed = proposal?.removed ?? [];
  const loadRoads = async () => {
    if (!review || roadPending.current || roads?.length) return;
    roadPending.current = true;
    setRoads(undefined);
    try {
      const data = await api(`itineraries/${planId}/manual-ai-fit/reviews/${review.id}/road-map`, { redirectOnForbidden: false });
      setRoads(mapStops && data?.legs?.length === mapStops.length - 1 ? data.legs : null);
    } catch {
      setRoads(null);
    } finally {
      roadPending.current = false;
    }
  };
  const [error, setError] = useState("");
  const remainingVisits = [...(proposal?.order ?? [])];
  const routeCards = after?.timeline.map(row => {
    const drive = row.kind === "Drive";
    const title = drive && !/transfer|^travel$/i.test(row.name) ? `Travel to ${row.name}` : row.name;
    const index = row.kind === "Visit" ? remainingVisits.findIndex(stop => row.hotspotId != null ? stop.id === row.hotspotId : stop.name === row.name) : -1;
    const visit = index >= 0 ? remainingVisits.splice(index, 1)[0] : undefined;
    return {
      type: row.kind,
      name: title,
      timeRange: `${clock(row.start)}–${clock(row.end)}${row.km != null ? ` · ${row.km} km` : ""}`,
      operatingHours: openingHours(row),
      isInserted: row.kind === "Visit" && (row.hotspotId ?? visit?.id) === selectedId,
    };
  });
  const confirm = async () => {
    if (!review || !after || saving) return;
    setSaving(true);
    try {
      await api(`itineraries/${planId}/manual-ai-fit/reviews/${review.id}/confirm`, {
        method: "POST", body: { confirmed: true, acknowledgeReplacement: confirmedRemoval } });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this route.");
      setSaving(false);
    }
  };
  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="z-[270] flex max-h-[90vh] w-[95vw] max-w-6xl flex-col" overlayClassName="z-[265]">
      <DialogTitle>Find fit with AI</DialogTitle>
      <DialogDescription>{name}</DialogDescription>
      <div className="min-h-0 min-w-0 space-y-4 overflow-y-auto" aria-live="polite">
        {failure ? <p role="alert">{failure}</p> : !result ? <p>Checking route options, travel and opening hours…</p> : <>
          {!result.fits && <DayWithoutFit day={result} />}
          {result.nextDay && !after && <DayWithoutFit day={result.nextDay} next />}
          {result.fits && !after && <p>Reopen the itinerary to review the current route.</p>}
          {after && <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{`Day ${after.day}${result.nextDay ? " (next day)" : ""} · Verified timeline`}</h3>
              {!!mapStops?.length && <Button type="button" variant="outline" size="sm" aria-expanded={mapOpen}
                aria-controls="fit-route-map" onClick={() => { if (!mapOpen) void loadRoads(); setMapOpen(open => !open); }}>
                {mapOpen ? "Hide Map" : "Show Map"}
              </Button>}
            </div>
            <p>
              {selectedVisit
                ? <>{name} fits from {visitClock(selectedVisit.start)} to {visitClock(selectedVisit.end)}.</>
                : <>{name} fits on Day {after.day}.</>}
              {arrival != null && <> The route reaches the destination at {visitClock(arrival)}, within the {visitClock(after.target)} target.</>}
              {!removed.length && <> The plan keeps the scheduled visits.</>}
            </p>
            <FitReasons reasons={proposal?.reasons ?? []} />
            {proposal?.aiProposed && proposal.reason && <p>{proposal.reason}</p>}
            {!!mapStops?.length && mapOpen && <ProposedRouteMap stops={mapStops} roads={roads} onRetry={loadRoads} selectedId={selectedId} clock={clock} />}
            {routeCards && <>
              <AttemptTimelinePreview rows={routeCards} label={`Day ${after.day} proposed route`} wrap />
              {!!removed.length && <section aria-label="Hotspots removed to fit this visit" className="space-y-2 rounded-lg border p-3">
                <h4 className="text-sm font-semibold">Hotspots removed to fit this visit</h4>
                  <ul className="list-disc space-y-1 pl-5 text-sm">{removed.map((stop, index) =>
                    <li key={index}>{stop}</li>)}</ul>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={confirmedRemoval} onChange={event => setConfirmedRemoval(event.target.checked)} />
                    I agree to remove {removed.length === 1 ? "this hotspot" : "these hotspots"}.
                  </label>
              </section>}
            </>}
            {before && <p>Entry {amount(before.entry)} → {amount(after.entry)} · Parking {amount(before.parking)} → {amount(after.parking)}</p>}
          </>}
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={onClose}>Close</Button>
        {after && <Button disabled={saving || (!!removed.length && !confirmedRemoval)} onClick={() => void confirm()}>
          {saving ? "Saving…" : "Confirm this route"}</Button>}</div>
    </DialogContent>
  </Dialog>;
}
