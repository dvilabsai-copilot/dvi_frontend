// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExploreDestinationControl, ExploreDestinationInfo } from "./ExploreDestinationControl";

afterEach(cleanup);
const defaults = { day: 7, selected: false, hasViaRoutes: true, standby: false, onToggle: () => {} };

describe("Explore Destination warning", () => {
  it("opens the original warning on click without toggling or changing a selection", () => {
    const onToggle = vi.fn();
    render(<ExploreDestinationControl {...defaults} selected onToggle={onToggle} />);
    const trigger = screen.getByRole("button", { name: "Day 7: Explore Destination" });
    expect(trigger.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(trigger);
    const popup = screen.getByRole("dialog", { name: "Via Route already selected" });
    expect(within(popup).getByText("Remove the Via Route for Day 7 before enabling Explore Destination.")).toBeTruthy();
    expect(onToggle).not.toHaveBeenCalled();
    fireEvent.keyDown(popup, { key: "Escape", code: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("restores normal toggling after removing the Via Route and clears the old warning", () => {
    const onToggle = vi.fn();
    const { rerender } = render(<ExploreDestinationControl {...defaults} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button", { name: "Day 7: Explore Destination" }));
    rerender(<ExploreDestinationControl {...defaults} hasViaRoutes={false} onToggle={onToggle} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Day 7: Explore Destination" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<ExploreDestinationControl {...defaults} onToggle={onToggle} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps standby guidance and does not toggle", () => {
    const onToggle = vi.fn();
    render(<ExploreDestinationControl {...defaults} hasViaRoutes={false} standby onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button", { name: "Day 7: Explore Destination" }));
    expect(screen.getByRole("dialog", { name: "No Vehicle (preview)" })).toBeTruthy();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("shows affected days from the header info button", () => {
    render(<ExploreDestinationInfo viaDays={[7, 2]} />);
    fireEvent.click(screen.getByRole("button", { name: "Explore Destination information" }));
    expect(within(screen.getByRole("dialog")).getByText("Remove the Via Routes for Days 2, 7 before enabling Explore Destination.")).toBeTruthy();
  });

  it("shows normal guidance when no Via Route is selected", () => {
    render(<ExploreDestinationInfo viaDays={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Explore Destination information" }));
    expect(within(screen.getByRole("dialog")).getByText("Explore Destination means local sightseeing after arriving at the destination.")).toBeTruthy();
  });
});
