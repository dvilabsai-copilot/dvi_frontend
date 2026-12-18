import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, it, expect, vi } from "vitest";
import { smartAdd, type StayOption, type StaySuggestions, type StayDay } from "@/services/smartAdd";
import { SmartAddAction } from "./SmartAddDialog";

vi.mock("@/services/smartAdd", () => ({ smartAdd: { stay: vi.fn(), options: vi.fn(), review: vi.fn() } }));
vi.mock("@/services/hotspotService", () => ({ hotspotService: { fileBase: () => "" } }));
const expiry = () => new Date(Date.now() + 900000).toISOString();
const day = (n: number): StayDay => ({ day:n, date:"2099-01-0"+n, routeId:10+n, pickup:"Airport", destination:"Hotel",
  arrival:990, target:1180, deadline:1200, start:480, margin:20, warnings:[], timeline:[], protectedBy:[], spareMinutes:190,
  controls:n === 1 ? [{id:9,rowId:21,name:"Memorial",auto:true,locked:false,source:"auto"}] : [] });
const stay: StaySuggestions = {
  mode:"stay", sessionId:17, expiresAt:expiry(), beforeDays:[day(1),day(2)], total:3, offset:0, baseline:"baseline",
  requestable:3, selectionLimit:5, recommendedIds:[1,2,3], anchorRouteId:11, actions:{ compare:true },
  candidates:[1,2,3].map(id => ({ id, name:"Stop "+id, type:"museum", priority:id, gallery: id === 1 ? ["a.jpg"] : [], requestable:true,
    availability:[{day:2,date:"2099-01-02",duration:30,windows:[{start:480,end:700}],pin:"available",membership:["road-corridor"],
      reason:"Unchecked",requestable:true,hours:"master",code:"unchecked",entranceId:id,routeId:12}] })),
};
const item = (ids: number[]): StayOption => ({ optionId:ids.join("-"), status:"trial", included:ids, missing:[1,2,3].filter(id=>!ids.includes(id)),
  reasons:[], moves:[], removed:[], retained:1, km:21, minutes:40, deltaMinutes:10, deltaKm:1, days:[] });
const commit = vi.fn().mockResolvedValue(true);
const open = async () => {
  render(<SmartAddAction workflow={{ plan:45, quote:"QA1", busy:false, undo:null, staySmartAddV2:true, commit }} day={1} route={11} disabled={false}/>);
  fireEvent.click(screen.getByText("AI Smart Add"));
  await screen.findByText("3 remaining · 3 available to check");
};
const check = (id: number) => screen.getByRole("checkbox",{name:"Stop "+id});
beforeEach(() => {
  vi.resetAllMocks();
  commit.mockResolvedValue(true);
  vi.mocked(smartAdd.stay).mockResolvedValue(stay);
  vi.mocked(smartAdd.options).mockImplementation(async (_p,_r,{requestVersion,requestedIds}) => ({
    requestVersion, requestedIds, limited:false,
    options:[[1,2,3],[1,2],[1,3],[2,3],[1],[2],[3]].map(ids => item(ids)),
  }));
  vi.mocked(smartAdd.review).mockImplementation(async (_p,_r,_s,requestVersion,optionId) => ({
    requestVersion, consent:{optionId, included:optionId.split("-").map(Number),moves:[]},
    changes:[{day:2,before:day(2),after:day(2),roads:[],beforeRoads:[],added:[],removed:[],reordered:false}],
    feasible:true,reviewId:38,fingerprint:"ok",expiresAt:expiry(),conflicts:[],alternative:[],selectedHotspotIds:[1,2,3],
  }));
});

it("compares seven subsets, preserves all three requests, revokes consent on switching and sends the exact subset", async () => {
  await open();
  expect(screen.getByLabelText("Day 1 route map")).toBeVisible();
  fireEvent.click(screen.getByAltText("Stop 1"));
  fireEvent.click(check(2));
  fireEvent.click(check(3));
  fireEvent.click(await screen.findByText("Show all 7 combinations", {}, {timeout:3000}));
  expect(screen.getAllByRole("button",{ name:/^Review Stop/ })).toHaveLength(7);
  fireEvent.click(screen.getByRole("button",{ name:"Review Stop 1 + Stop 2 + Stop 3" }));
  const approve = await screen.findByLabelText("I approve this route");
  fireEvent.click(approve);
  expect(screen.getByText("Confirm 3 of 3")).toBeEnabled();
  fireEvent.click(screen.getByRole("button",{ name:"Review Stop 1 + Stop 3" }));
  const submit = await screen.findByText("Confirm 2 of 3");
  expect(submit).toBeDisabled();
  expect(check(2)).toBeChecked();
  expect(screen.getByText("Day 2 · 2099-01-02")).toBeVisible();
  expect(screen.queryByText(/₹/)).toBeNull();
  fireEvent.click(screen.getByLabelText("I approve this route"));
  fireEvent.click(submit);
  await waitFor(() => expect(commit).toHaveBeenCalledWith(11,38,false,undefined,{optionId:"1-3",included:[1,3],moves:[]}));
  expect(smartAdd.options).toHaveBeenCalledTimes(1);
});

it("shows conditional early starts, makes no review, and respects scope changes and cancellation", async () => {
  vi.mocked(smartAdd.options).mockImplementationOnce(async (_p,_r,{requestVersion,requestedIds}) => ({
    requestVersion, requestedIds, limited:true, options:[{...item([1]),status:"conditional",
      days:[{day:2, arrival:1100, spare:80, start:420, originalStart:480}]}],
  }));
  await open();
  fireEvent.click(screen.getByLabelText("Check earlier starts"));
  fireEvent.click(check(1));
  expect(await screen.findByText(/Start 08:00 → 07:00/, {}, {timeout:3000})).toBeVisible();
  expect(screen.getByText("Confirm 0 of 1")).toBeDisabled();
  expect(smartAdd.review).not.toHaveBeenCalled();
  vi.mocked(smartAdd.stay).mockResolvedValueOnce({...stay,mode:"day",beforeDays:[day(1)],candidates:[],total:0,requestable:0});
  fireEvent.click(screen.getByText("Day 1 only"));
  expect(await screen.findByText(/Some requested stops/)).toBeVisible();
  fireEvent.click(screen.getByText("Cancel"));
  expect(commit).not.toHaveBeenCalled();
});

it("rejects a stale version and resets the failed selection on Clear", async () => {
  await open();
  vi.mocked(smartAdd.options).mockResolvedValueOnce({ requestVersion:-1,requestedIds:[2],limited:false,options:[item([2])] });
  fireEvent.click(check(2));
  expect(await screen.findByText(/selection changed or expired/, {}, {timeout:3000})).toBeVisible();
  fireEvent.click(screen.getByText("Clear"));
  expect(screen.queryByText(/I approve/)).toBeNull();
  expect(commit).not.toHaveBeenCalled();
});

it("compares the exact approved replacement and move, then refuses a mismatched review", async () => {
  const replacement = { ...item([1]), removed:[{id:9,name:"Memorial",rowId:21,day:1}],
    moves:[{id:8,name:"Lake",rowId:20,from:1,to:2}] };
  vi.mocked(smartAdd.options).mockImplementation(async (_p,_r,request) => ({
    ...request, options:[replacement], limited:false,
  }));
  vi.mocked(smartAdd.review).mockImplementationOnce(async (_p,_r,_s,requestVersion,optionId) => ({
    requestVersion, consent:{optionId,included:[1],moves:[{rowId:20,to:3}]}, removalIds:[20,21],
    changes:[{day:2,before:day(2),after:day(2),roads:[],beforeRoads:[],added:[],removed:[],reordered:false}],
    feasible:true,reviewId:48,fingerprint:"ok",expiresAt:expiry(),conflicts:[],alternative:[],selectedHotspotIds:[1],
  }));
  await open();
  fireEvent.click(screen.getByText(/Existing visits/));
  fireEvent.click(screen.getByLabelText("May replace Memorial on Day 1"));
  fireEvent.click(screen.getByLabelText("Consider moving automatic visits"));
  fireEvent.click(check(1));
  fireEvent.click(await screen.findByRole("button",{name:"Review Stop 1"},{timeout:3000}));
  expect(vi.mocked(smartAdd.options).mock.calls[0][2]).toMatchObject({allowMoves:true, release:[21]});
  expect(await screen.findByText(/selection changed or expired/)).toBeVisible();
  expect(screen.queryByText(/I approve/)).toBeNull();
  expect(commit).not.toHaveBeenCalled();
});

it("discards a late search after Clear even when the client ignores cancellation", async () => {
  let finish: () => void;
  vi.mocked(smartAdd.options).mockImplementationOnce(async (_p,_r,{requestVersion,requestedIds}) =>
    new Promise(resolve => { finish = () => resolve({requestVersion, requestedIds, limited:false, options:[item([2])]}); }));
  await open();
  fireEvent.click(check(2));
  await waitFor(() => expect(smartAdd.options).toHaveBeenCalled(),{timeout:3000});
  fireEvent.click(screen.getByText("Clear"));
  finish();
  await screen.findByText("0 requested");
  expect(screen.queryByRole("button",{name:"Review Stop 2"})).toBeNull();
  expect(commit).not.toHaveBeenCalled();
});

it("shows measured detours, omitted reasons and the reviewed margin on the changed date", async () => {
  const first = stay.candidates[0];
  vi.mocked(smartAdd.stay).mockResolvedValueOnce({ ...stay, recommendedFitCount: 2,
    candidates: [{ ...first, availability: [{...first.availability[0], detourKm: 0.7, detourMinutes: 0, fit: "provisional"}] },
      ...stay.candidates.slice(1)] });
  vi.mocked(smartAdd.options).mockImplementation(async (_p,_r,{requestVersion, requestedIds}) => ({
    requestVersion,requestedIds,limited:false,options:[{...item([1]),missing:[2],
      omitted:[{id:2,name:"Stop 2",reason:"Closes before the proposed arrival."}],
      days:[{day:2,start:480,originalStart:480,arrival:1170,spare:10,waitingMinutes:0,savedWaitingMinutes:25}]}],
  }));
  await open();
  expect(screen.getByText(/Minimum detour 0 min · 0.7 km/)).toBeVisible();
  fireEvent.click(check(1));
  fireEvent.click(check(2));
  fireEvent.click(await screen.findByRole("button",{name:"Review Stop 1"},{timeout:3000}));
  expect(await screen.findByText("10 min to target (proposed)")).toBeVisible();
  expect(screen.getByText(/Closes before the proposed arrival/)).toBeVisible();
  expect(screen.getByText("Waiting · 25 → 0 min")).toBeVisible();
  expect(check(2)).toBeChecked();
  expect(screen.getByText("Confirm 1 of 2")).toBeDisabled();
});
