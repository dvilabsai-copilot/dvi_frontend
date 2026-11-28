import { describe, expect, it } from "vitest";
import { applyVehicleCostPreview } from "@/pages/itinerary-details/utils/vehicleCostPreview.utils";

const savedTotals = {
  hotelAmount: 0,
  totalAmount: 28_407.34,
  netPayable: 28_407,
  totalRoundOff: -0.34,
  agentMargin: 0,
  additionalMargin: 0,
};

describe("vehicle cost preview", () => {
  it("shows a zero payable and round-off when the only vehicle is excluded", () => {
    const preview = applyVehicleCostPreview(savedTotals, -28_407.34);
    expect(preview).toEqual({
      ...savedTotals,
      totalAmount: 0,
      netPayable: 0,
      totalRoundOff: 0,
    });
    expect(savedTotals.netPayable).toBe(28_407);
    expect(savedTotals.totalRoundOff).toBe(-0.34);
  });

  it.each([
    [-2_000.84, 26_406.50, 26_407, 0.50],
    [-2_000.85, 26_406.49, 26_406, -0.49],
  ])("recalculates round-off after a partial exclusion of %s", (difference, totalAmount, netPayable, totalRoundOff) => {
    expect(applyVehicleCostPreview(savedTotals, difference)).toMatchObject({
      totalAmount,
      netPayable,
      totalRoundOff,
    });
  });

  it("keeps non-vehicle costs and an existing discount in the preview", () => {
    const saved = {
      hotelAmount: 5_000,
      totalAmount: 7_083.20,
      netPayable: 7_033,
      totalRoundOff: -0.20,
      agentMargin: 100,
      additionalMargin: 50,
    };
    expect(applyVehicleCostPreview(saved, -1_933.45)).toEqual({
      ...saved,
      totalAmount: 5_149.75,
      netPayable: 5_100,
      totalRoundOff: 0.25,
    });
  });
});
