import { useCallback, useEffect, useRef, useState } from "react";
import { smartAdd, type StayMode, type StayOption, type StayOptions, type StayRequest, type StayReview, type StaySuggestions } from "@/services/smartAdd";

type Policy = Pick<StayRequest, "release" | "earlier" | "allowMoves">;
const keep: Policy = { release: [], earlier: false, allowMoves: false };
const key = (ids: number[]) => [...ids].sort((a,b) => a-b).join(",");
const stale = "This selection changed or expired. Refresh the stay to check it again.";
const issue = (e: unknown) => e instanceof Error && e.message && !/internal server|not found|failed to fetch/i.test(e.message)
  ? e.message : "Smart Add could not check this route. Refresh the stay to try again.";

function matches(review: StayReview, option: StayOption, version: number) {
  const consent = review.consent;
  const ids = [...option.moves, ...option.removed].map(v => v.rowId);
  return review.feasible && review.reviewId && review.fingerprint && review.changes?.length &&
    review.requestVersion === version && Date.parse(review.expiresAt || "") > Date.now() &&
    consent?.optionId === option.optionId && key(consent.included) === key(option.included) &&
    key(review.removalIds ?? []) === key(ids) && consent.moves.length === option.moves.length &&
    option.moves.every(m => consent.moves.some(v => v.rowId === m.rowId && v.to === m.to));
}

// Restore only requests from the exact review just undone. Never persist consent or prices.
export function stayRequests(plan: number, route: number, reviewId?: number, save?: number[]): number[] {
  if (!reviewId) return [];
  const storageKey = "smart-add/requests/" + plan + "/" + route;
  try {
    if (save) sessionStorage.setItem(storageKey, JSON.stringify({ reviewId, ids: save }));
    else {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      sessionStorage.removeItem(storageKey);
      if (saved?.reviewId === reviewId && Array.isArray(saved.ids)) {
        return saved.ids.filter((id: number) => Number.isSafeInteger(id) && id > 0);
      }
    }
  } catch { /* Browser storage is optional. */ }
  return [];
}

export function useSmartStay(plan: number, route: number, initial: number[] = []) {
  const [mode, setMode] = useState<StayMode>("stay");
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<StaySuggestions>();
  const [selected, setSelected] = useState<number[]>([]);
  const [policy, setPolicy] = useState<Policy>(keep);
  const [result, setResult] = useState<StayOptions>();
  const [option, setOption] = useState<StayOption>();
  const [review, setReview] = useState<StayReview>();
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState("Loading travel days and opening hours…");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const version = useRef(0);
  const active = useRef<AbortController>();
  const timer = useRef<number>();
  const requests = useRef(initial);
  const cancel = useCallback(() => {
    active.current?.abort();
    window.clearTimeout(timer.current);
  }, []);
  const reset = useCallback(() => {
    cancel();
    setResult(undefined);
    setReview(undefined);
    setOption(undefined);
    setAccepted(false);
    setError("");
    setNotice("");
    setPending("");
  }, [cancel]);
  const fail = useCallback((e: unknown) => {
    reset();
    setError(issue(e));
  }, [reset]);
  const choose = useCallback((baseline: StaySuggestions, ids: number[], next: Policy) => {
    reset();
    requests.current = ids;
    setSelected(ids);
    setPolicy(next);
    if (!ids.length) return;
    if (!baseline.actions.compare || ids.length > baseline.selectionLimit || Date.parse(baseline.expiresAt) <= Date.now()) {
      setError(stale);
      return;
    }
    const controller = active.current = new AbortController();
    const requestVersion = ++version.current;
    setPending("Checking combinations across the selected days…");
    timer.current = window.setTimeout(async () => {
      try {
        const answer = await smartAdd.options(plan, route, {
          ...next, sessionId: baseline.sessionId, mode: baseline.mode, requestVersion, requestedIds: ids,
        }, controller.signal);
        if (controller.signal.aborted) return;
        if (answer.requestVersion !== requestVersion || key(answer.requestedIds) !== key(ids)) throw new Error(stale);
        setResult(answer);
        setPending("");
      } catch (e) { if (!controller.signal.aborted) fail(e); }
    }, 350);
  }, [fail, plan, reset, route]);

  useEffect(() => {
    const controller = active.current = new AbortController();
    const { signal } = controller;
    async function load() {
      const first = await smartAdd.stay(plan, route, mode, signal);
      if (signal.aborted) return;
      if (first.anchorRouteId !== route || first.mode !== mode) throw new Error(stale);
      const candidates = [...first.candidates];
      while (candidates.length < first.total) {
        setPending("Loading hotspots · " + candidates.length + " of " + first.total);
        const more = await smartAdd.stay(plan, route, mode, signal, first.sessionId, candidates.length);
        if (signal.aborted) return;
        if (more.sessionId !== first.sessionId || first.baseline !== more.baseline ||
          more.offset !== candidates.length || !more.candidates.length) throw new Error(stale);
        candidates.push(...more.candidates);
      }
      const stay = { ...first, candidates };
      setData(stay);
      const previous = requests.current;
      const ids = previous.filter(id => candidates.some(c => c.id === id && c.requestable)).slice(0, stay.selectionLimit);
      choose(stay, ids, keep);
      if (ids.length !== previous.length) setNotice("Some requested stops are unavailable in this view. Check your selection.");
    }
    load().catch(e => { if (!signal.aborted) fail(e); });
    return cancel;
  }, [plan, route, mode, epoch, cancel, choose, fail]);

  function reload(next = mode) {
    reset();
    setSelected([]);
    setData(undefined);
    setMode(next);
    setEpoch(n => n + 1);
    setPending("Refreshing the stay…");
  }

  async function inspect(item: StayOption, retry = false) {
    if (!data || !result || item.status !== "trial") return;
    cancel();
    setAccepted(false);
    setOption(item);
    if (!retry) setReview(undefined);
    setError("");
    const controller = active.current = new AbortController();
    setPending("Verifying roads, timings and charges…");
    try {
      // A newer review supersedes every previous approval in the session, even for the same option.
      const response = await smartAdd.review(plan, route, data.sessionId, result.requestVersion, item.optionId, controller.signal);
      if (controller.signal.aborted) return;
      if (!matches(response, item, result.requestVersion)) throw new Error(response.conflicts?.join(" ") || stale);
      setReview(response);
      return response;
    } catch (e) {
      if (!controller.signal.aborted) setError(issue(e));
    } finally {
      if (!controller.signal.aborted) setPending("");
    }
  }

  useEffect(() => {
    if (!data) return;
    const expiry = Math.min(Date.parse(data.expiresAt), review?.expiresAt ? Date.parse(review.expiresAt) : Infinity);
    const timeout = window.setTimeout(() => fail(new Error(stale)), Math.max(0, expiry - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [data, review, fail]);
  return { data, mode, reload, selected, policy, result, option, review, pending, error, notice,
    accepted, setAccepted, fail, inspect, choose: (ids: number[], next = policy) => data && choose(data, ids, next) };
}
