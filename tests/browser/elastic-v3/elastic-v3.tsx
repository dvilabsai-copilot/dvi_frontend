import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SmartAddAction } from '@/pages/itinerary-details/components/SmartAddDialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import { smartAdd, type Capability } from '@/services/smartAdd';
import '@/index.css';

function App() {
  const search = new URLSearchParams(location.search);
  const plan = Number(search.get('plan')), route = Number(search.get('route'));
  const day = Number(search.get('day') ?? 1);
  const [capability, setCapability] = useState<Capability>();
  const [busy, setBusy] = useState(false);
  const load = async () => setCapability(await smartAdd.capability(plan, AbortSignal.timeout(5000)));
  useEffect(() => { void load(); }, [plan]);
  return <main className="p-6">
    <h1 className="mb-3 text-xl font-semibold">Synthetic itinerary</h1>
    {capability && <SmartAddAction day={day} route={route} disabled={false} workflow={{
      plan, undo: capability.undo, staySmartAddV2: capability.staySmartAddV2, elasticSmartAddV3: capability.elasticSmartAddV3,
      elasticUsage: capability.elasticUsage, busy,
      async commitElastic(routeId, review, input) {
        setBusy(true);
        try { await elasticSmartAdd.confirm(plan, routeId, review, input); await load(); return true; }
        finally { setBusy(false); }
      },
      async commit(routeId, id, undo) {
        setBusy(true);
        try { await smartAdd.commit(plan, routeId, id, undo); await load(); return true; }
        finally { setBusy(false); }
      },
    }} />}
  </main>;
}
createRoot(document.getElementById('app')!).render(<App />);
