import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ElasticAction } from '@/services/elasticSmartAddContract';
import type { TimelineEditRequest } from './SmartPlan';
import { clock } from '../utils/smartAddTime';

const minute = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  ? Number(value.slice(0,2)) * 60 + Number(value.slice(3)) : NaN;

type ClockProps = {
  routeId: number; name: string; requests: TimelineEditRequest[];
  onCheck: (actions: ElasticAction[]) => void; close: () => void;
};

export function TimelineClockEditor(props: ClockProps) {
  const key = JSON.stringify([props.routeId, props.name, props.requests.map(r => [r.ref, r.field, r.value, r.offset, r.minutes])]);
  return <ClockFields key={key} {...props} />;
}

function ClockFields({ routeId, name, requests, onCheck, close }: ClockProps) {
  const [values, setValues] = useState(() => requests.map(request => request.minutes ? String(request.value) : clock(request.value)));
  const [error, setError] = useState('');
  const parsed = requests.map((request,i) => request.minutes ? (values[i].trim() ? Number(values[i]) : NaN) : minute(values[i]));
  const startIndex = requests.findIndex(request => request.field === 'visit-start' || request.field === 'drive-start');
  const start = startIndex < 0 ? undefined : parsed[startIndex];
  const calculated = requests.map((request,i) => {
    let offset = request.offset ?? 0;
    if (start !== undefined && request.field === 'visit-duration') offset = start;
    if (start !== undefined && request.field === 'drive-buffer') offset += start - requests[startIndex].value;
    return parsed[i] - offset;
  });
  const changed = requests.some((request,i) => parsed[i] !== request.value);
  const invalid = calculated.some((value,i) => !Number.isSafeInteger(value) || value < 0 ||
    value > (requests[i].field === 'visit-start' || requests[i].field === 'drive-start' ? 1439 : 720) ||
    (requests[i].field === 'visit-duration' && value < 1));
  const message = requests.some(request => request.field === 'drive-buffer')
    ? 'The transfer cannot be shorter than the measured drive time. Only additional travel time may be changed.'
    : 'Enter valid times. A visit must end after its start and last no more than 720 minutes.';
  function submit() {
    if (invalid || !changed) { if (invalid) setError(message); return; }
    // When two clocks describe one visit/leg, submit their values atomically.
    // This prevents an intermediate check with the old duration or travel buffer.
    onCheck(requests.map((request,i) => ({
      type:'timeline', routeId, ref:request.ref, field:request.field, value:calculated[i],
    })));
    close();
  }
  const fieldLabel = (request: TimelineEditRequest) => request.field === 'visit-start' || request.field === 'drive-start'
    ? 'Start time' : request.field === 'visit-duration' ? 'End time' : request.field === 'drive-buffer'
    ? 'Arrival time' : 'Waiting duration (minutes)';
  return <form className="sa-row-clock-form" aria-label={'Timing for ' + name} onSubmit={event => {event.preventDefault();submit();}}>
    <div className="sa-row-clock-fields">
      {requests.map((request,i) => <label key={request.field}>
        {fieldLabel(request)}
        <input type={request.minutes ? 'number' : 'time'} required min={request.minutes ? 0 : undefined} max={request.minutes ? 720 : undefined}
          step={request.minutes ? 1 : undefined} value={values[i]} onChange={event => {
            const {value}=event.target;
            setValues(previous => previous.map((old,index) => index===i ? value : old));
            setError('');
          }} />
      </label>)}
    </div>
    <small>Opening hours, driving time and arrival limits will be checked again before applying the plan.</small>
    {error && <p role="alert">{error}</p>}
    <div className="sa-row-clock-buttons">
      <Button type="submit" size="sm" className="sa-primary" disabled={!changed}>Check revised time</Button>
      <Button type="button" size="sm" variant="outline" onClick={close}>Cancel</Button>
    </div>
  </form>;
}
