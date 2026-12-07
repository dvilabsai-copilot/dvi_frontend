import { AttemptTimelinePreview } from "@/components/itinerary/manual-fit/ManualFitHerePreviewDialog";
import type { LearnComparison, LearnTimeline } from "@/services/itinerary";

const clock = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

export function SightseeingDayTimeline({ timeline, label, changes = [] }: {
  timeline: LearnTimeline; label: string; changes?: LearnComparison["days"][number]["changes"];
}) {
  if (!timeline.stops.length) return <p className="text-sm text-slate-600">No timeline was recorded for this day.</p>;
  const mapped = timeline.stops.map(stop => ({
    hotspotId: stop.id,
    type: stop.kind,
    name: stop.name,
    timeRange: stop.start != null && stop.end != null ? `${clock(stop.start)}–${clock(stop.end)}` : "",
    operatingHours: stop.windows?.map(window => `${clock(window.start)}–${clock(window.end)}`).join(", "),
    isProtected: stop.fixed,
    changeLabel: changes.find(change => change.name === stop.name && change.type !== "omitted")?.type,
  }));
  return (
    <>
      {timeline.road && <p className="mt-1 text-xs tabular-nums text-slate-600">
        {timeline.road.minutes} min driving · {timeline.road.km.toFixed(1)} km
      </p>}
      <AttemptTimelinePreview rows={mapped} label={label} wrap />
    </>
  );
}

export function LearnTimelineComparison({ comparison }: { comparison: LearnComparison }) {
  const { before, after, days, decisionId, saved, rolledBack, reason } = comparison;
  const reviewedLabel = saved ? (rolledBack ? "AI-reviewed timeline (rolled back)" : "AI-improved itinerary (saved)") : "AI-reviewed proposal (not saved)";
  const explanation = saved ? (rolledBack ? "Why it was originally saved" : "Why this plan was saved") : "Why the saved itinerary was kept";

  return (
    <div className="min-w-0 space-y-5">
      <p className="text-xs font-medium text-slate-600">AI review #{decisionId}</p>
      {days.map(({ day, date, rules, baseline, reviewed, changes }) => {
        const baselineLabel = rules ? "DVi system proposal" : "Saved itinerary before AI";
        return (
          <section key={day} className="min-w-0 space-y-4" aria-label={`Day ${day} timeline comparison`}>
            <p className="text-sm font-medium text-slate-600">Day {day} · {date}</p>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{baselineLabel}</h3>
              <SightseeingDayTimeline timeline={baseline} label={`Day ${day} ${baselineLabel}`} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{reviewedLabel}</h3>
              <SightseeingDayTimeline timeline={reviewed} label={`Day ${day} ${reviewedLabel}`} changes={changes} />
            </div>
          </section>
        );
      })}
      <section className="border-t border-slate-200 pt-4" aria-label={explanation}>
        <h3 className="text-sm font-semibold text-slate-900">{explanation}</h3>
        <p className="mt-1 text-sm text-slate-700">{reason}</p>
        {before && after && (
          <p className="mt-2 text-sm tabular-nums text-slate-700">
            Compared with the saved itinerary for the full run, driving time went from {before.minutes} to {after.minutes} min
            and distance from {before.km.toFixed(1)} to {after.km.toFixed(1)} km.
          </p>
        )}
        {days.some(day => day.changes.length > 0) && (
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {days.flatMap(day => day.changes).filter((change, index, changes) =>
              changes.findIndex(item => item.name === change.name && item.type === change.type) === index,
            ).map(change => (
              <li key={`${change.name}-${change.type}`}><span className="font-medium">{change.name}</span> · {change.type}. {change.reason}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
