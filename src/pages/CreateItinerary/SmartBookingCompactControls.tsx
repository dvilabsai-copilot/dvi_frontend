import { CarFront, Hotel, Compass } from "lucide-react";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import "./smartBookingCompact.css";

type Preference = "vehicle" | "hotel" | "both";
export function isCompactSmartBookingRole() {
  const role = getAuthenticatedRoleId();
  return role === USER_ROLES.TRAVEL_EXPERT || role === USER_ROLES.ADMIN || role === USER_ROLES.AGENT;
}
export function CompactSmartBookingModes({value,onChange}: {value: Preference; onChange: (value: Preference) => void}) {
  const modes = [{value:"vehicle",label:"Cabs",Icon:CarFront},{value:"hotel",label:"Hotels",Icon:Hotel},{value:"both",label:"Tours & Bookings",Icon:Compass}] as const;
  return <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e5d8fa] bg-[#fbf9ff] p-2" role="group" aria-label="Itinerary Preference" data-dvi-compact-modes>
    {modes.map(({value:mode,label,Icon}) => <button key={mode} type="button" aria-pressed={mode===value} onClick={()=>onChange(mode)} className={"inline-flex min-h-[34px] items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 " + (mode===value ? "border-violet-500 bg-gradient-to-r from-violet-700 to-fuchsia-600 text-white" : "border-violet-100 bg-white text-[#29265a] hover:bg-violet-50")}><Icon className="h-4 w-4" aria-hidden="true"/>{label}</button>)}
  </div>;
}
export function CompactSmartBookingCategories({value,options,onChange}: {value: readonly (string|number)[]; options: readonly {value:string|number;label:string}[]; onChange: (next:string[])=>void}) {
  const selected = value.map(String);
  if (!options.length) return <p role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Hotel categories unavailable. Check the hotel-category master/API and refresh.</p>;
  const rank=(label:string)=>{const normalized=label.toLowerCase().replace(/★/g,"*").replace(/[\s_-]/g,""); if(normalized==="budget")return 0;const m=normalized.match(/^([345])(?:\*|stars?)$/);return m?Number(m[1])-2:10;};
  return <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hotel Category">
    {[...options].sort((a,b)=>rank(a.label)-rank(b.label)).map(option=>{const id=String(option.value);const active=selected.includes(id);return <button key={id} type="button" aria-pressed={active} disabled={!active&&selected.length>=4} onClick={()=>onChange(active?selected.filter(x=>x!==id):[...selected,id])} className={"min-h-9 flex-1 whitespace-nowrap rounded-xl border px-3 text-xs font-bold focus-visible:outline focus-visible:outline-pink-500 disabled:opacity-40 "+(active?"border-pink-500 bg-pink-500 text-white":"border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-100")}>{option.label}</button>})}
  </div>;
}
