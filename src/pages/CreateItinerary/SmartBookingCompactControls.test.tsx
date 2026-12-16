// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { CompactSmartBookingCategories, CompactSmartBookingModes, isCompactSmartBookingRole } from "./SmartBookingCompactControls";
vi.mock("@/services/accessControl", () => ({getAuthenticatedRoleId: vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("Smart Booking compact controls",()=>{
  it("scopes the redesign to the three requested roles",()=>{
    for(const role of [USER_ROLES.ADMIN,USER_ROLES.AGENT,USER_ROLES.TRAVEL_EXPERT]){
      vi.mocked(getAuthenticatedRoleId).mockReturnValue(role);expect(isCompactSmartBookingRole()).toBe(true);
    }
    for(const role of [USER_ROLES.ACCOUNTS,USER_ROLES.VENDOR,USER_ROLES.GUIDE,USER_ROLES.VEHICLE_AGENT]){
      vi.mocked(getAuthenticatedRoleId).mockReturnValue(role);expect(isCompactSmartBookingRole()).toBe(false);
    }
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
    expect((screen.getByRole("button",{name:"Other"}) as HTMLButtonElement).disabled).toBe(true);
  });
  it("shows a clear empty state instead of fake IDs",()=>{
    render(<CompactSmartBookingCategories value={[]} options={[]} onChange={vi.fn()}/>);
    expect(screen.getByRole("status").textContent).toContain("Hotel categories unavailable");
  });
});
