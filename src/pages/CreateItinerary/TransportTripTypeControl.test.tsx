// @vitest-environment jsdom
// DVI_TRIP_TYPE_TOUR_UPCOMING_V2
import { useState, type FormEvent } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransportTripTypeControl } from "./TransportTripTypeControl";
import type { TransportTripType } from "./helpers/useTransportTripRouting";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Shared Cabs Trip Type - four panels", () => {
  it("keeps the reference design and the existing outstation enum", () => {
    const setMode = vi.fn();
    render(<TransportTripTypeControl value="outstation" onChange={setMode} />);
    const group = screen.getByRole("group", { name: "Trip Type" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons.map((button) => button.textContent)).toEqual(["Up coming...", "Tour", "Up coming..."]);
    expect(buttons[0].getAttribute("aria-label")).toContain("Local");
    expect(buttons[2].getAttribute("aria-label")).toContain("One Way");
    expect(buttons[0].hasAttribute("disabled")).toBe(true);
    expect(buttons[2].hasAttribute("disabled")).toBe(true);
    expect(buttons[1].hasAttribute("disabled")).toBe(false);
    expect(buttons[1].getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[2]);
    expect(setMode).not.toHaveBeenCalled();
    fireEvent.click(buttons[1]);
    expect(setMode).toHaveBeenCalledTimes(1);
    expect(setMode).toHaveBeenCalledWith("outstation");
  });

  it.each(["local", "transfer"] as const)("preserves restored %s until confirmation", (previous) => {
    const setMode = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { rerender } = render(<TransportTripTypeControl value={previous} onChange={setMode} />);
    expect(setMode).not.toHaveBeenCalled();
    rerender(<TransportTripTypeControl value={previous} onChange={setMode} />);
    expect(setMode).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain(previous === "local" ? "Local" : "One Way");
    const tour = screen.getByRole("button", { name: "Tour" });
    expect(tour.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(tour);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(setMode).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(tour);
    expect(setMode).toHaveBeenCalledTimes(1);
    expect(setMode).toHaveBeenCalledWith("outstation");
  });

  it("switches an older saved booking only after confirming in a controlled form", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    function Form() {
      const [mode, setMode] = useState<TransportTripType>("transfer");
      return <div><output data-testid="trip-mode">{mode}</output><TransportTripTypeControl value={mode} onChange={setMode} /></div>;
    }
    render(<Form />);
    expect(screen.getByTestId("trip-mode").textContent).toBe("transfer");
    fireEvent.click(screen.getByRole("button", { name: "Tour" }));
    expect(screen.getByTestId("trip-mode").textContent).toBe("outstation");
    expect(screen.queryByText(/Existing One Way booking preserved/)).toBeNull();
    expect(screen.getByRole("button", { name: "Tour" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("does not submit its parent booking form", () => {
    const submit = vi.fn((event: FormEvent) => event.preventDefault());
    render(<form onSubmit={submit}><TransportTripTypeControl partnerLocked value="outstation" onChange={() => undefined} /></form>);
    fireEvent.click(screen.getByRole("button", { name: "Tour" }));
    expect(screen.getByRole("button", { name: "Tour" }).getAttribute("type")).toBe("button");
    expect(submit).not.toHaveBeenCalled();
  });
});
