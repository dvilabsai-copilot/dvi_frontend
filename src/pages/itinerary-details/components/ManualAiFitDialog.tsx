import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";

type Day = { entry: number; parking: number; arrival: number | null; target: number; timeline: {
  kind: string; name: string; start: number; end: number; km: number | null }[] };
export type ManualFitResult = { fits: boolean; reason?: string; reasons: string[]; removed?: string[];
  order?: { id: number; name: string }[]; aiProposed?: boolean;
  review?: { id: number; state: string; after?: Day[]; before?: Day[] } };
const clock = (m: number) => [Math.floor(m / 60), m % 60].map(part => String(part).padStart(2, "0")).join(":");
const amount = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function ManualAiFitDialog({ name, planId, result, failure, onClose }: {
  name: string; planId: number; result?: ManualFitResult; failure?: string; onClose: () => void;
}) {
  const [confirmedRemoval, setConfirmedRemoval] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const after = result?.review?.after?.[0], before = result?.review?.before?.[0];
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
    <DialogContent className="z-[270] flex max-h-[90vh] w-[95vw] max-w-3xl flex-col" overlayClassName="z-[265]">
      <DialogTitle>Find fit with AI</DialogTitle>
      <DialogDescription>{name}</DialogDescription>
      <div className="min-h-0 space-y-4 overflow-y-auto" aria-live="polite">
        {failure ? <p role="alert">{failure}</p> : !result ? <p>Checking route options, travel and opening hours…</p> : <>
          <h3 className="font-semibold">{after ? "Validated route" : "No verified fit found"}</h3>
          {result.reason && <p>{result.reason}</p>}
          {!after && result.order?.length ? <p>Attempted order · {result.order.map(stop => stop.name).join(" → ")}</p> : null}
          {result.reasons.length > 0 && <ul className="list-disc space-y-1 pl-5">{result.reasons.map((reason, i) => <li key={i}>{reason}</li>)}</ul>}
          {after && <ol className="divide-y rounded-lg border">{after.timeline.map((row, i) =>
            <li key={i} className="grid grid-cols-[7rem_1fr] gap-2 px-3 py-2 text-sm">
              <span className="tabular-nums">{clock(row.start)}–{clock(row.end)}</span>
              <span>{row.name}{row.km !== null ? ` · ${row.km} km` : ""}</span>
            </li>)}</ol>}
          {after && before && <p>Entry {amount(before.entry)} → {amount(after.entry)} · Parking {amount(before.parking)} → {amount(after.parking)}
            {after.arrival !== null && <> · Arrival {clock(after.arrival)} (target {clock(after.target)})</>}</p>}
          {!!result.removed?.length && after && <label className="flex items-center gap-2"><input type="checkbox" checked={confirmedRemoval}
            onChange={event => setConfirmedRemoval(event.target.checked)} />Replace {result.removed.join(", ")}</label>}
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={onClose}>Close</Button>
        {after && <Button disabled={saving || (!!result?.removed?.length && !confirmedRemoval)} onClick={() => void confirm()}>
          {saving ? "Saving…" : "Confirm this route"}</Button>}</div>
    </DialogContent>
  </Dialog>;
}
