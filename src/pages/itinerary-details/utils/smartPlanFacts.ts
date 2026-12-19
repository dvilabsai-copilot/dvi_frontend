import type { ElasticPreviewDay, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';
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
