// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { CompactSmartBookingCategories, CompactSmartBookingModes, isCompactSmartBookingRole } from "./SmartBookingCompactControls";
vi.mock("@/services/accessControl", () => ({getAuthenticatedRoleId: vi.fn(),isTravelExpertUIAccount:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("Smart Booking compact controls",()=>{
  it("scopes the redesign to the three requested roles",()=>{
    for(const role of [USER_ROLES.ADMIN,USER_ROLES.AGENT,USER_ROLES.TRAVEL_EXPERT]){
      vi.mocked(getAuthenticatedRoleId).mockReturnValue(role);vi.mocked(isTravelExpertUIAccount).mockReturnValue(role===USER_ROLES.TRAVEL_EXPERT);expect(isCompactSmartBookingRole()).toBe(true);
    }
    for(const role of [USER_ROLES.ACCOUNTS,USER_ROLES.VENDOR,USER_ROLES.GUIDE,USER_ROLES.VEHICLE_AGENT]){
      vi.mocked(getAuthenticatedRoleId).mockReturnValue(role);vi.mocked(isTravelExpertUIAccount).mockReturnValue(false);expect(isCompactSmartBookingRole()).toBe(false);
    }
  });
  it("includes authorized staff Travel Experts, not ordinary staff",()=>{
    vi.mocked(getAuthenticatedRoleId).mockReturnValue(USER_ROLES.STAFF);vi.mocked(isTravelExpertUIAccount).mockReturnValue(true);expect(isCompactSmartBookingRole()).toBe(true);
    vi.mocked(isTravelExpertUIAccount).mockReturnValue(false);expect(isCompactSmartBookingRole()).toBe(false);
  });
  it("keeps existing preference payload values",()=>{
    const change=vi.fn();render(<CompactSmartBookingModes value="both" onChange={change}/>);
    expect(screen.getByRole("button",{name:"Tours & Bookings"}).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button",{name:"Cabs"}));expect(change).toHaveBeenLastCalledWith("vehicle");
    fireEvent.click(screen.getByRole("button",{name:"Hotels"}));expect(change).toHaveBeenLastCalledWith("hotel");
  });
  it("retains real master category IDs and enforces the four-selection limit",()=>{
    const options=[{value:"23",label:"5*"},{value:"19",label:"Budget"},{value:"21",label:"3*"},{value:"22",label:"4*"},{value:"30",label:"Other"}];
    const change=vi.fn();const {rerender}=render(<CompactSmartBookingCategories value={[]} options={options} onChange={change}/>);
    expect(screen.getAllByRole("button")[0].textContent).toBe("Budget");
    fireEvent.click(screen.getByRole("button",{name:"Budget"}));expect(change).toHaveBeenLastCalledWith(["19"]);
    rerender(<CompactSmartBookingCategories value={["19","21","22","23"]} options={options} onChange={change}/>);
    expect(screen.queryByRole("button",{name:"Other"})).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(4);
    rerender(<CompactSmartBookingCategories value={["30"]} options={options} onChange={change}/>);expect(change).toHaveBeenLastCalledWith([]);
  });
  it("shows a clear empty state instead of fake IDs",()=>{
    render(<CompactSmartBookingCategories value={[]} options={[]} onChange={vi.fn()}/>);
    expect(screen.getByRole("status").textContent).toContain("Hotel categories unavailable");
  });
});

// Production role views must pass their own callback ref and target to the guest editor.
it("wires each production view to its own guest slot",()=>{
  for(const prefix of ["","TravelExpert","AgentExpert"]){
    const plan=readFileSync("src/pages/CreateItinerary/"+prefix+"ItineraryPlanBlock.tsx","utf8");
    const view=readFileSync("src/pages/CreateItinerary/helpers/"+prefix+"CreateItineraryView.tsx","utf8");
    expect(plan).toContain("ref={smartBookingRoomsRef}");
    expect(view).toContain("smartBookingRoomsRef={setSmartBookingRoomsTarget}");
    expect(view).toContain("smartBookingRoomsTarget={smartBookingRoomsTarget}");
  }
  const packages=readFileSync("src/pages/CreateItinerary/helpers/SmartBookingPackages.tsx","utf8");
  const wrapper=packages.slice(packages.indexOf("export function SmartBookingEditableSummary"),packages.indexOf("function SmartBookingEditableSummaryOriginal"));
  expect(wrapper).toContain("const target = props.target");
  expect(wrapper).not.toContain("MutationObserver");expect(wrapper).not.toContain("document.querySelector");
});
