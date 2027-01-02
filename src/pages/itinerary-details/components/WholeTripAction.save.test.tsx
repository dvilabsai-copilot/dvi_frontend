// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { WholeTripAction } from "./WholeTripAction";

vi.mock("@/lib/api", () => ({ API_BASE_URL: "http://localhost:4006/api/v1", api: vi.fn(), isImpersonationBrowserSession: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

it("confirms removed visits and saves a verified whole-trip route", async () => {
  const before = { day: 1, date: "2026-12-29", pickup: "Madurai", destination: "Rameswaram",
    target: 1180, deadline: 1200, arrival: 1125, warnings: [],
    timeline: [{ kind: "Visit", name: "Museum", hotspotId: 18, start: 600, end: 660, km: null, road: null }] };
  const after = { ...before,
    timeline: [{ kind: "Visit", name: "Temple", hotspotId: 19, start: 610, end: 670, km: null, road: null }] };
  vi.mocked(api).mockResolvedValueOnce({ quote: "QA1", fingerprint: "a".repeat(64),
    proposalHash: "b".repeat(64), canReview: true, warnings: [], days: [
      { day: 1, before, after, roads: [], beforeRoads: [], added: [19], movedIn: [], movedOut: [18], status: "verified" },
    ] }).mockResolvedValueOnce({ state: "applied", id: 77 });
  const onSaved = vi.fn();
  render(<WholeTripAction quote="QA1" plan={47} onSaved={onSaved} />);
  fireEvent.click(screen.getByRole("button", { name: "Optimize Entire Trip" }));
  fireEvent.click(await screen.findByRole("button", { name: "Compare" }));
  fireEvent.click(screen.getByRole("button", { name: "Choose Proposed Route" }));
  expect(screen.getByText("Day 1: Museum")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
  await waitFor(() => expect(api).toHaveBeenCalledWith("itineraries/47/whole-trip/apply",
    expect.objectContaining({ body: { fingerprint: "a".repeat(64), proposalHash: "b".repeat(64),
      day: 1, approvedRemovals: [18] } })));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
});
