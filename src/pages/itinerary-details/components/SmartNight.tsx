import { useEffect, useRef, useState } from 'react';
import { BedDouble, CalendarDays, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { NightOffer, NightPreview, NightReceipt, NightRequest } from '@/services/elasticSmartAddContract';
import { Timeline, Margin, Photo } from './SmartPlan';
import { dateLabel, duration, visits, visitTime, type Labels } from '../utils/smartPlanFacts';
import { MapBoundary } from './ElasticExactReview';
import { routeMap } from '../utils/elasticRouteMap';
import { ProposedRouteMap } from './ProposedRouteMap';
import { clock } from '../utils/smartAddTime';

type Offer = NightOffer & { fingerprint: string };
export function NightChoice({
  plan,
  route,
  proof,
  selected,
  select,
  checkRef,
  onOffer,
  review,
}: {
  plan: number;
  route: number;
  proof?: NightRequest;
  selected: boolean;
  select: () => void;
  checkRef: React.Ref<HTMLButtonElement>;
  onOffer: (offer?: Offer) => void;
  review: (offer: Offer) => void;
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
  async function check() {
    if (!proof || request.current) return;
    select();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setExpired(false);
    onOffer();
    try {
      const next = await elasticSmartAdd.night(plan, route, proof, controller.signal);
      if (!controller.signal.aborted) {
        setResult(next);
        if ('fingerprint' in next) onOffer(next);
      }
    } catch {
      if (!controller.signal.aborted)
        setResult({
          reason: 'Could not confirm access and rates for the revised dates. Refresh the quote and retry.',
        });
    } finally {
      if (request.current === controller) request.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="sa-card sa-option" aria-label="Option 3 · Add one night" data-level="night" data-active={selected}>
      <label className="sa-option-head">
        <input type="radio" name="route" checked={selected} onChange={select} disabled={!proof} />
        <span className="sa-option-number">Option 3</span>
        <strong>Add one night</strong>
        <span className="sa-option-state">{expired ? 'Quote expired' : result ? 'reason' in result
          ? 'Unavailable' : 'Availability and price checked' : 'Availability and price pending'}</span>
      </label>
      {proof && <p>Check a longer stay with updated dates, room availability and charges.</p>}
      <Button ref={checkRef} disabled={busy || !proof} variant="outline" onClick={() => void check()}>
        {busy ? 'Checking dates…' : 'Check availability and price'}
      </Button>
      {result &&
        !busy &&
        ('reason' in result ? (
          <p role="status">Needs a revised quote · {result.reason}</p>
        ) : (
          <>
            {result.hotel && (
              <p>{result.hotel.name} · {result.hotel.rooms} {result.hotel.rooms === 1 ? 'room' : 'rooms'} verified for {dateLabel(result.hotel.night)}</p>
            )}
            <p>
              Return {dateLabel(result.newEnd)} · {result.currency} {result.after} (change {result.delta})
            </p>
            <Button variant="outline" disabled={expired} onClick={() => review(result)}>
              View plan
            </Button>
          </>
        ))}
    </section>
  );
}

export function NightReview({
  plan,
  route,
  proof,
  offer,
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
  const [dates, setDates] = useState(false);
  const [price, setPrice] = useState(false);
  const [expired, setExpired] = useState(Date.parse(offer.expiresAt) <= Date.now());
  const [dayIndex, setDayIndex] = useState(Math.max(0, offer.days.findIndex(day => day.date === offer.hotel?.night)));
  const [showMap, setShowMap] = useState(!!mapInitially);
  const title = useRef<HTMLHeadingElement>(null);
  const mapPanel = useRef<HTMLDivElement>(null);
  const operation = useRef(crypto.randomUUID());
  const active = useRef(false);
  useEffect(() => {
    title.current?.focus();
    const timer = setTimeout(() => setExpired(true), Math.max(0, Date.parse(offer.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [offer.expiresAt]);
  async function submit() {
    if (active.current || busy || (!receipt && (!dates || !price || expired))) return;
    active.current = true;
    setBusy(true);
    setError('');
    try {
      if (receipt) {
        await elasticSmartAdd.undoNight(plan, route, receipt);
        window.location.reload();
      } else
        setReceipt(
          await elasticSmartAdd.applyNight(plan, route, {
            ...proof,
            confirmed: true,
            operationId: operation.current,
            fingerprint: offer.fingerprint,
          }),
        );
    } catch {
      setError('Could not verify the revision. Refresh the quote and check revision history before retrying.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  const day = offer.days[dayIndex];
  const stops = day ? visits(day) : [];
  const map = day && routeMap(day, offer.maps?.find(candidate => candidate.date === day.date)?.legs);
  useEffect(() => {
    if (showMap) mapPanel.current?.scrollIntoView?.({ block: 'start' });
  }, [showMap, day?.date]);
  return (
    <section className="sa-review" data-revision={busy || receipt ? 'active' : undefined}>
      <header className="sa-head">
        <Sparkles />
        <div>
          <DialogTitle ref={title} tabIndex={-1}>Review Selected Plan</DialogTitle>
          <DialogDescription>
            One extra night · {dateLabel(offer.from)} to {dateLabel(offer.newEnd)}
          </DialogDescription>
        </div>
        <strong className="sa-pill">{receipt ? 'Revision created' : expired ? 'Quote expired' : 'Approval required'}</strong>
      </header>
      <div className="sa-scroll">
        <div className="sa-summary">
          <CalendarDays size={19} /> {dateLabel(day?.date)}
          <BedDouble size={19} /> {offer.hotel?.name ?? day?.destination}
          <strong>Option 3 · Add one night</strong>
          <small>Dates and price checked</small>
        </div>
        {offer.days.length > 1 && (
          <nav className="sa-line" aria-label="Revised itinerary dates">
            {offer.days.map((item, index) => (
              <Button variant="outline" key={item.date} aria-pressed={index === dayIndex} onClick={() => setDayIndex(index)}>
                Day {item.day} · {dateLabel(item.date)}
              </Button>
            ))}
          </nav>
        )}
        {day && (
          <div className="sa-split">
            <section className="sa-card">
              <h3>Selected Places · {stops.length}</h3>
              {[false, true].map(isNew => {
                const places = stops.filter(stop => requested.includes(stop.venueId ?? stop.id!) === isNew);
                return places.length > 0 && (
                  <section key={String(isNew)}>
                    <h4 className={isNew ? 'sa-purple' : 'sa-blue'}>{isNew ? 'Requested to add' : 'Existing in itinerary'} · {places.length}</h4>
                    {places.map(stop => (
                      <div className="sa-item" key={stop.id}>
                        <Photo image={labels.photos[stop.id!] ?? labels.photos[stop.venueId ?? 0]} />
                        <div><strong>{stop.name}</strong><p>{duration(stop.end - stop.start)}</p></div>
                      </div>
                    ))}
                  </section>
                );
              })}
            </section>
            <section className="sa-card">
              <h3>Finalized Timeline</h3>
              <p>Visits {duration(visitTime(day))} · Drive {duration(day.roadMinutes)} · {day.roadKm.toFixed(2)} km</p>
              <Timeline day={day} />
              <Margin day={day} />
              {map ? (
                <Button variant="outline" onClick={() => setShowMap(value => !value)}>
                  {showMap ? 'Hide' : 'Show'} map for Day {day.day}
                </Button>
              ) : <p>Map unavailable for this day.</p>}
              {showMap && map && (
                <div ref={mapPanel} data-review-map>
                  <MapBoundary key={day.date}>
                    <ProposedRouteMap stops={map.stops} roads={map.legs} clock={clock} onRetry={back} expanded />
                  </MapBoundary>
                </div>
              )}
            </section>
          </div>
        )}
        <section className="sa-card">
          <h3>What changed</h3>
          <p>
            Return {dateLabel(offer.oldEnd)} → {dateLabel(offer.newEnd)} · {offer.nights} nights
          </p>
          <p>
            Quote total {offer.currency} {offer.before} → {offer.after} · Change {offer.delta}
          </p>
          {offer.hotel && <p>{offer.hotel.name} · {offer.hotel.rooms} {offer.hotel.rooms === 1 ? 'room' : 'rooms'} verified for {dateLabel(offer.hotel.night)}</p>}
          {offer.components && (
            <p>
              Hotel {offer.currency} {offer.components.before.hotel.toFixed(2)} → {offer.components.after.hotel.toFixed(2)}
              {' · '}Transport {offer.currency} {offer.components.before.vehicle.toFixed(2)} → {offer.components.after.vehicle.toFixed(2)}
            </p>
          )}
          <p>Valid until {new Date(offer.expiresAt).toLocaleString()}</p>
        </section>
        {!receipt && (
          <fieldset disabled={busy || expired}>
            <label className="sa-line">
              <input type="checkbox" checked={dates} onChange={(e) => setDates(e.target.checked)} />
              Approve this itinerary and revised dates
            </label>
            <label className="sa-line">
              <input type="checkbox" checked={price} onChange={(e) => setPrice(e.target.checked)} />
              Approve {offer.currency} {offer.after} for this revision
            </label>
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="sa-foot">
        {receipt ? (
          <>
            <Button variant="outline" disabled={busy} onClick={() => void submit()}>
              Undo revision
            </Button>
            <a href={'/itinerary-details/' + encodeURIComponent(receipt.quote)}>Open {receipt.quote}</a>
          </>
        ) : (
          <>
            {expired && <strong>Quote expired</strong>}
            <Button variant="outline" disabled={busy} onClick={back}>
              Back to Options
            </Button>
            <Button variant="outline" disabled={busy} onClick={edit}>
              Edit Manually
            </Button>
            <Button
              disabled={busy || !dates || !price || expired}
              className="sa-primary"
              onClick={() => void submit()}
            >
              Apply this plan
            </Button>
          </>
        )}
      </footer>
    </section>
  );
}
