import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { ApiError } from '@/lib/api';
import { NightChoice, NightReview } from './SmartNight';
import type { ElasticOpen } from '@/services/elasticSmartAdd';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const proof = { draftId: 'draft', version: 2, stateHash: 'hash' };
const props = { plan: 12, route: 25, proof, selected: false, select: vi.fn(), checkRef: { current: null }, onResult: vi.fn() };
const routePlan = { departureTime: 1260, routes: [
  { day: 1, date: '2026-12-19', from: 'Airport', to: 'Hill Town' },
  { day: 2, date: '2026-12-20', from: 'Hill Town', to: 'Hill Town', added: true as const },
  { day: 3, date: '2026-12-21', from: 'Hill Town', to: 'Airport' },
] };
const offer = { fingerprint: 'verified', from: '2026-12-19', oldEnd: '2026-12-20',
  newEnd: '2026-12-21', nights: 2, days: [], routePlan, expiresAt: new Date(Date.now() + 300000).toISOString() };

it('previews only routes and lets the operator apply without an intermediate step', async () => {
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue(offer);
  const review = vi.fn();
  render(<NightChoice {...props} review={review} />);
  expect(screen.getByText('Option 3')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'View plan' })).toBeNull();
  expect(check).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  const details = within(await screen.findByRole('dialog', { name: 'Route Details' }));
  const added = (await details.findByText('Added day')).closest('tr');
  expect(added).toBeVisible();
  expect(within(added!).getAllByText('Hill Town')).toHaveLength(2);
  expect(details.queryByRole('combobox')).toBeNull();
  expect(details.queryByText(/room available|quote total/i)).toBeNull();
  fireEvent.click(details.getByRole('button', { name: 'Apply', exact: true }));
  expect(review).toHaveBeenCalledWith(offer, true);
  check.mockRestore();
});

it('shows the routing blocker and prevents applying an unverified route', async () => {
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue({ reason: 'Road evidence is missing for 20 December.', routePlan });
  render(<NightChoice {...props} review={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  const details = within(await screen.findByRole('dialog', { name: 'Route Details' }));
  expect(await details.findByText('Road evidence is missing for 20 December.')).toBeVisible();
  expect(details.getByText('Added day')).toBeVisible();
  expect(details.queryByRole('button', { name: 'Apply', exact: true })).toBeNull();
  fireEvent.click(details.getByRole('button', { name: 'Back to Options' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  check.mockRestore();
});

it('withholds route checks when the quote does not grant an editable draft proof', () => {
  render(<NightChoice {...props} proof={undefined} review={vi.fn()} />);
  expect(screen.getByRole('button', { name: /^Add 1 Night$/ })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'View plan' })).toBeNull();
});

it('shows moved visits and pending admission while allowing planning Apply', async () => {
  const conditional = { ...offer, movedVisits: [{ id: 17, name: 'National Park', fromDay: 1, toDay: 2 }],
    pendingAdmissions: [{ id: 17, name: 'National Park', date: '2026-12-20' }] };
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue(conditional);
  const review = vi.fn();
  render(<NightChoice {...props} review={review} />);
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  const details = within(await screen.findByRole('dialog', { name: 'Route Details' }));
  expect(await details.findByText('National Park moves from Day 1 to Day 2.')).toBeVisible();
  expect(details.getByRole('status')).toHaveTextContent('Confirm admission separately before the visit.');
  const apply = details.getByRole('button', { name: 'Apply', exact: true });
  expect(apply).toBeEnabled();
  fireEvent.click(apply);
  expect(review).toHaveBeenCalledWith(conditional, true);
  check.mockRestore();
});

it('keeps the review open through rebuild, selects the saved added day, and refreshes again after Undo', async () => {
  const receipt = { child: 13, quote: 'QA-V1', operationId: 'operation', addedRoute: 42, overallCost: '92284.00',
    priceComparison: {
      hotel: { before: 65088.49, after: 73516.74, addedNight: { date: '2026-12-20', name: 'Pagoda Resorts', amount: 8428.23 } },
      vehicle: { before: 16214.5, after: 18767.05 },
    },
  };
  const savedDay = { routeId: 42, day: 2, date: '2026-12-20', pickup: 'Hill Town', destination: 'Hill Town',
    target: 1180, deadline: 1200, margin: 20, arrival: 900, timeline: [], warnings: [] };
  const request = vi.spyOn(elasticSmartAdd, 'applyNight').mockResolvedValue(receipt);
  const open = vi.spyOn(elasticSmartAdd, 'open')
    .mockResolvedValueOnce({ beforeDays: [savedDay] } as unknown as ElasticOpen)
    .mockResolvedValueOnce({ beforeDays: [{ ...savedDay, day: 1, routeId: 25 }] } as unknown as ElasticOpen);
  const undo = vi.spyOn(elasticSmartAdd, 'undoNight').mockResolvedValue({ restored: true });
  const { useState } = await import('react');
  function Review() {
    const [busy, setBusy] = useState(false);
    const conditional = { ...offer, pendingAdmissions: [{ id: 17, name: 'National Park', date: '2026-12-20' }] };
    return <NightReview plan={12} route={25} offer={conditional} proof={proof} quote="QA" applyImmediately
      busy={busy} setBusy={setBusy} labels={{ names: {}, photos: {}, confirmed: [], existing: [] }}
      requested={[]} edit={vi.fn()} back={vi.fn()} />;
  }
  render(<Dialog open><DialogContent><Review /></DialogContent></Dialog>);
  expect(screen.getByRole('status')).toHaveTextContent('Rebuilding');
  expect(await screen.findByRole('heading', { name: 'Itinerary updated' })).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Admission pending');
  const costs = within(screen.getByRole('region', { name: 'Extra-night cost' }));
  expect(costs.getByText(/Pagoda Resorts/)).toHaveTextContent('₹8,428.23');
  expect(costs.getByRole('row', { name: /Hotels.*same package/ })).toHaveTextContent('₹8,428.25');
  expect(costs.getByRole('row', { name: /Vehicle/ })).toHaveTextContent('₹2,552.55');
  expect(costs.getByText(/Hotel and vehicle change/)).toHaveTextContent('₹10,980.80');
  expect(screen.getByRole('button', { name: 'Day 2 · 20 Dec 2026' })).toHaveAttribute('aria-pressed', 'true');
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith(12, 25, expect.objectContaining({ routePlan }));
  expect(open).toHaveBeenNthCalledWith(1, 13, 42, expect.objectContaining({ mode: 'stay' }), expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: 'Undo revision' }));
  expect(await screen.findByRole('heading', { name: 'Previous itinerary restored' })).toBeVisible();
  expect(screen.queryByText('Admission pending')).toBeNull();
  expect(screen.queryByRole('region', { name: 'Extra-night cost' })).toBeNull();
  expect(open).toHaveBeenNthCalledWith(2, 12, 25, expect.objectContaining({ mode: 'stay' }), expect.any(AbortSignal));
  expect(undo).toHaveBeenCalledWith(12, 25, receipt);
  vi.restoreAllMocks();
});

it('keeps the exact Apply failure visible above the route preview', async () => {
  const reason = 'Day 2 (2026-12-20) · The new hotel drive needs 35 minutes, but 20 are available.';
  const request = vi.spyOn(elasticSmartAdd, 'applyNight').mockRejectedValue(new Error(reason));
  const { useState } = await import('react');
  function Review() {
    const [busy, setBusy] = useState(false);
    return <NightReview plan={12} route={25} offer={offer} proof={proof} quote="QA" busy={busy} setBusy={setBusy}
      labels={{ names: {}, photos: {}, confirmed: [], existing: [] }} requested={[]} edit={vi.fn()} back={vi.fn()} />;
  }
  render(<Dialog open><DialogContent><Review /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: 'Apply', exact: true }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(reason);
  expect(alert.closest('.sa-scroll')).toBeNull();
  expect(screen.getByText('Apply failed')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Undo revision' })).toBeNull();
  request.mockRestore();
});

it('shows each failed hotel option and disallows an identical Apply retry', async () => {
  const request = vi.spyOn(elasticSmartAdd, 'applyNight').mockRejectedValue(new ApiError('Route check failed.', 409, {
    code: 'SMART_ADD_NIGHT_HOTEL_ROUTE', message: 'The revised hotel routes could not be fitted.',
    details: { conflicts: [{ group: 2, date: '2026-12-19', day: 1, message: 'Arrival misses the saved visit.' },
      { group: 4, date: '2026-12-20', day: 2, message: 'Pickup misses the opening window.' }] },
  }));
  const { useState } = await import('react');
  function Review() {
    const [busy, setBusy] = useState(false);
    return <NightReview plan={12} route={25} offer={offer} proof={proof} quote="QA" busy={busy} setBusy={setBusy}
      labels={{ names: {}, photos: {}, confirmed: [], existing: [] }} requested={[]} edit={vi.fn()} back={vi.fn()} />;
  }
  render(<Dialog open><DialogContent><Review /></DialogContent></Dialog>);
  fireEvent.click(screen.getByRole('button', { name: /^Apply$/ }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Hotel option 2 · Arrival misses the saved visit.');
  expect(alert).toHaveTextContent('Hotel option 4 · Pickup misses the opening window.');
  expect(screen.getByText('Hotel route check failed')).toBeVisible();
  expect(screen.getByRole('button', { name: /^Apply$/ })).toBeDisabled();
  request.mockRestore();
});
