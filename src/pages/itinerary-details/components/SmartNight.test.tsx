import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { NightChoice } from './SmartNight';

const proof = { draftId: 'draft', version: 2, stateHash: 'hash' };

it('lists an extra night as a numbered option only after its price and dates are verified', async () => {
  const offer = { fingerprint: 'verified', currency: 'INR' as const, from: '2026-12-19', oldEnd: '2026-12-20',
    newEnd: '2026-12-21', nights: 2, before: '10000.00', after: '12500.00', delta: '2500.00',
    days: [], expiresAt: new Date(Date.now() + 300000).toISOString(),
    hotel: { name: 'Selected Hotel', rooms: 2, night: '2026-12-20' } };
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue(offer);
  const review = vi.fn();
  render(<NightChoice plan={12} route={25} proof={proof} optionNumber={3} review={review} />);
  expect(screen.queryByText('Option 3')).toBeNull();
  expect(check).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Check availability and price' }));
  expect(await screen.findByText('Option 3')).toBeVisible();
  expect(screen.getByText(/Selected Hotel · 2 rooms verified for 20 Dec 2026/)).toBeVisible();
  expect(screen.getByText(/21 Dec 2026.*12500\.00.*2500\.00/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'View plan' }));
  expect(review).toHaveBeenCalledWith(offer);
  check.mockRestore();
});

it('shows the actual unavailability and keeps an unpriced extra night out of the options', async () => {
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue({ reason: 'Rates are missing for 20 December.' });
  render(<NightChoice plan={12} route={25} proof={proof} optionNumber={3} review={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Check availability and price' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Rates are missing for 20 December.');
  expect(screen.queryByText('Option 3')).toBeNull();
  expect(screen.queryByRole('button', { name: 'View plan' })).toBeNull();
  check.mockRestore();
});
