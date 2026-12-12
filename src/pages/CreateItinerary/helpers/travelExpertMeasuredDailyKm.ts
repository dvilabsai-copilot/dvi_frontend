/** Travel Expert only: verify actual road kilometres before the 450 km/day save guard. */
export type TravelExpertKmResult = {
  error: string;
  lookupWarnings: string[];
  /** Distances newly resolved from the stored direct-route API, keyed by route identity. */
  resolvedDirectKm: Map<string, number>;
};

type RouteLike = {
  source?: unknown;
  location_name?: unknown;
  next?: unknown;
  next_visiting_location?: unknown;
  date?: unknown;
  itinerary_route_date?: unknown;
  day?: unknown;
  no_of_days?: unknown;
  via?: unknown;
  via_route?: unknown;
  via_routes?: unknown;
  no_of_km?: unknown;
  distance_km?: unknown;
};

const normalized = (value: unknown) => String(value ?? "").trim();

const calendarKey = (value: unknown, day: unknown) => {
  const raw = normalized(value);
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return `day:${normalized(day)}`;
};

export const travelExpertRouteKey = (row: RouteLike): string =>
  [
    calendarKey(row.date ?? row.itinerary_route_date, row.day ?? row.no_of_days),
    normalized(row.source ?? row.location_name).toLowerCase(),
    normalized(row.next ?? row.next_visiting_location).toLowerCase(),
  ].join("\u0000");

export const applyResolvedTravelExpertKm = <T extends { routes?: unknown }>(
  payload: T,
  resolved: ReadonlyMap<string, number>,
): T => {
  if (!resolved.size || !Array.isArray(payload?.routes)) return payload;
  return {
    ...payload,
    routes: payload.routes.map((route: RouteLike) => {
      const measured = resolved.get(travelExpertRouteKey(route));
      if (measured === undefined) return route;
      const current = Number(route.no_of_km ?? route.distance_km);
      if (Number.isFinite(current) && current > 0) return route;
      return { ...route, no_of_km: measured };
    }),
  };
};

/** Resolver must return a measured *road* distance; 0/missing are not usable for different places. */
export async function validateTravelExpertDailyKm(
  rows: readonly RouteLike[],
  resolveDirectKm: (source: string, destination: string) => Promise<unknown>,
): Promise<TravelExpertKmResult> {
  const resolvedDirectKm = new Map<string, number>();
  const totalsByDate = new Map<string, number>();
  const requestCache = new Map<string, Promise<unknown>>();
  const lookupWarnings: string[] = [];
  const failure = (error: string): TravelExpertKmResult => ({ error, lookupWarnings: [], resolvedDirectKm: new Map() });

  for (const row of rows) {
    const source = normalized(row.source ?? row.location_name);
    const destination = normalized(row.next ?? row.next_visiting_location);
    const day = normalized(row.day ?? row.no_of_days) || "?";
    const via = (Array.isArray(row.via_routes) && row.via_routes.length > 0) ||
      Boolean(normalized(row.via ?? row.via_route));
    if (!source || !destination) {
      if (via) return failure(`Day ${day}: Source or destination is missing for the selected Via Route.`);
      continue; // Existing required-field validation handles unfinished direct rows.
    }

    const raw = row.no_of_km ?? row.distance_km;
    const textKm = normalized(raw).replace(/,/g, "");
    let km = textKm ? Number(textKm) : Number.NaN;
    const samePlace = source.toLowerCase() === destination.toLowerCase();
    const missing = !textKm || (Number.isFinite(km) && km === 0 && !samePlace);

    if (!via && missing) {
      const key = `${source.toLowerCase()}\u0000${destination.toLowerCase()}`;
      if (!requestCache.has(key)) requestCache.set(key, Promise.resolve().then(() => resolveDirectKm(source, destination)));
      try {
        const measured = await requestCache.get(key);
        km = Number(measured);
      } catch {
        lookupWarnings.push(`Day ${day}. The road distance from ${source} to ${destination} could not be checked by the Locations service.`);
        continue;
      }
      if (!Number.isFinite(km) || km <= 0) {
        lookupWarnings.push(`Day ${day}. The Locations service had no road distance from ${source} to ${destination}.`);
        continue;
      }
      const routeKey = travelExpertRouteKey(row);
      const previous = resolvedDirectKm.get(routeKey);
      if (previous !== undefined && previous !== km) return failure(`Day ${day}: Conflicting distances for the same direct route.`);
      resolvedDirectKm.set(routeKey, km);
    }

    if (!Number.isFinite(km) || km < 0 || (km === 0 && (via || !samePlace))) {
      return failure(`Day ${day}: Travel distance is missing or invalid for ${source} → ${destination}. Recalculate the route before saving.`);
    }
    const date = calendarKey(row.date ?? row.itinerary_route_date, row.day ?? row.no_of_days);
    const daily = (totalsByDate.get(date) ?? 0) + km;
    if (daily > 450) return failure(`Day ${day}: ${daily.toFixed(1)} km exceeds the 450 km daily limit. Shorten the route before saving.`);
    totalsByDate.set(date, daily);
  }

  return { error: "", lookupWarnings, resolvedDirectKm };
}
