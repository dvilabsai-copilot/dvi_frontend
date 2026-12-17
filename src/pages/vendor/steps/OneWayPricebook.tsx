import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
type Option = {id:number;label:string};
type Fields = {vendor_branch_id:string;vendor_vehicle_type_id:string;pickup_city_id:string;drop_city_id:string;valid_from:string;valid_to:string;fixed_fare:string};
type Row = Fields & {one_way_tariff_id:number};
const empty:Fields={vendor_branch_id:"",vendor_vehicle_type_id:"",pickup_city_id:"",drop_city_id:"",valid_from:"",valid_to:"",fixed_fare:""};
export function OneWayPricebook({vendorId}:{vendorId:number}) {
 const [rows,setRows]=useState<Row[]>([]);
 const [options,setOptions]=useState<{branches:Option[];vehicles:Option[];cities:Option[]}>({branches:[],vehicles:[],cities:[]});
 const [form,setForm]=useState<Fields>(empty);
 const [editing,setEditing]=useState<number|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [ready,setReady]=useState(false);
 const base=`/vendors/${vendorId}/pricebook/one-way`;
 async function load(){setBusy(true);setReady(false);setError("");try{const [r,o]=await Promise.all([api(base),api(base+"/options")]);setRows(r as Row[]);setOptions(o as typeof options);setReady(true);}catch(e){setError(String(e));}finally{setBusy(false);}}
 useEffect(()=>{setForm(empty);setEditing(null);void load();},[vendorId]);
 async function save(){setBusy(true);try{await api(editing===null?base:`${base}/${editing}`,{method:editing===null?"POST":"PUT",body:JSON.stringify(form)});setForm(empty);setEditing(null);toast.success("Tariff saved");await load();}catch(e){toast.error(String(e));}finally{setBusy(false);}}
 async function remove(id:number){if(!window.confirm("Delete this One Way tariff?"))return;setBusy(true);try{await api(`${base}/${id}`,{method:"DELETE"});setForm(empty);setEditing(null);await load();}catch(e){toast.error(String(e));}finally{setBusy(false);}}
 const fields=[["vendor_branch_id","Vendor Branch",options.branches],["vendor_vehicle_type_id","Vehicle Type",options.vehicles],["pickup_city_id","Pickup City",options.cities],["drop_city_id","Drop City",options.cities]] as const;
 return <section className="rounded-lg border p-4 space-y-4 my-4"><h3 className="font-semibold">One Way Pricebook</h3>{error&&<div role="alert">{error} <Button onClick={()=>void load()} disabled={busy}>Retry</Button></div>}
 <form onSubmit={e=>{e.preventDefault();void save();}} className="grid grid-cols-1 md:grid-cols-3 gap-3">
 {fields.map(([key,label,items])=><label key={key}>{label}<select required disabled={!ready||busy} className="block w-full rounded border p-2 bg-background" value={form[key]} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}><option value="">Select</option>{items.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>)}
 {(["valid_from","valid_to","fixed_fare"] as const).map(key=><label key={key}>{key==="valid_from"?"Valid From":key==="valid_to"?"Valid To":"Fixed Fare (INR)"}<input required disabled={!ready||busy} className="block w-full rounded border p-2 bg-background" type={key==="fixed_fare"?"number":"date"} min={key==="fixed_fare"?"0.01":undefined} step={key==="fixed_fare"?"0.01":undefined} value={form[key]} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}/></label>)}
 <div className="flex gap-2 items-end"><Button type="submit" disabled={!ready||busy}>{editing===null?"Add Tariff":"Update Tariff"}</Button><Button type="button" variant="outline" onClick={()=>{setForm(empty);setEditing(null);}}>Clear</Button></div></form>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{["Branch","Vehicle","Pickup","Drop","From","To","Fare","Actions"].map(x=><th key={x} className="text-left p-2">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.one_way_tariff_id} className="border-t">{fields.map(([key,,items])=><td key={key} className="p-2">{items.find(o=>String(o.id)===String(r[key]))?.label??r[key]}</td>)}<td>{String(r.valid_from).slice(0,10)}</td><td>{String(r.valid_to).slice(0,10)}</td><td>{r.fixed_fare}</td><td className="flex gap-2"><Button disabled={busy||!ready} variant="outline" onClick={()=>{setEditing(r.one_way_tariff_id);setForm({vendor_branch_id:String(r.vendor_branch_id),vendor_vehicle_type_id:String(r.vendor_vehicle_type_id),pickup_city_id:String(r.pickup_city_id),drop_city_id:String(r.drop_city_id),valid_from:String(r.valid_from).slice(0,10),valid_to:String(r.valid_to).slice(0,10),fixed_fare:String(r.fixed_fare)});}}>Edit</Button><Button disabled={busy||!ready} variant="outline" onClick={()=>void remove(r.one_way_tariff_id)}>Delete</Button></td></tr>)}</tbody></table></div>{ready&&!rows.length&&<p>No One Way tariffs configured.</p>}</section>;
}
