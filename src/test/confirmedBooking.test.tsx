import { act, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmedItineraries } from "@/pages/ConfirmedItineraries";
import { ConfirmedItineraryDetails } from "@/pages/ConfirmedItineraryDetails";
import { bookingDetailsPath } from "@/pages/confirmedNavigation";
import { useAccountsBookingLookup } from "@/pages/accounts/hooks/useAccountsBookingLookup";
import { DashboardAdminOverview } from "@/pages/dashboard/DashboardAdminOverview";
import { ItineraryService } from "@/services/itinerary";

vi.mock("@/services/itinerary", () => ({
  ItineraryService: {
    getConfirmedItineraryDetails: vi.fn(), getDetails: vi.fn(),
    getConfirmedItineraries: vi.fn(), getLatest: vi.fn(async () => ({ data: [] })),
    getConfirmedAgents: async () => [], getConfirmedLocations: async () => [],
  },
}));
vi.mock("@/services/accountsManagerApi", () => ({ fetchAccountsList: async () => [] }));
vi.mock("@/pages/HotelList", () => ({
  HotelList: (props: any) => <div>{[props.planId, props.quoteId, props.hotelTabs[0]?.totalAmount, props.hotelRatesVisible].join("/")}</div>,
}));

const plan = { itinerary_plan_ID: 900, confirmed_itinerary_plan_ID: 21 };
const snapshot = {
  plan, quoteId: "TEST/01", hotels: [{ hotelName: "Hotel" }],
  hotelTabs: [{ groupType: 3, totalAmount: 420 }], hotelRatesVisible: false,
};
const confirmed = vi.mocked(ItineraryService.getConfirmedItineraryDetails);
const getQuote = vi.mocked(ItineraryService.getDetails);
const details = (id = 21) => <MemoryRouter><ConfirmedItineraryDetails confirmedPlanId={id} /></MemoryRouter>;

beforeEach(() => {
  vi.clearAllMocks();
  confirmed.mockResolvedValue(snapshot);
  vi.mocked(ItineraryService.getConfirmedItineraries).mockResolvedValue({
    data: [{ ...plan, booking_quote_id: "TEST/01" }], recordsTotal: 1, recordsFiltered: 1,
  });
});

describe("confirmed booking navigation", () => {
  it("gives the ticket a copyable URL matching normal new-tab navigation", async () => {
    render(<MemoryRouter><ConfirmedItineraries /></MemoryRouter>);
    const link = await screen.findByTitle("View Latest Itinerary Ticket");
    expect(link).toHaveAttribute("href", "/itinerary-details/TEST%2F01?dviFrom=confirmed");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("keeps the original plan ID for finance and uses the confirmation ID for viewing", async () => {
    const { result } = renderHook(useAccountsBookingLookup);
    await act(async () => { await result.current.search("TEST/01"); });
    expect(result.current.booking).toMatchObject({ planId: 900, confirmedPlanId: 21 });
    expect(bookingDetailsPath(result.current.booking!)).toBe("/confirmed-itinerary/21");
  });

  it("uses a quote URL for missing confirmation IDs and keeps latest bookings unchanged", () => {
    const item = { status: "Confirmed", planId: 900, quoteId: "Q #1" };
    expect(bookingDetailsPath(item)).toBe("/itinerary-details/Q%20%231?dviFrom=confirmed");
    expect(bookingDetailsPath({ ...item, status: "Latest" })).toBe("/itinerary-details/Q%20%231");
  });
});

describe("confirmed details", () => {
  it("uses the saved amount even if a quote or a hotel subtotal is different", async () => {
    confirmed.mockResolvedValue({
      ...snapshot, totalCost: "12345.67", startDate: "2026-12-20T12:00:00Z",
      endDate: "2026-12-21T23:59:00Z", nights: 1, days: 2,
    });
    render(details());
    expect(await screen.findByText("₹12,345.67")).toBeInTheDocument();
    expect(screen.getByText("900/TEST/01/420/false")).toBeInTheDocument();
    expect(screen.getByText(/20 Dec 2026 to 21 Dec 2026 .*1N, 2D/)).toBeInTheDocument();
    expect(confirmed).toHaveBeenCalledWith("21");
    expect(getQuote).not.toHaveBeenCalled();
  });

  it("preserves a genuine zero and handles an empty hotel list", async () => {
    confirmed.mockResolvedValue({ ...snapshot, totalCost: 0, hotels: [] });
    render(details());
    expect(await screen.findByText("₹0")).toBeInTheDocument();
    expect(screen.getByText(/No hotels found/)).toBeInTheDocument();
    expect(getQuote).not.toHaveBeenCalled();
  });

  it.each([undefined, null, " ", "NaN", Infinity])("leaves missing or invalid cost %j unavailable", async totalCost => {
    confirmed.mockResolvedValue({ ...snapshot, totalCost });
    render(details());
    expect(await screen.findByText("Unavailable")).toBeInTheDocument();
    expect(screen.queryByText(/₹|Invalid Date/)).toBeNull();
    expect(getQuote).not.toHaveBeenCalled();
  });

  it("rejects a mismatched confirmation ID", async () => {
    render(details(22));
    expect(await screen.findByText("Itinerary not found")).toBeInTheDocument();
    expect(getQuote).not.toHaveBeenCalled();
  });

  it("does not fetch a quote after the confirmation is denied", async () => {
    confirmed.mockRejectedValue(new Error("Denied"));
    render(details());
    expect(await screen.findByText("Itinerary not found")).toBeInTheDocument();
    expect(getQuote).not.toHaveBeenCalled();
  });

  it("stops loading for invalid IDs without contacting the API", async () => {
    render(details(NaN));
    expect(await screen.findByText("Itinerary not found")).toBeInTheDocument();
    expect(confirmed).not.toHaveBeenCalled();
  });

  it("does not let a delayed response replace another booking", async () => {
    let finish!: (response: typeof snapshot) => void;
    confirmed.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(details());
    confirmed.mockResolvedValue({ ...snapshot, plan: { ...plan, confirmed_itinerary_plan_ID: 22 }, totalCost: 85 });
    view.rerender(details(22));
    expect(await screen.findByText("₹85")).toBeInTheDocument();
    await act(async () => { finish(snapshot); });
    expect(screen.getByText("₹85")).toBeInTheDocument();
    expect(getQuote).not.toHaveBeenCalled();
  });
});

describe("dashboard reporting months", () => {
  beforeEach(() => {
    // jsdom does not implement the observer used by the dashboard carousel.
    vi.stubGlobal("IntersectionObserver", class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  it.each([
    ["2026-12-14T12:00Z", "November 2026", "December 2026"],
    ["2027-01-01T00:00Z", "December 2026", "January 2027"],
    ["2028-03-31T23:59Z", "February 2028", "March 2028"],
  ])("shows adjacent months at %s", (date, previous, current) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(date));
    const data = { stats: { totalRevenue: 0 }, profit: { lastMonth: 200, currentMonth: 300, percentageChange: 50 },
      vehicles: {}, vendors: {}, drivers: {}, hotels: {} };
    render(<DashboardAdminOverview api={undefined} setApi={vi.fn()} current={0} adminData={data as any} />);
    expect(screen.getByText(previous)).toBeInTheDocument();
    expect(screen.getByText(current)).toBeInTheDocument();
    expect(screen.getByText(/INR\s*300\.00/)).toBeInTheDocument();
  });
});
