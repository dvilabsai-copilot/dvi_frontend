import { describe, it, expect, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { useQuotationConfirmationViewModel } from "./useQuotationConfirmationViewModel";
import { QuotationHotelReviewSections } from "../components/QuotationHotelReviewSections";

describe("hotel-only shared package parity", () => {
  const options = {
    financialTotals: { netPayable: 10635 },
    walletBalanceAmount: 12000,
    confirmOccupanciesTemplate: null,
    formErrors: {},
    guestNationality: "IN",
  };
  it("uses server payable amount and correct wallet shortfall only for online hotel quotes", () => {
    const itinerary = { planId: 12, roomCount: 1, adults: 2, costBreakdown: { netPayable: 14482 } } as any;
    expect(useQuotationConfirmationViewModel({ ...options, itinerary }).confirmRequiredAmount).toBe(10635);
    itinerary.onlineHotelCheckout = { paymentEnabled: false, holdEnabled: false, state: "READY" };
    const model = useQuotationConfirmationViewModel({ ...options, itinerary });
    expect(model.confirmRequiredAmount).toBe(14482);
    expect(model.isWalletInsufficientForConfirm).toBe(true);
  });

  it("uses selected hotel identity to recover the actual hotel thumbnail and stars from package rows", () => {
    render(<QuotationHotelReviewSections
      requiresHotelBookingFlow
      itineraryDays={[{id: 11, dayNumber: 1, date: "2027-01-10", arrival: "Chennai"}] as any}
      externalStayEntries={[]}
      defaultExternalStayMessage=""
      hasAcceptedUpdatedPrice
      setHasAcceptedUpdatedPrice={vi.fn()}
      isPrebooking={false}
      isOpeningConfirmQuotation={false}
      nonTboSelectedHotelEntries={[]}
      prebookHotelEntries={[{routeId: 11, hotelCode: "123", provider: "tbo", hotelName: "Fixture Hotel"}]}
      hotelRows={[{routeId: 11, hotelCode: "123", provider: "tbo", hotelName: "Fixture Hotel", primaryImageUrl: "https://example.com/hotel.jpg", starRating: 4, isRefundable: true}]}
      holdRequests={[]}
      hasPrebookPriceChanged={false}
      normalizePrebookItems={() => []}
      resolvePrebookInclusions={() => []}
      resolvePrebookMealPlan={() => ""}
      normalizeCancellationPolicyItems={() => []}
      normalizeMealPlanLabel={() => ""}
      preferVerifiedHotelDisplay
      compact
    />);
    expect(screen.getByRole("img", {name:"Fixture Hotel"}).getAttribute("src")).toBe("https://example.com/hotel.jpg");
    expect(screen.getByText("★★★★")).toBeTruthy();
    cleanup();
  });
});
