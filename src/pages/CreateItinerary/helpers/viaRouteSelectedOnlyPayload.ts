/** Map the user's checkboxes to the correct saved itinerary day, before saving. */
type RouteLike = {
  itinerary_route_date?: string;
  date?: string;
  no_of_days?: number;
  day?: number;
  via_routes?: Array<{ itinerary_via_location_ID?: number }>;
  via_hotspot_selections?: Record<string, number[]>;
  via_selected_hotspot_ids?: number[];
  via_selected_hotspot_groups?: Record<string, number[]>;
};
const dayKey = (date: unknown) => {
  const value = String(date ?? '').trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value.slice(0, 10);
};
const viaSet = (row: RouteLike) => new Set((row.via_routes || [])
  .map(v => Number(v.itinerary_via_location_ID)).filter(v => Number.isSafeInteger(v) && v > 0));

/** Persist exact per-Via checkbox location, including the case where a hotspot matches two vias. */
export const selectedGroupsForRoute = (row: RouteLike): Record<string, number[]> => {
  const vias = viaSet(row);
  const groups: Record<string, number[]> = {};
  for (const [key, values] of Object.entries(row.via_hotspot_selections ?? {})) {
    if (!vias.has(Number(key))) continue;
    if (!Array.isArray(values)) throw new Error('Invalid Via Route hotspot checkbox group.');
    const ids = [...new Set(values.map(Number))];
    if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Invalid Via Route hotspot checkbox ID.');
    if (ids.length) groups[String(Number(key))] = ids;
  }
  return groups;
};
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
  const daySelections = new Map<string, { ids: number[]; groups: Record<string, number[]> }>();
  for (const row of draftRows) {
    const ids = explicitSelectedViaHotspotIds(row);
    if (!ids.length) continue;
    const key = [dayKey(row.date ?? row.itinerary_route_date), [...viaSet(row)].sort((a,b)=>a-b).join(',')].join('|');
    if (daySelections.has(key)) throw new Error('Ambiguous selected hotspot day. Please reopen Via Route before saving.');
    daySelections.set(key, { ids, groups: selectedGroupsForRoute(row) });
  }
  const matched = new Set<string>();
  const routes = payload.routes.map(row => {
    const key = [dayKey(row.itinerary_route_date ?? row.date), [...viaSet(row)].sort((a,b)=>a-b).join(',')].join('|');
    const selection = daySelections.get(key);
    if (selection) matched.add(key);
    return { ...row, via_selected_hotspot_ids: selection?.ids ?? [],
      via_hotspot_selections: selection?.groups ?? {} };
  });
  for (const key of daySelections.keys()) if (!matched.has(key)) {
    throw new Error('Selected Via Route hotspots do not match the itinerary day being saved. Reopen the Via Route popup.');
  }
  return { ...payload, routes };
};
/** Restore the edit API's per-Via groups without losing any saved day-level IDs.
 * Older single-Via responses can be reconstructed safely. Ambiguous data must
 * not become AUTO mode just because the editor failed to hydrate it. */
export function restoreViaHotspotSelections(row: RouteLike): Record<string, number[]> {
  const raw = row.via_selected_hotspot_ids;
  if (raw != null && !Array.isArray(raw)) throw new Error('Saved Via Route hotspot selections are invalid.');
  const ids = [...new Set((raw ?? []).map(Number))];
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0) || ids.length > 25) throw new Error('Saved Via Route hotspot selections are invalid.');
  const vias = viaSet(row);
  if (!ids.length) return {};
  const saved = row.via_hotspot_selections;
  const groups: Record<string, number[]> = {};
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    for (const [key, values] of Object.entries(saved)) {
      if (!vias.has(Number(key)) || !Array.isArray(values)) continue;
      const chosen = [...new Set(values.map(Number))];
      if (chosen.some(id => !ids.includes(id))) throw new Error('Saved Via Route hotspot groups do not match the itinerary.');
      if (chosen.length) groups[key] = chosen;
    }
  } else if (vias.size === 1) {
    groups[String([...vias][0])] = ids;
  }
  const restored = explicitSelectedViaHotspotIds({ ...row, via_hotspot_selections: groups });
  if (restored.length !== ids.length || ids.some(id => !restored.includes(id))) {
    throw new Error('Saved Via Route hotspot groups could not be restored. Reopen the itinerary after refreshing the backend.');
  }
  return groups;
}
