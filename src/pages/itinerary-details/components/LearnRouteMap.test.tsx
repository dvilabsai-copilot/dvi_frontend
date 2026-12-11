import { fireEvent, render, screen } from "@testing-library/react";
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
