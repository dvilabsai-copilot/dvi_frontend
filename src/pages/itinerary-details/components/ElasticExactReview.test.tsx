import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ElasticExactReview } from './ElasticExactReview';
import type { ElasticReviewResponse } from '@/services/elasticSmartAddContract';

const review: ElasticReviewResponse = {
  reviewId: 'review', optionId: 'option', previewId: 'preview', version: 4, stateHash: 'draft', fingerprint: 'fingerprint',
  expiresAt: '2030-01-01T00:00:00Z', required: [{ type: 'EARLY_START', routeId: 22, value: 450 },
    { type: 'LATE_RETURN', routeId: 22, value: 1140 }, { type: 'MOVE', rowId: 9, toRouteId: 22 },
    { type: 'REMOVE', rowId: 13 }, { type: 'OMIT', venueId: 14 }, { type: 'PRICE', hash: 'changed' }],
  days: [{ day: 2, routeId: 22, start: 450, arrival: 1120, target: 1120, cutoff: 1140, waiting: 30,
    roadKm: 30, roadMinutes: 40, previousKm: 23, previousMinutes: 32, stops: [] }],
};

it('requires every distinct approval before sending the exact review fingerprint', () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  render(<ElasticExactReview review={review} confirm={confirm} dismiss={vi.fn()} busy={false} />);
  const button = screen.getByRole('button', { name: 'Confirm changes' });
  expect(button).toBeDisabled();
  const approval = screen.getAllByRole('checkbox');
  expect(approval).toHaveLength(6);
  approval.slice(0, 5).forEach(item => fireEvent.click(item));
  expect(button).toBeDisabled();
  fireEvent.click(approval[5]);
  fireEvent.click(button);
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ fingerprint: 'fingerprint', version: 4, approvals: review.required }));
});

it('names the exact saved visit change and makes consent and decline separate actions', () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  const declineRetiming = vi.fn();
  const retiming = { routeId: 22, rowId: 9, name: 'Kuthira Maliga Palace Museum', oldStart: 568, oldEnd: 628, start: 684, end: 744 };
  const required = [{ type: 'RETIME_LEGACY' as const, routeId: 22, rowId: 9, start: 684, end: 744 }];
  render(<ElasticExactReview review={{ ...review, legacyRetiming: retiming, required }}
    confirm={confirm} declineRetiming={declineRetiming} dismiss={vi.fn()} busy={false} />);
  const check = screen.getByRole('checkbox', { name: /Approve moving Kuthira Maliga Palace Museum from 09:28–10:28 to 11:24–12:24/ });
  expect(check).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Confirm changes' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Keep saved visit time' }));
  expect(declineRetiming).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(check);
  fireEvent.click(screen.getByRole('button', { name: 'Confirm changes' }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ approvals: required }));
});

it('prevents confirmation after expiry', () => {
  render(<ElasticExactReview review={{ ...review, expiresAt: '2000-01-01T00:00:00Z', required: [] }}
    confirm={vi.fn()} dismiss={vi.fn()} busy={false} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Review expired');
  expect(screen.getByRole('button', { name: 'Confirm changes' })).toBeDisabled();
});

it('shows the priced vehicle total with parking already included', () => {
  render(<ElasticExactReview review={{ ...review, price: {
    entryBefore: 0, entryAfter: 35, parkingBefore: 10, parkingAfter: 30, vehicleBefore: 3300, vehicleAfter: 3645,
  } }} confirm={vi.fn()} dismiss={vi.fn()} busy={false} />);
  expect(screen.getByText(/Vehicle total \(includes parking\)/)).toHaveTextContent(/3,300\.00.*3,645\.00/);
});
