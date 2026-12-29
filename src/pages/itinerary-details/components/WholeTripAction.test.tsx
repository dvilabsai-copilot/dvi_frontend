// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { WholeTripAction, type TripLauncher } from "./WholeTripAction";
import { LearnSelectedRoute } from "./LearnSelectedRoute";

vi.mock("@/lib/api", () => ({
  API_BASE_URL: "http://localhost:4006/api/v1", api: vi.fn(), isImpersonationBrowserSession:vi.fn() }));

const stop = { kind: "Visit", name: "Memorial", start: 718, end: 763, hotspotId: 18, km: null, road: null };
const first = { day: 1, date: "2026-12-29", pickup: "Madurai", destination: "Rameswaram",
  target: 1180, deadline: 1200, arrival: 1125, warnings: [], timeline: [] };
const second = { ...first, day: 2, date: "2026-12-30", pickup: "Rameswaram", destination: "Kanyakumari" };
const preview = { quote: "QA1", warnings: [], days: [
  { day: 1, before: first, after: { ...first, timeline: [stop] }, added: [], movedIn: [18], movedOut: [], status: "verified" },
  { day: 2, before: { ...second, timeline: [stop] }, after: { ...second, timeline: [{ ...stop, hotspotId: 19, name: "Church" }] },
    added: [19], movedOut: [18], movedIn: [], status: "verified" },
] };
const open = () => fireEvent.click(screen.getByRole("button", { name: "Optimize Entire Trip" }));
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api).mockResolvedValue(preview);
});

it("compares both sides of a move and makes no approval or save request", async () => {
  render(<WholeTripAction quote="QA1" plan={47} />);
  expect(api).not.toHaveBeenCalled();
  open();
  expect(await screen.findByText("Memorial moved from Day 2 to Day 1.")).toBeVisible();
  expect(screen.getByText("MOVED IN")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /^Day 2/ }));
  fireEvent.click(screen.getByRole("button", { name: "Compare" }));
  expect(screen.getByText("MOVED OUT")).toBeVisible();
  expect(screen.getByText("NEW")).toBeVisible();
  expect(api).toHaveBeenCalledWith("itineraries/47/whole-trip/preview", expect.objectContaining({ body: {} }));
  expect(api).toHaveBeenCalledTimes(1);
});

it("checks one requested hotspot across days and keeps flexible lunch opt-in", async () => {
  const ref = createRef<TripLauncher>();
  render(<WholeTripAction ref={ref} quote="QA1" plan={47} />);
  act(() => ref.current!.open(19));
  expect(await screen.findByText("Your selected stop is proposed on Day 2.")).toBeVisible();
  expect(api).toHaveBeenLastCalledWith("itineraries/47/whole-trip/preview", expect.objectContaining({ body: { requestedId: 19 } }));
  fireEvent.click(screen.getByRole("checkbox"));
  expect(await screen.findByText("NEW")).toBeVisible();
  expect(api).toHaveBeenLastCalledWith("itineraries/47/whole-trip/preview", expect.objectContaining({ body: { requestedId: 19, flexible: true } }));
});

it("displays one selected route for an unchanged preview", async () => {
  vi.mocked(api).mockResolvedValueOnce({ ...preview, days: [{ ...preview.days[0], movedIn: [], after: null, status: "unchanged" }] });
  render(<WholeTripAction quote="QA1" plan={47} />);
  open();
  expect(await screen.findByText("Selected Route")).toBeVisible();
  expect(screen.queryByText("Compare")).toBeNull();
});

it.each([false,true])("Learn uses a real prior version only when changed is %s", async changed => {
  vi.mocked(api).mockResolvedValue({ stops: [], legs: null });
  render(<LearnSelectedRoute context={{ quoteId: "QA", day: 1, versions: [] }} selection={{
    runId: 31, version: "1", source: "rules", history: [{ id: 31, createdAt: "2026-12-19", changed }],
    selected: [{ id: 1, name: "Museum", locked: false, reason: "Morning window", score: 22, source: "rules" }],
    rejected: [{ id: 2, name: "Temple", reason: "Closed today" }],
    metrics: { km: 21.2, driveMinutes: 60, waitingMinutes: 10, arrival: 1125, marginMinutes: 75 },
  }} />);
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Show Map"}));
  expect(await screen.findByText("No saved stops for this route.")).toBeVisible();
  expect(screen.getByText("Morning window")).toBeVisible();
  expect(screen.getByText("Decision history · Day 1")).toBeVisible();
  expect(screen.getByText("2 hotspots · 1 selected · 1 not selected")).toBeVisible();
  expect(screen.getByText("Closed today")).toBeVisible();
  expect(screen.getByText("Temple").closest("details")).toHaveAttribute("open");
  expect(screen.getByText("18:45")).toBeVisible();
  expect(screen.getByText(/Closed today/)).toBeInTheDocument();
  if (!changed) {
    expect(screen.queryByText("Previous Route")).toBeNull();
    expect(screen.queryByText("Compare")).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
    return;
  }
  fireEvent.click(screen.getByText("Previous Route"));
  await waitFor(() => expect(api).toHaveBeenCalledWith("itineraries/hotspot-scenario-md/QA/map/1?version=31-before", expect.anything()));
});

it("shows saved evidence once instead of repeating the generated markdown as decision history", async () => {
  const { SourcePreviewDialog } = await import("./ShareAndSourceDialogs");
  vi.mocked(api).mockResolvedValue({ stops: [], legs: null });
  const selection = {
    source: "inherited", version: null, runId: null, history: [], rejected: [],
    selected: ["Gandhi Museum", "Palace"].map((name, i) => ({
      name, id: i+1, locked: false, reason: "", source: "retained", score: null, originalReasonMissing: true,
      admissionPending: i === 0,
      details: ["Priority " + (i+2)], fit: i === 0 ? "Fits the afternoon window." : undefined,
    })),
    metrics: { km: 21.2, driveMinutes: 60, waitingMinutes: 10, arrival: 1125, marginMinutes: 75 },
  };
  render(<SourcePreviewDialog open setOpen={vi.fn()} heading="Learn" loading={false} error={null}
    markdown="Gandhi Museum" map={{ quoteId: "QA", day: 1, versions: [], selection }} />);
  expect(await screen.findByText("Gandhi Museum")).toBeVisible();
  expect(screen.getByText("Admission pending").closest("li")).toHaveTextContent("Gandhi Museum");
  expect(screen.getByText(/original selection reasons/)).toBeVisible();
  expect(screen.getByText("Priority 2")).toBeVisible();
  expect(screen.getByText("Fits the afternoon window.")).toBeVisible();
  expect(screen.getByText(/no recorded reasons for skipped hotspots/)).toBeVisible();
  expect(screen.queryByText("Compare")).toBeNull();
});

it("distinguishes verified replay decisions from original skip records", async () => {
  vi.mocked(api).mockResolvedValue({ stops: [], legs: null });
  const selection = {
    source: "inherited", version: null, runId: null, history: [],
    rejected: [{ id: 8, name: "Garden", reason: "Scheduled on Day 2." }],
    selected: [{ name: "Temple", id: 1, locked: false, reason: "Reserved a priority slot.", source: "retained",
      score: null, originalReasonMissing: true, replayed: true }],
    metrics: { km: 21, driveMinutes: 60, waitingMinutes: 0, arrival: 1200, marginMinutes: 0 },
  };
  render(<LearnSelectedRoute context={{ quoteId: "QA", day: 1, versions: [] }} selection={selection} />);
  expect(await screen.findByText("Planner replay")).toBeVisible();
  expect(screen.getByText("Why these stops were selected")).toBeVisible();
  expect(screen.getByText("Reserved a priority slot.")).toBeVisible();
  expect(screen.getByText("Scheduled on Day 2.")).toBeVisible();
  expect(screen.queryByText("Compare")).toBeNull();
});

it.each([[1,false,true],[1,true,false],[4,false,false]] as const)(
  "gates pin and opening-hours repairs for role %i and impersonation %s", (role,impersonating,allowed) => {
    localStorage.setItem("accessToken","test."+btoa(JSON.stringify({role}))+".test");
    vi.mocked(isImpersonationBrowserSession).mockReturnValue(impersonating);
    try {
      render(<LearnSelectedRoute context={{quoteId:"QA",day:2,versions:[]}} selection={{
        source:"saved",version:"stay-v2",runId:14,history:[],selected:[],
        metrics:{km:0,driveMinutes:0,waitingMinutes:0,arrival:0,marginMinutes:0},
        rejected:[{id:41,name:"Temple",reasonCode:"PIN",reason:"Entrance requires verification."},
          {id:42,name:"Garden",reasonCode:"HOURS",reason:"Schedule uncertain."},
          {id:43,name:"Park",reasonCode:"ROAD_UNAVAILABLE",reason:"Road coordinates need review."},
          {id:44,name:"Beach",reason:"This entrance needs a verified map pin."}],
      }}/>);
      const links = screen.queryAllByRole("link");
      expect(links.map(link=>link.getAttribute("href"))).toEqual(allowed ?
        ["/hotspots/41/edit","/hotspots/42/edit","/hotspots/44/edit"] : []);
      expect(api).not.toHaveBeenCalled();
    } finally { localStorage.removeItem("accessToken"); }
  });

it("labels a legacy check separately and keeps the original map without an invented comparison",async()=>{
  vi.mocked(api).mockResolvedValue({stops:[],legs:null});
  const selection={source:"saved",version:null,runId:null,history:[],skipCheckAt:"2026-12-18T06:00:00Z",
    selected:[{id:40,name:"Pamban Bridge",reason:"",source:"saved",score:null,originalReasonMissing:true}],
    rejected:[{id:651,name:"Kundhukal Beach",reason:"Fits individually in this check."},
      {id:27,name:"Mahal",reason:"Already scheduled on Day 1."}]};
  render(<LearnSelectedRoute context={{quoteId:"QA",day:2,versions:[]}} selection={selection}/>);
  expect(await screen.findByText("Saved route check")).toBeVisible();
  expect(screen.getByText("3 hotspots · 1 selected · 2 not selected")).toBeVisible();
  expect(screen.getByText("Fits individually in this check.")).toBeVisible();
  expect(screen.getByText("Already scheduled on Day 1.")).toBeVisible();
  expect(screen.queryByText(/This save has no recorded reasons/)).toBeNull();
  expect(screen.queryByText("Compare")).toBeNull();
});

it("runs a legacy check only on request and never treats a complete stay with no rejections as legacy", async () => {
  vi.mocked(api).mockReset().mockResolvedValue({stops:[],legs:[]});
  const selection = {source:"saved",version:null,runId:null,needsSkipCheck:true,history:[],selected:[],rejected:[],
    metrics:{km:0,driveMinutes:0,waitingMinutes:0,arrival:0,marginMinutes:0}};
  const context={quoteId:"QA",day:2,versions:[]};
  const view = render(<LearnSelectedRoute context={context} selection={selection}/>);
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Show Map"}));
  expect(await screen.findByText("No saved stops for this route.")).toBeVisible();
  expect(api).toHaveBeenCalledTimes(1);
  vi.mocked(api).mockResolvedValueOnce({selection:{...selection,needsSkipCheck:false,skipCheckAt:new Date().toISOString(),
    rejected:[{id:1,name:"Museum",reason:"Day 2 needs an earlier pickup."}]}});
  fireEvent.click(screen.getByText("Check other hotspots"));
  expect(await screen.findByText("Day 2 needs an earlier pickup.")).toBeVisible();
  expect(api).toHaveBeenLastCalledWith("itineraries/hotspot-scenario-md/QA/check-skips/2",expect.objectContaining({method:"POST"}));
  view.rerender(<LearnSelectedRoute context={context} selection={{...selection,version:"stay-v2"}}/>);
  expect(screen.queryByText("Check other hotspots")).toBeNull();
  expect(screen.queryByText("Museum")).toBeNull();
});

 it("retains a current route and requests a new preview without saving", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  try {
    vi.mocked(api).mockResolvedValueOnce(preview).mockResolvedValueOnce({ ...preview, days: preview.days.map(d => ({ ...d, after: null, movedIn: [], movedOut: [], added: [], status: "protected" })) });
    render(<WholeTripAction quote="QA1" plan={47} />);
    open();
    await screen.findByText("Memorial moved from Day 2 to Day 1.");
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose Current Route" }));
    await waitFor(() => expect(api).toHaveBeenLastCalledWith("itineraries/47/whole-trip/preview", expect.objectContaining({ body: { retainedDays: [1] } })));
    expect(await screen.findByRole("button", { name: /Day 1.*Current Route Selected/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Choose Proposed Route" })).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
  } finally { confirm.mockRestore(); }
});
