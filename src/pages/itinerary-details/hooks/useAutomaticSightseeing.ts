import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";
import type { AutomaticSightseeingRun, ItineraryDetailsResponse } from "../itinerary-details.types";

export function useAutomaticSightseeing(itinerary: ItineraryDetailsResponse | null,
  setItinerary: Dispatch<SetStateAction<ItineraryDetailsResponse | null>>, readOnly: boolean) {
  const quote = itinerary?.quoteId;
  const run = itinerary?.automaticOptimization?.run;
  const pending = run?.state === "queued" || run?.state === "running";
  const names = useRef(new Map<number, Map<number, string>>());
  const improvement = useRef<number | null>(null);
  const submitting = useRef(false);
  const [isRequestingImprovement, setIsRequestingImprovement] = useState(false);
  const canImprove = Boolean(quote && itinerary?.planId && itinerary.automaticOptimization?.enabled && !readOnly);
  const canScheduleSelected = Boolean(canImprove && itinerary?.automaticOptimization?.selectionEnabled !== false);

  const notify = useCallback((result: AutomaticSightseeingRun) => {
    if (improvement.current === result.id) {
      improvement.current = null;
      if (result.state === "blocked") {
        toast.error(result.reason || "Sightseeing optimization could not finish.");
      } else if (result.issue) {
        toast.info(`${result.issue} See Learn for details.`);
      } else if (result.applied) {
        toast.success("The improved sightseeing schedule was saved.");
      } else {
        toast.info(result.usedAi ? "AI found no valid improvement. The saved schedule was kept." :
          "The saved schedule was kept. See Learn for details.");
      }
      return;
    }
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
      timeout = setTimeout(check, Date.now() < deadline ? 3000 : 15_000);
    };
    timeout = setTimeout(check, 1500);
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [quote, run?.id, pending, readOnly, notify, setItinerary]);

  const scheduleSelectedSightseeing = useCallback(async (planId: number, routeId: number, selection: { id: number; name: string }[]) => {
    if (!quote || !planId || !routeId || !canScheduleSelected) return false;
    const result = await ItineraryService.addAutomaticSightseeing(planId, routeId, selection.map(item => item.id));
    names.current.set(result.id, new Map(selection.map(item => [item.id, item.name])));
    if (result.state === "finished" || result.state === "blocked") notify(result);
    else {
      setItinerary(current => current?.quoteId === quote && current.automaticOptimization
        ? { ...current, automaticOptimization: { ...current.automaticOptimization, run: result } } : current);
      toast.info("Scheduling selected hotspots. The saved itinerary remains available.");
    }
    return true;
  }, [quote, canScheduleSelected, notify, setItinerary]);

  const improveSightseeingWithAi = useCallback(async () => {
    if (!canImprove || pending || submitting.current || !itinerary?.planId) return;
    submitting.current = true;
    setIsRequestingImprovement(true);
    try {
      const result = await ItineraryService.improveSightseeingWithAi(itinerary.planId);
      improvement.current = result.id;
      setItinerary(current => current?.quoteId === quote && current.automaticOptimization
        ? { ...current, automaticOptimization: { ...current.automaticOptimization, run: result } } : current);
      toast.info("Checking the sightseeing schedule for improvements.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sightseeing optimization could not start.");
    } finally {
      submitting.current = false;
      setIsRequestingImprovement(false);
    }
  }, [canImprove, itinerary?.planId, pending, quote, setItinerary]);

  return { canScheduleSelected, scheduleSelectedSightseeing, improveSightseeingWithAi, isImproving: pending || isRequestingImprovement };
}
