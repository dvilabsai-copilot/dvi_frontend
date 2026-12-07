import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Draft = { kind: "daily"; id: number; day: number } | { kind: "stay"; id: number };
type Segment = { kind: string; name: string; start: number; end: number; km: number | null; road: number | null };
type Day = { day: number; date: string; route: { from: string; to: string }; target: number; deadline: number; arrival: number | null;
  pickup: string; destination: string; warnings: string[]; timeline: Segment[]; entry: number; parking: number };
type Review = { state: "review"; id: number; expiresAt: string; before: Day[]; after: Day[] };
type Result = { state: "applied" | "rolled-back"; id: number; duplicate?: boolean };
type History = { id: number; kind: string; actor_id: number; created_at: string };
const options = { cache: "no-store", redirectOnForbidden: false } as const;
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
function clock(minute: number | null) {
  if (minute === null) return "—";
  const seconds = Math.round(minute * 60);
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60];
  if (seconds % 60) parts.push(seconds % 60);
  return parts.map(part => String(part).padStart(2, "0")).join(":");
}

function Timeline({ title, day }: { title: string; day: Day }) {
  const km = day.timeline.reduce((sum, segment) => sum + (segment.km ?? 0), 0);
  const drive = day.timeline.reduce((sum, segment) => sum + (segment.km === null ? 0 : segment.end - segment.start), 0);
  return <section className="min-w-0 rounded-lg border bg-white p-3">
    <h5 className="font-semibold text-slate-900">{title}</h5>
    <p className="mt-1 text-xs text-slate-700">{day.pickup} → {day.destination}</p>
    <p className="mt-1 text-xs tabular-nums text-slate-700">
      Arrival {clock(day.arrival)} · {km.toFixed(1)} km · {Math.round(drive)} min driving
    </p>
    <ol className="mt-3 divide-y text-xs">
      {day.timeline.map((segment, index) => <li key={index} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 py-2">
        <span className="whitespace-nowrap tabular-nums">{clock(segment.start)}{segment.start === segment.end ? "" : `–${clock(segment.end)}`}</span>
        <span className="break-words">{segment.kind} · {segment.name}
          {segment.km !== null && <span className="block text-slate-600">{segment.km.toFixed(1)} km · {segment.road} min road estimate</span>}
        </span>
      </li>)}
    </ol>
    <p className="mt-2 border-t pt-2 text-xs">Sightseeing entry {currency.format(day.entry)} · Parking {currency.format(day.parking)}</p>
  </section>;
}

export function ItineraryOptimizationApproval({ quoteId, draft, disabled }: { quoteId: string; draft?: Draft; disabled?: boolean }) {
  if (window.location.hostname !== "staging.dvi.travel") return null;
  return <ApprovalActions key={draft ? `${draft.kind}:${draft.id}` : quoteId} quoteId={quoteId} draft={draft} disabled={disabled} />;
}

function ApprovalActions({ quoteId, draft, disabled }: { quoteId: string; draft?: Draft; disabled?: boolean }) {
  const [review, setReview] = useState<Review | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<History[] | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [undo, setUndo] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = `itineraries/${encodeURIComponent(quoteId)}/optimization-approval`;
  const post = (path: string, body: object) => api(`${base}/${path}`, { ...options, method: "POST", body });
  const getHistory = () => api(`${base}/history`, options) as Promise<History[]>;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The quotation request failed.");
    } finally {
      setBusy(false);
    }
  }
  async function startReview() {
    if (!draft) return;
    const next = await post("review", draft) as Review | Result;
    if (next.state === "review") { setReview(next); setAcknowledged(false); }
    else setResult(next);
  }
  async function save(path: string) {
    const next = await post(path, { confirmed: true }) as Result;
    setResult(next);
    setReview(null);
    setUndo(null);
    if (history) setHistory(await getHistory());
  }

  return <section className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm" aria-label="Quotation approval">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-semibold text-slate-900">Quotation approval</h4>
      <div className="flex flex-wrap gap-2">
        {!review && draft && !result && <Button size="sm" disabled={busy || disabled} onClick={() => void run(startReview)}>Review and apply</Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => setHistory(await getHistory()))}>Application history</Button>
      </div>
    </div>
    {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-2 text-red-900">{error}</p>}
    {result && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50 p-2">
      <span>{result.state === "rolled-back" ? "Previous itinerary restored" : result.duplicate ? "Draft already applied" : "Itinerary saved"} · Revision #{result.id}</span>
      <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload saved itinerary</Button>
    </div>}
    {review && <>
      <p className="text-xs text-slate-700">Review the saved and proposed timelines for {quoteId}. Confirmation updates the saved quotation.</p>
      {review.after.map((after, index) => <div key={after.day} className="space-y-2">
        <h5 className="font-semibold">Day {after.day} · {after.date} · {after.route.from} to {after.route.to}</h5>
        <p className="text-xs">Arrival target {clock(after.target)} · Saved cutoff {clock(after.deadline)}</p>
        <div className="grid gap-2 lg:grid-cols-2">
          <Timeline title="Saved itinerary" day={review.before[index]} />
          <Timeline title="Proposed itinerary" day={after} />
        </div>
        {after.warnings.length > 0 && <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
          {after.warnings.map(warning => <li key={warning}>{warning}</li>)}
        </ul>}
      </div>)}
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
        <span>I reviewed the comparison and any timing warnings. Apply this schedule to {quoteId}.</span>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setReview(null)}>Cancel</Button>
        <Button size="sm" disabled={busy || disabled || !acknowledged} onClick={() => void run(() => save(`reviews/${review.id}/apply`))}>
          {busy ? "Checking and saving…" : "Approve and apply"}
        </Button>
      </div>
    </>}
    {history && <div className="space-y-2 border-t pt-2">
      {!history.length && <p>No itinerary applications yet.</p>}
      {history.length > 0 && <ul className="space-y-2">{history.map((row, index) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
        <span>#{row.id} · {row.kind === "apply" ? "Applied" : "Restored"} · Admin #{row.actor_id} · {new Date(row.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
        {index === 0 && row.kind === "apply" && undo !== row.id && <Button size="sm" variant="outline" disabled={busy || disabled}
          onClick={() => setUndo(row.id)}>Review rollback</Button>}
      </li>)}</ul>}
      {undo !== null && <div className="space-y-2 rounded border bg-white p-2">
        <p>Restore the itinerary saved before revision #{undo}?</p>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setUndo(null)}>Cancel</Button>
          <Button size="sm" disabled={busy || disabled} onClick={() => void run(() => save(`applications/${undo}/rollback`))}>Confirm rollback</Button>
        </div>
      </div>}
    </div>}
  </section>;
}
