import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, it, expect, vi } from "vitest";
import { smartAdd, type Review, type Suggestions } from "@/services/smartAdd";
import { SmartAddAction } from "./SmartAddDialog";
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
const open = (day = 2) => {
  render(<SmartAddAction workflow={{ plan: 45, busy: false, undo: null, commit }} day={day} route={99} disabled={false} />);
  fireEvent.click(screen.getByText("AI Smart Add"));
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(smartAdd.suggestions).mockResolvedValue(suggestions);
});

it("shows remaining stops and previews only the matched stop on a verified alternative day", async () => {
  vi.mocked(smartAdd.suggestions).mockResolvedValueOnce({ ...suggestions, dayCount: 3, initial: null,
    candidates: [], recommendedIds: [], remaining: [
      {id:3,venueId:3,name:"Beach",gallery:[],scheduledDays:[],reason:"Exceeds arrival margin"},
      {id:8,venueId:8,name:"Temple",gallery:[],scheduledDays:[3],reason:"Already scheduled on Day 3."}
    ] });
  vi.mocked(smartAdd.alternatives).mockResolvedValueOnce({days:[{day:1,route:98,matches:[{id:3,venueId:3}]}],unchecked:[]});
  open();
  const button = await screen.findByText("Preview on Day 1");
  expect(screen.getByText("Already scheduled on Day 3.")).toBeVisible();
  expect(screen.getByText("Exceeds arrival margin")).toBeVisible();
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  fireEvent.click(button);
  expect(await screen.findByText("Back to Day 2")).toBeVisible();
  expect(screen.getByRole("checkbox",{name:"Stop 3"})).toBeChecked();
  expect(screen.getByRole("checkbox",{name:"Stop 2"})).not.toBeChecked();
  expect(commit).not.toHaveBeenCalled();
});

it("shows moved and new visits, clear restores the saved plan, exact cached review saves once without leaking costs", async () => {
  open();
  expect(await screen.findByText("NEW")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Proposed Day 2 · 2 total visits (1 new)" })).toBeVisible();
  expect(screen.getByText(/Previously/)).toBeVisible();
  expect(screen.queryByText(/Parking/)).toBeNull();
  fireEvent.click(screen.getByText("Clear"));
  expect(screen.getByRole("heading", { name: "Saved Day 2 · 1 visit" })).toBeVisible();
  expect(screen.queryByText("NEW")).toBeNull();
  expect(screen.getByText("Confirm 0 additions")).toBeDisabled();
  fireEvent.click(screen.getByText("Pick 4 for me"));
  fireEvent.click(screen.getByText("Confirm 1 addition"));
  await waitFor(() => expect(commit).toHaveBeenCalledWith(99,37,false));
  expect(smartAdd.preview).not.toHaveBeenCalled();
});

it("uses the displayed day number and distinguishes four new visits from five total", async () => {
  const ids = [2,3,4,5];
  vi.mocked(smartAdd.suggestions).mockResolvedValueOnce({
    ...suggestions,
    candidates: [...suggestions.candidates, { ...suggestions.candidates[0], id: 5, name: "Stop 5" }],
    recommendedIds: ids,
    four: ids,
    initial: review(ids),
  });
  open(5);
  expect(await screen.findByRole("heading", { name: "Proposed Day 5 · 5 total visits (4 new)" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Confirm 4 additions" })).toBeEnabled();
});

it("locks both independently scrollable groups and the footer during confirmation", async () => {
  const action = (busy: boolean) => <SmartAddAction workflow={{ plan: 45, busy, undo: null, commit }} day={2} route={99} disabled={false} />;
  const { rerender } = render(action(false));
  fireEvent.click(screen.getByText("AI Smart Add"));
  await screen.findByText("NEW");
  const gallery = screen.getByRole("group", { name: "Suggested visits" });
  const review = screen.getByRole("group", { name: "Route review" });
  expect(gallery.parentElement).not.toBe(review.parentElement);
  expect(gallery.parentElement).toHaveClass("lg:overflow-y-auto");
  expect(review.parentElement).toHaveClass("lg:overflow-y-auto");
  rerender(action(true));
  expect(screen.getByRole("checkbox", { name: "Stop 2" })).toBeDisabled();
  expect(review).toBeDisabled();
  expect(screen.getByText("Saving…")).toBeDisabled();
  expect(screen.getByText("Cancel")).toBeDisabled();
});

it("never saves an infeasible set or silently accepts its alternative", async () => {
  vi.mocked(smartAdd.preview).mockImplementation(async (_p,_r,_s,ids,v) =>
    ({ selectedHotspotIds: ids, requestVersion: v, feasible: false, conflicts: ["Cutoff reached"], alternative: [2] }));
  open();
  fireEvent.click(await screen.findByText("Select all eligible"));
  expect(screen.getByText("Confirm 3 additions")).toBeDisabled();
  expect(await screen.findByText("Cutoff reached")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Saved Day 2 · 1 visit" })).toBeVisible();
  expect(screen.getByText("3 selected")).toBeVisible();
  fireEvent.click(screen.getByText("Review 1 that fit"));
  expect(screen.getByText("Confirm 1 addition")).toBeEnabled();
  fireEvent.click(screen.getByText("Cancel"));
  expect(commit).not.toHaveBeenCalled();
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

it("offers a fresh review after stale confirmation and refuses empty suggestions", async () => {
  commit.mockRejectedValueOnce(new Error("Quote changed"));
  open();
  fireEvent.click(await screen.findByText("Confirm 1 addition"));
  expect(await screen.findByText("Quote changed")).toBeVisible();
  expect(screen.getByText("Confirm 1 addition")).toBeDisabled();
  vi.mocked(smartAdd.suggestions).mockResolvedValueOnce({ ...suggestions, initial: null, candidates: [], recommendedIds: [], conflicts: ["Day full"] });
  fireEvent.click(screen.getByText("Refresh suggestions"));
  expect(await screen.findByText("Day full")).toBeVisible();
  expect(screen.getByText("Confirm 0 additions")).toBeDisabled();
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

it("returns focus to the Smart Add launcher after Cancel", async () => {
  open();
  await screen.findByText("NEW");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "AI Smart Add" })).toHaveFocus());
});

it("keeps multiple requests, locks protected visits and requires approval for the exact replacement",async()=>{
  const remaining = [5,6].map(id=>({id,venueId:id,name:"Option "+id,reason:"Needs time",scheduledDays:[],gallery:[],requestable:true}));
  vi.mocked(smartAdd.suggestions).mockResolvedValueOnce({...suggestions,candidates:[],initial:null,recommendedIds:[],remaining,
    current:[{id:1,rowId:78,name:"Museum",source:"whole-trip",auto:true,locked:false},
      {id:8,rowId:79,name:"Booking",source:"manual",auto:false,locked:true}]});
  vi.mocked(smartAdd.arrange).mockImplementation(async (_p,_r,_s,ids,v,release)=> {
    if (!release.length) return {requestVersion:v,selectedHotspotIds:ids,feasible:false,alternative:[],conflicts:["Not enough time"]};
    const r=review(ids,v);
    return {...r,removalIds:[78],changes:[{day:2,before:{...before,plannedArrival:720},after:{...r.after!,plannedArrival:720},beforeRoads:[],roads:[],reordered:false,
      added:ids.map(id=>({id,name:"Option "+id})),removed:[{id:1,name:"Museum"}]}]};
  });
  open();
  fireEvent.click(await screen.findByLabelText("Request Option 5"));
  fireEvent.click(screen.getByLabelText("Request Option 6"));
  expect(await screen.findByText("Not enough time")).toBeVisible();
  expect(screen.getByLabelText("May replace Booking")).toBeDisabled();
  expect(screen.getByLabelText("Request Option 6")).toBeChecked();
  fireEvent.click(screen.getByText("Allow auto replacements (1)"));
  expect(await screen.findByText("Remove · Museum")).toBeVisible();
  expect(screen.getByText("Confirm changes")).toBeDisabled();
  fireEvent.click(screen.getByText("Compare"));
  expect(screen.getByRole("row", { name: "Arrival 11:40 12:00" })).toBeVisible();
  expect(screen.getByRole("row", { name: "Time to target 420 min 400 min" })).toBeVisible();
  fireEvent.click(screen.getByRole("button",{ name: "Current" }));
  expect(screen.getByText("11:40")).toBeVisible();
  fireEvent.click(screen.getByLabelText("I approve 1 removal"));
  fireEvent.click(screen.getByText("Confirm changes"));
  await waitFor(()=>expect(commit).toHaveBeenCalledWith(99,37,false,[78]));
});
