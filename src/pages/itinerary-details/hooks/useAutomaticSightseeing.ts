import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";
import type { AutomaticSightseeingRun, ItineraryDetailsResponse } from "../itinerary-details.types";

export function useAutomaticSightseeing(itinerary: ItineraryDetailsResponse | null,
  setItinerary: Dispatch<SetStateAction<ItineraryDetailsResponse | null>>, readOnly: boolean) {
  const quote = itinerary?.quoteId;
  const run = itinerary?.automaticOptimization?.run;
  const pending = run?.state === "queued" || run?.state === "running";
  const names = useRef(new Map<number, Map<number, string>>());

  const notify = useCallback((result: AutomaticSightseeingRun) => {
    const selection = names.current.get(result.id);
    if (!selection) return;
    names.current.delete(result.id);
    if (result.state === "blocked") {
      toast.error(result.reason || "The requested visits could not be scheduled.");
      return;
    }
    const label = (ids: number[]) => ids.map(id => selection.get(id) ?? `#${id}`).join(", ");
    if (result.placed?.length) toast.success(`Scheduled ${label(result.placed)}.`);
    if (result.missing?.length) toast.info(`Could not fit ${label(result.missing)}. See Learn for details.`);
  }, []);

  useEffect(() => {
    if (!quote || !run?.id || !pending || readOnly) return;
    const id = run.id;
    const controller = new AbortController();
    const deadline = Date.now() + 180_000;
    let timeout: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const result = await ItineraryService.getAutomaticSightseeing(quote, id, controller.signal);
        if (controller.signal.aborted) return;
        if (result?.state === "finished" || result?.state === "blocked") {
          notify(result);
          // Refresh the saved quote once, after the write has a terminal outcome.
          const details = await ItineraryService.getDetails(quote);
          if (!controller.signal.aborted) setItinerary(current => current?.quoteId === quote ? details as ItineraryDetailsResponse : current);
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (Date.now() < deadline) timeout = setTimeout(check, 3000);
    };
    timeout = setTimeout(check, 1500);
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [quote, run?.id, pending, readOnly, notify, setItinerary]);

  return useCallback(async (planId: number, routeId: number, selection: { id: number; name: string }[]) => {
    if (!quote || !planId || !routeId || readOnly || !itinerary?.automaticOptimization?.enabled) return false;
    const result = await ItineraryService.addAutomaticSightseeing(planId, routeId, selection.map(item => item.id));
    names.current.set(result.id, new Map(selection.map(item => [item.id, item.name])));
    if (result.state === "finished" || result.state === "blocked") notify(result);
    else {
      setItinerary(current => current?.quoteId === quote
        ? { ...current, automaticOptimization: { enabled: true, run: result } } : current);
      toast.info("Scheduling selected hotspots. The saved itinerary remains available.");
    }
    return true;
  }, [quote, readOnly, itinerary?.automaticOptimization?.enabled, notify, setItinerary]);
}
