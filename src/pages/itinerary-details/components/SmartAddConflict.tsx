import { useEffect, useId, useState } from 'react';
import { AlertTriangle, CalendarDays, Clock3, Landmark, RefreshCw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDetourDetails, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import type { StayVenue } from '@/services/smartAdd';
import { clock } from '../utils/smartAddTime';
import { duration, type PlanOption } from '../utils/smartPlanFacts';
import { Photo } from './SmartPlan';
import './smart-add-conflict.css';

type Window = ElasticDetourDetails['windows'][number];
export function useConflictEvidence(plan: number, route: number, previewId?: string, dayRoute?: number, venueId?: number) {
  const key = previewId && dayRoute != null && venueId != null ? JSON.stringify([plan, route, previewId, dayRoute, venueId]) : '';
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ key: string; details?: ElasticDetourDetails; error?: string }>();
  useEffect(() => {
    if (!key || !previewId || dayRoute == null || venueId == null) return;
    const abort = new AbortController();
    setResult(undefined);
    void Promise.resolve().then(() => elasticSmartAdd.detour(plan, route, previewId, dayRoute, venueId, abort.signal)).then(({details}) => {
      if (abort.signal.aborted) return;
      if (details.venueId !== venueId || details.routeId !== dayRoute) throw new Error('The conflict evidence does not match this place and day.');
      setResult({key, details});
    }).catch(error => {
      if (!abort.signal.aborted) setResult({key, error: error instanceof Error ? error.message : 'Unable to load measured timing.'});
    });
    return () => abort.abort();
  }, [key, plan, route, previewId, dayRoute, venueId, attempt]);
  const current = key && result?.key === key ? result : undefined;
  return {details: current?.details, error: current?.error, loading: !!key && !current, retry: () => retry(n => n + 1)};
}

/** Only describe a measured insertion, never invent a last-entry time or claim all routes fail. */
export function openingConflict(visit: {start: number; end: number} | undefined, windows: Window[]) {
  if (!visit || !windows.length) return undefined;
  const ordered = [...windows].sort((a,b) => a.start - b.start);
  if (ordered.some(w => visit.start >= w.start && visit.start <= (w.lastEntry ?? w.end) && visit.end <= w.end)) return undefined;
  const last = ordered[ordered.length - 1];
  if (visit.start >= last.end) return `This attempted visit reaches at ${clock(visit.start)}, at or after closing (${clock(last.end)}).`;
  if (last.lastEntry != null && visit.start > last.lastEntry) return `This attempted visit reaches at ${clock(visit.start)}, ${visit.start - last.lastEntry} min after last entry (${clock(last.lastEntry)}). Closes at ${clock(last.end)}.`;
  if (visit.start >= last.start && visit.end > last.end) return `This attempted visit ends at ${clock(visit.end)}, after closing (${clock(last.end)}).`;
  return `The attempted visit ${clock(visit.start)}–${clock(visit.end)} does not fit a full opening window.`;
}

export function findResolution(previews: ElasticPreviewResponse[], venueId: number, routeId: number, nextRoute?: number, attemptedStart?: number, kind: 'earlier' | 'next' = 'earlier') {
  if (kind === 'next' && nextRoute == null) return undefined;
  const candidates = previews.flatMap(preview => preview.options.flatMap(option => {
    if (option.status === 'provisional' || option.removed.length || option.moves.length || option.omitted.length || !option.included.includes(venueId)) return [];
    const day = option.days.find(d => d.routeId === (kind === 'earlier' ? routeId : nextRoute));
    const visit = day?.stops.find(s => s.kind === 'visit' && (s.venueId ?? s.id) === venueId);
    if (!day || !visit || (kind === 'earlier' && attemptedStart != null && visit.start >= attemptedStart)) return [];
    return [{preview, option, day, visit}];
  }));
  return candidates.sort((a,b) => a.option.timeChanges.length - b.option.timeChanges.length ||
    a.visit.start - b.visit.start || a.day.roadKm - b.day.roadKm)[0];
}

export function laterAlternatives(catalogue: StayVenue[], route: number, excluded: number[], details?: ElasticDetourDetails, fallbackWindows: Window[] = []) {
  const windows = details?.windows.length ? details.windows : fallbackWindows;
  const threshold = details?.insertion?.visit?.start ?? (windows.length ? Math.max(...windows.map(w => w.lastEntry ?? w.end)) : undefined);
  if (threshold == null) return [];
  return catalogue.flatMap(item => {
    if (!item.requestable || excluded.includes(item.id)) return [];
    const slot = item.availability.find(a => a.routeId === route && a.requestable);
    if (!slot?.duration || !slot.windows.some(w => {
      const start = Math.max(w.start, threshold);
      return start <= (w.lastEntry ?? w.end) && start + slot.duration! <= w.end;
    })) return [];
    return [{id: item.id, name: item.name}];
  });
}

export function ConflictTimeline({ name, image, details, windows, minutes, reason, loading, error, retry }: {
  name: string; image?: string; details?: ElasticDetourDetails; windows: Window[]; minutes?: number | null;
  reason: string; loading: boolean; error?: string; retry: () => void;
}) {
  const visit = details?.insertion?.visit;
  const hours = details?.windows ?? windows;
  const conflict = openingConflict(visit, hours);
  return <section className="sa-conflict-evidence" aria-label={'Operating hours check for ' + name}>
    <div className="sa-conflict-row">
      <XCircle size={20} aria-hidden />
      <strong>{visit ? clock(visit.start) + '–' + clock(visit.end) : 'Not scheduled'}</strong>
      <Photo image={image}/>
      <div><strong>{name}</strong><small className="sa-conflict-badge">Cannot fit current plan</small></div>
      <span>{minutes != null ? duration(minutes) : '—'}</span>
    </div>
    <div className="sa-hours-check">
      <h3><Clock3 size={17}/> Operating Hours Check – {name}</h3>
      <div className="sa-hours-body">
        <Photo image={image}/>
        <div className="sa-hour-windows">
          {hours.length ? hours.map((w, i) => <div key={i} className="sa-hour-window">
            <div><small>Opens</small><strong>{clock(w.start)}</strong></div>
            <div><small>Last Entry</small><strong>{w.lastEntry != null ? clock(w.lastEntry) : 'Not recorded'}</strong></div>
            <div><small>Closes</small><strong>{clock(w.end)}</strong></div>
          </div>) : <p>Opening hours unavailable.</p>}
        </div>
      </div>
      <div className="sa-conflict-message"><AlertTriangle size={17}/><div><strong>{conflict ? 'Time Conflict' : 'Feasibility Check'}</strong><p>{conflict ?? details?.reason ?? reason}</p>
        {details?.insertion?.conflicts.filter(c => c.name !== name || !conflict).map((c,i) => <p key={i}>{c.name}: {c.reason}</p>)}
        {details?.gap && <p>Longest available opening gap: {duration(details.gap.minutes)}; shortfall {duration(details.gap.shortfall)} before driving or lunch.</p>}
        {loading && <p role="status">Checking measured insertion…</p>}
        {error && <p role="status">Measured insertion unavailable. <Button variant="link" size="sm" onClick={retry}>Retry timing check</Button></p>}
        {!visit && !loading && !error && <p>No measured attempted visit time is available.</p>}
      </div></div>
      {visit && <p className="sa-conflict-caption">Attempted insertion only — not part of the saved itinerary.</p>}
    </div>
  </section>;
}

type Candidate = ReturnType<typeof findResolution>;
type Choice = 'earlier' | 'next' | 'alternative' | 'skip';
export function ConflictResolution({ name, reason, earlier, next, nextDay, nextCheckable, alternatives, disabled, checking, searchDone, message, onSearch, onNext, onAdopt, onAlternative, onSkip }: {
  name: string; reason: string; earlier: Candidate; next: Candidate; nextDay?: number; nextCheckable: boolean;
  alternatives: {id: number; name: string}[]; disabled: boolean; checking: boolean; searchDone: boolean; message?: string;
  onSearch: () => void; onNext: () => void; onAdopt: (preview: ElasticPreviewResponse, option: PlanOption) => void;
  onAlternative: (id: number) => void; onSkip: () => void;
}) {
  const group = useId();
  const [choice, setChoice] = useState<Choice>('earlier');
  const [alternative, setAlternative] = useState<number>();
  const validAlternative = alternatives.some(a => a.id === alternative);
  const canContinue = choice === 'earlier' ? !!earlier || !searchDone : choice === 'next' ? !!next || nextCheckable : choice === 'alternative' ? validAlternative : true;
  const rows = [
    {value: 'earlier', Icon: RefreshCw, title: 'Reorder & Visit Earlier', description: earlier ? `Day ${earlier.day.day}: ${clock(earlier.visit.start)}–${clock(earlier.visit.end)}. Review the revised route.` : searchDone ? 'No verified earlier route was found without removing other visits.' : 'Check for an earlier feasible visit without removing saved places.'},
    {value: 'next', Icon: CalendarDays, title: 'Move to Next Day', description: next ? `Day ${next.day.day}: ${clock(next.visit.start)}–${clock(next.visit.end)}.` : nextCheckable ? `Check availability on Day ${nextDay} before moving the request.` : 'No eligible next day is available within the current stay.'},
    {value: 'alternative', Icon: Landmark, title: 'Choose an Alternative (Open Later)', description: 'Choose another available place with a later opening window; the revised route still needs verification.'},
    {value: 'skip', Icon: XCircle, title: 'Do Not Add This Place', description: 'Remove this new request only. Keep your saved itinerary unchanged.'},
  ] as const;
  return <section className="sa-resolution" aria-label="Resolve hotspot conflict">
    <div className="sa-conflict-message"><AlertTriangle size={19}/><div><strong>{name} cannot be added to the current plan.</strong><p>{reason}</p></div></div>
    <h3>Choose a Resolution</h3>
    <fieldset disabled={disabled || checking} className="sa-resolution-options">
      {rows.map(({value,Icon,title,description}) => <label key={value} className="sa-resolution-option" data-selected={choice === value} data-recommended={value === 'earlier' && !!earlier}>
        <input type="radio" name={group} checked={choice === value} onChange={() => setChoice(value)}/>
        <Icon size={19} aria-hidden/>
        <span><strong>{title}</strong>{value === 'earlier' && earlier && <small className="sa-resolution-recommended">Recommended</small>}<small>{description}</small></span>
      </label>)}
      {choice === 'alternative' && <label className="sa-alternative-select">Alternative hotspot
        <select value={validAlternative ? alternative : ''} onChange={e => setAlternative(Number(e.target.value) || undefined)}>
          <option value="">Select a place</option>
          {alternatives.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        {!alternatives.length && <small>No later-opening alternatives in the loaded catalogue. Browse more places or clear the search.</small>}
      </label>}
    </fieldset>
    {message && <p role="status">{message}</p>}
    <div className="sa-resolution-footer">
      <Button variant="outline" disabled={disabled || checking} onClick={onSkip}>Discard request</Button>
      <Button className="sa-primary" disabled={disabled || checking || !canContinue} onClick={() => {
        if (choice === 'earlier') { if (earlier) onAdopt(earlier.preview, earlier.option); else onSearch(); }
        else if (choice === 'next') { if (next) onAdopt(next.preview, next.option); else onNext(); }
        else if (choice === 'alternative' && validAlternative) onAlternative(alternative!);
        else if (choice === 'skip') onSkip();
      }}>{checking ? 'Checking…' : choice === 'earlier' && !earlier ? 'Check earlier route' : choice === 'next' && !next ? 'Check next day' : 'Preview Revised Plan'}</Button>
    </div>
  </section>;
}
