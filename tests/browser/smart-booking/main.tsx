import "../../../src/index.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CompactSmartBookingModes, CompactSmartBookingCategories, isCompactSmartBookingRole } from "../../../src/pages/CreateItinerary/SmartBookingCompactControls";
import { SmartBookingEditableSummary } from "../../../src/pages/CreateItinerary/helpers/SmartBookingPackages";
import { resolveSmartBookingRooms, type SmartRoomTotals } from "../../../src/pages/CreateItinerary/helpers/smartBookingRoomAllocation";
import { setToken } from "../../../src/lib/api";
// Synthetic local token for UI-only fixture; no backend request or real authentication.
const role=Number(new URLSearchParams(location.search).get("role")||8);
setToken("fixture."+btoa(JSON.stringify({roleID:role,permissionRoleId:role===3?3:0,staffId:role===3?42:0}))+".fixture");
function Fixture(){
  const [mode,setMode]=useState<"vehicle"|"hotel"|"both">("both");
  const [target,setTarget]=useState<HTMLDivElement|null>(null);
  const [summary,setSummary]=useState<SmartRoomTotals>({rooms:1,adults:2,children:0,childWithBed:0,childWithoutBed:0,extraBeds:0,infants:0});
  const [categories,setCategories]=useState<string[]>([]);
  const compact=isCompactSmartBookingRole();
  return <main style={{maxWidth:1000,margin:"0 auto",padding:12,fontFamily:"Arial,sans-serif"}}>
    <h1>Smart Booking fixture</h1><output data-testid="role-eligible">{String(compact)}</output>
    <div data-dvi-smart-compact-plan={compact?"true":undefined}><div data-dvi-smart-compact-content><div data-dvi-smart-compact-mode-row>
      {compact&&<div data-dvi-smart-compact-mode-wrap><CompactSmartBookingModes value={mode} onChange={setMode}/></div>}
      <div data-field="agentId"><label>Partner</label><div data-dvi-smart-compact-agent-row><input aria-label="Partner"/><button type="button">Add New Partner</button></div></div>
      {compact&&<div data-dvi-smart-rooms-slot ref={setTarget}/>}
    </div></div></div>
    {compact&&<CompactSmartBookingCategories value={categories} onChange={setCategories} options={[{value:"1",label:"Budget"},{value:"2",label:"3 Star"},{value:"3",label:"4 Star"},{value:"4",label:"5 Star"},{value:"5",label:"Other"}]}/>}
    <SmartBookingEditableSummary target={target} summary={summary} setSummary={setSummary} itineraryPreference={mode}/>
    <output data-testid="counts">{JSON.stringify(summary)}</output><output data-testid="valid">{String(!!resolveSmartBookingRooms(summary))}</output>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
