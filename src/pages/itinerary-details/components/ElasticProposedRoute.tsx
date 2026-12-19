import { Button } from '@/components/ui/button';
import type { ElasticPreviewDay, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import { clock } from '../utils/smartAddTime';

type Option = ElasticPreviewResponse['options'][number];
const coverageLabel = {
  complete: 'Requested schedule checked',
  limited: 'Search limit reached',
  missing_data: 'Some road or venue evidence is missing',
};
const sourceLabel = { rules: 'DVi rules', ai_placement: 'AI-assisted placement', ai_ranked: 'AI recommendation', cached: 'Cached AI recommendation' };
function Timeline({ day }: { day: ElasticPreviewDay }) {
  const distance = day.previousKm === null ? '' : ' (' + (day.roadKm - day.previousKm).toFixed(2) + ' km vs saved)';
  const duration = day.previousMinutes === null ? '' : ' (' + (day.roadMinutes - day.previousMinutes) + ' min vs saved)';
  return <section aria-label={'Proposed Day ' + day.day} className="rounded-lg border p-3">
    <h3 className="font-semibold">Proposed Day {day.day}</h3>
    <p className="text-sm">Leave {clock(day.start)} · Arrive {clock(day.arrival)} · Target {clock(day.target)} · Cutoff {clock(day.cutoff)}</p>
    <p className="text-sm">{day.roadKm.toFixed(2)} km{distance} · {day.roadMinutes} min driving{duration} · {day.waiting} min waiting</p>
    <ol className="divide-y text-sm">
      {day.stops.map((stop, index) => <li key={index + ':' + stop.id} className="py-2">
        {stop.arrive > stop.departPrevious && <p className="text-xs text-slate-600">
          {clock(stop.departPrevious)}–{clock(stop.arrive)} · Drive {stop.km.toFixed(2)} km
        </p>}
        {stop.start > stop.arrive && <p className="text-xs text-slate-600">{clock(stop.arrive)}–{clock(stop.start)} · Wait or break</p>}
        <p>{clock(stop.start)}{stop.end !== stop.start && '–' + clock(stop.end)} · {stop.name}</p>
      </li>)}
    </ol>
  </section>;
}
export function ElasticProposedRoute({ preview, option, choose, compare, retry, label, normal, declineRetiming }: {
  preview: ElasticPreviewResponse; option?: Option; choose: (id: string) => void; compare: () => void;
  retry: () => void; label: (id: number) => string; normal: () => void; declineRetiming: () => void;
}) {
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <p role="status" className="text-sm font-medium">{sourceLabel[preview.source]} · {coverageLabel[preview.coverage]}</p>
      <Button type="button" size="sm" variant="outline" onClick={compare}>Compare alternatives</Button>
      {preview.coverage !== 'complete' && <Button type="button" size="sm" variant="outline" onClick={retry}>Check again</Button>}
    </div>
    {preview.reasons.map(item => <p key={item.venueId} className="rounded bg-amber-50 p-2 text-sm">
      {label(item.venueId)} · {item.reason}</p>)}
    {preview.options.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Available route options">
      {preview.options.map((item, index) => <Button key={item.optionId} onClick={() => choose(item.optionId)}
        variant={item.optionId === option?.optionId ? 'default' : 'outline'} size="sm" aria-pressed={item.optionId === option?.optionId}>
        {index + 1}. {item.included.length} of {preview.requestedIds.length} · {item.legacyRetiming ? 'Saved visit time change' : item.timeChanges.length ? 'Timing changes' : 'Normal hours'}
      </Button>)}
    </div>}
    {option && <>
      <h3 className="font-semibold">{option.included.length} of {preview.requestedIds.length} requested hotspots fit</h3>
      {option.status === 'provisional' && <p className="text-sm text-amber-900">This is a provisional alternative while other schedules are being checked.</p>}
      {option.legacyRetiming && <div className="space-y-2 rounded bg-amber-50 p-2 text-sm">
        <p>Day {option.days[0]?.day} only. The requested hotspots fit if you move <strong>{option.legacyRetiming.name}</strong> from {
          clock(option.legacyRetiming.oldStart)}–{clock(option.legacyRetiming.oldEnd)} to {
          clock(option.legacyRetiming.start)}–{clock(option.legacyRetiming.end)}. Other days will stay unchanged.</p>
        <Button type="button" variant="outline" size="sm" onClick={declineRetiming}>Keep saved visit time</Button>
      </div>}
      {option.timeChanges.map(change => {
        const day = option.days.find(item => item.routeId === change.routeId)?.day;
        return <p key={change.routeId} className="rounded bg-amber-50 p-2 text-sm">
          Day {day} · Depart {clock(change.oldStart)} → {clock(change.newStart)} · Arrive {change.oldArrival === null ? '—' : clock(change.oldArrival)} → {clock(change.newArrival)}
        </p>;
      })}
      {!!option.timeChanges.length && <Button type="button" variant="outline" size="sm" onClick={normal}>Keep normal hours</Button>}
      {option.moves.map(move => <p key={move.rowId} className="text-sm">{label(move.venueId)} · Move from Day {
        option.days.find(item => item.routeId === move.fromRouteId)?.day} to Day {option.days.find(item => item.routeId === move.toRouteId)?.day}</p>)}
      {option.removed.map(item => <p key={item.rowId} className="text-sm text-red-800">{label(item.venueId)} · Proposed removal · {item.reason}</p>)}
      {option.omitted.map(id => <p key={id} className="text-sm text-red-800">{label(id)} · {
        option.evidenceCodes.includes('FIFO') ? 'Oldest eligible request proposed for removal' : 'Omitted from this option'}</p>)}
      {option.days.map(day => <Timeline key={day.routeId} day={day} />)}
    </>}
  </div>;
}
