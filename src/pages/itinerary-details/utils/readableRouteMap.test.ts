import {describe,it,expect} from 'vitest';
import {sameRouteEndpoint,separateRoadLane,routeDirectionPoint} from './readableRouteMap';
describe('readable route map',()=>{
  it('combines only the same actual start and end',()=>{
    const p={lat:12.3,lon:76.6};
    expect(sameRouteEndpoint([{kind:'start',point:p},{kind:'end',point:{...p}}])).toBe(true);
    expect(sameRouteEndpoint([{kind:'start',point:p},{kind:'end',point:{lat:12.301,lon:76.6}}])).toBe(false);
  });
  it('keeps exact endpoints and separates reverse legs without mutation',()=>{
    const input=[{x:0,y:0},{x:40,y:0}];
    const a=separateRoadLane(input),b=separateRoadLane([...input].reverse());
    expect(a[0]).toEqual(input[0]);expect(a.at(-1)).toEqual(input[1]);
    expect(a.some(p=>p.y>1)).toBe(true);expect(b.some(p=>p.y< -1)).toBe(true);
    expect(input).toEqual([{x:0,y:0},{x:40,y:0}]);
  });
  it('uses arc length rather than vertex count for arrows',()=>{
    const p=routeDirectionPoint([{x:0,y:0},{x:90,y:0},{x:100,y:0}],.5);
    expect(p).toEqual({x:50,y:0,angle:0});
    expect(routeDirectionPoint([{x:0,y:0},{x:0,y:0}],.5)).toBeNull();
  });
});
