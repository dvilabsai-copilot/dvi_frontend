import { renderHook, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ItineraryService } from "@/services/itinerary";
import { useAutomaticSightseeing } from "./useAutomaticSightseeing";
import type { ItineraryDetailsResponse } from "../itinerary-details.types";

vi.mock("@/services/itinerary", () => ({
  ItineraryService: {
    getAutomaticSightseeing: vi.fn(),
    getDetails: vi.fn(),
    addAutomaticSightseeing: vi.fn(),
  },
}));

describe("automatic sightseeing status", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.resetAllMocks(); });
  afterEach(() => vi.useRealTimers());

  const quote = { quoteId: "DVI-TEST", automaticOptimization: { enabled: true, run: null } } as ItineraryDetailsResponse;

  it("doesn't start optimization or poll when an itinerary is opened with no pending run", async () => {
    renderHook(() => useAutomaticSightseeing(quote, vi.fn(), false));
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(ItineraryService.addAutomaticSightseeing).not.toHaveBeenCalled();
    expect(ItineraryService.getAutomaticSightseeing).not.toHaveBeenCalled();
  });

  it("refreshes details once after an existing run finishes", async () => {
    const pending = { ...quote, automaticOptimization: { enabled: true, run: { id: 41, state: "queued" as const } } };
    vi.mocked(ItineraryService.getAutomaticSightseeing).mockResolvedValue({ id: 41, state: "finished" });
    vi.mocked(ItineraryService.getDetails).mockResolvedValue(quote);
    const setItinerary = vi.fn();
    renderHook(() => useAutomaticSightseeing(pending, setItinerary, false));
    await act(async () => vi.advanceTimersByTimeAsync(10_000));
    expect(ItineraryService.getDetails).toHaveBeenCalledTimes(1);
    expect(ItineraryService.getAutomaticSightseeing).toHaveBeenCalledTimes(1);
    expect(setItinerary).toHaveBeenCalledTimes(1);
    expect(ItineraryService.addAutomaticSightseeing).not.toHaveBeenCalled();
  });
});
