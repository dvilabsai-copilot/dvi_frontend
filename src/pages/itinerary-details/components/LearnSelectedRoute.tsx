import { useState } from "react";
import type { LearnMapContext, LearnSelection } from "@/services/itinerary";
import { MapVersion } from "./LearnRouteMap";
import { RouteSummary, RouteSwitch, type RouteView } from "./RouteSummary";

export function LearnSelectedRoute({ context, selection }: { context: LearnMapContext; selection: LearnSelection }) {
  const [view, setView] = useState<RouteView>("after");
  const missing = selection.selected.filter(stop => stop.originalReasonMissing).length;
  const prior = selection.history[0]?.changed ? selection.history[0] : null;
  const url = `itineraries/hotspot-scenario-md/${encodeURIComponent(context.quoteId)}/map/${context.day}`;
  return <div className="space-y-4">
    <RouteSwitch changed={!!prior} view={view} onChange={setView} />
    <div className={view === "compare" ? "grid items-start gap-4 xl:grid-cols-2" : ""}>
      {prior && view !== "after" && <section className="min-w-0 space-y-3">
        {view === "compare" && <h3 className="text-sm font-semibold">Previous Route</h3>}
        {selection.previousMetrics && <RouteSummary metrics={selection.previousMetrics} />}
        <MapVersion key={prior.id} url={url + "?version=" + prior.id + "-before"} />
      </section>}
      {view !== "before" && <section className="min-w-0 space-y-3">
        {view === "compare" && <h3 className="text-sm font-semibold">Selected Route</h3>}
        {selection.metrics && <RouteSummary metrics={selection.metrics} />}
        <MapVersion key={url} url={url} />
      </section>}
    </div>
    {view !== "before" && <section className="space-y-3 text-sm">
      <h3 className="font-semibold">{missing && missing === selection.selected.length
        ? "How the saved visits fit the day" : "Why these stops were selected"}</h3>
      {selection.source === "inherited" && <p className="text-slate-600">
        This day is unchanged. Recorded details come from the previous revision.
      </p>}
      {missing > 0 && <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
        {missing === selection.selected.length ? "The original selection reasons were not saved." :
          "Some stops have no original selection reason."} The times come from the saved route. Opening hours reflect the current listing.
      </p>}
      {selection.selected.length ? <ol className="divide-y rounded-xl border">
        {selection.selected.map((stop, i) => <li key={stop.id + "/" + i} className="flex gap-3 p-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet-100 text-xs font-semibold text-violet-900">{i+1}</span>
          <div><strong>{stop.name}</strong>{stop.locked && " · Protected"}
            {stop.score != null && <span className="ml-2 text-xs text-slate-500">Score {stop.score}</span>}
            {!!stop.reason && <p className="mt-1 text-slate-700">{stop.reason}</p>}
            {!!stop.details?.length && <p className="mt-1 text-xs leading-5 text-slate-600">{stop.details.join(" · ")}</p>}
            {stop.fit && <p className="mt-1 text-slate-700">{stop.fit}</p>}
          </div>
        </li>)}
      </ol> : <p>No sightseeing stops were selected.</p>}
      {!!selection.rejected.length && <details className="rounded-xl border p-3">
        <summary className="cursor-pointer font-semibold">Why {selection.rejected.length} other stops were skipped</summary>
        <ul className="mt-2 divide-y">{selection.rejected.map((stop, i) => <li key={stop.id + "/" + i} className="py-2">
          <strong>{stop.name}</strong> · {stop.reason}
        </li>)}</ul>
      </details>}
    </section>}
  </div>;
}
