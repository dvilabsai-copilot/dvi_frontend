import { getRoomOccupancyValidationError, type RoomRow } from "./useRoomsAndTravellers";
export type SmartRoomTotals = { rooms: number; adults: number; children: number; childWithBed: number; childWithoutBed: number; infants: number; extraBeds: number; roomDetails?: RoomRow[] };
export function totalsFromSmartRooms(rooms: RoomRow[]) {
  const adults=rooms.reduce((n,r)=>n+r.adults,0), infants=rooms.reduce((n,r)=>n+r.infants,0);
  const children=rooms.reduce((n,r)=>n+r.children,0);
  const childWithBed=rooms.reduce((n,r)=>n+r.childrenDetails.filter(c=>c.bedType==="With Bed").length,0);
  return {rooms:rooms.length,adults,children,childWithBed,childWithoutBed:children-childWithBed,infants,extraBeds:rooms.reduce((n,r)=>n+r.extraBeds,0)};
}
export function matchingSmartBookingRooms(summary: unknown): RoomRow[] | undefined {
  if(!summary||typeof summary!=="object")return;
  const s=summary as SmartRoomTotals, rows=s.roomDetails;
  if(!Array.isArray(rows)||rows.length<1||rows.length>40)return;
  if(rows.some(r=>!r || ![r.adults,r.children,r.infants,r.extraBeds].every(n=>Number.isInteger(n)&&n>=0) || r.extraBeds>1 || !Array.isArray(r.childrenDetails) || r.childrenDetails.length!==r.children || r.childrenDetails.some(c=>!c||!Number.isInteger(c.age)||Number(c.age)<5||Number(c.age)>11|| !["With Bed","Without Bed"].includes(c.bedType)) || !!getRoomOccupancyValidationError(r)))return;
  const t=totalsFromSmartRooms(rows);
  if(t.rooms!==s.rooms||t.adults!==s.adults||t.childWithBed!==s.childWithBed||t.childWithoutBed!==s.childWithoutBed||t.infants!==s.infants||t.extraBeds!==s.extraBeds)return;
  if(t.children+t.adults>(rows.length>8?120:48))return;
  return rows.map((r,i)=>({...r,id:i+1,roomCount:rows.length,childrenDetails:r.childrenDetails.map(c=>({...c}))}));
}
// Build a proposal for legacy aggregate summaries; never commit it automatically.
export function proposeSmartBookingRooms(s: SmartRoomTotals): RoomRow[] | undefined {
  const existing=matchingSmartBookingRooms(s); if(existing)return existing;
  if(![s.rooms,s.adults,s.childWithBed,s.childWithoutBed,s.infants,s.extraBeds].every(n=>Number.isSafeInteger(n)&&n>=0)||s.rooms<1||s.adults<1||s.rooms>40||s.adults>120||s.childWithBed+s.childWithoutBed>120||s.infants>200||s.extraBeds>40)return;
  for(let count=s.rooms;count<=Math.min(40,s.adults);count++){
    if(s.adults+s.childWithBed+s.childWithoutBed>(count>8?120:48)||s.adults>count*3||s.extraBeds>count)continue;
    const rows:RoomRow[]=Array.from({length:count},(_,i)=>({id:i+1,roomCount:count,adults:Math.floor(s.adults/count)+(i<s.adults%count?1:0),children:0,infants:0,extraBeds:0,childrenDetails:[]}));
    let ok=true;
    for(const [bedType,n] of [["With Bed",s.childWithBed],["Without Bed",s.childWithoutBed]] as const){
      for(let j=0;j<n;j++){
        const candidates=rows.filter(r=>!getRoomOccupancyValidationError({...r,children:r.children+1,childrenDetails:[...r.childrenDetails,{age:"",bedType}]})).sort((a,b)=>(a.adults+a.children)-(b.adults+b.children));
        const r=candidates[0];if(!r){ok=false;break;}r.children++;r.childrenDetails.push({age:"",bedType});
      } if(!ok)break;
    }
    if(!ok)continue;
    for(let j=0;j<s.infants;j++) {const r=rows.find(r=>!getRoomOccupancyValidationError({...r,infants:r.infants+1}));if(!r){ok=false;break;}r.infants++;}
    if(!ok)continue;
    // Keep the previous extra-bed count in the proposed allocation until Apply.
    for(const r of rows)r.extraBeds=Math.max(0,r.adults-2);
    let remaining=Math.max(0,s.extraBeds-rows.reduce((n,r)=>n+r.extraBeds,0));
    for(const r of rows){if(remaining>0&&r.extraBeds===0){r.extraBeds=1;remaining--;}}
    return rows;
  }
}
