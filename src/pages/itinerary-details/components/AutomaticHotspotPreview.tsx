import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";

type Preference = "morning" | "evening";
type Landmark = { id: number; name: string; sources: string[] };
type SavedVisit = Landmark & { rowId: number; start: number | null; end: number | null; status: "fits" | "conflict" | "unverified"; reason: string };
type Preview = {
  date: string;
  start: number;
  deadline: number;
  pickup: string;
  hotel: string;
  hotelArrival: number | null;
  savedHotelArrival?: number | null;
  savedSchedule?: SavedVisit[];
  lunch?: { start: number; end: number } | null;
  stops: (Landmark & { arrive: number; start: number; end: number; preference?: Preference; fallback: boolean })[];
  skipped: (Landmark & { reason: string })[];
};

const findings: Record<SavedVisit["status"], { label: string; color: string }> = {
  fits: { label: "Fits published timing", color: "text-emerald-700" },
  conflict: { label: "Timing conflict", color: "text-red-700" },
  unverified: { label: "Needs verification", color: "text-amber-800" },
};

function time(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

function Sources({ sources }: { sources: string[] }) {
  return <>{sources.map((source, index) => (
    <a key={source} className="mr-2 text-xs underline" href={source} target="_blank" rel="noreferrer">
      {sources.length > 1 ? `Source ${index + 1}` : "Source"}
    </a>
  ))}</>;
}

export function AutomaticHotspotPreview({ quoteId, day }: { quoteId: string; day: number }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [preferences, setPreferences] = useState<Record<number, Preference>>({});
  if (!quoteId || !["staging.dvi.travel", "sb.dvi.travel"].includes(window.location.hostname) && !import.meta.env.DEV) return null;

  async function runPreview() {
    setLoading(true);
    setError("");
    try {
      const preview = await api(`itineraries/${encodeURIComponent(quoteId)}/automatic-hotspot-preview/${day}`, {
        method: "POST", cache: "no-store", body: { preferences },
      }) as Preview;
      setResult(preview);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The preview could not be calculated.");
    } finally {
      setLoading(false);
    }
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <Button type="button" size="sm" variant="outline" className="h-8 rounded-xl" onClick={() => setOpen(true)}>
      Automatic Hotspot Preview
    </Button>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl" data-ui="automatic-hotspot-preview">
      <DialogHeader>
        <DialogTitle>Automatic Hotspot Preview</DialogTitle>
        <DialogDescription>Day {day} · {quoteId} · Read-only</DialogDescription>
      </DialogHeader>
      {result && <>
        <dl className="grid grid-cols-2 gap-4 border-y border-slate-200 py-3 text-sm">
          <div><dt className="text-slate-600">{result.pickup}</dt><dd className="mt-1 font-semibold tabular-nums">{time(result.start)} departure</dd></div>
          <div><dt className="text-slate-600">{result.hotel}</dt><dd className="mt-1 font-semibold tabular-nums">{result.savedHotelArrival == null ? "Saved check-in unavailable" : `${time(result.savedHotelArrival)} saved check-in`}</dd><dd className="text-xs tabular-nums text-slate-600">{time(result.deadline)} cutoff · IST</dd></div>
        </dl>
        {result.savedSchedule && <section aria-label="Saved schedule and Luna findings">
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-6 border-b border-slate-200 pb-2 text-sm font-semibold sm:grid">
            <h3>Saved Automatic Hotspot schedule</h3><h3>Luna’s findings</h3>
          </div>
          <h3 className="text-sm font-semibold sm:hidden">Saved schedule and Luna’s findings</h3>
          {result.savedSchedule.length === 0 && <p className="py-2 text-sm text-slate-600">There are no saved automatic hotspots for this day.</p>}
          <ol className="divide-y divide-slate-200 border-b border-slate-200 text-sm">
            {result.savedSchedule.map((visit, index) => {
              const finding = findings[visit.status];
              return <li key={visit.rowId} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
                <div><p className="font-medium">{index + 1}. {visit.name}</p>
                  <p className="mt-0.5 tabular-nums text-slate-600">{visit.start == null || visit.end == null ? "Time unavailable" : `${time(visit.start)} – ${time(visit.end)}`}</p>
                </div>
                <div><p className={`font-medium ${finding.color}`}>{finding.label}</p><p className="mt-0.5 text-slate-600">{visit.reason}</p>
                  <Sources sources={visit.sources} />
                </div>
              </li>;
            })}
          </ol>
        </section>}
        <section aria-label="Feasible alternative schedule">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold">Feasible alternative schedule</h3>
            {result.hotelArrival != null && <p className="text-sm font-medium tabular-nums">{time(result.hotelArrival)} projected hotel arrival</p>}
          </div>
          {result.lunch && <p className="mt-1 text-xs tabular-nums text-slate-600">Lunch reserved {time(result.lunch.start)} – {time(result.lunch.end)}</p>}
          {result.stops.length === 0 && <p className="mt-1 text-sm text-slate-600">{result.hotelArrival == null ? "The route could not meet the hotel cutoff." : "Direct transfer. No hotspot met the timing and admission checks."}</p>}
          <ol className="divide-y divide-slate-200 text-sm">
            {result.stops.map((stop, index) => <li key={stop.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
              <div><span className="font-medium">{index + 1}. {stop.name}</span>
                <p className="text-xs text-slate-600">{stop.fallback ? `Fallback from ${stop.preference} preference` : stop.preference ? `${stop.preference} preference met` : "No time preference"}</p>
                {stop.start > stop.arrive && <p className="text-xs text-slate-600">Wait {stop.start - stop.arrive} min before the visit</p>}
                <Sources sources={stop.sources} />
              </div>
              <span className="whitespace-nowrap tabular-nums">{time(stop.start)} – {time(stop.end)}</span>
            </li>)}
          </ol>
        </section>
        {result.skipped.length > 0 && <details>
          <summary className="cursor-pointer text-sm font-medium">Skipped hotspots ({result.skipped.length})</summary>
          <ul className="divide-y divide-slate-200 text-sm">
            {result.skipped.map(stop => <li key={stop.id} className="py-2"><p className="font-medium">{stop.name}</p><p className="text-slate-600">{stop.reason}</p><Sources sources={stop.sources} /></li>)}
          </ul>
        </details>}
        <details>
          <summary className="cursor-pointer text-sm font-medium">Time preferences for this preview</summary>
          <div className="divide-y divide-slate-200">
            {[...result.stops, ...result.skipped].map(stop => <label key={stop.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              {stop.name}
              <select value={preferences[stop.id] || ""} className="rounded-md border border-slate-300 p-2" onChange={event => {
                const value = event.target.value as Preference | "";
                setPreferences(previous => {
                  const next = { ...previous };
                  if (value) next[stop.id] = value;
                  else delete next[stop.id];
                  return next;
                });
              }}><option value="">Any time</option><option value="morning">Morning</option><option value="evening">Evening</option></select>
            </label>)}
          </div>
        </details>
      </>}
      <div className="flex flex-col items-start gap-2">
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button type="button" onClick={() => void runPreview()} disabled={loading}>{loading ? "Checking the saved schedule…" : result ? "Recalculate preview" : "Review saved schedule"}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
