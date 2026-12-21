import { useState, type ReactNode } from 'react';
import { ArrowRight, Car, Landmark, MapPin, Utensils } from 'lucide-react';
import { hotspotService } from '@/services/hotspotService';
import type { ElasticPreviewDay } from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';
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
export function Timeline({ day }: { day: ElasticPreviewDay }) {
  function gap(start: number, end: number) {
    if (end <= start) return null;
    const lunch = day.lunch;
    const wait = (a: number, b: number) =>
      b > a && (
        <li>
          <time>
            {clock(a)}–{clock(b)}
          </time>
          Waiting · {duration(b - a)}
        </li>
      );
    if (!lunch || lunch.start < start || lunch.end > end) return wait(start, end);
    return (
      <>
        {wait(start, lunch.start)}
        <li>
          <time>
            {clock(lunch.start)}–{clock(lunch.end)}
          </time>
          Lunch break
        </li>
        {wait(lunch.end, end)}
      </>
    );
  }
  return (
    <ol className="sa-rail">
      <li>
        <time>{clock(day.start)}</time>
        <strong>Start · {day.pickup ?? 'Pickup'}</strong>
      </li>
      {day.stops.map((s, i) => (
        <li key={i} className="sa-leg">
          <ol>
            {gap(day.stops[i - 1]?.end ?? day.start, s.departPrevious)}
            <li className="sa-drive">
              <time>
                {clock(s.departPrevious)}–{clock(s.arrive)}
              </time>
              <Car size={16} />
              {s.km.toFixed(2)} km · {duration(s.roadMinutes ?? s.arrive - s.departPrevious)} drive
              {s.roadMinutes != null &&
                s.arrive - s.departPrevious > s.roadMinutes &&
                ' + ' + duration(s.arrive - s.departPrevious - s.roadMinutes) + ' buffer'}
            </li>
            {gap(s.arrive, s.start)}
            <li>
              <time>
                {clock(s.start)}
                {s.end > s.start && '–' + clock(s.end)}
              </time>
              <strong>
                {s.kind === 'end' ? 'End · ' : ''}
                {s.name}
              </strong>
              {s.end > s.start && <small>{duration(s.end - s.start)}</small>}
            </li>
          </ol>
        </li>
      ))}
    </ol>
  );
}
