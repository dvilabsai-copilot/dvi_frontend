import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "@/lib/api";
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
import { ManualAiFitDialog, type ManualFitResult } from "./ManualAiFitDialog";

const day = { day: 1, entry: 0, parking: 100, arrival: 700, target: 900, timeline: [
  { kind: "Drive", name: "Temple", start: 540, end: 556, km: 5.1 },
  { kind: "Visit", name: "Temple", start: 556, end: 676, km: null, hotspotId: 208 },
]};
const result: ManualFitResult = { fits: true, reasons: [], order: [{ id: 208, name: "Temple" }], removed: [],
  review: { id: 99, state: "ready", after: [day], before: [day] } };
const preview = (data: ManualFitResult) => <ManualAiFitDialog name="Temple" selectedId={208} planId={1} result={data} onClose={() => {}} />;

it("shows the validated route first, marks only the visit and states when nothing is removed", () => {
  render(preview(result));
  const cards = within(screen.getByRole("region", { name: "Day 1 proposed route" })).getAllByRole("listitem");
  expect(within(cards[0]).getByText("Travel to Temple")).toBeVisible();
  expect(within(cards[0]).getByText("09:00–09:16 · 5.1 km")).toBeVisible();
  expect(within(cards[0]).queryByText("INSERTED")).toBeNull();
  expect(within(cards[1]).getByText("INSERTED")).toBeVisible();
  expect(screen.getByText(/the plan keeps the scheduled visits/i)).toBeVisible();
  expect(screen.getByRole("button", {name: "Confirm this route"})).toBeEnabled();
});
const detour = { minutes: 67, limitMinutes: 40, km: 52.5, limitKm: 25 };
it("shows red detour costs, requires consent per review and sends it only on confirmation", async () => {
  const view = render(preview({ ...result, detour }));
  expect(screen.getByText("27 min over")).toBeVisible();
  expect(screen.getByText("27.5 km over")).toBeVisible();
  expect(screen.getByText("PROPOSED · OVER LIMIT").closest('[role="listitem"]')).toHaveClass("bg-red-50");
  expect(screen.queryByText("INSERTED")).toBeNull();
  const confirm = screen.getByRole("button", { name: "Confirm this route" });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(confirm).toBeEnabled();
  view.rerender(preview({ ...result, detour: { ...detour, minutes: 35, km: 25.9 }, review: { ...result.review!, id: 101 } }));
  expect(screen.getByText("0.9 km over")).toBeVisible();
  expect(screen.queryByText("27 min over")).toBeNull();
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  vi.mocked(api).mockRejectedValueOnce(new Error("Test submission"));
  fireEvent.click(confirm);
  expect(await screen.findByRole("alert")).toHaveTextContent("Test submission");
  expect(api).toHaveBeenCalledWith("itineraries/1/manual-ai-fit/reviews/101/confirm",
    { method: "POST", body: { confirmed: true, acknowledgeDetour: true, acknowledgeReplacement: false } });
  vi.mocked(api).mockClear();
});

it("shows a blocked detour and the missed stop without offering to save it", () => {
  const failed = { day: 1, fits: false, reasons: ["Closed"], detour,
    attempt: [...day.timeline, { ...day.timeline[1], hotspotId: 1, name: "Garden", conflict: "No valid visit window" }] };
  const view = render(preview(failed));
  const route = within(screen.getByRole("region", { name: "Day 1 estimated route" }));
  expect(route.getByText("PROPOSED · OVER LIMIT")).toBeVisible();
  expect(route.getByText("No valid visit window")).toBeVisible();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("button", { name: /Confirm/i })).toBeNull();
  view.rerender(preview({ ...failed, nextDay: { ...result, review: { ...result.review!, after: [{ ...day, day: 2 }] } } }));
  expect(screen.getByRole("button", { name: "Add to Day 2" })).toBeEnabled();
  expect(screen.getByText("INSERTED")).toBeVisible();
});

it("lists actual replacements and requires acknowledgment before confirmation", () => {
  render(preview({ ...result, removed: ["Garden"] }));
  const removals = within(screen.getByRole("region", {name: "Hotspots removed to fit this visit"}));
  expect(removals.getByText("Garden")).toBeVisible();
  const confirm = screen.getByRole("button", {name: "Confirm this route"});
  expect(confirm).toBeDisabled();
  fireEvent.click(removals.getByRole("checkbox"));
  expect(confirm).toBeEnabled();
});

it("shows the day's full opening windows inside existing and inserted visit cards", () => {
  const museum = { kind: "Visit", name: "Museum", start: 825, end: 885, km: null, hotspotId: 3,
    openingWindows: [{ start: 540, end: 750 }, { start: 780, end: 990 }] };
  const beach = { ...museum, name: "Beach", hotspotId: 208, openingWindows: [{ start: 0, end: 1440 }] };
  render(preview({ ...result, review: { ...result.review!, after: [{ ...day,
    timeline: [day.timeline[0], museum, beach, { ...museum, name: "Garden", openingWindows: [] }] }] } }));
  const [drive, existing, inserted, missing] = screen.getAllByRole("listitem");
  expect(within(drive).queryByText(/Op Hours/)).toBeNull();
  expect(within(existing).getByText("Op Hours 09:00–12:30, 13:00–16:30")).toBeVisible();
  expect(within(inserted).getByText("Op Hours Open 24 hours")).toBeVisible();
  expect(within(inserted).getByText("INSERTED")).toBeVisible();
  expect(within(missing).getByText("Op Hours Unavailable")).toBeVisible();
});
it("keeps an unsuccessful attempt out of the proposed route diagram", () => {
  render(preview({fits: false, reasons: ["Closed"], order: result.order}));
  expect(screen.getByText("Closed")).toBeVisible();
  expect(screen.queryByText("No hotspots removed.")).toBeNull();
  expect(screen.queryByRole("button", {name: "Confirm this route"})).toBeNull();
});

it("plots returned roads on demand, retries a missing route and reuses it on reopening", async () => {
  const road = { coordinates: [[76.6,12.3],[76.61,12.29],[76.61,12.31]], km:3.4 };
  vi.mocked(api).mockResolvedValueOnce({ legs: null }).mockResolvedValueOnce({ legs: [road, road, road] });
  const view = render(preview(result));
  expect(screen.queryByRole("button", { name: "Show Map" })).toBeNull();
  const mappedResult: ManualFitResult = { ...result, review: { ...result.review!, after: [
    { ...day, mapStops: [
      { kind: "start", name: "Mysuru Station", point: {lat:12.3,lon:76.6}, hotspotId:null, start:480,end:480,incoming:null },
      { kind: "visit", name: "Palace", point: {lat:12.31,lon:76.61}, hotspotId:44, start:540,end:580,
        incoming:{ start:480,end:510,km:3.4 } },
      { kind: "visit", name: "Temple", point: {lat:12.31,lon:76.61}, hotspotId:208,start:600,end:660,
        incoming:{start:580,end:585,km:0} },
      { kind: "end", name: "Hotel", point:null, hotspotId:null,start:690,end:690,incoming:{start:660,end:690,km:5} },
    ] },
  ] } };
  view.rerender(preview(mappedResult));
  const show = screen.getByRole("button", { name: "Show Map" });
  expect(show).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(show);
  const map = within(screen.getByRole("figure", {name:"Proposed route map"}));
  expect(map.getByRole("img")).toBeVisible();
  const retry = await map.findByRole("button", {name:"Retry map"});
  expect(map.getByRole("img").querySelector("polyline")).toBeNull();
  fireEvent.click(retry);
  await map.findByText("Driving route · OSRM");
  const paths = map.getByRole("img").querySelectorAll("polyline");
  expect(paths.length).toBe(3);
  expect(paths[0].getAttribute("points")?.split(" ")).toHaveLength(3);
  const [start, palace, temple, hotel] = map.getAllByRole("listitem").map(row => within(row));
  expect(start.getByText("Mysuru Station")).toBeVisible();
  expect(palace.getByText("Drive 08:00–08:30 · 3.4 km")).toBeVisible();
  expect(palace.queryByText("Inserted")).toBeNull();
  expect(temple.getByText("Inserted")).toBeVisible();
  expect(temple.getByText("10:00–11:00")).toBeVisible();
  expect(temple.getByText("Drive 09:40–09:45 · 0 km")).toBeVisible();
  expect(hotel.getByText("Coordinates unavailable")).toBeVisible();
  expect(screen.getByRole("region", { name: "Day 1 proposed route" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Hide Map" }));
  expect(screen.queryByRole("figure", { name: "Proposed route map" })).toBeNull();
  fireEvent.click(screen.getByRole("button", {name:"Show Map"}));
  expect(api).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenCalledWith("itineraries/1/manual-ai-fit/reviews/99/road-map", {redirectOnForbidden:false});
  view.rerender(preview({ ...mappedResult, detour }));
  const warningMap = within(screen.getByRole("figure", { name:"Proposed route map" }));
  expect(warningMap.getByText("Proposed · Over limit").closest("li")).toHaveClass("bg-red-50");
  expect(warningMap.getByRole("img").querySelector('circle[fill="#b91c1c"]')).toBeTruthy();
});

it("shows why Day 1 failed and confirms using the verified next-day review", async () => {
  vi.mocked(api).mockRejectedValueOnce(new Error("Review expired"));
  render(preview({ day: 1, fits: false, status: "does_not_fit", reasons: ["The temple closes too early."],
    nextDay: { ...result, day: 2, review: { id: 101, state: "review", after: [{ ...day, day: 2 }] } } }));
  expect(screen.getByText("The temple closes too early.")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Day 2 (next day) · Verified timeline" })).toBeVisible();
  expect(screen.getByText(/Temple fits from 9:16 AM to 11:16 AM/)).toBeVisible();
  expect(screen.getByRole("region", { name: "Day 2 proposed route" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Confirm this route" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("itineraries/1/manual-ai-fit/reviews/101/confirm",
    { method: "POST", body: { confirmed: true, acknowledgeReplacement: false } }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Review expired");
});

it("reports unconfirmed admission for both days without a confirmable route", () => {
  const reasons = ["Admission needs confirmation before DVi can verify a visit here."];
  render(preview({ day: 1, fits: false, status: "cannot_verify", reasons,
    nextDay: { day: 2, fits: false, status: "cannot_verify", reasons } }));
  expect(screen.getByRole("heading", { name: "Day 2 (next day) · Could not verify a fit" })).toBeVisible();
  expect(screen.getAllByText(reasons[0])).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Confirm this route" })).toBeNull();
});

it("checks the reservation on the selected next day and only then offers to add its reviewed visit", async () => {
  const reasons = ["Admission needs confirmation before DVi can verify a visit here."];
  vi.mocked(api).mockResolvedValueOnce({ day: 2, status: "does_not_fit", fits: false, reasons: ["The route cannot reach the confirmed entry time."] })
    .mockResolvedValueOnce({ ...result, day: 2, admissionConfirmed: true,
      review: { id: 105, state: "review", after: [{ ...day, day: 2 }] } });
  render(preview({ day: 1, fits: false, status: "cannot_verify", reasons,
    admissionRequired: { routeId: 4, date: "2026-12-21" },
    nextDay: { day: 2, fits: false, status: "cannot_verify", reasons, admissionRequired: { routeId: 5, date: "2026-12-22" } } }));
  const form = within(screen.getByRole("form", { name: "Confirm Day 2 admission" }));
  const check = form.getByRole("button", { name: "Check Day 2 fit" });
  expect(check).toBeDisabled();
  fireEvent.change(form.getByLabelText("Entry time (local)"), { target: { value: "09:00" } });
  fireEvent.change(form.getByLabelText("Reservation reference"), { target: { value: " QA-SLOT " } });
  fireEvent.click(check);
  expect(await screen.findByText("The route cannot reach the confirmed entry time.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Add to Day 2" })).toBeNull();
  fireEvent.change(form.getByLabelText("Entry time (local)"), { target: { value: "09:16" } });
  fireEvent.click(check);
  expect(await screen.findByRole("heading", { name: "Day 2 (next day) · Verified timeline" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Add to Day 2" })).toBeEnabled();
  expect(api).toHaveBeenLastCalledWith("itineraries/1/manual-ai-fit/routes/5/preview", {
    method: "POST", body: { selectedHotspotId: 208, admission: { date: "2026-12-22", startTime: "09:16", reference: "QA-SLOT" } },
    redirectOnForbidden: false,
  });
});
