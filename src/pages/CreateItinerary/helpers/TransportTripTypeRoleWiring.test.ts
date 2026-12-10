// @vitest-environment jsdom
// Source-wiring regression check; not a substitute for browser E2E.
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const root = new URL('../', import.meta.url);
const plans = [
  'TravelExpertItineraryPlanBlock.tsx',
  'AgentExpertItineraryPlanBlock.tsx',
];

describe('Trip Type wiring in Create Itinerary', () => {
  for (const file of plans) {
    it(file + ' gates controls to vehicle-only Create Itinerary', () => {
      const source = readFileSync(new URL(file, root), 'utf8');
      expect(source).toContain('pageMode === "create-itinerary"');
      expect(source).toContain('itineraryPreference === "vehicle"');
      expect(source).toContain('hideTravelExpertCabsDetails && (');
      expect(source).toContain('<TransportTripTypeControl');
      expect(source).toContain('transportRouting.changeTripType');
      expect(source).toContain('transportRouting.changeArrival');
      expect(source).toContain('transportRouting.changeDeparture');
    });
  }
  it('has Travel Expert, Agent, Admin and Accounts role mappings', () => {
    const te = readFileSync(new URL(plans[0], root), 'utf8');
    const agent = readFileSync(new URL(plans[1], root), 'utf8');
    expect(te).toContain('USER_ROLES.TRAVEL_EXPERT');
    expect(agent).toContain('USER_ROLES.AGENT');
    expect(agent).toContain('USER_ROLES.ADMIN');
    expect(agent).toContain('actualItineraryDisplayRole === USER_ROLES.ACCOUNTS');
  });
});
