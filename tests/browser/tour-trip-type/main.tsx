/** Browser-only harness: renders the REAL shared production control in each role context.
 * The normal role component wiring is checked separately with the existing source tests.
 * No login, backend or database access is required by this smoke harness. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TransportTripTypeControl } from '../../../src/pages/CreateItinerary/TransportTripTypeControl';
import type { TransportTripType } from '../../../src/pages/CreateItinerary/helpers/useTransportTripRouting';

const labels = {
  'accounts': 'Accounts',
  'travel-expert': 'Travel Expert',
  'agent': 'Agent',
  'super-admin': 'Super Admin',
} as const;
const params = new URLSearchParams(location.search);
const maybeRole = params.get('panel') || 'travel-expert';
const role = Object.prototype.hasOwnProperty.call(labels, maybeRole) ? maybeRole as keyof typeof labels : 'travel-expert';
const maybeTrip = params.get('trip');
const startingTrip: TransportTripType = maybeTrip === 'local' || maybeTrip === 'transfer' ? maybeTrip : 'outstation';

function Fixture() {
  const [tripType, setTripType] = useState<TransportTripType>(startingTrip);
  return <main style={{ maxWidth: 840, padding: 16, margin: '0 auto', fontFamily: 'Arial, sans-serif', boxSizing: 'border-box' }}>
    <h1>{labels[role]}</h1>
    <div data-dvi-transport-trip-row="true">
      <div data-field="agentId">
        <label htmlFor="partner" className="dvi-transport-trip-type-label">Partner</label>
        <select id="partner" style={{ width: '100%', minHeight: 36, border: '1px solid #e5d7eb', borderRadius: 8, padding: '0 8px' }}>
          <option>Select Existing Partner</option>
        </select>
      </div>
      <div className="dvi-trip-type-stack">
        <TransportTripTypeControl
          value={tripType}
          onChange={setTripType}
          explicitModesEnabled={params.has('explicitModes') ? true : undefined}
        />
      </div>
    </div>
    <output data-testid="trip-mode" aria-label="Saved trip type">{tripType}</output>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);
