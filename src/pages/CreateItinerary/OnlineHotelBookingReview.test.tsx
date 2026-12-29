// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render as renderTesting, screen, waitFor, act } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TravelExpertHotelResultsTable } from "./TravelExpertHotelResultsTable";
import type { HotelSearchSectionSnapshot } from "./TravelExpertHotelSearch";

function CurrentLocation() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}
const render = (ui: React.ReactElement) => renderTesting(ui, {
  wrapper: ({children}) => <MemoryRouter initialEntries={["/create-itinerary"]}>{children}<CurrentLocation/></MemoryRouter>,
});
const { mockApi } = vi.hoisted(() => ({ mockApi: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/api")>(), resolveUploadUrl: (value: string) => value, api: mockApi }));
afterEach(() => { cleanup(); mockApi.mockReset(); });
const stay = (city: string, checkIn: string, checkOut: string, code: string): HotelSearchSectionSnapshot => ({
  requestId: 1, city, checkIn, checkOut, roomCount: 1, occupancy: {adults:2,children:0,infants:0}, extraBeds:0,
  requestedMealPlanCode: "CP", status: "done", hotels: [{hotelName: city+" Hotel", provider: "tbo", hotelCode:code, roomType:"Deluxe", mealPlan:"CP", totalStayPrice:2331}],
});
const first = stay("Chennai","2026-12-29","2026-12-30","123");
const second = stay("Pondicherry","2026-12-30","2026-12-31","456");
const result = { quoteId:"VSR-MULTI", planId:123, total:5500, currency:"INR", paymentEnabled:false };
const select = () => fireEvent.click(screen.getByRole("button", {name:"Select Hotel →"}));
const next = () => screen.getByRole("button", {name:/Continue to Hotel Booking/}) as HTMLButtonElement;
const location = () => screen.getByTestId("location").textContent;

describe("shared hotel-only quotation entry", () => {
  it("passes the selected partner into both role-specific hotel search surfaces", () => {
    for(const file of ["AgentExpertItineraryPlanBlock.tsx","TravelExpertItineraryPlanBlock.tsx"]){
      expect(readFileSync(resolve("src/pages/CreateItinerary",file),"utf8")).toMatch(/<TravelExpertHotelSearchRepeater\s+bookingAgentId=\{agentId\}/);
    }
  });
  it("prepares all selected stays and opens the shared booking dialog even with payment disabled", async () => {
    mockApi.mockResolvedValue(result);
    render(<TravelExpertHotelResultsTable bookingAgentId={27} searchRequestId={1} sectionIds={["primary","2"]} snapshots={{primary:first,"2":second}}/>);
    expect(next().disabled).toBe(true);select();expect(next().disabled).toBe(true);select();fireEvent.click(next());
    await waitFor(()=>expect(location()).toBe("/itinerary-details/VSR-MULTI?openHotelConfirmation=1"));
    expect(mockApi).toHaveBeenCalledTimes(1);
    const [path,opts]=mockApi.mock.calls[0];expect(path).toBe("itineraries/online-hotel-checkout/prepare");
    expect(opts.body).toMatchObject({agentId:27,draftId:expect.any(String),stays:[{hotelCode:"123",checkIn:"2026-12-29",checkOut:"2026-12-30",adults:2},{hotelCode:"456",checkIn:"2026-12-30",checkOut:"2026-12-31",adults:2}]});
    expect(opts.body).not.toHaveProperty("guest");
    expect(opts.body).not.toHaveProperty("total");
  });
  it("does not call the API without a selected agent",()=>{
    render(<TravelExpertHotelResultsTable searchRequestId={1} sectionIds={["primary"]} snapshots={{primary:first}}/>);
    select();fireEvent.click(next());expect(screen.getByRole("alert").textContent).toContain("Select a booking agent");expect(mockApi).not.toHaveBeenCalled();
  });
  it("preserves the chosen room and supplier meal plan",async()=>{
    mockApi.mockResolvedValue(result);
    const rates={...first,hotels:[{...first.hotels[0],rateOptions:[{roomName:"Standard",totalStayPrice:2331,mealPlan:"EP"},{roomName:"Deluxe",totalStayPrice:3100,mealPlan:"CP"}]}]};
    render(<TravelExpertHotelResultsTable bookingAgentId={27} searchRequestId={1} sectionIds={["primary"]} snapshots={{primary:rates}}/>);
    fireEvent.change(screen.getByLabelText("Choose room and rate"),{target:{value:"1"}});select();fireEvent.click(next());
    await waitFor(()=>expect(mockApi).toHaveBeenCalledTimes(1));expect(mockApi.mock.calls[0][1].body.stays[0]).toMatchObject({roomType:"Deluxe",mealPlan:"CP",hotelCode:"123"});
  });
  it("retries failed preparation with the same draft ID and never navigates on an invalid total",async()=>{
    mockApi.mockResolvedValueOnce({...result,total:0}).mockResolvedValueOnce(result);
    render(<TravelExpertHotelResultsTable bookingAgentId={27} searchRequestId={1} sectionIds={["primary"]} snapshots={{primary:first}}/>);
    select();fireEvent.click(next());await screen.findByRole("alert");expect(location()).toBe("/create-itinerary");
    fireEvent.click(next());await waitFor(()=>expect(location()).toContain("VSR-MULTI"));
    expect(mockApi.mock.calls[0][1].body.draftId).toBe(mockApi.mock.calls[1][1].body.draftId);
  });
  it("does not navigate to a stale quotation after a new search",async()=>{
    let finish!: (r:typeof result)=>void; mockApi.mockReturnValue(new Promise(resolve=>{finish=resolve;}));
    const {rerender}=render(<TravelExpertHotelResultsTable bookingAgentId={27} searchRequestId={1} sectionIds={["primary"]} snapshots={{primary:first}}/>);
    select();fireEvent.click(next());
    rerender(<TravelExpertHotelResultsTable bookingAgentId={27} searchRequestId={2} sectionIds={["primary"]} snapshots={{primary:{...first,requestId:2}}}/>);
    await act(async()=>finish(result));expect(location()).toBe("/create-itinerary");expect(next().disabled).toBe(true);
  });
});
