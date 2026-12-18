import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import type { LearnMapContext } from "@/services/itinerary";
import { ProposedRouteMap, type MapStop, type RoadShape } from "./ProposedRouteMap";

type Result = { note?: string; stops: MapStop[]; legs: (RoadShape | null)[] | null };
const clock = (minutes: number) => [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");

export function MapVersion({ url }: { url: string }) {
  const [data, setData] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setData(undefined);
    api(url, { redirectOnForbidden: false, cache: "no-store" })
      .then((result: Result) => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [url, attempt]);
  const retry = () => setAttempt(n => n + 1);
  if (failed) return <p role="status">Route map unavailable. <button className="underline" onClick={retry}>Retry map</button></p>;
  if (!data) return <p role="status">Loading route map…</p>;
  if (!data.stops.length) return <p>{data.note || "No saved stops for this route."}</p>;
  return <>
    {data.note && <p role="status" className="mb-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{data.note}</p>}
    <ProposedRouteMap saved mapId={url.endsWith("-before") ? "learn-route-map-before" : undefined}
    stops={data.stops} roads={data.legs} clock={clock} onRetry={retry} />
  </>;
}

export function LearnRouteMap({ context }: { context: LearnMapContext }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState("");
  const url = `itineraries/hotspot-scenario-md/${encodeURIComponent(context.quoteId)}/map/${context.day}${version ? '?version=' + version : ''}`;
  return <section className="mb-4 space-y-3" aria-label={`Day ${context.day} route map`}>
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide Map" : "Show Map"}</Button>
      {open && <label className="flex flex-wrap items-center gap-2 text-sm">Day {context.day} route
        <select className="max-w-full rounded-md border bg-white p-2" value={version} onChange={event => setVersion(event.target.value)}>
          <option value="">Current saved route</option>
          {context.versions.map(v => <optgroup key={v.id} label={v.label}>
            <option value={v.id + '-before'}>Before {v.label}</option>
            <option value={v.id + '-after'}>After {v.label}</option>
          </optgroup>)}
        </select>
      </label>}
    </div>
    {open && <MapVersion key={url} url={url} />}
  </section>;
}
