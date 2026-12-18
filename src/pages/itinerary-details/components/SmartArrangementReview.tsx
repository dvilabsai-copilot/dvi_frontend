import { useState } from "react";
import type { Change, Review, SmartDay } from "@/services/smartAdd";
import { Button } from "@/components/ui/button";
import { SmartAddTimeline } from "./SmartAddTimeline";
import { ProposedRouteMap } from "./ProposedRouteMap";
import { clock } from "../utils/smartAddTime";

function metrics(day: SmartDay, time: number | null) {
  const sum = (field:"km"|"road") => day.timeline.reduce((n,row)=>n+(row[field]??0),0);
  const waiting = day.timeline.reduce((n,row)=>n+(/wait/i.test(row.name) ? row.end-row.start : 0),0);
  return [sum("km").toFixed(2)+" km",sum("road")+" min",waiting+" min",time==null?"—":clock(time),
    time==null?"—":(day.target-time)+" min",...[day.entry,day.parking].map(v=>v==null?"—":"₹"+v.toFixed(2))];
}

function DayChange({change,review,reload}:{change:Change;review:Review;reload:()=>void}) {
  const [view,setView] = useState<"Current"|"Proposed"|"Compare">("Proposed");
  const {day,before,after,added,removed} = change;
  const current = metrics(before, before.arrival);
  const proposal = metrics(after, after.plannedArrival ?? after.arrival);
  const ids = added.map(c=>c.id);
  return <section className="space-y-3 rounded-xl border p-3">
    <div className="flex flex-wrap items-center gap-2">
      <strong className="mr-auto">Day {day} · {after.date}</strong>
      {(["Current","Proposed","Compare"] as const).map(mode=>
        <Button key={mode} type="button" size="sm" aria-pressed={view===mode} variant={view===mode?"default":"outline"}
          onClick={()=>setView(mode)}>{mode}</Button>)}
    </div>
    <div className="space-y-1 text-sm font-medium">
      {added.map(v=><p key={v.id} className={v.from?"text-amber-900":"text-emerald-800"}>
        {v.from?"Move from Day "+v.from:"Add"} · {v.name}</p>)}
      {removed.map(v=><p key={v.id} className={v.to?"text-amber-900":"text-red-700"}>
        {v.to?"Move to Day "+v.to:"Remove"} · {v.name}</p>)}
      {change.reordered && <p className="text-amber-900">Flexible visits were checked in a new order.</p>}
      {removed.some(v=>!v.to) && <p className="text-xs text-slate-600">These visits make room for your selection. Review the revised times before approving.</p>}
    </div>
    {view==="Compare" && <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead><tr><th>Day {day}</th><th>Current</th><th>Proposed</th></tr></thead>
        <tbody>{["Distance","Driving","Waiting","Arrival","Time to target","Entry","Parking"].map((label,i)=>
          current[i]!=="—" && <tr key={label} className="border-t"><td className="py-1">{label}</td><td>{current[i]}</td><td className="font-semibold">{proposal[i]}</td></tr>)}</tbody>
      </table>
    </div>}
    {view!=="Proposed" && before.mapStops && <>
      <h4 className="text-sm font-semibold">Current route · Day {day}</h4>
      <ProposedRouteMap expanded saved mapId={"before-"+day} stops={before.mapStops} roads={change.beforeRoads} clock={clock} onRetry={reload}/>
    </>}
    {view==="Compare" && after.mapStops && <>
      <h4 className="text-sm font-semibold">Proposed route · Day {day}</h4>
      <ProposedRouteMap expanded mapId={"after-"+day} stops={after.mapStops} roads={change.roads} selectedIds={ids} clock={clock} onRetry={reload}/>
    </>}
    <SmartAddTimeline key={view} dayNumber={day} before={before} reload={reload} movedIds={added.filter(v => v.from).map(v => v.id)} review={view==="Current"?null:
      {...review,after,roads:change.roads,selectedHotspotIds:ids}} />
  </section>;
}

export function SmartArrangementReview({review,reload}:{review:Review;reload:()=>void}) {
  return <>
    {review.vehicleCosts?.map((v,i)=><p key={i} className="rounded-lg bg-violet-50 p-2 text-xs">
      Vehicle option {i+1} · Trip total per vehicle including parking · ₹{v.before.toFixed(2)} → ₹{v.after.toFixed(2)}
    </p>)}
    {review.changes?.map(change=><DayChange key={change.day} change={change} review={review} reload={reload}/>)}</>;
}
