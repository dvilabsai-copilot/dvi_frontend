import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ItineraryService } from "@/services/itinerary";
import { HotelList } from "../HotelList";
import { useHotelSelectionState } from "../itinerary-details/hooks/useHotelSelectionState";
import { useHotelWorkflowState } from "../itinerary-details/hooks/useHotelWorkflowState";
import { useItineraryCostViewModel } from "../itinerary-details/hooks/useItineraryCostViewModel";
import { useItineraryHotelDataWorkflow } from "../itinerary-details/hooks/useItineraryHotelDataWorkflow";
import { useItineraryRouteState } from "../itinerary-details/hooks/useItineraryRouteState";
import type { CostBreakdown, ItineraryDetailsResponse, ItineraryHotelDetailsResponse } from "../itinerary-details/itinerary-details.types";

const quoteId = "DVI20261132-V4";
const savedDetails: ItineraryHotelDetailsResponse = {
  hotelRatesVisible: true,
  hotelTabs: [{ groupType: 1, label: "Recommended #1", totalAmount: 27085.88 }],
  restrictedHotels: [],
  hotels: [1, 2].map((day) => ({
    groupType: 1,
    itineraryRouteId: day,
    day: `Day ${day}`,
    date: `2027-01-${9 + day}`,
    destination: "Munnar",
    hotelId: 1,
    hotelName: "At Wood Resort",
    provider: "tbo",
    category: 3,
    roomType: "Deluxe Room",
    mealPlan: "MAP",
    totalHotelCost: 13542.94,
    totalHotelTaxAmount: 0,
    isSelected: true,
    selectionId: day,
  })),
  hotelAvailability: {
    hasSupplierHotels: true,
    supplierHotelCount: 1,
    placeholderRowCount: 0,
    totalSearchRoutes: 2,
    emptySearchRoutes: 0,
    isPlaceholderOnly: false,
    availabilityState: "FRESH",
    message: "",
  },
};
const unchangedResponse = {
  reconciliationEnabled: true,
  hotelDetails: savedDetails,
  changeSummary: { hasChanges: false, totalChanges: 0, changes: [] },
};
const baseCostBreakdown = {
  totalVehicleCost: null, totalVehicleAmount: null, additionalMargin: null,
  totalAmount: null, couponDiscount: null, agentMargin: null,
  totalRoundOff: null, netPayable: null, companyName: null,
} satisfies CostBreakdown;

const editedItinerary: ItineraryDetailsResponse = {
  quoteId, overallCost: 27033, itineraryPreference: 1, selectedHotelGroupType: 1, dateRange: "", roomCount: 1,
  adults: 2, children: 0, infants: 0, extraBed: 0, childWithBed: 0, childWithoutBed: 0,
  days: [], vehicles: [], packageIncludes: { description: null, houseBoatNote: null, rateNote: null },
  costBreakdown: { ...baseCostBreakdown, totalHotelAmount: 27032.51, totalAmount: 27032.51, totalRoundOff: 0.49, netPayable: 27033 },
};

function useHotelAvailabilityFixture(freshDetails = savedDetails) {
  const routeState = useItineraryRouteState(quoteId);
  const hotelSelectionState = useHotelSelectionState();
  const hotelWorkflowState = useHotelWorkflowState();
  const hotelDetails = routeState.hotelDetails ?? savedDetails;
  const workflow = useItineraryHotelDataWorkflow({
    routeState,
    hotelSelectionState,
    hotelWorkflowState,
    setActiveHotelListTotal: hotelSelectionState.setActiveHotelListTotal,
    hotelDetails,
    quoteId,
    itineraryPlanId: 1,
    hotelSaveFunctionRef: useRef(null),
    enableAutomaticValidation: false,
    cacheRouteHotelDetails: vi.fn(),
    fetchCompleteHotelDetails: async () => freshDetails,
    loadHotelDetailsForItinerary: async () => savedDetails,
  });

  return { routeState, hotelDetails, hotelSelectionState, hotelWorkflowState, workflow };
}

function useHotelPricingFixture(freshDetails = savedDetails) {
  const fixture = useHotelAvailabilityFixture(freshDetails);
  const { financialTotals } = useItineraryCostViewModel({
    ...fixture.hotelSelectionState,
    itinerary: fixture.routeState.itinerary,
    hotelDetails: fixture.hotelDetails,
    hotelReadOnly: false,
    shouldShowHotels: true,
    shouldShowVehicles: false,
  });
  return { ...fixture, financialTotals };
}

function HotelAvailabilityFixture() {
  const { hotelDetails, hotelWorkflowState, workflow } = useHotelAvailabilityFixture();
  return (
    <HotelList
      {...hotelDetails}
      quoteId={quoteId}
      planId={1}
      isValidatingAvailability={hotelWorkflowState.isRebuildingHotels}
      onRefreshHotelAvailability={workflow.refreshHotelAvailability}
      onAcknowledgeAvailabilityChanges={workflow.acknowledgeHotelAvailabilityChanges}
      hotelAvailabilityChangeSummary={workflow.hotelAvailabilityChangeSummary}
    />
  );
}

const unchangedDialog = () => screen.queryByRole("dialog", { name: "Hotel rates unchanged" });
const checkButton = () => screen.getByRole("button", { name: "Check Availability" });

describe("itinerary hotel availability feedback", () => {
  beforeEach(() => {
    vi.spyOn(ItineraryService, "getDetails").mockResolvedValue({});
  });

  afterEach(() => vi.restoreAllMocks());

  it("applies both hotel legs and vehicle charges together while keeping earlier days", () => {
    const { result } = renderHook(useHotelAvailabilityFixture);
    const first = { id: 10, dayNumber: 10, date: "2027-01-24", departure: "Rameswaram",
      arrival: "Rameswaram", distance: "54.69", startTime: "08:00", endTime: "20:00", segments: [] };
    const night = { ...first, id: 11, dayNumber: 11, date: "2027-01-25", arrival: "Madurai", distance: "218.11" };
    const airport = { ...night, id: 12, dayNumber: 12, date: "2027-01-26", departure: "Madurai",
      arrival: "Madurai Airport", distance: "12.50" };
    act(() => result.current.routeState.setItinerary({ ...editedItinerary, days: [first, night, airport] }));
    for (const [hotelCode, hotelName, arrivalKm, airportKm, totalVehicleAmount] of [
      ["1225239", "Regency Madurai by GRT Hotels", "180.57", "11.70", 60000],
      ["1367084", "Poppys Hotel Madurai", "176.58", "17.90", 60100],
    ] as const) {
      const vehicles: ItineraryDetailsResponse["vehicles"] = [];
      const selection = { groupType: 1, provider: "tbo", hotelCode, hotelName, bookingCode: "room",
        roomType: "Double", netAmount: 5000, checkInDate: night.date, checkOutDate: airport.date };
      act(() => result.current.workflow.handleHotelSelectionsChange({ 11: selection }, {
        airportTransfer: { arrivalDay: { ...night, distance: arrivalKm }, day: { ...airport, distance: airportKm }, vehicles },
        costBreakdown: { ...baseCostBreakdown, totalVehicleAmount },
      }));
      const saved = result.current.routeState.itinerary!;
      expect(saved.days[0]).toBe(first);
      expect(saved.days.slice(1).map(day => day.distance)).toEqual([arrivalKm, airportKm]);
      expect(saved.vehicles).toBe(vehicles);
      expect(saved.costBreakdown.totalVehicleAmount).toBe(totalVehicleAmount);
    }
  });

  it("refreshes only the saved airport day when a hotel is changed twice", () => {
    const { result } = renderHook(useHotelAvailabilityFixture);
    const day = { id: 11, dayNumber: 11, date: "2027-01-25", departure: "Rameswaram",
      arrival: "Madurai", distance: "180", startTime: "08:00", endTime: "18:00", segments: [] };
    const airport = { ...day, id: 12, dayNumber: 12, date: "2027-01-26", departure: "Madurai",
      arrival: "Madurai Airport", distance: "12.50" };
    act(() => result.current.routeState.setItinerary({ ...editedItinerary, days: [day, airport] }));
    for (const distance of ["17.90", "12.50"]) {
      const selection = {
        groupType: 1, provider: "tbo", hotelCode: distance === "17.90" ? "1367084" : "1130208",
        hotelName: distance === "17.90" ? "Poppys Hotel Madurai" : "Hotel Duke",
        bookingCode: "room", roomType: "Double", netAmount: 5000, checkInDate: day.date, checkOutDate: airport.date,
      };
      act(() => result.current.workflow.handleHotelSelectionsChange({ 11: selection }, {
        airportTransfer: { day: { ...airport, distance } },
      }));
      expect(result.current.routeState.itinerary?.days[0]).toBe(day);
      expect(result.current.routeState.itinerary?.days[1].distance).toBe(distance);
      expect(result.current.routeState.itinerary?.overallCost).toBe(editedItinerary.overallCost);
    }
  });

  it("updates only the saved recommendation subtotal without reloading the selection routes", () => {
    const { result } = renderHook(useHotelAvailabilityFixture);
    const tabs = [
      savedDetails.hotelTabs[0],
      { groupType: 2, label: "Recommended #2", totalAmount: 20888.74 },
    ];
    const groups = tabs.map((tab) => ({
      ...tab, selectionStatus: "SELECTED" as const, routes: [],
    }));
    act(() => result.current.routeState.setHotelDetails({
      ...savedDetails, quoteId, hotelTabs: tabs, hotelSelectionState: groups,
    }));

    const selection = {
      provider: "tbo", hotelCode: "1234309", bookingCode: "room-option",
      hotelName: "Chariot Beach Resort", roomType: "Poolside Cottage",
      netAmount: 13516.26, groupType: 2, checkInDate: "2027-01-10", checkOutDate: "2027-01-12",
    };
    act(() => result.current.workflow.handleHotelSelectionsChange({ 1: selection }, {
      costBreakdown: { ...baseCostBreakdown, selectedHotelRateTotal: 27032.51, totalHotelAmount: 27532.51 },
    }));
    expect(result.current.hotelDetails.hotelTabs.map((tab) => tab.totalAmount)).toEqual([27085.88, 27032.51]);
    expect(result.current.hotelDetails.hotelSelectionState?.map((group) => group.totalAmount)).toEqual([27085.88, 27032.51]);
    expect(result.current.hotelDetails.hotelSelectionState?.[1].routes).toBe(groups[1].routes);

    act(() => result.current.workflow.handleHotelSelectionsChange({ 1: selection }, {
      costBreakdown: { ...baseCostBreakdown, totalHotelAmount: 25000 },
    }));
    expect(result.current.hotelDetails.hotelTabs[1].totalAmount).toBe(27032.51);
  });

  it("uses the rebuilt trip prices after reset and keeps the previous amount if reset fails", async () => {
    const reset = vi.spyOn(ItineraryService, "resetHotelAvailability")
      .mockRejectedValueOnce(new Error("Reset unavailable"))
      .mockResolvedValue({ resetApplied: true });
    const rebuiltHotelDetails = {
      ...savedDetails,
      hotelTabs: [{ groupType: 1, label: "Recommended #1", totalAmount: 15310.02 }],
    };
    const check = vi.spyOn(ItineraryService, "checkHotelAvailability").mockResolvedValue({
      hotelDetails: rebuiltHotelDetails,
      financialSummary: {
        overallCost: 15310,
        costBreakdown: { ...baseCostBreakdown, totalHotelAmount: 15310.02, totalAmount: 15310.02, totalRoundOff: -0.02, netPayable: 15310 },
      },
    });
    const { result } = renderHook(() => useHotelPricingFixture());
    act(() => {
      result.current.routeState.setItinerary(editedItinerary);
      result.current.hotelSelectionState.setActiveHotelListTotal(27032.51);
    });

    await act(async () => { expect(await result.current.workflow.handleResetHotels()).toBeNull(); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 27032.51, netPayable: 27033 });

    await act(async () => { await result.current.workflow.handleResetHotels(); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 15310.02, totalAmount: 15310.02, netPayable: 15310 });
    expect(result.current.hotelDetails.hotelTabs[0].totalAmount).toBe(15310.02);
    expect(reset).toHaveBeenNthCalledWith(2, quoteId);
    expect(check).toHaveBeenCalledExactlyOnceWith(quoteId, false, true);
    expect(ItineraryService.getDetails).not.toHaveBeenCalled();
  });

  it("clears the removed stay and its charge while preserving other recommendation selections", async () => {
    vi.spyOn(ItineraryService, "removeHotelSelection").mockResolvedValue({
      removed: true, hotelDetailsId: 13, routeIds: [1, 2], groupType: 1,
    });
    const freshDetails = {
      ...savedDetails,
      hotels: [],
      hotelTabs: [{ groupType: 1, label: "Recommended #1", totalAmount: 0 }],
    };
    vi.mocked(ItineraryService.getDetails).mockResolvedValue({
      ...editedItinerary, overallCost: 0,
      costBreakdown: { ...baseCostBreakdown, totalHotelAmount: 0, totalAmount: 0, netPayable: 0 },
    });
    const { result } = renderHook(() => useHotelPricingFixture(freshDetails));
    const reservation = {
      provider: "tbo", hotelCode: "1234309", bookingCode: "poolside-room",
      hotelName: "Chariot Beach Resort", roomType: "Poolside Cottage", netAmount: 27032.51,
      checkInDate: "2027-01-10", checkOutDate: "2027-01-12", groupType: 1,
      routeId: 1, routeIds: [1, 2], multiNightBooking: true,
    };
    const otherGroup = { 1: { ...reservation, groupType: 2 } };
    act(() => {
      result.current.routeState.setItinerary(editedItinerary);
      result.current.hotelSelectionState.setSelectedHotelBookingsByGroup({ 1: { 1: reservation }, 2: otherGroup });
      result.current.hotelSelectionState.setActiveHotelListTotal(27032.51);
    });
    expect(result.current.hotelSelectionState.selectedHotelBookings[1]).toBe(reservation);

    await act(async () => { await result.current.workflow.handleRemoveHotelSelection({ hotelDetailsId: 13 }); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 0, totalAmount: 0, netPayable: 0 });
    expect(result.current.hotelSelectionState.selectedHotelBookings).toEqual({});
    expect(result.current.hotelSelectionState.selectedHotelBookingsByGroup[2]).toBe(otherGroup);
    expect(ItineraryService.getDetails).toHaveBeenCalledExactlyOnceWith(quoteId);
  });

  it("uses the saved hotel and trip prices after a room or split stay is committed", async () => {
    const freshDetails = {
      ...savedDetails,
      hotelTabs: [{ groupType: 1, label: "Recommended #1", totalAmount: 8025 }],
    };
    const unavailable = new Error("Could not read the saved itinerary");
    vi.mocked(ItineraryService.getDetails)
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValueOnce({
        ...editedItinerary, overallCost: 8025,
        costBreakdown: { ...baseCostBreakdown, totalHotelAmount: 8025, totalAmount: 8025, netPayable: 8025 },
      });
    const availability = vi.spyOn(ItineraryService, "checkHotelAvailability");
    const { result } = renderHook(() => useHotelPricingFixture(freshDetails));
    act(() => {
      result.current.routeState.setItinerary(editedItinerary);
      result.current.hotelSelectionState.setActiveHotelListTotal(27032.51);
    });

    await act(async () => { expect(await result.current.workflow.refreshCommittedHotelSelection()).toBeNull(); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 27032.51, netPayable: 27033 });

    await act(async () => { expect(await result.current.workflow.refreshCommittedHotelSelection()).toBe(freshDetails); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 8025, totalAmount: 8025, netPayable: 8025 });
    expect(result.current.hotelDetails.hotelTabs).toBe(freshDetails.hotelTabs);
    expect(availability).not.toHaveBeenCalled();
  });

  it("shows the accepted rate as soon as a changed price is applied", async () => {
    const accept = vi.spyOn(ItineraryService, "acknowledgeHotelAvailabilityChanges")
      .mockResolvedValueOnce({ appliedCount: 0, selectionIds: [] })
      .mockResolvedValueOnce({
        appliedCount: 1, selectionIds: [13],
        hotelDetails: {
          ...savedDetails,
          hotelTabs: [{ groupType: 1, label: "Recommended #1", totalAmount: 20888.74 }],
        },
        financialSummary: {
          overallCost: 20889,
          costBreakdown: { ...baseCostBreakdown, totalHotelAmount: 20888.74, totalAmount: 20888.74, totalRoundOff: 0.26, netPayable: 20889 },
        },
      });
    const { result } = renderHook(() => useHotelPricingFixture());
    act(() => {
      result.current.routeState.setItinerary(editedItinerary);
      result.current.hotelSelectionState.setActiveHotelListTotal(27032.51);
    });

    await act(async () => { await result.current.workflow.acknowledgeHotelAvailabilityChanges([13], "no-change"); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 27032.51, netPayable: 27033 });

    await act(async () => { await result.current.workflow.acknowledgeHotelAvailabilityChanges([13], "new-rate"); });
    expect(result.current.financialTotals).toMatchObject({ hotelAmount: 20888.74, totalAmount: 20888.74, netPayable: 20889 });
    expect(accept).toHaveBeenNthCalledWith(2, quoteId, [13], "new-rate");
    expect(ItineraryService.getDetails).not.toHaveBeenCalled();
  });

  it("confirms unchanged rates after each explicit check and leaves the saved offers intact", async () => {
    const check = vi.spyOn(ItineraryService, "checkHotelAvailability").mockResolvedValue(unchangedResponse);
    const acknowledge = vi.spyOn(ItineraryService, "acknowledgeHotelAvailabilityChanges");
    const user = userEvent.setup();
    const page = render(<HotelAvailabilityFixture />);

    expect(unchangedDialog()).not.toBeInTheDocument();
    expect(check).not.toHaveBeenCalled();
    await user.click(checkButton());
    const dialog = await screen.findByRole("dialog", { name: "Hotel rates unchanged" });
    expect(within(dialog).getByText("No rate changes were found for the selected hotels.")).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "OK" }));
    await waitFor(() => expect(checkButton()).toHaveFocus());
    expect(screen.getAllByText(/At Wood Resort/)).toHaveLength(2);

    await user.click(checkButton());
    expect(await screen.findByRole("dialog", { name: "Hotel rates unchanged" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(unchangedDialog()).not.toBeInTheDocument();
    expect(check).toHaveBeenCalledTimes(2);
    expect(acknowledge).not.toHaveBeenCalled();

    page.unmount();
    render(<HotelAvailabilityFixture />);
    expect(unchangedDialog()).not.toBeInTheDocument();
    expect(check).toHaveBeenCalledTimes(2);
  });

  it("opens the existing review for a changed rate and keeps it unapproved when dismissed", async () => {
    vi.spyOn(ItineraryService, "checkHotelAvailability").mockResolvedValue({
      ...unchangedResponse,
      changeSummary: {
        hasChanges: true,
        totalChanges: 1,
        changes: [{ changeType: "PRICE_CHANGED", selectionId: 1, routeId: 1, groupType: 1, requiresAcceptance: true }],
      },
    });
    const acknowledge = vi.spyOn(ItineraryService, "acknowledgeHotelAvailabilityChanges");
    const user = userEvent.setup();
    render(<HotelAvailabilityFixture />);

    await user.click(checkButton());
    const dialog = await screen.findByRole("dialog", { name: "Hotel Availability Updated" });
    expect(unchangedDialog()).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Keep saved prices" }));
    expect(acknowledge).not.toHaveBeenCalled();
  });

  it("shows both room categories and prices before approving a split hotel recommendation", async () => {
    vi.spyOn(ItineraryService, "checkHotelAvailability").mockResolvedValue({
      ...unchangedResponse,
      changeSummary: {
        hasChanges: true,
        totalChanges: 1,
        changes: [{
          changeType: "AUTO_SELECTION_CHANGED", selectionId: 1, routeId: 1, groupType: 1, requiresAcceptance: true,
          current: {
            hotelName: "Fortune Plaza Hotel", mealPlan: "CP", totalPrice: 30000, roomBatchPriceNights: 2,
            roomBatchPrices: [
              { batchIndex: 0, roomCount: 6, roomType: "Superior Twin", amount: 24000, currency: "INR" },
              { batchIndex: 1, roomCount: 2, roomType: "Deluxe Twin", amount: 6000, currency: "INR" },
            ],
          },
        }],
      },
    });
    const acknowledge = vi.spyOn(ItineraryService, "acknowledgeHotelAvailabilityChanges");
    const user = userEvent.setup();
    render(<HotelAvailabilityFixture />);
    await user.click(checkButton());
    const dialog = await screen.findByRole("dialog", { name: "Hotel Availability Updated" });
    expect(within(dialog).getByText("Room prices for 2 nights")).toBeVisible();
    expect(within(dialog).getByText("6 rooms · Superior Twin").parentElement).toHaveTextContent("₹24,000.00");
    expect(within(dialog).getByText("2 rooms · Deluxe Twin").parentElement).toHaveTextContent("₹6,000.00");
    expect(acknowledge).not.toHaveBeenCalled();
  });

  it.each([
    ["partial", { ...savedDetails, hotelAvailability: { availabilityState: "PARTIAL" } }],
    ["empty", { ...savedDetails, hotels: [] }],
  ])("does not confirm unchanged rates when the result is %s", async (_scenario, hotelDetails) => {
    vi.spyOn(ItineraryService, "checkHotelAvailability").mockResolvedValue({ ...unchangedResponse, hotelDetails });
    render(<HotelAvailabilityFixture />);

    await act(async () => { fireEvent.click(checkButton()); });
    expect(ItineraryService.getDetails).toHaveBeenCalledWith(quoteId);
    expect(unchangedDialog()).not.toBeInTheDocument();
  });

  it("does not confirm unchanged rates after a failed request", async () => {
    const check = vi.spyOn(ItineraryService, "checkHotelAvailability").mockRejectedValue(new Error("Availability check failed"));
    render(<HotelAvailabilityFixture />);

    await act(async () => { fireEvent.click(checkButton()); });
    expect(check).toHaveBeenCalledOnce();
    expect(checkButton()).toBeEnabled();
    expect(unchangedDialog()).not.toBeInTheDocument();
  });
});
