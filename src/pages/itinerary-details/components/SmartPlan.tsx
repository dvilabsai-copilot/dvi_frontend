import { useState, type ReactNode } from 'react';
import { ArrowRight, Car, Landmark, MapPin, Utensils } from 'lucide-react';
import { hotspotService } from '@/services/hotspotService';
import type { ElasticPreviewDay, ElasticTimelineField } from '@/services/elasticSmartAddContract';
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

export function Timeline({ day, onEditDeparture, onTimelineEdit, newlyAddedIds, removedVisits, onCancelAddition, onKeepSaved }: {
  day: ElasticPreviewDay;
  onEditDeparture?: () => void;
  onTimelineEdit?: (edit: TimelineEditRequest) => void;
  newlyAddedIds?: number[];
  removedVisits?: PlanOption["removed"];
  onCancelAddition?: (id: number) => void;
  onKeepSaved?: () => void;
}) {
  function cell(display: string, request?: TimelineEditRequest) {
    return request && onTimelineEdit ? (
      <button type="button"
        className="rounded border border-violet-200 bg-white px-1 text-violet-900 hover:bg-violet-100"
        title={request.label} aria-label={request.label} onClick={() => onTimelineEdit(request)}>
        {display}
      </button>
    ) : display;
  }
  function gap(start: number, end: number, ref: string | undefined, field: 'wait-drive' | 'wait-visit') {
    if (end <= start) return null;
    const lunch = day.lunch;
    const wait = (a: number, b: number, editable: boolean) => b > a && (
      <li>
        <time>{cell(clock(a) + '–' + clock(b), editable && ref ? {
          ref, field, value: b-a, minutes: true, label: 'Edit waiting duration (minutes)',
        } : undefined)}</time>
        Waiting · {duration(b-a)}
      </li>
    );
    if (!lunch || lunch.start < start || lunch.end > end) return wait(start,end,true);
    return <>
      {wait(start,lunch.start,false)}
      <li><time>{clock(lunch.start)}–{clock(lunch.end)}</time>Lunch break</li>
      {wait(lunch.end,end,false)}
    </>;
  }
  return (
    <ol className="sa-rail">
      <li>
        <time>{onEditDeparture ? <button type="button"
          className="rounded border border-violet-300 px-1" onClick={onEditDeparture}>{clock(day.start)} ✎</button> : clock(day.start)}</time>
        <strong>Start · {day.pickup ?? 'Pickup'}</strong>
      </li>
      {day.stops.map((s,i) => {
        const ref=s.ref;
        const id = s.venueId ?? s.id ?? -1;
        const added = s.kind !== "end" && newlyAddedIds?.includes(id);
        const measured=s.roadMinutes;
        const arrivalEdit = ref && measured !== undefined ? {
          ref, field: 'drive-buffer' as const, value:s.arrive, offset:s.departPrevious+measured,
          label: 'Edit scheduled arrival (travel buffer only)',
        } : undefined;
        return <li key={ref ?? i} className="sa-leg"><ol>
          {gap(day.stops[i-1]?.end ?? day.start,s.departPrevious,ref,'wait-drive')}
          <li className="sa-drive">
            <time>
              {cell(clock(s.departPrevious),ref ? {ref,field:'drive-start',value:s.departPrevious,label:'Edit drive departure to '+s.name}:undefined)}
              –{cell(clock(s.arrive),arrivalEdit)}
            </time>
            <Car size={16} />
            {s.km.toFixed(2)} km · {duration(s.roadMinutes ?? s.arrive - s.departPrevious)} drive
            {s.roadMinutes != null && s.arrive-s.departPrevious>s.roadMinutes &&
              ' + '+duration(s.arrive-s.departPrevious-s.roadMinutes)+' buffer'}
          </li>
          {gap(s.arrive,s.start,ref,'wait-visit')}
          <li className={added ? "sa-visit-new" : undefined}>
            <time>
              {cell(clock(s.start),ref && s.editableVisit ? {ref,field:'visit-start',value:s.start,label:'Edit start of '+s.name}:
                s.kind==='end' ? arrivalEdit : undefined)}
              {s.end>s.start && <>–{cell(clock(s.end),ref && s.editableVisit ? {
                ref,field:'visit-duration',value:s.end,offset:s.start,label:'Edit end of '+s.name,
              }:undefined)}</>}
            </time>
            <strong>{s.kind==='end'?'End · ':''}{s.name}{s.kind !== 'end' && newlyAddedIds?.includes(s.venueId ?? s.id ?? -1) && <span className="ml-2 inline-block rounded bg-green-100 px-2 py-1 text-xs font-semibold text-green-800">Newly added</span>}</strong>
            {s.end>s.start && <small>{duration(s.end-s.start)}</small>}
            {added && onCancelAddition && <button type="button" className="sa-visit-action" aria-label={`Cancel addition of ${s.name}`} onClick={() => onCancelAddition(id)}>×</button>}
          </li>
        </ol></li>;
      })}
      {removedVisits?.filter(r => r.routeId === day.routeId).map(r => <li key={`removed-${r.rowId}`} className="sa-visit-removed"><time>{r.oldStart != null && r.oldEnd != null ? `${clock(r.oldStart)}–${clock(r.oldEnd)}` : "—"}</time><strong>{r.name ?? `Place #${r.venueId}`}</strong><span>To be removed</span>{r.oldStart != null && r.oldEnd != null && <small>{duration(r.oldEnd-r.oldStart)}</small>}{onKeepSaved && <button type="button" className="sa-visit-action" onClick={onKeepSaved}>Keep saved visits</button>}</li>)}
    </ol>
  );
}

/** Saved rows are displayed as recorded, not converted into verified route legs. */
export function SavedTimeline({ day }: { day: StayDay }) {
  return <>
    <p className="sa-notice">Saved · verification pending</p>
    <ol className="sa-rail" aria-label={'Saved timeline for Day ' + day.day}>
      <li><time>{clock(day.start)}</time><strong>Start · {day.pickup}</strong></li>
      {[...day.timeline].sort((a,b) => a.start-b.start || a.end-b.end).map((row,i) =>
        <li key={i} className={row.kind === 'Drive' ? 'sa-drive' : undefined}>
          <time>{clock(row.start)}–{clock(row.end)}</time>
          {row.kind === 'Drive' && <Car size={16}/>}
          <strong>{row.name}</strong>
          {row.km != null && <small>{row.km.toFixed(2)} km</small>}
          {row.road != null && <small>{duration(row.road)} drive</small>}
        </li>)}
      <li><time>{day.arrival == null ? '—' : clock(day.arrival)}</time><strong>End · {day.destination}</strong></li>
    </ol>
    {day.warnings.map((warning,i) => <p key={i} className="sa-notice">{warning}</p>)}
  </>;
}
