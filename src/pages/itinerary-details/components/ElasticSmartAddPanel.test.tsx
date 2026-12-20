import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDraft, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import { ElasticSmartAddPanel } from './ElasticSmartAddPanel';

vi.mock('@/services/elasticSmartAdd', () => ({
  elasticSmartAdd: { open: vi.fn(), preview: vi.fn(), review: vi.fn() },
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

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  vi.mocked(elasticSmartAdd.open).mockResolvedValue({
    version: 3, draft, mode: 'day', beforeDays: [], counts: { remaining: 1, selectable: 1, requested: 1 },
    catalogue: [], requestedVenues: [{ id: 10, name: 'Photo View Point' }], warnings: [], paging: { total: 1, offset: 0, limit: 25 },
    selectionLimit: 5, expiresAt: expiresAt(),
  });
  vi.mocked(elasticSmartAdd.review).mockImplementation(async (_plan, _route, optionId, proof) => ({
    ...proof, optionId, fingerprint: 'proof', reviewId: optionId, expiresAt: expiresAt(),
    required: [{ type: 'EARLY_START', routeId: 22, value: 420 }], days: optionId === 'early' ? [morning] : [today],
    maps: [{ routeId: 22, legs: [
      { km: 1, minutes: 20, coordinates: [[77, 10], [77.1, 10.1]] },
      { km: 1, minutes: 20, coordinates: [[77.1, 10.1], [77, 10]] },
    ] }],
  }));
});

function showPanel(options: ElasticPreviewResponse['options']) {
  vi.mocked(elasticSmartAdd.preview).mockResolvedValue({
    draftId: draft.id, version: draft.version, stateHash: draft.stateHash, mode: 'day', previewId: 'preview',
    source: 'rules', coverage: 'complete', requestedIds: [10], options, recommendedOptionId: 'current',
    expiresAt: expiresAt(), reasons: [], checks: { states: 2, evaluated: 2, cached: 0 },
  });
  const commitElastic = vi.fn();
  render(<Dialog open><DialogContent><ElasticSmartAddPanel plan={12} route={22} day={1} close={vi.fn()}
    workflow={{ plan: 12, busy: false, undo: undefined, commit: vi.fn(), commitElastic }} /></DialogContent></Dialog>);
  return commitElastic;
}

it('opens the clicked card’s map in review even when another option is selected', async () => {
  const commit = showPanel([current, timing]);
  const first = await screen.findByRole('region', { name: /Option 1/ });
  await within(first).findByRole('button', { name: 'Show Map for Option 1' });
  expect(within(first).getByRole('radio')).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Show Map for Option 2' }));
  expect(await screen.findByRole('figure', { name: 'Proposed route map' })).toBeVisible();
  expect(elasticSmartAdd.review).toHaveBeenCalledWith(12, 22, 'early',
    expect.objectContaining({ previewId: 'preview' }), expect.any(AbortSignal));
  expect(screen.getByRole('button', { name: 'Apply this plan' })).toBeDisabled();
  expect(commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Back to options' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review Selected Plan' }));
  expect(await screen.findByRole('button', { name: 'Show map for Day 1' })).toBeVisible();
  expect(screen.queryByRole('figure', { name: 'Proposed route map' })).toBeNull();
});

it('offers the map shortcut only for reviewable route cards', async () => {
  showPanel([current, { ...timing, status: 'provisional' }]);
  expect(await screen.findByRole('button', { name: 'Show Map for Option 1' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Show Map for Option 2' })).toBeNull();
  expect(elasticSmartAdd.review).not.toHaveBeenCalled();
});
