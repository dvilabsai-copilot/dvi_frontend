import { useEffect, useState } from 'react';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDraft, ElasticMode, ElasticPreviewResponse } from '@/services/elasticSmartAddContract';

export function useElasticPreview(plan: number, route: number, mode: ElasticMode, draft?: ElasticDraft, paused = false,
  aiAvailable = false, lunchOnly = false) {
  const [preview, setPreview] = useState<ElasticPreviewResponse>();
  const [choice, setChoice] = useState<string>();
  const [error, setError] = useState('');
  const [advice, setAdvice] = useState<{ original: string; preview: ElasticPreviewResponse }>();
  const [useAdvice, setUseAdvice] = useState(false);
  const [search, setSearch] = useState({ round: 0, alternatives: false, deeper: false });
  const id = draft?.id;
  const draftVersion = draft?.version;
  const hash = draft?.stateHash;
  const ordered = draft?.requests.map(item => item.venueId).join(',');
  // Use the existing deeper budget up front for a full batch of new requests.
  const newRequests = draft?.requests.filter(item => !draft.confirmed?.includes(item.venueId)).length ?? 0;
  const deeper = search.deeper || newRequests >= 5;
  const matches = !paused && preview && preview.draftId === id && preview.version === draftVersion &&
    preview.stateHash === hash && preview.mode === mode && Boolean(preview.lunchOnly) === lunchOnly &&
    preview.requestedIds.join(',') === ordered;
  useEffect(() => {
    setPreview(undefined);
    setChoice(undefined);
    setAdvice(undefined);
    setUseAdvice(false);
    setError('');
    // Verify the saved itinerary even before the first hotspot selection.
    if (paused || !id || !hash || draftVersion == null) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const request = async (expanded: boolean) => {
          const result = await elasticSmartAdd.preview(plan, route, id, {
            mode, version: draftVersion, stateHash: hash, alternatives: search.alternatives, deeper: expanded,
            ...(lunchOnly && { lunchOnly }),
          }, controller.signal);
          if (controller.signal.aborted) return;
          if (result.draftId !== id || result.mode !== mode || result.version !== draftVersion ||
              result.stateHash !== hash || Boolean(result.lunchOnly) !== lunchOnly || result.requestedIds.join(',') !== ordered) {
            throw new Error('A newer selection needs to be checked.');
          }
          return result;
        };
        let result = await request(deeper);
        if (result && !deeper && newRequests > 0 && result.coverage === 'limited' &&
            !result.options.some(option => option.status !== 'provisional' && !option.omitted.length)) {
          result = await request(true);
        }
        if (!result) return;
        setPreview(result);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'The route could not be checked.');
      }
    }, 350);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [plan, route, mode, id, draftVersion, hash, ordered, paused, search, deeper, newRequests, lunchOnly]);
  useEffect(() => {
    if (!matches || !preview || !aiAvailable || preview.lunchOnly || !preview.requestedIds.length) return;
    const { previewId, draftId, version, stateHash } = preview;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const result = await elasticSmartAdd.recommend(plan, route, draftId, { previewId, version, stateHash }, controller.signal);
        if (controller.signal.aborted || result.previewId === previewId || result.source === 'rules' ||
          result.draftId !== draftId || result.version !== version || result.stateHash !== stateHash ||
          result.mode !== mode || result.requestedIds.join(',') !== ordered) return;
        setAdvice({ original: previewId, preview: result });
      } catch { /* The checked rules preview stays usable. */ }
    }, 900);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [aiAvailable, matches, preview, mode, ordered, plan, route]);
  const recommendation = matches && advice?.original === preview?.previewId ? advice?.preview : undefined;
  const displayed = matches ? (useAdvice && recommendation ? recommendation : preview) : undefined;
  return {
    preview: displayed,
    option: displayed?.options.find(item => item.optionId === (choice ?? displayed.recommendedOptionId)),
    choose: setChoice,
    adoptOptimization: (result: ElasticPreviewResponse, optionId: string) => { setPreview(result); setChoice(optionId); setAdvice(undefined); setUseAdvice(false); },
    recommendation,
    showingAdvice: useAdvice,
    showAdvice: (value: boolean) => { setUseAdvice(value); setChoice(undefined); },
    error,
    checking: !paused && draftVersion != null && Boolean(id) && Boolean(hash) && !matches && !error,
    compare: () => setSearch(prev => ({ ...prev, round: prev.round + 1, alternatives: true })),
    retry: () => setSearch(prev => ({ ...prev, round: prev.round + 1, deeper: true })),
  };
}
