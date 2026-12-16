import { describe, expect, it } from "vitest";
import { getRoomOccupancyValidationError } from "./useRoomsAndTravellers";
import { matchingSmartBookingRooms, proposeSmartBookingRooms, totalsFromSmartRooms, type SmartRoomTotals } from "./smartBookingRoomAllocation";
const base: SmartRoomTotals = {rooms:1,adults:2,children:0,childWithBed:0,childWithoutBed:0,infants:0,extraBeds:0};
describe("Smart Booking room allocation", () => {
  it("keeps default counts and creates a valid room", () => {
    const rows=proposeSmartBookingRooms(base)!;
    expect(totalsFromSmartRooms(rows)).toEqual(base);
    expect(rows.every(r=>!getRoomOccupancyValidationError(r))).toBe(true);
  });
  it("proposes enough rooms for seven adults without losing passengers or mutating saved counts", () => {
    const summary={...base,adults:7};
    const rows=proposeSmartBookingRooms(summary)!;
    expect(rows.length).toBe(3);
    expect(totalsFromSmartRooms(rows).adults).toBe(7);
    expect(summary.rooms).toBe(1);
    expect(rows.every(r=>!getRoomOccupancyValidationError(r))).toBe(true);
  });
  it("preserves child ages and individual allocation on confirmed round trip", () => {
    const rows=[{id:1,roomCount:1,adults:2,children:1,infants:0,extraBeds:0,childrenDetails:[{age:8,bedType:"With Bed" as const}]}];
    const summary={...totalsFromSmartRooms(rows),roomDetails:rows};
    expect(matchingSmartBookingRooms(summary)).toEqual(rows);
    expect(matchingSmartBookingRooms({...summary,adults:3})).toBeUndefined();
    expect(matchingSmartBookingRooms({...summary,roomDetails:[{...rows[0],childrenDetails:[{age:"" as const,bedType:"With Bed" as const}]}]})).toBeUndefined();
  });
  it("rejects impossible or oversized legacy totals",()=>{
    expect(proposeSmartBookingRooms({...base,adults:121})).toBeUndefined();
    expect(proposeSmartBookingRooms({...base,rooms:41})).toBeUndefined();
    expect(proposeSmartBookingRooms({...base,adults:1,rooms:2})).toBeUndefined();
  });
});
