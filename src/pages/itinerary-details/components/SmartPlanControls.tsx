import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Lightbulb, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StayDay } from '@/services/smartAdd';
import type { ElasticAction, ElasticDraft, ElasticPreviewResponse, NightOffer } from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';
import { Margin } from './SmartPlan';
import { dateLabel, status, type PlanOption, duration, visitTime, visits, type Labels } from '../utils/smartPlanFacts';

type Editor = { draft: ElasticDraft; days: StayDay[]; edit: (actions: ElasticAction[]) => void };
export function ManualControls({ draft, days, labels, edit, hoursOnly = false, visibleIds }: Editor & {
  labels: Labels; hoursOnly?: boolean; visibleIds?: number[];
}) {
  const ids = draft.order?.length ? draft.order : draft.requests.map((r) => r.venueId);
  const shown = visibleIds ? ids.filter(id => visibleIds.includes(id)) : ids;
  function move(i: number, by: number) {
    const order = [...ids];
    const from = ids.indexOf(shown[i]), to = ids.indexOf(shown[i + by]);
    [order[from], order[to]] = [order[to], order[from]];
    edit([{ type: 'order', ids: order }]);
  }
  return (
    <div className="sa-card">
      <h3>{hoursOnly ? 'Change start or return time' : 'Edit manually'}</h3>
      <p>{hoursOnly ? 'Compare a different departure or hotel cutoff. Times are saved only when you apply a verified plan.' :
        'Choose a day and the order within each day. Request priority stays the same. Locked visits stay in place.'}</p>
      {!hoursOnly && shown.map((id, i) => (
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
            disabled={i === shown.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown size={16} />
          </Button>
          {!labels.confirmed.includes(id) && (
            <Button variant="ghost" aria-label={'Remove ' + labels.names[id]}
              onClick={() => edit([{ type: 'remove', venueId: id }])}>
              <X size={16} />
            </Button>
          )}
        </div>
      ))}
      {!hoursOnly && !!draft.order?.length && (!visibleIds || ids.length === shown.length) && (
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
  const [start, setStart] = useState(clock(current?.start ?? day.start));
  const [end, setEnd] = useState(clock(current?.cutoff ?? day.deadline));
  const minute = (s: string) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);
  const canDepart = bounds && (bounds.earliest < day.start || (bounds.latestStart ?? day.start) > day.start);
  const late = bounds && bounds.latest > day.deadline;
  const valid = (!canDepart || (minute(start) !== null && minute(start)! >= bounds!.earliest && minute(start)! <= (bounds!.latestStart ?? day.start))) && (!late || (minute(end) !== null && minute(end)! >= day.deadline && minute(end)! <= bounds!.latest)) && minute(start) !== null && minute(end) !== null && minute(start)! < minute(end)!;
  return (
    <form
      className="sa-line"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid || (!canDepart && !late)) return;
        edit([{ type: 'hours', routeId, start: canDepart ? minute(start) : null, cutoff: late ? minute(end) : null }]);
      }}
    >
      <strong>{dateLabel(day.date)}</strong>
      <span>Saved departure {clock(day.start)} · cutoff {clock(day.deadline)}</span>
      {(
        <label>
          Departure{' '}
          <input
            type="time"
            disabled={!canDepart}
            required
            min={clock(bounds?.earliest ?? day.start)}
            max={clock(bounds?.latestStart ?? day.start)}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
      )}
      {(
        <label>
          Latest hotel cutoff{' '}
          <input
            type="time"
            min={clock(day.deadline)}
            disabled={!late}
            required
            max={clock(bounds?.latest ?? day.deadline)}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      )}
      {canDepart || late ? (
        <Button type="submit" variant="outline" disabled={!valid}>
          Check New Timing
        </Button>
      ) : (
        <p className="text-sm text-red-700" role="status">Departure and return times are fixed for this day. No alternative timing is permitted by the current itinerary limits. Choose a replacement or remove a requested hotspot instead.</p>
      )}
      {current && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => edit([{ type: 'hours', routeId, start: null, cutoff: null }])}
        >
          Reset to saved hours
        </Button>
      )}
    </form>
  );
}

export type ExtraNightEvidence =
  | { state: 'verified'; offer: NightOffer; requestedIds: number[] }
  | { state: 'unavailable'; reason: string }
  | { state: 'pending' | 'checking' | 'expired' };

const extraNightStatus: Record<ExtraNightEvidence['state'], string> = {
  verified: 'Verified route · Needs your approval',
  pending: 'Preview revised routes',
  checking: 'Checking the extra-night route',
  unavailable: 'Option 3 unavailable',
  expired: 'Option 3 quote expired',
};

export function Evidence({
  option,
  extraNight,
  preview,
  checking,
  saved,
}: {
  option?: PlanOption;
  extraNight?: ExtraNightEvidence;
  preview?: ElasticPreviewResponse;
  checking: boolean;
  saved?: StayDay;
}) {
  const verifiedNight = extraNight?.state === 'verified' ? extraNight : undefined;
  const admissionPending = !!verifiedNight?.offer.pendingAdmissions?.length;
  const checkedOption = !extraNight && option && option.status !== 'provisional' && !checking ? option : undefined;
  const days = verifiedNight ? verifiedNight.offer.days.slice(-2) : checkedOption?.days;
  const nightVisits = new Set(verifiedNight?.offer.days.flatMap(day => visits(day).map(stop => stop.venueId ?? stop.id)));
  const included = verifiedNight ? verifiedNight.requestedIds.filter(id => nightVisits.has(id)).length
    : checkedOption?.included.length ?? 0;
  const count = verifiedNight?.requestedIds.length ?? (checkedOption ? included + checkedOption.omitted.length : 0);
  const percent = count ? Math.round(included * 100 / count) : null;
  const warnings = [...new Set(extraNight ? days?.flatMap(day => day.warnings ?? []) ?? []
    : [...(saved?.warnings ?? []), ...(option?.days.flatMap(day => day.warnings ?? []) ?? [])])];
  return (
    <section className="sa-card">
      <h3><Sparkles size={19} /> Feasibility Check</h3>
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
            {extraNight ? admissionPending ? 'Timing fits · Admission pending' : extraNightStatus[extraNight.state]
              : checking
              ? 'Still checking'
              : !preview
                ? 'Choose places'
                : !option && preview.coverage === 'complete'
                  ? 'No route found'
                  : status(option)}
          </strong>
          <p>Requests included{percent != null && ' · ' + included + ' of ' + count}</p>
        </div>
      </div>
      {extraNight?.state === 'unavailable' && <p role="status">{extraNight.reason}</p>}
      {days && (
        <>
          <h4>Key Checks</h4>
          {days.map((d) => (
            <div key={d.date ?? d.routeId} className="sa-check">
              <strong>
                {dateLabel(d.date)} · Arrival {clock(d.arrival)}
              </strong>
              {verifiedNight && d.pickup && d.destination && <p>{d.pickup} → {d.destination}</p>}
              <Margin day={d} />
              <p>
                <Check />
                Driving · {duration(d.roadMinutes)} · {d.roadKm.toFixed(1)} km
              </p>
              <p>
                <Check />
                Visits ·{' '}
                {duration(visitTime(d))}
              </p>
              {d.lunch && d.start <= d.lunch.start && d.arrival >= d.lunch.end && (
                <p>
                  <Check />
                  Lunch · {duration(d.lunch.end - d.lunch.start)}
                </p>
              )}
              {d.waiting > 0 && <p>Waiting · {duration(d.waiting)}</p>}
            </div>
          ))}
        </>
      )}
      {!extraNight && !option && saved?.arrival != null && (
        <>
          <strong>Saved arrival {clock(saved.arrival)}</strong>
          <Margin day={{ arrival: saved.arrival, target: saved.target, cutoff: saved.deadline }} />
        </>
      )}
      {warnings.length > 0 && (
        <details>
          <summary>Route notes · {warnings.length}</summary>
          <ul>{warnings.map(warning => <li className="sa-tight" key={warning}>{warning}</li>)}</ul>
        </details>
      )}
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
