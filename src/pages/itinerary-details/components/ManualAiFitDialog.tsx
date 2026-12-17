import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AttemptTimelinePreview } from "@/components/itinerary/manual-fit/ManualFitHerePreviewDialog";
import { api } from "@/lib/api";
import { ProposedRouteMap, type MapStop, type RoadShape } from "./ProposedRouteMap";

type TimelineRow = { kind: string; name: string; start: number; end: number; km: number | null; conflict?: string;
  hotspotId?: number; openingWindows?: { start: number; end: number }[]; hoursStatus?: string };
type Day = { day: number; mapStops?: MapStop[]; entry: number; parking: number; arrival: number | null; plannedArrival?: number;
  target: number; timeline: TimelineRow[] };
type AdmissionDay = { routeId: number; date: string };
type ConfirmedAdmission = { date: string; startTime: string; reference: string };
type FitDayResult = { day?: number; fits: boolean; status?: "fits" | "does_not_fit" | "cannot_verify" | "already_scheduled";
  detour?: { minutes: number; km: number; limitMinutes: number; limitKm: number }; attempt?: TimelineRow[];
  reason?: string; reasons: string[]; removed?: string[];
  order?: { id: number; name: string }[]; aiProposed?: boolean;
  admissionRequired?: AdmissionDay; admissionConfirmed?: boolean;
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

function DetourWarning({ detour }: { detour: NonNullable<FitDayResult["detour"]> }) {
  const metrics = [
    { name: "Driving time", unit: "min", value: detour.minutes, limit: detour.limitMinutes },
    { name: "Distance", unit: "km", value: detour.km, limit: detour.limitKm },
  ];
  return <section aria-label="Detour warning" className="rounded-lg border border-red-200 bg-red-50 p-3">
    <h4 className="font-semibold text-red-900">Detour exceeds the limit</h4>
    <p className="mb-2 text-sm text-slate-700">Extra driving compared with the direct route between required stops. Visit time is separate.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      {metrics.map(({ name, unit, value, limit }) => <div key={name} className={value > limit ? "text-red-800" : "text-slate-700"}>
        <strong>{name} +{value} {unit}</strong> · Limit {limit} {unit} · {value > limit
          ? <strong>{Math.round((value - limit) * 10) / 10} {unit} over</strong> : "Within limit"}
      </div>)}
    </div>
  </section>;
}

function DayWithoutFit({ day, selectedId, next, children }: { day: FitDayResult; selectedId: number; next?: boolean; children?: ReactNode }) {
  const status = day.status === "already_scheduled" ? "Already scheduled" :
    day.status === "cannot_verify" ? "Could not verify a fit" : "No verified fit found";
  return <section className="space-y-2">
    <h3 className="font-semibold">{day.day ? `Day ${day.day}${next ? " (next day)" : ""} · ${status}` : status}</h3>
    {day.detour && <DetourWarning detour={day.detour} />}
    {day.attempt?.length ? <>
      <p className="font-medium">Estimated timeline only. This route cannot be confirmed.</p>
      <AttemptTimelinePreview rows={timelineCards(day.attempt, day, selectedId)} label={`Day ${day.day} estimated route`} wrap />
    </> : null}
    <FitReasons reasons={day.reasons} />
    {!day.attempt?.length && !!day.order?.length && <p>Attempted order · {day.order.map(stop => stop.name).join(" → ")}</p>}
    {children}
  </section>;
}

function ConfirmAdmission({ day, date, busy, active, error, onCheck }: {
  day: number; date: string; busy: boolean; active: boolean; error?: string;
  onCheck: (admission: ConfirmedAdmission) => void;
}) {
  const id = useId();
  const [startTime, setStartTime] = useState("");
  const [reference, setReference] = useState("");
  const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(date + "T00:00:00Z"));
  return <form aria-label={`Confirm Day ${day} admission`} className="space-y-3 rounded-lg border p-3"
    onSubmit={event => {
      event.preventDefault();
      if (!busy && startTime && reference.trim()) onCheck({ date, startTime, reference: reference.trim() });
    }}>
    <p className="text-sm font-medium">Confirm existing admission · {dateLabel}</p>
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1">
        <label className="text-sm" htmlFor={`${id}-time`}>Entry time (local)</label>
        <Input id={`${id}-time`} type="time" required disabled={busy} value={startTime} onChange={event => setStartTime(event.target.value)} />
      </div>
      <div className="space-y-1">
        <label className="text-sm" htmlFor={`${id}-reference`}>Reservation reference</label>
        <Input id={`${id}-reference`} required maxLength={100} disabled={busy} value={reference} onChange={event => setReference(event.target.value)} />
      </div>
      <Button type="submit" disabled={busy || !startTime || !reference.trim()}>
        {active ? "Checking…" : `Check Day ${day} fit`}
      </Button>
    </div>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function openingHours(row: TimelineRow) {
  if (row.kind !== "Visit") return undefined;
  if (row.hoursStatus === "closed") return "Closed";
  if (!row.openingWindows?.length) return "Unavailable";
  if (row.openingWindows.some(w => w.start === 0 && w.end === 1440)) return "Open 24 hours";
  return row.openingWindows.map(w => `${clock(w.start)}–${clock(w.end)}`).join(", ");
}

function timelineCards(rows: TimelineRow[], proposal: FitDayResult, selectedId: number) {
  const remainingVisits = [...(proposal.order ?? [])];
  return rows.map(row => {
    const drive = row.kind === "Drive";
    const title = drive && !/transfer|^travel$/i.test(row.name) ? `Travel to ${row.name}` : row.name;
    const index = row.kind === "Visit" ? remainingVisits.findIndex(stop => row.hotspotId != null ? stop.id === row.hotspotId : stop.name === row.name) : -1;
    const visit = index >= 0 ? remainingVisits.splice(index, 1)[0] : undefined;
    const inserted = row.kind === "Visit" && (row.hotspotId ?? visit?.id) === selectedId;
    return {
      type: row.kind, name: title,
      timeRange: `${clock(row.start)}–${clock(row.end)}${row.km != null ? ` · ${row.km} km` : ""}`,
      operatingHours: openingHours(row), hasConflict: !!row.conflict, conflictLabel: row.conflict,
      isInserted: inserted, isDetour: inserted && !!proposal.detour,
    };
  });
}

export function ManualAiFitDialog({ name, selectedId, planId, result, failure, onClose }: {
  name: string; selectedId: number; planId: number; result?: ManualFitResult; failure?: string; onClose: () => void;
}) {
  const [confirmedRemoval, setConfirmedRemoval] = useState(false);
  const [acceptedDetour, setAcceptedDetour] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [roads, setRoads] = useState<RoadShape[] | null>();
  const roadPending = useRef(false);
  const [checked, setChecked] = useState<{ routeId: number; result: FitDayResult }>();
  const [admissionPending, setAdmissionPending] = useState<number>();
  const [admissionError, setAdmissionError] = useState<{ routeId: number; message: string }>();
  const useCheck = (day?: FitDayResult) => checked && day?.admissionRequired?.routeId === checked.routeId ? checked.result : day;
  const currentDay = useCheck(result), nextDay = useCheck(result?.nextDay);
  const proposal = currentDay?.review?.after?.length ? currentDay : nextDay;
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
  const checkAdmission = async (routeId: number, admission: ConfirmedAdmission) => {
    if (admissionPending !== undefined) return;
    setAdmissionPending(routeId);
    setAdmissionError(undefined);
    try {
      const data = await api(`itineraries/${planId}/manual-ai-fit/routes/${routeId}/preview`, {
        method: "POST", body: { selectedHotspotId: selectedId, admission }, redirectOnForbidden: false,
      }) as FitDayResult;
      setChecked({ routeId, result: data });
    } catch (err) {
      setAdmissionError({ routeId, message: err instanceof Error ? err.message : "Could not check the confirmed entry time." });
    } finally {
      setAdmissionPending(undefined);
    }
  };
  const admissionForm = (original?: FitDayResult) => {
    const admission = original?.admissionRequired;
    if (!admission || !original.day || after) return null;
    return <ConfirmAdmission day={original.day} date={admission.date}
      busy={admissionPending !== undefined} active={admissionPending === admission.routeId}
      error={admissionError?.routeId === admission.routeId ? admissionError.message : undefined}
      onCheck={confirmation => void checkAdmission(admission.routeId, confirmation)} />;
  };
  const routeCards = after && proposal && timelineCards(after.timeline, proposal, selectedId);
  const needsConsent = (!!removed.length && !confirmedRemoval) || (!!proposal?.detour && acceptedDetour !== review?.id);
  const confirm = async () => {
    if (!review || !after || saving || needsConsent) return;
    setSaving(true);
    try {
      await api(`itineraries/${planId}/manual-ai-fit/reviews/${review.id}/confirm`, {
        method: "POST", body: { confirmed: true, acknowledgeReplacement: confirmedRemoval, ...(proposal?.detour && { acknowledgeDetour: acceptedDetour === review.id }) } });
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
          {currentDay && !currentDay.fits && <DayWithoutFit day={currentDay} selectedId={selectedId}>{admissionForm(result)}</DayWithoutFit>}
          {nextDay && !after && <DayWithoutFit day={nextDay} selectedId={selectedId} next>{admissionForm(result.nextDay)}</DayWithoutFit>}
          {(currentDay?.fits || nextDay?.fits) && !after && <p>Reopen the itinerary to review the current route.</p>}
          {after && <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{`Day ${after.day}${proposal === nextDay ? " (next day)" : ""} · Verified timeline`}</h3>
              {!!mapStops?.length && <Button type="button" variant="outline" size="sm" aria-expanded={mapOpen}
                aria-controls="fit-route-map" onClick={() => { if (!mapOpen) void loadRoads(); setMapOpen(open => !open); }}>
                {mapOpen ? "Hide Map" : "Show Map"}
              </Button>}
            </div>
            {proposal?.detour && <DetourWarning detour={proposal.detour} />}
            <p>
              {selectedVisit
                ? <>{name} fits from {visitClock(selectedVisit.start)} to {visitClock(selectedVisit.end)}.</>
                : <>{name} fits on Day {after.day}.</>}
              {arrival != null && <> The route reaches the destination at {visitClock(arrival)}, within the {visitClock(after.target)} target.</>}
              {!removed.length && <> The plan keeps the scheduled visits.</>}
            </p>
            {proposal?.admissionConfirmed && <p>Entry time checked using the reservation you provided.</p>}
            <FitReasons reasons={proposal?.reasons ?? []} />
            {proposal?.aiProposed && proposal.reason && <p>{proposal.reason}</p>}
            {!!mapStops?.length && mapOpen && <ProposedRouteMap stops={mapStops} roads={roads} onRetry={loadRoads}
              selectedId={selectedId} overLimit={!!proposal?.detour} clock={clock} />}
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
      <div className="flex flex-wrap items-center justify-end gap-2">
        {after && proposal?.detour && review && <label className="mr-auto flex items-center gap-2 text-sm font-medium text-red-800">
          <input type="checkbox" disabled={saving} checked={acceptedDetour === review.id}
            onChange={event => setAcceptedDetour(event.target.checked ? review.id : undefined)} />
          I accept the extra driving beyond the detour limit for Day {after.day}.
        </label>}
        <Button variant="outline" disabled={saving} onClick={onClose}>Close</Button>
        {after && <Button disabled={saving || needsConsent} onClick={() => void confirm()}>
          {saving ? "Saving…" : proposal?.admissionConfirmed || (currentDay?.detour && proposal === nextDay) ? `Add to Day ${after.day}` : "Confirm this route"}</Button>}</div>
    </DialogContent>
  </Dialog>;
}
