import { useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { ItineraryOptimizationApproval } from "./ItineraryOptimizationApproval";
import { downloadPlanningAudit, errorText, minuteTime as time, planningOptions } from "@/pages/hotspot/DestinationIntelligence";

type Stop = { id: number; preference: "morning" | "evening" | null };
type Visit = { id?: number | null; ref: string; name: string; kind: string; start: number | null; end: number | null; fallback?: boolean };
type Validation = { status: string; policy: { target: number; minutes: number }; direct: { arrival: number; km: number; bufferedDriveMinutes: number } | null;
  warnings: string[]; blockers: string[]; placed: Stop[];
  saved: { arrival: number | null; stops: Visit[]; road: { km: number; minutes: number } | null; scheduledDriveMinutes: number | null };
  proposed: { arrival: number; stops: Visit[]; road: { km: number; minutes: number } | null; bufferedDriveMinutes: number;
    waitingMinutes: number; sightseeingMinutes: number; arrivalMarginMinutes: number } | null };
type Day = { day: number; date: string; route: { from: string; to: string }; start: number; deadline: number; lunch: boolean; vehicle: string;
  eligible: (Stop & { name: string; hours: string; priority: number })[]; validation: Validation };
type Draft = { id: number; destination: string; nights: number; days: Day[]; validationMode: string; apiRequests: number;
  required: { covered: number[]; missing: number[] }; essential: { covered: number[]; missing: number[] }; duplicates: number[];
  totals: { savedKm: number; savedRoadDays: number; savedDrive: number; km: number; drive: number; proposedRoadDays: number; waiting: number; sightseeing: number; fallbacks: number };
  flexibility: { day: number; savedStart: number; proposedStart: number; lunch: boolean; validation: Validation; basis: string }[];
  omissions: { id: number; name: string; priority?: number | null; required: boolean; essential: boolean; reason: string }[];
  windowReservations: { id: number; name: string; day: number; start: number; end: number; fallback: boolean }[];
  availableTemplates: { day: number; id: number; version: number; eligible: boolean }[];
  intelligenceVersion: number | null; modelAuditId: number | null; aiNotes: string[]; aiAlternatives: { id: number; insteadOf: number; reason: string }[];
  usage: { estimatedCostUsd: number | null } | null; search: { evaluated: number; selectedScore: number[]; alternativeScore: number[] | null } | null };

const hhmm = (row: Visit) => `${time(row.start)}${row.start !== row.end ? `–${time(row.end)}` : ""}`;
function Timeline({ title, visits, priorities }: { title: string; visits: Visit[]; priorities?: ReadonlyMap<number, number> }) {
  return <section className="min-w-0"><h4 className="text-xs font-medium text-slate-700">{title}</h4>
    {visits.length ? <ol className="mt-1 divide-y">{visits.map((visit, i) => <li key={`${visit.ref}-${i}`} className="flex justify-between gap-3 py-1.5 text-sm">
      <span>{visit.name}{visit.kind === "fixed" && " · fixed"}{visit.kind === "via" && " · required via"}{visit.fallback && " · alternate time"}
        {visit.id && priorities?.get(visit.id) ? ` · DVi priority ${priorities.get(visit.id)}` : null}</span>
      <span className="shrink-0 tabular-nums">{hhmm(visit)}</span>
    </li>)}</ol> : <p className="mt-1 text-sm text-slate-600">No visits scheduled.</p>}
  </section>;
}

export function DestinationStay({ quoteId }: { quoteId: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [orders, setOrders] = useState<{ day: number; stops: Stop[] }[]>([]);
  const [required, setRequired] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!quoteId || isImpersonationBrowserSession() || getAuthenticatedRoleId() !== 1 ||
      (window.location.hostname !== "staging.dvi.travel" && !import.meta.env.DEV)) return null;
  const route = `destination-planning/quotes/${encodeURIComponent(quoteId)}`;
  async function run(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); } catch (reason) { setError(errorText(reason)); } finally { setBusy(false); }
  }
  function accept(value: Draft) {
    setDraft(value);
    setOrders(value.days.map(day => ({ day: day.day, stops: day.validation.placed })));
  }
  function move(day: number, index: number, target: number, position: number) {
    const source = orders.find(order => order.day === day);
    const stop = source?.stops[index];
    if (!stop) return;
    const next = orders.map(order => ({ ...order, stops: order.stops.filter(item => item.id !== stop.id) }));
    const receive = next.find(order => order.day === target);
    if (receive) receive.stops.splice(position, 0, stop);
    setOrders(next);
  }
  const selected = new Set(orders.flatMap(order => order.stops.map(stop => stop.id)));
  const names = new Map(draft?.days.flatMap(day => day.eligible.map(stop => [stop.id, stop.name] as const)) ?? []);
  const dirty = Boolean(draft && JSON.stringify(orders.map(order => order.stops)) !== JSON.stringify(draft.days.map(day => day.validation.placed)));

  return <Dialog><DialogTrigger asChild><Button size="sm" variant="outline" className="h-8">Optimize Destination Stay</Button></DialogTrigger>
    <DialogContent className="flex max-h-[92dvh] max-w-[calc(100vw-1rem)] flex-col overflow-hidden p-0 sm:max-w-6xl">
      <DialogHeader className="shrink-0 border-b px-5 py-3 pr-12"><DialogTitle>Optimize Destination Stay</DialogTitle>
        <DialogDescription>{quoteId} · Staging preview</DialogDescription></DialogHeader>
      <div className="min-h-0 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-5">
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const ids = required.trim() ? required.split(",").map(value => Number(value.trim())) : [];
          if (ids.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(ids).size !== ids.length) { setError("Use a comma-separated list of distinct hotspot IDs."); return; }
          void run(async () => accept(await api(`${route}/preview`, { ...planningOptions, method: "POST", body: {
            day: Number(values.get("day")), singleDay: values.get("scope") === "day", preference: values.get("profile"),
            ai: values.get("ai"), required: ids,
          } }) as Draft));
        }}>
          <label className="text-xs">Reference day<Input className="mt-1 w-28" name="day" type="number" min={1} max={60} defaultValue={1} required /></label>
          <label className="text-xs">Scope<select className="mt-1 block h-10 rounded-md border bg-white px-2 text-sm" name="scope">
            <option value="stay">Whole destination stay</option><option value="day">Single-day scenario</option></select></label>
          <label className="text-xs">Sightseeing profile<select className="mt-1 block h-10 rounded-md border bg-white px-2 text-sm" name="profile">
            <option value="general">General</option><option value="family">Family</option><option value="pilgrimage">Pilgrimage</option><option value="heritage">Heritage</option><option value="adventure">Adventure</option></select></label>
          <label className="text-xs">Recommendations<select className="mt-1 block h-10 rounded-md border bg-white px-2 text-sm" name="ai">
            <option value="auto">Reuse approved suggestions</option><option value="rules">DVi rules only</option><option value="refresh">Refresh with AI</option></select></label>
          <label className="text-xs">Required hotspot IDs<Input className="mt-1 w-40" value={required} onChange={event => setRequired(event.target.value)} placeholder="Optional" /></label>
          <Button type="submit" disabled={busy}>Preview stay</Button>
        </form>
        {busy && <p role="status" className="text-sm text-slate-700">Checking opening windows and routing…</p>}
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
        <ItineraryOptimizationApproval quoteId={quoteId} disabled={dirty || busy}
          draft={draft ? { kind: "stay", id: draft.id } : undefined} />
        {draft && <>
          <section className="rounded-lg border bg-white p-4"><h3 className="text-lg font-semibold capitalize">{draft.destination}</h3>
            <p className="text-sm text-slate-700">{draft.nights} nights · {draft.days.length} travel days · India time · {draft.validationMode === "stored-evidence" ? "Historical draft inputs" : "Current-data validation"}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-6">
              {[["DVi must-visits covered", `${draft.essential.covered.length} / ${draft.essential.covered.length + draft.essential.missing.length}`],
                ["Trip requirements covered", `${draft.required.covered.length} / ${draft.required.covered.length + draft.required.missing.length}`],
                ["Road distance", `${draft.totals.km} km · ${draft.totals.proposedRoadDays}/${draft.days.length} routed days`],
                ["Buffered driving", `${draft.totals.drive} min`], ["Sightseeing", `${draft.totals.sightseeing} min`], ["Waiting", `${draft.totals.waiting} min`],
                ["Preferred-time fallbacks", draft.totals.fallbacks], ["Duplicate hotspot IDs", draft.duplicates.length],
                ["New AI requests", draft.apiRequests], ["Estimated new AI cost", draft.apiRequests && draft.usage?.estimatedCostUsd != null ? `$${draft.usage.estimatedCostUsd.toFixed(4)}` : draft.apiRequests ? "Unavailable" : "$0"]]
                .map(([label, value]) => <div key={label}><dt className="text-xs text-slate-700">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
            </dl>
            <p className="mt-2 text-xs text-slate-700">Saved schedule · {draft.totals.savedKm} km across {draft.totals.savedRoadDays}/{draft.days.length} routed days · {draft.totals.savedDrive} min recorded in drive slots</p>
            {draft.modelAuditId && <Button size="sm" variant="outline" className="mt-2" disabled={busy} onClick={() => void run(() => downloadPlanningAudit(draft.modelAuditId!))}>Download OpenAI audit</Button>}
          </section>
          {draft.windowReservations.length > 0 && <section className="rounded-lg border bg-white p-4"><h3 className="font-semibold">Reserved experience windows</h3>
            <ul className="mt-1 divide-y text-sm">{draft.windowReservations.map(stop => <li key={`${stop.day}-${stop.id}`} className="py-1.5">Day {stop.day} · {time(stop.start)}–{time(stop.end)} · {stop.name}{stop.fallback && " · alternate time"}</li>)}</ul></section>}
          {draft.days.map(day => {
            const v = day.validation, planned = v.proposed;
            const order = orders.find(item => item.day === day.day)?.stops ?? [];
            const addable = day.eligible.filter(stop => !selected.has(stop.id) && !planned?.stops.some(visit => visit.kind === "fixed" && visit.id === stop.id));
            return <section key={day.day} className="min-w-0 rounded-lg border bg-white p-4" aria-label={`Day ${day.day} comparison`}>
              <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold">Day {day.day} · {day.route.from} → {day.route.to}</h3>
                  <p className="text-xs text-slate-700">{day.date} · {time(day.start)}–{time(day.deadline)} · {day.deadline - day.start} min available{day.lunch && " · protected lunch 13:00–13:45"}</p></div>
                <div className="text-sm tabular-nums">{planned ? `${time(planned.arrival)} arrival · ${planned.arrivalMarginMinutes} min margin` : `${v.status} · target ${time(v.policy.target)}`}</div></div>
              {[...v.blockers, ...v.warnings].map((line, index) => <p className="mt-1 text-xs text-amber-900" key={index}>{line}</p>)}
              <div className="mt-3 grid gap-4 sm:grid-cols-2"><Timeline title="Saved itinerary" visits={v.saved.stops} />
                <Timeline title="Proposed draft" visits={planned?.stops ?? []} priorities={new Map(day.eligible.map(stop => [stop.id, stop.priority]))} /></div>
              {planned && <p className="my-2 text-xs text-slate-700">{planned.road?.km ?? "—"} km · {planned.bufferedDriveMinutes} min buffered drive · {planned.waitingMinutes} min waiting</p>}
              {dirty && <p className="text-xs text-amber-900">The timings above reflect the last validated order.</p>}
              <details className="mt-2 border-t pt-2 text-sm"><summary className="cursor-pointer font-medium">Edit hotspot order</summary>
                <ol className="mt-2 divide-y">{order.map((stop, index) => <li key={stop.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span>{index + 1}. {names.get(stop.id) ?? `Hotspot ${stop.id}`}</span><div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Move earlier" disabled={busy || index === 0} onClick={() => move(day.day, index, day.day, index - 1)}><ArrowUp /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Move later" disabled={busy || index === order.length - 1} onClick={() => move(day.day, index, day.day, index + 1)}><ArrowDown /></Button>
                    <select aria-label={`Move ${names.get(stop.id)} to another day`} className="h-8 rounded border px-2 text-xs" value={day.day} disabled={busy}
                      onChange={event => move(day.day, index, Number(event.target.value), 99)}>
                      {draft.days.filter(target => target.day === day.day || target.eligible.some(item => item.id === stop.id)).map(target => <option key={target.day} value={target.day}>Day {target.day}</option>)}</select>
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Remove hotspot" disabled={busy || draft.required.covered.includes(stop.id) || draft.essential.covered.includes(stop.id)}
                      onClick={() => setOrders(orders.map(item => ({ ...item, stops: item.stops.filter(value => value.id !== stop.id) })))}><X /></Button>
                  </div></li>)}</ol>
                {addable.length > 0 && <select aria-label={`Add hotspot to day ${day.day}`} value="" disabled={busy || order.length >= 14} className="mt-2 h-9 max-w-full rounded border px-2 text-xs"
                  onChange={event => { const item = addable.find(stop => stop.id === Number(event.target.value)); if (item) setOrders(orders.map(value => value.day === day.day ? { ...value, stops: [...value.stops, { id: item.id, preference: item.preference }] } : value)); }}>
                  <option value="">Add eligible hotspot</option>{addable.map(stop => <option key={stop.id} value={stop.id}>{stop.name}</option>)}</select>}
              </details>
            </section>;
          })}
          {dirty && <Button disabled={busy} onClick={() => void run(async () => accept(await api(`${route}/drafts/${draft.id}/revise`, {
            ...planningOptions, method: "POST", body: { orders },
          }) as Draft))}>Recalculate edited stay</Button>}
          {draft.flexibility.length > 0 && <section className="rounded-lg border bg-white p-4"><h3 className="font-semibold">Earlier departure scenarios</h3>
            {draft.flexibility.map(item => <details className="mt-2" key={`${item.day}-${item.proposedStart}`}><summary className="cursor-pointer text-sm">
              Day {item.day} · {time(item.savedStart)} → {time(item.proposedStart)} · {item.validation.proposed ? `${time(item.validation.proposed.arrival)} arrival` : item.validation.direct ? `${time(item.validation.direct.arrival)} direct estimate · ${item.validation.status}` : item.validation.status}
            </summary><p className="mt-1 text-xs text-slate-700">{item.basis}{item.lunch && " · protected lunch"}</p>
              <Timeline title="Illustrative schedule" visits={item.validation.proposed?.stops ?? []} /></details>)}
          </section>}
          <details className="rounded-lg border bg-white px-4 py-3 text-sm"><summary className="cursor-pointer font-medium">Omissions and plan comparison</summary>
            <ul className="mt-2 space-y-1">{draft.omissions.map(item => <li key={item.id}>{item.name}{item.priority ? ` · DVi priority ${item.priority}` : ""}{item.required ? " · trip requirement" : item.essential ? " · DVi must-visit" : ""} · {item.reason}</li>)}</ul>
            {draft.search && <p className="mt-2">Compared {draft.search.evaluated} feasible insertion options. DVi must-visits, trip requirements and master priorities lead selection.</p>}
            {draft.availableTemplates.map(item => <p key={`${item.day}-${item.id}`}>Day {item.day} · Approved plan #{item.id} v{item.version} · {item.eligible ? "eligible as a seed" : "fails this day’s requirements"}</p>)}
            {draft.aiNotes.map((note, index) => <p key={index}>AI suggestion · {note}</p>)}
            {draft.aiAlternatives.map((idea, index) => <p key={index}>AI alternative · {names.get(idea.id) ?? idea.id} for {names.get(idea.insteadOf) ?? idea.insteadOf} · {idea.reason}</p>)}
          </details>
        </>}
      </div>
    </DialogContent></Dialog>;
}
