import { describe, expect, it } from 'vitest';
import { buildFitHereAnchorForTimelineRow } from './fitHereAnchorBuilder.utils';
const leisure = { type: 'break', location: 'Leisure / Shopping Time', timeRange: '08:00 AM - 11:00 AM' };
const travel = { type: 'travel', to: 'Trivandrum Airport', timeRange: '11:00 AM - 01:00 PM' };
const options = { getSegmentLabel: (row: any) => row?.name || '', getSegmentTime: (row: any) => row?.timeRange || '', isStartSegment: (row: any) => row?.type === 'start', isAttractionSegment: (row: any) => row?.type === 'attraction', findNextAttraction: () => null, getAttractionHotspotId: () => null, getAttractionRouteHotspotId: () => null } as any;
const day = (eligible?: boolean, overrides: any = {}) => ({ departure: 'Kovalam', arrival: 'Trivandrum Airport', segments: [leisure, travel], airportLeisureFitHereEligible: eligible, ...overrides }) as any;
describe('API-owned airport leisure Fit Here eligibility', () => {
  it('offers the special anchor when the API explicitly permits it', () => {
    expect(buildFitHereAnchorForTimelineRow(day(true), 0, options)?.anchorIntent).toBe('AFTER_START');
  });
  it('does not guess eligibility from names or times, including a late arrival', () => {
    expect(buildFitHereAnchorForTimelineRow(day(false), 0, options)).toBeNull();
    expect(buildFitHereAnchorForTimelineRow(day(undefined), 0, options)).toBeNull();
    expect(buildFitHereAnchorForTimelineRow(day(false, { segments: [leisure, { ...travel, timeRange: '11:00 AM - 02:30 PM' }] }), 0, options)).toBeNull();
    expect(buildFitHereAnchorForTimelineRow(day(false, { arrival: 'Trivandrum Air Port', segments: [leisure, { ...travel, to: 'Trivandrum Air Port' }] }), 0, options)).toBeNull();
  });
  it('leaves ordinary attraction anchors unchanged when API leisure eligibility is false', () => {
    expect(buildFitHereAnchorForTimelineRow(day(false, { segments: [{ type: 'attraction', name: 'Existing visit' }, travel] }), 0, options)?.anchorIntent).toBe('AFTER_ATTRACTION');
  });
});
