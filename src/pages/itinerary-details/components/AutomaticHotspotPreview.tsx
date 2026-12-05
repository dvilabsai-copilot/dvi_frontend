import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";

type Preference = "morning" | "evening";
type Landmark = { id: number; name: string; sources: string[] };
type Preview = {
  date: string;
  start: number;
  deadline: number;
  pickup: string;
  hotel: string;
  hotelArrival: number | null;
  stops: (Landmark & { start: number; end: number; preference?: Preference; fallback: boolean })[];
  skipped: (Landmark & { reason: string })[];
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
  const keyRef = useRef<HTMLInputElement>(null);
  const keyId = useId();
  if (!quoteId || !["staging.dvi.travel", "sb.dvi.travel"].includes(window.location.hostname) && !import.meta.env.DEV) return null;

  async function runPreview() {
    const testKey = keyRef.current?.value.trim();
    if (keyRef.current) keyRef.current.value = "";
    setLoading(true);
    setError("");
    try {
      const preview = await api(`itineraries/${encodeURIComponent(quoteId)}/automatic-hotspot-preview/${day}`, {
        method: "POST", cache: "no-store", body: { preferences, ...(testKey ? { testKey } : {}) },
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
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-ui="automatic-hotspot-preview">
      <DialogHeader>
        <DialogTitle>Automatic Hotspot Preview</DialogTitle>
        <DialogDescription>Day {day} · {quoteId} · Read-only</DialogDescription>
      </DialogHeader>
      {result && <>
        <dl className="grid grid-cols-2 gap-4 border-y border-slate-200 py-3 text-sm">
          <div><dt className="text-slate-600">{result.pickup}</dt><dd className="mt-1 font-semibold tabular-nums">{time(result.start)} departure</dd></div>
          <div><dt className="text-slate-600">{result.hotel}</dt><dd className="mt-1 font-semibold tabular-nums">{result.hotelArrival == null ? "Cutoff cannot be met" : `${time(result.hotelArrival)} projected arrival`}</dd><dd className="text-xs tabular-nums text-slate-600">{time(result.deadline)} cutoff · IST</dd></div>
        </dl>
        <section aria-label="Optimized order">
          <h3 className="text-sm font-semibold">Optimized order</h3>
          {result.stops.length === 0 && <p className="mt-1 text-sm text-slate-600">No hotspot met the timing and admission checks.</p>}
          <ol className="divide-y divide-slate-200 text-sm">
            {result.stops.map((stop, index) => <li key={stop.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
              <div><span className="font-medium">{index + 1}. {stop.name}</span>
                <p className="text-xs text-slate-600">{stop.fallback ? `Fallback from ${stop.preference} preference` : stop.preference ? `${stop.preference} preference met` : "No time preference"}</p>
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
      <form className="flex flex-col items-start gap-2" onSubmit={event => { event.preventDefault(); if (!loading) void runPreview(); }}>
        <label htmlFor={keyId} className="text-sm">One-time OpenAI API key (optional)</label>
        <input id={keyId} ref={keyRef} type="password" autoComplete="off" spellCheck={false} className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm" />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={loading}>{loading ? "Verifying timings and optimizing…" : result ? "Recalculate preview" : "Run preview"}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
