import { useState, type ReactNode } from 'react';
import { ArrowRight, Car, Landmark, MapPin, Utensils, Clock3, Sparkles, X } from 'lucide-react';
import { hotspotService } from '@/services/hotspotService';
import type { ElasticPreviewDay, ElasticTimelineField, ElasticRemoval, ElasticAction } from '@/services/elasticSmartAddContract';
import './smart-timeline-compact.css';
import { TimelineClockEditor } from './TimelineClockEditor';
import { clock } from '../utils/smartAddTime';
import type { StayDay } from '@/services/smartAdd';
import {
  dateLabel,
  duration,
  source,
  visits,
  visitTime,
  type Labels,
  type PlanOption,
} from '../utils/smartPlanFacts';
export function Photo({ image }: { image?: string }) {
  const [broken, setBroken] = useState('');
  return image && image !== broken ? (
    <img
      alt=""
      loading="lazy"
      onError={() => setBroken(image)}
      className="sa-photo"
      src={hotspotService.fileBase() + '/uploads/hotspot_gallery/' + encodeURIComponent(image)}
    />
  ) : (
    <span className="sa-photo">
      <Landmark aria-hidden size={22} />
    </span>
  );
}
export function Margin({ day }: { day: Pick<ElasticPreviewDay, 'arrival' | 'target' | 'cutoff'> }) {
  const spare = day.target - day.arrival;
  return (
    <p className={spare < day.cutoff - day.target ? 'sa-tight' : ''}>
      {spare >= 0 && spare < day.cutoff - day.target && 'Tight · '}
      {Math.abs(spare)} min {spare < 0 ? 'past' : 'spare to'} target {clock(day.target)} ·{' '}
      {day.cutoff - day.target} min protected · Cutoff {clock(day.cutoff)}
    </p>
  );
}
export function TimingChanges({ option }: { option: PlanOption }) {
  return option.timeChanges.map((t) => (
    <p key={t.routeId} className="sa-notice">
      {dateLabel(option.days.find((d) => d.routeId === t.routeId)?.date)} · Departure {clock(t.oldStart)} →{' '}
      {clock(t.newStart)}
      {t.oldCutoff != null && t.newCutoff != null && t.oldCutoff !== t.newCutoff && (
        <> · Cutoff {clock(t.oldCutoff)} → {clock(t.newCutoff)}</>
      )}
      {' · '}Arrival {t.oldArrival != null && clock(t.oldArrival) + ' → '}
      {clock(t.newArrival)}
    </p>
  ));
}
export function Changes({ option, labels, omissionAction }: { option: PlanOption; labels: Labels;
  omissionAction?: (venueId: number, reason: string, name: string) => ReactNode;
}) {
  const name = (id: number) => labels.names[id] ?? 'Place #' + id;
  const retimings = option.legacyRetimings ?? (option.legacyRetiming ? [option.legacyRetiming] : []);
  return (
    <>
      {retimings.map((move) => (
        <p className="sa-notice" key={move.rowId}>
          Move {move.name} from {clock(move.oldStart)}–{clock(move.oldEnd)} to {clock(move.start)}–
          {clock(move.end)} on the same day.{move.reason && ' ' + move.reason}
        </p>
      ))}
      <TimingChanges option={option} />
      {option.moves.map((m) => (
        <p key={m.rowId}>
          {name(m.venueId)} moves to Day {option.days.find((d) => d.routeId === m.toRouteId)?.day}
        </p>
      ))}
      {option.removed.map((r) => (
        <p className="sa-notice" key={r.rowId}>
          Remove {r.name ?? name(r.venueId)}
          {r.oldStart != null && r.oldEnd != null && ` (${clock(r.oldStart)}–${clock(r.oldEnd)})`} · {r.reason}
        </p>
      ))}
      {option.evidenceCodes.includes('REPLACEMENT_HISTORY') && option.days.flatMap(day => day.stops.flatMap(stop => {
        const id = stop.venueId ?? stop.id;
        if (id === null) return [];
        const restored = option.restored?.includes(id);
        if (!restored && (!option.included.includes(id) || labels.existing.includes(id))) return [];
        return [<p className="sa-notice" key={id}>
          {restored ? 'Restore' : 'Insert'} {stop.name} · Day {day.day} · {clock(stop.start)}–{clock(stop.end)}
        </p>];
      }))}
      {option.restorationOmissions?.map(stop => (
        <p className="sa-notice" key={stop.venueId}>Couldn’t restore {stop.name} · {stop.reason}</p>
      ))}
      {!!option.omitted.length && (
        <p className="sa-notice">
          {option.evidenceCodes.includes('FIFO') ? 'Oldest eligible request proposed for removal' : 'Left out'} ·{' '}
          {option.omitted.map(name).join(', ')}
        </p>
      )}
      {option.omissionReasons?.map(({ venueId, reason }) => (
        <div key={venueId} className="sa-notice sa-map-notice">
          <span>{name(venueId)} · {reason}</span>
          {omissionAction?.(venueId, reason, name(venueId))}
        </div>
      ))}
    </>
  );
}
export function Gallery({ option, labels }: { option: PlanOption; labels: Labels }) {
  return (
    <>
      {option.days.map((day) => (
        <section key={day.routeId}>
          {option.days.length > 1 && <div className="sa-line">
            <strong>{dateLabel(day.date) ?? 'Day ' + day.day}</strong>
            <span>
              {day.roadKm.toFixed(1)} km · Drive {duration(day.roadMinutes)} · Visits {duration(visitTime(day))}
            </span>
          </div>}
          <ol className="sa-strip" tabIndex={0} aria-label={'Day ' + day.day + ' route'}>
            {day.stops.filter(s => s.id !== null || s.kind === 'lunch').map((s) => {
              const id = s.venueId ?? s.id;
              const lunch = s.kind === 'lunch';
              const retimed = option.legacyRetiming?.name === s.name ||
                option.legacyRetimings?.some(move => move.routeId === day.routeId && move.name === s.name);
              const badge = id === null ? 'Lunch break' : retimed ? 'Retimed' : source(id, labels, option);
              const next = day.stops[day.stops.indexOf(s) + 1];
              return (
                <li key={id ?? 'lunch'}>
                  <div>
                    {lunch ? <span className="sa-photo"><Utensils aria-hidden size={22} /></span> :
                      <Photo image={labels.photos[s.id!] ?? labels.photos[id!]} />}
                    {!lunch && <b>{visits(day).indexOf(s) + 1}</b>}
                    <strong>{s.name}</strong>
                    <span>
                      {clock(s.start)}–{clock(s.end)}
                    </span>
                    <small className={badge === 'New' ? 'sa-purple' : 'sa-blue'}>{badge}</small>
                  </div>
                  {next && (
                    <span className="sa-link">
                      <ArrowRight size={16} />
                      {next.roadMinutes ?? next.arrive - next.departPrevious}m
                    </span>
                  )}
                </li>
              );
            })}
            <li>
              <div>
                <MapPin size={20} />
                <strong>{day.destination ?? day.stops.at(-1)?.name}</strong>
                {clock(day.arrival)}
              </div>
            </li>
          </ol>
        </section>
      ))}
    </>
  );
}
export type TimelineEditRequest = {
  ref: string; field: ElasticTimelineField; value: number; label: string;
  minutes?: boolean; offset?: number;
};

type RailKind = 'start' | 'end' | 'visit' | 'transfer' | 'meal' | 'wait' | 'other';
type RailRow = {
  key: string; start?: number; end?: number; name: string; kind: RailKind;
  time?: ReactNode; detail?: string; change?: 'new' | 'removed';
  remove?: () => void;
  clockEdits?: TimelineEditRequest[];
  clockEditor?: ReactNode;
  clockName?: string;
};
function rowKind(kind: string, name: string): RailKind {
  if (/^(start|end|visit)$/i.test(kind)) return kind.toLowerCase() as RailKind;
  if (/^(drive|transfer|travel)$/i.test(kind)) return 'transfer';
  if (/lunch|breakfast|dinner|meal/i.test(kind + ' ' + name)) return 'meal';
  if (/wait/i.test(kind + ' ' + name)) return 'wait';
  return 'other';
}
function CompactRail({ rows, label, routeId, onTimingActions }: {
  rows: RailRow[]; label: string; routeId?: number; onTimingActions?: (actions: ElasticAction[]) => void;
}) {
  const [openClock, setOpenClock] = useState<string>();
  const closeClock = () => setOpenClock(undefined);
  const icons = { start: MapPin, end: MapPin, visit: Landmark, transfer: Car, meal: Utensils, wait: Clock3, other: Clock3 };
  return <div className="sa-timeline-compact">
    <div className="sa-timeline-columns" aria-hidden="true">
      <span><Clock3 size={14}/> Time</span><span>Activity / Place</span><span>Duration</span>
    </div>
    <ol className="sa-rail sa-timeline-rows" aria-label={label}>
      {rows.map(row => {
        const Icon = icons[row.kind];
        const hasDuration = row.start != null && row.end != null && row.end > row.start;
        const editable = row.change !== 'removed' && Boolean(row.clockEditor || (routeId != null && onTimingActions && row.clockEdits?.length));
        const name = row.clockName ?? row.name;
        const opened = editable && openClock === row.key;
        const display = row.time ?? (row.start == null ? 'Not recorded' : clock(row.start) + (hasDuration ? '–' + clock(row.end!) : ''));
        return <li key={row.key} className="sa-timeline-row" data-kind={row.kind} data-change={row.change}>
          <time>{editable ? <button type="button" className="sa-row-clock" aria-label={'Change time for ' + name}
            title={'Change time for ' + name} aria-expanded={opened}
            onClick={() => setOpenClock(opened ? undefined : row.key)}><span>{display}</span><Clock3 size={15} aria-hidden/></button> : display}</time>
          <div className="sa-timeline-activity">
            {row.change === 'new' ? <Sparkles size={17} aria-hidden/> : <Icon size={17} aria-hidden/>}
            <div className="sa-timeline-name">
              <strong>{row.name}</strong>
              {row.change && <span className="sa-timeline-badge">{row.change === 'new' ? 'New' : 'To be removed'}</span>}
              {row.detail && <small>{row.detail}</small>}
            </div>
          </div>
          <div className="sa-timeline-duration">
            <span>{hasDuration ? duration(row.end! - row.start!) : '—'}</span>
            {row.remove && <button type="button" className="sa-timeline-remove" aria-label={'Remove new request ' + row.name} title="Remove request and check route again" onClick={row.remove}><X size={16}/></button>}
          </div>
          {opened && <div className="sa-row-clock-panel">
            <strong>{name}</strong>
            {row.clockEditor ? <>{row.clockEditor}<button type="button" className="sa-row-clock-close" onClick={closeClock}>Close timing editor</button></>
              : routeId != null && onTimingActions && row.clockEdits && <TimelineClockEditor routeId={routeId} name={name}
                requests={row.clockEdits} onCheck={onTimingActions} close={closeClock}/>}
          </div>}
        </li>;
      })}
    </ol>
  </div>;
}

export function Timeline({ day, onEditDeparture, onTimelineEdit, onTimingActions, departureEditor, newlyAddedIds, removals = [], removalNames, savedDay, removableIds = [], onRemoveRequest }: {
  day: ElasticPreviewDay;
  onEditDeparture?: () => void;
  onTimelineEdit?: (edit: TimelineEditRequest) => void;
  onTimingActions?: (actions: ElasticAction[]) => void;
  departureEditor?: ReactNode;
  newlyAddedIds?: number[];
  removals?: ElasticRemoval[];
  removalNames?: Record<number, string>;
  savedDay?: StayDay;
  removableIds?: number[];
  onRemoveRequest?: (id: number) => void;
}) {
  const rows: RailRow[] = [];
  const canClock = Boolean(day.timelineEditable && onTimingActions);
  const visitRef = (ref?: string) => !!ref && /^h[1-9][0-9]{0,9}$/.test(ref);
  const legRef = (ref?: string) => visitRef(ref) || !!ref && /^(end|via[1-9][0-9]{0,3}|lunch:[a-z0-9-]{1,100})$/.test(ref);
  function cell(display: string, request?: TimelineEditRequest) {
    return request && onTimelineEdit && !canClock ? (
      <button type="button" className="sa-timeline-edit" title={request.label}
        aria-label={request.label} onClick={() => onTimelineEdit(request)}>{display}</button>
    ) : display;
  }
  function gap(start: number, end: number, ref: string | undefined, field: 'wait-drive' | 'wait-visit', key: string) {
    if (end <= start) return;
    const lunch = day.lunch;
    const wait = (a: number, b: number, editable: boolean, suffix: string) => {
      if (b <= a) return;
      rows.push({ key: key + suffix, start: a, end: b, kind: 'wait', name: 'Waiting',
        clockName: 'Waiting before ' + (day.stops.find(stop => stop.ref === ref)?.name ?? 'next stop'),
        clockEdits: canClock && editable && ref && legRef(ref) ? [{ref,field,value:b-a,minutes:true,label:'Edit waiting duration (minutes)'}] : undefined,
        time: cell(clock(a) + '–' + clock(b), editable && ref ? {
          ref, field, value: b-a, minutes: true, label: 'Edit waiting duration (minutes)',
        } : undefined) });
    };
    if (!lunch || lunch.start < start || lunch.end > end) { wait(start,end,true,'wait'); return; }
    wait(start,lunch.start,false,'before-lunch');
    rows.push({key: key + 'lunch', start:lunch.start, end:lunch.end, name:'Lunch break', kind:'meal'});
    wait(lunch.end,end,false,'after-lunch');
  }
  rows.push({ key: 'start', start: day.start, end: day.start, kind:'start', name:'Start · ' + (day.pickup ?? 'Pickup'),
    clockEditor: canClock ? departureEditor : undefined, clockName: 'Day departure',
    time: !canClock && onEditDeparture ? <button type="button" className="sa-timeline-edit" onClick={onEditDeparture}>{clock(day.start)} ✎</button> : undefined });
  day.stops.forEach((s,i) => {
    const ref = s.ref;
    const key = 'stop-' + i;
    const measured = s.roadMinutes;
    const arrivalEdit = ref && typeof measured === 'number' && Number.isFinite(measured) && measured >= 0 ? {
      ref, field: 'drive-buffer' as const, value:s.arrive, offset:s.departPrevious+measured,
      label: 'Edit scheduled arrival (travel buffer only)',
    } : undefined;
    gap(day.stops[i-1]?.end ?? day.start,s.departPrevious,ref,'wait-drive',key+'-a');
    if (s.arrive > s.departPrevious || s.km > 0) rows.push({
      key:key+'-drive', start:s.departPrevious, end:s.arrive, kind:'transfer', name:'Transfer ('+s.km.toFixed(2)+' km)',
      clockName:'Transfer to '+s.name,
      clockEdits: canClock && ref && legRef(ref) ? [
        {ref,field:'drive-start',value:s.departPrevious,label:'Edit drive departure to '+s.name},
        ...(arrivalEdit ? [arrivalEdit] : []),
      ] : undefined,
      time:<>{cell(clock(s.departPrevious),ref ? {ref,field:'drive-start',value:s.departPrevious,label:'Edit drive departure to '+s.name}:undefined)}–{cell(clock(s.arrive),arrivalEdit)}</>,
      detail: measured != null && s.arrive-s.departPrevious>measured
        ? duration(measured)+' drive + '+duration(s.arrive-s.departPrevious-measured)+' buffer' : undefined,
    });
    gap(s.arrive,s.start,ref,'wait-visit',key+'-b');
    const id = s.venueId ?? s.id;
    const kind = rowKind(s.kind,s.name);
    const isNew = kind === 'visit' && id != null && newlyAddedIds?.includes(id);
    rows.push({
      key, start:s.start, end:s.end, kind, name:(s.kind==='end'?'End · ':'')+s.name,
      clockEdits: canClock && ref && visitRef(ref) && s.editableVisit && kind === 'visit' ? [
        {ref,field:'visit-start',value:s.start,label:'Edit start of '+s.name},
        {ref,field:'visit-duration',value:s.end,offset:s.start,label:'Edit end of '+s.name},
      ] : canClock && s.kind === 'end' && arrivalEdit && legRef(ref) ? [arrivalEdit] : undefined,
      time:<>{cell(clock(s.start),ref && s.editableVisit ? {ref,field:'visit-start',value:s.start,label:'Edit start of '+s.name}:
        s.kind==='end' ? arrivalEdit : undefined)}{s.end>s.start && <>–{cell(clock(s.end),ref && s.editableVisit ? {
          ref,field:'visit-duration',value:s.end,offset:s.start,label:'Edit end of '+s.name,
        }:undefined)}</>}</>,
      change:isNew ? 'new' : undefined,
      remove: isNew && id != null && removableIds.includes(id) && onRemoveRequest ? () => onRemoveRequest(id) : undefined,
    });
  });
  // Ghost rows describe the original saved slots, not time consumed by the proposed route.
  // Unknown original timings stay unknown; never borrow the new visit's scheduled slot.
  const seen = new Set<number>();
  for (const removal of removals) {
    if (removal.routeId !== day.routeId || seen.has(removal.rowId)) continue;
    seen.add(removal.rowId);
    const savedMatches = savedDay?.routeId === day.routeId
      ? savedDay.timeline.filter(r => r.kind === 'Visit' && r.hotspotId === removal.venueId)
      : undefined;
    const saved = savedMatches?.length === 1 ? savedMatches[0] : undefined;
    const originalStart = removal.oldStart ?? saved?.start;
    const originalEnd = removal.oldEnd ?? saved?.end;
    const row: RailRow = { key:'removed-'+removal.rowId, kind:'visit', name:removal.name ?? removalNames?.[removal.venueId] ?? 'Place #'+removal.venueId,
      start:originalStart, end:originalEnd, change:'removed' };
    // Keep active route order; place the ghost after active rows that start at or before its old start.
    const at = originalStart == null ? -1 : rows.findIndex(existing => existing.start != null && existing.start > originalStart);
    if (at < 0) rows.push(row); else rows.splice(at,0,row);
  }
  return <CompactRail key={day.routeId} rows={rows} label={'Proposed timeline for Day '+day.day} routeId={day.routeId} onTimingActions={canClock ? onTimingActions : undefined}/>;
}

/** Saved rows are displayed as recorded, not converted into verified route legs. */
export function SavedTimeline({ day, hideVerificationNotice = false }: { day: StayDay; hideVerificationNotice?: boolean }) {
  const rows: RailRow[] = [{key:'start',start:day.start,end:day.start,kind:'start',name:'Start · '+day.pickup}];
  [...day.timeline].sort((a,b)=>a.start-b.start||a.end-b.end).forEach((row,i)=>{
    const kind = rowKind(row.kind,row.name);
    rows.push({key:'saved-'+i,start:row.start,end:row.end,kind,name:row.name,
      detail:row.km != null ? row.km.toFixed(2)+' km' + (row.road != null && row.end-row.start !== row.road ? ' · '+duration(row.road)+' drive' : '') : undefined});
  });
  rows.push({key:'end',start:day.arrival??undefined,end:day.arrival??undefined,kind:'end',name:'End · '+day.destination});
  return <>
    {!hideVerificationNotice && <p className="sa-notice">Saved · verification pending</p>}
    <CompactRail rows={rows} label={'Saved timeline for Day '+day.day}/>
    {day.warnings.map((warning,i)=><p key={i} className="sa-notice">{warning}</p>)}
  </>;
}
