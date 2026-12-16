import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";
import { smartAdd, type Capability, type Review, type Suggestions } from "@/services/smartAdd";
import type { ItineraryDetailsResponse } from "../itinerary-details.types";

const key = (ids: number[]) => [...ids].sort((a,b) => a-b).join(",");
const message = (e: unknown) => e instanceof Error && e.message && !/internal server|failed to fetch|not found/i.test(e.message)
  ? e.message : "Could not verify the full route. Reopen Smart Add to check the latest quotation.";

export function useSmartAdd(itinerary: ItineraryDetailsResponse | null,
  setItinerary: Dispatch<SetStateAction<ItineraryDetailsResponse | null>>, readOnly: boolean) {
  const plan = Number(itinerary?.planId);
  const quote = itinerary?.quoteId;
  const [capability, setCapability] = useState<Capability & { plan: number }>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const state = itinerary?.automaticOptimization?.run?.state;
  const blocked = !plan || !quote || readOnly || state === "running" || state === "queued";
  useEffect(() => {
    setCapability(undefined);
    if (blocked) return;
    const controller = new AbortController();
    smartAdd.capability(plan, controller.signal).then(value => {
      if (!controller.signal.aborted && value.enabled) setCapability({ ...value, plan });
    }).catch(() => {});
    return () => controller.abort();
  }, [plan, blocked, quote]);

  if (blocked || capability?.plan !== plan) return null;
  return { plan, undo: capability.undo, busy, async commit(route: number, id: number, undo: boolean) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    const scroll = window.scrollY;
    try {
      const result = await smartAdd.commit(plan, route, id, undo);
      setCapability(current => current?.plan === plan ? { ...current, undo: undo ? null : { routeId: route, applicationId: result.id } } : current);
      try {
        const updated = await ItineraryService.getDetails(quote).catch(() => ItineraryService.getDetails(quote));
        setItinerary(current => current?.planId === itinerary?.planId ? updated as ItineraryDetailsResponse : current);
        requestAnimationFrame(() => window.scrollTo(0, scroll));
        toast.success(undo ? "Original day restored." : "Additions saved. You can undo them from this day.");
      } catch {
        toast.warning("The change was saved. Reload this quotation to see the updated timeline and totals.");
      }
      return true;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  } };
}
export type SmartWorkflow = NonNullable<ReturnType<typeof useSmartAdd>>;

export function useSmartSelection(plan: number, route: number) {
  const [data, setData] = useState<Suggestions>();
  const [review, setReview] = useState<Review | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);
  const [revision, setRevision] = useState(0);
  const version = useRef(0);
  const cache = useRef(new Map<string, Review>());
  const active = useRef<AbortController>();
  const timer = useRef<number>();
  function cancel() {
    version.current++;
    active.current?.abort();
    window.clearTimeout(timer.current);
  }
  useEffect(() => {
    cancel();
    const controller = active.current = new AbortController();
    setPending(true);
    setError("");
    setData(undefined);
    setReview(null);
    setSelected([]);
    cache.current.clear();
    smartAdd.suggestions(plan, route, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setSelected(result.recommendedIds);
      setReview(result.initial);
      if (result.initial?.feasible) cache.current.set(key(result.initial.selectedHotspotIds), result.initial);
    }).catch(e => { if (!controller.signal.aborted) setError(message(e)); })
      .finally(() => { if (!controller.signal.aborted) setPending(false); });
    return cancel;
  }, [plan, route, revision]);

  function choose(ids: number[]) {
    if (!data) return;
    cancel();
    const sequence = version.current;
    setSelected(ids);
    setReview(null);
    setError("");
    const cached = cache.current.get(key(ids));
    if (cached?.expiresAt && Date.parse(cached.expiresAt) > Date.now() + 30000) {
      setReview(cached);
      setPending(false);
      return;
    }
    setPending(!!ids.length);
    if (!ids.length) return;
    timer.current = window.setTimeout(async () => {
      const controller = active.current = new AbortController();
      try {
        const response = await smartAdd.preview(plan, route, data.sessionId, ids, sequence, controller.signal);
        if (version.current !== sequence) return;
        if (response.requestVersion !== sequence || key(response.selectedHotspotIds) !== key(ids)) throw new Error("Selection changed. Refresh this preview.");
        setReview(response);
        if (response.feasible) cache.current.set(key(ids), response);
      } catch (e) {
        if (version.current === sequence) setError(message(e));
      } finally {
        if (version.current === sequence) setPending(false);
      }
    }, 320);
  }

  useEffect(() => {
    if (!review?.expiresAt) return;
    const timeout = window.setTimeout(() => {
      setError("This review expired. Refresh the suggestions before saving.");
      setReview(null);
    }, Math.max(0, Date.parse(review.expiresAt) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [review]);

  const valid = !error && !pending && !!selected.length && review?.feasible && review.after &&
    review.fingerprint && key(review.selectedHotspotIds) === key(selected);
  return { data, review, selected, pending, error, choose, reviewId: valid ? review.reviewId : undefined,
    reload: () => setRevision(n => n+1), fail: (e: unknown) => { cache.current.clear(); setReview(null); setError(message(e)); } };
}
