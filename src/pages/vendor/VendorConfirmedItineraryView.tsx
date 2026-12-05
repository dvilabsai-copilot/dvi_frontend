// DVI_VENDOR_CONFIRMED_DETAIL_V4: Vendor-only read-only itinerary details.
// Other login roles continue using the existing ItineraryDetailsRouter.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CarFront, Loader2, MapPin, RefreshCw, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { vendorBookingActions, type VendorConfirmedItineraryDetail } from '@/services/vendorBookingActions';

const readableDate = (value: string | null | undefined) => {
  if (!value) return 'Not specified';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const readableTime = (value: string | null | undefined) => {
  if (!value) return '';
  const raw = String(value);
  const match = /(?:T|^)(\d{2}:\d{2})(?::\d{2})?/.exec(raw);
  return match ? match[1] : '';
};

export function VendorConfirmedItineraryView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const confirmedId = Number(id);
  const [details, setDetails] = useState<VendorConfirmedItineraryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!Number.isSafeInteger(confirmedId) || confirmedId <= 0) {
      setDetails(null); setError('Invalid confirmed itinerary ID.'); setLoading(false); return;
    }
    setLoading(true); setError('');
    try {
      const result = await vendorBookingActions.getConfirmedItinerary(confirmedId, signal);
      if (signal?.aborted) return;
      if (!result || !Array.isArray(result.days)) throw new Error('The confirmed itinerary response is incomplete.');
      setDetails(result);
    } catch (cause) {
      if (signal?.aborted) return;
      setDetails(null);
      setError(cause instanceof Error ? cause.message : 'Unable to load this confirmed itinerary.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [confirmedId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" type="button" onClick={() => navigate('/confirmed-itinerary')}><ArrowLeft className="mr-2 h-4 w-4" /> Back to Confirmed Itineraries</Button>
        <Button variant="outline" type="button" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">Vendor · Confirmed Itinerary</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">{details ? details.bookingId : 'Booking details'}</h1>
        <p className="mt-1 text-sm text-slate-500">Read-only confirmed travel schedule for your assigned booking.</p>
      </div>
      {loading && <div role="status" className="flex items-center gap-3 rounded-lg border bg-white px-5 py-10 text-slate-600"><Loader2 className="h-5 w-5 animate-spin" /> Loading confirmed itinerary…</div>}
      {error && !loading && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800"><p className="font-semibold">Unable to open confirmed itinerary</p><p className="mt-2">{error}</p><Button type="button" variant="outline" className="mt-4" onClick={() => void load()}>Try again</Button></div>}
      {!loading && details && <>
        <Card className="border-violet-100 shadow-sm"><CardContent className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="mb-2 text-xs font-semibold uppercase text-slate-500"><CalendarDays className="mr-1 inline h-4 w-4" /> Arrival</p><p className="font-semibold text-slate-900">{readableDate(details.startDate)}</p></div>
          <div><p className="mb-2 text-xs font-semibold uppercase text-slate-500"><CalendarDays className="mr-1 inline h-4 w-4" /> Departure</p><p className="font-semibold text-slate-900">{readableDate(details.endDate)}</p></div>
          <div><p className="mb-2 text-xs font-semibold uppercase text-slate-500"><UserRound className="mr-1 inline h-4 w-4" /> Primary Customer</p><p className="font-semibold text-slate-900">{details.primaryCustomer || 'Not specified'}</p></div>
          <div><p className="mb-2 text-xs font-semibold uppercase text-slate-500"><CarFront className="mr-1 inline h-4 w-4" /> Assigned Vendor</p><p className="font-semibold text-slate-900">{details.vendorName}</p></div>
        </CardContent></Card>
        {/* DVI_VENDOR_FULL_SAFE_DETAILS_V14: vendor operational itinerary, no pricing or margin fields. */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="border-slate-200 shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-base">Travel and passengers</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
            <div><span className="font-semibold">Arrival:</span> {details.arrivalLocation || 'Not specified'} · {readableDate(details.arrivalAt)} {readableTime(details.arrivalAt)}</div>
            {details.arrivalTransport && <div><span className="font-semibold">Arrival transport:</span> {details.arrivalTransport}</div>}
            <div><span className="font-semibold">Departure:</span> {details.departureLocation || 'Not specified'} · {readableDate(details.departureAt)} {readableTime(details.departureAt)}</div>
            {details.departureTransport && <div><span className="font-semibold">Departure transport:</span> {details.departureTransport}</div>}
            <div><span className="font-semibold">Guests:</span> {details.travellers.adults} adults, {details.travellers.children} children, {details.travellers.infants} infants</div>
            <div><span className="font-semibold">Trip:</span> {details.totalDays || details.days.length} days · {details.totalNights} nights</div>
          </CardContent></Card>
          <Card className="border-slate-200 shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-base">Booking instructions</CardTitle></CardHeader><CardContent className="text-sm text-slate-700 whitespace-pre-wrap break-words">
            {details.specialInstructions || 'No special instructions have been recorded.'}
          </CardContent></Card>
        </div>
        {!details.days.length && <Card><CardContent className="p-6 text-sm text-amber-800">No confirmed route days have been saved for this booking.</CardContent></Card>}
        <div className="space-y-4">
          {details.days.map((day, idx) => <Card key={`${day.routeId}-${idx}`} className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="border-b bg-gradient-to-r from-violet-50 to-pink-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-lg text-slate-900">Day {day.day}</CardTitle><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-700">{readableDate(day.date)}</span></div>
              <p className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-700"><MapPin className="h-4 w-4 shrink-0 text-violet-600" /> {day.from || 'Arrival'} <span aria-hidden="true">→</span> {day.to || 'Next destination'}</p>
              {(day.routeStartTime || day.routeEndTime || day.distanceKm) && <p className="mt-1 text-xs text-slate-600">{day.routeStartTime && <span>Start {readableTime(day.routeStartTime)} </span>}{day.routeEndTime && <span>· End {readableTime(day.routeEndTime)} </span>}{day.distanceKm && <span>· Distance {day.distanceKm}</span>}</p>}
            </CardHeader>
            <CardContent className="space-y-5 p-5">
              <div><h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">Route & sightseeing</h2>
                {day.stops.length ? <ol className="space-y-3 border-l-2 border-violet-100 pl-5">
                  {day.stops.map((stop, index) => <li key={`${stop.id}-${index}`} className="relative rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <span className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 border-white bg-violet-600" />
                    <div className="flex flex-wrap justify-between gap-2"><p className="font-medium text-slate-900">{stop.name}</p>{readableTime(stop.time) && <span className="text-xs font-semibold text-violet-700">{readableTime(stop.time)}{readableTime(stop.endTime) ? ` – ${readableTime(stop.endTime)}` : ''}</span>}</div>
                    {(stop.viaLocation || stop.distanceKm) && <p className="mt-1 text-xs text-slate-500">{stop.viaLocation ? 'Via: ' + stop.viaLocation : ''}{stop.distanceKm ? ' · Travel distance: ' + stop.distanceKm : ''}</p>}
                  </li>)}
                </ol> : <p className="text-sm text-slate-500">No sightseeing stops have been saved for this route day.</p>}
              </div>
              {day.hotels.length > 0 && <div className="border-t border-slate-100 pt-4"><h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">Confirmed stay</h2><div className="grid gap-2 sm:grid-cols-2">{day.hotels.map((hotel, h) => <div key={h} className="rounded-lg border border-violet-100 bg-violet-50/50 px-4 py-3"><p className="font-semibold text-slate-900">{hotel.name}</p><p className="mt-1 text-xs text-slate-500">{hotel.location}</p>{(hotel.checkIn || hotel.checkOut || hotel.rooms > 0) && <p className="mt-1 text-xs text-slate-600">{hotel.checkIn ? 'Check-in: ' + readableDate(hotel.checkIn) : ''}{hotel.checkOut ? ' · Check-out: ' + readableDate(hotel.checkOut) : ''}{hotel.rooms > 0 ? ' · Rooms: ' + hotel.rooms : ''}</p>}</div>)}</div></div>}
            </CardContent>
          </Card>)}
        </div>
      </>}
    </div>
  );
}
