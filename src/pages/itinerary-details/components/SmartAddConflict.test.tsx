import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ElasticDetourDetails, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
import type { StayVenue } from '@/services/smartAdd';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { ConflictResolution, ConflictTimeline, findResolution, laterAlternatives, openingConflict, useConflictEvidence } from './SmartAddConflict';

vi.mock('@/services/elasticSmartAdd', () => ({elasticSmartAdd: {detour: vi.fn()}}));
vi.mock('./SmartPlan', () => ({Photo: () => <span/>}));
const windows = [{start:540,end:1020,lastEntry:990}];
const details: ElasticDetourDetails = {venueId:10,routeId:22,day:3,date:'2027-01-05',name:'Museum',
  reason:'No verified route',windows,visitMinutes:60,
  insertion:{from:'Hotel',to:'Beach',km:3,minutes:10,visit:{start:1000,end:1060},conflicts:[]}};
const preview = (optionStatus: 'verified' | 'provisional' = 'verified'): ElasticPreviewResponse => ({
  draftId:'draft',version:1,stateHash:'hash',previewId:'preview',mode:'day',source:'rules',coverage:'complete',
  requestedIds:[10],recommendedOptionId:'early',expiresAt:new Date(Date.now()+60000).toISOString(),reasons:[],checks:{states:1,evaluated:1,cached:0},
  options:[{optionId:'early',status:optionStatus,included:[10],omitted:[],removed:[],moves:[],timeChanges:[],evidenceCodes:[],
    days:[{routeId:22,day:3,start:480,arrival:1000,target:1080,cutoff:1100,waiting:0,roadKm:10,roadMinutes:30,previousKm:null,previousMinutes:null,
      stops:[{id:100,venueId:10,kind:'visit',name:'Museum',start:870,end:930,departPrevious:850,arrive:870,km:2}]}]}],
});
it('shows actual attempted time, all operating hours and late entry without claiming it was saved', () => {
  render(<ConflictTimeline name="Museum" details={details} windows={[]} minutes={60} reason="Unavailable" loading={false} retry={vi.fn()}/>);
  expect(screen.getByText('16:40–17:40')).toBeVisible();
  expect(screen.getByText('16:30')).toBeVisible();
  expect(screen.getByText(/10 min after last entry/)).toBeVisible();
  expect(screen.getByText(/not part of the saved itinerary/i)).toBeVisible();
});
it('does not invent an attempted time or last entry', () => {
  render(<ConflictTimeline name="Museum" windows={[{start:540,end:1020}]} reason="Unavailable" loading={false} retry={vi.fn()}/>);
  expect(screen.getByText('Not scheduled')).toBeVisible();
  expect(screen.getByText('Not recorded')).toBeVisible();
  expect(openingConflict({start:600,end:660},windows)).toBeUndefined();
});
it('only recommends non-provisional routes retaining all requested and saved visits', () => {
  expect(findResolution([preview('provisional')],10,22,undefined,1000)).toBeUndefined();
  const p=preview();
  expect(findResolution([p],10,22,undefined,800)).toBeUndefined();
  expect(findResolution([p],10,22,23,undefined,'next')).toBeUndefined();
  expect(findResolution([p],10,22,undefined,1000)?.visit.start).toBe(870);
  p.options[0].omitted=[11];
  expect(findResolution([p],10,22,undefined,1000)).toBeUndefined();
});
it('offers only requestable later-opening alternative venues and excludes existing requests', () => {
  const venue = (id:number,end:number):StayVenue => ({id,name:'Place '+id,type:'Nature',priority:1,gallery:[],requestable:true,
    availability:[{day:3,routeId:22,date:'2027-01-05',entranceId:id,duration:45,windows:[{start:540,end}],hours:'',pin:'',code:'',reason:'',requestable:true,membership:[]}]});
  expect(laterAlternatives([venue(11,1100),venue(12,1020),venue(13,1100)],22,[13],details)).toEqual([{id:11,name:'Place 11'}]);
});
it('selection triggers the actual resolution handler only on preview; discard affects the request', () => {
  const onAdopt=vi.fn(),onNext=vi.fn(),onAlternative=vi.fn(),onSkip=vi.fn(),onSearch=vi.fn();
  const p=preview();
  render(<ConflictResolution name="Museum" reason="Too late" earlier={findResolution([p],10,22,undefined,1000)} next={undefined}
    nextDay={4} nextCheckable alternatives={[{id:11,name:'Beach'}]} disabled={false} checking={false} searchDone={false}
    onAdopt={onAdopt} onNext={onNext} onAlternative={onAlternative} onSkip={onSkip} onSearch={onSearch}/>);
  fireEvent.click(screen.getByRole('button',{name:'Preview Revised Plan'}));
  expect(onAdopt).toHaveBeenCalledWith(p,p.options[0]);
  fireEvent.click(screen.getByRole('radio',{name:/Move to Next Day/i}));
  fireEvent.click(screen.getByRole('button',{name:'Check next day'}));
  expect(onNext).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('radio',{name:/Choose an Alternative/i}));
  expect(screen.getByRole('button',{name:'Preview Revised Plan'})).toBeDisabled();
  fireEvent.change(screen.getByRole('combobox',{name:/Alternative hotspot/i}),{target:{value:'11'}});
  fireEvent.click(screen.getByRole('button',{name:'Preview Revised Plan'}));
  expect(onAlternative).toHaveBeenCalledWith(11);
  fireEvent.click(screen.getByRole('radio',{name:/Do Not Add This Place/i}));
  fireEvent.click(screen.getByRole('button',{name:'Preview Revised Plan'}));
  expect(onSkip).toHaveBeenCalledTimes(1);
});
it('ignores stale or mismatched detour evidence when the selected conflict changes', async () => {
  let finish!: (value: any) => void;
  vi.mocked(elasticSmartAdd.detour).mockImplementationOnce(() => new Promise(resolve => {finish=resolve;}));
  vi.mocked(elasticSmartAdd.detour).mockResolvedValueOnce({details:{...details,venueId:11,name:'Beach'},stops:[],roads:null,pin:null,detourRoads:null});
  function Probe({id}:{id:number}) { const evidence=useConflictEvidence(1,22,'preview',22,id); return <span>{evidence.details?.name ?? 'Checking'}</span>; }
  const view=render(<Probe id={10}/>);
  await waitFor(()=>expect(finish).toBeTypeOf('function'));
  view.rerender(<Probe id={11}/>);
  expect(await screen.findByText('Beach')).toBeVisible();
  finish({details,stops:[],roads:null,pin:null,detourRoads:null});
  await waitFor(()=>expect(screen.queryByText('Museum')).toBeNull());
});
