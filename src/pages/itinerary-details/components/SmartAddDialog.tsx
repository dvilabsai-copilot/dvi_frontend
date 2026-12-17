import { useId, useRef, useState } from "react";
import { ImageOff, Sparkles, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { HotspotGalleryCaption } from "@/components/HotspotGalleryCaption";
import { hotspotService } from "@/services/hotspotService";
import type { Suggestion } from "@/services/smartAdd";
import { useSmartSelection, type SmartWorkflow } from "../hooks/useSmartAdd";
import { clock } from "../utils/smartAddTime";
import { SmartAddTimeline } from "./SmartAddTimeline";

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

type Props = { workflow: SmartWorkflow; route: number; day: number; close: () => void; restoreFocus: (event: Event) => void };
function SmartAddDialog({ workflow, route, day, close, restoreFocus }: Props) {
  const { data, review, pending, error, reviewId, selected, choose, reload, fail } = useSmartSelection(workflow.plan, route);
  const conflicts = review?.conflicts.length ? review.conflicts : data?.conflicts;
  async function confirm() {
    if (!reviewId || pending || workflow.busy) return;
    try { if (await workflow.commit(route, reviewId, false)) close(); } catch (e) { fail(e); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !workflow.busy) close(); }}>
    <DialogContent onCloseAutoFocus={restoreFocus} overlayClassName="z-[1100]" className="z-[1101] flex max-h-[96dvh] w-[96vw] max-w-[100rem] flex-col gap-3 overflow-hidden p-4 sm:p-6" hideClose={workflow.busy}>
      <div>
        <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-violet-700" /> AI Smart Add · Day {day}</DialogTitle>
        <DialogDescription className="mt-1">Keep all scheduled visits. Review the combined route before saving.</DialogDescription>
      </div>
      {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error} <Button type="button" variant="link" onClick={reload}>Refresh suggestions</Button></div>}
      {!data && pending && <p role="status" className="py-8 text-center text-sm">Checking opening hours, roads and available time…</p>}
      {data && <div className="grid min-h-0 min-w-0 gap-4 overflow-y-auto lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(18rem,2fr)_minmax(0,5fr)] lg:overflow-hidden">
        <div className="min-w-0 pr-1 lg:min-h-0 lg:overflow-y-auto">
          <fieldset disabled={workflow.busy} aria-label="Suggested visits" className="min-w-0 space-y-3">
            <div className="sticky top-0 z-10 space-y-2 bg-background pb-2">
              <h3 className="text-sm font-semibold">{data.source === "ai" ? "AI ranked · DVI checked" : "DVI rules · no AI ranking"} · {data.candidates.length} suggestions</h3>
              {!!data.candidates.length && <div className="flex flex-wrap gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => choose(data.four)}>Pick 4 for me</Button>
                {data.five.length >= 5 && <Button type="button" size="sm" variant="outline" onClick={() => choose(data.five)}>Pick 5</Button>}
                <Button type="button" size="sm" variant="outline" onClick={() => choose(data.candidates.map(c => c.id))}>Select all eligible</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => choose([])}>Clear</Button>
              </div>}
              {data.candidates.length > 0 && data.four.length < 4 && <p className="text-xs text-slate-600">Best combined fit found for Pick 4 · {data.four.length} of 4</p>}
              {workflow.openWholeTrip && <Button type="button" size="sm" variant="outline" disabled={pending}
                onClick={() => {
                  close();
                  workflow.openWholeTrip?.(selected.length === 1 ? selected[0] : undefined);
                }}>
                {selected.length === 1 ? "Check this stop across days" : "Check all days instead"}
              </Button>}
            </div>
            {data.candidates.map(c => <SmartAddSuggestionCard key={c.id} item={c} checked={selected.includes(c.id)}
              toggle={() => choose(selected.includes(c.id) ? selected.filter(id => id !== c.id) : [...selected,c.id])} />)}
          </fieldset>
        </div>
        <div className="min-w-0 pr-1 lg:min-h-0 lg:overflow-y-auto" aria-live="polite">
          <fieldset disabled={workflow.busy} aria-label="Route review" className="min-w-0 space-y-3">
            {pending && <p role="status" className="text-sm text-violet-800">Verifying {selected.length} additions together…</p>}
            {!!conflicts?.length && <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              {conflicts.map((c,i) => <p key={i}>{c}</p>)}
              {!!review?.alternative.length && <Button type="button" variant="outline" size="sm" onClick={() => choose(review.alternative)}>
                Review {review.alternative.length} that fit</Button>}
            </div>}
            <SmartAddTimeline dayNumber={day} before={data.before} review={review} reload={reload} />
          </fieldset>
        </div>
      </div>}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t pt-3">
        <span className="mr-auto text-sm font-medium" role="status">{selected.length} selected</span>
        <Button type="button" variant="outline" disabled={workflow.busy} onClick={close}>Cancel</Button>
        <Button type="button" disabled={!reviewId || workflow.busy} onClick={confirm}>
          {workflow.busy ? "Saving…" : "Confirm " + selected.length + (selected.length === 1 ? " addition" : " additions")}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}

export function SmartAddAction({ workflow, route, day, disabled }: Omit<Props,"close" | "restoreFocus"> & { disabled: boolean }) {
  const [mode, setMode] = useState<"add" | "undo" | null>(null);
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
    try { if (await workflow.commit(route,undo,true)) setMode(null); }
    catch (e) { setFailure(e instanceof Error ? e.message : "Unable to restore this day. Reload the quotation."); }
  }
  return <>
    <Button type="button" size="sm" className="h-8 rounded-xl bg-violet-700 text-white hover:bg-violet-800"
      ref={addButton} disabled={disabled || workflow.busy} onClick={event => { launcher.current = event.currentTarget; setMode("add"); }}><Sparkles className="mr-2 h-4 w-4" />AI Smart Add</Button>
    {undo && <Button type="button" size="sm" variant="outline" disabled={disabled || workflow.busy} onClick={event => { launcher.current = event.currentTarget; setFailure(""); setMode("undo"); }}>
      <Undo2 className="mr-1 h-4 w-4" />Undo additions</Button>}
    {mode === "add" && <SmartAddDialog workflow={workflow} route={route} day={day} close={() => setMode(null)} restoreFocus={restoreFocus} />}
    {mode === "undo" && undo && <Dialog open onOpenChange={open => { if (!open && !workflow.busy) setMode(null); }}>
      <DialogContent onCloseAutoFocus={restoreFocus} overlayClassName="z-[1100]" className="z-[1101]" hideClose={workflow.busy}>
        <DialogTitle>Undo additions to Day {day}?</DialogTitle>
        <DialogDescription>Restore the timeline and charges from before the last Smart Add batch.</DialogDescription>
        {failure && <p role="alert" className="text-sm text-red-800">{failure}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={workflow.busy} onClick={() => setMode(null)}>Cancel</Button>
          <Button type="button" disabled={workflow.busy} onClick={restore}>{failure ? "Retry restore" : "Restore day"}</Button>
        </div>
      </DialogContent>
    </Dialog>}
  </>;
}
