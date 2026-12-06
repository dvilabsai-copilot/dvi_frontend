import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { TripAdvisor } from "./TripAdvisor";
import { TripAdvisorCommitments, type Commitments } from "./TripAdvisorCommitments";

vi.mock("@/lib/api", () => ({ api: vi.fn(), isImpersonationBrowserSession: () => false }));
vi.mock("@/services/accessControl", () => ({ getAuthenticatedRoleId: () => 1 }));

const flightTrip: Commitments = {
  arrival: { date: "2026-12-16", time: "09:00", location: "Arrival airport", mode: "flight" },
  pickup: { date: "2026-12-16", time: "09:30" },
  departure: { date: "2026-12-19", time: "19:00", location: "Departure airport", mode: "flight" },
  reportBy: { date: "2026-12-19", time: "17:00" },
  days: [{ day: 1, date: "2026-12-16", overnightDestination: "City", hotelCutoff: "20:00",
    lunch: { start: "13:00", end: "13:45" }, via: [], activities: [], manualVisits: [] }],
};

describe("Trip Advisor commitments", () => {
  it("shows saved times while the recommendation is pending and after generation fails", async () => {
    let failGeneration: (reason: Error) => void = () => {};
    vi.mocked(api).mockImplementation(path => path.endsWith("/commitments") ? Promise.resolve(flightTrip) :
      new Promise((_, reject) => { failGeneration = reject; }));
    render(<TripAdvisor quoteId="PHASE-ONE" />);
    fireEvent.click(screen.getByRole("button", { name: "AI Trip Advisor" }));
    const commitments = await screen.findByRole("region", { name: "Fixed trip commitments" });
    await within(commitments).findByText(/19 Dec · 5:00 PM/);
    expect(within(commitments).getByText(/19 Dec · 7:00 PM/)).toBeVisible();
    expect(within(commitments).getByText("8:00 PM")).toBeVisible();
    expect(screen.getByText("Reviewing the itinerary…")).toBeVisible();
    failGeneration(new Error("Generation failed"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Generation failed");
    expect(within(commitments).getByText(/19 Dec · 5:00 PM/)).toBeVisible();
  });

  it("uses the final-day cutoff and no hotel cutoff on a road day trip", () => {
    const roadTrip: Commitments = { ...flightTrip, departure: { ...flightTrip.departure, mode: "road" }, days: [] };
    render(<TripAdvisorCommitments value={roadTrip} error="" />);
    expect(screen.getByText("Final-day cutoff")).toBeVisible();
    expect(screen.getByText("Trip departure")).toBeVisible();
    expect(screen.queryByText("Airport report by")).not.toBeInTheDocument();
    expect(screen.queryByText("Hotel cutoffs")).not.toBeInTheDocument();
  });
});
