import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { elasticSmartAdd } from '@/services/elasticSmartAdd';
import type { ElasticDraft } from '@/services/elasticSmartAddContract';
import { useElasticPreview } from './useElasticPreview';

vi.mock('@/services/elasticSmartAdd', () => ({
  elasticSmartAdd: { preview: vi.fn(), recommend: vi.fn() },
}));

const draft = (ids: number[], version = 1, confirmed: number[] = []): ElasticDraft => ({
  id: 'draft', version, stateHash: 'draft-' + version,
  requests: ids.map((venueId, index) => ({ venueId, sequence: index + 1 })),
  confirmed, preference: 'neutral', declined: [],
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (_plan, _route, draftId, request) => ({
    ...request, draftId, previewId: 'preview-' + request.version, expiresAt: '2099-01-01T00:00:00.000Z',
    requestedIds: request.version === 1 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4],
    source: 'rules', coverage: 'complete', options: [], recommendedOptionId: null,
    reasons: [], checks: { states: 1, evaluated: 1, cached: 0 },
  }));
});

it('checks five new requests with the deeper budget on the first call and resets for four', async () => {
  const { result, rerender } = renderHook(value => useElasticPreview(31, 22, 'stay', value),
    { initialProps: draft([1, 2, 3, 4, 5]) });
  await waitFor(() => expect(result.current.preview?.version).toBe(1));
  expect(elasticSmartAdd.preview).toHaveBeenCalledExactlyOnceWith(31, 22, 'draft',
    expect.objectContaining({ deeper: true, version: 1 }), expect.any(AbortSignal));
  rerender(draft([1, 2, 3, 4], 2));
  expect(result.current.preview).toBeUndefined();
  await waitFor(() => expect(result.current.preview?.version).toBe(2));
  expect(elasticSmartAdd.preview).toHaveBeenLastCalledWith(31, 22, 'draft',
    expect.objectContaining({ deeper: false, version: 2 }), expect.any(AbortSignal));
  expect(elasticSmartAdd.recommend).not.toHaveBeenCalled();
});

it('uses the ordinary budget when one of the five displayed requests is already confirmed', async () => {
  const { result } = renderHook(() => useElasticPreview(31, 22, 'stay', draft([1, 2, 3, 4, 5], 1, [1])));
  await waitFor(() => expect(result.current.preview?.version).toBe(1));
  expect(elasticSmartAdd.preview).toHaveBeenCalledExactlyOnceWith(31, 22, 'draft',
    expect.objectContaining({ deeper: false, version: 1 }), expect.any(AbortSignal));
});

it('automatically checks a limited single request again before showing a result', async () => {
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (_plan, _route, draftId, request) => ({
    ...request, draftId, previewId: request.deeper ? 'full' : 'initial', expiresAt: '2099-01-01T00:00:00.000Z',
    requestedIds: [244], source: 'rules', coverage: request.deeper ? 'complete' : 'limited',
    options: [], recommendedOptionId: null, reasons: [], checks: { states: 1, evaluated: 1, cached: 0 },
  }));
  const { result } = renderHook(() => useElasticPreview(31, 22, 'stay', draft([244])));
  await waitFor(() => expect(result.current.preview?.previewId).toBe('full'));
  expect(vi.mocked(elasticSmartAdd.preview).mock.calls.map(call => call[3].deeper)).toEqual([false, true]);
});

it('checks flexible lunch on a fresh draft without a sightseeing request', async () => {
  vi.mocked(elasticSmartAdd.preview).mockImplementation(async (_plan, _route, draftId, request) => ({
    ...request, draftId, previewId: 'lunch', expiresAt: '2099-01-01T00:00:00.000Z',
    requestedIds: [], source: 'rules', coverage: 'complete', options: [], recommendedOptionId: null,
    reasons: [], checks: { states: 1, evaluated: 1, cached: 0 },
  }));
  const { result, rerender } = renderHook((lunchOnly: boolean) =>
    useElasticPreview(31, 22, 'day', draft([], 0), false, true, lunchOnly), { initialProps: false });
  expect(result.current.checking).toBe(false);
  rerender(true);
  expect(result.current.checking).toBe(true);
  await waitFor(() => expect(result.current.preview?.previewId).toBe('lunch'));
  expect(elasticSmartAdd.preview).toHaveBeenCalledExactlyOnceWith(31, 22, 'draft',
    expect.objectContaining({ lunchOnly: true, version: 0, mode: 'day' }), expect.any(AbortSignal));
  expect(elasticSmartAdd.recommend).not.toHaveBeenCalled();
  rerender(false);
  expect(result.current.preview).toBeUndefined();
});
