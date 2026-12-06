type DateAndTime = { date: string | null; time: string | null };
type TravelEvent = DateAndTime & { location: string; mode: "flight" | "train" | "road" };
type TimedVisit = { name: string; start: string | null; end: string | null };

export type Commitments = {
  arrival: TravelEvent;
  pickup: DateAndTime;
  departure: TravelEvent;
  reportBy: DateAndTime;
  days: {
    day: number;
    date: string | null;
    overnightDestination: string | null;
    hotelCutoff: string | null;
    lunch: { start: string; end: string } | null;
    via: string[];
    activities: TimedVisit[];
    manualVisits: TimedVisit[];
  }[];
};

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const formatDate = (date: string | null) => date ? dateFormat.format(new Date(`${date}T00:00:00Z`)) : null;
const formatTime = (time: string | null) => time ? timeFormat.format(new Date(`2000-01-01T${time}:00Z`)) : null;

function dateAndTime({ date, time }: DateAndTime) {
  return [formatDate(date), formatTime(time)].filter(Boolean).join(" · ") || "Unavailable";
}

function timeRange(start: string | null, end: string | null) {
  return [formatTime(start), formatTime(end)].filter(Boolean).join(" – ");
}

export function TripAdvisorCommitments({ value, error }: { value: Commitments | null; error: string }) {
  const departureLabel = value?.departure.mode === "flight" ? "Flight departure" :
    value?.departure.mode === "train" ? "Train departure" : "Trip departure";
  const deadlineLabel = value?.departure.mode === "flight" ? "Airport report by" :
    value?.departure.mode === "train" ? "Station report by" : "Final-day cutoff";
  const overnights = value?.days.filter(day => day.overnightDestination !== null) ?? [];
  const cutoff = overnights[0]?.hotelCutoff;
  const sharedCutoff = cutoff && overnights.every(day => day.hotelCutoff === cutoff);
  const events = value ? [
    { label: "Arrival", time: value.arrival },
    ...(overnights.length ? [{ label: "Hotel cutoffs", time: sharedCutoff ? formatTime(cutoff) : "See daily cutoffs" }] : []),
    { label: deadlineLabel, time: value.reportBy },
    { label: departureLabel, time: value.departure },
  ] : [];

  const fixedDays = value?.days.filter(day => day.overnightDestination || day.lunch ||
    day.via.length || day.activities.length || day.manualVisits.length) ?? [];

  return <section aria-label="Fixed trip commitments" className="mb-4 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <h2 className="text-sm font-semibold text-slate-950">Fixed trip commitments</h2>
      <p className="text-xs text-slate-600">Saved quotation · India time</p>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
    {!value && !error && <p role="status" className="mt-2 text-sm text-slate-600">Reading the saved quotation…</p>}
    {value && <>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-[repeat(4,minmax(0,1fr))]">
        {events.map(event => <div key={event.label}>
          <dt className="text-xs text-slate-600">{event.label}</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-950">
            {typeof event.time === "string" || event.time === null ? event.time ?? "Unavailable" : dateAndTime(event.time)}
          </dd>
        </div>)}
      </dl>
      <details className="mt-3 border-t border-slate-200 pt-2 text-sm text-slate-700">
        <summary className="cursor-pointer font-medium text-slate-800">Daily cutoffs and fixed plans</summary>
        <div className="mt-2 space-y-2">
          {value.arrival.location && <p>Arrival point · {value.arrival.location}</p>}
          {value.pickup.time && <p>Pickup · {dateAndTime(value.pickup)}</p>}
          {value.departure.location && <p>Departure point · {value.departure.location}</p>}
          {fixedDays.map(day => <div key={day.day} className="border-t border-slate-200 pt-2">
            <h3 className="font-medium">Day {day.day}{day.date ? ` · ${formatDate(day.date)}` : ""}</h3>
            <ul className="mt-1 space-y-1">
              {day.overnightDestination && <li>{day.overnightDestination} hotel cutoff · {formatTime(day.hotelCutoff) ?? "Unavailable"}</li>}
              {day.lunch && <li>Fixed lunch · {timeRange(day.lunch.start, day.lunch.end)}</li>}
              {day.via.length > 0 && <li>Required via stops · {day.via.join(" → ")}</li>}
              {[...day.activities, ...day.manualVisits].map(({ name, start, end }, index) =>
                <li key={index}>{name}{start || end ? ` · ${timeRange(start, end)}` : ""}</li>)}
            </ul>
          </div>)}
        </div>
      </details>
    </>}
  </section>;
}
