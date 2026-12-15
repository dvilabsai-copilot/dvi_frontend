import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ManualFitHerePreviewDialog } from "./ManualFitHerePreviewDialog";

describe("Exact Fit Here timeline", () => {
  it("shows why an attempted schedule failed and keeps the hotel arrival visible after row 14", () => {
    const finalizedTimeline = Array.from({ length: 15 }, (_, index) => ({
      type: "attraction",
      text: `Visit ${index + 1}`,
      hotspot_ID: index + 1,
      timeRange: "09:00 AM - 09:30 AM",
    }));
    render(<ManualFitHerePreviewDialog open onClose={vi.fn()} onConfirm={vi.fn()}
      selectedHotspot={{ timeSpend: 1, durationMinutes: 65 }} attempt={{
      attemptId: "exact-qa", selectedHotspotId: 2, planId: 1, routeId: 1,
      resultType: "CANNOT_FIT", canConfirm: false,
      rejectedReasons: ["This position does not preserve Lunch Break (13:00–13:45)."],
      finalizedTimeline: [...finalizedTimeline, {
        type: "checkin", text: "Check-in at Casa Montana", hotspot_ID: 0, timeRange: "07:08 PM",
      }],
    }} />);

    expect(screen.getByText("Attempted Timeline")).toBeVisible();
    expect(screen.getByText("1 hr 5 min")).toBeVisible();
    expect(screen.getAllByText(/does not preserve Lunch Break/).length).toBeGreaterThan(0);
    const timeline = within(screen.getByTestId("fit-here-main-timeline"));
    expect(timeline.getByText("Visit 15")).toBeVisible();
    expect(timeline.getByText("Check-in at Casa Montana")).toBeVisible();
    expect(timeline.getByText("07:08 PM")).toBeVisible();
    expect(screen.getByRole("button", { name: "Cannot Confirm This Position" })).toBeDisabled();
    expect(screen.queryByText("Can Fit Directly")).toBeNull();
  });
});
