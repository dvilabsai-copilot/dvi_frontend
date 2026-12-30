type XY = { x: number; y: number };
type Pin = { x: number; y: number; pin: XY };
type Label = { index: number; name: string; time: string; detail: string; pin: Pin };
export function wrapMapName(name: string, width = 24): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of name.trim().split(/\s+/)) {
    const chunks = word.match(new RegExp('.{1,' + width + '}', 'gu')) ?? [];
    for (const chunk of chunks) {
      if (line && (line + ' ' + chunk).length > width) { lines.push(line); line = ''; }
      line = line ? line + ' ' + chunk : chunk;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['Unnamed stop'];
}
export function layoutRouteCallouts(labels: Label[]) {
  const width = 940, cardWidth = 192, gap = 9, margin = 12;
  const sorted = [...labels].sort((a,b) => a.pin.pin.x-b.pin.pin.x || a.index-b.index);
  const groups = [sorted.slice(0,Math.ceil(sorted.length/2)),sorted.slice(Math.ceil(sorted.length/2))].map(group =>
    group.sort((a,b)=>a.pin.pin.y-b.pin.pin.y || a.index-b.index).map(label => {
      const lines = wrapMapName(label.name);
      return {...label,lines,height: 46 + lines.length*14 + (label.detail ? 14 : 0)};
    }));
  const totals = groups.map(group => group.reduce((n,item)=>n+item.height+gap,0)-gap);
  const height = Math.max(330, ...totals.map(n=>n+2*margin));
  const plotX = 210, plotY = (height-300)/2;
  const cards = groups.flatMap((group,side)=>{
    let nextY = margin;
    return group.map((item,i)=>{
      const remaining = group.slice(i+1).reduce((n,other)=>n+other.height+gap,0);
      const maxY = height-margin-item.height-remaining;
      const y = Math.max(nextY,Math.min(maxY,plotY+item.pin.pin.y-item.height/2));
      nextY = y+item.height+gap;
      return {...item,side,x:side?width-margin-cardWidth:margin,y,width:cardWidth};
    });
  });
  return {width,height,plotX,plotY,cards};
}
export function sameNamedMapEndpoint(stops: readonly {kind:string;point:{lat:number;lon:number}|null;name:string}[]) {
  const first=stops[0],last=stops[stops.length-1];
  if (!first?.point||!last?.point||first.kind!=='start'||last.kind!=='end'||first.name.trim().toLowerCase()!==last.name.trim().toLowerCase()) return false;
  const a=first.point,b=last.point;
  const dx=(((b.lon-a.lon+540)%360)-180)*111320*Math.cos(a.lat*Math.PI/180),dy=(b.lat-a.lat)*111320;
  return Number.isFinite(dx)&&Number.isFinite(dy)&&Math.hypot(dx,dy)<=10;
}
export function mapDirectionPoint(path:readonly XY[], fraction:number) {
  const lengths=path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.y-path[i].y));
  const total=lengths.reduce((a,b)=>a+b,0);
  if(total<8)return null;
  let remaining=total*fraction;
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
