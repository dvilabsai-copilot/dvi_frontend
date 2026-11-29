import type { FinancialTotals } from "../hooks/useFinancialTotals";

export function applyVehicleCostPreview(
  savedTotals: FinancialTotals,
  vehicleDifference: number,
): FinancialTotals {
  // Apply the preview difference before rounding so it doesn't inherit the
  // saved adjustment. Starting from payable preserves the saved discounts.
  const payableBeforeRoundOff = Number((
    savedTotals.netPayable - savedTotals.totalRoundOff + vehicleDifference
  ).toFixed(2));
  const netPayable = Math.round(payableBeforeRoundOff) || 0;

  return {
    ...savedTotals,
    totalAmount: Number((savedTotals.totalAmount + vehicleDifference).toFixed(2)),
    totalRoundOff: Number((netPayable - payableBeforeRoundOff).toFixed(2)),
    netPayable,
  };
}
