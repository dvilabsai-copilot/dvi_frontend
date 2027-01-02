import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDraft, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import type { StayDay, StayVenue } from '@/services/smartAdd';
import { ElasticSmartAddPanel } from './ElasticSmartAddPanel';

vi.mock('@/services/elasticSmartAdd', () => ({elasticSmartAdd: {open: vi.fn(), preview: vi.fn(), review: vi.fn(), detour: vi.fn(), events: vi.fn()}}));
const draft: ElasticDraft = {id:'draft',version:1,stateHash:'hash',requests:[{venueId:10,sequence:1}],preference:'neutral',declined:[]};
const saved: StayDay = {routeId:22,day:3,date:'2027-01-05',pickup:'Hotel',destination:'Hotel',start:480,arrival:1080,
  margin:0,target:1080,deadline:1140,warnings:[],timeline:[],spareMinutes:0,protectedBy:[],controls:[]};
const next = {...saved,routeId:23,day:4,date:'2027-01-06'};
const day = {routeId:22,day:3,date:saved.date,pickup:'Hotel',destination:'Hotel',start:480,arrival:1000,target:1080,cutoff:1140,waiting:0,
  roadKm:10,roadMinutes:30,previousKm:null,previousMinutes:null,stops:[{id:10,venueId:10,kind:'visit',name:'Museum',start:870,end:930,departPrevious:850,arrive:870,km:2}]};
const expiresAt=()=>new Date(Date.now()+60000).toISOString();
const rejected = (mode: 'day'|'stay'='day'): ElasticPreviewResponse => ({
  draftId:'draft',version:1,stateHash:'hash',previewId:'rejected-'+mode,mode,source:'rules',coverage:'complete',
  requestedIds:[10],recommendedOptionId:null,options:[],expiresAt:expiresAt(),reasons:[{venueId:10,code:'NO_FIT',reason:'No measured route fits'}],
  detourDays:[{venueId:10,routes:[{routeId:22,day:3,date:saved.date}]}],checks:{states:1,evaluated:1,cached:0},
});
const revised: ElasticPreviewResponse = {...rejected(),previewId:'revised',reasons:[],recommendedOptionId:'early',
  options:[{optionId:'early',status:'verified',included:[10],omitted:[],removed:[],moves:[],timeChanges:[],evidenceCodes:[],days:[day]}]};
beforeEach(()=>{
  vi.resetAllMocks(); sessionStorage.clear();
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (_plan,_route,input) => ({
    version:3,draft,mode:input.mode ?? 'day',beforeDays:input.mode==='stay'?[saved,next]:[saved],
    counts:{remaining:1,selectable:1,requested:1},catalogue:[],requestedVenues:[{id:10,name:'Museum'}],scopedRequestIds:[10],
    warnings:[],paging:{total:1,offset:0,limit:25},selectionLimit:5,expiresAt:expiresAt(),manualEditing:true,
  }));
  vi.mocked(elasticSmartAdd.detour).mockResolvedValue({details:{venueId:10,routeId:22,day:3,date:saved.date,name:'Museum',
    reason:'No measured route fits',windows:[{start:540,end:1020,lastEntry:990}],visitMinutes:60,
    insertion:{from:'Hotel',to:'Hotel',km:2,minutes:10,visit:{start:1000,end:1060},conflicts:[]}},
    stops:[],roads:null,pin:null,detourRoads:null});
  vi.mocked(elasticSmartAdd.review).mockImplementation(async (_plan,_route,optionId,proof)=>({...proof,optionId,reviewId:'review',fingerprint:'fp',required:[],days:[day],expiresAt:expiresAt()}));
});
function show() {
  const commitElastic=vi.fn();
  render(<MemoryRouter><Dialog open><DialogContent><ElasticSmartAddPanel plan={12} route={22} day={3} initialWorkspace close={vi.fn()}
    workflow={{plan:12,busy:false,undo:undefined,commit:vi.fn(),commitElastic,elasticUsage:true,itineraryDays:[saved,next]}} /></DialogContent></Dialog></MemoryRouter>);
  return commitElastic;
}

const slot: StayVenue['availability'][number] = {day:3,routeId:22,date:saved.date,entranceId:101,duration:60,
  windows:[{start:540,end:1020,lastEntry:990}],hours:'known',pin:'available',code:'unchecked',reason:'',requestable:true,membership:[]};

it('shows clocks in the timeline, not the omitted hotspot conflict card, and rechecks the draft', async () => {
  const original = vi.mocked(elasticSmartAdd.open).getMockImplementation()!;
  const both = {...draft,requests:[...draft.requests,{venueId:11,sequence:2}],keepAll:true};
  vi.mocked(elasticSmartAdd.open).mockImplementation(async (...args) => ({
    ...(await original(...args)),draft:both,
    requestedVenues:[{id:10,name:'Museum'},{id:11,name:'Garden'}],scopedRequestIds:[10,11],
    catalogue:[{id:10,name:'Museum',gallery:[],type:'museum',priority:1,requestable:true,availability:[slot]},
      {id:11,name:'Garden',gallery:[],type:'park',priority:2,requestable:true,availability:[{...slot,entranceId:102}]}],
  }));
  const timedDay={...day,timelineEditable:true,stops:[{...day.stops[0],ref:'h101',editableVisit:true,roadMinutes:20}]};
  const option={...revised.options[0],status:'needs_consent' as const,days:[timedDay],omitted:[11]};
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (_plan,_route,_id,input)=>({
    ...revised,mode:input.mode,version:input.version,stateHash:input.stateHash,requestedIds:[10,11],options:[option],
    reasons:[{venueId:11,code:'NO_FIT',reason:'Does not fit current plan'}],
  }));
  vi.mocked(elasticSmartAdd.review).mockImplementation(async (_plan,_route,optionId,proof)=>({...proof,optionId,
    reviewId:'review',fingerprint:'fp',required:[{type:'OMIT',venueId:11}],days:[timedDay],expiresAt:expiresAt()}));
  vi.mocked(elasticSmartAdd.events).mockResolvedValue({...both,version:2,stateHash:'timed-hash',timeline:[
    {routeId:22,ref:'h101',field:'visit-start',value:870},{routeId:22,ref:'h101',field:'visit-duration',value:30}]});
  const commit=show();
  const issue=within(await screen.findByRole('region',{name:'Issue for Garden'},{timeout:10000}));
  expect(issue.queryByRole('button',{name:'Change hotspot time'})).toBeNull();
  const timeline=within(await screen.findByRole('list',{name:'Proposed timeline for Day 3'}));
  fireEvent.click(await timeline.findByRole('button',{name:'Change time for Museum'},{timeout:10000}));
  const form=within(timeline.getByRole('form',{name:'Timing for Museum'}));
  expect(form.getByLabelText('Start time')).toHaveValue('14:30');
  expect(form.getByLabelText('End time')).toHaveValue('15:30');
  fireEvent.change(form.getByLabelText('End time'),{target:{value:'14:00'}});
  fireEvent.click(form.getByRole('button',{name:'Check revised time'}));
  expect(form.getByRole('alert')).toHaveTextContent('end after its start');
  expect(elasticSmartAdd.events).not.toHaveBeenCalled();
  fireEvent.change(form.getByLabelText('End time'),{target:{value:'15:00'}});
  fireEvent.click(form.getByRole('button',{name:'Check revised time'}));
  await waitFor(()=>expect(elasticSmartAdd.events).toHaveBeenCalledWith(12,22,'draft',expect.objectContaining({
    expectedVersion:1,actions:[
      {type:'timeline',routeId:22,ref:'h101',field:'visit-start',value:870},
      {type:'timeline',routeId:22,ref:'h101',field:'visit-duration',value:30},
    ]})));
  await waitFor(()=>expect(elasticSmartAdd.preview).toHaveBeenCalledWith(12,22,'draft',
    expect.objectContaining({version:2,stateHash:'timed-hash'}),expect.any(AbortSignal)),{timeout:10000});
  expect(commit).not.toHaveBeenCalled();
},15000);
