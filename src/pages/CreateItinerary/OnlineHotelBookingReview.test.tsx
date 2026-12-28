// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TravelExpertHotelResultsTable } from "./TravelExpertHotelResultsTable";
import type { HotelSearchSectionSnapshot } from "./TravelExpertHotelSearch";

const { mockApi } = vi.hoisted(() => ({ mockApi: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/api")>(),  resolveUploadUrl: (value: string) => value, api: mockApi }));
afterEach(() => { cleanup(); mockApi.mockReset(); });

const stay = (name: string, city: string, checkIn: string, checkOut: string, price: Record<string, unknown>,
  roomCount = 1, occupancy = { adults: 2, children: 0, infants: 0 }): HotelSearchSectionSnapshot => ({
  requestId: 1, city, checkIn, checkOut, roomCount, occupancy, requestedMealPlanCode: "CP",
  status: "done", hotels: [{ hotelName: name, provider: "tbo", mealPlan: "CP", ...price }],
});

const first = stay("Hotel Royal Paris", "Chennai", "2026-12-29", "2026-12-30", { totalStayPrice: 2331 });
const second = stay("Anandha Inn Convention", "Pondicherry", "2026-12-30", "2026-12-31", { totalStayPrice: 5768 }, 2, { adults: 3, children: 1, infants: 0 });
const select = () => fireEvent.click(screen.getByRole("button", { name: "Select Hotel →" }));
const continueButton = () => screen.getByRole("button", { name: /Continue to Hotel Booking/ }) as HTMLButtonElement;
const openReview = () => { fireEvent.click(continueButton()); return within(screen.getByRole("dialog")); };

describe("hotel-only booking review", () => {
  it("passes the selected partner into both role-specific hotel search surfaces", () => {
    for (const file of ["AgentExpertItineraryPlanBlock.tsx", "TravelExpertItineraryPlanBlock.tsx"]) {
      const source = readFileSync(resolve("src/pages/CreateItinerary", file), "utf8");
      expect(source).toMatch(/<TravelExpertHotelSearchRepeater\s+bookingAgentId=\{agentId\}/);
    }
  });

  it("sends the selected partner and every hotel to the existing quote preparation endpoint", async () => {
    mockApi.mockResolvedValue({ quoteId: "VSR-MULTI", currency: "INR", total: 17503, wallet: { balance: 20000 }, paymentEnabled: false });
    const a = {...first, extraBeds:0, hotels:[{hotelName:"A",provider:"tbo",hotelCode:"123",roomType:"Deluxe",mealPlan:"CP",totalStayPrice:12282}]};
    const b = {...second, roomCount:1, occupancy:{adults:2,children:0,infants:0},extraBeds:0,hotels:[{hotelName:"B",provider:"tbo",hotelCode:"456",roomType:"Premium",mealPlan:"CP",totalStayPrice:5221}]};
    render(<TravelExpertHotelResultsTable bookingAgentId={27} searchRequestId={1} sectionIds={["primary","2"]} snapshots={{primary:a,"2":b}}/>);
    select(); select(); const review=openReview();
    fireEvent.change(review.getByLabelText("Primary Guest Name (Lead Guest) *"),{target:{value:"Test Guest"}});
    fireEvent.change(review.getByLabelText("Mobile Number *"),{target:{value:"9999999999"}});
    fireEvent.click(review.getByRole("button",{name:"Verify Price & Save Guest"}));
    await waitFor(()=>expect(review.getByText(/Verified quote VSR-MULTI/)).toBeTruthy());
    expect(mockApi).toHaveBeenCalledTimes(1);
    const [,options]=mockApi.mock.calls[0];
    expect(options.body.agentId).toBe(27);
    expect(options.body.stays.map((stay:any)=>stay.hotelCode)).toEqual(["123","456"]);
    expect(review.getAllByText("₹17,503.00")).toBeTruthy();
    expect((review.getByRole("button",{name:"Confirm & Pay"}) as HTMLButtonElement).disabled).toBe(true);
  });

  it("enables the continuation only after every stay is selected and shows exact selected dates and occupancy", () => {
    render(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary", "2"]} snapshots={{ primary: first, "2": second }} />);
    expect(continueButton().disabled).toBe(true);
    select();
    expect(continueButton().disabled).toBe(true);
    select();
    expect(continueButton().disabled).toBe(false);
    const review = openReview();
    expect(review.getByRole("heading", { name: "Online Hotel Booking", level: 1 })).toBeTruthy();
    expect(review.getByText("Hotel Royal Paris")).toBeTruthy();
    expect(review.getByText("Anandha Inn Convention")).toBeTruthy();
    expect(review.getByText("29/12/2026")).toBeTruthy();
    expect(review.getByText("31/12/2026")).toBeTruthy();
    expect(review.getByText("Rooms 2")).toBeTruthy();
    expect(review.getByText("Children 1")).toBeTruthy();
    expect(review.getByText("₹8,099.00")).toBeTruthy();
    expect((review.getByRole("button", { name: "Confirm & Pay" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("retains the draft on close and reopen without claiming a save or booking", () => {
    render(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: first }} />);
    select();
    let review = openReview();
    fireEvent.change(review.getByLabelText("Primary Guest Name (Lead Guest) *"), { target: { value: "Test Guest" } });
    fireEvent.change(review.getByLabelText("Mobile Number *"), { target: { value: "9999999999" } });
    fireEvent.click(review.getByRole("button", { name: "Verify Price & Save Guest" }));
    expect(review.getByRole("alert").textContent).toContain("Select a booking agent");
    fireEvent.click(review.getByRole("button", { name: "Back to Hotels" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    review = openReview();
    expect((review.getByLabelText("Primary Guest Name (Lead Guest) *") as HTMLInputElement).value).toBe("Test Guest");
  });

  it("does not invent a combined amount for ambiguous or nightly rates", () => {
    const ambiguous = { ...first, hotels: [{ hotelName: "Preview Hotel", provider: "tbo", price: 2331 }] };
    render(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: ambiguous }} />);
    select();
    const review = openReview();
    expect(review.getByText("Verify supplier rate to calculate total")).toBeTruthy();
    expect(review.getByText("₹2,331")).toBeTruthy();
  });

  it("carries the chosen room and supplier rate, not the first offer", () => {
    const withRates = { ...first, hotels: [{ hotelName: "Preview Hotel", provider: "tbo",
      rateOptions: [
        { roomName: "Standard", totalStayPrice: 2331, mealPlan: "EP" },
        { roomName: "Deluxe", totalStayPrice: 3100, mealPlan: "CP" },
      ] }] };
    render(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: withRates }} />);
    fireEvent.change(screen.getByLabelText("Choose room and rate"), { target: { value: "1" } });
    select();
    const review = openReview();
    expect(review.getByText("Deluxe · 1 room")).toBeTruthy();
    expect(review.getByText("₹3,100 / stay")).toBeTruthy();
    expect(review.getByText("₹3,100.00")).toBeTruthy();
  });

  it("uses the server total rather than ambiguous search amounts and enables payment only on explicit server eligibility", async () => {
    mockApi.mockResolvedValue({ quoteId: "VSR-TEST", currency: "INR", total: 3175.25, wallet: { balance: 4000 }, paymentEnabled: true });
    const result = { ...first, extraBeds: 0, hotels: [{ hotelName: "Preview Hotel", provider: "tbo", hotelCode: "12345", price: 2331, roomType: "Deluxe", mealPlan: "CP" }] };
    render(<TravelExpertHotelResultsTable bookingAgentId={17} searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: result }} />);
    select(); const review = openReview();
    fireEvent.change(review.getByLabelText("Primary Guest Name (Lead Guest) *"), { target: { value: "Test Guest" } });
    fireEvent.change(review.getByLabelText("Mobile Number *"), { target: { value: "9999999999" } });
    fireEvent.click(review.getByRole("button", { name: "Verify Price & Save Guest" }));
    await waitFor(() => expect(review.getAllByText("₹3,175.25")).toBeTruthy());
    expect((review.getByRole("button", { name: "Confirm & Pay" }) as HTMLButtonElement).disabled).toBe(false);
    expect(mockApi).toHaveBeenCalledWith("itineraries/online-hotel-checkout/prepare", expect.objectContaining({body: expect.objectContaining({agentId: 17, stays: [expect.objectContaining({ hotelCode: "12345", roomType: "Deluxe" })]})}));
  });

  it("shows the verified total but keeps payment disabled in the safe environment", async () => {
    mockApi.mockResolvedValue({ quoteId: "TEST", currency: "INR", total: 3200, paymentEnabled: false });
    render(<TravelExpertHotelResultsTable bookingAgentId={17} searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: first }} />);
    select(); const review = openReview();
    fireEvent.change(review.getByLabelText("Primary Guest Name (Lead Guest) *"), {target:{value:"Test Guest"}});
    fireEvent.change(review.getByLabelText("Mobile Number *"), {target:{value:"9999999999"}});
    fireEvent.click(review.getByRole("button", {name:"Verify Price & Save Guest"}));
    await waitFor(() => expect(review.getByText("₹3,200.00")).toBeTruthy());
    expect((review.getByRole("button", {name:"Confirm & Pay"}) as HTMLButtonElement).disabled).toBe(true);
  });

  it("closes and invalidates a review when criteria become stale or a new search starts", () => {
    const { rerender } = render(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: first }} />);
    select(); openReview();
    rerender(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary"]} snapshots={{ primary: { ...first, status: "stale", hotels: [] } }} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(continueButton().disabled).toBe(true);
    rerender(<TravelExpertHotelResultsTable searchRequestId={2} sectionIds={["primary"]} snapshots={{ primary: { ...first, requestId: 2 } }} />);
    expect(continueButton().disabled).toBe(true);
    select();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(continueButton().disabled).toBe(false);
  });
});
