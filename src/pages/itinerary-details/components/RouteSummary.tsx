import { Button } from "@/components/ui/button";
import type { RouteMetrics } from "@/services/itinerary";
import { clock } from "../utils/smartAddTime";

export type RouteView = "before" | "after" | "compare";
export function RouteSwitch({ changed, temporary, view, onChange }: {
  changed: boolean; temporary?: boolean; view: RouteView; onChange: (value: RouteView) => void;
}) {
  if (!changed) return <h3 className="text-sm font-semibold">Selected Route</h3>;
  const names = { before: temporary ? "Current Route" : "Previous Route", after: temporary ? "Proposed Route" : "Selected Route", compare: "Compare" };
  return <div role="group" aria-label="Route version" className="flex flex-wrap gap-1">
    {(["before", "after", "compare"] as const).map(id => <Button key={id} size="sm" type="button"
      aria-pressed={view === id} onClick={() => onChange(id)} variant={view === id ? "default" : "outline"}>{names[id]}</Button>)}
  </div>;
}

function minutes(n: number | null) {
  if (n == null) return "—";
  const m = Math.round(Math.abs(n));
  return (n < 0 ? "−" : "") + (m >= 60 ? Math.floor(m / 60) + "h " : "") + m % 60 + "m";
}

export function RouteSummary({ metrics }: { metrics: RouteMetrics }) {
  return <dl className="grid grid-cols-2 gap-3 rounded-xl bg-violet-50 p-3 text-xs text-violet-950 sm:grid-cols-3 xl:grid-cols-5">
    {[
      ["Distance", metrics.km == null ? "—" : metrics.km.toFixed(2) + " km"],
      ["Driving time", minutes(metrics.driveMinutes)], ["Waiting", minutes(metrics.waitingMinutes)],
      ["Arrival", metrics.arrival == null ? "—" : clock(metrics.arrival)],
      ["Margin to cutoff", minutes(metrics.marginMinutes)],
    ].map(([key, value]) => <div key={key}><dt>{key}</dt>
      <dd className={`mt-1 text-sm font-semibold tabular-nums ${value.startsWith("−") ? "text-red-700" : ""}`}>{value}</dd>
    </div>)}
  </dl>;
}
