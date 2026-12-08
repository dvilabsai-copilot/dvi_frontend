import { describe, expect, it } from 'vitest';
import { explicitSelectedViaHotspotIds, withSelectedViaHotspots, restoreViaHotspotSelections } from './viaRouteSelectedOnlyPayload';

describe('Via Route selected-only payload', () => {
  const draft = { day: 1, date: '11/12/2026', via_routes: [{ itinerary_via_location_ID: 91 }],
    via_hotspot_selections: { '91': [7, 8, 7], '13': [99] } };
  const base = { routes: [
    { itinerary_route_date: '2026-12-11T00:00:00+05:30', via_routes: [{ itinerary_via_location_ID: 91 }] },
    { itinerary_route_date: '2026-12-12', via_routes: [] },
  ] };
  it('unions selected master IDs for the matched day only', () => {
    expect(explicitSelectedViaHotspotIds(draft)).toEqual([7,8]);
    expect(withSelectedViaHotspots(base, [draft], true).routes.map(r => (r as typeof r & { via_selected_hotspot_ids?: number[] }).via_selected_hotspot_ids)).toEqual([[7,8], []]);
  });
  it('keeps AUTO if zero hotspots are checked', () => {
    expect(withSelectedViaHotspots(base, [], true).routes.map(r => (r as typeof r & { via_selected_hotspot_ids?: number[] }).via_selected_hotspot_ids)).toEqual([[], []]);
  });
  it('does not change other roles', () => {
    expect(withSelectedViaHotspots(base, [draft], false)).toBe(base);
  });
  it('rejects mismatched days instead of moving selected visits', () => {
    expect(() => withSelectedViaHotspots({ routes: [base.routes[1]] }, [draft], true)).toThrow(/do not match/);
  });
});
describe('Saved Via Route hotspot restoration', () => {
  const via_routes = [{itinerary_via_location_ID:91}, {itinerary_via_location_ID:92}];
  const saved = {date:'11/12/2026',via_routes,via_selected_hotspot_ids:[15,453],via_hotspot_selections:{'91':[15],'92':[453]}};
  it('round trips saved IDs without opening the popup, including mixed AUTO days', () => {
    const restored = {...saved,via_hotspot_selections:restoreViaHotspotSelections(saved)};
    const payload = {routes:[{itinerary_route_date:'2026-12-11',via_routes},{itinerary_route_date:'2026-12-12',via_routes:[]}]};
    expect(withSelectedViaHotspots(payload,[restored],true).routes.map(r => (r as typeof r & {via_selected_hotspot_ids?:number[]}).via_selected_hotspot_ids)).toEqual([[15,453],[]]);
  });
  it('restores a legacy response with a single Via Route', () => {
    expect(restoreViaHotspotSelections({via_routes:[via_routes[0]],via_selected_hotspot_ids:[15,453]})).toEqual({'91':[15,453]});
  });
  it('rejects missing or incomplete grouping instead of silently switching to AUTO', () => {
    expect(() => restoreViaHotspotSelections({via_routes,via_selected_hotspot_ids:[15,453]})).toThrow(/could not be restored/);
    expect(() => restoreViaHotspotSelections({...saved,via_hotspot_selections:{'91':[15]}})).toThrow(/could not be restored/);
    expect(restoreViaHotspotSelections({via_routes,via_selected_hotspot_ids:[]})).toEqual({});
  });
});
it('keeps the exact Via Route checkbox even when one hotspot matches two vias', () => {
    const row = { day:1, date:'11/12/2026', via_routes:[{itinerary_via_location_ID:91},{itinerary_via_location_ID:92}],
      via_hotspot_selections:{'92':[15]} };
    const payload = {routes:[{itinerary_route_date:'2026-12-11',via_routes:row.via_routes}]};
    const result = withSelectedViaHotspots(payload,[row],true).routes[0] as { via_selected_hotspot_ids?: number[]; via_hotspot_selections?: Record<string,number[]> };
    expect(result.via_selected_hotspot_ids).toEqual([15]);
    expect(result.via_hotspot_selections).toEqual({'92':[15]});
    expect(restoreViaHotspotSelections({via_routes:row.via_routes,via_selected_hotspot_ids:result.via_selected_hotspot_ids,
      via_hotspot_selections:result.via_hotspot_selections})).toEqual({'92':[15]});
  });
