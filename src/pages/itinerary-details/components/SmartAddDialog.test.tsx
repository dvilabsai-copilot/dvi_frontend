import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { smartAdd, type Review, type Suggestions } from "@/services/smartAdd";
import { RebuildRouteAction, SmartAddAction } from "./SmartAddDialog";
import { useSmartAdd, useSmartSelection } from "../hooks/useSmartAdd";
import { ItineraryService } from "@/services/itinerary";

vi.mock("@/services/smartAdd", () => ({ smartAdd: { capability: vi.fn(), alternatives: vi.fn(), arrange: vi.fn(), suggestions: vi.fn(), preview: vi.fn(), commit: vi.fn() } }));
vi.mock("@/services/itinerary", () => ({ ItineraryService: { getDetails: vi.fn() } }));
vi.mock("@/services/hotspotService", () => ({ hotspotService: { fileBase: () => "" } }));

const before = { day: 2, date: "2027-01-12", pickup: "Hotel", destination: "City", margin: 20, target: 1120, deadline: 1140,
  warnings: [], arrival: 700, timeline: [{ kind: "Visit", name: "Museum", start: 620, end: 660, hotspotId: 1, km: null, road: null }] };
const review = (ids: number[], version = 0): Review => ({ selectedHotspotIds: ids, feasible: true, requestVersion: version, reviewId: 37,
  conflicts: [], alternative: [], fingerprint: "abc", expiresAt: new Date(Date.now()+900000).toISOString(),
  after: { ...before, timeline: [{ ...before.timeline[0], start: 625 }, ...ids.map(id => ({ ...before.timeline[0], hotspotId: id, name: "Stop "+id }))] } });
const suggestions: Suggestions = { sessionId: 3, before, source: "rules", conflicts: [], four: [2], five: [2],
  recommendedIds: [2], initial: review([2]), candidates: [2,3,4].map(id => ({ id, name: "Stop "+id, duration: 40, priority: 1,
    type: "Museum", gallery: [], reason: "On route", windows: [{start:540,end:1100}], hours: "master" })) };
const commit = vi.fn().mockResolvedValue(true);
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(smartAdd.suggestions).mockResolvedValue(suggestions);
});

it("ignores an out-of-order preview even if the network does not honor abort", async () => {
  let finish: () => void;
  vi.mocked(smartAdd.preview).mockImplementationOnce((_p,_r,_s,ids,v) => new Promise(resolve => {
    finish = () => resolve({ ...review(ids,v), reviewId: 73 });
  }));
  const { result } = renderHook(() => useSmartSelection(45,99));
  await waitFor(() => expect(result.current.reviewId).toBe(37));
  act(() => result.current.choose([3]));
  await waitFor(() => expect(smartAdd.preview).toHaveBeenCalledOnce());
  act(() => result.current.choose([2]));
  await act(async () => finish());
  expect(result.current.reviewId).toBe(37);
  expect(result.current.selected).toEqual([2]);
});

it("gates read-only and disabled quotes and recovers the latest scoped undo on reload", async () => {
  const quote = { planId: 45, quoteId: "QA" } as Parameters<typeof useSmartAdd>[0];
  const update = vi.fn();
  vi.mocked(smartAdd.capability).mockResolvedValueOnce({ enabled: false }).mockResolvedValue({ enabled: true, undo: { routeId: 99, applicationId: 77 } });
  const { result, rerender } = renderHook(readOnly => useSmartAdd(quote,update,readOnly), { initialProps: true });
  expect(result.current).toBeNull();
  expect(smartAdd.capability).not.toHaveBeenCalled();
  await act(async () => rerender(false));
  expect(result.current).toBeNull();
  rerender(true);
  await act(async () => rerender(false));
  expect(result.current?.undo?.applicationId).toBe(77);
  vi.mocked(smartAdd.commit).mockResolvedValue({ id: 89 });
  vi.mocked(ItineraryService.getDetails).mockRejectedValueOnce(new Error("Temporary network failure")).mockResolvedValueOnce(quote as never);
  vi.spyOn(window,"scrollTo").mockImplementation(() => {});
  await act(async () => { await result.current!.commit(99,77,true); });
  expect(smartAdd.commit).toHaveBeenCalledWith(45,99,77,true);
  expect(ItineraryService.getDetails).toHaveBeenCalledTimes(2);
  expect(update).toHaveBeenCalledOnce();
  expect(result.current?.undo).toBeNull();
});

it("recovers the exact saved application and exposes Undo even if both save responses are lost", async () => {
  const quote = { planId: 45, quoteId: "QA" } as Parameters<typeof useSmartAdd>[0];
  const update = vi.fn();
  vi.mocked(smartAdd.capability).mockResolvedValueOnce({ enabled: true, undo: null })
    .mockResolvedValueOnce({ enabled: true, undo: { routeId: 99, applicationId: 77, reviewId: 37 } });
  vi.mocked(smartAdd.commit).mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockRejectedValueOnce(new TypeError("Failed to fetch"));
  vi.mocked(ItineraryService.getDetails).mockResolvedValueOnce(quote as never);
  const { result } = renderHook(() => useSmartAdd(quote, update, false));
  await waitFor(() => expect(result.current).not.toBeNull());
  await act(async () => { expect(await result.current!.commit(99, 37, false)).toBe(true); });
  expect(smartAdd.commit).toHaveBeenCalledTimes(2);
  expect(smartAdd.commit).toHaveBeenNthCalledWith(2, 45, 99, 37, false);
  expect(result.current!.undo?.applicationId).toBe(77);
  expect(update).toHaveBeenCalledOnce();
});

it.each([37,38])("retries V2 consent exactly and accepts only matching saved review 37, received %i", async reviewId => {
  const quote = {planId:45,quoteId:"QA"} as Parameters<typeof useSmartAdd>[0];
  const update = vi.fn();
  const consent = {optionId:"ac",included:[2,4],moves:[{rowId:17,to:2}]};
  vi.mocked(smartAdd.capability).mockResolvedValueOnce({enabled:true,staySmartAddV2:true,undo:null})
    .mockResolvedValueOnce({enabled:true,staySmartAddV2:true,undo:{routeId:99,applicationId:77,reviewId}});
  vi.mocked(smartAdd.commit).mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockRejectedValueOnce(new TypeError("Failed to fetch"));
  vi.mocked(ItineraryService.getDetails).mockResolvedValue(quote as never);
  const {result} = renderHook(() => useSmartAdd(quote,update,false));
  await waitFor(() => expect(result.current?.staySmartAddV2).toBe(true));
  await act(async () => {
    const saving = result.current!.commit(99,37,false,[17,22],consent);
    if (reviewId === 37) await expect(saving).resolves.toBe(true);
    else await expect(saving).rejects.toThrow(/Connection interrupted/);
  });
  expect(smartAdd.commit).toHaveBeenCalledTimes(2);
  for (const i of [1,2]) expect(smartAdd.commit).toHaveBeenNthCalledWith(i,45,99,37,false,[17,22],consent);
  expect(result.current?.undo?.applicationId).toBe(reviewId === 37 ? 77 : undefined);
  expect(update).toHaveBeenCalledTimes(reviewId === 37 ? 1 : 0);
});

it("retains a manual selection on refresh and reviews it against the new session", async () => {
  vi.mocked(smartAdd.preview).mockImplementation(async (_p, _r, _s, ids, v) => review(ids,v));
  const { result } = renderHook(() => useSmartSelection(45,99));
  await waitFor(() => expect(result.current.reviewId).toBe(37));
  act(() => result.current.choose([3]));
  await waitFor(() => expect(result.current.review?.selectedHotspotIds).toEqual([3]));
  vi.mocked(smartAdd.suggestions).mockResolvedValueOnce({ ...suggestions, sessionId: 4 });
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.data?.sessionId).toBe(4));
  await waitFor(() => expect(result.current.review?.selectedHotspotIds).toEqual([3]));
  expect(result.current.selected).toEqual([3]);
  expect(smartAdd.preview).toHaveBeenLastCalledWith(45,99,4,[3],expect.any(Number),expect.any(AbortSignal));
});

it.each([undefined, 2, 4])("does not fall back to retired screens when capability is %s", async version => {
  render(<MemoryRouter><SmartAddAction workflow={{plan:45, busy:false, undo:null, commit, elasticSmartAddV3:version, staySmartAddV2:true}}
    day={2} route={99} disabled={false} /></MemoryRouter>);
  const button = screen.getByRole('button',{name:'AI Smart Add'});
  button.focus();
  fireEvent.click(button);
  expect(await screen.findByText('Smart Add unavailable')).toBeVisible();
  expect(screen.queryByText(/Classic|Smart Add V2/)).toBeNull();
  expect(smartAdd.suggestions).not.toHaveBeenCalled();
  fireEvent.keyDown(document,{key:'Escape'});
  await waitFor(()=>expect(button).toHaveFocus());
});
it("keeps separately authorized Undo when planning is unavailable", async () => {
  const restore = vi.fn().mockResolvedValue(true);
  render(<MemoryRouter><SmartAddAction workflow={{plan:45, busy:false, undo:{routeId:99,applicationId:33},commit:restore}}
    day={2} route={99} disabled={false} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'Undo Smart Add'}));
  fireEvent.click(screen.getByRole('button',{name:'Restore day'}));
  await waitFor(()=>expect(restore).toHaveBeenCalledWith(99,33,true));
});

it("restores the exact Smart Add batch from Rebuild Route after confirmation", async () => {
  const restore = vi.fn().mockResolvedValue(true);
  const legacy = vi.fn();
  render(<RebuildRouteAction workflow={{plan:45, busy:false, undo:{routeId:99,applicationId:33},commit:restore}}
    day={2} route={99} rebuilding={false} readOnly={false} hasSmartAddVisits rebuild={legacy} />);
  const rebuild = screen.getByRole('button', {name:'Rebuild Route'});
  expect(rebuild).toBeEnabled();
  fireEvent.click(rebuild);
  expect(screen.getByRole('dialog', {name:'Undo Smart Add from Day 2?'})).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name:'Cancel'}));
  expect(restore).not.toHaveBeenCalled();
  fireEvent.click(rebuild);
  fireEvent.click(screen.getByRole('button', {name:'Restore day'}));
  await waitFor(() => expect(restore).toHaveBeenCalledExactlyOnceWith(99,33,true));
  expect(legacy).not.toHaveBeenCalled();
});

it('keeps the ordinary rebuild on legacy days and protects Smart Add visits without a matching receipt', () => {
  const restore = vi.fn();
  const legacy = vi.fn();
  const props = { workflow:{plan:45, busy:false, undo:{routeId:100,applicationId:33},commit:restore},
    day:2, route:99, rebuilding:false, readOnly:false, rebuild:legacy };
  const {rerender} = render(<RebuildRouteAction {...props} hasSmartAddVisits={false} />);
  fireEvent.click(screen.getByRole('button', {name:'Rebuild Route'}));
  expect(legacy).toHaveBeenCalledOnce();
  rerender(<RebuildRouteAction {...props} hasSmartAddVisits />);
  expect(screen.queryByRole('button', {name:'Rebuild Route'})).toBeNull();
  expect(restore).not.toHaveBeenCalled();
});
