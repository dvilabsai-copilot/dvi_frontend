// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TravelExpertHotelDateRangeInput } from "./TravelExpertHotelDateRangeInput";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/components/ui/calendar", () => ({
  Calendar: ({ disabled, onDayClick }: { disabled: (day: Date) => boolean; onDayClick: (day: Date) => void }) => (
    <div>{[13, 14, 15, 16, 19, 22, 23, 25].map(n => {
      const day = new Date(2026, 11, n);
      return <button key={n} type="button" disabled={disabled(day)} onClick={() => onDayClick(day)}>{n} Dec</button>;
    })}</div>
  ),
}));
function Harness({ hotel = false, min = "2026-12-15" }: { hotel?: boolean; min?: string }) {
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  return <><TravelExpertHotelDateRangeInput side="checkin" checkInValue={arrival} checkOutValue={departure}
    onChangeCheckIn={e => setArrival(e.target.value)} onChangeCheckOut={e => setDeparture(e.target.value)}
    min={min} max="2026-12-23" allowSameDay={!hotel} calendarDialogStyle={!hotel} searchBarStyle={hotel} />
    <output data-testid="dates">{arrival}|{departure}</output></>;
}
function openCalendar() {
  fireEvent.click(screen.getByRole("button", { name: /Check-In:/ }));
  return within(screen.getByRole("dialog"));
}
function choose(n: number) { fireEvent.click(screen.getByRole("button", { name: n + " Dec" })); }
function dates() { return screen.getByTestId("dates").textContent; }
describe("Tours calendar earlier arrival re-selection", () => {
  beforeEach(() => vi.setSystemTime(new Date(2026, 11, 14, 12)));
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  it("allows Clear Dates and accepts 22 -> 16 -> 15 -> 19", () => {
    render(<Harness />);
    const dialog = openCalendar();
    expect((dialog.getByRole("button", { name: "Clear Dates" }) as HTMLButtonElement).disabled).toBe(true);
    expect(dialog.queryByRole("button", { name: "Confirm Dates" })).toBeNull();
    choose(22); expect(dates()).toBe("2026-12-22|");
    expect((dialog.getByRole("button", { name: "16 Dec" }) as HTMLButtonElement).disabled).toBe(false);
    choose(16); expect(dates()).toBe("2026-12-16|");
    choose(15); expect(dates()).toBe("2026-12-15|");
    choose(19); expect(dates()).toBe("2026-12-15|2026-12-19");
    expect(screen.queryByRole("dialog")).toBeNull();
    const reopened = openCalendar();
    expect(reopened.getByText("4 Nights")).toBeTruthy();
    expect(reopened.getByText("5 Days")).toBeTruthy();
    fireEvent.click(reopened.getByRole("button", { name: "Clear Dates" }));
    expect(dates()).toBe("|");
    expect(reopened.getByText("0 Nights")).toBeTruthy();
    expect(reopened.getByText("0 Days")).toBeTruthy();
    expect(reopened.queryByRole("button", { name: "Confirm Dates" })).toBeNull();
    expect((reopened.getByRole("button", { name: "Clear Dates" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("retains the past, minimum and maximum rules", () => {
    render(<Harness min="2026-12-16" />); const dialog = openCalendar(); choose(22);
    for (const n of [13, 14, 15, 25]) expect((dialog.getByRole("button", { name: n + " Dec" }) as HTMLButtonElement).disabled).toBe(true);
    choose(16); expect(dates()).toBe("2026-12-16|");
  });
  it("retains same-day Tours and existing Hotels behavior", () => {
    render(<Harness />); openCalendar(); choose(16); choose(16);
    expect(dates()).toBe("2026-12-16|2026-12-16"); cleanup();
    render(<Harness hotel />); const dialog = openCalendar(); choose(22);
    expect(dialog.queryByRole("button", { name: "Clear" })).not.toBeNull();
    expect((dialog.getByRole("button", { name: "16 Dec" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
