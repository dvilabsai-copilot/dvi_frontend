import { getRoomOccupancyValidationError, type RoomRow } from "./useRoomsAndTravellers";
export type SmartRoomTotals = { rooms: number; adults: number; children: number; childWithBed: number; childWithoutBed: number; infants: number; extraBeds: number; roomDetails?: RoomRow[] };
const fields = ["rooms", "adults", "children", "childWithBed", "childWithoutBed", "infants", "extraBeds"] as const;
const sameTotals = (a: SmartRoomTotals, b: SmartRoomTotals) => fields.every(key => a[key] === b[key]);
// Create Itinerary counts third-adult extra beds separately from child bed types.
const adultExtraBeds = (room: RoomRow) => Math.max(0, room.adults - 2);
export function totalsFromSmartRooms(rooms: RoomRow[]) {
  const adults=rooms.reduce((n,r)=>n+r.adults,0), infants=rooms.reduce((n,r)=>n+r.infants,0);
  const children=rooms.reduce((n,r)=>n+r.children,0);
  const childWithBed=rooms.reduce((n,r)=>n+r.childrenDetails.filter(c=>c.bedType==="With Bed").length,0);
  return {rooms:rooms.length,adults,children,childWithBed,childWithoutBed:children-childWithBed,infants,extraBeds:rooms.reduce((n,r)=>n+adultExtraBeds(r),0)};
}
export function matchingSmartBookingRooms(summary: unknown): RoomRow[] | undefined {
  if(!summary||typeof summary!=="object")return;
  const s=summary as SmartRoomTotals, rows=s.roomDetails;
  if(!Array.isArray(rows)||rows.length<1||rows.length>40)return;
  if(rows.some(r=>!r || ![r.adults,r.children,r.infants,r.extraBeds].every(n=>Number.isInteger(n)&&n>=0) || r.extraBeds!==adultExtraBeds(r) || !Array.isArray(r.childrenDetails) || r.childrenDetails.length!==r.children || r.childrenDetails.some(c=>!c||!Number.isInteger(c.age)||Number(c.age)<5||Number(c.age)>11|| !["With Bed","Without Bed"].includes(c.bedType)) || !!getRoomOccupancyValidationError(r)))return;
  const t=totalsFromSmartRooms(rows);
  if(!sameTotals(t,s)||t.children+t.adults>(rows.length>8?120:48))return;
  return rows.map((r,i)=>({...r,id:i+1,roomCount:rows.length,childrenDetails:r.childrenDetails.map(c=>({...c}))}));
}
// Older saved summaries may contain two different child counts. Preserve the larger
// count rather than dropping travellers; hotel allocation still requires valid ages.
export function reconcileSmartBookingCounts(s: SmartRoomTotals): SmartRoomTotals {
  const children=Math.max(s.children,s.childWithBed+s.childWithoutBed);
  return {...s,children,childWithoutBed:children-s.childWithBed};
}
export function updateSmartBookingPassengers(s: SmartRoomTotals, field: "adults"|"children", delta:number): SmartRoomTotals {
  const current=reconcileSmartBookingCounts(s);
  const next=Math.max(field==="adults"?1:0,current[field]+delta);
  if(next===current[field])return current;
  if(field==="adults")return {...current,adults:next,roomDetails:undefined};
  const childWithBed=Math.min(current.childWithBed,next);
  return {...current,children:next,childWithBed,childWithoutBed:next-childWithBed,roomDetails:undefined};
}
export function updateSmartBookingHotelCount(s: SmartRoomTotals, field: Exclude<keyof SmartRoomTotals,"roomDetails">, delta:number): SmartRoomTotals {
  const next={...s,[field]:Math.max(field==="rooms"||field==="adults"?1:0,s[field]+delta),roomDetails:undefined};
  return {...next,children:next.childWithBed+next.childWithoutBed};
}
export function proposeSmartBookingRooms(s: SmartRoomTotals): RoomRow[] | undefined {
  const existing=matchingSmartBookingRooms(s); if(existing)return existing;
  if(!fields.every(key=>Number.isSafeInteger(s[key])&&s[key]>=0)||s.rooms<1||s.adults<1||s.rooms>40||s.adults>120||s.children!==s.childWithBed+s.childWithoutBed||s.children>120||s.infants>200||s.extraBeds>40)return;
  for(let count=s.rooms;count<=Math.min(40,s.adults);count++){
    if(s.adults+s.children>(count>8?120:48)||s.adults>count*3)continue;
    const rows:RoomRow[]=Array.from({length:count},(_,i)=>({id:i+1,roomCount:count,adults:Math.floor(s.adults/count)+(i<s.adults%count?1:0),children:0,infants:0,extraBeds:0,childrenDetails:[]}));
    let ok=true;
    for(const [bedType,n] of [["With Bed",s.childWithBed],["Without Bed",s.childWithoutBed]] as const){
      for(let j=0;j<n;j++){
        const candidates=rows.filter(r=>!getRoomOccupancyValidationError({...r,children:r.children+1,childrenDetails:[...r.childrenDetails,{age:"",bedType}]})).sort((a,b)=>(a.adults+a.children)-(b.adults+b.children));
        const r=candidates[0];if(!r){ok=false;break;}r.children++;r.childrenDetails.push({age:"",bedType});
      } if(!ok)break;
    }
    if(!ok)continue;
    for(let j=0;j<s.infants;j++){const r=rows.find(r=>!getRoomOccupancyValidationError({...r,infants:r.infants+1}));if(!r){ok=false;break;}r.infants++;}
    if(!ok)continue;
    for(const r of rows)r.extraBeds=adultExtraBeds(r);
    return rows;
  }
}
// Valid child-free defaults/legacy totals need no additional click. Changed totals
// or missing child ages require explicit Apply; never invent ages or extra beds.
export function resolveSmartBookingRooms(s: SmartRoomTotals): RoomRow[] | undefined {
  const confirmed=matchingSmartBookingRooms(s); if(confirmed)return confirmed;
  if(s.roomDetails||s.children!==0)return;
  const proposed=proposeSmartBookingRooms(s);
  if(!proposed||!sameTotals(totalsFromSmartRooms(proposed),s))return;
  return matchingSmartBookingRooms({...s,roomDetails:proposed});
}
