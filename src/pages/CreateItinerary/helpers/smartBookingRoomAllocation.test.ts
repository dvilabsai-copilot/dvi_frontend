import { describe, expect, it } from "vitest";
import { getRoomOccupancyValidationError } from "./useRoomsAndTravellers";
import { matchingSmartBookingRooms, proposeSmartBookingRooms, resolveSmartBookingRooms, reconcileSmartBookingCounts, updateSmartBookingPassengers, updateSmartBookingHotelCount, totalsFromSmartRooms, type SmartRoomTotals } from "./smartBookingRoomAllocation";
const base: SmartRoomTotals = {rooms:1,adults:2,children:0,childWithBed:0,childWithoutBed:0,infants:0,extraBeds:0};
describe("Smart Booking room allocation and mode parity", () => {
  it("accepts a valid default without Apply",()=>expect(resolveSmartBookingRooms(base)).toHaveLength(1));
  it("does not auto-accept an altered legacy allocation",()=>{
    const saved={...base,adults:7};const proposed=proposeSmartBookingRooms(saved)!;
    expect(proposed).toHaveLength(3);expect(totalsFromSmartRooms(proposed).adults).toBe(7);expect(saved.rooms).toBe(1);
    expect(resolveSmartBookingRooms(saved)).toBeUndefined();expect(proposed.every(r=>!getRoomOccupancyValidationError(r))).toBe(true);
  });
  it("synchronizes Cabs and hotel child counts in both directions",()=>{
    const cab=updateSmartBookingPassengers(base,"children",3);
    expect(cab.childWithoutBed).toBe(3);expect(cab.children).toBe(3);expect(resolveSmartBookingRooms(cab)).toBeUndefined();
    const hotel=updateSmartBookingHotelCount(cab,"childWithBed",1);expect(hotel.children).toBe(4);
    const decrease=updateSmartBookingPassengers(hotel,"children",-3);expect(decrease.children).toBe(1);expect(decrease.childWithBed+decrease.childWithoutBed).toBe(1);
    expect(reconcileSmartBookingCounts({...base,children:3,childWithBed:1}).childWithoutBed).toBe(2);
  });
  it("keeps adult extra beds separate from child bed allocations",()=>{
    const row={id:1,roomCount:1,adults:2,children:1,infants:0,extraBeds:0,childrenDetails:[{age:8,bedType:"With Bed" as const}]};
    const totals=totalsFromSmartRooms([row]);expect(totals.extraBeds).toBe(0);expect(totals.childWithBed).toBe(1);
    const confirmed={...totals,roomDetails:[row]};expect(matchingSmartBookingRooms(confirmed)).toEqual([row]);
    expect(matchingSmartBookingRooms({...confirmed,extraBeds:1,roomDetails:[{...row,extraBeds:1}]})).toBeUndefined();
    expect(matchingSmartBookingRooms({...confirmed,children:2})).toBeUndefined();
    expect(matchingSmartBookingRooms({...confirmed,roomDetails:[{...row,childrenDetails:[{age:"" as const,bedType:"With Bed" as const}]}]})).toBeUndefined();
    expect(resolveSmartBookingRooms({...base,extraBeds:1})).toBeUndefined();
    expect(resolveSmartBookingRooms({...base,adults:3,extraBeds:1})?.[0].extraBeds).toBe(1);
  });
  it("preserves confirmed age and bed allocation without passenger edits",()=>{
    const rows=[{id:1,roomCount:1,adults:2,children:1,infants:0,extraBeds:0,childrenDetails:[{age:8,bedType:"With Bed" as const}]}];
    const saved={...totalsFromSmartRooms(rows),roomDetails:rows};expect(resolveSmartBookingRooms(reconcileSmartBookingCounts(saved))).toEqual(rows);
    expect(updateSmartBookingPassengers(saved,"adults",1).roomDetails).toBeUndefined();
  });
  it("rejects impossible/oversized totals",()=>{expect(proposeSmartBookingRooms({...base,adults:121})).toBeUndefined();expect(proposeSmartBookingRooms({...base,rooms:41})).toBeUndefined();expect(proposeSmartBookingRooms({...base,adults:1,rooms:2})).toBeUndefined();});
});
