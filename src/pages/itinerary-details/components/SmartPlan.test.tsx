import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Gallery, Margin, Timeline, SavedTimeline } from './SmartPlan';
import { type PlanOption } from '../utils/smartPlanFacts';
import { Evidence, ManualControls } from './SmartPlanControls';

const day = {
  day: 1,
  routeId: 1,
  date: '2027-01-15',
  start: 540,
  arrival: 1178,
  cutoff: 1200,
  target: 1180,
  roadKm: 11.88,
  roadMinutes: 41,
  previousKm: null,
  previousMinutes: null,
  waiting: 147,
  lunch: { start: 780, end: 825 },
  stops: [
    {
      id: 5,
      kind: 'visit',
      name: 'Museum',
      departPrevious: 540,
      arrive: 633,
      start: 825,
      end: 885,
      km: 3,
      roadMinutes: 83,
    },
    { id: null, kind: 'end', name: 'Hotel', departPrevious: 885, arrive: 1178, start: 1178, end: 1178, km: 8.88 },
  ],
};
const labels = { names: { 5: 'Museum', 6: 'Beach' }, confirmed: [], existing: [], photos: {} };
const option: PlanOption = {
  optionId: 'a',
  status: 'needs_consent',
  days: [day],
  included: [5, 6, 7, 8],
  omitted: [9],
  timeChanges: [],
  moves: [],
  removed: [],
  evidenceCodes: [],
};

it('T26 separates spendable time and protected margin', () => {
  render(<Margin day={day} />);
  expect(screen.getByText(/2 min spare to target 19:40/)).toHaveTextContent('20 min protected');
  expect(screen.queryByText(/22 min spare/)).toBeNull();
});
it('splits lunch from waiting, renders buffer and last journey', () => {
  render(<Timeline day={day} />);
  expect(screen.getByText('10:33–13:00')).toBeVisible();
  expect(screen.getByText(/Lunch break/)).toBeVisible();
  expect(screen.getByText(/10 min buffer/)).toBeVisible();
  expect(screen.getByText(/End · Hotel/)).toBeVisible();
});
it('uses coverage, never a fabricated probability', () => {
  const view = render(<Evidence option={option} checking={false} />);
  expect(screen.getByText('80%')).toBeVisible();
  view.rerender(<Evidence option={{ ...option, status: 'provisional' }} checking={false} />);
  expect(screen.queryByText('80%')).toBeNull();
});
it('T25 retains the request source even when an image is missing', () => {
  render(<Gallery option={option} labels={labels} />);
  expect(screen.getByText('New')).toBeVisible();
  expect(screen.getByText('Museum')).toBeVisible();
  expect(screen.getByRole('list')).toHaveAttribute('tabindex', '0');
});
it('T27 reorders independent of selection sequence', () => {
  const edit = vi.fn();
  const requests = [
    { venueId: 5, sequence: 8 },
    { venueId: 6, sequence: 10 },
  ];
  render(
    <ManualControls
      draft={{ id: 'a', version: 1, requests, stateHash: 'x', preference: 'neutral', declined: [] }}
      days={[]}
      edit={edit}
      labels={labels}
    />,
  );
  fireEvent.click(screen.getByLabelText('Move Beach up'));
  expect(edit).toHaveBeenCalledWith([{ type: 'order', ids: [6, 5] }]);
  expect(requests[0].venueId).toBe(5);
});


it('renders saved days in the premium rail without claiming verification', () => {
  const saved = { day: 2, routeId: 22, date: '2027-01-07', start: 480, pickup: 'Hotel A', destination: 'Hotel B', arrival: 660, margin: 20, target: 700, deadline: 720, warnings: [], spareMinutes: 40, protectedBy: [], controls: [], timeline: [{ name: 'Museum', kind: 'Visit', start: 540, end: 600, km: null, road: null }] };
  const view = render(<SavedTimeline day={saved}/>);
  expect(screen.getByRole('list', {name: 'Saved timeline for Day 2'})).toHaveClass('sa-rail');
  expect(screen.getByText('Saved · verification pending')).toBeVisible();
  expect(screen.getByText('Museum')).toBeVisible();
  view.rerender(<SavedTimeline day={{...saved, day: 3, routeId: 33, pickup: 'Hotel B', destination: 'Hotel C', timeline: []}}/>);
  expect(screen.queryByText('Museum')).toBeNull();
  expect(screen.getByText('End · Hotel C')).toBeVisible();
});
