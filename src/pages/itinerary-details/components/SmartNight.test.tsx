import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { ApiError } from '@/lib/api';
import { NightChoice, NightReview } from './SmartNight';
import type { NightOriginal } from './SmartNightComparison';
import type { ElasticOpen } from '@/services/elasticSmartAdd';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const proof = { draftId: 'draft', version: 2, stateHash: 'hash' };
const props = { plan: 12, route: 25, proof, selected: false, select: vi.fn(), checkRef: { current: null }, onResult: vi.fn() };
const routePlan = { departureTime: 1260, routes: [
  { day: 1, date: '2026-12-19', from: 'Airport', to: 'Hill Town' },
  { day: 2, date: '2026-12-20', from: 'Hill Town', to: 'Hill Town', added: true as const },
  { day: 3, date: '2026-12-21', from: 'Hill Town', to: 'Airport' },
] };
function approveNight(admission = false) {
  fireEvent.click(screen.getByRole('checkbox',{name:/Add 1 additional night/i}));
  fireEvent.click(screen.getByRole('checkbox',{name:/Apply the revised schedule/i}));
  if (admission) fireEvent.click(screen.getByRole('checkbox',{name:/admission must be confirmed/i}));
}
const offer = { fingerprint: 'verified', from: '2026-12-19', oldEnd: '2026-12-20',
  newEnd: '2026-12-21', nights: 2, days: [], routePlan, expiresAt: new Date(Date.now() + 300000).toISOString() };

it('opens comparison directly without an intermediate popup', async () => {
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue(offer);
  const review = vi.fn();
  render(<NightChoice {...props} review={review} />);
  expect(screen.getByText('Option 3')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'View plan' })).toBeNull();
  expect(check).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  await waitFor(() => expect(review).toHaveBeenCalledWith(offer));
  expect(screen.queryByRole('dialog')).toBeNull();
  check.mockRestore();
});

it('shows the routing blocker and prevents applying an unverified route', async () => {
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue({ reason: 'Road evidence is missing for 20 December.', routePlan });
  render(<NightChoice {...props} review={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Road evidence is missing for 20 December.');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByText('Pending verification')).toBeNull();
  check.mockRestore();
});

it('withholds route checks when the quote does not grant an editable draft proof', () => {
  render(<NightChoice {...props} proof={undefined} review={vi.fn()} />);
  expect(screen.getByRole('button', { name: /^Add 1 Night$/ })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'View plan' })).toBeNull();
});

it('passes moved visits and pending admission to comparison', async () => {
  const conditional = { ...offer, movedVisits: [{ id: 17, name: 'National Park', fromDay: 1, toDay: 2 }],
    pendingAdmissions: [{ id: 17, name: 'National Park', date: '2026-12-20' }] };
  const check = vi.spyOn(elasticSmartAdd, 'night').mockResolvedValue(conditional);
  const review = vi.fn();
  render(<NightChoice {...props} review={review} />);
  fireEvent.click(screen.getByRole('button', { name: /^Add 1 Night$/ }));
  await waitFor(() => expect(review).toHaveBeenCalledWith(conditional));
  expect(screen.queryByRole('dialog')).toBeNull();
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
    return <NightReview plan={12} route={25} offer={conditional} proof={proof} quote="QA"
      busy={busy} setBusy={setBusy} labels={{ names: {}, photos: {}, confirmed: [], existing: [] }}
      requested={[]} edit={vi.fn()} back={vi.fn()} />;
  }
  render(<Dialog open><DialogContent><Review /></DialogContent></Dialog>);
  approveNight(true);
  fireEvent.click(screen.getByRole('button', { name: 'Apply Changes & Update Itinerary' }));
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
  approveNight();
  fireEvent.click(screen.getByRole('button', { name: 'Apply Changes & Update Itinerary' }));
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
  approveNight();
  fireEvent.click(screen.getByRole('button', { name: 'Apply Changes & Update Itinerary' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Hotel option 2 · Arrival misses the saved visit.');
  expect(alert).toHaveTextContent('Hotel option 4 · Pickup misses the opening window.');
  expect(screen.getByText('Hotel route check failed')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Apply Changes & Update Itinerary' })).toBeDisabled();
  request.mockRestore();
});

it('compares real saved and revised days, displays the added day and shifted dates, and requires both approvals', async () => {
  const future = new Date(Date.now()+300000).toISOString();
  const day = {
    routeId:25,day:1,date:'2026-12-19',pickup:'Airport',destination:'Hill Town',
    start:480,arrival:900,target:1100,cutoff:1200,waiting:0,roadKm:24,roadMinutes:60,previousKm:null,previousMinutes:null,
    stops:[{id:9,venueId:9,kind:'visit',name:'Saved Temple',start:600,end:645,departPrevious:480,arrive:600,km:24}],
  };
  const added={...day,day:2,date:'2026-12-20',pickup:'Hill Town',roadKm:23,stops:[
    {...day.stops[0],id:10,venueId:10,name:'Museum',start:540,end:600,departPrevious:480,arrive:540,km:23},
  ]};
  const final={...day,day:3,date:'2026-12-21',pickup:'Hill Town',destination:'Airport',stops:[]};
  const original: NightOriginal = {
    currentCost:'23294.00',
    preview:{draftId:'draft',version:2,stateHash:'hash',previewId:'previous',mode:'day',source:'rules',coverage:'complete',
      requestedIds:[10],recommendedOptionId:null,options:[],expiresAt:future,reasons:[{venueId:10,code:'NO_FIT',reason:'Saved hours do not fit'}],
      detourDays:[{venueId:10,routes:[{routeId:25,day:1,date:'2026-12-19'}]}],checks:{states:1,evaluated:1,cached:0}},
    days:[{routeId:25,day:1,date:'2026-12-19',pickup:'Airport',destination:'Hill Town',start:480,arrival:900,target:1100,deadline:1200,
      margin:0,warnings:[],spareMinutes:0,protectedBy:[],controls:[],timeline:[
        {name:'Saved Temple',kind:'Visit',start:600,end:645,km:null,road:null},
        {name:'Road transfer',kind:'Drive',start:480,end:600,km:24,road:120},
      ]}],
    dayDetails:[{id:26,dayNumber:2,date:'2026-12-20',departure:'Hill Town',arrival:'Airport',distance:'25 km',startTime:'08:00 AM',endTime:'09:00 AM',
      segments:[{type:'travel',from:'Hill Town',to:'Airport',timeRange:'08:00 AM - 09:00 AM',distance:'25 km',duration:'1 hour'}]}],
    itineraryDays:[{routeId:25,day:1,date:'2026-12-19',pickup:'Airport',destination:'Hill Town'},
      {routeId:26,day:2,date:'2026-12-20',pickup:'Hill Town',destination:'Airport'}],
  };
  const detour=vi.spyOn(elasticSmartAdd,'detour').mockResolvedValue({details:{venueId:10,routeId:25,day:1,date:'2026-12-19',name:'Museum',
    reason:'Saved hours do not fit',windows:[{start:540,end:1020,lastEntry:990}],visitMinutes:60,
    insertion:{from:'Airport',to:'Hill Town',km:24,minutes:10,visit:{start:1000,end:1060},conflicts:[]}},stops:[],roads:null,pin:null,detourRoads:null});
  const request = vi.spyOn(elasticSmartAdd,'applyNight').mockRejectedValue(new Error('server rejected'));
  render(<Dialog open><DialogContent><NightReview plan={12} route={25} offer={{...offer,expiresAt:future,days:[day,added,final]}}
    proof={proof} busy={false} setBusy={vi.fn()} labels={{names:{10:'Museum'},photos:{},confirmed:[],existing:[9]}}
    requested={[10]} original={original} back={vi.fn()} edit={vi.fn()}/></DialogContent></Dialog>);
  expect(within(screen.getByRole('region',{name:'Current plan'})).getByText('Saved Temple')).toBeVisible();
  expect(within(screen.getByRole('region',{name:'Revised plan'})).getByText('Museum')).toBeVisible();
  expect(screen.getByText('₹23,294.00')).toBeVisible();
  expect(screen.getByText('Recalculated when applied')).toBeVisible();
  expect(await screen.findByText(/10 min after last entry/, {}, {timeout:10000})).toBeVisible();
  const rail=within(screen.getByRole('navigation',{name:'Revised itinerary dates'}));
  expect(rail.getByRole('button',{name:/Day 2 New/})).toBeEnabled();
  expect(rail.getByText(/Was Day 2 · 20 Dec 2026/)).toBeVisible();
  const apply=screen.getByRole('button',{name:'Apply Changes & Update Itinerary'});
  expect(apply).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:/Add 1 additional night/i}));
  expect(apply).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:/Apply the revised schedule/i}));
  expect(apply).toBeEnabled();
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(rail.getByRole('button',{name:/Day 3/}));
  expect(rail.getByRole('button',{name:/Day 3/})).toHaveAttribute('aria-pressed','true');
  expect(within(screen.getByRole('region',{name:'Current plan'})).getByText('Hill Town → Airport')).toBeVisible();
  fireEvent.click(apply);
  expect(request).toHaveBeenCalledOnce();
  await screen.findByRole('alert');
  request.mockRestore(); detour.mockRestore();
});

it('does not allow applying an expired preview or a preview missing a requested place', () => {
  const request=vi.spyOn(elasticSmartAdd,'applyNight');
  const make=(value:typeof offer, ids:number[]) => <Dialog open><DialogContent><NightReview plan={12} route={25} offer={value}
    proof={proof} busy={false} setBusy={vi.fn()} labels={{names:{},photos:{},confirmed:[],existing:[]}}
    requested={ids} back={vi.fn()} edit={vi.fn()}/></DialogContent></Dialog>;
  const first=render(make({...offer,expiresAt:new Date(Date.now()-1000).toISOString()},[]));
  expect(screen.getByRole('button',{name:'Apply Changes & Update Itinerary'})).toBeDisabled();
  expect(screen.getByRole('checkbox',{name:/Add 1 additional night/i})).toBeDisabled();
  first.unmount();
  render(make(offer,[999]));
  expect(screen.getByRole('button',{name:'Apply Changes & Update Itinerary'})).toBeDisabled();
  expect(screen.getByText('Not all requested places are included')).toBeVisible();
  expect(request).not.toHaveBeenCalled();
  request.mockRestore();
});
