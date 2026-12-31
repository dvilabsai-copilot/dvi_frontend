import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Timeline, SavedTimeline } from './SmartPlan';
import type { ElasticPreviewDay, ElasticRemoval, ElasticDraft, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';

import { MemoryRouter } from 'react-router-dom';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { ElasticSmartAddPanel } from './ElasticSmartAddPanel';

vi.mock('@/services/elasticSmartAdd', () => ({elasticSmartAdd:{open:vi.fn(),preview:vi.fn(),review:vi.fn(),events:vi.fn()}}));

const day: ElasticPreviewDay = {
  day: 1, routeId: 22, start: 480, arrival: 780, target: 800, cutoff: 820,
  pickup:'Hotel', destination:'Hotel', roadKm: 5, roadMinutes: 40, previousKm: 4, previousMinutes: 35, waiting:0,
  lunch:{start:720,end:765}, stops:[
    { id:1, kind:'visit', name:'Saved museum', start:500,end:540,departPrevious:480,arrive:500,km:2 },
    { id:2, venueId:20, ref:'request:20', editableVisit:true, kind:'visit', name:'New garden', start:555,end:615,departPrevious:540,arrive:555,km:2 },
    { id:null, kind:'end', name:'Hotel', start:780,end:780,departPrevious:765,arrive:780,km:1 },
  ],
};
const removals: ElasticRemoval[] = [
  {routeId:22,rowId:70,venueId:7,source:'manual',name:'Saved beach',reason:'Room for new garden',oldStart:615,oldEnd:660},
  {routeId:23,rowId:71,venueId:8,source:'auto',name:'Other day beach',reason:'Other day',oldStart:615,oldEnd:660},
];
it('shows exact durations, transfers, lunch, green additions and day-specific red removal in a single rail', () => {
  const remove=vi.fn();
  render(<Timeline day={day} newlyAddedIds={[20]} removals={removals} removableIds={[20]} onRemoveRequest={remove}/>);
  const rail=within(screen.getByRole('list',{name:'Proposed timeline for Day 1'}));
  expect(screen.getByText('Activity / Place')).toBeVisible();
  const inserted=rail.getByText('New garden').closest('li')!;
  expect(inserted).toHaveAttribute('data-change','new');
  expect(inserted).toHaveTextContent('09:15–10:15');
  expect(inserted).toHaveTextContent('1 h');
  const removed=rail.getByText('Saved beach').closest('li')!;
  expect(removed).toHaveAttribute('data-change','removed');
  expect(removed).toHaveTextContent('10:15–11:00');
  expect(removed).toHaveTextContent('45 min');
  expect(removed).toHaveTextContent('To be removed');
  expect(rail.queryByText('Other day beach')).toBeNull();
  expect(inserted.compareDocumentPosition(removed)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(rail.getAllByText(/Transfer \(/)).toHaveLength(3);
  expect(rail.getByText('Lunch break')).toBeVisible();
  fireEvent.click(rail.getByRole('button',{name:'Remove new request New garden'}));
  expect(remove).toHaveBeenCalledExactlyOnceWith(20);
  expect(rail.queryByRole('button',{name:/Saved museum|Saved beach/})).toBeNull();
});
it('never invents original removal timing, and stale or non-request rows have no removal action', () => {
  const remove=vi.fn();
  render(<Timeline day={day} newlyAddedIds={[20]} removals={[{...removals[0],oldStart:undefined,oldEnd:undefined}]} onRemoveRequest={remove}/>);
  expect(screen.getByText('Saved beach').closest('li')).toHaveTextContent('Not recorded');
  expect(screen.queryByRole('button',{name:/Remove new request/})).toBeNull();
});
it('preserves editable visit timing and protects the original edit field and value', () => {
  const edit=vi.fn();
  render(<Timeline day={day} onTimelineEdit={edit}/>);
  fireEvent.click(screen.getByRole('button',{name:'Edit end of New garden'}));
  expect(edit).toHaveBeenCalledWith(expect.objectContaining({ref:'request:20',field:'visit-duration',offset:555,value:615}));
});
it('renders saved day with the same columns without claiming additions or removals',()=>{
  render(<SavedTimeline day={{day:2,routeId:23,date:'2027-01-04',start:480,arrival:540,pickup:'Hotel',destination:'Hotel',margin:20,target:600,deadline:620,warnings:[],spareMinutes:60,protectedBy:[],controls:[],timeline:[{kind:'Drive',name:'Saved transfer',start:480,end:510,km:5,road:30},{kind:'Visit',name:'Saved venue',start:510,end:540,km:null,road:null}]}}/>);
  expect(screen.getByText('Saved transfer').closest('li')).toHaveTextContent('30 min');
  expect(screen.getByText('Saved venue')).toBeVisible();
  expect(screen.queryByText('New')).toBeNull();
  expect(screen.queryByText('To be removed')).toBeNull();
});

it('uses saved visit timing only if the matching original row is unique', () => {
  const savedDay = {day:1,routeId:22,date:'2027-01-04',start:480,arrival:700,pickup:'Hotel',destination:'Hotel',margin:20,target:700,deadline:720,warnings:[],spareMinutes:0,protectedBy:[],controls:[],timeline:[{kind:'Visit',name:'Saved beach',hotspotId:7,start:630,end:675,km:null,road:null}]};
  render(<Timeline day={day} removals={[{...removals[0],oldStart:undefined,oldEnd:undefined}]} savedDay={savedDay}/>);
  expect(screen.getByText('Saved beach').closest('li')).toHaveTextContent('10:30–11:15');
});


it('removing a green request from the real review workspace updates the draft and rechecks rather than saving', async () => {
  sessionStorage.clear();
  const draft: ElasticDraft = {id:'draft',version:1,stateHash:'original',requests:[{venueId:20,sequence:1}],preference:'neutral',declined:[]};
  const expiresAt = new Date(Date.now()+120000).toISOString();
  const savedDay = {day:1,routeId:22,date:'2027-01-04',start:480,arrival:780,pickup:'Hotel',destination:'Hotel',margin:20,target:800,deadline:820,warnings:[],spareMinutes:20,protectedBy:[],controls:[],timeline:[]};
  const option: ElasticPreviewResponse['options'][number]={optionId:'option',status:'needs_consent',included:[20],omitted:[],removed:[removals[0]],moves:[],timeChanges:[],evidenceCodes:[],days:[day]};
  vi.mocked(elasticSmartAdd.open).mockResolvedValue({version:3,draft,mode:'day',beforeDays:[savedDay],counts:{remaining:1,selectable:1,requested:1},catalogue:[],requestedVenues:[{id:20,name:'New garden'}],warnings:[],paging:{total:1,offset:0,limit:25},selectionLimit:5,expiresAt});
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (_plan,_route,_id,input)=>({
    draftId:'draft',version:input.version,stateHash:input.stateHash,mode:input.mode,previewId:'preview-'+input.version,
    source:'rules',coverage:'complete',requestedIds:input.version===1?[20]:[],options:input.version===1?[option]:[],
    recommendedOptionId:input.version===1?'option':null,expiresAt,reasons:[],checks:{states:1,evaluated:1,cached:0},
  }));
  vi.mocked(elasticSmartAdd.review).mockImplementation(async (_plan,_route,optionId,input)=>({
    ...input,optionId,reviewId:'review',fingerprint:'fingerprint',required:[{type:'REMOVE',rowId:70}],days:[day],expiresAt,
  }));
  vi.mocked(elasticSmartAdd.events).mockResolvedValue({...draft,version:2,stateHash:'changed',requests:[]});
  const commitElastic=vi.fn();
  render(<MemoryRouter><Dialog open><DialogContent><ElasticSmartAddPanel plan={12} route={22} day={1} initialWorkspace close={vi.fn()}
    workflow={{plan:12,busy:false,undo:undefined,commit:vi.fn(),commitElastic,itineraryDays:[savedDay]}}/></DialogContent></Dialog></MemoryRouter>);
  const reviewPanel=within(await screen.findByRole('region',{name:'Exact route review'},{timeout:10000}));
  const button=await reviewPanel.findByRole('button',{name:'Remove new request New garden'},{timeout:10000});
  expect(within(screen.getByRole('list',{name:'Proposed timeline for Day 1'})).getByText('To be removed')).toBeVisible();
  fireEvent.click(button);
  await waitFor(()=>expect(elasticSmartAdd.events).toHaveBeenCalledWith(12,22,'draft',expect.objectContaining({expectedVersion:1,actions:[{type:'remove',venueId:20}]})));
  await waitFor(()=>expect(elasticSmartAdd.preview).toHaveBeenCalledWith(12,22,'draft',expect.objectContaining({version:2,stateHash:'changed'}),expect.any(AbortSignal)));
  expect(commitElastic).not.toHaveBeenCalled();
  expect(screen.queryByRole('button',{name:'Remove new request New garden'})).toBeNull();
});
