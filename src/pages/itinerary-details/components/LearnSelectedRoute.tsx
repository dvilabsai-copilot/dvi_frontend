import { useState } from "react";
import { getAuthenticatedRole } from "@/lib/itinerary-cost-visibility";
import { isImpersonationBrowserSession } from "@/lib/api";
import { ItineraryService, type LearnMapContext, type LearnSelection } from "@/services/itinerary";
import { MapVersion } from "./LearnRouteMap";
import { RouteSummary, RouteSwitch, type RouteView } from "./RouteSummary";
import { AdmissionPendingNotice } from "./AdmissionPendingNotice";

export function LearnSelectedRoute({ context, selection: saved }: { context: LearnMapContext; selection: LearnSelection }) {
  const [view, setView] = useState<RouteView>("after");
  const [maps, setMaps] = useState(false);
  const [check, setCheck] = useState<{ original: LearnSelection; result: LearnSelection }>();
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
  const selection = check?.original === saved ? check.result : saved;
  const legacy = !["3", "swap-1", "stay-v2"].includes(selection.version ?? "");
  async function recheck() {
    if (status === "loading") return;
    setStatus("loading");
    try {
      const response = await ItineraryService.checkOtherHotspots(context.quoteId, context.day);
      if (!response.selection) throw new Error("Missing selection");
      setCheck({ original: saved, result: response.selection });
      setStatus(response.selection.needsSkipCheck ? "failed" : "idle");
    } catch { setStatus("failed"); }
  }
  const unknown = !selection.rejected.length && !selection.skipCheckAt &&
    legacy;
  const total = new Set(selection.selected.map(stop => stop.id)).size + selection.rejected.length;
  const replayed = selection.selected.some(stop => stop.replayed);
  const missing = selection.selected.filter(stop => stop.originalReasonMissing && !stop.replayed && !stop.nightDecision).length;
  const prior = selection.history[0]?.changed ? selection.history[0] : null;
  const url = `itineraries/hotspot-scenario-md/${encodeURIComponent(context.quoteId)}/map/${context.day}`;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <RouteSwitch changed={!!prior} view={view} onChange={setView} />
      <button type="button" aria-expanded={maps} className="rounded-md border px-3 py-2 text-sm font-medium"
        onClick={() => setMaps(!maps)}>{maps ? "Hide Map" : "Show Map"}</button>
    </div>
    <div className={view === "compare" ? "grid items-start gap-4 xl:grid-cols-2" : ""}>
      {prior && view !== "after" && <section className="min-w-0 space-y-3">
        {view === "compare" && <h3 className="text-sm font-semibold">Previous Route</h3>}
        {selection.previousMetrics && <RouteSummary metrics={selection.previousMetrics} />}
        {maps && <MapVersion key={prior.id} url={url + "?version=" + prior.id + "-before"} />}
      </section>}
      {view !== "before" && <section className="min-w-0 space-y-3">
        {view === "compare" && <h3 className="text-sm font-semibold">Selected Route</h3>}
        {selection.metrics && <RouteSummary metrics={selection.metrics} />}
        {maps && <MapVersion key={url} url={url} />}
      </section>}
    </div>
    {view !== "before" && <section className="space-y-3 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <h3 className="font-semibold">Decision history · Day {context.day}</h3>
        <span className="text-slate-600">{unknown ? total + " selected" : <> {total} {total === 1 ? "hotspot" : "hotspots"} · {total - selection.rejected.length} selected · {selection.rejected.length} not selected</>}</span>
      </header>
      {selection.nightRouteDecision && <p className="rounded-lg bg-violet-50 px-3 py-2">{selection.nightRouteDecision}</p>}
      {selection.skipCheckAt && <p className="rounded-lg bg-violet-50 px-3 py-2 text-violet-950">
        <strong>Saved route check</strong> · {new Date(selection.skipCheckAt).toLocaleString("en-IN", {
          timeZone:"Asia/Kolkata", dateStyle:"medium", timeStyle:"short" })} IST.
        The original skip reasons were not recorded. These findings use the saved schedule and the catalogue at the time of this check.
      </p>}
      {unknown && <p className="text-amber-800">This save has no recorded reasons for skipped hotspots.</p>}
      {legacy && selection.needsSkipCheck && <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={status === "loading"} className="rounded-md border border-violet-300 px-3 py-2 text-sm font-medium text-violet-900 disabled:opacity-60"
          onClick={recheck}>{status === "loading" ? "Checking…" : "Check other hotspots"}</button>
        <span role="status" className="text-xs text-slate-600">{status === "failed"
          ? "Some stops could not be verified. You can retry without changing this itinerary."
          : "Use current hours and driving times for this day."}</span>
      </div>}
      {!!selection.rejected.length && <details open className="rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2">
        <summary className="cursor-pointer font-semibold">{selection.skipCheckAt ? "Other hotspots checked for Day " :
          selection.rejected.length === 1 ? "Why this hotspot was not selected on Day " : "Why these hotspots were not selected on Day "}{context.day}</summary>
        <ul className="mt-2 divide-y divide-amber-100">{selection.rejected.map(stop => <li key={stop.id} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
          <strong>{stop.name}</strong><span className="text-slate-700">{stop.reason || "This save has no recorded reason for this hotspot."}
            {stop.id > 0 && (stop.reasonCode ? ["PIN","HOURS","DURATION"].includes(stop.reasonCode)
              : /(?:missing|unknown|unavailable|review|needed|needs?).*(?:hours|coordinates|map pin)|(?:hours|coordinates|map pin).*(?:missing|unknown|unavailable|review|needed)/i.test(stop.reason)) &&
              getAuthenticatedRole() === 1 && !isImpersonationBrowserSession() &&
              <a className="mt-1 block text-violet-800 underline" href={"/hotspots/" + stop.id + "/edit"} target="_blank" rel="noopener noreferrer">
                Review {stop.name} in Hotspots
              </a>}
          </span>
        </li>)}</ul>
      </details>}
      <h3 className="font-semibold">{missing && missing === selection.selected.length
        ? "How the saved visits fit the day" : "Why these stops were selected"}</h3>
      {selection.source === "inherited" && <p className="text-slate-600">
        This day is unchanged. Recorded details come from the previous revision.
      </p>}
      {replayed && <p className="rounded-lg bg-violet-50 px-3 py-2 text-violet-950">
        <strong>Planner replay</strong> · The original reasons were not recorded. The planner reproduced the same stops,
        times and route. These reasons come from that replay.
      </p>}
      {missing > 0 && <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
        {missing === selection.selected.length ? "The original selection reasons were not saved." :
          "Some stops have no original selection reason."} The times come from the saved route. Opening hours reflect the current listing.
      </p>}
      {selection.selected.length ? <ol className="divide-y rounded-xl border">
        {selection.selected.map((stop, i) => <li key={stop.id + "/" + i} className="flex gap-3 p-3">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-violet-100 text-xs font-semibold text-violet-900">{i+1}</span>
          <div><strong>{stop.name}</strong>{stop.locked && " · Protected"}
            {stop.admissionPending && <AdmissionPendingNotice />}
            {stop.nightDecision && <p className="mt-1 text-slate-700">{stop.nightDecision}</p>}
            {stop.score != null && <span className="ml-2 text-xs text-slate-500">Score {stop.score}</span>}
            {!!stop.reason && <p className="mt-1 text-slate-700">{stop.reason}</p>}
            {!!stop.details?.length && <p className="mt-1 text-xs leading-5 text-slate-600">{stop.details.join(" · ")}</p>}
            {stop.fit && <p className="mt-1 text-slate-700">{stop.fit}</p>}
          </div>
        </li>)}
      </ol> : <p>No sightseeing stops were selected.</p>}
    </section>}
  </div>;
}
