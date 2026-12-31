import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDraft, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import type { StayDay } from '@/services/smartAdd';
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

it('shows an inline conflict and reviews a verified single-place replacement without saving', async () => {
  const replacement: ElasticPreviewResponse = {
    ...revised,
    options: [{
      ...revised.options[0],
      status: 'needs_consent',
      removed: [{
        routeId: 22,
        rowId: 70,
        venueId: 7,
        source: 'auto',
        name: 'Saved beach',
        reason: 'Room for Museum',
        oldStart: 870,
        oldEnd: 930,
      }],
    }],
  };

  vi.mocked(elasticSmartAdd.preview).mockImplementation(
    async (_plan, _route, _id, input) =>
      input.alternatives ? replacement : rejected(input.mode)
  );

  vi.mocked(elasticSmartAdd.review).mockImplementation(
    async (_plan, _route, optionId, proof) => ({
      ...proof,
      optionId,
      reviewId: 'review',
      fingerprint: 'fp',
      required: [{type: 'REMOVE', rowId: 70}],
      days: [day],
      expiresAt: expiresAt(),
    })
  );

  const commit = show();

  const issue = within(await screen.findByRole('region', {
    name: 'Issue for Museum',
  }, {timeout: 10000}));

  expect(issue.getByText('Museum cannot fit the current plan.')).toBeVisible();

  expect(await issue.findByText('Saved beach')).toBeVisible();

  expect(issue.getByText(/Add: Museum/)).toBeVisible();

  expect(screen.queryByRole('region', {
    name: 'Resolve hotspot conflict',
  })).toBeNull();

  expect(elasticSmartAdd.preview).toHaveBeenCalledWith(
    12, 22, 'draft',
    expect.objectContaining({
      alternatives: true,
      deeper: true,
      version: 1,
      stateHash: 'hash',
    }),
    expect.any(AbortSignal)
  );

  fireEvent.click(issue.getByRole('button', {
    name: 'Review replacement',
  }));

  await waitFor(() => expect(elasticSmartAdd.review).toHaveBeenCalledWith(
    12, 22, 'early',
    expect.objectContaining({previewId: 'revised'}),
    expect.any(AbortSignal)
  ));

  expect(commit).not.toHaveBeenCalled();
}, 15000);

it('does not offer an unverified replacement and removes only the pending request', async () => {
  const provisional: ElasticPreviewResponse = {
    ...revised,
    coverage: 'partial',
    options: [{
      ...revised.options[0],
      status: 'provisional',
      removed: [{
        routeId: 22,
        rowId: 70,
        venueId: 7,
        source: 'auto',
        name: 'Saved beach',
        reason: 'Unverified replacement',
      }],
    }],
  };

  vi.mocked(elasticSmartAdd.preview).mockImplementation(
    async (_plan, _route, _id, input) => {
      if (input.version === 2) {
        return {
          ...rejected(input.mode),
          version: 2,
          stateHash: 'removed-hash',
          requestedIds: [],
          reasons: [],
        };
      }

      return input.alternatives ? provisional : rejected(input.mode);
    }
  );

  vi.mocked(elasticSmartAdd.events).mockResolvedValue({
    ...draft,
    version: 2,
    stateHash: 'removed-hash',
    requests: [],
  });

  const commit = show();

  const issue = within(await screen.findByRole('region', {
    name: 'Issue for Museum',
  }, {timeout: 10000}));

  expect(await issue.findByText(
    /No verified single-place replacement found/
  )).toBeVisible();

  expect(issue.queryByRole('button', {
    name: 'Review replacement',
  })).toBeNull();

  fireEvent.click(issue.getByRole('button', {
    name: 'Remove request',
  }));

  await waitFor(() => expect(elasticSmartAdd.events).toHaveBeenCalledWith(
    12, 22, 'draft',
    expect.objectContaining({
      expectedVersion: 1,
      actions: [{type: 'remove', venueId: 10}],
    })
  ));

  expect(elasticSmartAdd.review).not.toHaveBeenCalled();
  expect(commit).not.toHaveBeenCalled();
}, 15000);
