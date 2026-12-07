import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { ItineraryOptimizationApproval } from "./ItineraryOptimizationApproval";

type Preference = "morning" | "evening" | null;
type Stop = { id: number; preference: Preference };
type Reason = { id: number; reason: string };
type Road = { minutes: number; km: number };
type Visit = { ref: string; name: string; kind: "visit" | "via" | "fixed" | "end"; start: number | null; end: number | null };
type Draft = {
  id: number;
  rootId: number;
  reused: boolean;
  revision: boolean;
  recalculated?: boolean;
  source: "ai" | "approved" | "rules" | "template";
  template?: { versionId: number; version: number; mode: "approved-order" | "adapted" };
  validationMode?: "current-data" | "stored-evidence";
  apiRequests: number;
  date: string;
  savedDate: string;
  origin: string;
  destination: string;
  start: number;
  deadline: number;
  departureKind: "flight" | "train" | "road" | null;
  departure: number | null;
  lunch: boolean;
  via: string[];
  fixed: { id: number; start: number; end: number; name: string }[];
  eligible: { id: number; name: string; priority: number; duration: number; preference: Preference; detourKm: number; detourMinutes: number }[];
  ineligible: (Reason & { name: string; admissionUnconfirmed?: boolean })[];
  recommendation: { sequence: Reason[]; additional: Reason[]; alternatives: (Reason & { insteadOf: number })[] };
  usage: { totalTokens: number; webSearchCalls: number; estimatedCostUsd: number | null } | null;
  autoAdded: number[];
  rejectedSuggestions: Reason[];
  validation: {
    status: "fits" | "verified" | "provisional" | "tight" | "conflict" | "unavailable";
    policy?: { target: number; minutes: number };
    admission?: (Reason & { name: string })[];
    lunchComparison?: { existingDeparture: number; existingArrival: number; illustrativeArrival: number; reason: string } | null;
    requested: Stop[];
    skipped: Reason[];
    blockers: string[];
    warnings: string[];
    direct: (Road & { arrival?: number; bufferedDriveMinutes?: number }) | null;
    saved: { stops: Visit[]; arrival: number | null; road: Road | null;
      scheduledDriveMinutes: number | null; recordedDriveMinutes: number | null; recordedKm: number | null;
      discrepancies: { start: number; end: number; recordedDriveMinutes: number }[] };
    proposed: { arrival: number; stops: (Visit & { id: number | null; fallback: boolean })[];
      road: Road | null; bufferedDriveMinutes: number; sightseeingMinutes?: number; commitmentMinutes?: number;
      waitingMinutes?: number; lunchMinutes?: number; freeMinutes?: number; arrivalMarginMinutes?: number } | null;
  };
};

const scheduleStatus: Record<Draft["validation"]["status"], string> = {
  fits: "Fits DVi schedule",
  verified: "Verified feasible",
  provisional: "Provisionally feasible",
  tight: "Tight schedule",
  conflict: "Schedule conflict",
  unavailable: "Validation unavailable",
};

const formatDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const formatNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const minutes = (value: number | null) => value === null ? "Unavailable" : `${formatNumber.format(value)} min`;
const roadText = (value: Road | null) => value === null ? "Unavailable" : `${minutes(value.minutes)} · ${formatNumber.format(value.km)} km`;
const time = (value: number | null) => {
  if (value === null) return "Unavailable";
  const hour = Math.floor(value / 60) % 24;
  return `${hour % 12 || 12}:${String(value % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}${value >= 1440 ? " next day" : ""}`;
};

function TravelComparison({ validation }: { validation: Draft["validation"] }) {
  const { saved, proposed, direct } = validation;
  return <section aria-label="Road and schedule comparison" className="rounded-lg border border-slate-200 bg-white px-4 py-3">
    <h3 className="text-sm font-semibold">Road and schedule comparison</h3>
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left text-xs sm:text-sm">
        <thead className="border-b text-slate-600"><tr><th scope="col" className="py-2 font-medium">Route</th>
          <th scope="col" className="px-2 py-2 text-right font-medium">OSRM road estimate</th>
          <th scope="col" className="py-2 text-right font-medium">Scheduled driving</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          <tr><th scope="row" className="py-2 font-medium">Direct transfer via required stops</th>
            <td className="px-2 text-right tabular-nums">{roadText(direct)}</td><td className="text-right">—</td></tr>
          <tr><th scope="row" className="py-2 font-medium">Saved sightseeing route</th>
            <td className="px-2 text-right tabular-nums">{roadText(saved.road)}</td>
            <td className="text-right tabular-nums">{minutes(saved.scheduledDriveMinutes)}</td></tr>
          <tr><th scope="row" className="py-2 font-medium">Proposed sightseeing route</th>
            <td className="px-2 text-right tabular-nums">{roadText(proposed?.road ?? null)}</td>
            <td className="text-right tabular-nums">{minutes(proposed?.bufferedDriveMinutes ?? null)}</td></tr>
        </tbody>
      </table>
    </div>
    <p className="mt-2 text-xs text-slate-600">OSRM uses each route’s own stop order without live traffic. Proposed driving includes DVi buffers.</p>
    {direct?.arrival != null && <p className="mt-1 text-xs text-slate-700">Buffered direct-transfer arrival · {time(direct.arrival)} · Excludes timed visits</p>}
    {saved.discrepancies.length > 0 && <details className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-700">
      <summary className="cursor-pointer font-medium">Saved drive-duration differences</summary>
      <ul className="mt-2 space-y-1">{saved.discrepancies.map((leg, index) =>
        <li key={index}>{time(leg.start)} – {time(leg.end)} scheduled · {minutes(leg.recordedDriveMinutes)} recorded in the duration field</li>)}</ul>
    </details>}
  </section>;
}

function DayTimeline({ title, items, arrival }: { title: string; items: Visit[]; arrival: number | null }) {
  return <section className="rounded-lg border border-slate-200 bg-white px-4 py-3">
    <h3 className="text-sm font-semibold">{title}</h3>
    {items.length ? <ol className="mt-2 divide-y divide-slate-100">{items.map((row, index) =>
      <li key={`${row.ref}-${index}`} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
        <span>{row.name}{row.kind === "via" && <span className="ml-2 text-xs text-slate-600">Required via</span>}
          {row.kind === "fixed" && <span className="ml-2 text-xs text-slate-600">Fixed</span>}</span>
        <span className="text-xs tabular-nums text-slate-700">{row.start === row.end ? time(row.start) : `${time(row.start)} – ${time(row.end)}`}</span>
      </li>)}</ol> : <p className="mt-2 text-sm text-slate-600">No stops to display.</p>}
    <p className="mt-2 text-xs font-medium tabular-nums text-slate-800">Arrival · {time(arrival)}</p>
  </section>;
}

function DraftEditor({ draft, busy, change }: { draft: Draft; busy: boolean; change: (stops: Stop[]) => void }) {
  const [addition, setAddition] = useState("");
  const [dragged, setDragged] = useState<number | null>(null);
  const activeDrag = useRef<number | null>(null);
  const stops = draft.validation.requested;
  const options = new Map(draft.eligible.map(item => [item.id, item]));
  const placed = new Map(draft.validation.proposed?.stops.filter(item => item.kind === "visit").map(item => [item.id, item]));
  const reasons = new Map([...draft.recommendation.sequence, ...draft.recommendation.additional, ...draft.recommendation.alternatives]
    .map(item => [item.id, item.reason]));
  const addable = draft.eligible.filter(item => !stops.some(stop => stop.id === item.id));

  function move(from: number, to: number) {
    if (busy || from === to || from < 0 || to < 0 || to >= stops.length) return;
    const reordered = [...stops];
    const [stop] = reordered.splice(from, 1);
    reordered.splice(to, 0, stop);
    change(reordered);
  }

  return <section aria-label="Editable hotspot order" className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-3">
    <h3 className="text-sm font-semibold">Draft hotspot order</h3>
    {stops.length ? <ol className="mt-2 divide-y divide-slate-100">
      {stops.map((stop, index) => {
        const candidate = options.get(stop.id), visit = placed.get(stop.id);
        const skipped = draft.validation.skipped.find(item => item.id === stop.id);
        const name = candidate?.name ?? `Hotspot ${stop.id}`;
        return <li key={stop.id}
          onDragOver={event => {
            if (activeDrag.current === null || busy) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
          onDrop={event => {
            if (activeDrag.current === null || busy) return;
            event.preventDefault();
            const from = stops.findIndex(item => item.id === activeDrag.current);
            activeDrag.current = null;
            setDragged(null);
            move(from, index);
          }}
          className={`flex flex-wrap items-start gap-2 py-3 ${dragged === stop.id ? "opacity-60" : ""}`}>
          <span aria-hidden="true" title={`Drag ${name}`} draggable={!busy}
            onDragStart={event => {
              activeDrag.current = stop.id;
              event.dataTransfer.setData("text/plain", String(stop.id));
              event.dataTransfer.effectAllowed = "move";
              setDragged(stop.id);
            }}
            onDragEnd={() => { activeDrag.current = null; setDragged(null); }}
            className="mt-0.5 flex h-6 w-5 shrink-0 cursor-grab items-center justify-center text-slate-500 active:cursor-grabbing">
            <GripVertical className="pointer-events-none h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{index + 1}. {name}</p>
            <p className="text-xs tabular-nums text-slate-700">
              {visit ? `${time(visit.start)} – ${time(visit.end)}` : "Unscheduled"}
              {candidate?.duration && ` · ${minutes(candidate.duration)} visit`}
              {visit?.fallback && " · Alternate time"}
              {draft.autoAdded.includes(stop.id) && " · Added by DVi"}
            </p>
            {skipped && <p className="mt-1 text-xs text-amber-900">{skipped.reason}</p>}
            {reasons.has(stop.id) && !draft.revision && <p className="mt-1 text-xs text-slate-600">AI reason · {reasons.get(stop.id)}</p>}
            <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-700">Preference
              <select aria-label={`Visit preference for ${name}`} disabled={busy} value={stop.preference ?? ""}
                onChange={event => change(stops.map(item => item.id === stop.id ? { ...item, preference: (event.target.value || null) as Preference } : item))}
                className="rounded border border-slate-200 bg-white px-2 py-1">
                <option value="">Any time</option><option value="morning">Morning</option><option value="evening">Evening</option>
              </select>
            </label>
          </div>
          <div className="flex shrink-0">
            <Button variant="ghost" size="icon" className="h-8 w-8" disabled={busy || index === 0} aria-label={`Move ${name} up`} onClick={() => move(index, index - 1)}><ArrowUp aria-hidden="true" className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" disabled={busy || index === stops.length - 1} aria-label={`Move ${name} down`} onClick={() => move(index, index + 1)}><ArrowDown aria-hidden="true" className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" disabled={busy} aria-label={`Remove ${name}`} onClick={() => change(stops.filter(item => item.id !== stop.id))}><X aria-hidden="true" className="h-4 w-4" /></Button>
          </div>
        </li>;
      })}
    </ol> : <p className="py-3 text-sm text-slate-700">No optional visits are in this draft.</p>}
    {addable.length > 0 && <div className="mt-2 flex gap-2 border-t border-slate-100 pt-3">
      <select aria-label="Choose an eligible hotspot" value={addition} disabled={busy || stops.length >= 14} onChange={event => setAddition(event.target.value)}
        className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-sm">
        <option value="">Choose an eligible hotspot</option>
        {addable.map(item => <option key={item.id} value={item.id}>{item.name} · {minutes(item.duration)}</option>)}
      </select>
      <Button size="sm" variant="outline" disabled={busy || !addition || stops.length >= 14} onClick={() => {
        const next = options.get(Number(addition));
        if (next) { setAddition(""); change([...stops, { id: next.id, preference: next.preference }]); }
      }}>Add stop</Button>
    </div>}
  </section>;
}

export function DailyOptimization({ quoteId, day }: { quoteId: string; day: number }) {
  const [open, setOpen] = useState(false);
  const [previewDate, setPreviewDate] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [templateDraft, setTemplateDraft] = useState<{ source: number; id: number } | null>(null);
  const [busy, setBusy] = useState<"generate" | "revise" | "saved" | "template" | null>(null);
  const [error, setError] = useState("");
  const running = useRef(false);
  const dateInput = useRef<HTMLInputElement>(null);
  if (!quoteId || !day || isImpersonationBrowserSession() || getAuthenticatedRoleId() !== 1 ||
      (window.location.hostname !== "staging.dvi.travel" && !import.meta.env.DEV)) return null;
  const path = `itineraries/${encodeURIComponent(quoteId)}/daily-optimization/${day}`;
  const options = { cache: "no-store", redirectOnForbidden: false } as const;

  async function save(action: "generate" | "revise" | "saved", target: string, body?: object) {
    if (running.current) return;
    running.current = true;
    setBusy(action);
    setError("");
    try {
      setDraft(await api(target, body === undefined ? options : { ...options, method: "POST", body }) as Draft);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The daily draft could not be calculated.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  }
  function openSaved() {
    const date = dateInput.current?.value ?? previewDate;
    setPreviewDate(date);
    void save("saved", date ? `${path}?${new URLSearchParams({ previewDate: date })}` : path);
  }

  async function download() {
    if (!draft) return;
    try {
      const audit = await api(`${path}/drafts/${draft.id}/audit`, options);
      const blob = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = blob;
      link.download = `${quoteId}-day-${day}-draft-${draft.id}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(blob), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The draft record could not be downloaded.");
    }
  }

  async function saveTemplate(source: Draft) {
    if (running.current) return;
    running.current = true;
    setBusy("template");
    setError("");
    try {
      const created = await api("sightseeing-templates/from-draft", { ...options, method: "POST", body: { quote: quoteId, day, draftId: source.id } }) as { id: number };
      setTemplateDraft({ source: source.id, id: created.id });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The template draft could not be created.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  function generate(regenerate = false) {
    const date = dateInput.current?.value ?? previewDate;
    setPreviewDate(date);
    void save("generate", path, { regenerate, ...(date ? { previewDate: date } : {}) });
  }
  const visible = draft && (previewDate ? draft.date === previewDate : draft.date === draft.savedDate) ? draft : null;
  const validation = visible?.validation;
  const labels = new Map([...(visible?.eligible ?? []), ...(visible?.ineligible ?? [])].map(item => [item.id, item.name]));

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline" size="sm" className="h-8 rounded-xl border-[#d546ab] text-[#983178]">Optimize Day with AI</Button></DialogTrigger>
    <DialogContent data-ui="daily-optimization" className="flex max-h-[92dvh] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
      <DialogHeader className="shrink-0 border-b px-5 py-3 pr-12">
        <DialogTitle className="text-lg">Optimize Day with AI</DialogTitle>
        <DialogDescription>Day {day} · {quoteId} · Editable draft</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">Preview date
            <Input ref={dateInput} type="date" disabled={busy !== null} value={previewDate} onChange={event => { setPreviewDate(event.target.value); setError(""); }}
              className="mt-1 h-9 w-44 bg-white" />
          </label>
          <Button size="sm" disabled={busy !== null} onClick={() => generate()}>Generate or reuse draft</Button>
          {!visible && <Button size="sm" variant="outline" disabled={busy !== null} onClick={openSaved}>Open saved draft</Button>}
          {visible && <Button size="sm" variant="outline" disabled={busy !== null}
            onClick={() => void save("revise", `${path}/drafts/${visible.id}/recalculate`, {})}>Recalculate with DVi</Button>}
          {visible && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => generate(true)}>Regenerate with AI</Button>}
          {!previewDate && <span className="pb-2 text-xs text-slate-600">Uses the saved travel date</span>}
        </div>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
        {busy && <p role="status" className="text-sm text-slate-700">{busy === "generate" ? "Checking the route and building the draft…" :
          busy === "saved" ? "Opening the saved draft…" : busy === "template" ? "Saving the template draft…" : "Recalculating the draft…"}</p>}
        <ItineraryOptimizationApproval quoteId={quoteId} disabled={busy !== null}
          draft={visible && visible.date === visible.savedDate ? { kind: "daily", id: visible.id, day } : undefined} />
        {visible && validation && <>
          <section className="rounded-lg border border-slate-200 bg-white px-4 py-3" aria-label="Saved day commitments">
            <h2 className="text-base font-semibold">{visible.origin} → {visible.destination}</h2>
            <p className="mt-1 text-xs text-slate-700">{formatDate.format(new Date(visible.date))} · India time
              {visible.date !== visible.savedDate && " · Alternate date preview"}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div><dt className="text-slate-600">Available to leave</dt><dd className="font-semibold">{time(visible.start)}</dd></div>
              <div><dt className="text-slate-600">{visible.departureKind === "flight" ? "Airport report by" : visible.departureKind ? "Final cutoff" : "Hotel cutoff"}</dt>
                <dd className="font-semibold">{time(visible.deadline)}</dd></div>
              {validation.policy && <div><dt className="text-slate-600">Target with margin</dt>
                <dd className="font-semibold">{time(validation.policy.target)} · {minutes(validation.policy.minutes)} reserved</dd></div>}
              {visible.departure !== null && <div><dt className="text-slate-600">{visible.departureKind === "flight" ? "Flight departure" : "Trip departure"}</dt>
                <dd className="font-semibold">{time(visible.departure)}</dd></div>}
              {visible.lunch && <div><dt className="text-slate-600">Fixed lunch</dt><dd className="font-semibold">1:00 PM – 1:45 PM</dd></div>}
            </dl>
            {visible.via.length > 0 && <p className="mt-2 text-xs text-slate-700">Required via · {visible.via.join(" → ")}</p>}
            {visible.fixed.map((item, i) => <p key={`${item.id}-${i}`} className="mt-1 text-xs text-slate-700">{item.name} · {time(item.start)} – {time(item.end)} · Fixed</p>)}
          </section>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
            <strong className={validation.status === "fits" || validation.status === "verified" ? "text-emerald-800" : "text-amber-900"}>
              {scheduleStatus[validation.status]}
            </strong>
            <span>{visible.recalculated ? "Recalculated from saved draft" : visible.reused ? "Saved draft reused" : visible.revision ? "Draft revision saved" :
              visible.source === "approved" ? "Approved order reused" : visible.source === "ai" ? "Generated with AI" : "Checked by DVi"}</span>
            <span>{visible.apiRequests} new API {visible.apiRequests === 1 ? "request" : "requests"}</span>
            {visible.validationMode === "stored-evidence" && <span>Historical snapshot · current-data check required for approval</span>}
            {visible.template && <Link to={`/sightseeing-templates?version=${visible.template.versionId}`} className="font-medium text-slate-900 underline">
              Plan v{visible.template.version} · {visible.template.mode === "adapted" ? "Adapted by DVi" : "Approved order reused"}
            </Link>}
            {visible.usage && <span>{formatNumber.format(visible.usage.totalTokens)} tokens · {visible.usage.webSearchCalls} searches
              {visible.usage.estimatedCostUsd !== null && ` · $${visible.usage.estimatedCostUsd.toFixed(4)} estimated`}</span>}
          </div>
          {validation.blockers.length > 0 && <ul className="list-disc rounded-lg border border-amber-200 bg-amber-50 px-8 py-2 text-sm text-amber-900">
            {validation.blockers.map(text => <li key={text}>{text}</li>)}
          </ul>}
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <DraftEditor key={visible.rootId} draft={visible} busy={busy !== null}
              change={stops => void save("revise", `${path}/drafts/${visible.id}/revisions`, { stops })} />
            <div className="grid gap-3">
              <DayTimeline title="Proposed schedule" items={validation.proposed?.stops ?? []} arrival={validation.proposed?.arrival ?? null} />
              <DayTimeline title="Saved schedule" items={validation.saved.stops} arrival={validation.saved.arrival} />
            </div>
          </div>
          <TravelComparison validation={validation} />
          {validation.policy && validation.proposed && <dl aria-label="Draft time breakdown"
            className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm sm:grid-cols-4">
            {([
              ["Sightseeing", validation.proposed.sightseeingMinutes], ["Buffered travel", validation.proposed.bufferedDriveMinutes],
              ["Waiting", validation.proposed.waitingMinutes], ["Lunch reserved", validation.proposed.lunchMinutes],
              ["Free time incl. waiting", validation.proposed.freeMinutes], ["Arrival margin", validation.proposed.arrivalMarginMinutes],
              ["Fixed commitments", validation.proposed.commitmentMinutes],
            ] as const).filter(([, value]) => value !== undefined).map(([label, value]) => <div key={label}>
              <dt className="text-xs text-slate-600">{label}</dt><dd className="font-semibold tabular-nums">{minutes(value ?? null)}</dd>
            </div>)}
          </dl>}
          {Boolean(validation.admission?.length) && <details className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium text-amber-900">Unconfirmed admission · {validation.admission?.length}</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
              {validation.admission?.map(item => <li key={item.id}>{item.name} · {item.reason}</li>)}
            </ul>
          </details>}
          {validation.lunchComparison && <section className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
            <h3 className="font-semibold">En-route lunch scenario · unvalidated</h3>
            <p className="mt-1">DVi leaves at {time(validation.lunchComparison.existingDeparture)} and arrives at {time(validation.lunchComparison.existingArrival)}.
              {` An en-route stop would give an illustrative arrival of ${time(validation.lunchComparison.illustrativeArrival)}.`}</p>
            <p className="mt-1 text-slate-600">{validation.lunchComparison.reason}</p>
          </section>}
          {(validation.warnings.length > 0 || visible.rejectedSuggestions.length > 0 || visible.ineligible.length > 0 ||
            visible.recommendation.alternatives.length > 0) && <details className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">Warnings, skipped stops and alternatives</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
              {validation.warnings.map(item => <li key={item}>{item}</li>)}
              {visible.rejectedSuggestions.map((item, i) => <li key={`rejected-${i}`}>{labels.get(item.id) ?? `Hotspot ${item.id}`} · {item.reason}</li>)}
              {visible.recommendation.alternatives.map((item, i) => <li key={`alternate-${i}`}>{labels.get(item.id)} instead of {labels.get(item.insteadOf)} · {item.reason}</li>)}
              {visible.ineligible.filter(item => !item.admissionUnconfirmed || !validation.admission).map(item => <li key={`ineligible-${item.id}`}>{item.name} · {item.reason}</li>)}
            </ul>
          </details>}
        </>}
      </div>
      {visible && <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t px-5 py-3">
        {templateDraft?.source === visible.id ? <Button asChild size="sm" variant="outline">
          <Link to={`/sightseeing-templates?version=${templateDraft.id}`}>Review template draft</Link>
        </Button> : validation?.proposed?.stops.some(stop => stop.kind === "visit") && ["fits", "verified", "provisional"].includes(validation.status) &&
          <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void saveTemplate(visible)}>Save as template</Button>}
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void download()}>Download draft audit</Button>
      </footer>}
    </DialogContent>
  </Dialog>;
}
