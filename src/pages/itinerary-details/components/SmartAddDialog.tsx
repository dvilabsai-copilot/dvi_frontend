import { useEffect, useId, useRef, useState } from "react";
import { ImageOff, Sparkles, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { HotspotGalleryCaption } from "@/components/HotspotGalleryCaption";
import { hotspotService } from "@/services/hotspotService";
import { smartAdd, type Suggestion, type OtherDays, type Suggestions } from "@/services/smartAdd";
import { useSmartSelection, type SmartWorkflow } from "../hooks/useSmartAdd";
import { clock } from "../utils/smartAddTime";
import { SmartArrangementReview } from "./SmartArrangementReview";
import { SmartAddTimeline } from "./SmartAddTimeline";
import { SmartStayPanel } from "./SmartStayPanel";
import { stayRequests } from "../hooks/useSmartStay";
import { ElasticSmartAddPanel } from "./ElasticSmartAddPanel";
import { ELASTIC_CONTRACT_VERSION } from "@/services/elasticSmartAddContract";

function SmartAddSuggestionCard({ item, checked, toggle }: { item: Suggestion; checked: boolean; toggle: () => void }) {
  const choiceId = useId();
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const url = item.gallery[index] && hotspotService.fileBase() + "/uploads/hotspot_gallery/" + encodeURIComponent(item.gallery[index]);
  return <div className={"flex items-start gap-3 rounded-xl border p-2 " + (checked ? "border-violet-500 bg-violet-50" : "bg-white")}>
    <figure className="w-24 shrink-0 sm:w-28">
      <label htmlFor={choiceId} className="block cursor-pointer">
      {url && !failed ?
        <img className="h-20 w-full rounded-lg object-cover" src={url} alt={item.name} loading="lazy" onError={() => setFailed(true)} />
        : <span className="grid h-20 place-items-center rounded-lg bg-slate-100 text-slate-400"><ImageOff aria-label="No photo" /></span>}
      </label>
      {url && !failed && <HotspotGalleryCaption imageUrl={url} />}
      {item.gallery.length > 1 && <button type="button" className="w-full py-1 text-xs text-violet-800"
        aria-label={"Next photo of " + item.name} onClick={() => { setFailed(false); setIndex((index+1) % item.gallery.length); }}>
        {index+1} / {item.gallery.length} ›</button>}
    </figure>
    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 py-1">
      <span className="min-w-0 flex-1 space-y-1 text-xs text-slate-600">
        <strong className="block text-sm text-slate-950">{item.name}</strong>
        <span className="block">{item.type} · {item.duration} min {item.priority > 0 && "· Priority " + item.priority}</span>
        <span className="block">{item.windows.map(w => clock(w.start) + "–" + clock(w.end) +
          (w.lastEntry != null && w.lastEntry < w.end ? " (last entry " + clock(w.lastEntry) + ")" : "")).join(", ")}</span>
        <span className="block text-emerald-800">{item.reason}</span>
      </span>
      <input id={choiceId} type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-violet-700" checked={checked} aria-label={item.name} onChange={toggle} />
    </label>
  </div>;
}

type Alternative = { day: number; route: number; id: number };
type Remaining = NonNullable<Suggestions["remaining"]>[number];

type RequestControls = { selected: number[]; toggle: (id:number)=>void };
function RemainingCard({ item, result, preview, selected, toggle }: RequestControls & {
  item: Remaining; result: OtherDays | "failed" | null; preview: (target: Alternative) => void;
}) {
  const [failed, setFailed] = useState(false);
  const image = item.gallery[0];
  const matches = result && result !== "failed" ? result.days.flatMap(({ day, route, matches }) =>
    matches.filter(m => m.venueId === item.venueId).map(m => ({ day, route, id: m.id }))) : [];
  const active = selected.includes(item.id);
  return <div className={"flex gap-3 rounded-xl border p-2 text-xs leading-5 text-slate-700 "+(active?"border-violet-600 bg-violet-50":"bg-white")}>
    {image && !failed ? <img alt="" loading="lazy" onError={() => setFailed(true)}
      className="h-16 w-20 shrink-0 rounded-lg object-cover"
      src={hotspotService.fileBase() + "/uploads/hotspot_gallery/" + encodeURIComponent(image)} />
      : <ImageOff aria-hidden className="h-16 w-20 shrink-0 rounded-lg bg-slate-50 p-5 text-slate-400" />}
    <div className="min-w-0">
      <h4 className="text-sm font-bold text-slate-950">{item.name}</h4>
      {!!item.duration && <p>{item.duration} min · {item.windows?.map(w=>clock(w.start)+"–"+clock(w.end)).join(", ") || "Check hours"}</p>}
      <p>{item.reason}</p>
      {item.requestable && <label className="mt-1 flex cursor-pointer items-center gap-2 font-semibold text-violet-800">
        <input type="checkbox" className="h-4 w-4 accent-violet-700" aria-label={"Request "+item.name}
          checked={active} onChange={()=>toggle(item.id)}/>
        {item.move?"Request move from Day "+item.scheduledDays.join(", "):item.blockedToday?"Check another day":"Try in my route"}
      </label>}
      {item.requestable===false && <span className="text-xs font-medium text-slate-600">Protected or unavailable</span>}
      {!item.scheduledDays.length && result && result !== "failed" && (matches.length
        ? <div className="mt-1 flex flex-wrap gap-1">{matches.map(m =>
          <Button type="button" key={m.route} size="sm" variant="outline" className="h-7 text-violet-800"
            onClick={() => preview(m)}>Preview on Day {m.day}</Button>)}</div>
        : <p className="text-slate-500">No other verified day</p>)}
    </div>
  </div>;
}

function RemainingStops({ data, plan, route, preview, selected, toggle, search }: RequestControls & { search:string;
  data: Suggestions; plan: number; route: number; preview: (target: Alternative) => void;
}) {
  const [result,setResult] = useState<OtherDays | "failed" | null>(null);
  const items = (data.remaining ?? []).filter(c=>c.name.toLowerCase().includes(search));
  const pending = items.filter(i => !i.scheduledDays.length);
  const scheduled = items.filter(i => i.scheduledDays.length);
  const check = !!data.remaining?.some(c=>!c.scheduledDays.length) && (data.dayCount ?? 1) > 1;
  useEffect(() => {
    if (!check) return;
    const controller = new AbortController();
    smartAdd.alternatives(plan,route,data.sessionId,controller.signal)
      .then(value => { if (!controller.signal.aborted) setResult(value); })
      .catch(() => { if (!controller.signal.aborted) setResult("failed"); });
    return () => controller.abort();
  },[plan,route,data.sessionId,check]);
  const card = (item: Remaining) => <RemainingCard selected={selected} toggle={toggle} key={item.id} item={item} result={result} preview={preview} />;
  return <>
    {!!pending.length && <div>
      <h3 className="text-sm font-semibold">Other hotspots · {pending.length}</h3>
      {check && <p className="text-xs leading-5 text-slate-600" role="status">
        {!result ? "Checking other days…" : result === "failed" ? "Could not check other days. Reopen to retry."
          : result.unchecked.length ? "Unable to verify days " + result.unchecked.join(", ")
          : "Checked all other days for a fit."}
      </p>}
    </div>}
    {pending.map(card)}
    {!!scheduled.length && <h3 className="text-sm font-semibold">Already on your trip · {scheduled.length}</h3>}
    {scheduled.map(card)}
  </>;
}

type Props = { workflow: SmartWorkflow; route: number; day: number; close: () => void; restoreFocus: (event: Event) => void };
function SmartAddDialog({ workflow, route, day, close, initialId, origin, preview }: Omit<Props, "restoreFocus"> & {
  initialId?: number; origin: number; preview: (target: Alternative | null) => void;
}) {
  const { data, review, pending, error, reviewId, selected, choose, reload, fail, release, across } = useSmartSelection(workflow.plan, route, initialId);
  const [consent,setConsent] = useState<number>();
  const [query,setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const auto = (data?.current ?? []).filter(c=>c.auto && !c.locked).map(c=>c.rowId);
  const changes = review?.changes ?? [];
  const removals = changes.flatMap(d=>d.removed.filter(v=>!v.to));
  const moves = changes.flatMap(d=>d.removed.filter(v=>v.to));
  const needsApproval = !!review?.removalIds?.length;
  const conflicts = review ? review.conflicts : data?.conflicts;
  const toggle = (id:number) => {
    const adding = !selected.includes(id);
    const other = adding && data?.remaining?.some(r=>r.id===id && r.blockedToday);
    choose(adding?[...selected,id]:selected.filter(n=>n!==id),release,across||!!other);
  };
  async function confirm() {
    if (!reviewId || pending || workflow.busy || (needsApproval && consent!==reviewId)) return;
    try { if (await (needsApproval ? workflow.commit(route,reviewId,false,review?.removalIds) : workflow.commit(route, reviewId, false))) close(); } catch (e) { fail(e); }
  }
  return <>
      <div>
        <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-violet-700" /> AI Smart Add · Day {day}</DialogTitle>
        <DialogDescription className="mt-1">Choose up to 8 stops. All current visits stay unless you allow a change and approve the preview.</DialogDescription>
      </div>
      {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error} <Button type="button" variant="link" onClick={reload}>Refresh suggestions</Button></div>}
      {!data && pending && <p role="status" className="py-8 text-center text-sm">Checking opening hours, roads and available time…</p>}
      {data && <div className="grid min-h-0 min-w-0 gap-4 overflow-y-auto lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(18rem,2fr)_minmax(0,5fr)] lg:overflow-hidden">
        <div className="min-w-0 pr-1 lg:min-h-0 lg:overflow-y-auto">
          <fieldset disabled={workflow.busy} aria-label="Suggested visits" className="min-w-0 space-y-3">
            <div className="sticky top-0 z-10 space-y-2 bg-background pb-2">
              <h3 className="text-sm font-semibold">{data.candidates.length ? data.candidates.length + " fit individually" + (data.source === "ai" ? " · AI ranked" : "") : "No direct fit on Day " + day}
                {!!data.remaining?.length && " · " + data.remaining.length + " remaining"}</h3>
              {data.current && <div className="flex items-center gap-1">
                <input aria-label="Search hotspots" className="h-8 min-w-0 flex-1 rounded-lg border px-2 text-sm"
                  placeholder="Search hotspots" value={query} onChange={e=>setQuery(e.target.value)}/>
                {!data.candidates.length && <Button type="button" size="sm" variant="ghost" onClick={()=>choose([],[],false)}>Clear</Button>}
              </div>}
              {initialId && <Button type="button" size="sm" variant="outline" onClick={() => preview(null)}>Back to Day {origin}</Button>}
              {initialId && !data.candidates.some(c => c.id === initialId) && <p role="alert">This stop is no longer available.</p>}
              {!!data.candidates.length && <div className="flex flex-wrap gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => choose(data.four)}>Pick 4 for me</Button>
                {data.five.length >= 5 && <Button type="button" size="sm" variant="outline" onClick={() => choose(data.five)}>Pick 5</Button>}
                <Button type="button" size="sm" variant="outline" onClick={() => choose(data.candidates.map(c => c.id))}>Select all eligible</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => choose([])}>Clear</Button>
              </div>}
              {data.candidates.length > 0 && data.four.length < 4 && <p className="text-xs text-slate-600">Best combined fit found for Pick 4 · {data.four.length} of 4</p>}
              {workflow.openWholeTrip && !data.current && selected.length<2 && <Button type="button" size="sm" variant="outline" disabled={pending}
                onClick={() => {
                  close();
                  workflow.openWholeTrip?.(selected.length === 1 ? selected[0] : undefined);
                }}>
                {selected.length === 1 ? "Check this stop across days" : "Check all days instead"}
              </Button>}
            </div>
            {data.candidates.filter(c=>c.name.toLowerCase().includes(search)).map(c => <SmartAddSuggestionCard key={c.id} item={c} checked={selected.includes(c.id)}
              toggle={() => choose(selected.includes(c.id) ? selected.filter(id => id !== c.id) : [...selected,c.id])} />)}
            <RemainingStops selected={selected} toggle={toggle} search={search} key={data.sessionId} plan={workflow.plan} route={route} data={data} preview={preview} />
          </fieldset>
        </div>
        <div key={review?.reviewId??"pending"} className="min-w-0 pr-1 lg:min-h-0 lg:overflow-y-auto" aria-live="polite">
          <fieldset disabled={workflow.busy} aria-label="Route review" className="min-w-0 space-y-3">
            {data.current && <div className="rounded-xl border bg-slate-50 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Current visits · choose which may be replaced</h3>
                {(data.dayCount??0)>1 && <label className="flex items-center gap-2 font-medium text-violet-800">
                  <input type="checkbox" checked={across} onChange={()=>choose(selected,release,!across)}/>Check group across days
                </label>}
              </div>
              <div className="my-2 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant={release.length?"outline":"default"} onClick={()=>choose(selected,[])}>Keep all visits</Button>
                {!!auto.length && <Button type="button" size="sm" variant="outline" onClick={()=>choose(selected,auto)}>Allow auto replacements ({auto.length})</Button>}
              </div>
              <div className="grid gap-1 sm:grid-cols-2">
                {data.current.map(v=><label className={"flex items-start gap-2 rounded-lg border p-2 text-xs "+(release.includes(v.rowId)?"border-amber-400 bg-amber-50":"bg-white")} key={v.rowId}>
                  <input className="mt-0.5 shrink-0 accent-violet-700" type="checkbox" aria-label={"May replace "+v.name}
                    disabled={v.locked} checked={release.includes(v.rowId)}
                    onChange={()=>choose(selected,release.includes(v.rowId)?release.filter(n=>n!==v.rowId):[...release,v.rowId])}/>
                  <span><strong>{v.name}</strong> · {v.locked?"Locked":v.auto?"Auto":v.source==="unknown"?"Origin unknown":"Saved"}
                    {release.includes(v.rowId)?" · May replace":""}</span>
                </label>)}
              </div>
              {!!selected.length && <p className="mt-2 text-xs font-medium text-violet-900">Requested · {[...data.candidates,...(data.remaining??[])].filter(v=>selected.includes(v.id)).map(v=>v.name).join(" · ")}</p>}
            </div>}
            {pending && <p role="status" className="text-sm text-violet-800">Checking {selected.length} requested stops together…</p>}
            {!!conflicts?.length && <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              {conflicts.map((c,i) => <p key={i}>{c}</p>)}
              {!!review?.alternative.length && <Button type="button" variant="outline" size="sm" onClick={() => choose(review.alternative)}>
                Review {review.alternative.length} that fit</Button>}
            </div>}
            {changes.length>0 && review ? <SmartArrangementReview key={review.reviewId} review={review} reload={reload}/> :
              <SmartAddTimeline dayNumber={day} before={data.before} review={review} reload={reload} />}
          </fieldset>
        </div>
      </div>}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t pt-3">
        <span className="mr-auto text-sm font-medium" role="status">{selected.length} selected</span>
        {needsApproval && <label className="flex items-center gap-2 text-sm font-semibold text-red-800">
          <input type="checkbox" checked={consent===reviewId} disabled={workflow.busy}
            onChange={e=>setConsent(e.target.checked?reviewId:undefined)}/>
          I approve {[removals.length ? removals.length+" removal"+(removals.length===1?"":"s") : "",moves.length ? moves.length+" move"+(moves.length===1?"":"s") : ""].filter(Boolean).join(" and ")}
        </label>}
        <Button type="button" variant="outline" disabled={workflow.busy} onClick={close}>Cancel</Button>
        <Button type="button" disabled={!reviewId || workflow.busy || (needsApproval && consent!==reviewId)} onClick={confirm}>
          {workflow.busy ? "Saving…" : needsApproval ? "Confirm changes" : "Confirm " + selected.length + (selected.length === 1 ? " addition" : " additions")}</Button>
      </div>
  </>;
}

export function SmartAddAction({ workflow, route, day, disabled }: Omit<Props,"close" | "restoreFocus"> & { disabled: boolean }) {
  const [mode, setMode] = useState<"add" | "stay" | "elastic" | "undo" | null>(null);
  const [target,setTarget] = useState<Alternative | null>(null);
  const [restored, setRestored] = useState<{ plan: number; route: number; ids: number[] }>();
  function close() { setTarget(null); setMode(null); setRestored(undefined); }
  const addButton = useRef<HTMLButtonElement>(null);
  const launcher = useRef<HTMLButtonElement | null>(null);
  function restoreFocus(event: Event) {
    event.preventDefault();
    const target = launcher.current?.isConnected ? launcher.current : addButton.current;
    target?.focus();
  }
  const [failure, setFailure] = useState("");
  const undo = workflow.undo?.routeId === route ? workflow.undo.applicationId : null;
  async function restore() {
    if (!undo || workflow.busy) return;
    setFailure("");
    try {
      if (await workflow.commit(route,undo,true)) {
        setRestored({plan:workflow.plan, route, ids:stayRequests(workflow.plan, route, workflow.undo?.reviewId)});
        setMode(null);
      }
    }
    catch (e) { setFailure(e instanceof Error ? e.message : "Unable to restore this day. Reload the quotation."); }
  }
  return <>
    <Button type="button" size="sm" className="h-8 rounded-xl bg-violet-700 text-white hover:bg-violet-800"
      ref={addButton} disabled={disabled || workflow.busy} onClick={event => {
        launcher.current = event.currentTarget;
        setMode(workflow.elasticSmartAddV3 === ELASTIC_CONTRACT_VERSION ? "elastic" : workflow.staySmartAddV2 ? "stay" : "add");
      }}><Sparkles className="mr-2 h-4 w-4" />AI Smart Add</Button>
    {undo && <Button type="button" size="sm" variant="outline" disabled={disabled || workflow.busy} onClick={event => { launcher.current = event.currentTarget; setFailure(""); setMode("undo"); }}>
      <Undo2 className="mr-1 h-4 w-4" />Undo Smart Add</Button>}
    {(mode === "add" || mode === "stay" || mode === "elastic") && <Dialog open onOpenChange={open => { if (!open && !workflow.busy) close(); }}>
      <DialogContent onCloseAutoFocus={restoreFocus} overlayClassName="z-[1100]" className="z-[1101] flex max-h-[96dvh] w-[96vw] max-w-[100rem] flex-col gap-3 overflow-hidden p-4 sm:p-6" hideClose={workflow.busy}>
        {mode === "elastic" ? <ElasticSmartAddPanel key={workflow.plan + "/" + route}
          plan={workflow.plan} route={route} day={day} close={close} classic={() => setMode("stay")} workflow={workflow} /> :
        mode === "stay" ? <SmartStayPanel key={workflow.plan + "/" + route} workflow={workflow} route={route} day={day}
            initial={restored?.plan === workflow.plan && restored.route === route ? restored.ids : undefined}
          close={close} legacy={() => setMode("add")} /> :
          <SmartAddDialog key={target?.route ?? route} workflow={workflow} route={target?.route ?? route}
            day={target?.day ?? day} origin={day} preview={setTarget} initialId={target?.id} close={close} />}
      </DialogContent>
    </Dialog>}
    {mode === "undo" && undo && <Dialog open onOpenChange={open => { if (!open && !workflow.busy) setMode(null); }}>
      <DialogContent onCloseAutoFocus={restoreFocus} overlayClassName="z-[1100]" className="z-[1101]" hideClose={workflow.busy}>
        <DialogTitle>Undo Smart Add from Day {day}?</DialogTitle>
        <DialogDescription>Restore the timeline and charges on all affected days from before the last Smart Add batch.</DialogDescription>
        {failure && <p role="alert" className="text-sm text-red-800">{failure}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={workflow.busy} onClick={() => setMode(null)}>Cancel</Button>
          <Button type="button" disabled={workflow.busy} onClick={restore}>{failure ? "Retry restore" : "Restore day"}</Button>
        </div>
      </DialogContent>
    </Dialog>}
  </>;
}
