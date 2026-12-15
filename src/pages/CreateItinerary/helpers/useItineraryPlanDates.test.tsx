// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { useItineraryPlanDates } from "./useItineraryPlanDates";

function setup() {
  return renderHook(() => {
    const [tripStartDate, setTripStartDate] = useState("");
    const [tripEndDate, setTripEndDate] = useState("");
    return { tripStartDate, tripEndDate, ...useItineraryPlanDates({
      tripStartDate, tripEndDate, setTripStartDate, setTripEndDate,
    }) };
  });
}
const date = (d: number, month = 0) => new Date(2030, month, d);

describe("Create Itinerary trip date popup", () => {
  it("recalculates six nights/seven days and stays open until Confirm Dates", () => {
    const { result } = setup();
    act(() => result.current.handleTripDatesOpenChange(true));
    act(() => result.current.handleTripDayClick(date(10)));
    act(() => result.current.handleTripDayClick(date(16)));
    expect(result.current.previewNoOfNights).toBe(6);
    expect(result.current.previewNoOfDays).toBe(7);
    expect(result.current.isTripDatesOpen).toBe(true);
    act(() => result.current.confirmTripDates());
    expect(result.current.isTripDatesOpen).toBe(false);
    expect(result.current.tripStartDate).toBe("10/01/2030");
    expect(result.current.tripEndDate).toBe("16/01/2030");
    act(() => result.current.handleTripDatesOpenChange(true));
    expect(result.current.previewNoOfDays).toBe(7);
  });
  it("clears actual dates and hover preview and permits reselection", () => {
    const { result } = setup();
    act(() => result.current.handleTripDatesOpenChange(true));
    act(() => result.current.handleTripDayClick(date(10)));
    act(() => result.current.setHoveredToDate(date(16)));
    expect(result.current.previewNoOfDays).toBe(7);
    act(() => result.current.clearTripDates());
    expect(result.current.tripStartDate).toBe("");
    expect(result.current.tripEndDate).toBe("");
    expect(result.current.previewRange).toBeUndefined();
    expect(result.current.hoveredToDate).toBeUndefined();
    expect(result.current.previewNoOfNights).toBe(0);
    expect(result.current.isTripDatesOpen).toBe(true);
    act(() => result.current.handleTripDayClick(date(30)));
    act(() => result.current.handleTripDayClick(date(2, 1)));
    expect(result.current.previewNoOfDays).toBe(4);
    expect(result.current.previewNoOfNights).toBe(3);
    act(() => result.current.clearTripDates());
    expect(result.current.previewRange).toBeUndefined();
  });
  it("does not confirm hover-only or incomplete selections", () => {
    const { result } = setup();
    act(() => result.current.handleTripDatesOpenChange(true));
    act(() => result.current.confirmTripDates());
    expect(result.current.isTripDatesOpen).toBe(true);
    act(() => result.current.handleTripDayClick(date(10)));
    act(() => result.current.setHoveredToDate(date(16)));
    act(() => result.current.confirmTripDates());
    expect(result.current.isTripDatesOpen).toBe(true);
    expect(result.current.tripEndDate).toBe("");
  });
  it("preserves blocked dates, earlier-date reselection, and same-day rules", () => {
    const { result } = setup();
    act(() => result.current.handleTripDayClick(date(10), true));
    expect(result.current.tripStartDate).toBe("");
    expect(result.current.disablePastAndToday(new Date())).toBe(true);
    act(() => result.current.handleTripDayClick(date(10)));
    act(() => result.current.handleTripDayClick(date(9)));
    expect(result.current.tripStartDate).toBe("09/01/2030");
    expect(result.current.tripEndDate).toBe("");
    act(() => result.current.handleTripDayClick(date(9)));
    expect(result.current.previewNoOfDays).toBe(1);
    expect(result.current.previewNoOfNights).toBe(0);
  });
});
