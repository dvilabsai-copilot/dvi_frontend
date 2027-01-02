import { CalendarDays, CheckCircle2, AlertTriangle, BedDouble, Car, ArrowRight, Clock3, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ElasticPreviewDay, ElasticPreviewResponse, NightOffer } from '@/services/elasticSmartAddContract';
import type { StayDay, StayVenue } from '@/services/smartAdd';
import type { ItineraryDay } from '../itinerary-details.types';
import { clock, roadTotal } from '../utils/smartAddTime';
import { dateLabel, duration, type Labels, type PlanOption } from '../utils/smartPlanFacts';
import { Photo } from './SmartPlan';
import { openingConflict, useConflictEvidence } from './SmartAddConflict';
import './smart-night-comparison.css';

type OriginalDate = {routeId: number; day: number; date: string; pickup: string; destination: string};
export type NightOriginal = { days?: StayDay[]; itineraryDays?: OriginalDate[]; dayDetails?: ItineraryDay[]; catalogue?: StayVenue[];
  currentCost?: string | number | null; preview?: ElasticPreviewResponse; option?: PlanOption };
export type NightApprovals = {night: boolean; schedule: boolean; admission: boolean};
export const nightDateKey = (date?: string) => date?.slice(0,10);
const formatDate = (date?: string) => dateLabel(nightDateKey(date)) ?? 'Date unavailable';
const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const cost = (value?: string | number | null) => value != null && String(value).trim() && Number.isFinite(Number(value)) ? money.format(Number(value)) : 'Not available';

export function nightRequestedIds(offer: NightOffer, requested: number[]) {
  const present = new Set(offer.days.flatMap(d => d.stops.filter(s => s.kind === 'visit').map(s => s.venueId ?? s.id)));
  return [...new Set(requested)].filter(id => present.has(id));
}

export function nightDateRows(offer: NightOffer, original?: NightOriginal) {
  const rows = offer.routePlan?.routes ?? [];
  const added = rows.find(r => r.added);
  return rows.map(row => {
    const oldDay = row.added ? undefined : added && row.day > added.day ? row.day - 1 : row.day;
    const old = original?.itineraryDays?.find(d => d.day === oldDay) ?? original?.days?.find(d => d.day === oldDay);
    const revised = offer.days.find(d => nightDateKey(d.date) === nightDateKey(row.date));
    return {...row, oldDay, oldDate: old?.date, revised};
  });
}

const visitsMinutes = (day?: ElasticPreviewDay) => day ? day.visitMinutes ?? day.stops.filter(s=>s.kind==='visit').reduce((n,s)=>n+Math.max(0,s.end-s.start),0) : null;
const savedMinutes = (day?: StayDay) => day ? day.timeline.filter(s=>s.kind==='Visit').reduce((n,s)=>n+Math.max(0,s.end-s.start),0) : null;
function originalVisitMinutes(day?:ItineraryDay) {
  if(!day?.segments?.length)return null;
  const times=day.segments.flatMap(s=>{
    if(s.type!=='attraction')return [];
    const parts=s.visitTime?.split(/\s*[-–]\s*/);
    if(parts?.length!==2)return [null];
    const mins=(value:string)=>{
      const m=value.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
      if(!m)return null;
      let h=Number(m[1]);const n=Number(m[2]);
      if(n>59||h>23||(m[3]&&(h<1||h>12)))return null;
      if(m[3])h=h%12+(m[3].toUpperCase()==='PM'?12:0);
      return h*60+n;
    };
    const start=mins(parts[0]),end=mins(parts[1]);
    return [start!=null&&end!=null&&end>=start?end-start:null];
  });
  return times.some(t=>t==null)?null:times.reduce<number>((sum,t)=>sum+(t??0),0);
}
function originalDistance(day?:ItineraryDay) {
  const match=day?.distance?.trim().match(/^(\d+(?:\.\d+)?)\s*km$/i);
  return match?Number(match[1]):null;
}
function OriginalSavedTimeline({day}:{day:StayDay}) {
  const rows=[{name:'Start · '+day.pickup,kind:'Start',start:day.start,end:day.start,km:null},...day.timeline,
    ...(day.arrival!=null?[{name:'End · '+day.destination,kind:'End',start:day.arrival,end:day.arrival,km:null}]:[])];
  return <><table className="sn-timeline"><thead><tr><th>Time</th><th>Activity / Place</th><th>Dur.</th></tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}><td>{clock(r.start)}{r.end>r.start&&'–'+clock(r.end)}</td><td>{r.kind==='Drive'&&<Car size={12}/>}
      {r.name}{r.km!=null&&<small>{distanceText(r.km)}</small>}</td><td>{r.end>r.start?duration(r.end-r.start):'—'}</td></tr>)}</tbody></table>
    {day.warnings.map((w,i)=><p key={i} className="sn-warning">{w}</p>)}</>;
}
function OriginalDetailsTimeline({day}:{day:ItineraryDay}) {
  return <table className="sn-timeline"><thead><tr><th>Time</th><th>Activity / Place</th><th>Duration</th></tr></thead>
    <tbody>{day.segments.map((s,i)=>{
      if(s.type==='hotspot')return null;
      const values=s.type==='start'?[s.timeRange,s.title,'—']:
        s.type==='travel'?[s.timeRange,s.from+' → '+s.to,s.duration]:
        s.type==='break'?[s.timeRange,s.location,s.duration]:
        s.type==='attraction'?[s.visitTime,s.name,s.duration]:
        s.type==='checkin'?[s.time??'—',s.hotelName,'—']:[s.time,s.title??'End','—'];
      return <tr key={i}>{values.map((v,j)=><td key={j}>{v}</td>)}</tr>;
    })}</tbody></table>;
}
const timeText = (minutes: number | null) => minutes == null ? '—' : duration(minutes);
const distanceText = (km: number | null) => km == null ? '—' : km.toFixed(2)+' km';

function Attempt({ plan, route, id, preview, reason, dayRoute, name }: {
  plan: number; route: number; id: number; preview?: ElasticPreviewResponse; reason: string; dayRoute: number; name: string;
}) {
  const evidenceRoute = preview?.detourDays?.find(d=>d.venueId===id)?.routes.find(d=>d.routeId===dayRoute)?.routeId;
  const {details,loading,error,retry} = useConflictEvidence(plan,route,preview?.previewId,evidenceRoute,id);
  const visit = details?.insertion?.visit;
  return <div className="sn-attempt">
    <strong>{name}</strong>
    <span>{visit ? clock(visit.start)+'–'+clock(visit.end) : 'Not scheduled'}</span>
    <p>{openingConflict(visit,details?.windows ?? []) ?? details?.reason ?? reason}</p>
    {loading && <small>Checking measured timing…</small>}
    {error && <Button variant="link" size="sm" onClick={retry}>Retry timing evidence</Button>}
  </div>;
}

type TimelineRow = {start:number; end:number; name:string; kind:'visit'|'drive'|'other'; id?:number; venueId?:number};
function NightRouteTimeline({day,offer,included,catalogue,checked}: {day:ElasticPreviewDay;offer:NightOffer;included:number[];
  catalogue?:StayVenue[];checked:boolean}) {
  const rows:TimelineRow[]=[{start:day.start,end:day.start,name:'Start · '+(day.pickup??'Pickup'),kind:'other'}];
  function gap(start:number,end:number) {
    if(end<=start)return;
    const lunch=day.lunch;
    if(lunch && lunch.start>=start && lunch.end<=end){
      if(lunch.start>start)rows.push({start,end:lunch.start,name:'Waiting',kind:'other'});
      rows.push({start:lunch.start,end:lunch.end,name:'Lunch break',kind:'other'});
      if(end>lunch.end)rows.push({start:lunch.end,end,name:'Waiting',kind:'other'});
    }else rows.push({start,end,name:'Waiting',kind:'other'});
  }
  day.stops.forEach((stop,index)=>{
    gap(day.stops[index-1]?.end??day.start,stop.departPrevious);
    if(stop.arrive>stop.departPrevious)rows.push({start:stop.departPrevious,end:stop.arrive,
      name:'Transfer ('+stop.km.toFixed(2)+' km)',kind:'drive'});
    gap(stop.arrive,stop.start);
    rows.push({start:stop.start,end:stop.end,name:(stop.kind==='end'?'End · ':'')+stop.name,
      kind:stop.kind==='visit'?'visit':'other',id:stop.id??undefined,venueId:stop.venueId});
  });
  return <table className="sn-timeline"><thead><tr><th>Time</th><th>Activity / Place</th><th>Dur.</th><th>Hours Check</th></tr></thead><tbody>
    {rows.map((row,i)=>{
      const id=row.venueId??row.id;
      const added=row.kind==='visit'&&id!=null&&included.includes(id);
      const admission=offer.pendingAdmissions?.some(a=>nightDateKey(a.date)===nightDateKey(day.date)&&(a.id===row.id||a.id===id));
      const slot=catalogue?.find(v=>v.id===id)?.availability.find(a=>nightDateKey(a.date)===nightDateKey(day.date));
      const window=slot?.windows.find(w=>row.start>=w.start&&row.start<=(w.lastEntry??w.end)&&row.end<=w.end);
      return <tr key={i} data-new={added}><td>{clock(row.start)}{row.end>row.start&&'–'+clock(row.end)}</td>
        <td>{row.kind==='drive'&&<Car size={12}/>}{row.name}{added&&<small className="sn-green-text">Newly added</small>}</td>
        <td>{row.end>row.start?duration(row.end-row.start):'—'}</td>
        <td>{row.kind==='visit' ? admission ? <small className="sn-warning">Admission pending</small> : checked ?
          <><small className="sn-green-text">Timing checked</small>{window&&<small>{clock(window.start)}–{clock(window.end)}{window.lastEntry!=null&&' · Last entry '+clock(window.lastEntry)}</small>}</> :
          <small>Saved visit</small> : '—'}</td>
      </tr>;
    })}
  </tbody></table>;
}

export function NightComparison({ plan, route, offer, original, labels, requested, dayIndex, setDayIndex,
  approvals, setApprovals, expired, applyBlocked, busy, onMap, showMap, mapContent }: {
  plan: number; route: number; offer: NightOffer; original?: NightOriginal; labels: Labels; requested: number[];
  dayIndex: number; setDayIndex: (index:number)=>void; approvals: NightApprovals; setApprovals: (next:NightApprovals)=>void;
  expired: boolean; applyBlocked: boolean; busy: boolean; onMap: ()=>void; showMap: boolean; mapContent?: React.ReactNode;
}) {
  const included = nightRequestedIds(offer,requested);
  const allIncluded = included.length === new Set(requested).size;
  const rows = nightDateRows(offer,original);
  const added = rows.find(r=>r.added);
  const sourceRow = rows.find(r=>r.day === (added?.day ?? 0)-1);
  const selected = offer.days[dayIndex];
  const selectedRow = rows.find(r=>nightDateKey(r.date)===nightDateKey(selected?.date));
  const group = selectedRow?.added || selectedRow?.day===sourceRow?.day;
  const originalRow = group ? sourceRow : selectedRow;
  const saved = original?.days?.find(d=>d.day===originalRow?.oldDay) ?? (!originalRow ? original?.days?.find(d=>d.routeId===route) : undefined);
  const revisedGroup = group ? [sourceRow?.revised,added?.revised].filter((d): d is ElasticPreviewDay=>!!d) : selected ? [selected] : [];
  const originalDetail = original?.dayDetails?.find(d=>d.dayNumber===originalRow?.oldDay);
  const sourceBefore = original?.days?.find(d=>d.day===sourceRow?.oldDay);
  const sourceDetail = original?.dayDetails?.find(d=>d.dayNumber===sourceRow?.oldDay);
  const sourceAfter = sourceRow?.revised;
  const omitted = requested.filter(id=>!original?.option?.included.includes(id) && (original?.option?.omitted.includes(id) || original?.preview?.reasons.some(r=>r.venueId===id)));
  const currentFits = original?.option && original.option.status !== 'provisional' && requested.every(id=>original.option!.included.includes(id));
  const name = (id:number) => labels.names[id] ?? offer.days.flatMap(d=>d.stops).find(s=>(s.venueId??s.id)===id)?.name ?? 'Place #'+id;
  const city = added?.to ?? 'overnight destination';
  const currentNights = Math.max(0,offer.nights-1);
  const newDays = rows.length || offer.nights+1;
  let cityNights = 0;
  for (const row of rows.slice(0,-1).reverse()) {
    if (row.to.trim().toLowerCase() !== city.trim().toLowerCase()) break;
    cityNights++;
  }
  // Compare the same original/revised days, not an incomplete trip distance.
  const beforeRoad = (sourceBefore ? roadTotal(sourceBefore,'km') : null) ?? originalDistance(sourceDetail);
  const revisedRoad = sourceAfter && added?.revised ? sourceAfter.roadKm+added.revised.roadKm : null;
  const pending = !!offer.pendingAdmissions?.length;
  const canApprove = !expired && !applyBlocked && !busy && !!offer.routePlan && allIncluded;
  const summary = [
    ['Total Nights',currentNights+'N',offer.nights+'N (+1)'],
    ['Total Days',(newDays-1)+'D',newDays+'D (+1)'],
    [sourceRow ? 'Day '+sourceRow.day+' visit time' : 'Existing day visit time',timeText(savedMinutes(sourceBefore) ?? originalVisitMinutes(sourceDetail)),timeText(visitsMinutes(sourceAfter))],
    [added ? 'Day '+added.day+' visit time' : 'Added day visit time','—',timeText(visitsMinutes(added?.revised))],
    ['Affected-day road distance',distanceText(beforeRoad),distanceText(revisedRoad)],
    ['Requested places', currentFits ? 'All can fit' : omitted.length ? omitted.length+' not included' : 'Not verified', included.length+'/'+new Set(requested).size+' included'],
  ];
  return <div className="sn-review">
    <div className="sn-option-banner"><span><CalendarDays size={19}/> Option Selected: Add One Night in {city}</span>
      <strong className={canApprove ? 'sn-ok' : 'sn-warning'}>{canApprove ? <CheckCircle2 size={17}/> : <AlertTriangle size={17}/>}
        {expired ? 'Preview expired' : !offer.routePlan ? 'Full route plan unavailable' : applyBlocked ? 'Hotel route check failed' : !allIncluded ? 'Some requested places are missing' :
          pending ? 'Routes verified · Admission pending' : 'Routes verified · '+included.length+' requested places included'}</strong></div>
    <div className="sn-columns">
      <aside className="sn-panel sn-requests" aria-label="Update request">
        <h3>Update Request</h3><p>{requested.length} places requested</p>
        {requested.map(id=>{
          const venue=original?.catalogue?.find(v=>v.id===id);
          const slot=venue?.availability.find(a=>a.routeId===route);
          return <div className="sn-request" key={id}><Photo image={labels.photos[id] ?? venue?.gallery[0]}/><div>
            <strong>{name(id)}</strong>
            {slot?.duration!=null && <small><Clock3 size={12}/>{duration(slot.duration)}</small>}
            {slot?.windows.map((w,i)=><small key={i}>{clock(w.start)}–{clock(w.end)}{w.lastEntry!=null && ' · Last entry '+clock(w.lastEntry)}</small>)}
            <small className={included.includes(id)?'sn-green-text':'sn-red-text'}>{included.includes(id)?'Included in revised plan':'Not included'}</small>
          </div></div>;
        })}
        <div className="sn-option-label"><CheckCircle2 size={16}/> Add one night in {city}</div>
      </aside>
      <section className="sn-panel sn-original" aria-label="Current plan">
        <h3>Current Plan · {currentNights}N / {newDays-1}D</h3>
        {saved ? <><h4>Day {saved.day} · {saved.destination}</h4><small>{formatDate(saved.date)}</small>
          <OriginalSavedTimeline day={saved}/></> : originalDetail?.segments?.length ? <>
          <h4>Day {originalDetail.dayNumber} · {originalDetail.arrival ?? 'Route'}</h4><small>{formatDate(originalDetail.date)} · Saved itinerary</small>
          <OriginalDetailsTimeline day={originalDetail}/></> : <p>Original saved timeline is not available for this day.</p>}
        {group && <section className="sn-conflicts" aria-label="Conflicts found">
          <h4><AlertTriangle size={16}/> {omitted.length ? 'Conflicts Found' : 'Current-hours Check'}</h4>
          {omitted.length ? omitted.map(id=><Attempt key={id} plan={plan} route={route} id={id} preview={original?.preview}
              dayRoute={saved?.routeId ?? route} name={name(id)} reason={original?.option?.omissionReasons?.find(r=>r.venueId===id)?.reason ??
                original?.preview?.reasons.find(r=>r.venueId===id)?.reason ?? 'Not included in the current-hours route.'}/>) :
            <p>{currentFits ? 'The current-hours route can already include these requests.' : 'No measured current-hours conflict is available for this selection.'}</p>}
        </section>}
      </section>
      <section className="sn-panel sn-revised" aria-label="Revised plan">
        <h3>Revised Plan · {offer.nights}N / {newDays}D</h3>
        {revisedGroup.length ? revisedGroup.map(d=><section className="sn-day" key={d.date ?? d.day}>
          <h4>Day {d.day} · {d.destination ?? d.pickup ?? 'Route'} {d.day===added?.day && <span className="sn-new">Added day</span>}</h4>
          <small>{formatDate(d.date)} · Visits {timeText(visitsMinutes(d))} · Road {distanceText(d.roadKm)}</small>
          <NightRouteTimeline day={d} offer={offer} included={included} catalogue={original?.catalogue}
            checked={d.day===added?.day || d.day===rows.at(-1)?.day || !!offer.movedVisits?.some(v=>v.fromDay===d.day || v.toDay===d.day)}/>
          {!!d.warnings?.length && d.warnings.map((w,i)=><p key={i} className="sn-warning">{w}</p>)}
        </section>) : <p>Revised timeline not available.</p>}
        {selected && <Button variant="outline" onClick={onMap}>{showMap?'Hide':'Show'} map for Day {selected.day}</Button>}
        {mapContent}
      </section>
      <aside className="sn-impact" aria-label="Trip impact and approvals">
        <section className="sn-panel"><h3>Trip Changes at a Glance</h3>
          <table className="sn-metrics"><thead><tr><th>Particulars</th><th>Current</th><th>Revised</th></tr></thead>
          <tbody>{summary.map(([label,before,after])=><tr key={label}><th scope="row">{label}</th><td>{before}</td><td>{after}</td></tr>)}</tbody></table>
        </section>
        <section className="sn-panel"><h3>Hotel &amp; Transport Impact</h3>
          <div className="sn-impact-row"><BedDouble size={17}/><div><strong>{city} stay</strong><p>{cityNights>0 ? (cityNights-1)+' nights → '+cityNights+' nights' : 'One additional overnight'} (+1 night)</p></div></div>
          <div className="sn-impact-row"><Car size={17}/><div><strong>Transport</strong><p>+1 itinerary day · revised tariff checked during rebuild</p></div></div>
          <div className="sn-impact-row"><CalendarDays size={17}/><div><strong>Revised departure</strong><p>Original: {formatDate(offer.oldEnd)}</p><p className="sn-green-text">Revised: {formatDate(offer.newEnd)}{offer.routePlan && ' · '+clock(offer.routePlan.departureTime)}</p></div></div>
          <div className="sn-impact-row"><div><strong>Current trip cost</strong><p>{cost(original?.currentCost)}</p></div></div>
          <div className="sn-cost"><strong>Revised trip cost</strong><span>Recalculated when applied</span><small>Hotel and vehicle availability and prices are verified during the rebuild. No estimate is available yet.</small></div>
        </section>
        <section className="sn-panel sn-approvals"><h3>Approval &amp; Confirmation</h3>
          <label><input type="checkbox" checked={approvals.night} disabled={!canApprove} onChange={e=>setApprovals({...approvals,night:e.target.checked})}/>
            <span>Add 1 additional night in {city} and extend the trip dates.</span></label>
          <label><input type="checkbox" checked={approvals.schedule} disabled={!canApprove} onChange={e=>setApprovals({...approvals,schedule:e.target.checked})}/>
            <span>Apply the revised schedule and accept recalculation of hotel and transport charges.</span></label>
          {pending && <label><input type="checkbox" checked={approvals.admission} disabled={!canApprove} onChange={e=>setApprovals({...approvals,admission:e.target.checked})}/>
            <span>I understand admission must be confirmed separately.</span></label>}
          <p>Existing places are protected by the route verification.</p>
          {!!offer.movedVisits?.length && <ul>{offer.movedVisits.map(v=><li key={v.id}>{v.name}: Day {v.fromDay} → Day {v.toDay}</li>)}</ul>}
          {offer.pendingAdmissions?.map(v=><p className="sn-warning" key={v.date+'/'+v.id}>{v.name} · Admission pending · {formatDate(v.date)}</p>)}
          {offer.departurePickupFloor != null && <p>Airport pickup may be moved as early as {clock(offer.departurePickupFloor)} if the rebuilt hotel requires it.</p>}
        </section>
      </aside>
    </div>
    <section className="sn-panel sn-date-panel" aria-label="Full itinerary date shift">
      <h3><CalendarDays size={17}/> Full Itinerary – Date Shift Impact ({offer.nights}N / {newDays}D)</h3>
      <nav className="sn-date-rail" aria-label="Revised itinerary dates">
        {rows.map((row,i)=>{
          const ix=offer.days.findIndex(d=>nightDateKey(d.date)===nightDateKey(row.date));
          return <div className="sn-date-step" key={row.date}>
            {i>0 && <ArrowRight size={15} aria-hidden/>}
            <button type="button" disabled={ix<0} aria-pressed={ix===dayIndex && ix>=0} data-added={!!row.added} onClick={()=>setDayIndex(ix)}>
              <strong>Day {row.day} {row.added && <span className="sn-new">New</span>}</strong>
              <small>{formatDate(row.date)}</small>
              <span><MapPin size={12}/>{row.from===row.to ? row.to : row.from+' → '+row.to}</span>
              {row.added ? <small>Additional overnight</small> : row.oldDate && nightDateKey(row.oldDate)!==nightDateKey(row.date) ?
                <small>Was Day {row.oldDay} · {formatDate(row.oldDate)}</small> : <small>Original route</small>}
            </button>
          </div>;
        })}
      </nav>
      {!rows.length && <p>Full revised route dates are unavailable.</p>}
    </section>
  </div>;
}
