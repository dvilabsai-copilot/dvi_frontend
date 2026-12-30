import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { ItineraryService } from "@/services/itinerary";
import { smartAdd, type Capability, type Review, type StayConsent, type Suggestions } from "@/services/smartAdd";
import type { ItineraryDetailsResponse } from "../itinerary-details.types";
import { elasticSmartAdd } from "@/services/elasticSmartAdd";
import type { ElasticConfirmInput } from "@/services/elasticSmartAddContract";

const key = (ids: number[]) => [...ids].sort((a,b) => a-b).join(",");
const message = (e: unknown) => e instanceof Error && e.message && !/internal server|failed to fetch|not found/i.test(e.message)
  ? e.message : "Could not verify the full route. Reopen Smart Add to check the latest quotation.";

function saveResponseUncertain(error: unknown) {
  if (error instanceof ApiError) return error.status === 408 || error.status >= 500;
  return error instanceof TypeError || (error instanceof Error && ["TimeoutError", "AbortError", "SyntaxError"].includes(error.name));
}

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
      if (!controller.signal.aborted && (value.enabled || value.undo)) setCapability({ ...value, plan });
    }).catch((error) => {
      if (!controller.signal.aborted && !(error instanceof ApiError && [401, 403].includes(error.status))) {
        setCapability({ plan, enabled: false });
      }
    });
    return () => controller.abort();
  }, [plan, blocked, quote]);

  if (blocked || capability?.plan !== plan) return null;
  return { plan, quote, itineraryCost: itinerary?.overallCost, itineraryDayDetails: itinerary?.days, itineraryDays: (itinerary?.days ?? []).map(d => ({ routeId: Number(d.id), day: Number(d.dayNumber), date: d.date, pickup: d.departure ?? '', destination: d.arrival ?? '' })).sort((a,b) => a.day - b.day), wholeTrip: capability.wholeTrip, staySmartAddV2: capability.staySmartAddV2,
    elasticSmartAddV3: capability.enabled ? capability.elasticSmartAddV3 : undefined, elasticUsage: capability.elasticUsage, undo: capability.undo, busy,
    async commitElastic(route: number, reviewId: string, input: ElasticConfirmInput) {
      if (submitting.current) return false;
      submitting.current = true;
      setBusy(true);
      const scroll = window.scrollY;
      try {
        const send = () => elasticSmartAdd.confirm(plan, route, reviewId, input);
        const read = () => smartAdd.capability(plan, AbortSignal.timeout(8_000)).catch(() => null);
        let applicationId: number;
        try {
          applicationId = (await send()).id;
        } catch (error) {
          if (!saveResponseUncertain(error)) throw error;
          const current = await read();
          if (current?.undo?.elasticReviewId === reviewId && current.undo.routeId === route) applicationId = current.undo.applicationId;
          else applicationId = (await send()).id;
        }
        setCapability(current => current?.plan === plan ? { ...current, undo: { routeId: route, applicationId, elasticReviewId: reviewId } } : current);
        try {
          const updated = await ItineraryService.getDetails(quote).catch(() => ItineraryService.getDetails(quote));
          setItinerary(current => current?.planId === itinerary?.planId ? updated as ItineraryDetailsResponse : current);
          requestAnimationFrame(() => window.scrollTo(0, scroll));
          toast.success("Route changes saved. You can undo them from this day.");
        } catch {
          toast.warning("The change was saved. Reload this quotation to see the updated timeline and totals.");
        }
        return true;
      } finally {
        submitting.current = false;
        setBusy(false);
      }
    },
    async commit(route: number, id: number, undo: boolean, approvedRemovals?: number[], consent?: StayConsent) {
    if (submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    const scroll = window.scrollY;
    try {
      const send = () => consent ? smartAdd.commit(plan, route, id, undo, approvedRemovals, consent)
        : approvedRemovals?.length ? smartAdd.commit(plan,route,id,undo,approvedRemovals) : smartAdd.commit(plan, route, id, undo);
      try {
        // Both operations are idempotent by review/application ID.
        const result = await send().catch(error => {
          if (!saveResponseUncertain(error)) throw error;
          return send();
        });
        setCapability(current => current?.plan === plan ? { ...current, undo: undo ? null : { routeId: route, applicationId: result.id, reviewId: id } } : current);
      } catch (error) {
        // If the original response was lost, only recover the exact saved review
        // or restored application. Another editor's change is never proof of success.
        if (!saveResponseUncertain(error)) throw error;
        const latest = await smartAdd.capability(plan, AbortSignal.timeout(8000)).catch(() => null);
        const confirmed = undo ? latest?.restoredApplicationId === id
          : latest?.undo?.reviewId === id && latest.undo.routeId === route;
        if (!latest || !confirmed) throw new Error("Connection interrupted. Reload the quotation to check the saved state before trying again.");
        setCapability(current => current?.plan === plan ? { ...latest, plan } : current);
      }
      try {
        const updated = await ItineraryService.getDetails(quote).catch(() => ItineraryService.getDetails(quote));
        setItinerary(current => current?.planId === itinerary?.planId ? updated as ItineraryDetailsResponse : current);
        requestAnimationFrame(() => window.scrollTo(0, scroll));
        toast.success(undo ? "Original itinerary restored." : "Route changes saved. You can undo them from this day.");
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
type Workflow = NonNullable<ReturnType<typeof useSmartAdd>>;
export type SmartWorkflow = Omit<Workflow, "wholeTrip" | "staySmartAddV2" | "elasticSmartAddV3" | "quote" | "commitElastic" | "elasticUsage" | "itineraryDays" | "itineraryCost" | "itineraryDayDetails"> &
  Pick<Partial<Workflow>, "commitElastic" | "elasticUsage" | "itineraryDays" | "itineraryCost" | "itineraryDayDetails"> & {
  quote?: string; staySmartAddV2?: boolean; elasticSmartAddV3?: number; openWholeTrip?: (id?: number) => void;
};

export function useSmartSelection(plan: number, route: number, initialId?: number) {
  const [data, setData] = useState<Suggestions>();
  const [review, setReview] = useState<Review | null>(null);
  const [release,setRelease] = useState<number[]>([]);
  const [across,setAcross] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);
  const [revision, setRevision] = useState(0);
  const version = useRef(0);
  const requestedOnRefresh = useRef<number[] | null>(initialId ? [initialId] : null);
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
    setRelease([]);
    setAcross(false);
    cache.current.clear();
    const requested = requestedOnRefresh.current;
    smartAdd.suggestions(plan, route, controller.signal).then(async result => {
      if (controller.signal.aborted) return;
      requestedOnRefresh.current = null;
      setData(result);
      const eligible = new Set([...result.candidates.map(c=>c.id),...(result.remaining??[]).filter(c=>c.requestable).map(c=>c.id)]);
      const ids = requested === null ? result.recommendedIds : requested.filter(id => eligible.has(id));
      setSelected(ids);
      if (result.initial?.feasible) cache.current.set(key(result.initial.selectedHotspotIds), result.initial);
      if (!ids.length) return;
      if (key(ids) === key(result.recommendedIds)) {
        setReview(result.initial);
        return;
      }
      const response = result.current
        ? await smartAdd.arrange(plan,route,result.sessionId,ids,version.current,[],false,controller.signal)
        : await smartAdd.preview(plan, route, result.sessionId, ids, version.current, controller.signal);
      if (controller.signal.aborted) return;
      if (response.requestVersion !== version.current || key(response.selectedHotspotIds) !== key(ids)) {
        throw new Error("Selection changed. Refresh this preview.");
      }
      setReview(response);
      if (response.feasible) cache.current.set(key(ids), response);
    }).catch(e => { if (!controller.signal.aborted) setError(message(e)); })
      .finally(() => { if (!controller.signal.aborted) setPending(false); });
    return cancel;
  }, [plan, route, revision]);

  function choose(ids: number[], allowed = release, allDays = across) {
    if (!data) return;
    cancel();
    const sequence = version.current;
    setRelease(allowed);
    setAcross(allDays);
    setSelected(ids);
    setReview(null);
    setError("");
    if (ids.length>8) { setError("Choose up to eight stops to check together."); setPending(false); return; }
    const cached = !allowed.length && !allDays ? cache.current.get(key(ids)) : undefined;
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
        const response = data.current
          ? await smartAdd.arrange(plan,route,data.sessionId,ids,sequence,allowed,allDays,controller.signal)
          : await smartAdd.preview(plan, route, data.sessionId, ids, sequence, controller.signal);
        if (version.current !== sequence) return;
        if (response.requestVersion !== sequence || key(response.selectedHotspotIds) !== key(ids)) throw new Error("Selection changed. Refresh this preview.");
        setReview(response);
        if (response.feasible && !allDays && !allowed.length) cache.current.set(key(ids), response);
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
  return { data, review, selected, release, across, pending, error, choose, reviewId: valid ? review.reviewId : undefined,
    reload: () => { if (data) requestedOnRefresh.current = selected; setRevision(n => n+1); }, fail: (e: unknown) => { cache.current.clear(); setReview(null); setError(message(e)); } };
}
