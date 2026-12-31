import React from "react";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { VehicleTollBreakdownPopover } from "./VehicleTollBreakdownPopover";

const formatCurrencyINR = (value: number | string | undefined | null) =>
  `₹ ${Number(value).toFixed(2)}`;
const vendors = [
  { vendorName: "MYSORE", tollCharges: 1015, dayWisePricing: [
    { dayLabel: "Day 1", route: "A → C", tollCharges: 275, tollBreakupText: ["A → B - ₹ 75.00", "B → C - ₹ 200.00"] },
    { dayLabel: "Day 2", route: "C → D", tollCharges: 740, tollBreakupText: ["C → D - ₹ 740.00"] },
  ] },
  { vendorName: "CHENNAI", tollCharges: 0, dayWisePricing: [{ dayLabel: "Day 1", route: "A → C", tollCharges: 0 }] },
];

describe("Vehicle toll breakup", () => {
  it("opens the amount popup with only that vendor and closes using X", async () => {
    const user = userEvent.setup();
    render(<VehicleTollBreakdownPopover vendors={[vendors[0]]} kind="amount"
      triggerText="₹ 1015.00" triggerLabel="View MYSORE toll charge breakup"
      vehicleTypeLabel="Sedan" formatCurrencyINR={formatCurrencyINR} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View MYSORE toll charge breakup" }));
    const dialog = await screen.findByRole("dialog", { name: "Toll charge breakup" });
    expect(within(dialog).getByText("MYSORE · Sedan")).toBeInTheDocument();
    expect(within(dialog).getByText("A → B")).toBeInTheDocument();
    expect(within(dialog).getByText("B → C")).toBeInTheDocument();
    expect(within(dialog).getByTestId("toll-breakdown-total")).toHaveTextContent("₹ 1015.00");
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close toll charge breakup" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("label popup defaults to current vendor and switches without changing itinerary selection", async () => {
    const user = userEvent.setup();
    render(<div><button type="button">Outside</button><VehicleTollBreakdownPopover vendors={vendors} kind="label"
      triggerText="Toll charges" triggerLabel="View toll charge breakup" defaultIndex={1}
      vehicleTypeLabel="Sedan" formatCurrencyINR={formatCurrencyINR} /></div>);
    await user.click(screen.getByRole("button", { name: "View toll charge breakup" }));
    const dialog = await screen.findByRole("dialog", { name: "Toll charge breakup" });
    expect(within(dialog).getByTestId("toll-breakdown-total")).toHaveTextContent("₹ 0.00");
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Toll breakdown vendor" }), "0");
    expect(within(dialog).getByTestId("toll-breakdown-total")).toHaveTextContent("₹ 1015.00");
    await user.click(screen.getByRole("button", { name: "Outside" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("does not display incorrect legs when saved totals disagree", async () => {
    const user = userEvent.setup();
    render(<VehicleTollBreakdownPopover vendors={[{
      vendorName: "Test", tollCharges: 500, dayWisePricing: [
        { dayLabel: "Day 1", route: "A → B", tollCharges: 350, tollBreakupText: ["Wrong leg - ₹ 200.00"] },
      ],
    }]} kind="amount" triggerText="₹ 500.00" triggerLabel="Open"
      vehicleTypeLabel="Sedan" formatCurrencyINR={formatCurrencyINR} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: "Toll charge breakup" });
    expect(within(dialog).queryByText("Wrong leg")).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Detailed route split unavailable/)).toBeInTheDocument();
    expect(within(dialog).getByRole("status")).toHaveTextContent("Difference from quoted total: ₹ 150.00");
    expect(within(dialog).getByTestId("toll-breakdown-total")).toHaveTextContent("₹ 500.00");
  });
});
