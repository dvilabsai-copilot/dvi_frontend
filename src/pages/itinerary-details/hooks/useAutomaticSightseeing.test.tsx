import { useState } from "react";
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
    improveSightseeingWithAi: vi.fn(),
  },
}));

describe("automatic sightseeing status", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.resetAllMocks(); });
  afterEach(() => vi.useRealTimers());

  const quote = { quoteId: "DVI-TEST", planId: 42, automaticOptimization: { enabled: true, run: null } } as ItineraryDetailsResponse;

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

  it("requests a fresh pass only after Improve with AI and reloads the saved quote once", async () => {
    const saved = { ...quote, automaticOptimization: { enabled: true, run: { id: 52, state: "finished" as const } } };
    vi.mocked(ItineraryService.improveSightseeingWithAi).mockResolvedValue({ id: 52, state: "queued" });
    vi.mocked(ItineraryService.getAutomaticSightseeing).mockResolvedValue({ id: 52, state: "finished", applied: true, usedAi: true });
    vi.mocked(ItineraryService.getDetails).mockResolvedValue(saved);
    const { result } = renderHook(() => {
      const [itinerary, setItinerary] = useState<ItineraryDetailsResponse | null>(quote);
      return useAutomaticSightseeing(itinerary, setItinerary, false);
    });
    expect(ItineraryService.improveSightseeingWithAi).not.toHaveBeenCalled();
    await act(async () => {
      await Promise.all([result.current.improveSightseeingWithAi(), result.current.improveSightseeingWithAi()]);
    });
    expect(ItineraryService.improveSightseeingWithAi).toHaveBeenCalledExactlyOnceWith(42);
    expect(result.current.isImproving).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(ItineraryService.getDetails).toHaveBeenCalledExactlyOnceWith("DVI-TEST");
    expect(ItineraryService.getAutomaticSightseeing).toHaveBeenCalledExactlyOnceWith("DVI-TEST", 52, expect.any(AbortSignal));
    expect(result.current.isImproving).toBe(false);
  });

  it("does not start an improvement for a read-only quotation", async () => {
    const { result } = renderHook(() => useAutomaticSightseeing(quote, vi.fn(), true));
    await act(async () => result.current.improveSightseeingWithAi());
    expect(ItineraryService.improveSightseeingWithAi).not.toHaveBeenCalled();
  });

  it("uses the original Add Hotspot flow while automatic selection is off and keeps manual AI available", async () => {
    const off = { ...quote, automaticOptimization: { enabled: true, selectionEnabled: false, run: null } };
    const response = { id: 52, state: "queued" as const };
    vi.mocked(ItineraryService.improveSightseeingWithAi).mockResolvedValue(response);
    const setItinerary = vi.fn();
    const { result } = renderHook(() => useAutomaticSightseeing(off, setItinerary, false));
    expect(result.current.canScheduleSelected).toBe(false);
    expect(await result.current.scheduleSelectedSightseeing(42, 1, [{ id: 31, name: "Museum" }])).toBe(false);
    expect(ItineraryService.addAutomaticSightseeing).not.toHaveBeenCalled();
    await act(async () => result.current.improveSightseeingWithAi());
    expect(ItineraryService.improveSightseeingWithAi).toHaveBeenCalledExactlyOnceWith(42);
    expect(setItinerary.mock.calls[0][0](off).automaticOptimization)
      .toEqual({ enabled: true, selectionEnabled: false, run: response });
  });
});
