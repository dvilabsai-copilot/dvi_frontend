import type { ElasticComparisonCard, ElasticPreviewDay, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
export type PlanOption = ElasticPreviewResponse['options'][number];
export type Labels = {
  names: Record<number, string>;
  photos: Record<number, string>;
  confirmed: number[];
  existing: number[];
};
export const dateLabel = (date?: string) => {
  if (!date || !/^\d{4}-\d\d-\d\d$/.test(date)) return date;
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};
export const duration = (m: number) =>
  m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
export const visits = (d: ElasticPreviewDay) => d.stops.filter((s) => s.id !== null);
export const visitTime = (d: ElasticPreviewDay) =>
  d.visitMinutes ?? visits(d).reduce((m, s) => m + s.end - s.start, 0);
export function restoredVisits(current: PlanOption | undefined, timing: PlanOption, labels: Labels) {
  if (!current || current.status === 'provisional' || timing.status === 'provisional') return [];
  const stops = new Map(timing.days.flatMap(day => visits(day).map(stop => [stop.venueId ?? stop.id!, stop.name])));
  return [...new Set([...current.removed.map(stop => stop.venueId), ...current.omitted])]
    .filter(venueId => stops.has(venueId))
    .map(venueId => labels.names[venueId] ?? stops.get(venueId)!);
}
export const comparisonChoices = [
  { kind: 'CURRENT_HOURS', number: 1, title: 'Current hours' },
  { kind: 'CHANGE_TIME', number: 2, title: 'Change start or return time' },
  { kind: 'EXTRA_NIGHT', number: 3, title: 'Add 1 Night (Recommended for Leisure)' },
] as const;

export function comparisonCards(preview: ElasticPreviewResponse | undefined): ElasticComparisonCard[] {
  return comparisonChoices.map(({ kind }) => {
    const card = preview?.comparisonCards?.find(candidate => candidate.kind === kind);
    if (card) return card;
    if (kind === 'EXTRA_NIGHT') return { kind, state: 'requires_check', optionIds: [] };
    // Older v3 deployments and in-flight snapshots still carry the exact option facts.
    const matches = preview?.options.filter(option =>
      Boolean(option.timeChanges.length || option.legacyRetiming) === (kind === 'CHANGE_TIME')) ?? [];
    const available = matches.filter(option => option.status !== 'provisional');
    return {
      kind,
      state: available.length ? 'available' : preview?.coverage === 'complete' && !matches.length ? 'unavailable' : 'unverified',
      optionIds: matches.map(option => option.optionId),
      preferredOptionId: (available.find(option => option.optionId === preview?.recommendedOptionId) ?? available[0])?.optionId,
    };
  });
}
export function source(id: number, labels: Labels, option?: PlanOption) {
  if (option?.moves.some((m) => m.venueId === id)) return 'Moved';
  if (labels.confirmed.includes(id)) return 'Confirmed';
  if (option?.included.includes(id)) return 'New';
  return labels.existing.includes(id) ? 'Existing' : 'Restored';
}
export function status(option?: PlanOption) {
  if (!option || option.status === 'provisional') return 'Details missing';
  if (option.omitted.length) return 'Some places left out';
  return option.status === 'needs_consent' ? 'Needs your approval' : 'Feasible';
}
