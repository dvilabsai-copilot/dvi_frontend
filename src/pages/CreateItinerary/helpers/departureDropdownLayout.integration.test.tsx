// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AutoSuggestSelect } from "@/components/AutoSuggestSelect";
describe("opt-in complete Departure dropdown layout", () => {
  it("shows separate count and full first item without restricting the list", () => {
    render(<AutoSuggestSelect mode="single" value="" onChange={vi.fn()} completeDepartureDropdown
      placeholder="Choose Location" options={[
        { value: "Cochin International Airport", label: "Cochin International Airport" },
        { value: "Chennai International Airport", label: "Chennai International Airport" },
        { value: "Munnar", label: "Munnar" },
      ]} />);
    fireEvent.click(screen.getByRole("button", { name: /Choose Location/i }));
    expect(screen.getByText("Available locations")).toBeTruthy();
    expect(screen.getByText("3 locations")).toBeTruthy();
    expect(screen.getByText("Cochin International Airport")).toBeTruthy();
    expect(screen.getByText("Munnar")).toBeTruthy();
  });
});
