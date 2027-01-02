import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";
import { useRouteTimePatchMutation } from "./useRouteTimePatchMutation";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/itinerary", () => ({
  ItineraryService: { updateRouteTimes: vi.fn(), getDetails: vi.fn() },
}));

function setup() {
  const props = {
    quoteId: "QUOTE-1",
    hotelDetails: null,
    setIsApplyingRouteTimeUpdate: vi.fn(),
    getRouteTimeUpdateEstimateMs: () => 1000,
    setRouteTimeEstimatedMs: vi.fn(),
    setRouteProgressTitle: vi.fn(),
    setRouteProgressHistory: vi.fn(),
    startRouteTimeProgress: vi.fn(),
    stopRouteTimeProgress: vi.fn(),
    pushRouteProgressStage: vi.fn(),
    setItinerary: vi.fn(),
    setHotelDetails: vi.fn(),
    setRouteTimeProgressPercent: vi.fn(),
    setPendingScrollDayNumber: vi.fn(),
  };
  const hook = renderHook(() => useRouteTimePatchMutation(props));
  return { ...hook, props };
}

beforeEach(() => vi.clearAllMocks());

describe("verified itinerary timing edits", () => {
  it("shows the actual departure operation and refreshes adjusted pickup, cutoff and timeline together", async () => {
    const before = { dayNumber: 3, startTime: "08:00 AM", endTime: "11:00 PM" };
    const after = { dayNumber: 4, startTime: "06:39 AM", endTime: "08:00 AM", departureTime: "10:00 AM",
      segments: [{ startTime: "06:39 AM", endTime: "07:15 AM" }] };
    const updated = { days: [before, after], overallCost: 28918, vehicles: [], costBreakdown: {} };
    vi.mocked(ItineraryService.updateRouteTimes).mockResolvedValue({
      finalDayDeparture: { pickupAdjusted: true },
    } as any);
    vi.mocked(ItineraryService.getDetails).mockResolvedValue(updated as any);
    const h = setup();

    await act(() => h.result.current(1, 40, 4, "08:00:00", "10:00:00", { changeType: "FINAL_DAY_DEPARTURE" }));

    expect(ItineraryService.updateRouteTimes).toHaveBeenCalledWith(1, 40, "08:00:00", "10:00:00", { changeType: "FINAL_DAY_DEPARTURE" });
    expect(h.props.pushRouteProgressStage).toHaveBeenCalledWith("Saving Day 4 departure time", expect.stringContaining("departure to 10:00"));
    expect(ItineraryService.getDetails).toHaveBeenCalledWith("QUOTE-1");
    expect(h.props.setItinerary).toHaveBeenCalledWith(updated);
    expect(h.props.setPendingScrollDayNumber).toHaveBeenCalledWith(4);
    expect(toast.success).toHaveBeenCalledWith("Day 4 times updated; pickup moved earlier.");
  });

  it.each(["ROUTE_START", "ROUTE_END"] as const)("keeps normal day timing edits distinct: %s", async (changeType) => {
    vi.mocked(ItineraryService.updateRouteTimes).mockResolvedValue({} as any);
    vi.mocked(ItineraryService.getDetails).mockResolvedValue({ days: [] } as any);
    const h = setup();
    await act(() => h.result.current(1, 20, 2, "09:00:00", "18:00:00", { changeType }));
    expect(ItineraryService.updateRouteTimes).toHaveBeenCalledWith(1, 20, "09:00:00", "18:00:00", { changeType });
    expect(h.props.pushRouteProgressStage).toHaveBeenCalledWith("Saving Day 2 start/end time", expect.stringContaining("09:00 - 18:00"));
    expect(toast.success).toHaveBeenCalledWith("Day 2 times updated");
  });

  it("keeps the saved timeline when the backend rejects an impossible update", async () => {
    vi.mocked(ItineraryService.updateRouteTimes).mockRejectedValue(new Error("No timing change was saved."));
    const h = setup();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await act(() => h.result.current(1, 40, 4, "08:00:00", "10:00:00", { changeType: "FINAL_DAY_DEPARTURE" }));
    } finally {
      log.mockRestore();
    }
    expect(ItineraryService.getDetails).not.toHaveBeenCalled();
    expect(h.props.setItinerary).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("No timing change was saved.");
    expect(h.props.setIsApplyingRouteTimeUpdate).toHaveBeenLastCalledWith(false);
  });
});
