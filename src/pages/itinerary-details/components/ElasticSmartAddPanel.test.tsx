async function openRouteCombinations() {
  if (screen.queryByRole('dialog', { name: /Why it doesn/ })) return;
  if (screen.queryByRole('region', { name: /Option 1/ })) return;
  await waitFor(() => {
    const popup = screen.queryByRole('dialog', {
      name: 'Hotspot availability'
    });
    const buttons = popup
      ? within(popup).queryAllByRole('button', {
          name: 'AI Route Combinations'
        })
      : screen.queryAllByRole('button', {
          name: 'AI Route Combinations'
        });
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons[0]).toBeEnabled();
  });

  const popup = screen.queryByRole('dialog', {
    name: 'Hotspot availability'
  });
  const scope = popup ? within(popup) : screen;
  fireEvent.click(scope.getAllByRole('button', {
    name: 'AI Route Combinations'
  })[0]);
}
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDraft, ElasticPreviewResponse, NightPreview } from '@/services/elasticSmartAddContract';
import { ElasticSmartAddPanel } from './ElasticSmartAddPanel';

vi.mock('@/services/elasticSmartAdd', () => ({
  elasticSmartAdd: { open: vi.fn(), preview: vi.fn(), review: vi.fn(), detour: vi.fn(), night: vi.fn() },
}));

const draft: ElasticDraft = { id: 'draft', version: 1, stateHash: 'checked', requests: [{ venueId: 10, sequence: 1 }],
  preference: 'neutral', declined: [] };
const today = {
  routeId: 22, day: 1, start: 480, arrival: 550, target: 1180, cutoff: 1200,
  waiting: 0, roadKm: 2, roadMinutes: 40, previousKm: 1, previousMinutes: 15,
  pickup: 'Hotel', destination: 'Hotel', stops: [
    { id: 10, kind: 'visit', name: 'Photo View Point', departPrevious: 480, arrive: 500, start: 500, end: 530, km: 1 },
    { id: null, kind: 'end', name: 'Hotel', departPrevious: 530, arrive: 550, start: 550, end: 550, km: 1 },
  ],
};
const morning = { ...today, start: 420 };
const current: ElasticPreviewResponse['options'][number] = {
  optionId: 'current', status: 'verified', included: [10], omitted: [], removed: [], moves: [],
  timeChanges: [], evidenceCodes: [], days: [today],
};
const timing: typeof current = { ...current, optionId: 'early', status: 'needs_consent', days: [morning], timeChanges: [
  { routeId: 22, oldStart: 480, newStart: 420, oldArrival: null, newArrival: 550, required: ['EARLY_START'] },
] };
const expiresAt = () => new Date(Date.now() + 60_000).toISOString();

const opened = () => ({
  version: 3 as const, draft, mode: 'day' as const, beforeDays: [], counts: { remaining: 1, selectable: 1, requested: 1 },
  catalogue: [], requestedVenues: [{ id: 10, name: 'Photo View Point' }], warnings: [], paging: { total: 1, offset: 0, limit: 25 },
  selectionLimit: 5, expiresAt: expiresAt(),
});

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  vi.mocked(elasticSmartAdd.open).mockResolvedValue(opened());
  vi.mocked(elasticSmartAdd.review).mockImplementation(async (_plan, _route, optionId, proof) => ({
    ...proof, optionId, fingerprint: 'proof', reviewId: optionId, expiresAt: expiresAt(),
    required: [{ type: 'EARLY_START', routeId: 22, value: 420 }], days: optionId === 'early' ? [morning] : [today],
    maps: [{ routeId: 22, legs: [
      { km: 1, minutes: 20, coordinates: [[77, 10], [77.1, 10.1]] },
      { km: 1, minutes: 20, coordinates: [[77.1, 10.1], [77, 10]] },
    ] }],
  }));
});

function ReturnLocation() {
  const location = useLocation();
  return <output aria-label="Current route">{location.pathname + ' ' + JSON.stringify(location.state)}</output>;
}

function showPanel(options: ElasticPreviewResponse['options'], extra: Partial<ElasticPreviewResponse> = {}) {
  vi.mocked(elasticSmartAdd.preview).mockResolvedValue({
    draftId: draft.id, version: draft.version, stateHash: draft.stateHash, mode: 'day', previewId: 'preview',
    source: 'rules', coverage: 'complete', requestedIds: [10], options, recommendedOptionId: 'current',
    expiresAt: expiresAt(), reasons: [], checks: { states: 2, evaluated: 2, cached: 0 }, ...extra,
  });
  const commitElastic = vi.fn();
  render(<MemoryRouter initialEntries={['/itinerary-details/quote']}>
    <Dialog open><DialogContent><ElasticSmartAddPanel plan={12} route={22} day={1} close={vi.fn()}
      workflow={{ plan: 12, busy: false, undo: undefined, commit: vi.fn(), commitElastic, elasticUsage: true }} /></DialogContent></Dialog>
    <ReturnLocation />
  </MemoryRouter>);
  return commitElastic;
}

it('opens the hotspot form from an empty search and preserves the day and search', async () => {
  showPanel([current]);
  fireEvent.change(await screen.findByRole('searchbox', {name: 'Search hotspots'}), {target: {value: 'New Museum'}});
  fireEvent.click(await screen.findByRole('button', {name: 'Add Hotspot'}));
  expect(screen.getByLabelText('Current route')).toHaveTextContent('/hotspots/new');
  expect(screen.getByLabelText('Current route')).toHaveTextContent('"planId":12');
  expect(screen.getByLabelText('Current route')).toHaveTextContent('"routeId":22');
  expect(screen.getByLabelText('Current route')).toHaveTextContent('"searchQuery":"New Museum"');
});

it('shows inserted and restored hotspots alongside the removed visit before Apply', async () => {
  showPanel([{
    ...current, status: 'needs_consent', restored: [11], evidenceCodes: ['REPLACEMENT_HISTORY'],
    removed: [{ venueId: 12, rowId: 120, routeId: 22, source: 'manual', name: 'Alagar Koyil',
      reason: 'Reverses the earlier replacement to make room for the requested visit.' }],
    days: [{ ...today, stops: [
      { ...today.stops[0], name: 'Thiruparankundram Murugan Temple' },
      { ...today.stops[0], id: 11, name: 'Meenakshi Amman Temple', start: 531, end: 545 },
      today.stops[1],
    ] }],
  }]);
  await openRouteCombinations();
  const option = within(await screen.findByRole('region', { name: /Option 1/ }));
  expect(await option.findByText(/This plan skips Alagar Koyil/)).toBeVisible();
  expect(option.getByText(/Insert Thiruparankundram Murugan Temple/)).toBeVisible();
  expect(option.getByText(/Restore Meenakshi Amman Temple/)).toBeVisible();
});

it('opens the clicked option map in a separate popup and preserves the selected option', async () => {
  const commit = showPanel([current, timing]);
  await openRouteCombinations();
  const first = await screen.findByRole('region', { name: /Option 1/ });
  await within(first).findByRole('button', { name: 'Show Map for Option 1' });
  expect(within(first).getByRole('radio')).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Show Map for Option 2' }));
  const popup = await screen.findByRole('dialog', { name: /Option 2/ });
  expect(await within(popup).findByRole('figure', { name: 'Proposed route map' })).toBeVisible();
  expect(elasticSmartAdd.review).toHaveBeenCalledWith(12, 22, 'early',
    expect.objectContaining({ previewId: 'preview' }), expect.any(AbortSignal));
  expect(within(popup).queryByRole('button', { name: 'Apply this plan' })).toBeNull();
  expect(commit).not.toHaveBeenCalled();
  fireEvent.click(within(popup).getByRole('button', { name: 'Close map' }));
  expect(within(first).getByRole('radio')).toBeChecked();
  await openRouteCombinations();
  fireEvent.click(await screen.findByRole('button', { name: 'Show Map for Option 1' }));
  expect(await screen.findByRole('figure', { name: 'Proposed route map' })).toBeVisible();
});

it('shows the verified extra-night route in the sidebar even when the current-hours preview found no route', async () => {
  vi.mocked(elasticSmartAdd.open).mockResolvedValueOnce({ ...opened(), manualEditing: true });
  let finish!: (result: NightPreview) => void;
  vi.mocked(elasticSmartAdd.night).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const commit = showPanel([]);
  await openRouteCombinations();
  const sidebar = await screen.findByRole('complementary', { name: 'Route feasibility and changes' });
  expect(await within(sidebar).findByText('No route found')).toBeVisible();
  const extraNight = within(screen.getByRole('region', { name: /Option 3/ }));
  fireEvent.click(extraNight.getByRole('radio'));
  expect(within(sidebar).getByText('Preview revised routes')).toBeVisible();
  fireEvent.click(extraNight.getByRole('button', { name: 'Add 1 Night', exact: true }));
  const details = within(await screen.findByRole('dialog', { name: 'Route Details' }));
  expect(within(sidebar).getByText('Checking the extra-night route')).toBeInTheDocument();
  finish({
    fingerprint: 'verified', from: '2026-12-20', oldEnd: '2026-12-21',
    newEnd: '2026-12-22', nights: 2,
    routePlan: { departureTime: 1260, routes: [
      { day: 1, date: '2026-12-20', from: 'Cochin Airport', to: 'Munnar' },
      { day: 2, date: '2026-12-21', from: 'Munnar', to: 'Munnar', added: true },
      { day: 3, date: '2026-12-22', from: 'Munnar', to: 'Cochin Airport' },
    ] },
    expiresAt: expiresAt(), days: [
      { ...today, date: '2026-12-20', routeId: 21, stops: today.stops.slice(-1) },
      { ...today, day: 2, date: '2026-12-21', pickup: 'Munnar Hotel', destination: 'Munnar Hotel', stops: today.stops.slice(-1) },
      { ...today, day: 3, date: '2026-12-22', pickup: 'Munnar Hotel', destination: 'Cochin Airport', arrival: 895 },
    ],
  });
  await details.findByRole('button', { name: 'View Plan (Timeline & Map)' });
  expect(within(sidebar).getByText('Verified route · Needs your approval')).toBeInTheDocument();
  fireEvent.click(details.getByRole('button', { name: 'Back to Options' }));
  expect(within(sidebar).getByText('Verified route · Needs your approval')).toBeVisible();
  expect(within(sidebar).getByText('Requests included · 1 of 1')).toBeVisible();
  expect(within(sidebar).getByText('Munnar Hotel → Munnar Hotel')).toBeVisible();
  expect(within(sidebar).getByText('Munnar Hotel → Cochin Airport')).toBeVisible();
  expect(within(sidebar).getByText('22 Dec 2026 · Arrival 14:55')).toBeVisible();
  expect(within(sidebar).queryByText('No route found')).toBeNull();
  expect(commit).not.toHaveBeenCalled();
});

it('shows the extra-night check failure without losing the ordinary route evidence when returning to Option 1', async () => {
  vi.mocked(elasticSmartAdd.open).mockResolvedValueOnce({ ...opened(), manualEditing: true });
  vi.mocked(elasticSmartAdd.night).mockResolvedValueOnce({ reason: 'The selected room is unavailable.' });
  showPanel([current]);
  await openRouteCombinations();
  const sidebar = await screen.findByRole('complementary', { name: 'Route feasibility and changes' });
  expect(await within(sidebar).findByText('Feasible')).toBeVisible();
  const extraNight = within(screen.getByRole('region', { name: /Option 3/ }));
  fireEvent.click(extraNight.getByRole('button', { name: 'Add 1 Night', exact: true }));
  const details = within(await screen.findByRole('dialog', { name: 'Route Details' }));
  await details.findByText('The selected room is unavailable.');
  fireEvent.click(details.getByRole('button', { name: 'Back to Options' }));
  expect(within(sidebar).getByText('Option 3 unavailable')).toBeVisible();
  expect(within(sidebar).getByText('The selected room is unavailable.')).toBeVisible();
  expect(within(sidebar).queryByText('Feasible')).toBeNull();
  fireEvent.click(within(screen.getByRole('region', { name: /Option 1/ })).getByRole('radio'));
  expect(within(sidebar).getByText('Feasible')).toBeVisible();
});

it('shows a rejected request’s actual gap and detour, and allows reopening after close', async () => {
  const reason = 'This visit needs 60 minutes. With fixed visits kept, the longest open gap is 43 minutes before driving or lunch.';
  vi.mocked(elasticSmartAdd.detour).mockResolvedValue({
    details: { venueId: 10, routeId: 22, day: 1, date: '2026-12-20', name: 'Photo View Point', reason,
      visitMinutes: 60, windows: [{ start: 630, end: 780 }], gap: { start: 630, end: 673, minutes: 43, shortfall: 17 },
      insertion: { from: 'Hotel', to: 'Museum', km: 3, minutes: 8, conflicts: [] } },
    stops: [
      { name: 'Airport', kind: 'start', hotspotId: null, point: { lat: 11, lon: 77 }, start: 480, end: 480, incoming: null },
      { name: 'Hotel', kind: 'visit', hotspotId: 1, point: { lat: 10, lon: 77 }, start: 540, end: 550, incoming: null },
      { name: 'Museum', kind: 'end', hotspotId: null, point: { lat: 10, lon: 77.1 }, start: 690, end: 690, incoming: null },
    ],
    roads: [{ km: 20, coordinates: [[77, 11], [77, 10]] }, { km: 2, coordinates: [[77, 10], [77.1, 10]] }],
    pin: { lat: 10.1, lon: 77.1 },
    detourRoads: [{ km: 3, coordinates: [[77, 10], [77.1, 10.1]] }, { km: 2, coordinates: [[77.1, 10.1], [77.1, 10]] }],
  });
  const commit = showPanel([], {
    reasons: [{ venueId: 10, code: 'NO_FIT', reason }],
    detourDays: [{ venueId: 10, routes: [{ routeId: 22, day: 1, date: '2026-12-20' }] }],
  });
  await openRouteCombinations();
  const open = await screen.findByRole('button', { name: 'Show Map for Photo View Point' });
  fireEvent.click(open);
  const popup = await screen.findByRole('dialog', { name: /Why it doesn’t fit/ });
  expect(await within(popup).findByText(/exceeds the gap by 17 min/)).toBeVisible();
  expect(within(popup).getByText(/\+8 min · \+3 km/)).toBeVisible();
  const figure = within(popup).getByRole('figure', { name: 'Saved route and detour map' });
  expect(figure).toBeVisible();
  expect(within(figure).getByText('Photo View Point', { selector: 'svg text', exact: true })).toBeVisible();
  const requestedStop = within(figure).getByRole('group', { name: 'Requested detour stop' });
  expect(within(requestedStop).getByText('Photo View Point', { exact: true })).toBeVisible();
  expect(within(popup).getByText('Airport', { exact: true, selector: 'p' })).toBeVisible();
  fireEvent.click(within(popup).getByRole('button', { name: 'Zoom to detour' }));
  expect(within(popup).queryByText('Airport', { exact: true, selector: 'p' })).toBeNull();
  expect(within(figure).getByText('Photo View Point', { selector: 'svg text', exact: true })).toBeVisible();
  fireEvent.click(within(popup).getByRole('button', { name: 'Show whole route' }));
  expect(within(popup).getByText('Airport', { exact: true, selector: 'p' })).toBeVisible();
  expect(elasticSmartAdd.detour).toHaveBeenCalledWith(12, 22, 'preview', 22, 10, expect.any(AbortSignal));
  fireEvent.click(within(popup).getByRole('button', { name: 'Close map' }));
  expect(screen.queryByRole('dialog', { name: /Why it doesn’t fit/ })).toBeNull();
  fireEvent.click(open);
  await openRouteCombinations();
  expect(await screen.findByRole('dialog', { name: /Why it doesn’t fit/ })).toBeVisible();
  expect(commit).not.toHaveBeenCalled();
});

it('shows the measured conflict for the requested group in the map popup', async () => {
  const reason = 'No verified route for all requested stops together. Photo View Point is reached 33 min after its latest start.';
  vi.mocked(elasticSmartAdd.detour).mockResolvedValue({
    details: { routeId: 22, day: 1, date: '2026-12-20', venueId: 10, name: 'Photo View Point', reason,
      visitMinutes: 20, windows: [{ start: 480, end: 1020 }],
      groupDrive: { from: 'Paradesi Synagogue', to: 'Photo View Point', departure: 825, arrival: 1033, minutes: 208, km: 129.2 },
    },
    stops: [], roads: null, pin: { lat: 10, lon: 77 },
    detourRoads: [{ km: 129.2, coordinates: [[76, 9], [77, 10]] }],
  });
  showPanel([], { reasons: [{ venueId: 10, code: 'GROUP_CONFLICT', reason }],
    detourDays: [{ venueId: 10, routes: [{ routeId: 22, day: 1, date: '2026-12-20' }] }] });
  await openRouteCombinations();
  fireEvent.click(await screen.findByRole('button', { name: 'Show Map for Photo View Point' }));
  const popup = await screen.findByRole('dialog', { name: /Why the group doesn’t fit/ });
  expect(await within(popup).findByText(/13:45–17:13 · 208 min with buffers · 129.2 km/)).toBeVisible();
  expect(within(popup).queryByText('Detour could not be measured.')).toBeNull();
});

it('offers the map shortcut only for reviewable route cards', async () => {
  showPanel([current, { ...timing, status: 'provisional' }]);
  await openRouteCombinations();
  expect(await screen.findByRole('button', { name: 'Show Map for Option 1' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Show Map for Option 2' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show Map for Option 1' }));
  expect(elasticSmartAdd.review).toHaveBeenCalledWith(12, 22, 'current', expect.anything(), expect.anything());
});

it('names the saved visit restored by Option 2 and opens a review before any save', async () => {
  const kept = { id: 12, kind: 'visit', name: 'Museum', departPrevious: 420, arrive: 435, start: 435, end: 470, km: 1 };
  const commit = showPanel([
    { ...current, removed: [{ routeId: 22, rowId: 121, venueId: 12, name: 'Museum', source: 'auto', reason: 'Time required' }] },
    { ...timing, days: [{ ...morning, stops: [kept, ...morning.stops] }] },
  ]);
  await openRouteCombinations();
  const option = within(await screen.findByRole('region', { name: /Option 2/ }));
  expect((await option.findByText('Restored from Option 1:')).parentElement).toHaveTextContent('Museum');
  fireEvent.click(option.getByRole('button', { name: 'Apply New Timing' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Apply this plan' })).toBeEnabled());
  expect(elasticSmartAdd.review).toHaveBeenCalledWith(12, 22, 'early', expect.anything(), expect.any(AbortSignal));
  expect(commit).not.toHaveBeenCalled();
});


if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function () { this.setAttribute('open', ''); },
  });
}
if (typeof HTMLDialogElement.prototype.close !== 'function') {
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function () { this.removeAttribute('open'); },
  });
}