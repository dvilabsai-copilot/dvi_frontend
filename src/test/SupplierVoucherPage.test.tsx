import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as apiClient from "@/lib/api";
import SupplierVoucherPage from "../pages/SupplierVoucherPage";

const openVoucher = (hash = "#token=fixture.token") => render(
  <MemoryRouter initialEntries={[{ pathname: "/supplier-voucher", hash }]}>
    <SupplierVoucherPage />
  </MemoryRouter>,
);

describe("Supplier voucher page", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens a confirmed provider voucher without offering confirmation", async () => {
    const api = vi.spyOn(apiClient, "api").mockResolvedValue({
      kind: "hotel", reference: "FIX-42", supplierName: "Provider Hotel", status: "confirmed", canConfirm: false,
    });
    openVoucher();
    expect(await screen.findByRole("heading", { name: "Provider Hotel" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Confirm Book" })).toBeNull();
    expect(api).toHaveBeenCalledExactlyOnceWith("/supplier-vouchers/open", expect.objectContaining({
      method: "POST", auth: false, body: { token: "fixture.token" },
    }));
  });

  it("shows the email's branding and booking details on a confirmed Hotel Stays voucher", async () => {
    vi.spyOn(apiClient, "api").mockResolvedValue({
      kind: "hotel", reference: "FIX-42", supplierName: "Fixture Hotel", status: "confirmed", canConfirm: false,
      stays: [{ checkIn: "2027-02-02", checkOut: "2027-02-03", roomCount: 1 }],
      rooms: [{ category: "Deluxe Room", quantity: 1, rate: 3359.65 }],
      hotelVoucher: {
        siteTitle: "DVi Holidays", logoUrl: "https://vouchers.example/uploads/logo/logo.png",
        greeting: "Dear Mr/Ms Reservations & Sales", welcome: "Greetings from DVi Holidays!",
        introduction: "Thank you for your support. Please review the stay details below.",
        guestName: "Mr. Sample Guest", hotelAddress: "12 Tea Hill Road\nMunnar, Kerala 685612",
        travelExpert: { name: "Assigned Expert", phone: "9876543210", email: "expert@example.com" },
      },
    });
    openVoucher();
    expect(await screen.findByRole("heading", { name: "Hotel Voucher - Confirmed" })).toBeVisible();
    expect(screen.getByRole("img", { name: "DVi Holidays logo" })).toHaveAttribute("src", "https://vouchers.example/uploads/logo/logo.png");
    expect(screen.getByText("Dear Mr/Ms Reservations & Sales")).toBeVisible();
    expect(screen.getByText("Mr. Sample Guest")).toBeVisible();
    expect(screen.getByText("12 Tea Hill Road Munnar, Kerala 685612")).toBeVisible();
    expect(screen.getByText("Assigned Expert - 9876543210")).toBeVisible();
    expect(screen.getByText("expert@example.com")).toBeVisible();
    expect(screen.getByText(/Deluxe Room.*3,359\.65/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Confirm Book" })).toBeNull();
  });

  it.each(["hotel", "vehicle"] as const)("offers pending %s confirmation through the signed endpoint", async (kind) => {
    const api = vi.spyOn(apiClient, "api").mockResolvedValueOnce({
      kind, reference: "FIX-42", supplierName: "Fixture supplier", status: "pending", canConfirm: true,
      ...(kind === "hotel" ? { hotelVoucher: {
        siteTitle: "DVi Holidays", greeting: "Dear Reservations Team,", welcome: "Greetings from DVi Holidays!",
        introduction: "Please review and confirm the reservation.", guestName: "", travelExpert: {},
      } } : {}),
    }).mockResolvedValueOnce({ confirmed: true });
    const user = userEvent.setup();
    openVoucher();
    const confirm = await screen.findByRole("button", { name: "Confirm Book" });
    expect(api).toHaveBeenCalledTimes(1);
    await user.type(screen.getByLabelText("Reservation number"), "TEST-42");
    await user.type(screen.getByLabelText("Confirmed by"), "Supplier Desk");
    await user.type(screen.getByLabelText("Phone"), "9876543210");
    if (kind === "hotel") await user.type(screen.getByLabelText("Hotel email"), "hotel@example.com");
    await user.click(confirm);
    expect(await screen.findByText("Your confirmation was saved.")).toBeVisible();
    expect(api).toHaveBeenLastCalledWith("/supplier-vouchers/confirm", expect.objectContaining({
      method: "POST", auth: false, body: {
        token: "fixture.token", confirmedBy: "Supplier Desk", phone: "9876543210", reservationNo: "TEST-42",
        ...(kind === "hotel" ? { email: "hotel@example.com", remarks: "" } : {}),
      },
    }));
    expect(confirm).not.toBeInTheDocument();
  });

  it("shows an unavailable link without exposing a confirmation action", async () => {
    vi.spyOn(apiClient, "api").mockRejectedValue(new Error("Expired"));
    openVoucher();
    expect(await screen.findByRole("alert")).toHaveTextContent("This voucher link is unavailable.");
    expect(screen.queryByRole("button", { name: "Confirm Book" })).toBeNull();
  });
});
