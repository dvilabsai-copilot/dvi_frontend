type Pixel = { x: number; y: number };
type Location = { lat: number; lon: number };
type Stop = { kind: string; point: Location | null };

// Combine only genuinely co-located start/end points, never merely nearby projected markers.
export function sameRouteEndpoint(stops: readonly Stop[]) {
  const first=stops[0], last=stops.at(-1);
  if (!first || !last || stops.length < 2 || first.kind !== 'start' || last.kind !== 'end' || !first.point || !last.point) return false;
  const {lat,lon}=first.point;
  const dy=(last.point.lat-lat)*111320;
  const dx=((last.point.lon-lon+540)%360-180)*111320*Math.cos(lat*Math.PI/180);
  return Number.isFinite(dx) && Number.isFinite(dy) && Math.hypot(dx,dy)<=10;
}

// Screen-space lanes only: geographic input and verified distances are untouched.
// Opposite directions have opposite normals, so a return leg never hides its outbound leg.
export function separateRoadLane(input: readonly Pixel[], offset=2.6): Pixel[] {
  const points=input.filter((p,i)=>i===0 || Math.hypot(p.x-input[i-1].x,p.y-input[i-1].y)>0.001);
  if(points.length<2) return points.map(p=>({...p}));
  const expanded:Pixel[]=[points[0]];
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i], length=Math.hypot(b.x-a.x,b.y-a.y);
    const count=Math.max(1,Math.ceil(length/5));
    for(let j=1;j<=count;j++) expanded.push({x:a.x+(b.x-a.x)*j/count,y:a.y+(b.y-a.y)*j/count});
  }
  const distance=[0];
  for(let i=1;i<expanded.length;i++) distance.push(distance[i-1]+Math.hypot(expanded[i].x-expanded[i-1].x,expanded[i].y-expanded[i-1].y));
  const total=distance.at(-1)!;
  return expanded.map((p,i)=>{
    if(i===0||i===expanded.length-1) return {...p};
    const a=expanded[i-1],b=expanded[i+1],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(len<0.001) return {...p};
    const shift=offset*Math.min(1,distance[i]/8,(total-distance[i])/8);
    return {x:p.x-dy/len*shift,y:p.y+dx/len*shift};
  });
}

export function routeDirectionPoint(path: readonly Pixel[], fraction: number) {
  if(path.length<2)return null;
  const lengths=path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.y-path[i].y));
  const total=lengths.reduce((a,b)=>a+b,0);
  if(total<8)return null;
  let remaining=total*Math.max(0,Math.min(1,fraction));
  for(let i=0;i<lengths.length;i++){
    const length=lengths[i];if(!length)continue;
    if(remaining<=length){
      const a=path[i],b=path[i+1],t=remaining/length;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI};
    }
    remaining-=length;
  }
  return null;
}
