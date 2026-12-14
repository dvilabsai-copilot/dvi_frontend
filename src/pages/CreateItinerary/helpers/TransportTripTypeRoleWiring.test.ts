// @vitest-environment jsdom
// Source-wiring regression check; not a substitute for browser E2E.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const planPath = (file: string) => resolve(process.cwd(), 'src', 'pages', 'CreateItinerary', file);
const plans = [
  'TravelExpertItineraryPlanBlock.tsx',
  'AgentExpertItineraryPlanBlock.tsx',
];

describe('Trip Type wiring in Create Itinerary', () => {
  for (const file of plans) {
    it(file + ' gates controls to vehicle-only Create Itinerary', () => {
      const source = readFileSync(planPath(file), 'utf8');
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
    const te = readFileSync(planPath(plans[0]), 'utf8');
    const agent = readFileSync(planPath(plans[1]), 'utf8');
    expect(te).toContain('USER_ROLES.TRAVEL_EXPERT');
    expect(agent).toContain('USER_ROLES.AGENT');
    expect(agent).toContain('USER_ROLES.ADMIN');
    expect(agent).toContain('actualItineraryDisplayRole === USER_ROLES.ACCOUNTS');
  });
});
