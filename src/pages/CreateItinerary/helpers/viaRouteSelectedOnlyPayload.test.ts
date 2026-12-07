import { describe, expect, it } from 'vitest';
import { explicitSelectedViaHotspotIds, withSelectedViaHotspots } from './viaRouteSelectedOnlyPayload';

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
