import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticUsageResponse } from '@/services/elasticSmartAddContract';
import { forecastElastic, usdFromNano } from '../utils/elasticQuoteCost';

export function ElasticQuoteUsage({ plan, route, close }: { plan: number; route: number; close: () => void }) {
  const [data, setData] = useState<ElasticUsageResponse>();
  const [error, setError] = useState('');
  const [scope, setScope] = useState<'revision' | 'family'>('revision');
  const [model, setModel] = useState('gpt-6-luna');
  const [placements, setPlacements] = useState(1);
  const [rankings, setRankings] = useState(1);
  const [fx, setFx] = useState(90);
  useEffect(() => {
    const controller = new AbortController();
    elasticSmartAdd.usage(plan, route, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Unable to load API usage for this quotation.');
    });
    return () => controller.abort();
  }, [plan, route]);
  const tally = data?.[scope];
  const rate = data?.rates.find(item => item.model === model);
  const estimate = rate ? forecastElastic(rate, placements, rankings) : null;
  const formatInr = (nano: string, exchange: number) => (Number(nano) / 1e9 * exchange).toLocaleString('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 6,
  });
  return <section className="space-y-3 rounded-lg border p-3" aria-label="Elastic Smart Add API cost">
    <div className="flex justify-between"><h3 className="font-semibold">Elastic Smart Add API usage</h3>
      <Button variant="ghost" size="sm" onClick={close}>Close usage</Button></div>
    {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading usage…</p>}
    {data && tally && <>
      <div className="flex gap-2">
        <Button size="sm" variant={scope === 'revision' ? 'default' : 'outline'} onClick={() => setScope('revision')}>This revision</Button>
        <Button size="sm" variant={scope === 'family' ? 'default' : 'outline'} onClick={() => setScope('family')}>All revisions</Button>
      </div>
      <p className="text-sm">{tally.unknown ? 'Known subtotal' : 'Estimated billed usage'} · {usdFromNano(tally.knownNanoUsd)}
        {data.fx && ' · ' + formatInr(tally.knownNanoUsd, data.fx.inrPerUsd)}</p>
      {data.fx && <p className="text-xs text-slate-600">FX {data.fx.inrPerUsd} INR/USD · {data.fx.source} · {data.fx.date}</p>}
      {tally.unknown > 0 && <p className="text-sm text-amber-900">
        {tally.unknown} unpriced attempts · Budget reserved {usdFromNano(tally.unresolvedNanoUsd)}
      </p>}
      <p className="text-sm">{tally.attempts} provider attempts · {tally.localReuses} local reuses · {tally.adopted} adopted recommendations</p>
      <p className="text-sm">{tally.input} input tokens · {tally.cachedRead} cached reads · {tally.cacheWrite} cache writes · {tally.output} output tokens</p>
      <p className="text-sm">Quote budget {usdFromNano(data.budgetNanoUsd)} · {data.callLimit} attempts</p>
      <ul className="list-disc pl-5 text-sm">
        {data.breakdown.filter(row => scope === 'family' || row.revision).map((row, index) => <li key={index}>
          {row.operation} · {row.mode} · {row.model} · {row.attempts} attempts · {usdFromNano(row.knownNanoUsd)}
          {row.unknown ? ' known subtotal' : ''}
        </li>)}
      </ul>
      <fieldset className="grid gap-2 rounded border p-2 text-sm">
        <legend className="px-1 font-medium">What-if forecast</legend>
        <p>Placement assumes 4,500 input and 650 output tokens. Ranking assumes 2,500 input and 350 output tokens.</p>
        <label>Model <select value={model} className="rounded border p-1" onChange={event => setModel(event.target.value)}>
          {data.rates.map(item => <option key={item.model}>{item.model}</option>)}
        </select></label>
        <label>Placement calls <input type="number" min={0} max={100} value={placements} onChange={event => setPlacements(Number(event.target.value))} /></label>
        <label>Ranking calls <input type="number" min={0} max={100} value={rankings} onChange={event => setRankings(Number(event.target.value))} /></label>
        <label>Assumed INR per USD <input type="number" min={0.01} step={0.01} value={fx} onChange={event => setFx(Number(event.target.value))} /></label>
        {estimate !== null && <output>Per quote {usdFromNano(String(estimate))}
          {fx > 0 && ' · ' + formatInr(String(estimate), fx)}</output>}
      </fieldset>
    </>}
  </section>;
}
