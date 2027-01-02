import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VehicleListView } from "./VehicleListView";
import { confirmVehicleUpgrade, fetchVehicleUpgradePrices } from "@/services/vehicleUpgradePrices";
import type { VehicleUpgradePricesResponse } from "@/services/vehicleUpgradePrices";

vi.mock("@/services/accessControl", () => ({
  getAuthenticatedRoleId: () => 1,
  isTravelExpertUIAccount: () => false,
}));
vi.mock("./SuperAdminCumulativeVehicleComparison", () => ({
  SuperAdminCumulativeVehicleComparison: () => null,
}));
vi.mock("@/services/vehicleUpgradePrices", () => ({
  fetchVehicleUpgradePrices: vi.fn(),
  confirmVehicleUpgrade: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const formatCurrencyINR = (value: number) =>
  `₹ ${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const contextFor = (typeId: number, name: string, price: number, qty = 1) => ({
  vehicleTypeId: typeId,
  vehicleTypeLabel: name,
  itineraryPlanId: 123,
  canViewCostBreakdown: true,
  selectedVendorEligibleId: 100 + typeId,
  assignedVendorEligibleIds: [100 + typeId],
  sortedVehicles: [{ vendorEligibleId: 100 + typeId, isAssigned: true, totalQty: qty, price }],
  upgradeOptions: [],
  resolveVehicleDisplayAmount: (vehicle: { price: number }) => vehicle.price,
  formatCurrencyINR,
  hideVehicleOriginTooltip: vi.fn(),
  showConfirmDialog: false,
});

function preview(
  typeId: number,
  currentPrice: number,
  options: { id: number; name: string; price: number }[],
  qty = 1,
): VehicleUpgradePricesResponse {
  return {
    itineraryPlanId: 123,
    currentVehicleTypeId: typeId,
    currentVehiclePrice: currentPrice,
    quantity: qty,
    parityValidated: true,
    prices: options.map(({ id, name, price }) => ({
      vehicleTypeId: id,
      vehicleName: name,
      capacity: 6,
      unitPrice: price / qty,
      price,
      quantity: qty,
      source: "calculated_preview",
      extraPayment: Math.round((price - currentPrice) * 100) / 100,
    })),
  };
}

function renderAndOpen(context: ReturnType<typeof contextFor>) {
  const view = render(<VehicleListView context={context} />);
  fireEvent.click(screen.getByRole("button", { name: "Upgrade Vehicle" }));
  return view;
}

describe("vehicle change signed pricing", () => {
  beforeEach(() => vi.resetAllMocks());

  it("shows a cheaper Sedan with a minus sign in the card and confirmation summary", async () => {
    vi.mocked(fetchVehicleUpgradePrices).mockResolvedValue(
      preview(2, 18186.92, [
        { id: 1, name: "Sedan", price: 18140.5 },
        { id: 3, name: "Innova Crysta", price: 27526.94 },
      ]),
    );
    renderAndOpen(contextFor(2, "MUV", 18186.92));
    const sedan = await screen.findByRole("button", { name: /Sedan/ });
    expect(within(sedan).getByText("-₹ 46.42")).toHaveClass("text-green-700");
    expect(within(sedan).getByText("Vehicle price: ₹ 18,140.50")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /Innova Crysta/ })).getByText("+₹ 9,340.02")).toBeInTheDocument();
    fireEvent.click(sedan);
    expect(screen.getByText("Vehicle downgrade savings")).toBeInTheDocument();
    expect(screen.getByText("-₹ 46.42")).toHaveClass("text-green-700");
    expect(screen.getByRole("button", { name: "Confirm Downgrade" })).toBeEnabled();
    expect(screen.getByText("₹ 18,140.50")).toBeInTheDocument();
  });

  it("uses the newly current vehicle as its baseline after the itinerary details change", async () => {
    vi.mocked(fetchVehicleUpgradePrices)
      .mockResolvedValueOnce(preview(2, 18186.92, [{ id: 1, name: "Sedan", price: 18140.5 }]))
      .mockResolvedValueOnce(preview(1, 18140.5, [{ id: 2, name: "MUV", price: 18186.92 }]));
    const view = renderAndOpen(contextFor(2, "MUV", 18186.92));
    fireEvent.click(await screen.findByRole("button", { name: /Sedan/ }));
    view.rerender(<VehicleListView context={contextFor(1, "Sedan", 18140.5)} />);
    const muv = await screen.findByRole("button", { name: /MUV/ });
    expect(within(muv).getByText("+₹ 46.42")).toHaveClass("text-purple-700");
    expect(fetchVehicleUpgradePrices).toHaveBeenLastCalledWith({
      itineraryPlanId: 123, currentVehicleTypeId: 1, selectedVendorEligibleId: 101,
    });
    fireEvent.click(muv);
    expect(screen.getByText("Vehicle upgradation charge")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm Upgrade" })).toBeEnabled();
  });

  it("uses actual quoted prices rather than assuming a Sedan is always cheaper", async () => {
    vi.mocked(fetchVehicleUpgradePrices).mockResolvedValue(
      preview(2, 18140.5, [{ id: 1, name: "Sedan", price: 18186.92 }]),
    );
    renderAndOpen(contextFor(2, "MUV", 18140.5));
    const sedan = await screen.findByRole("button", { name: /Sedan/ });
    expect(within(sedan).getByText("+₹ 46.42")).toBeInTheDocument();
  });

  it("keeps same-price alternatives neutral and selectable", async () => {
    vi.mocked(fetchVehicleUpgradePrices).mockResolvedValue(
      preview(2, 18140.5, [{ id: 1, name: "Sedan", price: 18140.5 }]),
    );
    renderAndOpen(contextFor(2, "MUV", 18140.5));
    const sedan = await screen.findByRole("button", { name: /Sedan/ });
    expect(within(sedan).getByText("₹ 0.00")).toHaveClass("text-gray-700");
    fireEvent.click(sedan);
    expect(screen.getByRole("button", { name: "Confirm Vehicle Change" })).toBeEnabled();
    expect(screen.getByText("₹ 0.00")).toBeInTheDocument();
  });

  it("compares the total for the full vehicle quantity and submits the exact cheaper quote", async () => {
    vi.mocked(fetchVehicleUpgradePrices).mockResolvedValue(
      preview(2, 40000, [{ id: 1, name: "Sedan", price: 30000 }], 2),
    );
    // Keep confirmation pending to inspect the request without triggering a jsdom page reload.
    vi.mocked(confirmVehicleUpgrade).mockReturnValue(new Promise(() => {}));
    renderAndOpen(contextFor(2, "MUV", 20000, 2));
    const sedan = await screen.findByRole("button", { name: /Sedan/ });
    expect(within(sedan).getByText("-₹ 10,000.00")).toBeInTheDocument();
    fireEvent.click(sedan);
    fireEvent.click(screen.getByRole("button", { name: "Confirm Downgrade" }));
    await waitFor(() => expect(confirmVehicleUpgrade).toHaveBeenCalledWith({
      planId: 123,
      currentVehicleTypeId: 2,
      newVehicleTypeId: 1,
      expectedCurrentPrice: 40000,
      expectedNewPrice: 30000,
      selectedVendorEligibleId: 102,
    }));
  });

  it("rejects a quote for an old vehicle type, even if its current price matches", async () => {
    vi.mocked(fetchVehicleUpgradePrices).mockResolvedValue(
      preview(99, 18140.5, [{ id: 1, name: "Sedan", price: 17000 }]),
    );
    renderAndOpen(contextFor(2, "MUV", 18140.5));
    await screen.findByText(/Vehicle quotation does not match the current itinerary selection/);
    expect(screen.queryByRole("button", { name: /Sedan/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm Upgrade" })).toBeDisabled();
  });

  it("does not display unverified alternative quotes", async () => {
    const response = preview(2, 18140.5, [{ id: 1, name: "Sedan", price: 17000 }]);
    response.parityValidated = false;
    vi.mocked(fetchVehicleUpgradePrices).mockResolvedValue(response);
    renderAndOpen(contextFor(2, "MUV", 18140.5));
    await screen.findByText(/backend could not verify/i);
    expect(screen.queryByRole("button", { name: /Sedan/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm Upgrade" })).toBeDisabled();
  });
});
