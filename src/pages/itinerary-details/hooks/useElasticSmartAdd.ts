import { useEffect, useRef, useState } from 'react';
import { elasticSmartAdd, type ElasticOpen } from '@/services/elasticSmartAdd';
import { ELASTIC_CONTRACT_VERSION, type ElasticAction, type ElasticDraft, type ElasticMode } from '@/services/elasticSmartAddContract';

export function optimisticElasticOrder(server: ElasticDraft | undefined, pending: readonly ElasticAction[]) {
  let ids = server?.requests.map(item => item.venueId) ?? [];
  for (const action of pending) {
    if (action.type === 'add' && !ids.includes(action.venueId)) ids = [...ids, action.venueId];
    if (action.type === 'remove') ids = ids.filter(id => id !== action.venueId);
  }
  return ids;
}

type Queued = { actions: ElasticAction[]; mutationId: string };
const message = (error: unknown) => error instanceof Error ? error.message : 'Smart Add could not load the itinerary.';

export function useElasticSmartAdd(plan: number, route: number, initialSearch = '') {
  const scopeKey = `dvi-smart-add-scope:${plan}:${route}`;
  const [mode, setMode] = useState<ElasticMode>(() => sessionStorage.getItem(scopeKey) === 'stay' ? 'stay' : 'day');
  const [search, setSearch] = useState(initialSearch);
  const [offset, setOffset] = useState(0);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [open, setOpen] = useState<ElasticOpen>();
  const [draft, setDraft] = useState<ElasticDraft>();
  const [pending, setPending] = useState<ElasticAction[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [discarding, setDiscarding] = useState(false);
  const current = useRef<ElasticDraft>();
  const queue = useRef<Queued[]>([]);
  const running = useRef(false);
  const failed = useRef(false);
  const read = useRef<AbortController>();
  const discarded = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    read.current = controller;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await elasticSmartAdd.open(plan, route, { mode, search, offset }, controller.signal);
        if (controller.signal.aborted) return;
        if (result.version !== ELASTIC_CONTRACT_VERSION) throw new Error('Smart Add is unavailable. Refresh the quote or contact your administrator.');
        if (mode !== result.mode) throw new Error('The stay scope changed. Refresh the draft.');
        if (running.current) return;
        const local = current.current;
        if (local?.id !== result.draft.id || local.version <= result.draft.version) {
          current.current = result.draft;
          setDraft(result.draft);
        }
        setOpen(result);
        failed.current = false;
        setError('');
      } catch (error) {
        if (!controller.signal.aborted) setError(message(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search ? 200 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [plan, route, mode, search, offset, reloadVersion]);

  async function process() {
    if (running.current || failed.current) return;
    running.current = true;
    try {
      while (queue.current.length && current.current && !discarded.current) {
        const expected = current.current;
        const next = queue.current[0];
        const input = { expectedVersion: expected.version, ...next };
        // If the first response was lost, retry the identical mutation on the same version.
        let updated: ElasticDraft;
        try {
          updated = await elasticSmartAdd.events(plan, route, expected.id, input);
        } catch (error) {
          if (!(error instanceof TypeError)) throw error;
          updated = await elasticSmartAdd.events(plan, route, expected.id, input);
        }
        if (updated.id !== expected.id || updated.version !== expected.version + 1) {
          throw new Error('The draft changed. Refresh to check your saved selections.');
        }
        current.current = updated;
        setDraft(updated);
        queue.current.shift();
        setPending(queue.current.flatMap(item => item.actions));
      }
    } catch (error) {
      failed.current = true;
      setError(message(error));
    } finally {
      running.current = false;
    }
  }

  function edit(actions: ElasticAction[]) {
    if (!current.current || failed.current || discarded.current) return;
    queue.current.push({ actions, mutationId: crypto.randomUUID() });
    setPending(queue.current.flatMap(item => item.actions));
    void process();
  }

  function reload() {
    if (running.current) return;
    queue.current = [];
    setPending([]);
    setReloadVersion(n => n + 1);
  }

  // Refresh a preview without discarding any queued user edits.
  function refreshPreviewDraft() {
    if (running.current || queue.current.length || discarded.current || discarding || loading) return false;
    setLoading(true);
    setReloadVersion(n => n + 1);
    return true;
  }

  async function discard() {
    const saved = current.current;
    if (!saved || running.current || discarding || queue.current.length) return false;
    setDiscarding(true);
    const input = { expectedVersion: saved.version, mutationId: crypto.randomUUID() };
    try {
      try {
        await elasticSmartAdd.discard(plan, route, saved.id, input);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        await elasticSmartAdd.discard(plan, route, saved.id, input);
      }
      discarded.current = true;
      read.current?.abort();
      return true;
    } catch (error) {
      setError(message(error));
      return false;
    } finally {
      setDiscarding(false);
    }
  }

  const selected = optimisticElasticOrder(draft, pending);
  return {
    open, draft, selected, mode, search, offset, error, loading, discarding, pending: pending.length > 0,
    setMode: (value: ElasticMode) => {
      sessionStorage.setItem(scopeKey, value);
      setMode(value);
      setOffset(0);
    },
    setSearch: (value: string) => { setSearch(value); setOffset(0); },
    setOffset, edit, reload, refreshPreviewDraft, discard,
    toggle(venueId: number) {
      const queued = queue.current.flatMap(item => item.actions);
      const active = optimisticElasticOrder(current.current, queued);
      edit([{ type: active.includes(venueId) ? 'remove' : 'add', venueId }]);
    },
  };
}
