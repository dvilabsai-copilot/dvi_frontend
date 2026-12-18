import { useRef, useState } from "react";
import { ChevronRight, ImageOff, LockKeyhole, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { HotspotGalleryCaption } from "@/components/HotspotGalleryCaption";
import { hotspotService } from "@/services/hotspotService";
import type { StayDay, StayOption, StayVenue } from "@/services/smartAdd";
import type { SmartWorkflow } from "../hooks/useSmartAdd";
import { stayRequests, useSmartStay } from "../hooks/useSmartStay";
import { canViewItineraryCostBreakdown, getAuthenticatedRole } from "@/lib/itinerary-cost-visibility";
import { isImpersonationBrowserSession } from "@/lib/api";
import { clock } from "../utils/smartAddTime";
import { SmartArrangementReview } from "./SmartArrangementReview";
import { SmartAddTimeline } from "./SmartAddTimeline";
import { LearnRouteMap } from "./LearnRouteMap";

function Venue({ item, checked, full, toggle }: { item: StayVenue; checked: boolean; full: boolean; toggle: () => void }) {
  const [photo, setPhoto] = useState(0);
  const image = item.gallery[photo];
  const src = image && hotspotService.fileBase() + "/uploads/hotspot_gallery/" + encodeURIComponent(image);
  const available = item.availability.filter(a => a.requestable);
  const measured = available.filter(a => a.detourMinutes != null);
  const fit = available.filter(a => a.fit === "provisional");
  const reviewPins = item.availability.filter(a => ["hours", "duration", "pin"].includes(a.code) || ["missing","review"].includes(a.pin));
  const route = item.availability.some(a => a.membership.includes("road-corridor")) ? "On the way"
    : item.availability.some(a => a.membership.includes("via")) ? "Via stop" : item.type.replace(/_/g, " ");
  return <div className={"rounded-xl border p-2 text-xs leading-5 " + (checked ? "border-violet-600 bg-violet-50" : "bg-white")}>
    <div className="flex items-start gap-3">
      <figure className="w-20 shrink-0 sm:w-24">
        <label htmlFor={"venue-" + item.id} className="block cursor-pointer">
          {src ? <img alt={item.name} src={src} loading="lazy" onError={() => setPhoto(n => n + 1)} className="h-20 w-full rounded-lg object-cover" />
            : <span className="grid h-20 place-items-center rounded-lg bg-slate-100 text-slate-400"><ImageOff aria-label="No photo" /></span>}
        </label>
        {src && <HotspotGalleryCaption imageUrl={src} />}
      </figure>
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 py-1">
        <span className="min-w-0 flex-1 text-slate-600">
          <strong className="block text-sm text-slate-950">{item.name}</strong>
          <span className="capitalize">{route}</span>{item.priority > 0 && " · Priority " + item.priority}
          <span className="block">{[...new Set(item.availability.map(a => a.duration).filter(Boolean))].join(" / ") || "—"} min</span>
          {!!fit.length && <span className="block font-semibold text-emerald-800">
            Fits individually · {fit.map(a => "Day " + a.day).join(", ")}
          </span>}
          {measured.map(a => <span key={a.routeId} className="block">Day {a.day} · Minimum detour {a.detourMinutes} min{a.detourKm != null && " · " + a.detourKm + " km"}</span>)}
          {(!fit.length || fit.length !== available.length) && <span className={available.length ? "text-violet-800" : "text-amber-900"}>
            {available.length ? "Check " + available.map(a => "Day " + a.day + (a.code === "earlier" || a.fit === "conditional" ? " (earlier start)" : "")).join(", ") : item.availability[0]?.reason}
          </span>}
        </span>
        <input id={"venue-" + item.id} aria-label={item.name} className="mt-1 h-5 w-5 shrink-0 accent-violet-700" type="checkbox"
          checked={checked} disabled={!item.requestable || (full && !checked)} onChange={toggle} />
      </label>
    </div>
    {!!reviewPins.length && getAuthenticatedRole() === 1 && !isImpersonationBrowserSession() &&
      [...new Set(reviewPins.map(a => a.entranceId))].filter(id => id > 0).map(id =>
        <a key={id} className="block text-violet-800 underline" href={"/hotspots/" + id + "/edit"} target="_blank" rel="noopener noreferrer">
          Review {item.name} in Hotspots
        </a>)}
    <details className="mt-1">
      <summary className="cursor-pointer text-slate-700">Opening hours and availability</summary>
      {item.availability.map(a => <p key={a.routeId} className="border-t py-1">
        <strong>Day {a.day}</strong> · {a.date} · {a.membership.includes("via") ? "Via stop" :
          a.membership.includes("road-corridor") ? "On the way" : "Local stop"} · {a.windows.map(w => clock(w.start) + "–" + clock(w.end) +
          (w.lastEntry != null && w.lastEntry < w.end ? " (last entry " + clock(w.lastEntry) + ")" : "")).join(", ") || "—"} · {a.hours}
        <span className="block text-slate-600">{a.reason}</span>
        {a.roadCode === "ROAD_UNAVAILABLE" && <span>Road evidence unavailable.</span>}
        {a.roadCode === "SHORTLIST_NOT_EVALUATED" && <span>Not yet checked against this route.</span>}
      </p>)}
    </details>
  </div>;
}

const delta = (n: number | null, unit: string) => n == null ? "" : " (" + (n > 0 ? "+" : "") + n + " " + unit + ")";
function Combination({ item, names, inspect, active, days }: {
  days: StayDay[];
  item: StayOption; names: (ids: number[]) => string; inspect: () => void; active: boolean;
}) {
  const trial = item.status === "trial";
  const variant = item.variant === "shorter-drive" ? "Shorter drive" : item.variant === "earlier-arrival" ? "Earlier arrival" : "";
  return <div className={"space-y-1 rounded-xl border p-3 text-xs leading-5 " + (active ? "border-violet-600 bg-violet-50" : "bg-white")}>
    <div className="flex flex-wrap items-center gap-2">
      <h4 className="mr-auto flex-1 text-sm font-semibold">{names(item.included)}{variant && " · " + variant}</h4>
      {trial ? <Button size="sm" type="button" variant={active ? "default" : "outline"} aria-pressed={active}
        onClick={inspect} aria-label={"Review " + names(item.included) + (variant && " · " + variant)}>Review <ChevronRight className="ml-1 h-4 w-4" /></Button>
        : <strong className="text-amber-900">{item.status === "conditional" ? "Conditional only" : item.status === "limited" ? "Search incomplete"
          : item.reasonCode === "ROAD_UNAVAILABLE" ? "Road data unavailable" : "No verified fit"}</strong>}
    </div>
    {item.limited && item.status !== "limited" && <p>Search incomplete. More arrangements may be possible.</p>}
    {!!item.missing.length && <div className="text-slate-600">
      <p>Omitted · {names(item.missing)}</p>
      {item.omitted?.map(stop => <p key={stop.id}><strong>{stop.name}</strong> · {stop.reason}</p>)}
    </div>}
    {(trial || item.status === "conditional") && <>
      <p>{item.retained} retained · {item.km ?? "—"} km{delta(item.deltaKm, "km")} · {item.minutes ?? "—"} min{delta(item.deltaMinutes, "min")}</p>
      {item.moves.map(m => <p key={m.rowId} className="font-semibold text-amber-900">Move {m.name} · Day {m.from} → Day {m.to}</p>)}
      {item.removed.map(m => <p key={m.rowId} className="font-semibold text-red-800">Remove {m.name} · Day {m.day}</p>)}
      {item.days.map(d => {
        const saved = days.find(day => day.day === d.day);
        return <p key={d.day}>Day {d.day} · {d.originalStart !== d.start ?
        <strong className="text-amber-900">Start {clock(d.originalStart)} → {clock(d.start)} · </strong> : "Start " + clock(d.start) + " · "}
        Arrival {clock(d.arrival)} · {d.spare} min to target
        {saved && <span className="block">{saved.destination} · Cutoff {clock(saved.deadline)}</span>}
        {d.earlierMinutes != null && d.earlierMinutes > 0 && <span className="block">{d.earlierMinutes} more minutes from earlier pickup</span>}
        {d.waitingMinutes != null && <span className="block">Waiting · {d.savedWaitingMinutes != null && d.savedWaitingMinutes + " → "}{d.waitingMinutes} min</span>}
      </p>; })}
    </>}
    {item.status === "conditional" && <p>Pickup, driver and hotel availability are unconfirmed. Check all three, then edit the start time and review again.</p>}
    {item.reasons.map((r, i) => <p key={i} className="text-amber-900">{r}</p>)}
  </div>;
}

const toggle = (ids: number[], id: number) => ids.includes(id) ? ids.filter(v => v !== id) : [...ids, id];
const pageSize = 12;
export function SmartStayPanel({ workflow, route, day, close, legacy, initial }: {
  initial?: number[];
  workflow: SmartWorkflow; route: number; day: number; close: () => void; legacy: () => void;
}) {
  const state = useSmartStay(workflow.plan, route, initial);
  const { data, mode, reload, selected, policy, result, option, review, pending, error, notice, accepted, choose } = state;
  const [search, setSearch] = useState("");
  const [count, setCount] = useState(pageSize);
  const [dayNumber, setDayNumber] = useState(day);
  const [expanded, setExpanded] = useState(false);
  const [mobileReview, setMobileReview] = useState(false);
  const reviewPanel = useRef<HTMLDivElement>(null);
  const candidates = data?.candidates ?? [];
  const limit = data?.selectionLimit ?? 5;
  const visible = candidates.filter(c => c.name.toLowerCase().includes(search.trim().toLowerCase()));
  const names = (ids: number[]) => ids.map(id => candidates.find(c => c.id === id)?.name ?? "#" + id).join(" + ");
  const days = data?.beforeDays ?? [];
  const current = days.find(d => d.day === dayNumber) ?? days[0];
  const change = review?.changes?.find(c => c.day === dayNumber);
  const controls = days.flatMap(d => d.controls.map(c => ({ ...c, day: d.day })));
  const auto = controls.filter(c => !c.locked && c.auto);
  const ready = data && review?.consent && review.reviewId && !workflow.busy && !pending && !error;
  const tab = (n: number) => {
    setDayNumber(n);
    reviewPanel.current?.focus();
  };
  async function inspect(item: StayOption) {
    const response = await state.inspect(item);
    if (response?.changes?.length) tab(response.changes[0].day);
  }
  async function confirm() {
    if (!ready || !accepted || !review?.consent || !review.reviewId || !data) return;
    if (Math.min(Date.parse(review.expiresAt || ""), Date.parse(data.expiresAt)) <= Date.now()) {
      state.fail(new Error("The review expired. Refresh to check the latest itinerary."));
      return;
    }
    try {
      if (await workflow.commit(route, review.reviewId, false, review.removalIds, review.consent)) {
        stayRequests(workflow.plan, route, review.reviewId, selected);
        close();
      }
    } catch (e) { state.fail(e); }
  }
  return <>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pr-6">
      <div>
        <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-violet-700" />AI Smart Add · {mode === "day" ? "Day " + day : "Plan your stay"}</DialogTitle>
        <DialogDescription className="mt-1">Choose up to {limit} stops. Review a combination before saving.</DialogDescription>
      </div>
      <div className="flex flex-wrap gap-1">
        {(["stay", "day"] as const).map(m => <Button key={m} type="button" size="sm" aria-pressed={mode === m}
          disabled={workflow.busy} variant={mode === m ? "default" : "outline"}
          onClick={() => { if (mode !== m) { setDayNumber(day); setSearch(""); reload(m); } }}>
          {m === "stay" ? "Whole stay" : "Day " + day + " only"}</Button>)}
        <Button type="button" size="sm" variant="ghost" disabled={workflow.busy} onClick={legacy}>Classic Smart Add</Button>
      </div>
    </div>
    {error && <div role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-900">{error}
      <Button variant="link" type="button" disabled={workflow.busy} onClick={() => reload()}>Refresh stay</Button></div>}
    {!data && pending && <div role="status" className="animate-pulse rounded-xl bg-slate-50 p-8 text-center text-sm">{pending}</div>}
    {data && current && <div className="flex shrink-0 gap-2 lg:hidden" role="group" aria-label="Smart Add panels">
      <Button type="button" size="sm" aria-pressed={!mobileReview} variant={mobileReview ? "outline" : "default"}
        onClick={() => setMobileReview(false)}>Hotspots</Button>
      <Button type="button" size="sm" aria-pressed={mobileReview} variant={mobileReview ? "default" : "outline"}
        onClick={() => setMobileReview(true)}>Review days ({selected.length})</Button>
    </div>}
    {data && current && <div className="grid min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-4 overflow-hidden break-words lg:grid-cols-[minmax(20rem,2fr)_minmax(0,5fr)]">
      <div className={"min-w-0 min-h-0 overflow-y-auto pr-1 lg:block " + (mobileReview ? "hidden" : "")}>
        <fieldset aria-label="Remaining hotspots" disabled={workflow.busy || !data.actions.compare} className="min-w-0 space-y-2">
          <div className="top-0 z-10 space-y-2 bg-background pb-1 lg:sticky">
            <p className="text-sm font-semibold">{data.total} remaining · {data.requestable} available to check</p>
            {data.recommendedFitCount != null && data.requestable > 0 && <p className="text-xs text-slate-700">
              {data.recommendedFitCount > 0
                ? data.recommendedFitCount + " fit together in the initial check. Review the route before saving."
                : "No group verified yet. Choose stops to check them together."}
            </p>}
            <input type="search" aria-label="Search hotspots" placeholder="Search hotspots" className="h-9 w-full rounded-lg border px-3 text-sm"
              value={search} onChange={e => { setSearch(e.target.value); setCount(pageSize); }} />
            <div className="flex flex-wrap gap-1">
              {[4,5].filter(n => n <= limit && data.recommendedIds.length >= n).map(n =>
                <Button key={n} type="button" size="sm" variant="outline" onClick={() => choose(data.recommendedIds.slice(0, n))}>Pick {n}</Button>)}
              <Button type="button" size="sm" variant="outline" disabled={selected.length === limit} onClick={() =>
                choose([...new Set([...selected, ...visible.filter(c => c.requestable).map(c => c.id)])].slice(0, limit))}>Select up to {limit}</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => choose([])}>Clear</Button>
            </div>
          </div>
          {!visible.length && <p className="text-sm text-slate-600">No remaining hotspots match this view.</p>}
          {visible.slice(0, count).map(item => <Venue key={item.id} item={item} checked={selected.includes(item.id)}
            full={selected.length >= limit} toggle={() => choose(toggle(selected, item.id))} />)}
          {visible.length > count && <Button type="button" variant="outline" onClick={() => setCount(count + pageSize)}>More hotspots</Button>}
        </fieldset>
      </div>
      <div className={"min-w-0 min-h-0 overflow-y-auto pr-1 lg:block " + (mobileReview ? "" : "hidden")}>
        {!data.actions.compare && <p role="status">Comparison is unavailable. Open Classic Smart Add to check this day.</p>}
        <fieldset aria-label="Stay review" disabled={workflow.busy} className="min-w-0 space-y-3">
          <div className="rounded-xl border bg-slate-50 p-3 text-sm">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {!!auto.length && days.length > 1 && <label><input type="checkbox" checked={policy.allowMoves}
                onChange={() => choose(selected, { ...policy, allowMoves: !policy.allowMoves })} /> Consider moving automatic visits</label>}
              <label><input type="checkbox" checked={policy.earlier}
                onChange={() => choose(selected, { ...policy, earlier: !policy.earlier })} /> Check earlier starts</label>
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium">Existing visits · {controls.length} · {policy.release.length ? policy.release.length + " may be replaced" : "Keep all"}</summary>
              <p className="my-2 text-xs">{auto.length
                ? "Only checked visits may be replaced. You will approve the exact changes separately."
                : "Saved visits are protected. Only confirmed automatic selections can be moved or replaced."}</p>
              <div className="grid gap-2 sm:grid-cols-2">{controls.map(c =>
                <label key={c.rowId} className="flex items-center gap-2 rounded-lg border bg-white p-2 text-xs">
                  {c.locked || !c.auto ? <LockKeyhole aria-label="Locked" className="h-4 w-4 shrink-0" /> :
                    <input type="checkbox" aria-label={"May replace " + c.name + " on Day " + c.day}
                      checked={policy.release.includes(c.rowId)} onChange={() => choose(selected, { ...policy, release: toggle(policy.release, c.rowId) })} />}
                  Day {c.day} · {c.name} · {c.locked || !c.auto ? "Protected" : "Auto"}
                </label>)}</div>
            </details>
          </div>
          {notice && <p role="status" className="text-sm text-amber-900">{notice}</p>}
          {!!selected.length && <p className="text-sm font-medium text-violet-950">Requested · {names(selected)}</p>}
          {pending && <p role="status" className="text-sm text-violet-800">{pending}</p>}
          {result && <section className="space-y-2">
            <h3 className="text-sm font-semibold">{result.options.length} combinations · {result.options.some(v => v.status === "trial")
              ? "Select one to verify the route" : "No route ready for review"}</h3>
            {result.limited && <p className="text-xs text-amber-900">Search incomplete. Some combinations still need checking.</p>}
            <div className="grid gap-2 xl:grid-cols-2">
              {result.options.slice(0, expanded ? undefined : 4).map((item, i) => <Combination key={item.optionId || i}
                item={item} days={days} names={names} inspect={() => inspect(item)} active={option === item} />)}
            </div>
            {result.options.length > 4 && <Button type="button" variant="outline" size="sm" aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : "Show all " + result.options.length + " combinations"}</Button>}
          </section>}
          <div ref={reviewPanel} tabIndex={-1} className="space-y-3 focus:outline-none">
            {review?.consent && <p className="text-sm font-semibold text-emerald-900">Verified route · {names(review.consent.included)}</p>}
            <div className="flex flex-wrap gap-2" aria-label="Travel days" role="group">
              {days.map(d => {
                const changed = review?.changes?.find(c => c.day === d.day);
                const proposal = changed && option?.days.find(item => item.day === d.day);
                return <button className={"min-w-32 flex-1 rounded-xl border p-2 text-left text-xs " +
                  (d === current ? "border-violet-600 bg-violet-50 text-violet-950" : "bg-white")} type="button" key={d.routeId}
                  aria-pressed={d === current} onClick={() => setDayNumber(d.day)}>
                  <strong>Day {d.day}</strong> · {d.date} · Route {d.routeId}
                  <span className="block">{d.pickup} → {d.destination}</span>
                  <span className="block">{changed ? "Proposed" : d.protectedBy.length ? "Protected" : review ? "Unchanged" : "Saved"} · Start {clock(proposal?.start ?? d.start)}</span>
                  <span className="block">{proposal ? proposal.spare + " min to target (proposed)" : d.spareMinutes == null ? "Arrival unknown" : d.spareMinutes + " min to target (saved)"}</span>
                </button>;
              })}
            </div>
            {current.roadDiscovery?.code === "ROAD_CORRIDOR" && <p className="text-xs">On the way · {current.roadDiscovery.matched} within the road corridor · {current.roadDiscovery.outside} outside</p>}
            {current.corridorWarning && !current.warnings.includes(current.corridorWarning) && <p className="text-xs text-amber-900">{current.corridorWarning}</p>}
            {current.protectedBy.map(r => <p className="text-xs text-amber-900" key={r}>{r}</p>)}
            {!change && workflow.quote && <LearnRouteMap key={"map-" + current.routeId} context={{ quoteId: workflow.quote, day: current.day, versions: [] }} />}
            {change && review && option ? <SmartArrangementReview key={option.optionId + "/" + dayNumber} review={{ ...review, changes: [change] }}
              showCosts={canViewItineraryCostBreakdown()} times={option.days.find(d => d.day === dayNumber)}
              reload={() => { if (!pending) void state.inspect(option, true); }} />
              : <SmartAddTimeline key={current.routeId} dayNumber={current.day} before={current} review={null} reload={() => reload()} />}
          </div>
        </fieldset>
      </div>
    </div>}
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t pt-2">
      <span className="mr-auto text-sm font-medium" role="status">{selected.length} requested</span>
      {review && <label className={"items-center gap-2 text-sm font-medium lg:flex " + (mobileReview ? "flex" : "hidden")}>
        <input type="checkbox" checked={accepted} disabled={!ready} onChange={e => state.setAccepted(e.target.checked)} />
        I approve this route{option?.removed.length ? " · " + option.removed.length + " removed" : ""}{option?.moves.length ? " · " + option.moves.length + " moved" : ""}
      </label>}
      <Button type="button" variant="outline" disabled={workflow.busy} onClick={close}>Cancel</Button>
      <Button type="button" className={mobileReview ? "" : "hidden lg:inline-flex"} disabled={!ready || !accepted} onClick={confirm}>
        {workflow.busy ? "Saving…" : "Confirm " + (review?.consent?.included.length ?? 0) + " of " + selected.length}
      </Button>
    </div>
  </>;
}
