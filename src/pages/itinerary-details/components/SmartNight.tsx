import { useEffect, useRef, useState } from 'react';
import { BedDouble, CalendarDays, Loader2, Sparkles } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { elasticSmartAdd, type ElasticOpen } from '@/services/elasticSmartAdd';
import type { NightOffer, NightPreview, NightPriceComparison, NightReceipt, NightRequest } from '@/services/elasticSmartAddContract';
import { dateLabel, type Labels } from '../utils/smartPlanFacts';
import { MapBoundary } from './ElasticExactReview';
import { routeMap } from '../utils/elasticRouteMap';
import { ProposedRouteMap } from './ProposedRouteMap';
import { clock } from '../utils/smartAddTime';
import { SmartAddTimeline } from './SmartAddTimeline';
import { NightComparison, nightDateKey, nightRequestedIds, type NightApprovals, type NightOriginal } from './SmartNightComparison';

type Offer = NightOffer & { fingerprint: string };
const nightTitle = 'Add 1 Night (Recommended for Leisure)';
type NightConflict = { group: number | null; day?: number; date?: string; message: string };

function nightApplyBlock(error: unknown) {
  if (!(error instanceof ApiError)) return;
  const payload = error.payload as { code?: string; message?: string; details?: { conflicts?: NightConflict[] } } | null;
  if (payload?.code === 'SMART_ADD_NIGHT_HOTEL_ROUTE' && Array.isArray(payload.details?.conflicts)) {
    return { message: payload.message || 'The hotel options could not be fitted into the revised itinerary.',
      conflicts: payload.details.conflicts };
  }
}

function NightChanges({ offer, saved = false }: { offer: NightOffer; saved?: boolean }) {
  return <>
    {!saved && !!offer.movedVisits?.length && <ul className="space-y-1 rounded-lg bg-violet-50 p-3 text-sm">
      {offer.movedVisits.map(visit => <li key={visit.id}>{visit.name} moves from Day {visit.fromDay} to Day {visit.toDay}.</li>)}
    </ul>}
    {!!offer.pendingAdmissions?.length && <div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
      <strong>Admission pending</strong>
      {offer.pendingAdmissions.map(visit => <p key={visit.date + '/' + visit.id}>{visit.name} · {dateLabel(visit.date)}</p>)}
      <p>Confirm admission separately before the visit.</p>
    </div>}
    {!saved && offer.departurePickupFloor !== undefined && (
      <p className="text-sm">If the rebuilt hotel changes driving time, Apply may move airport-day pickup as early as {clock(offer.departurePickupFloor)} to keep the required airport arrival margin.</p>
    )}
  </>;
}

export function NightChoice({
  plan,
  route,
  proof,
  selected,
  select,
  checkRef,
  onResult,
  review,
  labels,
}: {
  plan: number;
  route: number;
  proof?: NightRequest;
  selected: boolean;
  select: () => void;
  checkRef: React.Ref<HTMLButtonElement>;
  onResult: (result: NightPreview | 'checking') => void;
  review: (offer: Offer) => void;
  labels?: Labels;
}) {
  const [result, setResult] = useState<NightPreview>();
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);

  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);
  const expiry = result && 'fingerprint' in result ? result.expiresAt : undefined;
  useEffect(() => {
    if (!expiry) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(expiry) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiry]);
  const stayCity = result?.routePlan?.routes.find(row => row.added)?.to;
  const admissionPending = !!(result && 'fingerprint' in result && result.pendingAdmissions?.length);
  async function check() {
    if (!proof || request.current) return;
    select();

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setExpired(false);
    setResult(undefined);
    onResult('checking');
    try {
      const next = await elasticSmartAdd.night(plan, route, proof, controller.signal);
      if (!controller.signal.aborted) {
        setResult(next);
        onResult(next);
        if ('fingerprint' in next && next.routePlan && Date.parse(next.expiresAt) > Date.now()) review(next);
      }
    } catch {
      if (!controller.signal.aborted) {
        const failure = {
          reason: 'Could not verify the revised routes. Refresh the quote and try again.',
        };
        setResult(failure);
        onResult(failure);
      }
    } finally {
      if (request.current === controller) request.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="sa-card sa-option" aria-label={'Option 3 · ' + nightTitle} data-level="night" data-active={selected}>
      <label className="sa-option-head">
        <input type="radio" name="route" checked={selected} onChange={select} disabled={!proof} />
        <span className="sa-option-number">Option 3</span>
        <strong>{nightTitle}</strong>
        <span className="sa-option-state">{expired ? 'Quote expired' : result ? 'reason' in result
          ? 'Unavailable' : admissionPending ? 'Admission pending' : 'Routes verified' : busy ? 'Checking routes…' : 'Check availability'}</span>
      </label>
      <div className="sa-line flex-wrap gap-2 rounded-lg bg-pink-50 p-2">
        <BedDouble size={18} aria-hidden />
        <p className="flex-1">For a relaxed experience, add 1 more night
          {stayCity ? ' at ' + stayCity : ' at your overnight destination'}
          {' and cover the places over 2 days.'}</p>
        <Button ref={checkRef} type="button" disabled={busy || !proof} className="sa-primary" onClick={() => void check()}>
          Add 1 Night
        </Button>
      </div>
      {busy && <p role="status">Checking opening hours, route times and overnight rest…</p>}
      {!busy && result && ('reason' in result ?
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{result.reason}</p> :
        !result.routePlan ? <p role="alert">The server returned an incomplete itinerary. Check again.</p> :
        <Button variant="outline" disabled={expired} onClick={() => review(result)}>Compare plans</Button>)}
    </section>
  );
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

function ExtraNightCosts({ pricing }: { pricing: NightPriceComparison }) {
  const { hotel, vehicle } = pricing;
  const rows = [
    ...(hotel?.before != null ? [{ name: 'Hotels · same package', before: hotel.before, after: hotel.after }] : []),
    ...(vehicle ? [{ name: 'Vehicle', ...vehicle }] : []),
  ];
  return <section aria-label="Extra-night cost" className="sa-card my-3 space-y-2">
    <h3>Extra-night cost</h3>
    {hotel && <p>{dateLabel(hotel.addedNight.date)} · {hotel.addedNight.name} · <strong>{inr.format(hotel.addedNight.amount)}</strong> for the added night.</p>}
    {!!rows.length && <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr>
          <th scope="col">Charge</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Change</th>
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.name} className="border-t">
          <th scope="row" className="py-2 font-medium">{row.name}</th>
          <td>{inr.format(row.before)}</td><td>{inr.format(row.after)}</td><td>{inr.format(row.after - row.before)}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {hotel?.before != null && vehicle && <p className="font-semibold">Hotel and vehicle change · {inr.format(
      hotel.after - hotel.before + vehicle.after - vehicle.before
    )}</p>}
    {hotel && hotel.before == null && <p className="text-sm">The previous itinerary has no verified rates for this same hotel package.</p>}
  </section>;
}

export function NightReview({
  plan,
  route,
  proof,
  offer,
  quote,
  original,
  back,
  busy,
  setBusy,
  labels,
  requested,
  edit,
  mapInitially,
}: {
  plan: number;
  route: number;
  proof: NightRequest;
  offer: Offer;
  quote?: string;
  original?: NightOriginal;
  back: () => void;
  busy: boolean;
  setBusy: (v: boolean) => void;
  labels: Labels;
  requested: number[];
  edit: () => void;
  mapInitially?: boolean;
}) {
  const [receipt, setReceipt] = useState<NightReceipt>();
  const [error, setError] = useState('');
  const [applyBlock, setApplyBlock] = useState<ReturnType<typeof nightApplyBlock>>();
  const [saved, setSaved] = useState<ElasticOpen>();
  const [restored, setRestored] = useState(false);
  const [expired, setExpired] = useState(!(Date.parse(offer.expiresAt) > Date.now()));
  const addedDay = offer.routePlan?.routes.find(row => row.added);
  const [dayIndex, setDayIndex] = useState(Math.max(0, offer.days.findIndex(day =>
    mapInitially ? day.day === addedDay?.day : day.day === (addedDay?.day ?? 1)-1)));
  const [approvals, setApprovals] = useState<NightApprovals>({night:false,schedule:false,admission:false});
  const [showMap, setShowMap] = useState(!!mapInitially);
  const title = useRef<HTMLHeadingElement>(null);
  const mapPanel = useRef<HTMLDivElement>(null);
  const operation = useRef(crypto.randomUUID());
  const active = useRef(false);
  const admissionPending = !!offer.pendingAdmissions?.length;
  const included = nightRequestedIds(offer,requested);
  const allIncluded = included.length === new Set(requested).size;
  const approved = approvals.night && approvals.schedule && (!admissionPending || approvals.admission);
  const canApply = !expired && !applyBlock && !!offer.routePlan && allIncluded && approved;
  useEffect(() => {
    title.current?.focus();
    const timer = setTimeout(() => setExpired(true), Math.max(0, Date.parse(offer.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [offer.expiresAt]);
  async function readSaved(next: NightReceipt, undo: boolean) {
    const data = await elasticSmartAdd.open(undo ? plan : next.child, undo ? route : next.addedRoute,
      { mode: 'stay', search: '', offset: 0 }, AbortSignal.timeout(20000));
    const index = data.beforeDays.findIndex(day => day.routeId === (undo ? route : next.addedRoute));
    if (index < 0) throw new Error('The saved itinerary could not be loaded. Refresh the saved routes.');
    setSaved(data);
    setDayIndex(index);
  }

  async function submit(action: 'apply' | 'undo' | 'refresh') {
    if (active.current || busy || (action === 'apply' && (receipt || !canApply || !(Date.parse(offer.expiresAt) > Date.now()))) ||
        (action !== 'apply' && !receipt)) return;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      if (action === 'apply') {
        const next = await elasticSmartAdd.applyNight(plan, route, {
          ...proof, confirmed: true, operationId: operation.current, fingerprint: offer.fingerprint,
          routePlan: offer.routePlan!,
        });
        setReceipt(next);
        await readSaved(next, false);
      } else if (action === 'undo') {
        await elasticSmartAdd.undoNight(plan, route, receipt!);
        setRestored(true);
        setSaved(undefined);
        await readSaved(receipt!, true);
      } else {
        await readSaved(receipt!, restored);
      }
    } catch (error) {
      const block = action === 'apply' ? nightApplyBlock(error) : undefined;
      setError(block?.message || (error instanceof Error && error.message ? error.message : 'The itinerary could not be refreshed. Try again.'));
      setApplyBlock(block);
      if (block) {
        const first = block.conflicts[0];
        const index = offer.days.findIndex(day => first?.date ? day.date === first.date : day.day === first?.day);
        if (index >= 0) setDayIndex(index);
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const day = offer.days[dayIndex];
  const map = day && routeMap(day, offer.maps?.find(candidate => nightDateKey(candidate.date) === nightDateKey(day.date))?.legs);
  useEffect(() => {
    if (showMap) mapPanel.current?.scrollIntoView?.({ block: 'start' });
  }, [showMap, day?.date]);
  const savedDay = saved?.beforeDays[dayIndex];
  if (receipt || busy) {
    const destination = restored ? quote : receipt?.quote;
    return (
      <section className="sa-review" data-revision="active">
        <header className="sa-head">
          <Sparkles />
          <div>
            <DialogTitle>{busy ? 'Rebuilding your itinerary…' : restored ? 'Previous itinerary restored' : 'Itinerary updated'}</DialogTitle>
            <DialogDescription>Option 3 · Saved routes</DialogDescription>
          </div>
        </header>
        <div className="sa-scroll" aria-busy={busy}>
          {busy ? <p role="status" className="sa-line p-5"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Rebuilding and refreshing your itinerary…</p> : (
            <>
              {error && <p role="alert">{error}</p>}
              {!restored && receipt && <>
                <NightChanges offer={{ ...offer, pendingAdmissions: receipt.pendingAdmissions ?? offer.pendingAdmissions }} saved />
                {receipt.priceComparison && <ExtraNightCosts pricing={receipt.priceComparison} />}
                {receipt.overallCost && <p className="sa-line px-3 py-2 font-semibold">Saved quote total · {
                  inr.format(Number(receipt.overallCost))
                }</p>}
              </>}
              {savedDay && saved && (
                <>
                  <nav className="sa-line mb-3" aria-label="Saved itinerary dates">
                    {saved.beforeDays.map((item, index) => (
                      <Button variant="outline" key={item.routeId} aria-pressed={index === dayIndex} onClick={() => setDayIndex(index)}>
                        Day {item.day} · {dateLabel(item.date)}
                      </Button>
                    ))}
                  </nav>
                  <SmartAddTimeline key={savedDay.routeId} dayNumber={savedDay.day} before={savedDay} review={null}
                    savedMap={{ plan: restored ? plan : receipt!.child, route: savedDay.routeId }}
                    reload={() => void submit('refresh')} showCosts={false} />
                </>
              )}
            </>
          )}
        </div>
        {!busy && (
          <footer className="sa-foot">
            {!saved && <Button variant="outline" onClick={() => void submit('refresh')}>Refresh saved routes</Button>}
            {!restored && <Button variant="outline" onClick={() => void submit('undo')}>Undo revision</Button>}
            {destination ? <Button asChild><a href={'/itinerary-details/' + encodeURIComponent(destination)}>Done</a></Button>
              : <Button onClick={back}>Done</Button>}
          </footer>
        )}
      </section>
    );
  }

  return (
    <section className="sa-review" data-revision={busy || receipt ? 'active' : undefined}>
      <header className="sa-head">
        <Sparkles />
        <div>
          <DialogTitle ref={title} tabIndex={-1}>Review &amp; Optimize Itinerary – Add 1 Night{addedDay?.to ? ' in '+addedDay.to : ''}</DialogTitle>
          <DialogDescription>
            Compare the original and revised itinerary · {dateLabel(offer.from)} to {dateLabel(offer.newEnd)}
          </DialogDescription>
        </div>
        <strong className="sa-pill">{error ? 'Apply failed' : expired ? 'Preview expired' : 'Route preview'}</strong>
      </header>
      {error && <div role="alert" className="mx-4 mt-3 rounded-md bg-red-50 px-4 py-3 text-sm text-red-900">
        <p>{error}</p>
        {!!applyBlock?.conflicts.length && <>
          <ul className="mt-1 list-inside list-disc">
            {applyBlock.conflicts.map((conflict, index) =>
              <li key={index}>{conflict.group != null && `Hotel option ${conflict.group} · `}{conflict.message}</li>)}
          </ul>
          <p className="mt-2">Return to Options to check a fresh preview after changing the saved timing or hotel.</p>
        </>}
      </div>}
      <div className="sa-scroll sn-scroll">
        <NightComparison plan={plan} route={route} offer={offer} original={original} labels={labels} requested={requested}
          dayIndex={dayIndex} setDayIndex={setDayIndex} approvals={approvals} setApprovals={setApprovals}
          expired={expired} applyBlocked={!!applyBlock} busy={busy} showMap={showMap} onMap={() => setShowMap(value=>!value)}
          mapContent={showMap && day ? map ? <div ref={mapPanel} data-review-map>
            <MapBoundary key={day.date}><ProposedRouteMap stops={map.stops} roads={map.legs} clock={clock} onRetry={back} expanded/></MapBoundary>
          </div> : <p>Map unavailable for this day.</p> : undefined}/>
      </div>
      <footer className="sa-foot">
        {expired && <strong>Preview expired</strong>}
        <Button variant="outline" onClick={back}>Back to Options</Button>
        <Button variant="outline" onClick={edit}>Edit Manually</Button>
        <span className="sn-review-status">{!allIncluded ? 'Not all requested places are included' : 'Routes verified · Approval required'}</span>
        <Button disabled={!canApply} className="sa-primary" onClick={() => void submit('apply')}>Apply Changes &amp; Update Itinerary</Button>
      </footer>
    </section>
  );
}
