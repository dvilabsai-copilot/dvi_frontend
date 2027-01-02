import { Dialog, DialogContent } from '@/components/ui/dialog';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ElasticExactReview } from './ElasticExactReview';
import type { ElasticReviewResponse } from '@/services/elasticSmartAddContract';

const review: ElasticReviewResponse = {
  reviewId: 'review', optionId: 'option', previewId: 'preview', version: 4, stateHash: 'draft', fingerprint: 'fingerprint',
  expiresAt: new Date(Date.now() + 300_000).toISOString(), required: [{ type: 'EARLY_START', routeId: 22, value: 450 },
    { type: 'LATE_RETURN', routeId: 22, value: 1140 }, { type: 'MOVE', rowId: 9, toRouteId: 22 },
    { type: 'REMOVE', rowId: 13 }, { type: 'OMIT', venueId: 14 }, { type: 'PRICE', hash: 'changed' }],
  days: [{ day: 2, routeId: 22, start: 450, arrival: 1120, target: 1120, cutoff: 1140, waiting: 30,
    roadKm: 30, roadMinutes: 40, previousKm: 23, previousMinutes: 32, stops: [] }],
};

it('sends every reviewed approval only on direct confirmation', () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  render(<Dialog open><DialogContent><ElasticExactReview review={review} confirm={confirm} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  const button = screen.getByRole('button', { name: 'Confirm and apply' });
  expect(button).toBeEnabled();
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm and apply' }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ fingerprint: 'fingerprint', version: 4, approvals: review.required }));
});

it('shows the exact visit change and leaves the itinerary alone when returning to options', () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  const back = vi.fn();
  const retiming = { routeId: 22, rowId: 9, name: 'Kuthira Maliga Palace Museum', oldStart: 568, oldEnd: 628, start: 684, end: 744 };
  const required = [{ type: 'RETIME_LEGACY' as const, routeId: 22, rowId: 9, start: 684, end: 744 }];
  render(<Dialog open><DialogContent><ElasticExactReview review={{ ...review, legacyRetiming: retiming, required }}
    confirm={confirm} dismiss={back} busy={false} /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'AI Route Combinations' }));
  expect(back).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  expect(screen.getByText(/Review: moving Kuthira Maliga Palace Museum from 09:28–10:28 to 11:24–12:24/)).toBeVisible();
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Confirm and apply' }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ approvals: required }));
});

it('prevents confirmation after expiry', () => {
  render(<Dialog open><DialogContent><ElasticExactReview review={{ ...review, expiresAt: '2000-01-01T00:00:00Z', required: [] }}
    confirm={vi.fn()} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  expect(screen.getByRole('alert')).toHaveTextContent('Review expired');
  expect(screen.getByRole('button', { name: 'Apply this plan' })).toBeDisabled();
});

it('names legacy changes and confirms them together', () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  const legacyRetimings = [
    { routeId: 22, rowId: 9, name: 'Viripara Waterfalls', oldStart: 671, oldEnd: 761, start: 684, end: 774 },
    { routeId: 22, rowId: 10, name: 'Pothamedu View Point', oldStart: 993, oldEnd: 1053, start: 863, end: 923 },
  ];
  const removed = [
    { venueId: 31, rowId: 11, routeId: 22, source: 'legacy' as const, name: 'Glass Bridge Munnar', reason: 'Admission needs confirmation.' },
    { venueId: 32, rowId: 12, routeId: 22, source: 'legacy' as const, name: 'Lakkam Waterfalls', reason: 'Preserves the arrival margin.' },
  ];
  const required: ElasticReviewResponse['required'] = [
    { type: 'EARLY_START', routeId: 22, value: 420 },
    ...legacyRetimings.map(({ routeId, rowId, start, end }) => ({ type: 'RETIME_LEGACY' as const, routeId, rowId, start, end })),
    ...removed.map(({ rowId }) => ({ type: 'REMOVE' as const, rowId })),
  ];
  render(<Dialog open><DialogContent><ElasticExactReview review={{ ...review, legacyRetimings, required }}
    option={{ optionId: 'option', status: 'needs_consent', days: review.days, included: [14], omitted: [],
      timeChanges: [], removed, moves: [], evidenceCodes: [] }}
    confirm={confirm} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  expect(screen.getByText(/Move Pothamedu View Point from 16:33–17:33 to 14:23–15:23/)).toBeVisible();
  expect(screen.getByText(/(?:Remove|This plan skips) Lakkam Waterfalls · Preserves the arrival margin/)).toBeVisible();
  expect(screen.getByText(/Review: Day 2 departure at 07:00/)).toBeVisible();
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  const button = screen.getByRole('button', { name: 'Confirm and apply' });
  expect(button).toBeEnabled();
  fireEvent.click(button);
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ approvals: required }));
});

it('shows the priced vehicle total with parking already included', () => {
  render(<Dialog open><DialogContent><ElasticExactReview review={{ ...review, price: {
    entryBefore: 0, entryAfter: 35, parkingBefore: 10, parkingAfter: 30, vehicleBefore: 3300, vehicleAfter: 3645,
  } }} confirm={vi.fn()} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  expect(screen.getByText(/Vehicle total \(includes parking\)/)).toHaveTextContent(/3,300\.00.*3,645\.00/);
});

it('T25 T29 reviews the two existing and three requested places and requires consent to a later departure', () => {
  const names = ['Napier Museum', 'Kuthira Maliga Palace Museum', 'Attukal Bhagavathy Temple', 'Aazhimala Shiva Temple', 'Shangumugham Beach'];
  const stops = names.map((name, i) => ({
    id: i + 1, name, kind: 'visit', departPrevious: 570 + 60 * i, arrive: 585 + 60 * i,
    start: 585 + 60 * i, end: 630 + 60 * i, km: 3, roadMinutes: 15,
  }));
  const days = [{ ...review.days[0], start: 570, stops }];
  render(<Dialog open><DialogContent><ElasticExactReview
    review={{ ...review, days, required: [{ type: 'LATE_START', routeId: 22, value: 570 }] }}
    labels={{ names: {}, photos: {}, existing: [1, 2], confirmed: [] }}
    option={{ optionId: 'option', status: 'needs_consent', days, included: [3,4,5], omitted: [],
      timeChanges: [], removed: [], moves: [], evidenceCodes: [] }}
    confirm={vi.fn()} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  expect(screen.getByText('Selected Places · 5')).toBeVisible();
  expect(screen.getByText('Existing in itinerary · 2')).toBeVisible();
  expect(screen.getByText('Requested to add · 3')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  expect(screen.getByText(/Review: Day 2 departure at 09:30/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Confirm and apply' })).toBeEnabled();
});
it('requires approval for the named omission as well as the saved visit change', () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  const required: ElasticReviewResponse['required'] = [
    { type: 'RETIME_LEGACY', routeId: 22, rowId: 9, start: 684, end: 744 },
    { type: 'OMIT', venueId: 14 },
  ];
  const reason = 'Day 2: the zoo needs 180 min. This plan has a 45 min open gap.';
  render(<Dialog open><DialogContent><ElasticExactReview review={{ ...review, required, omissionReasons: [
    { venueId: 14, name: 'Zoological Park', reason },
  ], legacyRetiming: { routeId: 22, rowId: 9, name: 'Kuthira Maliga Palace Museum',
    oldStart: 568, oldEnd: 628, start: 684, end: 744 } }}
    option={{ optionId: 'option', status: 'needs_consent', days: review.days, included: [3, 4, 5],
      omitted: [14], timeChanges: [], removed: [], moves: [], evidenceCodes: [] }}
    confirm={confirm} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  expect(screen.getByText(new RegExp(reason, 'u'))).toBeVisible();
  const apply = screen.getByRole('button', { name: 'Confirm and apply' });
  expect(screen.getByText(/Review: leaving out Zoological Park/)).toBeVisible();
  expect(screen.getByText(/Review: moving Kuthira Maliga Palace Museum/)).toBeVisible();
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(apply).toBeEnabled();
  fireEvent.click(apply);
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ approvals: required }));
});


it('locks rapid confirmation and retries a failed save with the same mutation ID', async () => {
  let reject!: (reason: Error) => void;
  const pending = new Promise<void>((_, fail) => { reject = fail; });
  const confirm = vi.fn().mockReturnValueOnce(pending).mockResolvedValue(undefined);
  render(<Dialog open><DialogContent><ElasticExactReview review={review} confirm={confirm} dismiss={vi.fn()} busy={false} /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'Apply this plan' }));
  const button = screen.getByRole('button', { name: 'Confirm and apply' });
  act(() => { fireEvent.click(button); fireEvent.click(button); });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(button).toBeDisabled();
  await act(async () => { reject(new Error('Save failed')); });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(confirm.mock.calls[1][0]).toEqual(confirm.mock.calls[0][0]);
});
