import { isTravelExpertUIAccount } from "@/services/accessControl";
/* Shared, chronological leg history. All leg content uses the normal itinerary controller. */
import React, { useEffect, useRef, useState } from "react";
import { ItineraryService } from "@/services/itinerary";
import { isItineraryDateExpired } from "../utils/itineraryDateStatus.utils";
import type { ItineraryDetailsResponse } from "../itinerary-details.types";

const EmbeddedItineraryDetails = React.lazy(async () => ({
  default: (await import("../../ItineraryDetailsController")).ItineraryDetails,
}));
export type PreviousLegItem = { plan: any; details: ItineraryDetailsResponse; actualQuoteId: string };
type PreviousLegHistoryProps = {
  startPlanId: number;
  journeyBackToListHref?: string;
  rootQuoteId: string;
  selectedLegIndex: number;
  expandedLegIndices?: number[];
  onLegCountChange: (count: number) => void;
  onPreviousLegsChange?: (legs: PreviousLegItem[]) => void;
  showDetails: boolean;
  readOnly?: boolean;
};

export function toggleItineraryLeg(visible: number[] | null, index: number): number[] {
  if (visible === null) return [index];
  const next = visible.includes(index) ? visible.filter(item => item !== index) : [...visible, index].sort((a,b) => a-b);
  return next.length ? next : [index];
}

export function getPreviousLegDayOffset(legs: PreviousLegItem[], index: number): number {
  return legs.slice(0,index).reduce((sum, item) => sum + Math.max(0,(item.details.days?.length ?? 1)-1),0);
}

export function ItineraryLegNavigation({ count, visible, onChange }: {
  count: number; visible: number[] | null; onChange: (indices: number[] | null) => void;
}) {
  if (count < 2) return null;
  return (
    <nav aria-label={isTravelExpertUIAccount() ? "Itinerary routes" : "Itinerary legs"} className="flex flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
      {Array.from({ length: count }, (_, index) => {
        const selected = visible === null || visible.includes(index);
        return <button key={index} type="button" aria-pressed={selected}
          onClick={() => onChange(toggleItineraryLeg(visible, index))}
          className={"inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold transition-colors " + (selected ? "border-[#c12987] bg-[#c12987] text-white" : "border-[#efb7df] bg-white text-[#c12987] hover:bg-[#fff5fb]")}>
          ↻ {isTravelExpertUIAccount() ? "Route" : "Leg"} {index + 1}
        </button>;
      })}
      <button type="button" aria-pressed={visible === null} onClick={() => onChange(null)}
        className="rounded-full border border-[#efb7df] bg-white px-3 py-1 text-xs font-semibold text-[#c12987] hover:bg-[#fff5fb]">Show All</button>
    </nav>
  );
}

export function PreviousLegHistory({ startPlanId, journeyBackToListHref, expandedLegIndices = [], onLegCountChange,
  onPreviousLegsChange, showDetails, readOnly = false }: PreviousLegHistoryProps) {
  const [legs, setLegs] = useState<PreviousLegItem[]>([]);
  const [loading, setLoading] = useState(Boolean(startPlanId));
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const callbacks = useRef({ onLegCountChange, onPreviousLegsChange });
  callbacks.current = { onLegCountChange, onPreviousLegsChange };
  useEffect(() => {
    let cancelled = false;
    setLegs([]); setError(null); setLoading(Boolean(startPlanId));
    callbacks.current.onLegCountChange(0);
    callbacks.current.onPreviousLegsChange?.([]);
    if (!startPlanId) return;
    void (async () => {
      try {
        const loaded: PreviousLegItem[] = [];
        const seen = new Set<number>();
        let planId = Number(startPlanId);
        while (planId > 0) {
          if (seen.has(planId)) throw new Error("Circular itinerary history");
          seen.add(planId);
          const source = await ItineraryService.getOne(planId);
          if (cancelled) return;
          const plan: any = source?.plan;
          const actualQuoteId = String(plan?.itinerary_quote_ID || plan?.itinerary_quote_id || plan?.quoteId || plan?.quote_id || "").trim();
          if (!plan || !actualQuoteId) throw new Error("Previous itinerary identity missing");
          const details = await ItineraryService.getDetails(actualQuoteId);
          if (cancelled) return;
          if (!details || Number(details.planId) !== planId) throw new Error("Previous itinerary identity mismatch");
          loaded.push({ plan, details, actualQuoteId });
          planId = Number(plan.continued_from_plan_ID || plan.continuedFromPlanId || 0);
        }
        const chronological = loaded.reverse();
        setLegs(chronological);
        callbacks.current.onLegCountChange(chronological.length);
        callbacks.current.onPreviousLegsChange?.(chronological);
      } catch (err) {
        if (cancelled) return;
        console.error("Failed to load previous itinerary history", err);
        setError("Unable to load previous itinerary details.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [startPlanId, retry]);
  if (loading) return <div role="status" className="p-4 text-sm text-slate-500">Loading previous itinerary details...</div>;
  if (error) return <div role="alert" className="p-4 text-sm text-red-600">{error} <button type="button" className="underline" onClick={() => setRetry(n => n+1)}>Retry</button></div>;
  if (!showDetails) return null;
  return <>{legs.map((leg, index) => {
    if (!expandedLegIndices.includes(index)) return null;
    const offset = getPreviousLegDayOffset(legs, index);
    const legReadOnly = Boolean(readOnly || leg.details.isConfirmed === true || Number(leg.details.confirmed_itinerary_plan_ID || 0)>0 || isItineraryDateExpired(leg.details));
    return <section key={leg.details.planId} aria-label={(isTravelExpertUIAccount() ? "Route " : "Leg ") + (index + 1)} className="min-w-0">
      <React.Suspense fallback={<div role="status" className="p-4 text-sm text-slate-500">Loading {isTravelExpertUIAccount() ? "Route" : "Leg"} {index+1}...</div>}>
        <EmbeddedItineraryDetails quoteIdOverride={leg.actualQuoteId} embeddedLeg dayDisplayOffset={offset}
          legNumber={index+1} journeyBackToListHref={journeyBackToListHref} readOnly={legReadOnly} presentationMode={legReadOnly ? "confirmed" : "standard"} />
      </React.Suspense>
    </section>;
  })}</>;
}
export default PreviousLegHistory;
