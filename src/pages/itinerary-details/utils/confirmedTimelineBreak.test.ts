import { describe, expect, it } from 'vitest';
import { normalizeConfirmedTimelineToSegments } from './timeline.utils';
describe('SCRUM-475 confirmed timeline segment classification', () => {
  it('keeps the leisure row as a break even when its database item type is 3', () => {
    const [row] = normalizeConfirmedTimelineToSegments([{type:'break', item_type:3, allow_break_hours:1, name:'Leisure / Shopping Time', timeRange:'08:00 AM - 08:36 AM', duration:'36 min'}]);
    expect(row).toMatchObject({type:'break',location:'Leisure / Shopping Time',timeRange:'08:00 AM - 08:36 AM'});
  });
  it('does not mistake a flag-only meal break for a road leg', () => {
    expect(normalizeConfirmedTimelineToSegments([{item_type:3, allow_break_hours:1, via_location_name:'Lunch Break', duration:'45 min'}])[0]).toMatchObject({type:'break', location:'Lunch Break'});
  });
  it('keeps real travel and the airport return as travel', () => {
    const rows=normalizeConfirmedTimelineToSegments([{type:'travel',item_type:3,to:'Vadapalani Murugan Temple',distance:'10.06 KM'},{type:'return',item_type:7,toName:'Chennai Domestic Airport',distance:'11.27 KM'}]);
    expect(rows.map(row=>row.type)).toEqual(['travel','travel']);
    expect(rows[1]).toMatchObject({to:'Chennai Domestic Airport',distance:'11.27 KM'});
  });
});
