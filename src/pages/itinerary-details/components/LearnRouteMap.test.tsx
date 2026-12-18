import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { LearnRouteMap } from "./LearnRouteMap";
vi.mock("@/lib/api", () => ({ api: vi.fn() }));

it("loads the selected day's saved and historical maps only on demand", async () => {
  const stop = { kind: "visit", name: "Beach", point: null, hotspotId: 3, start: 825, end: 885, manual: true, incoming: null };
  vi.mocked(api).mockResolvedValueOnce({ stops: [stop], legs: null }).mockResolvedValueOnce({ stops: [], legs: null });
  render(<LearnRouteMap context={{ quoteId: "QA", day: 2, versions: [{ id: 434, label: "Manual insertion #434" }] }} />);
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Show Map" }));
  expect(await screen.findByText("Manual", { exact: true })).toBeVisible();
  expect(screen.getByText("13:45–14:45")).toBeVisible();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "434-before" } });
  expect(await screen.findByText("No saved stops for this route.")).toBeVisible();
  expect(api).toHaveBeenLastCalledWith("itineraries/hotspot-scenario-md/QA/map/2?version=434-before", expect.anything());
});

it("shows matching road geometry alongside saved distances without plotting unmatched legs", async () => {
  vi.mocked(api).mockResolvedValueOnce({
    stops: [
      { kind: "start", name: "Hotel", point: { lon: 80, lat: 12 }, start: 900, end: 900, incoming: null },
      { kind: "visit", name: "Monuments", point: { lon: 80.1, lat: 12.1 }, start: 920, end: 1000,
        incoming: { start: 900, end: 920, km: 15.3 } },
      { kind: "visit", name: "Beach", point: { lon: 80.2, lat: 12.2 }, start: 1010, end: 1040,
        incoming: { start: 1000, end: 1010, km: 0.9 } },
    ],
    legs: [null, { km: 0.9, coordinates: [[80.1, 12.1], [80.19, 12.17], [80.2, 12.2]] }],
  });
  render(<LearnRouteMap context={{ quoteId: "QA", day: 2, versions: [] }} />);
  fireEvent.click(screen.getByRole("button", { name: "Show Map" }));
  const figure = await screen.findByRole("figure", { name: "Saved route map" });
  expect(figure.querySelectorAll("polyline")).toHaveLength(1);
  expect(within(figure).getByText("Road geometry unavailable for this saved leg")).toBeVisible();
  expect(within(figure).getByText("Drive 16:40–16:50 · 0.9 km")).toBeVisible();
});

it("keeps verified legs and explains an unresolved hotel pin without linking through it", async () => {
  const pin = {name:"Airport",kind:"start",point:{lon:80,lat:12},start:480,end:480,incoming:null,hotspotId:null};
  vi.mocked(api).mockResolvedValueOnce({note:"Check the overnight hotel location.",
    stops:[pin,{...pin,name:"Museum",kind:"visit",point:{lon:80.2,lat:12}}, {...pin,kind:"end",name:"Overnight",point:null}],
    legs:[{coordinates:[[80,12],[80.2,12]],km:24},null]});
  render(<LearnRouteMap context={{quoteId:"QA",day:1,versions:[]}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Show Map"}));
  expect(await screen.findByText("Check the overnight hotel location.")).toBeVisible();
  expect(screen.getByText(/Partial map/)).toBeVisible();
  expect(screen.getByText("Coordinates unavailable")).toBeVisible();
  expect(screen.getByText(/OpenStreetMap contributors/)).toBeVisible();
});
