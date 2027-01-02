import { TimelineClockEditor } from './TimelineClockEditor';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Timeline } from './SmartPlan';
import { ElasticExactReview } from './ElasticExactReview';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { ElasticPreviewDay } from '@/services/elasticSmartAddContract';

const day: ElasticPreviewDay = {routeId:22,day:1,start:480,arrival:660,target:700,cutoff:720,
  timelineEditable:true,pickup:'Hotel',destination:'Hotel',waiting:10,roadKm:8,roadMinutes:40,previousKm:null,previousMinutes:null,
  stops:[
    {id:10,venueId:10,ref:'h10',editableVisit:true,kind:'visit',name:'Museum',start:510,end:570,departPrevious:480,arrive:500,km:3,roadMinutes:20},
    {id:11,venueId:11,ref:'h11',editableVisit:false,kind:'visit',name:'Booked temple',start:580,end:640,departPrevious:570,arrive:580,km:2,roadMinutes:10},
    {id:null,ref:'end',kind:'end',name:'Hotel',start:660,end:660,departPrevious:640,arrive:660,km:3,roadMinutes:10,bufferedDriveMinutes:20},
  ]};
it('puts one clock in the time column for an eligible new visit, supports both times and preserves ghost/locked rows',()=>{
  const check=vi.fn();
  render(<Timeline day={day} onTimingActions={check} newlyAddedIds={[10]} removals={[
    {venueId:99,rowId:90,routeId:22,name:'Removed beach',source:'manual',reason:'replacement',oldStart:500,oldEnd:510}
  ]}/>);
  const row=screen.getByText('Museum',{exact:true}).closest('li')!;
  const button=within(row).getByRole('button',{name:'Change time for Museum'});
  expect(row.querySelector('time')).toContainElement(button);
  expect(button).toHaveTextContent('08:30–09:30');
  expect(screen.queryByRole('button',{name:'Change time for Booked temple'})).toBeNull();
  expect(screen.queryByRole('button',{name:'Change time for Removed beach'})).toBeNull();
  fireEvent.click(button);
  const form=within(screen.getByRole('form',{name:'Timing for Museum'}));
  fireEvent.change(form.getByLabelText('Start time'),{target:{value:'08:40'}});
  fireEvent.change(form.getByLabelText('End time'),{target:{value:'09:10'}});
  fireEvent.click(form.getByRole('button',{name:'Check revised time'}));
  expect(check).toHaveBeenCalledExactlyOnceWith([
    {type:'timeline',routeId:22,ref:'h10',field:'visit-start',value:520},
    {type:'timeline',routeId:22,ref:'h10',field:'visit-duration',value:30},
  ]);
  expect(screen.queryByRole('form',{name:'Timing for Museum'})).toBeNull();
});
it('preserves measured travel time when changing transfer start and arrival, without allowing a shorter journey',()=>{
  const check=vi.fn();
  render(<Timeline day={day} onTimingActions={check}/>);
  fireEvent.click(screen.getByRole('button',{name:'Change time for Transfer to Museum'}));
  const form=within(screen.getByRole('form',{name:'Timing for Transfer to Museum'}));
  fireEvent.change(form.getByLabelText('Start time'),{target:{value:'08:05'}});
  fireEvent.click(form.getByRole('button',{name:'Check revised time'}));
  expect(form.getByRole('alert')).toHaveTextContent('cannot be shorter');
  expect(check).not.toHaveBeenCalled();
  fireEvent.change(form.getByLabelText('Arrival time'),{target:{value:'08:30'}});
  fireEvent.click(form.getByRole('button',{name:'Check revised time'}));
  expect(check).toHaveBeenCalledExactlyOnceWith([
    {type:'timeline',routeId:22,ref:'h10',field:'drive-start',value:485},
    {type:'timeline',routeId:22,ref:'h10',field:'drive-buffer',value:5},
  ]);
});
it('keeps protected or unverified timeline rows read only and permits closing an editor without a mutation',()=>{
  const check=vi.fn();
  const view=render(<Timeline day={{...day,timelineEditable:false}} onTimingActions={check}/>);
  expect(screen.queryByRole('button',{name:/Change time for/})).toBeNull();
  view.rerender(<Timeline day={day} onTimingActions={check}/>);
  fireEvent.click(screen.getByRole('button',{name:'Change time for Waiting before Museum'}));
  const form=within(screen.getByRole('form',{name:'Timing for Waiting before Museum'}));
  expect(form.getByLabelText('Waiting duration (minutes)')).toHaveValue(10);
  fireEvent.click(form.getByRole('button',{name:'Cancel'}));
  expect(check).not.toHaveBeenCalled();
});
it('offers the same clock in exact review but never on an expired review',()=>{
  const check=vi.fn(), confirm=vi.fn();
  const review = {reviewId:'r',optionId:'o',previewId:'p',version:1,stateHash:'hash',fingerprint:'fp',
    expiresAt:new Date(Date.now()+60000).toISOString(),required:[],days:[day]};
  const renderReview=(expired:boolean)=><Dialog open><DialogContent><ElasticExactReview key={String(expired)}
    confirm={confirm} dismiss={vi.fn()} busy={false} review={{...review,expiresAt:expired ? '2000-01-01T00:00:00Z' : review.expiresAt}} onTimelineActions={check}/></DialogContent></Dialog>;
  const view=render(renderReview(false));
  fireEvent.click(screen.getByRole('button',{name:'Change time for Museum'}));
  const form=within(screen.getByRole('form',{name:'Timing for Museum'}));
  fireEvent.change(form.getByLabelText('End time'),{target:{value:'09:00'}});
  fireEvent.click(form.getByRole('button',{name:'Check revised time'}));
  expect(check).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
  view.rerender(renderReview(true));
  expect(screen.queryByRole('button',{name:'Change time for Museum'})).toBeNull();
});


it('resets unsaved clock inputs when route or verified timing changes', () => {
  const check = vi.fn(), close = vi.fn();
  const props = { routeId: 22, name: 'Museum', requests: [{ ref: 'h10', field: 'visit-start' as const, value: 510 }], onCheck: check, close };
  const view = render(<TimelineClockEditor {...props} />);
  fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '08:45' } });
  view.rerender(<TimelineClockEditor {...props} routeId={23} />);
  expect(screen.getByLabelText('Start time')).toHaveValue('08:30');
  fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '08:45' } });
  view.rerender(<TimelineClockEditor {...props} routeId={23} requests={[{ ...props.requests[0], value: 540 }]} />);
  expect(screen.getByLabelText('Start time')).toHaveValue('09:00');
  expect(screen.getByRole('button', { name: 'Check revised time' })).toBeDisabled();
  expect(check).not.toHaveBeenCalled();
});
