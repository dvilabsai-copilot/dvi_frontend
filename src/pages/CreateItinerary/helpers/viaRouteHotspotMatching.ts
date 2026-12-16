import type { HotspotListItem } from "@/services/hotspotService";

/** Only exact location associations count; never fuzzy-match a hotspot name. */
export function normalizeViaHotspotKey(value: string): string {
  return String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/** Build once per hotspot load so 25 Via Route rows do not repeatedly rescan the master. */
export function buildViaHotspotIndex(hotspots: HotspotListItem[]): Map<string, HotspotListItem[]> {
  const index = new Map<string, HotspotListItem[]>();
  for (const hotspot of hotspots) {
    // From Location and To Location are both configured associations in Hotspot master.
    const linkedLocations = new Set([...hotspot.places, ...hotspot.toPlaces].map(normalizeViaHotspotKey).filter(Boolean));
    for (const location of linkedLocations) {
      const existing = index.get(location) ?? [];
      existing.push(hotspot);
      index.set(location, existing);
    }
  }
  const rankedPriority = (hotspot: HotspotListItem) =>
    hotspot.priority > 0 && Number.isFinite(hotspot.priority) ? hotspot.priority : Number.POSITIVE_INFINITY;
  for (const matches of index.values()) {
    matches.sort((a, b) => rankedPriority(a) - rankedPriority(b)
      || a.name.localeCompare(b.name, "en", { sensitivity: "base" })
      || a.id.localeCompare(b.id, "en", { numeric: true }));
  }
  return index;
}

/** Priority VALUES 1, 2 or 3 are shown by default; other exact-linked matches remain selectable. */
export function splitViaHotspotsByPriority(items: readonly HotspotListItem[]): {
  priority: HotspotListItem[]; additional: HotspotListItem[];
} {
  const priority: HotspotListItem[] = [], additional: HotspotListItem[] = [];
  for (const item of items) {
    const rank = item.priority;
    (Number.isInteger(rank) && rank >= 1 && rank <= 3 ? priority : additional).push(item);
  }
  return { priority, additional };
}

/** Same limit as explicitSelectedViaHotspotIds in viaRouteSelectedOnlyPayload.ts. */
export const MAX_VIA_HOTSPOTS_PER_DAY = 25;

/** Count unique positive IDs across ACTIVE routes, not old/deleted Via selections. */
export function countActiveViaHotspots(activeViaIds: readonly string[], groups: Readonly<Record<string, readonly number[]>>): number {
  return new Set(activeViaIds.flatMap(id => groups[id] ?? [])
    .filter(id => Number.isSafeInteger(id) && id > 0)).size;
}

/** Never silently truncate a bulk selection. Allow removals even from an over-limit restored draft. */
export function canUpdateViaHotspots(activeViaIds: readonly string[], groups: Readonly<Record<string, readonly number[]>>, viaId: string, nextIds: readonly number[]): boolean {
  const before = countActiveViaHotspots(activeViaIds, groups);
  const after = countActiveViaHotspots(activeViaIds, { ...groups, [viaId]: nextIds });
  return after <= MAX_VIA_HOTSPOTS_PER_DAY || after < before;
}
