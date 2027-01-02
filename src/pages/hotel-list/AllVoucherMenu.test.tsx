import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AllVoucherMenu } from "./AllVoucherMenu";
import { downloadAuthenticatedFile } from "@/services/itineraryPdf";

vi.mock("@/services/itineraryPdf", () => ({ downloadAuthenticatedFile: vi.fn().mockResolvedValue("voucher.pdf") }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

describe("All Voucher", () => {
  it("starts closed and downloads the selected brand for the current plan and hotel group", async () => {
    render(<AllVoucherMenu planId={123} groupType={2} guestDetailsValid={true} />);
    expect(screen.queryByText("Download Agent Voucher")).toBeNull();
    const button = screen.getByRole("button", { name: "All Voucher" });
    fireEvent.keyDown(button, { key: "Enter" });
    const option = await screen.findByRole("menuitem", { name: "Download Agent Voucher" });
    fireEvent.click(option);
    await waitFor(() => expect(downloadAuthenticatedFile).toHaveBeenCalledWith(
      "itineraries/123/provisional-all-voucher-pdf/2/agent", "agent-provisional-voucher-123.pdf",
    ));
  });

  it("does not open while the saved hotel state is pending", () => {
    render(<AllVoucherMenu planId={123} groupType={2} guestDetailsValid={true} disabled />);
    expect((screen.getByRole("button", { name: "All Voucher" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText("Download DVI Voucher")).toBeNull();
  });
});

it("blocks both voucher brands when guest details are missing", () => {
  vi.mocked(downloadAuthenticatedFile).mockClear();
  render(<AllVoucherMenu planId={123} groupType={2} guestDetailsValid={false} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "All Voucher" }), { key: "Enter" });
  expect(screen.queryByRole("menuitem")).toBeNull();
  expect(downloadAuthenticatedFile).not.toHaveBeenCalled();
});

it("downloads DVI only when guest details are complete and saved", async () => {
  const view = render(<AllVoucherMenu planId={123} groupType={2} guestDetailsValid={true} disabled />);
  expect(screen.getByRole("button", { name: "All Voucher" })).toBeDisabled();
  view.rerender(<AllVoucherMenu planId={123} groupType={2} guestDetailsValid={true} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "All Voucher" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Download DVI Voucher" }));
  await waitFor(() => expect(downloadAuthenticatedFile).toHaveBeenCalledWith("itineraries/123/provisional-all-voucher-pdf/2/dvi", "dvi-provisional-voucher-123.pdf"));
});
