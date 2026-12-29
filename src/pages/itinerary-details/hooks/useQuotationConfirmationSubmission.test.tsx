import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { ItineraryService } from "@/services/itinerary";
import { useQuotationConfirmationSubmission } from "./useQuotationConfirmationSubmission";

vi.mock("@/services/accessControl", () => ({
  getAuthenticatedUser: () => ({ role: 4, agentId: 1 }),
}));

vi.mock("@/services/itinerary", () => ({
  ItineraryService: {
    confirmQuotation: vi.fn(),
    confirmManualQuotation: vi.fn(),
    getHotelBlockRequests: vi.fn(),
    getHotelHoldPolicy: vi.fn(),
  },
}));

function setup(overrides: Partial<Parameters<typeof useQuotationConfirmationSubmission>[0]> = {}) {
  const complete = vi.fn();
  const options = {
    itinerary: { planId: 12206, roomCount: 1, adults: 1 },
    guestDetails: { salutation: "Mr", name: "Guest", nationality: "IN" },
    confirmDefaultNationality: "IN",
    requiresHotelBookingFlow: true,
    canConfirmQuotation: true,
    hasAcceptedUpdatedPrice: true,
    agentInfo: { agent_id: 1, planId: 12206 },
    externalStayEntries: [],
    validateQuotationPassengers: () => ({ normalizedAdditionalAdults: [], normalizedAdditionalChildren: [], normalizedAdditionalInfants: [], passengers: [] }),
    prepareQuotationHotelSelections: () => ({ groupTypeValue: 3, autoSelectedHotels: { 10: { hotelCode: "123", hotelName: "Tea Castle", netAmount: 1050 } } }),
    validateQuotationBookingGuards: async () => ({}),
    completeQuotationConfirmation: complete,
    setFormErrors: vi.fn(), setIsConfirmingQuotation: vi.fn(), setLoadingHotels: vi.fn(), setIsPrebooking: vi.fn(),
    isSupplierBookableHotel: () => true, inferHotelProvider: () => "tbo", manualHotelHoldWorkflow: true, holdRequests: [],
    ...overrides,
  } as unknown as Parameters<typeof useQuotationConfirmationSubmission>[0];
  return { complete, result: renderHook(() => useQuotationConfirmationSubmission(options)).result };
}

describe("VSR confirmation availability review", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(ItineraryService.getHotelBlockRequests).mockResolvedValue([]);
  });

  it("retries with the split fare token only after explicit approval", async () => {
    const rates = [{ routeId: 10, hotelName: "Tea Castle", roomCount: 8, previousAmount: 1050, newAmount: 1075 }];
    vi.mocked(ItineraryService.confirmQuotation)
      .mockRejectedValueOnce(new ApiError("VSR fares changed.", 409, {
        code: "VSR_RATE_CHANGED", reviews: rates, approvalToken: "signed-fare-review",
      }))
      .mockResolvedValueOnce({ success: true });
    const { result, complete } = setup();

    await act(async () => result.current.handleConfirmQuotation());
    expect(result.current.vsrConfirmationReview?.rates).toEqual(rates);
    expect(ItineraryService.confirmQuotation).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();

    await act(async () => result.current.handleConfirmQuotation({
      vsrBatchFareApprovalToken: result.current.vsrConfirmationReview?.approvalToken,
    }));
    expect(ItineraryService.confirmQuotation).toHaveBeenLastCalledWith(expect.objectContaining({
      vsrBatchFareApprovalToken: "signed-fare-review",
    }));
    expect(complete).toHaveBeenCalledOnce();
  });

  it("submits a direct confirmation without requiring cached client PreBook data", async () => {
    vi.mocked(ItineraryService.confirmQuotation).mockResolvedValue({ success: true });
    const { result, complete } = setup();
    await act(async () => result.current.handleConfirmQuotation());
    expect(ItineraryService.getHotelBlockRequests).toHaveBeenCalledWith(12206, 3);
    expect(ItineraryService.getHotelHoldPolicy).not.toHaveBeenCalled();
    expect(ItineraryService.confirmManualQuotation).not.toHaveBeenCalled();
    expect(ItineraryService.confirmQuotation).toHaveBeenCalledOnce();
    expect(ItineraryService.confirmQuotation).toHaveBeenCalledWith(expect.objectContaining({
      hotel_group_type: "3",
      hotel_bookings: [expect.objectContaining({ provider: "tbo", routeId: 10 })],
    }));
    expect(complete).toHaveBeenCalledOnce();
  });

  it("uses the hold flow when an existing hold is discovered during submission", async () => {
    vi.mocked(ItineraryService.getHotelBlockRequests).mockResolvedValue([
      { status: "BLOCKED", cutoffAt: new Date(Date.now() + 3600_000).toISOString() },
    ]);
    vi.mocked(ItineraryService.confirmManualQuotation).mockResolvedValue({ success: true });
    const { result } = setup();
    await act(async () => result.current.handleConfirmQuotation());
    expect(ItineraryService.confirmManualQuotation).toHaveBeenCalledOnce();
    expect(ItineraryService.confirmQuotation).not.toHaveBeenCalled();
  });

  it("preserves policy-based routing for a selection that also contains a non-VSR hotel", async () => {
    vi.mocked(ItineraryService.getHotelHoldPolicy).mockResolvedValue({ allowed: true });
    vi.mocked(ItineraryService.confirmManualQuotation).mockResolvedValue({ success: true });
    const { result } = setup({
      prepareQuotationHotelSelections: () => ({
        groupTypeValue: 3,
        autoSelectedHotels: {
          10: { provider: "tbo", hotelCode: "123", checkInDate: "2026-12-06" },
          11: { provider: "axisrooms", hotelCode: "456", checkInDate: "2026-12-07" },
        },
      }),
      inferHotelProvider: (hotel) => String(hotel.provider),
    });
    await act(async () => result.current.handleConfirmQuotation());
    expect(ItineraryService.getHotelHoldPolicy).toHaveBeenCalledTimes(2);
    expect(ItineraryService.getHotelBlockRequests).not.toHaveBeenCalled();
    expect(ItineraryService.confirmManualQuotation).toHaveBeenCalledOnce();
    expect(ItineraryService.confirmQuotation).not.toHaveBeenCalled();
  });

  it("does not submit a confirmation when the current holds cannot be verified", async () => {
    vi.mocked(ItineraryService.getHotelBlockRequests).mockRejectedValue(new Error("Hold lookup failed"));
    const { result } = setup();
    await act(async () => result.current.handleConfirmQuotation());
    expect(ItineraryService.confirmManualQuotation).not.toHaveBeenCalled();
    expect(ItineraryService.confirmQuotation).not.toHaveBeenCalled();
  });

  it("shows previous and latest supplier rates when the confirmation is stopped", async () => {
    const rates = [{ routeId: 10, hotelName: "Tea Castle", previousAmount: 1000, newAmount: 1100 }];
    vi.mocked(ItineraryService.confirmQuotation).mockRejectedValue(new ApiError("VSR rates changed.", 409, { code: "VSR_RATE_CHANGED", reviews: rates }));
    const { result, complete } = setup();
    await act(async () => result.current.handleConfirmQuotation());
    expect(result.current.vsrConfirmationReview).toEqual({ message: "VSR rates changed.", rates });
    expect(complete).not.toHaveBeenCalled();
  });

  it("shows the unavailable hotel and stops the confirmation", async () => {
    vi.mocked(ItineraryService.confirmQuotation).mockRejectedValue(new ApiError("Hotel is not available for the selected stay.", 400, { code: "VSR_HOTEL_UNAVAILABLE", hotelName: "Tea Castle" }));
    const { result, complete } = setup();
    await act(async () => result.current.handleConfirmQuotation());
    expect(result.current.vsrConfirmationReview).toEqual({ message: "Tea Castle. Hotel is not available for the selected stay.", rates: [] });
    expect(complete).not.toHaveBeenCalled();
  });
});

it.each([
  { label: "direct with no holds", holds: [], manual: false },
  { label: "direct with a cancelled hold", holds: [{ status: "CANCELLED" }], manual: false },
  { label: "held checkout with both batches held", holds: [{ status: "HOLD" }, { status: "HOLD" }], manual: true },
  { label: "held checkout readiness check with one batch held", holds: [{ status: "HOLD_PARTIAL" }], manual: true },
])("routes a 6+2 VSR stay to $label", async ({ holds, manual }) => {
  vi.resetAllMocks();
  vi.mocked(ItineraryService.getHotelBlockRequests).mockResolvedValue(holds.map(hold => ({ ...hold, cutoffAt: "2099-01-01" })));
  vi.mocked(ItineraryService.getHotelHoldPolicy).mockResolvedValue({ allowed: false });
  vi.mocked(ItineraryService.confirmQuotation).mockResolvedValue({ success: true });
  vi.mocked(ItineraryService.confirmManualQuotation).mockResolvedValue({ success: true });
  const identity = { hotelCode: "123", roomType: "Standard", mealPlan: "CP", currency: "INR", isRefundable: true };
  const tboMultiBatchStay = {
    schemaVersion: 1, provider: "tbo", ...identity, anchorRouteId: 10, routeIds: [10], roomCount: 8,
    checkInDate: "2027-01-10", checkOutDate: "2027-01-11", supplierNetAmount: 800, supplierTotalFare: 800,
    searchVerifiedAt: new Date().toISOString(),
    batches: [6, 2].map((roomCount, batchIndex) => ({
      ...identity, batchIndex, startRoomIndex: batchIndex * 6, roomCount, bookingCode: "fixture!TB!" + batchIndex,
      supplierNetAmount: 100 * roomCount, supplierTotalFare: 100 * roomCount,
      occupancies: Array.from({length:roomCount},()=>({adults:1,children:0,childrenAges:[]})),
    })),
  };
  const { result } = setup({
    itinerary: { planId: 12206, roomCount: 8, adults: 8 } as any,
    requiresDetailedPassengerFlow: true,
    validateQuotationPassengers: () => ({ normalizedAdditionalAdults: [], normalizedAdditionalChildren: [], normalizedAdditionalInfants: [],
      passengers: Array.from({ length: 8 }, (_, index) => ({
        paxType: 1, firstName: "Test", lastName: "Guest", age: 30, title: "Mr",
        nationality: "IN", leadPassenger: index === 0, phoneNo: "9000000000",
      })),
    }),
    prepareQuotationHotelSelections: () => ({ groupTypeValue: 3, autoSelectedHotels: {
      10: { provider: "tbo", hotelCode: "123", hotelName: "Fixture Hotel", tboMultiBatchStay },
    } }),
  });
  await act(async () => result.current.handleConfirmQuotation());
  expect(ItineraryService.getHotelBlockRequests).toHaveBeenCalledWith(12206, 3);
  const confirmation = manual ? ItineraryService.confirmManualQuotation : ItineraryService.confirmQuotation;
  expect(confirmation).toHaveBeenCalledWith(expect.objectContaining({
    hotel_bookings: manual ? [] : [
      expect.objectContaining({ batchIndex: 0, numberOfRooms: 6, roomPassengerIndices: [[0], [1], [2], [3], [4], [5]] }),
      expect.objectContaining({ batchIndex: 1, numberOfRooms: 2, roomPassengerIndices: [[0], [1]] }),
    ],
  }));
  expect(manual ? ItineraryService.confirmQuotation : ItineraryService.confirmManualQuotation).not.toHaveBeenCalled();
});

it("blocks stale plan or foreign wallet before wallet refresh and both submission paths", async () => {
  for (const agentInfo of [{ agent_id: 1, planId: 5 }, { agent_id: 23, planId: 12206 }]) {
    vi.clearAllMocks();
    const refreshConfirmWalletBalance = vi.fn();
    const { result } = setup({ agentInfo, refreshConfirmWalletBalance, shouldEnableWalletTopUpOnConfirm: true, confirmRequiredAmount: 10 });
    await act(async () => result.current.handleConfirmQuotation());
    expect(refreshConfirmWalletBalance).not.toHaveBeenCalled();
    expect(ItineraryService.confirmQuotation).not.toHaveBeenCalled();
    expect(ItineraryService.confirmManualQuotation).not.toHaveBeenCalled();
  }
});


describe("online hotel-only confirmation gate", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([[false, true], [true, false]])(
    "blocks payment when eligibility or review is missing",
    async (paymentEnabled, accepted) => {
      const { result, complete } = setup({
        itinerary: {
          planId: 12206,
          onlineHotelCheckout: {
            paymentEnabled,
            holdEnabled: false,
            state: "READY"
          }
        } as any,
        hasAcceptedUpdatedPrice: accepted,
        manualHotelHoldWorkflow: false,
      });

      await act(async () => result.current.handleConfirmQuotation());

      expect(ItineraryService.confirmQuotation).not.toHaveBeenCalled();
      expect(ItineraryService.confirmManualQuotation).not.toHaveBeenCalled();
      expect(complete).not.toHaveBeenCalled();
    }
  );
});
