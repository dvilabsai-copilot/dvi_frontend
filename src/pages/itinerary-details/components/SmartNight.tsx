import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { NightOffer, NightPreview, NightReceipt, NightRequest } from '@/services/elasticSmartAddContract';
import { Timeline, Margin } from './SmartPlan';
import { dateLabel } from '../utils/smartPlanFacts';

type Offer = NightOffer & { fingerprint: string };
export function NightChoice({
  plan,
  route,
  proof,
  optionNumber,
  review,
}: {
  plan: number;
  route: number;
  proof: NightRequest;
  optionNumber: number;
  review: (offer: Offer) => void;
}) {
  const [result, setResult] = useState<NightPreview>();
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);
  async function check() {
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const next = await elasticSmartAdd.night(plan, route, proof, controller.signal);
      if (!controller.signal.aborted) setResult(next);
    } catch {
      if (!controller.signal.aborted)
        setResult({
          reason: 'Could not confirm access and rates for the revised dates. Refresh the quote and retry.',
        });
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="sa-card sa-option" aria-label="Add one night">
      <div className="sa-line">
        {'fingerprint' in (result ?? {}) && <strong>Option {optionNumber}</strong>}
        <strong>Add one night</strong>
      </div>
      <p>Check a longer stay with updated dates, room availability and charges.</p>
      <Button disabled={busy} variant="outline" onClick={() => void check()}>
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
            <Button variant="outline" onClick={() => review(result)}>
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
}: {
  plan: number;
  route: number;
  proof: NightRequest;
  offer: Offer;
  back: () => void;
  busy: boolean;
  setBusy: (v: boolean) => void;
}) {
  const [receipt, setReceipt] = useState<NightReceipt>();
  const [error, setError] = useState('');
  const [dates, setDates] = useState(false);
  const [price, setPrice] = useState(false);
  const [expired, setExpired] = useState(Date.parse(offer.expiresAt) <= Date.now());
  const operation = useRef(crypto.randomUUID());
  const active = useRef(false);
  useEffect(() => {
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
  return (
    <section className="sa-review" data-revision={busy || receipt ? 'active' : undefined}>
      <header className="sa-head">
        <div>
          <DialogTitle>Review Selected Plan</DialogTitle>
          <DialogDescription>
            One extra night · {dateLabel(offer.from)} to {dateLabel(offer.newEnd)}
          </DialogDescription>
        </div>
      </header>
      <div className="sa-scroll">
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
        {offer.days.map((d) => (
          <section className="sa-card" key={d.date}>
            <h3>
              {dateLabel(d.date)} · {d.destination}
            </h3>
            <Timeline day={d} />
            <Margin day={d} />
          </section>
        ))}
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
              Back to options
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
