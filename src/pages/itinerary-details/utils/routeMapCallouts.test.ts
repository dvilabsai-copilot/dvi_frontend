import { describe,it,expect } from 'vitest';
import { layoutRouteCallouts,sameNamedMapEndpoint,wrapMapName,mapDirectionPoint } from './routeMapCallouts';
describe('named route map',()=>{
  it('never overlaps cards even for many clustered, long names',()=>{
    for(const n of [1,2,6,8,16,30]){
      const input=Array.from({length:n},(_,index)=>({index,name:'Long Museum and Historical View Point '+index,time:'09:00–10:00',detail:'Drive · 13 km',pin:{x:250,y:150,pin:{x:250,y:150}}}));
      const output=layoutRouteCallouts(input);
      expect(output.cards).toHaveLength(n);
      for(const side of [0,1]){
        const cards=output.cards.filter(x=>x.side===side);
        cards.forEach((c,i)=>{
          expect(c.y).toBeGreaterThanOrEqual(12);
          expect(c.y+c.height).toBeLessThanOrEqual(output.height-12);
          if(i)expect(c.y).toBeGreaterThanOrEqual(cards[i-1].y+cards[i-1].height+9);
        });
      }
      expect(input.every(x=>x.pin.pin.x===250)).toBe(true);
    }
  });
  it('merges actual matching endpoints only',()=>{
    const a={kind:'start',name:'Munnar',point:{lat:10,lon:77}};
    expect(sameNamedMapEndpoint([a,{...a,kind:'end'}])).toBe(true);
    expect(sameNamedMapEndpoint([a,{...a,kind:'end',name:'Other hotel'}])).toBe(false);
    expect(sameNamedMapEndpoint([a,{...a,kind:'end',point:{lat:10.01,lon:77}}])).toBe(false);
  });
  it('wraps long names and preserves actual path direction',()=>{
    expect(wrapMapName('Mysore Sand Sculpture Sand Museum').join(' ')).toBe('Mysore Sand Sculpture Sand Museum');
    expect(mapDirectionPoint([{x:0,y:0},{x:100,y:0}],.5)).toEqual({x:50,y:0,angle:0});
  });
});
