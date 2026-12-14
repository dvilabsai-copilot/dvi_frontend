import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, ChevronsUpDown, GripVertical, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { SightseeingDayTimeline } from "@/pages/itinerary-details/components/LearnTimelineComparison";
import type { LearnTimeline } from "@/services/itinerary";

type Stop = { id: number; name: string; preference?: "morning" | "evening"; alternateId?: number; alternateName?: string | null };
type Reference = { quote: string; day: number; date: string };
type CheckedSchedule = { arrival: number; arrivalMarginMinutes: number; road?: LearnTimeline["road"];
  stops: { id?: number | null; name: string; start: number; end: number; kind: string; fallback: boolean;
    departPrevious?: number; arrive?: number }[] };
type CurrentCheck = { source?: "approved-ai-improvement"; orderFits: boolean; checkedAt: string; quote: string; day: number; date: string;
  eligible: Pick<Stop, "id" | "name">[];
  validation: { status: string; policy: { target: number; minutes: number }; blockers: string[]; warnings: string[];
    skipped: { id: number; reason: string }[]; proposed: CheckedSchedule | null } };
type Version = { id: number; version: number; templateKey: string; status: keyof typeof statusLabels; active: boolean;
  definition: { start: number; end: number; profile: { from: { name: string }; to: { name: string }; weekday: number;
    dayType: string; vehicle: string; exploreDestination: boolean; vias: { name: string }[] } };
  reference: Reference & { draft: number | null }; stops: Stop[]; approvedAt: string | null; approvedBy: number | null;
  verification: CurrentCheck | null; reuseCount: number; cacheHits: number; aiCallsAvoided: number; estimatedSavingsUsd: number | null };
type Library = { items: { latest: Version; approved: Version | null }[]; next: number | null };

const options = { cache: "no-store", redirectOnForbidden: false } as const;
const statusLabels = { draft: "Draft", approved: "Approved", "needs-review": "Needs review", disabled: "Disabled", superseded: "Superseded" };
const feasibility = { verified: "Verified feasible", provisional: "Provisionally feasible", conflict: "Schedule conflict", tight: "Tight schedule", unavailable: "Validation unavailable" };
const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const cityFields = { from: "From city", to: "To city", via: "Via city" } as const;
type CityFilters = Record<keyof typeof cityFields, string>;
const cityKeys = Object.keys(cityFields) as (keyof CityFilters)[];
const emptyFilters: CityFilters = { from: "", to: "", via: "" };
type TemplateRoute = { from: string; to: string; via: string | null };
type CityOptions = Record<keyof CityFilters, string[]> & { routes?: TemplateRoute[] };

const cityKey = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
function routeOptions(options: CityOptions | null, filters: CityFilters): Record<keyof CityFilters, string[]> {
  if (!options) return { from: [], to: [], via: [] };
  if (!options.routes) return options;
  const from = cityKey(filters.from);
  const to = cityKey(filters.to);
  const originRoutes = options.routes.filter(route => !from || cityKey(route.from) === from);
  const viaRoutes = originRoutes.filter(route => !to || cityKey(route.to) === to);
  const destinations = new Set(originRoutes.map(route => cityKey(route.to)));
  const waypoints = new Set(viaRoutes.flatMap(route => route.via ? [cityKey(route.via)] : []));
  return {
    from: options.from,
    to: options.to.filter(city => destinations.has(cityKey(city))),
    via: options.via.filter(city => waypoints.has(cityKey(city))),
  };
}
const time = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const route = (version: Version) => `${version.definition.profile.from.name} → ${version.definition.profile.to.name}`;
const subtitle = (version: Version) => `${weekday[version.definition.profile.weekday]} · ${time(version.definition.start)}–${time(version.definition.end)}`;
const failure = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";

function dayTimeline(stops: Stop[], schedule?: CheckedSchedule | null): LearnTimeline {
  return {
    road: schedule?.road ?? null,
    stops: schedule ? schedule.stops.flatMap(stop => {
      const { departPrevious, arrive } = stop;
      const visit = { id: stop.id ?? null, name: stop.name, kind: stop.kind,
        start: stop.start, end: stop.end, priority: null, fixed: stop.kind === "fixed" };
      if (departPrevious == null || arrive == null || arrive <= departPrevious) return [visit];
      return [{ id: null, name: `Travel to ${stop.name}`, kind: "drive",
        start: departPrevious, end: arrive, priority: null, fixed: false }, visit];
    }) : stops.map(stop => ({ id: stop.id, name: stop.name, kind: "visit",
      start: null, end: null, priority: null, fixed: false })),
  };
}

function readCityFilters(): CityFilters {
  const params = new URLSearchParams(window.location.search);
  return { from: params.get("from") ?? "", to: params.get("to") ?? "", via: params.get("via") ?? "" };
}

function CityFilter({ label, value, cities, disabled, onSelect }: {
  label: string; value: string; cities: string[]; disabled: boolean; onSelect: (city: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const select = (city: string) => {
    onSelect(city);
    setOpen(false);
  };
  return <div className="min-w-0">
    <span className="text-sm font-medium">{label}</span>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label={label} disabled={disabled}
          className="mt-1 w-full justify-between gap-2 px-3 font-normal">
          <span className="truncate">{value || "Any city"}</span>
          <ChevronsUpDown className="shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={label} align="start" className="w-[var(--radix-popover-trigger-width)] min-w-44 p-0">
        <Command label={`Search ${label.toLowerCase()}`}>
          <CommandInput placeholder="Search cities…" />
          <CommandList>
            <CommandEmpty>No matching cities.</CommandEmpty>
            <CommandItem value="Any city" onSelect={() => select("")}>
              <Check className={value ? "opacity-0" : "opacity-100"} aria-hidden="true" />
              Any city
            </CommandItem>
            {cities.map(city => <CommandItem key={city} value={city} onSelect={() => select(city)}>
              <Check className={city === value ? "opacity-100" : "opacity-0"} aria-hidden="true" />
              <span>{city}</span>
            </CommandItem>)}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  </div>;
}

function Status({ status }: { status: keyof typeof statusLabels }) {
  return <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${status === "needs-review" ? "bg-amber-100 text-amber-900" :
    status === "approved" ? "bg-emerald-50 text-emerald-900" : "bg-slate-100 text-slate-700"}`}>{statusLabels[status]}</span>;
}

function CheckResult({ check }: { check: CurrentCheck }) {
  const validation = check.validation;
  return <section aria-label="Current-data validation" className="min-w-0 rounded-lg border px-4 py-3 text-sm">
    <h3 className="font-semibold">Current-data validation</h3>
    <p className="mt-1 text-slate-700">{check.quote} · Day {check.day} · {check.date} · {feasibility[validation.status as keyof typeof feasibility] ?? validation.status}</p>
    {!check.orderFits && <p className="mt-2 text-amber-900">The approved order needs changes for this day.</p>}
    {validation.proposed && <>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-slate-800">
        <span>Arrival <strong className="tabular-nums">{time(validation.proposed.arrival)}</strong></span>
        <span>Margin <strong className="tabular-nums">{validation.proposed.arrivalMarginMinutes} min</strong></span>
        <span>Protected target <strong className="tabular-nums">{time(validation.policy.target)}</strong></span>
      </div>
      <div className="mt-2">
        <SightseeingDayTimeline timeline={dayTimeline([], validation.proposed)} label={`Day ${check.day} current-data timeline`} />
      </div>
      {validation.proposed.stops.filter(stop => stop.fallback).map((stop, index) =>
        <p key={index} className="mt-2 text-slate-700">{stop.name} · preferred-time fallback</p>)}
    </>}
    {[...validation.blockers, ...validation.warnings, ...validation.skipped.map(stop => `Hotspot ${stop.id} · ${stop.reason}`)].map((reason, index) =>
      <p key={index} className="mt-2 text-slate-700">{reason}</p>)}
  </section>;
}

export default function SightseeingTemplates() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [filters, setFilters] = useState(readCityFilters);
  const [search, setSearch] = useState(filters);
  const [cityOptions, setCityOptions] = useState<CityOptions | null>(null);
  const [history, setHistory] = useState<Version[]>([]);
  const [selected, setSelected] = useState<Version | null>(null);
  const [order, setOrder] = useState<Stop[]>([]);
  const [check, setCheck] = useState<CurrentCheck | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [addId, setAddId] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const drag = useRef<number | null>(null);

  async function loadLibrary(cities: CityFilters, before?: number) {
    const params = new URLSearchParams();
    for (const [field, value] of Object.entries(cities)) if (value.trim()) params.set(field, value.trim());
    if (params.size) params.set("exact", "1");
    if (before != null) params.set("before", String(before));
    const result = await api(`sightseeing-templates?${params}`, options) as Library;
    setLibrary(result);
    return result;
  }
  async function loadCityOptions() {
    setCityOptions(await api("sightseeing-templates/cities", options) as CityOptions);
  }
  async function loadVersion(id: number) {
    const versions = await api(`sightseeing-templates/${id}/versions`, options) as Version[];
    const version = versions.find(item => item.id === id);
    if (!version) throw new Error("Version not found.");
    setHistory(versions);
    choose(version);
  }
  function choose(version: Version) {
    setSelected(version);
    setOrder(version.stops);
    setCheck(null);
    setAddId("");
  }
  async function run(action: () => Promise<void>, success = "") {
    setWorking(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (reason) {
      setError(failure(reason));
    } finally {
      setWorking(false);
    }
  }
  useEffect(() => {
    void run(async () => {
      const id = Number(new URLSearchParams(window.location.search).get("version"));
      await Promise.all([loadLibrary(filters), loadCityOptions()]);
      if (Number.isSafeInteger(id) && id > 0) await loadVersion(id);
    });
  }, []);

  function searchLibrary(cities: CityFilters) {
    void run(async () => {
      const result = await loadLibrary(cities);
      setSearch(cities);
      if (selected && !dirty && !result.items.some(({ latest }) => latest.templateKey === selected.templateKey)) {
        setSelected(null);
        setHistory([]);
        setCheck(null);
      }
    });
  }

  function selectCity(field: keyof CityFilters, city: string) {
    setFilters(current => {
      if (city === current[field]) return current;
      if (field === "from") return { ...emptyFilters, from: city };
      if (field === "to") return { ...current, to: city, via: "" };
      return { ...current, via: city };
    });
  }

  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= order.length || to >= order.length) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
  }
  function update(index: number, patch: Partial<Stop>) {
    setOrder(order.map((stop, i) => i === index ? { ...stop, ...patch } : stop));
  }
  async function importDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quote = String(form.get("quote") ?? "").trim();
    const day = Number(form.get("day"));
    const draftId = Number(form.get("draft"));
    const date = String(form.get("date") ?? "");
    const start = String(form.get("start") ?? "");
    const end = String(form.get("end") ?? "");
    if (Boolean(start) !== Boolean(end)) { setError("Enter both window times or leave both blank."); return; }
    await run(async () => {
      const result = await api("sightseeing-templates/from-draft", { ...options, method: "POST", body: { quote, day, draftId,
        ...(date ? { date } : {}), ...(start ? { start: toMinutes(start), end: toMinutes(end) } : {}) } }) as { id: number };
      await Promise.all([loadLibrary(search), loadCityOptions()]);
      await loadVersion(result.id);
    }, "Draft version created. Run current-data validation before approval.");
  }

  const editable = selected?.id === history[0]?.id;
  const dirty = Boolean(selected && JSON.stringify(order) !== JSON.stringify(selected.stops));
  const previousOrder = history.find(version => version.version === (selected?.version ?? 0) - 1)?.stops;
  const availableCities = routeOptions(cityOptions, filters);
  const candidates = [...new Map([...(check?.eligible ?? selected?.verification?.eligible ?? []), ...order,
    ...order.flatMap(stop => stop.alternateId ? [{ id: stop.alternateId, name: stop.alternateName || `Hotspot ${stop.alternateId}` }] : [])]
    .map(stop => [stop.id, { id: stop.id, name: stop.name }])).values()];
  const used = new Set(order.flatMap(stop => stop.alternateId ? [stop.id, stop.alternateId] : [stop.id]));
  const available = candidates.filter(stop => !used.has(stop.id));
  const eligibleToAdd = available.find(stop => stop.id === Number(addId));
  const perform = (endpoint: string, body: object = {}) => api(`sightseeing-templates/${endpoint}`, { ...options, method: "POST", body });

  return <main className="mx-auto max-w-[1450px] space-y-4 p-4 sm:p-6">
    <header>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Reusable Sightseeing Plans</h1>
      <p className="mt-1 text-sm text-slate-700">Approve an ordered list for a route and weekday. DVi recalculates the times for each quotation.</p>
    </header>
    {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {message && <p role="status" className="text-sm font-medium text-slate-800">{message}</p>}
    <details className="rounded-xl border bg-white px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">Import saved daily draft</summary>
      <form onSubmit={importDraft} className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <label className="text-sm">Quotation<Input className="mt-1" name="quote" required maxLength={60} /></label>
        <label className="text-sm">Day<Input className="mt-1" name="day" type="number" min={1} max={60} defaultValue={1} required /></label>
        <label className="text-sm">Draft ID<Input className="mt-1" name="draft" type="number" min={1} required /></label>
        <label className="text-sm">Reference date<Input className="mt-1" name="date" type="date" /></label>
        <label className="text-sm">Window start<Input className="mt-1" name="start" type="time" /></label>
        <label className="text-sm">Window end<Input className="mt-1" name="end" type="time" /></label>
        <div className="sm:col-span-3 lg:col-span-6"><Button type="submit" size="sm" disabled={working}>Create template draft</Button></div>
      </form>
    </details>
    <div className="grid overflow-hidden rounded-xl border bg-white lg:grid-cols-[17rem_minmax(0,1fr)]">
      <form aria-label="Search sightseeing templates" className="grid items-end gap-3 border-b p-4 sm:grid-cols-3 lg:col-span-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]"
        onSubmit={event => { event.preventDefault(); searchLibrary(filters); }}>
        {cityKeys.map(field => <CityFilter key={field} label={cityFields[field]} value={filters[field]}
          cities={availableCities[field]} disabled={working || !cityOptions}
          onSelect={city => selectCity(field, city)} />)}
        <div className="flex flex-wrap gap-2 sm:col-span-3 xl:col-span-1">
          <Button type="submit" disabled={working}><Search /> Search plans</Button>
          <Button type="button" variant="ghost" disabled={working || (!Object.values(filters).some(Boolean) && !Object.values(search).some(Boolean))}
            onClick={() => { setFilters(emptyFilters); searchLibrary(emptyFilters); }}>Clear filters</Button>
        </div>
      </form>
      <section aria-label="Matching sightseeing plans" className="min-w-0 border-b p-4 lg:border-b-0 lg:border-r">
        <div className="max-h-64 divide-y overflow-y-auto lg:max-h-none">
          {!library && <p className="py-4 text-sm text-slate-700">Loading plans…</p>}
          {library?.items.length === 0 && <p className="py-4 text-sm text-slate-700">No matching plans.</p>}
          {library?.items.map(({ latest, approved }) => <button type="button" key={latest.templateKey}
            aria-pressed={selected?.templateKey === latest.templateKey} disabled={working} onClick={() => void run(() => loadVersion(latest.id))}
            className="block w-full px-2.5 py-3 text-left outline-none hover:bg-slate-50 focus-visible:ring-2 aria-pressed:bg-slate-100">
            <span className="block text-sm font-semibold text-slate-950">{route(latest)}</span>
            <span className="block py-1 text-xs text-slate-700">Day {latest.reference.day} · {subtitle(latest)}</span>
            {latest.definition.profile.vias.length > 0 && <span className="mb-1 block text-xs text-slate-700">Via {latest.definition.profile.vias.map(city => city.name).join(" → ")}</span>}
            <Status status={approved?.status ?? latest.status} />
          </button>)}
        </div>
        {library?.next && <Button variant="outline" size="sm" className="mt-3" disabled={working}
          onClick={() => void run(() => loadLibrary(search, library.next ?? undefined))}>Older plans</Button>}
      </section>
      <section aria-label="Template version" className="min-w-0 p-4 sm:p-5">
        {!selected ? <p className="text-sm text-slate-700">Select a plan to review its hotspot order and approval history.</p> : <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">{route(selected)}</h2>
              <p className="mt-1 text-sm text-slate-700">{subtitle(selected)} · {selected.definition.profile.dayType} day · {selected.definition.profile.vehicle} vehicle</p>
              {selected.definition.profile.exploreDestination && <p className="text-sm text-slate-700">Explore Destination</p>}
              {selected.definition.profile.vias.length > 0 && <p className="text-sm text-slate-700">Via {selected.definition.profile.vias.map(item => item.name).join(" → ")}</p>}
            </div>
            <label className="flex items-center gap-2 text-sm">Version
              <select value={selected.id} disabled={working} onChange={event => { const found = history.find(item => item.id === Number(event.target.value)); if (found) choose(found); }}
                className="h-9 rounded-md border bg-white px-2">
                {history.map(version => <option key={version.id} value={version.id}>v{version.version} · {statusLabels[version.status]}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y py-2 text-xs text-slate-700">
            <Status status={selected.status} />
            {selected.approvedAt && <span>Approved {dateFormat.format(new Date(selected.approvedAt))}
              {selected.verification?.source === "approved-ai-improvement" ? " · DVi automated approval"
                : selected.approvedBy ? ` · admin ${selected.approvedBy}` : ""}</span>}
            <span>{selected.reuseCount} quotation-day reuses</span><span>{selected.cacheHits} cache hits</span>
            <span>{selected.aiCallsAvoided} estimated AI calls avoided</span>
            {selected.estimatedSavingsUsd !== null && <span>${selected.estimatedSavingsUsd.toFixed(4)} estimated savings</span>}
          </div>
          {selected.status === "needs-review" && <p className="text-sm text-amber-900">A hotspot’s timing, location or admission data has changed. Check the current data and approve a new version.</p>}
          <section aria-label="Saved template timeline" className="min-w-0 rounded-lg border bg-slate-50/50 px-3 py-3 sm:px-4">
            <h3 className="text-sm font-semibold text-slate-950">Day {selected.reference.day} · {weekday[selected.definition.profile.weekday]}</h3>
            <p className="mt-1 text-xs text-slate-700">Reference date {dateFormat.format(new Date(selected.reference.date))}</p>
            {!selected.verification?.validation.proposed && <p className="mt-1 text-xs text-slate-700">Recalculate with DVi to see visit and transfer times.</p>}
            <div className="mt-2">
              <SightseeingDayTimeline timeline={dayTimeline(selected.stops, selected.verification?.validation.proposed)}
                label={`Day ${selected.reference.day} ${weekday[selected.definition.profile.weekday]} template timeline`} />
            </div>
          </section>
          <ol aria-label="Ordered hotspots" className="divide-y rounded-lg border">
            {order.map((stop, i) => <li key={stop.id} onDragOver={event => {
              if (!editable || working || drag.current === null) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }} onDrop={event => {
              if (!editable || working || drag.current === null) return;
              event.preventDefault();
              const from = order.findIndex(item => item.id === drag.current);
              drag.current = null;
              setDragged(null);
              move(from, i);
            }} className={`grid items-start gap-x-2 gap-y-2 px-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] ${dragged === stop.id ? "opacity-60" : ""}`}>
              <span aria-hidden="true" title={`Drag ${stop.name}`} draggable={editable && !working}
                onDragStart={event => {
                  drag.current = stop.id;
                  event.dataTransfer.setData("text/plain", String(stop.id));
                  event.dataTransfer.effectAllowed = "move";
                  setDragged(stop.id);
                }} onDragEnd={() => { drag.current = null; setDragged(null); }}
                className="hidden h-8 w-8 cursor-grab items-center justify-center text-slate-600 active:cursor-grabbing sm:flex">
                <GripVertical className="pointer-events-none h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-950">{i + 1}. {stop.name}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  <select aria-label={`Preference for ${stop.name}`} disabled={!editable || working} value={stop.preference ?? ""}
                    onChange={event => update(i, { preference: (event.target.value || undefined) as Stop["preference"] })} className="h-8 rounded-md border bg-white px-2 text-xs">
                    <option value="">Any time</option><option value="morning">Morning</option><option value="evening">Evening</option>
                  </select>
                  <select aria-label={`Substitute for ${stop.name}`} disabled={!editable || working} value={stop.alternateId ?? ""}
                    onChange={event => { const item = candidates.find(candidate => candidate.id === Number(event.target.value)); update(i, { alternateId: item?.id, alternateName: item?.name }); }}
                    className="h-8 max-w-full rounded-md border bg-white px-2 text-xs">
                    <option value="">No substitute</option>
                    {candidates.filter(candidate => candidate.id === stop.alternateId || !used.has(candidate.id)).map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                  </select>
                </div>
              </div>
              {editable && <div className="flex gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Move ${stop.name} up`} disabled={i === 0 || working} onClick={() => move(i, i - 1)}><ArrowUp /></Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Move ${stop.name} down`} disabled={i === order.length - 1 || working} onClick={() => move(i, i + 1)}><ArrowDown /></Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Remove ${stop.name}`} disabled={order.length === 1 || working} onClick={() => setOrder(order.filter(item => item.id !== stop.id))}><X /></Button>
              </div>}
            </li>)}
          </ol>
          {editable && available.length > 0 && <div className="flex flex-wrap gap-2">
            <select aria-label="Eligible hotspot to add" className="h-9 max-w-full rounded-md border bg-white px-2 text-sm" value={addId} onChange={event => setAddId(event.target.value)}>
              <option value="">Choose an eligible hotspot</option>{available.map(stop => <option key={stop.id} value={stop.id}>{stop.name}</option>)}
            </select>
            <Button size="sm" variant="outline" disabled={!eligibleToAdd || order.length >= 14 || working}
              onClick={() => { if (eligibleToAdd) setOrder([...order, eligibleToAdd]); setAddId(""); }}>Add hotspot</Button>
          </div>}
          <div className="flex flex-wrap gap-2">
            {editable && <Button size="sm" variant="outline" disabled={working || (!dirty && selected.status !== "needs-review")} onClick={() => void run(async () => {
              const result = await perform(`${selected.id}/versions`, { stops: order.map(({ id, alternateId, preference }) => ({ id, alternateId, preference })) }) as { id: number };
              await loadLibrary(search); await loadVersion(result.id);
            }, "New version saved.")}>Save new version</Button>}
            <Button size="sm" variant="outline" disabled={working || dirty} onClick={() => void run(async () => setCheck(await perform(`${selected.id}/check`) as CurrentCheck))}>Recalculate with DVi</Button>
            {editable && selected.status === "draft" && <Button size="sm" disabled={working || dirty || !check?.orderFits ||
              check.quote !== selected.reference.quote || check.day !== selected.reference.day || check.date !== selected.reference.date} onClick={() => void run(async () => {
                const result = await perform(`${selected.id}/approve`) as { validation: CurrentCheck };
                await loadLibrary(search); await loadVersion(selected.id); setCheck(result.validation);
              }, "Version approved for reuse.")}>Approve version</Button>}
            {selected.active && <Button size="sm" variant="outline" disabled={working || dirty} onClick={() => void run(async () => {
              await perform(`${selected.id}/disable`); await loadLibrary(search); await loadVersion(selected.id);
            }, "Version disabled.")}>Disable approval</Button>}
            {editable && <Button size="sm" variant="outline" disabled={working || dirty} onClick={() => void run(async () => {
              const result = await perform(`${selected.id}/regenerate`) as { id: number };
              await loadLibrary(search); await loadVersion(result.id);
            }, "New AI draft version saved.")}>Regenerate with AI</Button>}
          </div>
          <details className="rounded-lg border px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">Check against another quotation</summary>
            <form key={selected.id} aria-label="Cross-quotation validation" className="mt-3 grid items-end gap-2 sm:grid-cols-4" onSubmit={event => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const reference = { quote: String(form.get("quote") ?? "").trim(), day: Number(form.get("day")), date: String(form.get("date") ?? "") };
              void run(async () => setCheck(await perform(`${selected.id}/check`, reference) as CurrentCheck));
            }}>
              <label>Quotation<Input className="mt-1" name="quote" required defaultValue={selected.reference.quote} /></label>
              <label>Day<Input className="mt-1" name="day" required type="number" min={1} max={60} defaultValue={selected.reference.day} /></label>
              <label>Date<Input className="mt-1" name="date" required type="date" defaultValue={selected.reference.date} /></label>
              <Button type="submit" variant="outline" disabled={working || dirty}>Check current day</Button>
            </form>
          </details>
          {check && <CheckResult check={check} />}
          {previousOrder && <details className="rounded-lg border px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">Compare with v{selected.version - 1}</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {[{ title: `Version ${selected.version - 1}`, stops: previousOrder }, { title: `Version ${selected.version}`, stops: selected.stops }].map(version => <div key={version.title}>
                <h3 className="font-medium">{version.title}</h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5">{version.stops.map(stop => <li key={stop.id}>{stop.name} · {stop.preference ?? "any time"}
                  {stop.alternateName && ` · substitute ${stop.alternateName}`}</li>)}</ol>
              </div>)}
            </div>
          </details>}
        </div>}
      </section>
    </div>
  </main>;
}
