import { describe, it, expect } from 'vitest';
import { guestVehicleSignature, reconcileGuestVehicleSelection as reconcile } from './guestVehicleReconciliation';
const options = [{id: '1', label:'Sedan',capacity:3},{id:'2',label:'SUV',capacity:6},{id:'3',label:'Van',capacity:12}];
const sedan = [{id:1,vehicle_details_id:77,type:'1',count:1}];
describe('explicit guest vehicle reconciliation', () => {
  it('upgrades a saved three-seat sedan for four guests', () => expect(reconcile(sedan,options,4)).toEqual([{...sedan[0],type:'2',count:1}]));
  it('keeps an adequate vehicle and never silently downgrades', () => expect(reconcile(sedan,options,2)).toBe(sedan));
  it('uses multiple vehicles when no single known eligible vehicle fits', () => expect(reconcile(sedan,options,25)).toEqual([{...sedan[0],type:'3',count:3}]));
  it('does not guess when existing capacity or eligibility is unknown', () => expect(reconcile(sedan,options.slice(1),4)).toBe(sedan));
  it('keeps a mixed fleet and adds sufficient seats', () => {
    const mixed = [...sedan,{id:2,type:'2',count:1}];
    expect(reconcile(mixed,options,10)).toEqual([mixed[0],{...mixed[1],count:2}]);
  });
  it('ignores invalid pax, empty results and incomplete selections', () => {
    expect(reconcile(sedan,[],4)).toBe(sedan);
    expect(reconcile(sedan,options,0)).toBe(sedan);
    const blank = [{id:1,type:'',count:1}]; expect(reconcile(blank,options,4)).toBe(blank);
  });
  it('detects manual edits before a delayed response', () => expect(guestVehicleSignature(sedan)).not.toBe(guestVehicleSignature([{...sedan[0],count:2}])));
});
