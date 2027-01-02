import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

const classes = ["car","lcv","bus","multiaxle","axle_4_6","axle_7_plus","hcm"] as const;
type TollClass = typeof classes[number];
type Rates = Record<TollClass, number | null>;
type Estimate = {
  date: string; source: string; distanceKm: number | null; masterDistanceKm: number | null;
  eligible: boolean; reason: string; automaticLocalMode: boolean; totals: Rates;
  plazas: Array<{id:string;name:string;highway:string;state:string;distanceMetres:number;kmAlongRoute:number;rates:Rates;note:string;lastUpdated:string}>;
  vehicles: Array<{vehicle_type_id:number;vehicle_type_name:string;toll_charge:number;tollClass:TollClass|null;estimate:number|null}>;
};
const money = (n:number|null) => n === null ? "—" : "₹" + n.toLocaleString("en-IN");
const today = () => new Date(Date.now()+330*60000).toISOString().slice(0,10);
export default function RouteTollEstimate({locationId, disabled, onApply}:{locationId:number; disabled:boolean; onApply:(charges:Record<number,number>)=>void}) {
  const [date,setDate]=useState(today);
  const [attempt,setAttempt]=useState(0);
  const [data,setData]=useState<Estimate|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setData(null);
    if(!date){setLoading(false);return;}
    api(`/locations/${locationId}/route-toll-estimate?date=${encodeURIComponent(date)}`)
      .then(value=>{if(active)setData(value as Estimate);})
      .catch(()=>{if(active)setError("Unable to calculate road tolls. Existing DVI charges are unchanged.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[locationId,date,attempt]);
  const applicable = Object.fromEntries((data?.eligible && data.date === date && !loading ? data.vehicles : [])
    .filter(v => v.tollClass && v.estimate !== null && Number.isFinite(v.estimate) && v.estimate > 0)
    .map(v => [v.vehicle_type_id, v.estimate as number]));
  return <div className="rounded-md border p-4 space-y-3">
    <div className="flex flex-wrap items-center gap-3 justify-between">
      <h3 className="font-semibold text-primary">Estimated Toll Charges</h3>
      <div className="flex items-center gap-2">
        <label className="text-sm">Travel date <input type="date" value={date} onChange={e=>setDate(e.target.value)} className="ml-2 rounded border p-1"/></label>
        <Button type="button" variant="outline" onClick={()=>setAttempt(n=>n+1)} disabled={loading||!date}>Recalculate</Button>
      </div>
    </div>
    {loading && <p role="status" className="text-sm">Matching toll plazas against the selected road route…</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {data && <>
      <p className="text-sm">{data.distanceKm===null?"OSRM distance unavailable":`${data.distanceKm.toFixed(1)} km by OSRM`} · {data.plazas.length} candidate toll plaza(s)</p>
      <p className="text-xs text-muted-foreground">{!data.eligible && `${data.reason}. `}Estimates are based on the selected route and travel date. Actual FASTag charges may vary.</p>
      {!!data.plazas.length && <div className="overflow-x-auto max-h-72">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted sticky top-0"><tr>{["Plaza","Highway","Route km","Offset","Car","LCV","Bus","Status"].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody>{data.plazas.map((p,i)=><tr key={p.id+"-"+i} className="border-b">
            <td className="p-2">{p.name}<div className="text-xs text-muted-foreground">{p.lastUpdated.slice(0,10)||"Unknown data date"}</div></td><td>{p.highway}</td><td>{p.kmAlongRoute}</td><td>{p.distanceMetres} m</td><td>{money(p.rates.car)}</td><td>{money(p.rates.lcv)}</td><td>{money(p.rates.bus)}</td><td>{p.note}</td>
          </tr>)}</tbody>
          <tfoot><tr className="font-semibold border-t"><td className="p-2" colSpan={4}>Estimated single-trip total</td><td>{money(data.totals.car)}</td><td>{money(data.totals.lcv)}</td><td>{money(data.totals.bus)}</td><td></td></tr></tfoot>
        </table>
      </div>}
      <div className="overflow-x-auto max-h-72">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted sticky top-0"><tr>{["Vehicle Name","Toll Category","Existing Toll","API Estimated Toll","Calculated Toll"].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody>{data.vehicles.map(v=><tr key={v.vehicle_type_id} className="border-b">
            <td className="p-2">{v.vehicle_type_name}</td><td>{v.tollClass?.toUpperCase()||"Not mapped"}</td><td>{money(v.toll_charge)}</td><td>{money(v.estimate)}</td><td>{money(data.automaticLocalMode && v.estimate!==null && v.estimate>0 ?v.estimate:v.toll_charge)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <Button type="button" disabled={disabled || loading || !Object.keys(applicable).length} onClick={()=>{
        if(window.confirm("Copy eligible estimates into the editable toll fields? Review vehicle categories before saving.")) onApply(applicable);
      }}>Use API Estimated Charges</Button>
      <p className="text-xs text-muted-foreground">Estimates fill the fields below only. Click Update Toll Charges to save.</p>
      <p className="text-xs text-muted-foreground">Existing charges are retained when estimates are unavailable. Review vehicle toll categories before applying estimates.</p>
    </>}
  </div>;
}
