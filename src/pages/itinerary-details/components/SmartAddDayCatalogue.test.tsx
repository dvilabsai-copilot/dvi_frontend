import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { elasticSmartAdd, type ElasticOpen } from '@/services/elasticSmartAdd';
import type { StayDay, StayVenue } from '@/services/smartAdd';
import { ElasticSmartAddPanel } from './ElasticSmartAddPanel';
vi.mock('@/services/elasticSmartAdd', () => ({elasticSmartAdd: {open: vi.fn(), preview: vi.fn(), events: vi.fn(), review: vi.fn(), quickPick: vi.fn()}}));
const days: StayDay[] = [
  {routeId:22, day:2, date:'2027-02-16', pickup:'Munnar', destination:'Munnar'},
  {routeId:23, day:3, date:'2027-02-17', pickup:'Munnar', destination:'Thekkady'},
  {routeId:24, day:4, date:'2027-02-18', pickup:'Thekkady', destination:'Thekkady'},
].map(d => ({...d, start:480, arrival:600, margin:20, target:1080, deadline:1140, warnings:[], timeline:[], spareMinutes:30, protectedBy:[], controls:[]}));
const venues: StayVenue[] = days.map((d,i) => ({id:10+i, name:['Munnar garden','Transfer route waterfall','Thekkady wildlife'][i], type:'tourist attraction', priority:1, gallery:[], requestable:true, availability:[{routeId:d.routeId, day:d.day, date:d.date, entranceId:10+i, duration:60, windows:[{start:540,end:1020}], hours:'known', pin:'known', code:'unchecked',reason:'',requestable:true,membership:[]}]}));
const draft: ElasticOpen['draft'] = {id:'draft',version:1,stateHash:'hash',requests:[],declined:[],preference:'neutral'};
const expiry=()=>new Date(Date.now()+120000).toISOString();
beforeEach(()=>{
  vi.resetAllMocks(); sessionStorage.clear();
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (_plan,route,input)=>{
    const mode=input.mode ?? 'day';
    const list = (mode==='stay'?venues:venues.filter(v=>v.availability[0].routeId===route)).filter(v=>v.name.toLowerCase().includes(input.search?.toLowerCase()??''));
    return {version:3,draft,mode,beforeDays:mode==='stay'?days:days.filter(d=>d.routeId===route),catalogue:list,counts:{remaining:list.length,selectable:list.length,requested:0},requestedVenues:[],scopedRequestIds:[],warnings:[],paging:{total:list.length,offset:input.offset??0,limit:25},selectionLimit:5,expiresAt:expiry()};
  });
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (_plan,_route,_id,input)=>({draftId:'draft',version:input.version,stateHash:input.stateHash,previewId:'preview',mode:input.mode,source:'rules',coverage:'complete',requestedIds:[],recommendedOptionId:null,options:[],expiresAt:expiry(),reasons:[],checks:{states:1,evaluated:1,cached:0}}));
});
function show(){const commitElastic=vi.fn();render(<MemoryRouter><Dialog open><DialogContent><ElasticSmartAddPanel plan={12} route={22} day={2} initialWorkspace close={vi.fn()} workflow={{plan:12,busy:false,undo:undefined,commit:vi.fn(),commitElastic,elasticUsage:true,itineraryDays:days}}/></DialogContent></Dialog></MemoryRouter>);return commitElastic;}
function left(){return within(screen.getByRole('complementary',{name:'Hotspot catalogue'}));}
it('loads only each clicked route, resets search, and does not save',async()=>{
  const commit=show();
  expect(await screen.findByRole('checkbox',{name:'Munnar garden'})).toBeVisible();
  expect(left().queryByText('Thekkady wildlife')).toBeNull();
  fireEvent.change(left().getByRole('searchbox'),{target:{value:'garden'}});
  fireEvent.click(screen.getByRole('button',{name:/Day 3.*Munnar.*Thekkady/}));
  expect(await screen.findByRole('checkbox',{name:'Transfer route waterfall'})).toBeVisible();
  expect(left().getByRole('searchbox')).toHaveValue('');
  expect(left().queryByText('Munnar garden')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:/Day 4.*Thekkady.*Thekkady/}));
  expect(await screen.findByRole('checkbox',{name:'Thekkady wildlife'})).toBeVisible();
  expect(left().queryByText('Transfer route waterfall')).toBeNull();
  expect(elasticSmartAdd.open).toHaveBeenCalledWith(12,24,expect.objectContaining({mode:'day'}),expect.any(AbortSignal));
  expect(commit).not.toHaveBeenCalled(); expect(elasticSmartAdd.events).not.toHaveBeenCalled();
},15000);
it('uses a day-only server catalogue even when Whole stay was remembered',async()=>{
  sessionStorage.setItem('dvi-smart-add-scope:12:23','stay');
  show(); await screen.findByRole('checkbox',{name:'Munnar garden'});
  fireEvent.click(screen.getByRole('button',{name:/Day 3.*Munnar.*Thekkady/}));
  expect(await screen.findByRole('checkbox',{name:'Transfer route waterfall'})).toBeVisible();
  expect(left().queryByText('Thekkady wildlife')).toBeNull();
  expect(left().queryByText('Munnar garden')).toBeNull();
  expect(left().getByText('1 remaining · 1 available to check')).toBeVisible();
  expect(elasticSmartAdd.open).toHaveBeenCalledWith(12,23,expect.objectContaining({mode:'day',resumeId:'draft'}),expect.any(AbortSignal));
  fireEvent.change(left().getByRole('searchbox'),{target:{value:'wildlife'}});
  expect(await left().findByText('No places found.')).toBeVisible();
  expect(left().queryByText('Thekkady wildlife')).toBeNull();
  await waitFor(()=>expect(elasticSmartAdd.open).toHaveBeenCalledWith(12,23,expect.objectContaining({mode:'day',search:'wildlife'}),expect.any(AbortSignal)));
},15000);
it('does not display a late response from the previously selected route',async()=>{
  const initial=vi.mocked(elasticSmartAdd.open).getMockImplementation()!;
  let release: (()=>void) | undefined;
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (plan,route,input,signal)=>{
    if(route===23) await new Promise<void>(resolve=>{release=resolve;});
    return initial(plan,route,input,signal);
  });
  show(); await screen.findByRole('checkbox',{name:'Munnar garden'});
  fireEvent.click(screen.getByRole('button',{name:/Day 3.*Munnar.*Thekkady/}));
  await waitFor(()=>expect(release).toBeDefined());
  fireEvent.click(screen.getByRole('button',{name:/Day 4.*Thekkady.*Thekkady/}));
  expect(await screen.findByRole('checkbox',{name:'Thekkady wildlife'})).toBeVisible();
  release!();
  await waitFor(()=>expect(left().queryByText('Transfer route waterfall')).toBeNull());
},15000);

it('supports every day in an arbitrary longer itinerary including arrival, repeated local stays, transfers, an empty day and departure',async()=>{
  const trip: StayDay[] = [
    {routeId:931, pickup:'Airport A',destination:'City A'},
    {routeId:147, pickup:'City A',destination:'City A'},
    {routeId:805, pickup:'City A',destination:'City B'},
    {routeId:426, pickup:'City B',destination:'City B'},
    {routeId:718, pickup:'City B',destination:'City B'},
    {routeId:249, pickup:'City B',destination:'City C'},
    {routeId:652, pickup:'City C',destination:'City C'},
    {routeId:580, pickup:'City C',destination:'Airport B'},
  ].map((route,i)=>({...days[0],...route,day:i+1,date:'2027-03-'+String(10+i)}));
  const inventory: StayVenue[] = trip.filter(d=>d.day!==7).map(d=>({...venues[0], id:4000+d.routeId,
    name:'Eligible place '+d.routeId, availability:[{...venues[0].availability[0],routeId:d.routeId,day:d.day,date:d.date,entranceId:4000+d.routeId}]}));
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (_plan,route,input)=>{
    const mode=input.mode??'day';
    // Stay responses contain every route; the selected-day response is authoritative.
    const relevant=inventory.filter(v=>v.availability.some(a=>a.routeId===route));
    const list=mode==='day'?relevant:inventory;
    return {version:3,draft,mode,beforeDays:mode==='day'?trip.filter(d=>d.routeId===route):trip,
      catalogue:list,counts:{remaining:list.length,selectable:list.length,requested:0},requestedVenues:[],scopedRequestIds:[],warnings:[],
      paging:{total:list.length,offset:input.offset??0,limit:25},selectionLimit:5,expiresAt:expiry()};
  });
  const commitElastic=vi.fn();
  // Mixed remembered modes must not affect catalogue isolation.
  for(const d of trip.filter(d=>d.day%2===0)) sessionStorage.setItem('dvi-smart-add-scope:987:'+d.routeId,'stay');
  render(<MemoryRouter><Dialog open><DialogContent><ElasticSmartAddPanel plan={987} route={trip[0].routeId} day={1}
    initialWorkspace initialSearch="Eligible" close={vi.fn()} workflow={{plan:987,busy:false,undo:undefined,commit:vi.fn(),commitElastic,
    elasticUsage:true,itineraryDays:trip}}/></DialogContent></Dialog></MemoryRouter>);
  const nav=()=>within(screen.getByRole('navigation',{name:'Review days'}));
  expect(nav().getAllByRole('button')).toHaveLength(trip.length);
  for(const d of trip){
    fireEvent.click(nav().getByRole('button',{name:new RegExp('Day '+d.day+'\\b')}));
    if(d.day===7){
      expect(await screen.findByText('No places found.')).toBeVisible();
      expect(left().queryAllByRole('checkbox')).toHaveLength(0);
    }else{
      expect(await screen.findByRole('checkbox',{name:'Eligible place '+d.routeId})).toBeVisible();
      expect(left().getAllByRole('checkbox')).toHaveLength(1);
    }
    expect(elasticSmartAdd.open).toHaveBeenCalledWith(987,d.routeId,expect.objectContaining({mode:'day'}),expect.any(AbortSignal));
  }
  fireEvent.click(nav().getByRole('button',{name:/Day 1\b/}));
  expect(await screen.findByRole('checkbox',{name:'Eligible place 931'})).toBeVisible();
  expect(left().getByRole('searchbox')).toHaveValue('');
  expect(commitElastic).not.toHaveBeenCalled();
  expect(elasticSmartAdd.events).not.toHaveBeenCalled();
},30000);

it('scopes server paging and quick pick to an individual day even in a whole-stay review',async()=>{
  sessionStorage.setItem('dvi-smart-add-scope:12:23','stay');
  const initial=vi.mocked(elasticSmartAdd.open).getMockImplementation()!;
  const transfer=venues[1];
  const extra={...transfer,id:55,name:'Transfer second page',availability:transfer.availability.map(a=>({...a,entranceId:55}))};
  vi.mocked(elasticSmartAdd.open).mockImplementation(async(plan,route,input,signal)=>{
    const opened=await initial(plan,route,input,signal);
    if(route===23 && input.mode==='day') return {...opened,catalogue:input.offset===1?[extra]:[transfer],
      counts:{remaining:2,selectable:2,requested:0},paging:{total:2,offset:input.offset??0,limit:1}};
    return opened;
  });
  vi.mocked(elasticSmartAdd.quickPick).mockResolvedValue({version:draft.version,stateHash:draft.stateHash,venueIds:[]});
  show(); await screen.findByRole('checkbox',{name:'Munnar garden'});
  fireEvent.click(screen.getByRole('button',{name:/Day 3.*Munnar.*Thekkady/}));
  await screen.findByRole('checkbox',{name:'Transfer route waterfall'});
  fireEvent.click(left().getByRole('button',{name:'Add More Places'}));
  expect(await screen.findByRole('checkbox',{name:'Transfer second page'})).toBeVisible();
  expect(left().queryByText('Transfer route waterfall')).toBeNull();
  expect(elasticSmartAdd.open).toHaveBeenCalledWith(12,23,expect.objectContaining({mode:'day',offset:1}),expect.any(AbortSignal));
  fireEvent.click(left().getByRole('button',{name:'Pick 3'}));
  await waitFor(()=>expect(elasticSmartAdd.quickPick).toHaveBeenCalledWith(12,23,'draft',expect.objectContaining({mode:'day',count:3}),expect.any(AbortSignal)));
  fireEvent.click(left().getByRole('button',{name:'Previous page'}));
  expect(await screen.findByRole('checkbox',{name:'Transfer route waterfall'})).toBeVisible();
  expect(left().queryByText('Transfer second page')).toBeNull();
},15000);

it('returns from manual editing to the selected day and uses that route for quick pick', async () => {
  sessionStorage.setItem('dvi-smart-add-scope:12:22', 'stay');
  vi.mocked(elasticSmartAdd.quickPick).mockResolvedValue({version: 1, stateHash: 'hash', venueIds: []});
  const commit = show();
  await screen.findByRole('checkbox', {name: 'Munnar garden'});
  fireEvent.click(screen.getByRole('button', {name: 'Edit manually'}));
  fireEvent.click(screen.getByRole('button', {name: /^Day 3 ·/}));
  fireEvent.click(screen.getByRole('button', {name: 'Back to timeline'}));
  await screen.findByRole('checkbox', {name: 'Transfer route waterfall'});
  const nav = within(screen.getByRole('navigation', {name: 'Review days'}));
  expect(nav.getByRole('button', {name: /^Day 3/})).toHaveAttribute('aria-pressed', 'true');
  expect(left().getAllByRole('checkbox')).toHaveLength(1);
  fireEvent.click(left().getByRole('button', {name: 'Pick 3'}));
  await waitFor(() => expect(elasticSmartAdd.quickPick).toHaveBeenCalledWith(12, 23, draft.id,
    expect.objectContaining({mode: 'day'}), expect.any(AbortSignal)));
  expect(commit).not.toHaveBeenCalled();
  expect(elasticSmartAdd.events).not.toHaveBeenCalled();
}, 15000);

it('explains a whole-stay conflict outside the selected day and allows removing just that request', async () => {
  sessionStorage.setItem('dvi-smart-add-scope:12:22', 'stay');
  const open = vi.mocked(elasticSmartAdd.open).getMockImplementation()!;
  const preview = vi.mocked(elasticSmartAdd.preview).getMockImplementation()!;
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (...args) => {
    const result = await open(...args);
    return {...result, requestedVenues: [{id: 11, name: 'Transfer route waterfall'}],
      draft: {...draft, requests: [{venueId: 11, sequence: 1}]}, scopedRequestIds: result.mode === 'stay' ? [11] : []};
  });
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (...args) => ({
    ...await preview(...args), requestedIds: [11],
    reasons: [{venueId: 11, code: 'NO_FIT', reason: 'No measured route fits.'}],
  }));
  vi.mocked(elasticSmartAdd.events).mockResolvedValue({...draft, version: 2, stateHash: 'next'});
  const commit = show();
  const issues = await screen.findByRole('region', {name: 'Conflicts on other days'}, {timeout: 5000});
  expect(within(issues).getByText('Transfer route waterfall cannot fit the current plan.')).toBeVisible();
  expect(left().queryByText(/Transfer route waterfall/)).toBeNull();
  expect(left().getByRole('button', {name: 'Clear'})).toBeDisabled();
  expect(screen.getByRole('button', {name: 'Apply this plan'})).toBeDisabled();
  fireEvent.click(within(issues).getByRole('button', {name: 'Remove request'}));
  await waitFor(() => expect(elasticSmartAdd.events).toHaveBeenCalledWith(12, 22, draft.id,
    expect.objectContaining({actions: [{type: 'remove', venueId: 11}]})));
  expect(commit).not.toHaveBeenCalled();
}, 15000);

it('shows the draft repair warning in the timeline and manual editor without duplicating it', async () => {
  const open = vi.mocked(elasticSmartAdd.open).getMockImplementation()!;
  const warning = 'Smart Add removed Old Fort from the draft because no Hotspot Master route matched. The saved itinerary is unchanged.';
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (...args) => ({...await open(...args), warnings: [warning]}));
  show();
  expect(await screen.findByText(warning)).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: 'Edit manually'}));
  expect(screen.getByText(warning)).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: 'Back to timeline'}));
  expect(screen.getByText(warning)).toBeVisible();
});
