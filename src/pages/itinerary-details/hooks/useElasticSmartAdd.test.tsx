import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elasticSmartAdd, type ElasticOpen } from '@/services/elasticSmartAdd';
import type { ElasticDraft } from '@/services/elasticSmartAddContract';
import { optimisticElasticOrder, useElasticSmartAdd } from './useElasticSmartAdd';

vi.mock('@/services/elasticSmartAdd', () => ({
  elasticSmartAdd: { open: vi.fn(), events: vi.fn(), discard: vi.fn() },
}));

const empty: ElasticDraft = { id: 'draft', version: 0, stateHash: '0', requests: [], preference: 'neutral', declined: [] };
const setup = (draft = empty, mode: ElasticOpen['mode'] = 'day'): ElasticOpen => ({
  version: 3, draft, mode, beforeDays: [], counts: { remaining: 12, selectable: 10, requested: draft.requests.length },
  catalogue: [], requestedVenues: [], warnings: [], paging: { total: 12, offset: 0, limit: 25 },
  selectionLimit: 5, expiresAt: '2030-01-01T00:00:00.000Z',
});

describe('Elastic draft', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
  });

  it('opens the clicked day and remembers an explicit Whole stay choice for that launcher', async () => {
    vi.mocked(elasticSmartAdd.open).mockImplementation(async (_plan, _route, input) => setup(empty, input.mode));
    const first = renderHook(() => useElasticSmartAdd(12, 22));
    await waitFor(() => expect(first.result.current.open?.mode).toBe('day'));
    act(() => first.result.current.setMode('stay'));
    await waitFor(() => expect(first.result.current.open?.mode).toBe('stay'));
    first.unmount();
    const sameDay = renderHook(() => useElasticSmartAdd(12, 22));
    await waitFor(() => expect(sameDay.result.current.open?.mode).toBe('stay'));
    const nextDay = renderHook(() => useElasticSmartAdd(12, 23));
    await waitFor(() => expect(nextDay.result.current.open?.mode).toBe('day'));
  });

  it('keeps every rapid selection in server order and serializes versions', async () => {
    vi.mocked(elasticSmartAdd.open).mockResolvedValue(setup());
    let saved = empty;
    vi.mocked(elasticSmartAdd.events).mockImplementation(async (_plan, _route, _draft, input) => {
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(input.expectedVersion).toBe(saved.version);
      const sequence = saved.version + 1;
      saved = { ...saved, version: sequence, stateHash: String(sequence),
        requests: optimisticElasticOrder(saved, input.actions).map((venueId, index) => ({ venueId, sequence: index + 1 })) };
      return saved;
    });
    const { result } = renderHook(() => useElasticSmartAdd(12, 22));
    await waitFor(() => expect(result.current.open?.counts.remaining).toBe(12));
    act(() => { result.current.toggle(71); result.current.toggle(16); result.current.toggle(50); });
    expect(result.current.selected).toEqual([71, 16, 50]);
    await waitFor(() => expect(result.current.draft?.version).toBe(3));
    expect(result.current.selected).toEqual([71, 16, 50]);
    expect(vi.mocked(elasticSmartAdd.events).mock.calls.map(call => call[3].expectedVersion)).toEqual([0, 1, 2]);
  });

  it('resumes server order after refresh and re-adding puts the venue last', async () => {
    const saved = { ...empty, version: 2, requests: [{ venueId: 71, sequence: 1 }, { venueId: 16, sequence: 2 }] };
    vi.mocked(elasticSmartAdd.open).mockResolvedValue(setup(saved));
    const { result } = renderHook(() => useElasticSmartAdd(12, 22));
    await waitFor(() => expect(result.current.selected).toEqual([71, 16]));
    expect(optimisticElasticOrder(saved, [{ type: 'remove', venueId: 71 }, { type: 'add', venueId: 71 }])).toEqual([16, 71]);
  });

  it('retries a dropped response with the same mutation ID and payload', async () => {
    vi.mocked(elasticSmartAdd.open).mockResolvedValue(setup());
    vi.mocked(elasticSmartAdd.events).mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ ...empty, version: 1, stateHash: '1', requests: [{ venueId: 71, sequence: 1 }] });
    const { result } = renderHook(() => useElasticSmartAdd(12, 22));
    await waitFor(() => expect(result.current.draft?.version).toBe(0));
    act(() => result.current.toggle(71));
    await waitFor(() => expect(result.current.draft?.version).toBe(1));
    expect(vi.mocked(elasticSmartAdd.events).mock.calls[0]).toEqual(vi.mocked(elasticSmartAdd.events).mock.calls[1]);
  });
});
