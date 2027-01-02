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
import type { ItineraryDay } from '../itinerary-details.types';
import { ElasticExactReview } from './ElasticExactReview';
import { SavedTimeline } from './SmartPlan';

const hotelDetails: ItineraryDay[] = days.map((d,i)=>({
  id:d.routeId,dayNumber:d.day,date:d.date,departure:d.pickup,arrival:d.destination,
  distance:'10 km',startTime:'08:00 AM',endTime:'06:00 PM',
  segments:i===2?[]:[{type:'checkin',hotelName:i===0?'Hill View Resort':'Lake View Hotel',hotelAddress:'',time:'06:00 PM'}],
}));
function showHotels(){
  const commitElastic=vi.fn();
  render(<MemoryRouter><Dialog open><DialogContent>
    <ElasticSmartAddPanel plan={12} route={22} day={2} initialWorkspace close={vi.fn()}
       workflow={{plan:12,busy:false,commit:vi.fn(),commitElastic,elasticUsage:true,itineraryDays:days,itineraryDayDetails:hotelDetails}}/>
  </DialogContent></Dialog></MemoryRouter>);
  return commitElastic;
}
it('puts one functional search beside availability and resolves the actual selected day hotel',async()=>{
  const commit=showHotels();
  await screen.findByRole('checkbox',{name:'Munnar garden'});
  const search=screen.getByRole('searchbox',{name:'Search hotspots'});
  const toolbar=search.closest('.sa-catalogue-toolbar');
  expect(toolbar).not.toBeNull();
  expect(within(toolbar as HTMLElement).getByText('Opening hours & availability')).toBeVisible();
  expect(screen.getAllByRole('searchbox')).toHaveLength(1);
  expect(await screen.findByLabelText('Selected day hotel')).toHaveTextContent('Hill View Resort');
  expect(screen.getByRole('heading',{name:'Finalized Timeline'}).parentElement).not.toHaveTextContent(/Visits|Drive|\bkm\b/);
  expect(screen.queryByText('Saved · verification pending')).toBeNull();
  expect(screen.getByRole('button',{name:'Apply this plan'})).toBeDisabled();
  fireEvent.change(search,{target:{value:'garden'}});
  await waitFor(()=>expect(elasticSmartAdd.open).toHaveBeenCalledWith(12,22,expect.objectContaining({search:'garden'}),expect.any(AbortSignal)));
  fireEvent.click(screen.getByRole('button',{name:/Day 3.*Munnar.*Thekkady/}));
  await screen.findByRole('checkbox',{name:'Transfer route waterfall'});
  expect(screen.getByLabelText('Selected day hotel')).toHaveTextContent('Lake View Hotel');
  expect(screen.getByRole('heading',{name:'Finalized Timeline'}).parentElement).not.toHaveTextContent(/Visits|Drive|\bkm\b/);
  expect(screen.queryByText('Hill View Resort')).toBeNull();
  expect(screen.getByRole('searchbox')).toHaveValue('');
  fireEvent.click(screen.getByRole('button',{name:/Day 4.*Thekkady.*Thekkady/}));
  await screen.findByRole('checkbox',{name:'Thekkady wildlife'});
  expect(screen.queryByLabelText('Selected day hotel')).toBeNull();
  expect(commit).not.toHaveBeenCalled();
  expect(elasticSmartAdd.events).not.toHaveBeenCalled();
},15000);

it('removes only the scoped saved verification banner and keeps actual warnings',()=>{
  const day={...days[0],warnings:['Actual saved warning']};
  const view=render(<SavedTimeline day={day}/>);
  expect(screen.getByText('Saved · verification pending')).toBeVisible();
  view.rerender(<SavedTimeline day={day} hideVerificationNotice/>);
  expect(screen.queryByText('Saved · verification pending')).toBeNull();
  expect(screen.getByText('Actual saved warning')).toBeVisible();
});
it('shows the selected hotel in the exact timeline without bypassing approval',()=>{
  const confirm=vi.fn();
  render(<Dialog open><DialogContent><ElasticExactReview selectedHotelName="Lake View Hotel" confirm={confirm} dismiss={vi.fn()} busy={false}
    review={{reviewId:'r',optionId:'o',previewId:'p',version:1,stateHash:'hash',fingerprint:'fp',expiresAt:expiry(),required:[{type:'LATE_RETURN',routeId:23,value:1140}],
      days:[{routeId:23,day:3,start:480,arrival:1000,target:1080,cutoff:1140,waiting:0,roadKm:10,roadMinutes:30,previousKm:null,previousMinutes:null,stops:[]}]}}/>
  </DialogContent></Dialog>);
  expect(screen.getByLabelText('Selected day hotel')).toHaveTextContent('Lake View Hotel');
  expect(screen.getByRole('heading',{name:'Finalized Timeline'}).parentElement).not.toHaveTextContent(/Visits|Drive|\bkm\b/);
  fireEvent.click(screen.getByRole('button',{name:'Apply this plan'}));
  expect(screen.getByRole('button',{name:'Confirm and apply'})).toBeEnabled();
  expect(confirm).not.toHaveBeenCalled();
});

it('removes the ordinary route preview sentence but never enables Apply for an unreviewed route',async()=>{
  const initial=vi.mocked(elasticSmartAdd.preview).getMockImplementation()!;
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async(plan,route,id,input,signal)=>{
    const result=await initial(plan,route,id,input,signal);
    return {...result,recommendedOptionId:'current',options:[{
      optionId:'current',status:'verified',included:[],omitted:[],removed:[],moves:[],timeChanges:[],evidenceCodes:[],
      days:[{routeId:22,day:2,start:480,arrival:600,target:1080,cutoff:1140,waiting:0,roadKm:10,roadMinutes:30,previousKm:null,previousMinutes:null,stops:[]}]
    }]};
  });
  vi.mocked(elasticSmartAdd.review).mockImplementation(()=>new Promise(()=>{}));
  const commit=showHotels();
  expect(await screen.findByRole('list',{name:'Proposed timeline for Day 2'})).toBeVisible();
  expect(screen.queryByText('Route preview · changes require verification before applying.')).toBeNull();
  expect(screen.getByLabelText('Selected day hotel')).toHaveTextContent('Hill View Resort');
  expect(screen.getByRole('heading',{name:'Finalized Timeline'}).parentElement).not.toHaveTextContent(/Visits|Drive|\bkm\b/);
  expect(screen.getByRole('button',{name:'Apply this plan'})).toBeDisabled();
  expect(commit).not.toHaveBeenCalled();
},15000);
