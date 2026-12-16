type RankedHotspot = { priority?: unknown; hotspotPriority?: unknown; hotspot_priority?: unknown };

/** Display policy only: leave the original available-hotspot collection intact. */
export function fitHereHotspotRank(hotspot: RankedHotspot): number {
  const rank = Number(hotspot.priority ?? hotspot.hotspotPriority ?? hotspot.hotspot_priority);
  return Number.isInteger(rank) && rank > 0 ? rank : Number.POSITIVE_INFINITY;
}

export function fitHerePriorityView<T extends RankedHotspot>(
  hotspots: readonly T[], enabled: boolean, expanded: boolean, search: string,
): { cards: readonly T[]; canToggle: boolean } {
  if (!enabled || search.trim()) return { cards: hotspots, canToggle: false };
  const top: T[] = [], more: T[] = [];
  for (const hotspot of hotspots) {
    (fitHereHotspotRank(hotspot) <= 3 ? top : more).push(hotspot);
  }
  // Keep the upstream availability order (previewable before added/closed) within each group.
  return { cards: expanded ? [...top, ...more] : top, canToggle: more.length > 0 };
}
