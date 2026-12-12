// @vitest-environment jsdom
// DVI_TRIP_TYPE_TOUR_UPCOMING_V1
import { useState, type FormEvent } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransportTripTypeControl } from "./TransportTripTypeControl";
import type { TransportTripType } from "./helpers/useTransportTripRouting";

afterEach(cleanup);
describe("Shared Cabs Trip Type - four panels", () => {
  it("matches the approved Tour/upcoming design without changing the stored enum", () => {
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
    expect(setMode).toHaveBeenCalledWith("outstation");
  });

  it.each(["local", "transfer"] as const)("normalizes restored %s to Tour in Create Itinerary", (previous) => {
    function Form() {
      const [mode, setMode] = useState<TransportTripType>(previous);
      return <div><output data-testid="trip-mode">{mode}</output><TransportTripTypeControl value={mode} onChange={setMode} /></div>;
    }
    render(<Form />);
    expect(screen.getByTestId("trip-mode").textContent).toBe("outstation");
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
