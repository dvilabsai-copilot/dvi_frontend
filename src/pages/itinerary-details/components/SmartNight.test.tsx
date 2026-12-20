import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { NightChoice } from './SmartNight';

const proof = { draftId: 'draft', version: 2, stateHash: 'hash' };
const props = { plan: 12, route: 25, proof, selected: false, select: vi.fn(), checkRef: { current: null }, onResult: vi.fn() };
const routePlan = { departureTime: 1260, routes: [
  { day: 1, date: '2026-12-19', from: 'Airport', to: 'Hill Town' },
  { day: 2, date: '2026-12-20', from: 'Hill Town', to: 'Hill Town', added: true as const },
  { day: 3, date: '2026-12-21', from: 'Hill Town', to: 'Airport' },
] };

it('reserves option 3 before checking and enables review only after verification', async () => {
  const offer = { fingerprint: 'verified', currency: 'INR' as const, from: '2026-12-19', oldEnd: '2026-12-20',
    newEnd: '2026-12-21', nights: 2, before: '10000.00', after: '12500.00', delta: '2500.00',
    days: [], routePlan, expiresAt: new Date(Date.now() + 300000).toISOString(),
    hotel: { name: 'Selected Hotel', rooms: 2, night: '2026-12-20' } };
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
  expect(details.getByText(/Selected Hotel · 2 rooms available for 20 Dec 2026/)).toBeVisible();
  expect(details.getByText(/10000\.00.*12500\.00/)).toBeVisible();
  fireEvent.click(details.getByRole('button', { name: /Review Plan/ }));
  expect(review).toHaveBeenCalledWith(offer);
  check.mockRestore();
});

it('shows the actual unavailability on option 3 and prevents an unpriced review', async () => {
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue({ reason: 'Rates are missing for 20 December.', routePlan });
  render(<NightChoice {...props} review={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  const details = within(await screen.findByRole('dialog', { name: 'Route Details' }));
  expect(await details.findByText('Rates are missing for 20 December.')).toBeVisible();
  expect(details.getByText('Added day')).toBeVisible();
  expect(details.queryByRole('button', { name: /Review Plan/ })).toBeNull();
  fireEvent.click(details.getByRole('button', { name: 'Back to Options' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  check.mockRestore();
});

it('withholds availability checks when the quote does not grant a pricing proof', () => {
  render(<NightChoice {...props} proof={undefined} review={vi.fn()} />);
  expect(screen.getByRole('button', { name: /^Add 1 Night$/ })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'View plan' })).toBeNull();
});
