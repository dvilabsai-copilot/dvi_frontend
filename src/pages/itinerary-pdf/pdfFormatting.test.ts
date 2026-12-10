import { describe, expect, it } from "vitest";
import {
  formatPdfDateRange,
  pdfHotelTotal,
  plainPdfText,
  readableMoney,
  selectedRecommendationIds,
} from "./pdfFormatting";

describe("DVI readable itinerary PDF", () => {
  it("removes Word/HTML formatting without losing terms or bullets", () => {
    expect(plainPdfText('<p class="MsoNormal">Hotel Terms &amp; Conditions</p><ul><li>Check-in</li><li>Room policy</li></ul>'))
      .toContain("Hotel Terms & Conditions");
    expect(plainPdfText("<li>Check-in</li><li>Room policy</li>")).toContain("- Room policy");
    expect(plainPdfText("A <script>doBadThings()</script>nice visit")).toBe("A nice visit");
  });
  it("preserves the user's chosen recommendations, or defaults to all", () => {
    expect(selectedRecommendationIds(null)).toBeNull();
    expect(selectedRecommendationIds("3,1,3")).toEqual([3, 1]);
    expect(() => selectedRecommendationIds("0,5")).toThrow();
  });
  it("keeps saved/issued package totals and rounded profit parity", () => {
    const group = { groupType: 1, hotelCost: 20000, vehicleCost: 10000, totalPackageCost: 31025 };
    expect(pdfHotelTotal(group, true, 999, 777, 55)).toBe(31025);
    expect(pdfHotelTotal(group, false, 25000, 10500, 500.49)).toBe(36000);
    expect(pdfHotelTotal(group, false, 0, 0, 500)).toBe(30500);
  });
  it("renders readable money and stable date ranges", () => {
    expect(readableMoney(51378)).toBe("51,378.00");
    expect(formatPdfDateRange("2026-12-13 to 2026-12-17")).toBe("13 Dec 2026 - 17 Dec 2026");
  });
});