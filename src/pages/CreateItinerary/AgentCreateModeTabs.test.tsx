import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentCreateModeTabs } from "./AgentCreateModeTabs";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("Create Itinerary Hotels availability", () => {
  it("opens the notice without changing the selected mode and allows reopening it", () => {
    vi.stubEnv("VITE_ENABLE_HOTEL_BOOKING", "false");
    const onChange = vi.fn();
    render(<AgentCreateModeTabs value="both" onChange={onChange} />);
    const hotels = screen.getByRole("tab", { name: "Hotels" });

    for (let click = 0; click < 2; click++) {
      fireEvent.click(hotels);
      const dialog = screen.getByRole("dialog", { name: "Hotels" });
      expect(within(dialog).getByText("This feature is coming soon.")).toBeVisible();
      expect(onChange).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    }

    expect(screen.getByRole("tab", { name: "Tours & Bookings" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Cabs" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("vehicle");
  });

  it("selects the existing Hotels mode when bookings are enabled", () => {
    vi.stubEnv("VITE_ENABLE_HOTEL_BOOKING", "true");
    const onChange = vi.fn();
    render(<AgentCreateModeTabs value="both" onChange={onChange} />);

    fireEvent.click(screen.getByRole("tab", { name: "Hotels" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("hotel");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
