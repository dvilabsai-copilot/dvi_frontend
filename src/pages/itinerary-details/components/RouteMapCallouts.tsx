import type { MapStop, RoadShape } from './ProposedRouteMap';
import { layoutRouteCallouts, mapDirectionPoint } from '../utils/routeMapCallouts';

type XY = { x: number; y: number };
type Pin = XY & { pin: XY };
export function RouteMapCallouts({stops,roads,points,legs,labels,colors,time,sharedEndpoint,highlighted,accent,figureId,onStopSelect}: {
  stops: MapStop[]; roads?: (RoadShape|null)[]|null; points: (Pin|null)[]; legs: (XY[]|undefined)[];
  labels: string[]; colors: string[]; time: (n:number|null)=>string; sharedEndpoint:boolean;
  highlighted:(stop:MapStop)=>boolean; accent:string; figureId:string; onStopSelect?:(stop:MapStop)=>void;
}) {
  const color = (i:number) => stops[i].kind==='start'?'#047857':stops[i].kind==='end'?'#b91c1c':highlighted(stops[i])?accent:'#403773';
  const badge = (i:number) => sharedEndpoint && i===0?'S/E':labels[i];
  const items = points.flatMap((pin,i)=>{
    if(!pin)return [];
    const stop=stops[i], shared=sharedEndpoint&&i===0;
    const arrival = stop.incoming?.km;
    const timeLabel = shared ? 'Start '+time(stop.start)+' · End '+time(stops[stops.length-1].start) :
      time(stop.start)+(stop.end!==stop.start?'–'+time(stop.end):'');
    const detail=shared ? (stops[stops.length-1].incoming?.km!=null?'Return · '+stops[stops.length-1].incoming!.km+' km':'') :
      arrival!=null?'Drive · '+arrival+' km':'';
    const name=(shared?'Start / End · ':stop.kind==='start'?'Start · ':stop.kind==='end'?'End · ':'')+stop.name;
    return [{index:i,name,time:timeLabel,detail,pin}];
  });
  const {width,height,plotX,plotY,cards}=layoutRouteCallouts(items);
  const gridId=figureId+'-named-grid';
  return <svg viewBox={'0 0 '+width+' '+height} className="block w-full h-auto rounded-t-lg bg-white"
    role={onStopSelect?'group':'img'} aria-label="Route diagram with named stops, visit times and driving distances">
    <defs><pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M20 0H0V20" fill="none" stroke="#e2e8f0" strokeWidth=".6"/>
    </pattern></defs>
    <rect x={plotX} y="4" width="520" height={height-8} rx="8" fill={'url(#'+gridId+')'} stroke="#e2e8f0"/>
    <text x={plotX+12} y="22" fontSize="12" fill="#475569" fontWeight="600">↑ N</text>
    {cards.map(card=>{
      const p=card.pin.pin, edge=card.side?card.x:card.x+card.width, elbow=card.side?plotX+515:plotX+5;
      return <path key={'leader-'+card.index} d={'M'+(plotX+p.x)+','+(plotY+p.y)+' L'+elbow+','+(card.y+card.height/2)+' H'+edge}
        stroke="#94a3b8" strokeWidth=".85" strokeDasharray="2 3" fill="none"/>;
    })}
    <g transform={'translate('+plotX+' '+plotY+')'}>
      {legs.map((leg,i)=>leg && leg.length>1 && <polyline key={i}
        points={leg.map(p=>p.x.toFixed(2)+','+p.y.toFixed(2)).join(' ')}
        fill="none" stroke={colors[i%colors.length]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={roads?.[i]?.estimated?'2 4':i>0?'8 4':undefined}/>)}
      {legs.map((leg,i)=>{
        const p=leg&&mapDirectionPoint(leg,i%2 ? .64 : .36);
        return p&&!points.some(pin=>pin&&Math.hypot(pin.pin.x-p.x,pin.pin.y-p.y)<16)&&<path key={'arrow-'+i}
          d="M5 0L-4 -3L-2 0L-4 3Z" fill={colors[i%colors.length]} transform={'translate('+p.x+' '+p.y+') rotate('+p.angle+')'}/>;
      })}
      {items.map(({index:i,pin:p})=><g key={i} role={onStopSelect?'button':undefined} tabIndex={onStopSelect?0:undefined}
        aria-label={onStopSelect?'Show '+stops[i].name+' in timeline':undefined}
        onClick={onStopSelect?()=>onStopSelect(stops[i]):undefined}
        onKeyDown={onStopSelect?event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onStopSelect(stops[i]);}}:undefined}
        className={onStopSelect?'cursor-pointer':undefined}>
        <title>{stops[i].name}</title>
        <line x1={p.x} y1={p.y} x2={p.pin.x} y2={p.pin.y} stroke="#64748b" strokeWidth="1"/>
        <circle cx={p.x} cy={p.y} r="2" fill="#334155"/>
        <circle cx={p.pin.x} cy={p.pin.y} r={badge(i)==='S/E'?12:10} fill={color(i)} stroke="#fff" strokeWidth="1.5"/>
        <text x={p.pin.x} y={p.pin.y+3.5} fontSize={badge(i)==='S/E'?8.5:10} fill="white" textAnchor="middle" fontWeight="700">{badge(i)}</text>
      </g>)}
    </g>
    {cards.map(card=><g key={card.index} transform={'translate('+card.x+' '+card.y+')'}>
      <title>{card.name} · {card.time}{card.detail?' · '+card.detail:''}</title>
      <rect width={card.width} height={card.height} rx="7" fill="#fff" stroke="#cbd5e1"/>
      <rect x="0" y="7" width="3" height={card.height-14} rx="1.5" fill={color(card.index)}/>
      <circle cx="17" cy="16" r="10" fill={color(card.index)}/>
      <text x="17" y="19.5" textAnchor="middle" fill="#fff" fontSize={badge(card.index)==='S/E'?8:10} fontWeight="700">{badge(card.index)}</text>
      {card.lines.map((line,j)=><text key={j} x="32" y={19+j*14} fontWeight="600" fontSize="11" fill="#172033">{line}</text>)}
      <text x="12" y={24+card.lines.length*14} fill="#334155" fontSize="10.5">{card.time}</text>
      {card.detail&&<text x="12" y={38+card.lines.length*14} fill="#475569" fontSize="10.5">{card.detail}</text>}
    </g>)}
  </svg>;
}
