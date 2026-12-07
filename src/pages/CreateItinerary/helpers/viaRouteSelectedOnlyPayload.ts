/** Map the user's checkboxes to the correct saved itinerary day, before saving. */
type RouteLike = {
  itinerary_route_date?: string;
  date?: string;
  no_of_days?: number;
  day?: number;
  via_routes?: Array<{ itinerary_via_location_ID?: number }>;
  via_hotspot_selections?: Record<string, number[]>;
  via_selected_hotspot_ids?: number[];
};
const dayKey = (date: unknown) => {
  const value = String(date ?? '').trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value.slice(0, 10);
};
const viaSet = (row: RouteLike) => new Set((row.via_routes || [])
  .map(v => Number(v.itinerary_via_location_ID)).filter(v => Number.isSafeInteger(v) && v > 0));

export const explicitSelectedViaHotspotIds = (row: RouteLike): number[] => {
  const currentViaIds = viaSet(row);
  const ids = new Set<number>();
  for (const [key, selected] of Object.entries(row.via_hotspot_selections ?? {})) {
    if (!currentViaIds.has(Number(key))) continue;
    for (const value of selected ?? []) {
      const id = Number(value);
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid selected hotspot ID.');
      ids.add(id);
    }
  }
  if (ids.size > 25) throw new Error('Select at most 25 hotspots for one day.');
  return [...ids];
};

export const withSelectedViaHotspots = <T extends { routes?: RouteLike[] }>(
  payload: T, draftRows: RouteLike[], enabled: boolean,
): T => {
  if (!enabled || !Array.isArray(payload.routes)) return payload;
  const daySelections = new Map<string, number[]>();
  for (const row of draftRows) {
    const ids = explicitSelectedViaHotspotIds(row);
    if (!ids.length) continue;
    const key = [dayKey(row.date ?? row.itinerary_route_date), [...viaSet(row)].sort((a,b)=>a-b).join(',')].join('|');
    if (daySelections.has(key)) throw new Error('Ambiguous selected hotspot day. Please reopen Via Route before saving.');
    daySelections.set(key, ids);
  }
  const matched = new Set<string>();
  const routes = payload.routes.map(row => {
    const key = [dayKey(row.itinerary_route_date ?? row.date), [...viaSet(row)].sort((a,b)=>a-b).join(',')].join('|');
    const ids = daySelections.get(key);
    if (ids) matched.add(key);
    return { ...row, via_selected_hotspot_ids: ids ?? [] };
  });
  for (const key of daySelections.keys()) if (!matched.has(key)) {
    throw new Error('Selected Via Route hotspots do not match the itinerary day being saved. Reopen the Via Route popup.');
  }
  return { ...payload, routes };
};
