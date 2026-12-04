import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateTravelExpertDailyKm } from "./travelExpertMeasuredDailyKm";

const files = {
  save: "src/pages/CreateItinerary/helpers/useCreateItineraryRouteSave.ts",
  hook: "src/pages/CreateItinerary/helpers/useItineraryRoutes.ts",
  dialog: "src/pages/CreateItinerary/ViaRouteDialog.tsx",
  page: "src/pages/CreateItinerary/CreateItinerary.tsx",
  view: "src/pages/CreateItinerary/helpers/CreateItineraryView.tsx",
};
const src = (file: keyof typeof files) => readFileSync(files[file], "utf8");

describe("Super Admin Via Route 450 km parity and role isolation", () => {
  it("enables Travel Expert and Super Admin in the persisted-distance save guard", () => {
    const save = src("save");
    expect(save).toMatch(/if\s*\(\s*isTravelExpertUIAccount\(\)\s*\|\|\s*getAuthenticatedRoleId\(\)\s*===\s*USER_ROLES\.ADMIN\s*\)/);
    expect(save).toContain("validateTravelExpertDailyKm(teRows");
    expect(save).toContain("applyVerifiedDistance(buildPayload())");
    expect(save).not.toContain("USER_ROLES.ACCOUNTS");
    expect(save).not.toContain("USER_ROLES.AGENT");
  });
  it("checks selected Via Route distance and shows Super Admin inline errors", () => {
    const hook = src("hook"), dialog = src("dialog");
    expect(hook).toContain("getAuthenticatedRoleId() === USER_ROLES.ADMIN");
    expect(hook).toContain("setViaValidationError");
    expect(hook).toContain("teNewRouteKm <= 0");
    expect(dialog).toContain("Maximum travel distance: 450 km per day");
    expect(dialog).toContain("canUseDailyVia450 && validationError");
    expect(dialog).toContain("disabled={canUseDailyVia450 && Boolean(validationError)}");
    expect(dialog).toContain("<TravelExpertViaRouteCreator");
  });
  it("passes validation errors to the Super Admin popup without changing other views", () => {
    expect(src("page")).toContain("viaValidationError, clearViaValidationError");
    expect(src("view")).toContain("validationError={viaValidationError}");
    expect(src("view")).toContain("onRouteSelectionChange={clearViaValidationError}");
  });
  it("uses the existing measured-km validator for same-date totals and 450 km boundary", async () => {
    const base = { day: 1, date: "03/12/2026", source: "Chennai", next: "Pondicherry", via_routes: [], via: "" };
    const over = await validateTravelExpertDailyKm([ { ...base, no_of_km: 400 }, { ...base, source: "Pondicherry", next: "Karaikal", no_of_km: 0 } ], async () => 51);
    expect(over.error).toContain("451.0 km exceeds");
    const limit = await validateTravelExpertDailyKm([ { ...base, no_of_km: 400 }, { ...base, source: "Pondicherry", next: "Karaikal", no_of_km: 0 } ], async () => 50);
    expect(limit.error).toBe("");
    expect(limit.resolvedDirectKm.size).toBe(1);
  });
  it("rejects missing measured distance for selected Via Routes", async () => {
    const outcome = await validateTravelExpertDailyKm([{
      day: 1, date: "03/12/2026", source: "Chennai", next: "Pondicherry", via_routes: [{ itinerary_via_location_ID: 1 }], no_of_km: 0
    }], async () => 150);
    expect(outcome.error).toContain("missing or invalid");
  });
});
