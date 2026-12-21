import type { ElasticReviewResponse } from '@/services/elasticSmartAddContract';
import type { MapStop } from '../components/ProposedRouteMap';

export function routeMap(day: ElasticReviewResponse['days'][number], legs?: NonNullable<ElasticReviewResponse['maps']>[number]['legs']) {
  if (!legs?.length || legs.length !== day.stops.length) return null;
  const point = (coordinate: [number, number] | undefined) =>
    coordinate ? { lon: coordinate[0], lat: coordinate[1] } : null;
  const stops: MapStop[] = [
    {
      kind: 'start',
      name: day.pickup ?? 'Pickup',
      hotspotId: null,
      point: point(legs[0].coordinates[0]),
      start: day.start,
      end: day.start,
      incoming: null,
    },
  ];
  for (const [index, item] of day.stops.entries()) {
    const kind = item.kind === 'end' || item.kind === 'fixed' || item.kind === 'via' || item.kind === 'lunch' ? item.kind : 'visit';
    stops.push({
      kind,
      name: item.name,
      hotspotId: item.id,
      point: point(legs[index].coordinates.at(-1)),
      start: item.start,
      end: item.end,
      incoming: { start: item.departPrevious, end: item.arrive, km: item.km },
    });
  }
  return { stops, legs };
}
