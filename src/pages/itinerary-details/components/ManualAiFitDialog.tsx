import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AttemptTimelinePreview } from "@/components/itinerary/manual-fit/ManualFitHerePreviewDialog";
import { api } from "@/lib/api";

type TimelineRow = { kind: string; name: string; start: number; end: number; km: number | null;
  hotspotId?: number; openingWindows?: { start: number; end: number }[]; hoursStatus?: string };
type Day = { day: number; route?: { from: string; to: string }; entry: number; parking: number; arrival: number | null; target: number; timeline: TimelineRow[] };
export type ManualFitResult = { fits: boolean; reason?: string; reasons: string[]; removed?: string[];
  order?: { id: number; name: string }[]; aiProposed?: boolean;
  review?: { id: number; state: string; after?: Day[]; before?: Day[] } };
const clock = (m: number) => [Math.floor(m / 60), m % 60].map(part => String(part).padStart(2, "0")).join(":");
const amount = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const trivandrum = /\b(?:trivandrum|thiruvananthapuram)\b/i;
const referenceMap = "/assets/maps/trivandrum-sightseeing.png";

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
  const [error, setError] = useState("");
  const after = result?.review?.after?.[0], before = result?.review?.before?.[0];
  const hasMap = after?.route && trivandrum.test(after.route.from) && trivandrum.test(after.route.to);
  const remainingVisits = [...(result?.order ?? [])];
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
    if (!result?.review || !after || saving) return;
    setSaving(true);
    try {
      await api(`itineraries/${planId}/manual-ai-fit/reviews/${result.review.id}/confirm`, {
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{after ? `Day ${after.day} · Proposed route` : "No verified fit found"}</h3>
            {hasMap && <Button type="button" variant="outline" size="sm" aria-expanded={mapOpen}
              aria-controls="fit-reference-map" onClick={() => setMapOpen(open => !open)}>
              {mapOpen ? "Hide Map" : "Show Map"}
            </Button>}
          </div>
          {hasMap && mapOpen && <figure id="fit-reference-map" className="overflow-hidden rounded-xl border bg-white">
            <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-sm">
              <span>Trivandrum reference map · Illustrative times and distances</span>
              <a href={referenceMap} target="_blank" rel="noreferrer" className="text-primary underline">Open full size</a>
            </figcaption>
            <img src={referenceMap} width={1512} height={912} className="block h-auto w-full"
              alt="Illustrated route from Trivandrum Airport through Padmanabhaswamy Temple, Napier Museum, Shangumugham Beach and Ganapathy Temple" />
          </figure>}
          {after && routeCards && <>
            <AttemptTimelinePreview rows={routeCards} label={`Day ${after.day} proposed route`} wrap />
            <section aria-label="Hotspots removed to fit this visit" className="space-y-2 rounded-lg border p-3">
              <h4 className="text-sm font-semibold">Hotspots removed to fit this visit</h4>
              {result.removed?.length ? <>
                <ul className="list-disc space-y-1 pl-5 text-sm">{result.removed.map((stop, index) =>
                  <li key={index}>{stop}</li>)}</ul>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={confirmedRemoval} onChange={event => setConfirmedRemoval(event.target.checked)} />
                  I agree to remove {result.removed.length === 1 ? "this hotspot" : "these hotspots"}.
                </label>
              </> : <p className="text-sm text-slate-600">No hotspots removed.</p>}
            </section>
          </>}
          {result.reason && <p>{result.reason}</p>}
          {!after && result.order?.length ? <p>Attempted order · {result.order.map(stop => stop.name).join(" → ")}</p> : null}
          {result.reasons.length > 0 && <ul className="list-disc space-y-1 pl-5">{result.reasons.map((reason, i) => <li key={i}>{reason}</li>)}</ul>}
          {after && before && <p>Entry {amount(before.entry)} → {amount(after.entry)} · Parking {amount(before.parking)} → {amount(after.parking)}
            {after.arrival !== null && <> · Arrival {clock(after.arrival)} (target {clock(after.target)})</>}</p>}
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={onClose}>Close</Button>
        {after && <Button disabled={saving || (!!result?.removed?.length && !confirmedRemoval)} onClick={() => void confirm()}>
          {saving ? "Saving…" : "Confirm this route"}</Button>}</div>
    </DialogContent>
  </Dialog>;
}
