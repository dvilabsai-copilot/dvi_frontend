import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { getItinerarySaveErrorMessage, UNCONFIRMED_ITINERARY_SAVE } from "./itinerarySaveError";

describe("itinerary save errors", () => {
  it.each([502, 503, 504])("treats an unstructured %i as an unknown save outcome", (status) => {
    const error = new ApiError("<html><h1>Bad Gateway</h1></html>", status);
    expect(getItinerarySaveErrorMessage(error)).toBe(UNCONFIRMED_ITINERARY_SAVE);
  });

  it("preserves the existing message for structured validation errors", () => {
    const error = new ApiError("Select a vehicle with valid rates.", 422, { code: "VEHICLE_RATES" });
    expect(getItinerarySaveErrorMessage(error)).toBe("Select a vehicle with valid rates.");
  });
});
