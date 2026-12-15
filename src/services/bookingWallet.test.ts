import { expect, it, vi } from "vitest";
import { canUseBookingWallet, resolveBookingOwner } from "./bookingWallet";

vi.mock("./accessControl", () => ({ getAuthenticatedUser: () => ({ role: 4, agentId: 8 }) }));

it("matches the session to the plan and customer form", () => {
  expect(resolveBookingOwner(8, "8")).toBe(8);
  expect(resolveBookingOwner(undefined, 8)).toBe(8);
  expect(resolveBookingOwner(8, 23)).toBeNull();
  expect(resolveBookingOwner(23, 23)).toBeNull();
  expect(resolveBookingOwner(undefined, undefined)).toBeNull();
  expect(canUseBookingWallet(8, null)).toBe(false);
});

it("keeps Super Admin, Travel Expert and legacy staff acting on the selected plan", () => {
  for (const role of [1, 8, 6]) {
    expect(canUseBookingWallet(8, { role, agentId: 23, staffId: 2 })).toBe(true);
  }
  for (const role of [4, 9]) {
    expect(canUseBookingWallet(8, { role, agentId: 23 })).toBe(false);
  }
});

it("distinguishes agency staff from legacy Travel Experts with a retained agent ID", () => {
  const staff = { role: 3, agentId: 23, staffId: 2 };
  expect(canUseBookingWallet(8, staff)).toBe(false);
  expect(canUseBookingWallet(23, staff)).toBe(true);
  expect(canUseBookingWallet(8, { ...staff, permissionRoleId: 3 })).toBe(true);
});
