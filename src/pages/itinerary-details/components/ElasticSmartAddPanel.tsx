import { useEffect, useRef, useState } from 'react';
import { ImageOff, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { StayVenue } from '@/services/smartAdd';
import { hotspotService } from '@/services/hotspotService';
import { useElasticSmartAdd } from '../hooks/useElasticSmartAdd';
import { clock } from '../utils/smartAddTime';
import { SmartAddTimeline } from './SmartAddTimeline';
import { useElasticPreview } from '../hooks/useElasticPreview';
import { ElasticProposedRoute } from './ElasticProposedRoute';
import { ElasticExactReview } from './ElasticExactReview';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticConfirmInput, ElasticReviewResponse, ElasticSavedVisit } from '@/services/elasticSmartAddContract';
import { ELASTIC_PREFERENCES, type ElasticPreference } from '@/services/elasticSmartAddContract';
import type { SmartWorkflow } from '../hooks/useSmartAdd';
import { ElasticQuoteUsage } from './ElasticQuoteUsage';

function Venue({ item, checked, disabled, toggle }: {
  item: StayVenue; checked: boolean; disabled: boolean; toggle: () => void;
}) {
  const [unavailable, setUnavailable] = useState(false);
  const image = item.gallery[0];
  return <label className="flex items-start gap-3 rounded-lg border p-2">
    {image && !unavailable
      ? <img loading="lazy" src={hotspotService.fileBase() + '/uploads/hotspot_gallery/' + encodeURIComponent(image)}
          alt="" onError={() => setUnavailable(true)} className="h-16 w-20 rounded object-cover" />
      : <ImageOff aria-hidden className="h-16 w-20 shrink-0 rounded bg-slate-100 p-4 text-slate-500" />}
    <span className="min-w-0 flex-1">
      <strong className="block text-sm">{item.name}</strong>
      {item.priority > 0 && <span className="text-xs text-slate-600">Priority {item.priority}</span>}
      {item.availability.map(day => <span key={day.routeId} className="block text-xs text-slate-600">
        Day {day.day} · {day.duration ? day.duration + ' min · ' : ''}
        {day.windows.map(window => clock(window.start) + '–' + clock(window.end)).join(', ')}
        <span className="block">{day.reason}</span>
      </span>)}
    </span>
    <input className="mt-1 accent-violet-700" type="checkbox" aria-label={item.name} checked={checked}
      disabled={disabled} onChange={toggle} />
  </label>;
}

export function ElasticSmartAddPanel({ plan, route, day, close, classic, workflow }: {
  plan: number; route: number; day: number; close: () => void; classic: () => void; workflow: SmartWorkflow;
}) {
  const editor = useElasticSmartAdd(plan, route);
  const planner = useElasticPreview(plan, route, editor.mode, editor.draft, editor.pending || editor.loading || Boolean(editor.error),
    editor.open?.aiAvailable);
  const [visible, setVisible] = useState(route);
  const open = editor.open;
  const selected = editor.selected;
  const current = open?.beforeDays.find(item => item.routeId === visible) ?? open?.beforeDays[0];
  const [names, setNames] = useState<Record<number, string>>({});
  const [review, setReview] = useState<ElasticReviewResponse>();
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [usage, setUsage] = useState(false);
  const reviewRead = useRef<AbortController>();
  const selectedPreview = planner.preview;
  const selectedOption = planner.option;
  const exact = !editor.pending && review?.optionId === selectedOption?.optionId && review?.previewId === selectedPreview?.previewId
    && review?.stateHash === editor.draft?.stateHash ? review : undefined;
  useEffect(() => {
    setReview(undefined);
    setReviewError('');
    setReviewing(false);
    return () => reviewRead.current?.abort();
  }, [selectedPreview?.previewId, selectedOption?.optionId]);
  async function inspect() {
    if (!selectedPreview || !selectedOption || selectedOption.status === 'provisional' || reviewing) return;
    const { draftId, version, stateHash, previewId } = selectedPreview;
    const optionId = selectedOption.optionId;
    const controller = new AbortController();
    reviewRead.current?.abort();
    reviewRead.current = controller;
    setReviewing(true);
    setReviewError('');
    try {
      const result = await elasticSmartAdd.review(plan, route, optionId, { draftId, version, stateHash, previewId }, controller.signal);
      if (controller.signal.aborted) return;
      if (result.optionId !== optionId || result.version !== version || result.stateHash !== stateHash || result.previewId !== previewId) {
        throw new Error('The route changed. Review the latest option.');
      }
      setReview(result);
    } catch (error) {
      if (!controller.signal.aborted) setReviewError(error instanceof Error ? error.message : 'Unable to verify this route.');
    } finally {
      if (!controller.signal.aborted) setReviewing(false);
    }
  }
  function changeRetiming(visit: ElasticSavedVisit, declined: boolean) {
    setReview(undefined);
    editor.edit([{ type: 'decline-retiming', rowId: visit.rowId, routeId: visit.routeId, declined }]);
  }
  async function confirm(input: ElasticConfirmInput) {
    if (!exact || !workflow.commitElastic || workflow.busy) return;
    setReviewError('');
    try {
      if (await workflow.commitElastic(route, exact.reviewId, input)) close();
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : 'Unable to confirm this route.');
    }
  }
  useEffect(() => {
    if (!open) return;
    const entries = [...open.catalogue, ...open.requestedVenues, ...open.beforeDays.flatMap(item => item.controls)];
    setNames(existing => ({ ...existing, ...Object.fromEntries(entries.map(item => [item.id, item.name])) }));
  }, [open]);
  const blocked = editor.loading || editor.discarding || workflow.busy || !!editor.error;
  return <>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-violet-700" />
          AI Smart Add · Plan your stay</DialogTitle>
        <DialogDescription>Choose the hotspots you want to visit.</DialogDescription>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={editor.mode === 'stay' ? 'default' : 'outline'} onClick={() => editor.setMode('stay')} disabled={editor.pending}>Whole stay</Button>
        <Button variant={editor.mode === 'day' ? 'default' : 'outline'} onClick={() => editor.setMode('day')} disabled={editor.pending}>Day {day} only</Button>
        <Button variant="ghost" onClick={classic} disabled={editor.pending || editor.discarding}>Smart Add V2</Button>
        {workflow.elasticUsage && <Button variant="ghost" onClick={() => setUsage(value => !value)}>API usage</Button>}
      </div>
    </div>
    {editor.error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
      {editor.error} <Button variant="link" onClick={editor.reload}>Refresh draft</Button>
    </div>}
    {editor.loading && <p role="status" className="text-sm">Loading the itinerary and hotspot catalogue…</p>}
    {usage && workflow.elasticUsage && <ElasticQuoteUsage plan={plan} route={route} close={() => setUsage(false)} />}
    {open?.warnings.map(warning => <p key={warning} role="status" className="rounded-lg bg-amber-50 p-2 text-sm">{warning}</p>)}
    {open && <div className="grid min-h-0 gap-4 overflow-auto md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-3 overflow-auto" aria-label="Hotspot catalogue">
        <p className="text-sm font-medium">{open.counts.remaining} remaining · {open.counts.selectable} available to check · {selected.length} requested</p>
        {open.aiAvailable && <label className="block text-sm">
          Route preference
          <select className="ml-2 rounded border p-1" disabled={blocked || editor.pending} value={editor.draft?.preference ?? 'neutral'}
            onChange={event => {
              const value = event.target.value as ElasticPreference;
              if (ELASTIC_PREFERENCES.includes(value)) editor.edit([{ type: 'preference', value }]);
            }}>
            <option value="neutral">No preference</option>
            <option value="earlier-return">Earlier return</option>
            <option value="avoid-early">Avoid early departure</option>
            <option value="less-waiting">Less waiting</option>
            <option value="less-driving">Less driving</option>
          </select>
        </label>}
        {selected.length > 0 && <section aria-label="Requested hotspots" className="rounded-lg border p-2">
          <h3 className="font-medium">Requested in this order</h3>
          <ol className="list-decimal space-y-1 pl-6">{selected.map(id => <li key={id}>
            {names[id] ?? 'Hotspot #' + id} <Button variant="ghost" size="sm" disabled={blocked}
              aria-label={'Remove ' + (names[id] ?? 'hotspot ' + id)} onClick={() => editor.toggle(id)}>Remove</Button>
          </li>)}</ol>
        </section>}
        <input type="search" aria-label="Search hotspots" className="w-full rounded border p-2"
          value={editor.search} onChange={event => editor.setSearch(event.target.value)} disabled={editor.pending} />
        <Button variant="ghost" size="sm" disabled={blocked || !selected.length}
          onClick={() => editor.edit(selected.map(venueId => ({ type: 'remove', venueId })))}>Clear requests</Button>
        {!open.catalogue.length && <p className="text-sm text-slate-600">No hotspots on this page.</p>}
        {open.catalogue.map(item => <Venue key={item.id} item={item} checked={selected.includes(item.id)}
          disabled={blocked || (!selected.includes(item.id) && (!item.requestable ||
            selected.filter(id => !editor.draft?.confirmed?.includes(id)).length >= open.selectionLimit))}
          toggle={() => editor.toggle(item.id)} />)}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={!editor.offset || blocked || editor.pending}
            onClick={() => editor.setOffset(Math.max(0, open.paging.offset - open.paging.limit))}>Previous page</Button>
          <Button variant="outline" size="sm" disabled={blocked || editor.pending || open.paging.offset + open.paging.limit >= open.paging.total}
            onClick={() => editor.setOffset(open.paging.offset + open.paging.limit)}>Next page</Button>
        </div>
      </div>
      <div className="space-y-3 overflow-auto" aria-label="Saved stay">
        <div className="flex flex-wrap gap-2">{open.beforeDays.map(item =>
          <Button key={item.routeId} variant={item.routeId === current?.routeId ? 'default' : 'outline'}
            aria-pressed={item.routeId === current?.routeId} size="sm" onClick={() => setVisible(item.routeId)}>Day {item.day}</Button>
        )}</div>
        {current && <>
          {current.protectedBy.map(reason => <p key={reason} className="text-sm text-amber-900">{reason}</p>)}
          <SmartAddTimeline key={current.routeId} dayNumber={current.day} before={current} review={null} reload={editor.reload} />
        </>}
        {planner.checking && <p role="status" className="text-sm">Checking opening hours, roads and route combinations…</p>}
        {planner.error && <p role="alert" className="text-sm text-red-800">{planner.error} <Button variant="link" onClick={planner.retry}>Retry</Button></p>}
        {editor.draft?.declinedRetimings?.map(visit => {
          const saved = open.beforeDays.find(item => item.routeId === visit.routeId)?.controls.find(item => item.rowId === visit.rowId);
          return saved && <div key={visit.rowId} className="flex flex-wrap items-center gap-2 text-sm">
            <span>Keeping the saved time for {saved.name}.</span>
            <Button size="sm" variant="outline" disabled={blocked || editor.pending} onClick={() => changeRetiming(visit, false)}>
              Reconsider changing the time
            </Button>
          </div>;
        })}
        {planner.preview && !exact && <ElasticProposedRoute preview={planner.preview} option={planner.option} choose={planner.choose}
          retry={planner.retry} compare={planner.compare} label={id => names[id] ?? 'Hotspot #' + id}
          declineRetiming={() => { if (selectedOption?.legacyRetiming) changeRetiming(selectedOption.legacyRetiming, true); }}
          normal={() => editor.edit(planner.option?.timeChanges.flatMap(change =>
            change.required.map(boundary => ({ type: 'decline', routeId: change.routeId, boundary, declined: true }))) ?? [])} />}
        {reviewError && <p role="alert" className="text-sm text-red-800">{reviewError}</p>}
        {!exact && !reviewing && planner.recommendation && <Button variant="outline" onClick={() => planner.showAdvice(!planner.showingAdvice)}>
          {planner.showingAdvice ? 'Show DVi rules options' : 'Compare AI recommendation'}
        </Button>}
        {exact && <ElasticExactReview key={exact.reviewId} review={exact} busy={workflow.busy}
          dismiss={() => setReview(undefined)} confirm={confirm}
          declineRetiming={exact.legacyRetiming ? () => changeRetiming(exact.legacyRetiming!, true) : undefined} />}
        {!exact && selectedOption && selectedOption.status !== 'provisional' && workflow.commitElastic &&
          <Button disabled={blocked || reviewing} onClick={() => { void inspect(); }}>
            {reviewing ? 'Verifying roads and charges…' : 'Review route'}
          </Button>}
      </div>
    </div>}
    <div className="flex items-center justify-end gap-2 border-t pt-3">
      {editor.pending && <span role="status" className="text-sm">Saving requests…</span>}
      <Button variant="outline" disabled={editor.pending || editor.discarding || workflow.busy} onClick={close}>Close</Button>
      <Button variant="ghost" disabled={!open || editor.pending || editor.discarding || workflow.busy}
        onClick={() => { void editor.discard().then(done => { if (done) close(); }); }}>Discard draft</Button>
    </div>
  </>;
}
