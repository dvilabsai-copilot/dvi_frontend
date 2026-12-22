import { describe, expect, it } from "vitest";
import { USER_ROLES } from "@/constants/systemRoles";
import { canCurrentUserAccessRoute, canQuickOnboardAgent } from "./accessControl";

type AuthUser = NonNullable<
  Parameters<typeof canCurrentUserAccessRoute>[1]
>;

const operation = {
  roleID: USER_ROLES.OPERATION,
} as AuthUser;

describe("Operation panel route permissions", () => {
  it.each([
    "/operation",
    "/restricted",
    "/transport-allocation",
    "/create-itinerary",
    "/itinerary-details/DVI123",
    "/hotspots",
    "/hotspots/new",
    "/parking-charge-bulk-import",
    "/activities",
    "/locations",
    "/locations/between-hotspots",
    "/toll-charge",
    "/hotels",
    "/hotels/tbo-master",
    "/hotels/axisrooms",
    "/vendor",
    "/driver",
    "/vehicle-availability",
    "/settings/vehicle-type",
  ])("allows %s", (path) => {
    expect(canCurrentUserAccessRoute(path, operation)).toBe(true);
  });

  it.each([
    "/staff",
    "/confirmed-itinerary",
    "/wallet",
    "/settings/global-settings",
    "/operation-other",
    "/hotels-other",
  ])("denies %s", (path) => {
    expect(canCurrentUserAccessRoute(path, operation)).toBe(false);
  });

  it("denies Operation dashboard to unauthenticated users", () => {
    expect(canCurrentUserAccessRoute("/operation", null)).toBe(false);
  });

  it("permits Operation to add a partner from Create Itinerary", () => {
    expect(canQuickOnboardAgent(operation)).toBe(true);
  });

  it.each(
    Object.values(USER_ROLES).filter(
      (role) => role !== USER_ROLES.OPERATION
    )
  )("denies Operation dashboard to role %s", (role) => {
    const user = { roleID: role } as AuthUser;
    expect(canCurrentUserAccessRoute("/operation", user)).toBe(false);
  });
});
