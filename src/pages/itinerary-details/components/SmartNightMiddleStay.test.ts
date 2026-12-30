import { expect, it } from 'vitest';
import { nightDateRows, type NightOriginal } from './SmartNightComparison';
import type { NightOffer } from '@/services/elasticSmartAddContract';

it('maps every revised day to the original itinerary after inserting a middle stay', () => {
  const source = [
    { day: 1, date: '2027-01-17', from: 'Airport', to: 'Chennai' },
    { day: 2, date: '2027-01-18', from: 'Chennai', to: 'Pondicherry' },
    { day: 3, date: '2027-01-19', from: 'Pondicherry', to: 'Madurai' },
    { day: 4, date: '2027-01-20', from: 'Madurai', to: 'Airport' },
  ];
  const plan = [
    source[0],
    { day: 2, date: '2027-01-18', from: 'Chennai', to: 'Chennai', added: true as const },
    ...source.slice(1).map((r,i) => ({ ...r, day: r.day + 1, date: '2027-01-' + (19 + i) })),
  ];
  const original = { itineraryDays: source.map(r => ({
    day: r.day, date: r.date, routeId: r.day, pickup: r.from, destination: r.to,
  })) } as NightOriginal;
  const offer = { routePlan: { departureTime: 1200, routes: plan }, days: [] } as unknown as NightOffer;
  const rows = nightDateRows(offer, original);
  expect(rows.map(r => r.oldDay)).toEqual([1, undefined, 2, 3, 4]);
  expect(rows.map(r => r.oldDate)).toEqual(['2027-01-17', undefined, '2027-01-18', '2027-01-19', '2027-01-20']);
  expect(rows.filter(r => r.added).map(r => r.to)).toEqual(['Chennai']);
});
