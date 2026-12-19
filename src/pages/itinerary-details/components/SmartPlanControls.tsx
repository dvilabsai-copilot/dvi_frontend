import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StayDay } from '@/services/smartAdd';
import type { ElasticAction, ElasticDraft, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';
import { Margin } from './SmartPlan';
import { dateLabel, status, type PlanOption, duration, type Labels } from '../utils/smartPlanFacts';

type Editor = { draft: ElasticDraft; days: StayDay[]; edit: (actions: ElasticAction[]) => void };
export function ManualControls({ draft, days, labels, edit }: Editor & { labels: Labels }) {
  const ids = draft.order?.length ? draft.order : draft.requests.map((r) => r.venueId);
  function move(i: number, by: number) {
    const order = [...ids];
    order.splice(i + by, 0, ...order.splice(i, 1));
    edit([{ type: 'order', ids: order }]);
  }
  return (
    <div className="sa-card">
      <h3>Edit manually</h3>
      <p>
        Choose a day and the order within each day. Request priority stays the same. Locked visits stay in place.
      </p>
      {ids.map((id, i) => (
        <div key={id} className="sa-line">
          <strong>{labels.names[id]}</strong>
          <select
            aria-label={'Day for ' + labels.names[id]}
            disabled={labels.confirmed.includes(id) && !labels.existing.includes(id)}
            value={draft.placements?.[id] ?? ''}
            onChange={(e) => edit([{ type: 'place', venueId: id, routeId: Number(e.target.value) || null }])}
          >
            <option value="">Any eligible date</option>
            {days
              .filter((d) => !d.protectedBy.length)
              .map((d) => (
                <option key={d.routeId} value={d.routeId}>
                  {dateLabel(d.date)}
                </option>
              ))}
          </select>
          <Button
            variant="outline"
            aria-label={'Move ' + labels.names[id] + ' up'}
            disabled={!i}
            onClick={() => move(i, -1)}
          >
            <ArrowUp size={16} />
          </Button>
          <Button
            variant="outline"
            aria-label={'Move ' + labels.names[id] + ' down'}
            disabled={i === ids.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown size={16} />
          </Button>
        </div>
      ))}
      {!!draft.order?.length && (
        <Button variant="outline" onClick={() => edit([{ type: 'order', ids: [] }])}>
          Optimize order
        </Button>
      )}
      {days.map((d) => (
        <Hours key={d.routeId + '/' + draft.version} day={d} draft={draft} edit={edit} />
      ))}
    </div>
  );
}
function Hours({ day, draft, edit }: Omit<Editor, 'days'> & { day: StayDay }) {
  const { routeId, bounds } = day;
  const current = draft.hours?.find((h) => h.routeId === routeId);
  const [start, setStart] = useState(current?.start == null ? '' : clock(current.start));
  const [end, setEnd] = useState(current?.cutoff == null ? '' : clock(current.cutoff));
  const minute = (s: string) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);
  const canDepart = bounds && (bounds.earliest < day.start || (bounds.latestStart ?? day.start) > day.start);
  const late = bounds && bounds.latest > day.deadline;
  return (
    <form
      className="sa-line"
      onSubmit={(event) => {
        event.preventDefault();
        edit([{ type: 'hours', routeId, start: minute(start), cutoff: minute(end) }]);
      }}
    >
      <strong>{dateLabel(day.date)}</strong>
      {canDepart && (
        <label>
          Departure{' '}
          <input
            type="time"
            min={clock(bounds.earliest)}
            max={clock(bounds.latestStart ?? day.start)}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
      )}
      {late && (
        <label>
          Latest hotel cutoff{' '}
          <input
            type="time"
            min={clock(day.deadline)}
            max={clock(bounds.latest)}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      )}
      {canDepart || late ? (
        <Button type="submit" variant="outline">
          Check hours
        </Button>
      ) : (
        'Saved hours protected'
      )}
      {current && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => edit([{ type: 'hours', routeId, start: null, cutoff: null }])}
        >
          Reset
        </Button>
      )}
    </form>
  );
}

export function Evidence({
  option,
  preview,
  checking,
  saved,
}: {
  option?: PlanOption;
  preview?: ElasticPreviewResponse;
  checking: boolean;
  saved?: StayDay;
}) {
  const count = option && option.included.length + option.omitted.length;
  const checked = option && option.status !== 'provisional' && !checking;
  const percent = checked && count ? Math.round((option.included.length * 100) / count) : null;
  return (
    <section className="sa-card">
      <h3>Feasibility check</h3>
      <div className="sa-meter">
        <svg viewBox="0 0 120 74" aria-hidden>
          <path d="M10 60 A50 50 0 0 1 110 60" stroke="#e5e7ef" />
          <path
            d="M10 60 A50 50 0 0 1 110 60"
            pathLength="100"
            strokeDasharray={(percent ?? 0) + ' 100'}
            stroke={percent == null ? 'transparent' : percent === 100 ? '#15803d' : '#b45309'}
          />
          <text x="60" y="59" textAnchor="middle">
            {percent == null ? '–' : percent + '%'}
          </text>
        </svg>
        <div>
          <strong>
            {checking
              ? 'Still checking'
              : !preview
                ? 'Choose places'
                : !option && preview.coverage === 'complete'
                  ? 'No route found'
                  : status(option)}
          </strong>
          <p>Requests included{percent != null && ' · ' + option?.included.length + ' of ' + count}</p>
        </div>
      </div>
      {checked && (
        <>
          <h4>Key checks</h4>
          {option.days.map((d) => (
            <div key={d.routeId} className="sa-check">
              <strong>
                {dateLabel(d.date)} · Arrival {clock(d.arrival)}
              </strong>
              <Margin day={d} />
              <p>
                <Check />
                Driving · {duration(d.roadMinutes)} · {d.roadKm.toFixed(1)} km
              </p>
              <p>
                <Check />
                Visits ·{' '}
                {duration(d.visitMinutes ?? d.stops.reduce((n, s) => n + (s.id ? s.end - s.start : 0), 0))}
              </p>
              {d.lunch && d.start <= d.lunch.start && d.arrival >= d.lunch.end && (
                <p>
                  <Check />
                  Lunch · {duration(d.lunch.end - d.lunch.start)}
                </p>
              )}
              {d.waiting > 0 && <p>Waiting · {duration(d.waiting)}</p>}
              {d.warnings?.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </div>
          ))}
        </>
      )}
      {!option && saved?.arrival != null && (
        <>
          <strong>Saved arrival {clock(saved.arrival)}</strong>
          <Margin day={{ arrival: saved.arrival, target: saved.target, cutoff: saved.deadline }} />
        </>
      )}
      {saved?.warnings
        .filter((w) => !option?.days.some((d) => d.warnings?.includes(w)))
        .map((w) => (
          <p className="sa-tight" key={w}>
            {w}
          </p>
        ))}
    </section>
  );
}
export function Tip({ option }: { option?: PlanOption }) {
  const change = option?.timeChanges[0];
  return (
    <section className="sa-card sa-purple">
      <h3>
        <Lightbulb size={18} /> Planning tip
      </h3>
      {option?.legacyRetiming
        ? 'Keep all visits by moving ' +
          option.legacyRetiming.name +
          ' to ' +
          clock(option.legacyRetiming.start) +
          '. You can decline this change.'
        : change
          ? 'Check the revised hours for ' +
            dateLabel(option?.days.find((d) => d.routeId === change.routeId)?.date) +
            ' before approving.'
          : option?.omitted.length
            ? 'Try the whole stay to find another date for the places left out.'
            : option?.days.some((d) => d.waiting > 0)
              ? 'Waiting time may protect opening hours or a fixed visit. Check the timeline before adding another place.'
              : 'Select places in priority order. The planner checks travel and opening hours together.'}
    </section>
  );
}
