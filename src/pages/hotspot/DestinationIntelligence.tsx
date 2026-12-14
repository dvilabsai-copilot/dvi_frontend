import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";

export const planningOptions = { cache: "no-store", redirectOnForbidden: false } as const;
export const minuteTime = (minute: number | null) => minute === null ? "—" : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
export const errorText = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";
export async function downloadPlanningAudit(id: number) {
  const evidence = await api(`destination-planning/audits/${id}`, planningOptions);
  const url = URL.createObjectURL(new Blob([JSON.stringify(evidence, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `destination-audit-${id}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Rating = { id: number; rank: number; importance: number; classification: "essential" | "recommended" | "optional";
  preference: "morning" | "evening" | null; family: number; pilgrimage: number; heritage: number; adventure: number;
  categories: string[]; cluster: string; suggestedMinutes: number | null; admission: "unknown" | "walk-in" | "reservation";
  confidence: number; reason: string; warnings: string[]; evidence?: unknown[]; routingHold?: boolean; mustVisit?: boolean };
type Master = { id: number; name: string; type: string; priority: number; rating: number; minutes: number | null; warnings: string[];
  point: { lat: number; lon: number } | null; location: string; destination: string;
  timings: { hotspot_timing_day: number; hotspot_start_time: string | null; hotspot_end_time: string | null; hotspot_closed: number; hotspot_open_all_time: number }[];
  activities: { activity_id: number; activity_title: string }[] };
type Version = { id: number; version: number; active_key: string | null; approved_at: string | null; source_run_id: number | null; entries: Rating[] };
type Model = { destination: string; catalogue: Master[]; versions: Version[]; current?: Version; stale: number[] };
const statuses = (revision: Version, stale: number[]) => revision.active_key ? stale.length ? "Needs review" : "Approved" : revision.approved_at ? "Superseded" : "Draft";
const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function DestinationIntelligence() {
  const [city, setCity] = useState("Madurai");
  const [model, setModel] = useState<Model | null>(null);
  const [version, setVersion] = useState<Version | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [edit, setEdit] = useState<Rating | null>(null);
  const [evidence, setEvidence] = useState("[]");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `destination-planning/intelligence/${encodeURIComponent(city.trim())}`;
  function choose(id: number | null, revision: Version | null) {
    const selectedEntry = revision?.entries.find(item => item.id === id) ?? null;
    setSelected(id); setEdit(selectedEntry); setEvidence(JSON.stringify(selectedEntry?.evidence ?? [], null, 2));
  }
  async function call(run: () => Promise<void>) {
    setBusy(true); setError("");
    try { await run(); } catch (reason) { setError(errorText(reason)); } finally { setBusy(false); }
  }
  async function load(route = path, id?: number) {
    const result = await api(route, planningOptions) as Model;
    const next = (id ? result.versions.find(item => item.id === id) : result.versions[0]) ?? null;
    setModel(result); setVersion(next); choose(selected && result.catalogue.some(item => item.id === selected) ? selected : result.catalogue[0]?.id ?? null, next);
  }
  useEffect(() => { void call(() => load()); }, []);
  const master = model?.catalogue.find(item => item.id === selected);
  const update = <K extends keyof Rating>(key: K, value: Rating[K]) => setEdit(previous => previous && ({ ...previous, [key]: value }));
  const selectedPath = model ? `destination-planning/intelligence/${encodeURIComponent(model.destination)}` : path;
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!edit) return;
    void call(async () => {
      const entries = [...(version?.entries ?? []).filter(entry => entry.id !== edit.id), { ...edit, evidence: JSON.parse(evidence) as unknown[] }];
      const next = await api(`${selectedPath}/versions`, { ...planningOptions, method: "POST", body: { entries,
        evidence: entries.map(entry => ({ id: entry.id, rules: entry.evidence ?? [] })), sourceRunId: version?.source_run_id ?? null } }) as { id: number };
      await load(selectedPath, next.id);
    });
  };

  return <main className="mx-auto max-w-[1480px] space-y-4 p-4 sm:p-6">
    <header><h1 className="text-2xl font-semibold tracking-tight text-slate-950">Destination Intelligence</h1>
      <p className="mt-1 text-sm text-slate-700">Review venue evidence and designate DVi must-visits. The hotspot master sets selection priority.</p></header>
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void call(() => load()); }}>
      <label className="text-sm">Destination<Input className="mt-1 w-56" list="destination-intelligence-places" value={city} onChange={event => setCity(event.target.value)} required maxLength={120} /></label>
      <datalist id="destination-intelligence-places"><option>Madurai</option><option>Bangalore</option><option>Munnar</option></datalist>
      <Button type="submit" size="sm" variant="outline" disabled={busy}>Load destination</Button>
      {model && <Button type="button" size="sm" disabled={busy} onClick={() => void call(async () => {
        const next = await api(`${selectedPath}/propose`, { ...planningOptions, method: "POST", body: {} }) as { id: number };
        await load(selectedPath, next.id);
      })}>{model.versions.length ? "Refresh proposal with AI" : "Generate proposal with AI"}</Button>}
    </form>
    {busy && <p role="status" className="text-sm text-slate-700">Working on destination intelligence…</p>}
    {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {model && <div className="grid overflow-hidden rounded-xl border bg-white lg:grid-cols-[minmax(0,1fr)_minmax(24rem,1fr)]">
      <section aria-label="Destination hotspots" className="min-w-0 p-4 lg:border-r">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold capitalize">{model.destination}</h2><p className="text-sm text-slate-700">{model.catalogue.length} mapped hotspots</p></div>
          {model.versions.length > 0 && <label className="text-sm">Version <select value={version?.id ?? ""} className="h-9 rounded-md border px-2"
            onChange={event => { const next = model.versions.find(item => item.id === Number(event.target.value)) ?? null; setVersion(next); choose(selected, next); }}>
            {model.versions.map(item => <option key={item.id} value={item.id}>v{item.version} · {statuses(item, model.stale)}</option>)}
          </select></label>}
        </div>
        {model.catalogue.length === 0 && <p className="mt-4 text-sm">No active hotspots are mapped to this destination.</p>}
        {version && <div className="mt-3 flex flex-wrap gap-2">
          {!version.approved_at && model.versions[0]?.id === version.id && <Button size="sm" disabled={busy} onClick={() => void call(async () => {
            await api(`destination-planning/intelligence/versions/${version.id}/approve`, { ...planningOptions, method: "POST", body: {} }); await load(selectedPath, version.id);
          })}>Approve version</Button>}
          {version.source_run_id && <Button size="sm" variant="outline" disabled={busy} onClick={() => void call(() => downloadPlanningAudit(version.source_run_id!))}>Download OpenAI audit</Button>}
        </div>}
        <div className="mt-3 max-h-[65vh] overflow-auto">
          <table className="w-full text-left text-sm"><thead className="sticky top-0 bg-white text-xs text-slate-700"><tr>
            <th className="py-2 font-medium">Hotspot</th><th className="px-2 text-right font-medium">Master priority</th><th className="px-2 text-right font-medium">Suggested rank</th><th className="font-medium">DVi review</th>
          </tr></thead><tbody className="divide-y border-t">
            {model.catalogue.map(item => { const rating = version?.entries.find(row => row.id === item.id); return <tr key={item.id} className={selected === item.id ? "bg-slate-100" : ""}>
              <td><button aria-pressed={selected === item.id} className="w-full py-3 text-left font-medium" onClick={() => choose(item.id, version)}>{item.name}</button></td>
              <td className="px-2 text-right tabular-nums">{item.priority || "—"}</td><td className="px-2 text-right tabular-nums">{rating && rating.rank < 9999 ? rating.rank : "—"}</td>
              <td className="py-2 text-xs">{rating?.routingHold ? "Routing hold" : rating?.mustVisit ? "Must-visit" : model.stale.includes(item.id) ? "Needs review" : item.warnings.length ? "Data warning" : "—"}</td>
            </tr>; })}
          </tbody></table>
        </div>
      </section>
      <section aria-label="Hotspot evidence and recommendation" className="min-w-0 border-t p-4 lg:border-t-0">
        {master && <><h2 className="text-lg font-semibold">{master.name}</h2>
          <p className="mt-1 text-sm text-slate-700">Master · priority {master.priority || "unranked"} · rating {master.rating || "unrated"} · {master.minutes ?? "unknown"} min visit</p>
          <details className="my-3 rounded-md border px-3 py-2 text-sm"><summary className="cursor-pointer font-medium">Master dates, mappings and activities</summary>
            <div className="mt-2 space-y-1 text-xs text-slate-700"><p>{master.location || "No origin"} → {master.destination || "No destination"}</p>
              {master.point && <p>{master.point.lat}, {master.point.lon}</p>}
              {master.timings.map((slot, i) => <p key={i}>{weekday[slot.hotspot_timing_day] ?? "Unassigned"} · {slot.hotspot_closed ? "Closed" : slot.hotspot_open_all_time ? "All day" :
                `${slot.hotspot_start_time?.slice(11, 16) ?? "—"}–${slot.hotspot_end_time?.slice(11, 16) ?? "—"}`}</p>)}
              {master.activities.map(item => <p key={item.activity_id}>{item.activity_title}</p>)}
            </div></details>
          {[...master.warnings, ...(edit?.warnings ?? [])].map((warning, i) => <p key={i} className="my-1 text-sm text-amber-900">{warning}</p>)}
          {!edit ? <Button size="sm" variant="outline" className="my-4" disabled={busy} onClick={() => setEdit({ id: master.id,
            rank: 9999, importance: 0, classification: "optional", preference: null, family: 0, pilgrimage: 0, heritage: 0, adventure: 0,
            categories: [], cluster: "", suggestedMinutes: null, admission: "unknown", confidence: 0, reason: "", warnings: [] })}>Review hotspot</Button> : <form onSubmit={save} className="mt-4 space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={edit.mustVisit ?? false}
              onChange={event => update("mustVisit", event.target.checked)} /> DVi must-visit after version approval</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {([['rank', 'Suggested rank'], ['importance', 'Suggested importance'], ['confidence', 'AI confidence'], ['family', 'Family suitability'],
                ['pilgrimage', 'Pilgrimage suitability'], ['heritage', 'Heritage suitability'], ['adventure', 'Adventure suitability']] as const)
                .map(([key, label]) => <label key={key} className="text-xs">{label}<Input className="mt-1" type="number" min={key === "rank" ? 1 : 0} max={key === "rank" ? 9999 : 100}
                  required value={edit[key]} onChange={event => update(key, Number(event.target.value))} /></label>)}
              <label className="text-xs">Suggested duration (min)<Input className="mt-1" type="number" min={5} max={720} value={edit.suggestedMinutes ?? ""}
                onChange={event => update("suggestedMinutes", event.target.value ? Number(event.target.value) : null)} /></label>
              <label className="text-xs">Road cluster suggestion<Input className="mt-1" value={edit.cluster} maxLength={120} onChange={event => update("cluster", event.target.value)} /></label>
              <label className="text-xs">Suggested classification<select className="mt-1 h-10 w-full rounded-md border px-2" value={edit.classification}
                onChange={event => update("classification", event.target.value as Rating["classification"])}><option value="essential">Essential</option><option value="recommended">Recommended</option><option value="optional">Optional</option></select></label>
              <label className="text-xs">Preferred time<select className="mt-1 h-10 w-full rounded-md border px-2" value={edit.preference ?? ""}
                onChange={event => update("preference", (event.target.value || null) as Rating["preference"])}><option value="">Any time</option><option value="morning">Morning</option><option value="evening">Evening</option></select></label>
              <label className="text-xs">Admission<select className="mt-1 h-10 w-full rounded-md border px-2" value={edit.admission}
                onChange={event => update("admission", event.target.value as Rating["admission"])}><option value="unknown">Unconfirmed</option><option value="walk-in">Walk-in</option><option value="reservation">Reservation required</option></select></label>
            </div>
            <label className="block text-xs">Experience categories<Input className="mt-1" value={edit.categories.join(",")}
              onChange={event => update("categories", event.target.value.split(",").slice(0, 5))} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.routingHold ?? false}
              onChange={event => update("routingHold", event.target.checked)} /> Hold from routing until entrance coordinates are verified</label>
            <label className="block text-xs">Planner rationale<Textarea className="mt-1" rows={2} value={edit.reason} maxLength={600} onChange={event => update("reason", event.target.value)} /></label>
            <details className="rounded-md border px-3 py-2 text-xs"><summary className="cursor-pointer text-sm font-medium">Reviewed opening-hour evidence</summary>
              <p className="my-2 text-slate-700">Include source URL, checkedOn date, weekdays (Sunday = 0) or exact date, and windows in minutes since midnight. An empty window list marks a closure.</p>
              <Textarea aria-label="Source-backed opening hours JSON" className="font-mono" rows={5} value={evidence} onChange={event => setEvidence(event.target.value)} />
            </details>
            <Button size="sm" type="submit" variant="outline" disabled={busy}>Save reviewed changes as draft</Button>
          </form>}
        </>}
      </section>
    </div>}
  </main>;
}
