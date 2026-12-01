import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEGACY_PERMISSION_ROLES, USER_ROLES } from "@/constants/systemRoles";
import { ItineraryService } from "@/services/itinerary";
import { HotelList } from "../HotelList";
import type { ItineraryHotelRow } from "../itinerary-details/itinerary-details.types";
import { getOfflineBookingStays, getPersistedOfflineBookingStays, offlineBookingKey, offlineHotelBookingApi, retainExistingBookingRanges, offlineRoomMealPlan, type SavedOfflineBooking } from "./offlineHotelBooking";
import { OfflineHotelBookingDialog, calculateOfflineRoomRowTotal, hasOnlySupplementPriceEdits } from "./OfflineHotelBookingDialog";

function stay(overrides: Partial<ItineraryHotelRow> = {}): ItineraryHotelRow {
  return {
    groupType: 1, itineraryRouteId: 10, day: "Day 1", date: "2027-01-10", destination: "Munnar",
    hotelId: 123, hotelName: "Tea Castle", hotelCode: "123", category: 3, provider: "offline",
    roomType: "Executive Room", mealPlan: "MAP", totalHotelCost: 6800, totalHotelTaxAmount: 0,
    isSelected: true, selectionId: 1,
    ...overrides,
  };
}

const hotels = [
  stay(),
  stay({ itineraryRouteId: 11, day: "Day 2", date: "2027-01-11", selectionId: 2 }),
  stay({ itineraryRouteId: 12, day: "Day 3", date: "2027-01-12", hotelId: 0, hotelCode: "VSR_52", provider: "tbo", hotelName: "Cloud Valley", selectionId: 3 }),
  stay({ groupType: 2, hotelId: 222, hotelCode: "222", hotelName: "Lake Lodge", selectionId: 4 }),
];
const tabs = [1, 2, 3].map((groupType) => ({ groupType, label: `Recommended #${groupType}`, totalAmount: 6800 }));

function setRole(role: number) {
  localStorage.setItem("accessToken", `fixture.${btoa(JSON.stringify({ role, staffId: 50 }))}.test`);
}

function renderHotelList(bottomOfflineBookingTriggerContainer?: HTMLSpanElement, readOnly = false) {
  return render(<HotelList hotels={hotels} restrictedHotels={[]} hotelTabs={tabs} hotelRatesVisible quoteId="TEST-BOOKING" planId={42}
    bottomOfflineBookingTriggerContainer={bottomOfflineBookingTriggerContainer} readOnly={readOnly} />);
}

const bookingButton = () => screen.getByRole("button", { name: "Offline Booking" });
const waitForBookingToClose = () => waitFor(() =>
  expect(screen.queryByRole("dialog", { name: "Hotel Stays" })).not.toBeInTheDocument());

const hotelRow = (scope: ReturnType<typeof within>, name: string) => {
  const button = scope.getByRole("button", { name: new RegExp(name) });
  const row = button.closest("tbody");
  if (!row) throw new Error("Hotel row not found: " + name);
  const controls = within(row);
  const toggle = controls.getByRole("button", { name: "Hotel Contact" });
  if (toggle.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
  return controls;
};
const activeContacts = (scope: ReturnType<typeof within>) => {
  const table: HTMLElement = scope.getByRole("table", { name: "Hotel stays" });
  const active = table.querySelector<HTMLElement>('tbody[data-active="true"]') ??
    table.closest("section")?.querySelector<HTMLElement>('[data-active-contact-fallback="true"]');
  if (!active) throw new Error("Active hotel contact fields not found");
  const controls = within(active);
  const toggle = controls.queryByRole("button", { name: "Hotel Contact" });
  if (toggle?.getAttribute("aria-expanded") === "false") fireEvent.click(toggle);
  return controls;
};

describe("Offline Booking from the Hotel List", () => {
  // DVI SCRUM-466 fresh offline booking stays
  it("loads both saved nights on first opening and passes the full stay to voucher preview", async () => {
    const user = userEvent.setup();
    const first = stay({ provider: "tbo", hotelId: 0, hotelCode: "1089692", providerHotelCode: "1089692", roomType: "Executive Room", mealPlan: "CP", baseHotelCost: 1978.26, totalHotelCost: 1978.26 });
    const routes = ["2027-01-10", "2027-01-11"].map((routeDate, i) => ({
      routeId: 10 + i, routeDate, selectionStatus: "SELECTED" as const,
      selected: { provider: "tbo", canonicalHotelId: null, providerHotelCode: "1089692", hotelCode: "1089692",
        hotelName: "Tea Castle", roomType: "Executive Room", mealPlan: "CP", roomCount: 1,
        selectionKey: null, rateOptionId: null, supplierBookingCode: null, selectedPriceSnapshot: null,
        roomRate: 1978.26, pricePerNight: 1978.26, totalPrice: 1978.26,
        authoritativeParentRouteId: 10, authoritativeRouteIds: [10, 11],
        authoritativeCheckInDate: "2027-01-10", authoritativeCheckOutDate: "2027-01-12" },
    }));
    const fresh = { planId: 42, hotels: [first, stay({ groupType: 2, hotelId: 222, hotelName: "Other group" })], hotelTabs: tabs, hotelRatesVisible: true,
      hotelSelectionState: [{ groupType: 1, label: "Recommended #1", totalAmount: 3956.52, selectionStatus: "SELECTED" as const, routes }] };
    const expected = getPersistedOfflineBookingStays(fresh, 1, 1);
    expect(expected).toHaveLength(1);
    expect(expected[0]).toMatchObject({ checkIn: "2027-01-10", checkOut: "2027-01-12" });
    expect(() => getPersistedOfflineBookingStays({ ...fresh, hotelSelectionState: [{ ...fresh.hotelSelectionState[0], routes: routes.slice(0, 1) }] }, 1, 1)).toThrow(/complete saved hotel stay/);
    let resolveFresh!: (data: typeof fresh) => void;
    const load = vi.fn(() => new Promise<typeof fresh>(resolve => { resolveFresh = resolve; }));
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({ subject: "Voucher", html: "<p>Two nights</p>" });
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={[first]} roomCount={1} groupChanging={false} loadFreshHotelDetails={load} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    expect(dialog.getByText("Loading latest saved hotel stays…")).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Preview Voucher" })).toBeNull();
    resolveFresh(fresh);
    await user.click(await dialog.findByRole("button", { name: /Tea Castle/ }));
    expect(dialog.getByRole("region", { name: "Room category details" })).toBeVisible();
    expect(dialog.getByLabelText("No. of nights")).toHaveTextContent("2");
    expect(dialog.getByLabelText("Total for room category 1")).toHaveTextContent("₹3,956.52");
    await user.click(dialog.getByRole("button", { name: "Preview Voucher" }));
    await waitFor(() => expect(preview).toHaveBeenCalledWith(42, 1, "hotel-voucher", expect.objectContaining({ checkIn: "2027-01-10", checkOut: "2027-01-12" }), expect.any(Object)));
    expect(load).toHaveBeenCalledTimes(1);
  }, 15000);

  it("does not use stale rows when loading persisted stays fails, and retries without a page refresh", async () => {
    const user = userEvent.setup();
    const first = stay();
    const fresh = { planId: 42, hotels: [first], hotelTabs: tabs, hotelRatesVisible: true };
    const load = vi.fn<() => Promise<typeof fresh>>().mockRejectedValueOnce(new Error("Saved hotel data unavailable")).mockResolvedValueOnce(fresh);
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={[first]} roomCount={1} groupChanging={false} loadFreshHotelDetails={load} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Saved hotel data unavailable");
    expect(dialog.queryByRole("button", { name: /Tea Castle/ })).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Retry" }));
    expect(await dialog.findByRole("button", { name: /Tea Castle/ })).toBeVisible();
    expect(load).toHaveBeenCalledTimes(2);
  });

  // DVI SCRUM-466 child-with-bed supplement mapping
  it("shows bundled child-with-bed occupancy in every voucher night without a duplicate charge", async () => {
    const user = userEvent.setup();
    const first = stay({ provider: "tbo", hotelId: 0, hotelCode: "1089692", providerHotelCode: "1089692", roomType: "Suite Room", mealPlan: "CP", baseHotelCost: 3316.94, totalHotelCost: 3316.94 });
    const dates = ["2027-01-10", "2027-01-11", "2027-01-12"];
    const rates = [3316.94, 3316.93, 3316.93];
    const routes = dates.map((routeDate, i) => ({ routeId: 10+i, routeDate, selectionStatus: "SELECTED" as const,
      selected: { provider: "tbo", canonicalHotelId: null, providerHotelCode: "1089692", hotelCode: "1089692", hotelName: "Tea Castle", roomType: "Suite Room", mealPlan: "CP", roomCount: 1,
        selectionKey: null, rateOptionId: null, supplierBookingCode: null, selectedPriceSnapshot: { extraBedCount: 0, childWithBedCount: 0, childWithBedRate: 0 },
        roomRate: rates[i], pricePerNight: rates[i], totalPrice: rates[i], authoritativeParentRouteId: 10, authoritativeRouteIds: [10,11,12], authoritativeCheckInDate: dates[0], authoritativeCheckOutDate: "2027-01-13" } }));
    const fresh = { planId: 42, hotels: [first], hotelTabs: tabs, hotelRatesVisible: true,
      hotelSelectionState: [{ groupType: 1, label: "Recommended #1", totalAmount: 9950.80, selectionStatus: "SELECTED" as const, routes }] };
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({ subject: "Voucher", html: "<p>Three nights</p>" });
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={[first]} roomCount={1} groupChanging={false} occupancy={{ childWithBedCount: 1 }} loadFreshHotelDetails={async () => fresh} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await dialog.findByRole("button", { name: /Tea Castle/ }));
    expect(dialog.getByLabelText("No. of nights")).toHaveTextContent("3");
    expect(dialog.getByLabelText("Extra bed qty")).toHaveValue(1);
    expect(dialog.getByLabelText("Total for room category 1")).toHaveTextContent("₹9,950.80");
    await user.click(dialog.getByRole("button", { name: "Preview Voucher" }));
    await waitFor(() => expect(preview).toHaveBeenCalledWith(42, 1, "hotel-voucher", expect.objectContaining({ checkOut: "2027-01-13" }), expect.objectContaining({ rooms: dates.map((nightDate,i) => expect.objectContaining({nightDate, rate: rates[i], extraBeds: 1, extraBedRate: 0})) })));
  });
  it("combines recorded adult and child bed charges and keeps no-bed children separate", () => {
    const row = { ...stay({baseHotelCost: 1000}), roomRate: 1000, extraBedCount: 1, extraBedRate: 400, childWithBedCount: 1, childWithBedRate: 200, childWithoutBedCount: 1, childWithoutBedRate: 100 };
    const [result] = getOfflineBookingStays([row], 1);
    expect(result.defaults.rooms[0]).toMatchObject({ rate: 1000, extraBeds: 2, extraBedRate: 300, childrenWithoutBed: 1, childWithoutBedRate: 100 });
    const mixedRateRow = { ...row, childWithBedRate: 200.01 };
    expect(() => getOfflineBookingStays([mixedRateRow], 1)).toThrow(/cannot be combined exactly/);
  });
  // DVI SCRUM-466 recorded bed rate parity
  it("preserves the recorded Clouds Valley child bed charge in a two-night stay and voucher request", async () => {
    const user = userEvent.setup();
    const first = { ...stay({ hotelName: "CLOUDS VALLEY", roomType: "Deluxe", mealPlan: "CP", totalHotelCost: 4547.50 }),
      roomRate: 3500, childWithBedCount: 1, childWithBedRate: 750, totalChildWithBedCost: 750, extraBedCount: 0, extraBedRate: 0 };
    const second = { ...first, itineraryRouteId: 11, date: "2027-01-11", selectionId: 2 };
    const [result] = getOfflineBookingStays([first, second], 1);
    expect(result.checkOut).toBe("2027-01-12");
    expect(result.defaults.rooms).toHaveLength(1);
    expect(result.defaults.rooms[0]).toMatchObject({ rate: 3500, extraBeds: 1, extraBedRate: 750 });
    const fresh = { planId: 42, hotels: [first, second], hotelTabs: tabs, hotelRatesVisible: true };
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({ subject: "Voucher", html: "<p>Voucher</p>" });
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={[first]} roomCount={1} groupChanging={false} loadFreshHotelDetails={async () => fresh} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await dialog.findByRole("button", { name: /CLOUDS VALLEY/ }));
    expect(dialog.getByLabelText("Extra bed qty")).toHaveValue(1);
    expect(dialog.getByLabelText("Extra bed price")).toHaveValue(750);
    expect(dialog.getByLabelText("Total for room category 1")).toHaveTextContent("₹8,500.00");
    await user.click(dialog.getByRole("button", { name: "Preview Voucher" }));
    await waitFor(() => expect(preview).toHaveBeenCalledWith(42, 1, "hotel-voucher", expect.objectContaining({ checkOut: "2027-01-12" }), expect.objectContaining({ rooms: [expect.objectContaining({ rate: 3500, extraBeds: 1, extraBedRate: 750 })] })));
  }, 15000);
  it("reads a missing supplement rate from the same saved snapshot without overriding an explicit zero", () => {
    const row = { ...stay({baseHotelCost: 3500}), roomRate: 3500, childWithBedCount: 1,
      selectedPriceSnapshot: { childWithBedCount: 1, childWithBedRate: 750 } };
    expect(getOfflineBookingStays([row], 1)[0].defaults.rooms[0]).toMatchObject({ extraBeds: 1, extraBedRate: 750 });
    const explicitZero = { ...row, childWithBedRate: 0 };
    expect(getOfflineBookingStays([explicitZero], 1)[0].defaults.rooms[0]).toMatchObject({ extraBeds: 1, extraBedRate: 0 });
  });
  // DVI SCRUM-466 manual supplement price persistence
  it("automatically persists manually entered bed rates, previews them and reloads them after a remount", async () => {
    const user = userEvent.setup();
    const row = { ...stay({ hotelName: "THE ARBOUR RESORT", roomType: "Club room A/C", mealPlan: "CP", checkOutDate: "2027-01-12" }),
      roomRate: 6550, extraBedCount: 1, extraBedRate: 0, childWithoutBedCount: 0, childWithoutBedRate: 0 };
    const second = { ...row, itineraryRouteId: 11, date: "2027-01-11", selectionId: 2 };
    const rows = [row, second];
    let stored: SavedOfflineBooking[] = [];
    vi.spyOn(offlineHotelBookingApi, "list").mockImplementation(async () => stored);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => {
      const result = { ...booking, version: booking.version + 1 };
      stored = [result];
      return result;
    });
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({ subject: "Voucher", html: "<p>Voucher</p>" });
    const view = () => <OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />;
    const first = render(view());
    await user.click(bookingButton());
    let dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await dialog.findByRole("button", { name: /THE ARBOUR RESORT/ }));
    fireEvent.change(dialog.getByLabelText("Extra bed price"), { target: { value: "500" } });
    fireEvent.change(dialog.getByLabelText("Child no bed price"), { target: { value: "500" } });
    expect(dialog.getByLabelText("Total for room category 1")).toHaveTextContent("₹14,100.00");
    fireEvent.click(dialog.getByRole("button", { name: "Preview Voucher" }));
    const voucher = await screen.findByRole("dialog", { name: "Preview Voucher" });
    expect(await within(voucher).findByTitle("Hotel voucher email")).toBeVisible();
    expect(preview).toHaveBeenLastCalledWith(42, 1, "hotel-voucher", expect.any(Object), expect.objectContaining({
      status: "pending", rooms: expect.arrayContaining([expect.objectContaining({ extraBeds: 1, extraBedRate: 500, childrenWithoutBed: 0, childWithoutBedRate: 500 })]) }));
    await user.click(within(voucher).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1), { timeout: 4000 });
    await waitFor(() => expect(dialog.getByRole("button", { name: "Submit" })).toBeEnabled());
    expect(stored[0].details.rooms[0]).toMatchObject({ extraBedRate: 500, childWithoutBedRate: 500 });
    first.unmount();
    render(view());
    await user.click(bookingButton());
    dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await dialog.findByRole("button", { name: /THE ARBOUR RESORT/ }));
    expect(dialog.getByLabelText("Extra bed price")).toHaveValue(500);
    expect(dialog.getByLabelText("Child no bed price")).toHaveValue(500);
    expect(dialog.getByLabelText("Total for room category 1")).toHaveTextContent("₹14,100.00");
    expect(save).toHaveBeenCalledTimes(1);
    await user.click(dialog.getByRole("button", { name: "Preview Voucher" }));
    await waitFor(() => expect(preview).toHaveBeenCalledTimes(2));
    expect(preview.mock.calls[1][4].rooms[0]).toMatchObject({ extraBedRate: 500 });
  }, 15000);

  it("only auto-saves valid price-only edits and leaves status, occupancy and other edits for Save", () => {
    const base = getOfflineBookingStays([stay()], 1)[0].defaults;
    const priced = { ...base, rooms: base.rooms.map(room => ({ ...room, extraBedRate: 500 })) };
    expect(hasOnlySupplementPriceEdits(base, priced)).toBe(true);
    expect(hasOnlySupplementPriceEdits(base, base)).toBe(false);
    expect(hasOnlySupplementPriceEdits(base, { ...priced, status: "cancelled" })).toBe(false);
    expect(hasOnlySupplementPriceEdits(base, { ...priced, confirmedBy: "Changed contact" })).toBe(false);
    expect(hasOnlySupplementPriceEdits(base, { ...priced, rooms: priced.rooms.map(room => ({ ...room, extraBeds: 2 })) })).toBe(false);
    for (const rate of [NaN, -1, 0.001, Infinity]) {
      expect(hasOnlySupplementPriceEdits(base, { ...base, rooms: base.rooms.map(room => ({ ...room, extraBedRate: rate })) })).toBe(false);
    }
  });

  // DVI SCRUM-466 stable hotel search
  it("filters hotel rows without revealing a different editor or saving when Enter is pressed", async () => {
    const user = userEvent.setup();
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => ({ ...booking, version: booking.version + 1 }));
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={hotels.filter(hotel => hotel.groupType === 1)} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const tea = await dialog.findByRole("button", { name: /Tea Castle/ });
    await user.click(tea);
    const form = within(dialog.getByRole("form", { name: "Booking details for Tea Castle" }));
    fireEvent.change(form.getByLabelText("Rate per night"), { target: { value: "4321" } });
    const search = dialog.getByRole("searchbox", { name: "Search hotel" });
    await user.type(search, "Cloud Valley{Enter}");
    expect(search).toHaveFocus();
    expect(search).toHaveValue("Cloud Valley");
    expect(dialog.queryByRole("button", { name: /Tea Castle/ })).toBeNull();
    expect(dialog.getByRole("button", { name: /Cloud Valley/ })).toBeVisible();
    expect(dialog.queryByRole("region", { name: "Room category details" })).toBeNull();
    expect(dialog.getByRole("button", { name: /^Save$/ })).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
    await user.clear(search);
    expect(dialog.getByLabelText("Rate per night")).toHaveValue(4321);
    expect(dialog.getByRole("button", { name: /^Save$/ })).toBeEnabled();
    await user.type(search, "no-match-hotel{Enter}");
    expect(dialog.getByText("No stays match your filters.")).toBeVisible();
    expect(dialog.queryByRole("region", { name: "Room category details" })).toBeNull();
    expect(save).not.toHaveBeenCalled();
    await user.clear(search);
    await user.click(dialog.getByRole("button", { name: /Cloud Valley/ }));
    expect(dialog.getByRole("form", { name: "Booking details for Cloud Valley" })).toBeVisible();
  }, 15000);

  beforeEach(() => {
    vi.spyOn(ItineraryService, "getDetails").mockResolvedValue({});
    vi.spyOn(offlineHotelBookingApi, "leadGuest").mockResolvedValue({ name: "", salutation: "" });
    vi.spyOn(offlineHotelBookingApi, "roomCategories").mockResolvedValue(["Deluxe Double Room"]);
    vi.spyOn(offlineHotelBookingApi, "defaults").mockResolvedValue({
      confirmedBy: "Assigned Travel Expert",
      contacts: {
        "offline:123": { emails: ["reservations@tea-castle.example"], phone: "9876543100" },
        "tbo:vsr_52": { emails: ["booking@cloud-valley.example"], phone: "9876543200" },
      },
    });
  });

  it("saves one lead guest for the itinerary and restores it when Hotel Stays reopens", async () => {
    const user = userEvent.setup();
    const rows = hotels.filter((hotel) => hotel.groupType === 1);
    const stays = getOfflineBookingStays(rows, 1);
    const bookings = stays.map((entry) => ({
      ...entry, version: 1, details: { ...entry.defaults, emails: ["hotel@example.test"] },
    }));
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue(bookings);
    let savedGuest = { name: "", salutation: "" };
    vi.mocked(offlineHotelBookingApi.leadGuest).mockImplementation(async () => savedGuest);
    const saveGuest = vi.spyOn(offlineHotelBookingApi, "saveLeadGuest")
      .mockRejectedValueOnce(new Error("Guest details could not be saved."))
      .mockImplementation(async (_, guest) => { savedGuest = guest; return guest; });
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({
      subject: "Voucher (Test Guest)", html: "<p>Guest Name: Dr. Test Guest</p>",
    });
    const send = vi.spyOn(offlineHotelBookingApi, "sendVouchers").mockResolvedValue({
      results: bookings.map((entry) => ({ key: offlineBookingKey(entry), status: "sent" })),
    });
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const form = await dialog.findByRole("form", { name: "Itinerary lead guest" });
    await dialog.findByRole("button", { name: /Tea Castle/ });
    const previewControl = hotelRow(dialog, "Tea Castle").getByRole("button", { name: "Preview Voucher" });
    expect(form.compareDocumentPosition(previewControl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const name = within(form).getByRole("textbox", { name: "Lead Guest Name" });
    const title = within(form).getByRole("combobox", { name: "Salutation" });
    expect(within(form).queryByRole("button", { name: "Save Lead Guest" })).not.toBeInTheDocument();
    await waitFor(() => expect(name).toBeEnabled());
    expect(saveGuest).not.toHaveBeenCalled();
    await user.selectOptions(title, "Dr");
    expect(saveGuest).not.toHaveBeenCalled();
    await user.type(name, "  Test Guest  ");
    const previewButton = previewControl;
    expect(previewButton).toBeDisabled();
    expect(await within(form).findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent("Guest details could not be saved.");
    expect(name).toHaveValue("  Test Guest  ");
    expect(previewButton).toBeDisabled();
    expect(saveGuest).toHaveBeenCalledTimes(1);
    await user.click(within(form).getByRole("button", { name: "Retry" }));
    expect(await within(form).findByText("✓ Saved", {}, { timeout: 3000 })).toHaveClass("sr-only");
    expect(saveGuest).toHaveBeenLastCalledWith(42, { name: "Test Guest", salutation: "Dr" });

    await user.click(previewButton);
    const voucher = within(await screen.findByRole("dialog", { name: "Preview Voucher" }));
    expect(await voucher.findByTitle("Hotel voucher email")).toHaveAttribute("srcdoc", "<p>Guest Name: Dr. Test Guest</p>");
    expect(preview).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    await user.click(dialog.getByRole("button", { name: "Send to All Hotels" }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(42, 1, "hotel-voucher", expect.any(Array)));
    expect(send.mock.calls[0][3]).toHaveLength(2);
    expect(saveGuest).toHaveBeenCalledTimes(2);

    await user.click(await dialog.findByRole("button", { name: /^Close$/ }));
    await waitForBookingToClose();
    await user.click(bookingButton());
    const reopened = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await waitFor(() => expect(reopened.getByRole("textbox", { name: "Lead Guest Name" })).toHaveValue("Test Guest"));
    expect(reopened.getByRole("combobox", { name: "Salutation" })).toHaveValue("Dr");
  }, 15000);

  it("auto-saves a newer guest edit after the in-flight request without overwriting it", async () => {
    const user = userEvent.setup();
    const rows = hotels.filter(hotel => hotel.groupType === 1);
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    vi.mocked(offlineHotelBookingApi.leadGuest).mockResolvedValue({ name: "Existing Guest", salutation: "Dr" });
    let finishFirst!: (guest: { name: string; salutation: string }) => void;
    const saveGuest = vi.spyOn(offlineHotelBookingApi, "saveLeadGuest")
      .mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
      .mockImplementation(async (_, guest) => guest);
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const form = within(await dialog.findByRole("form", { name: "Itinerary lead guest" }));
    const name = form.getByRole("textbox", { name: "Lead Guest Name" });
    await waitFor(() => expect(name).toHaveValue("Existing Guest"));
    expect(saveGuest).not.toHaveBeenCalled();
    fireEvent.change(name, { target: { value: "First Guest" } });
    await waitFor(() => expect(saveGuest).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(name).toBeEnabled();
    fireEvent.change(name, { target: { value: "Final Guest" } });
    finishFirst({ name: "First Guest", salutation: "Dr" });
    await waitFor(() => expect(saveGuest).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(saveGuest).toHaveBeenLastCalledWith(42, { name: "Final Guest", salutation: "Dr" });
    expect(await form.findByText("✓ Saved", {}, { timeout: 3000 })).toHaveClass("sr-only");
    expect(name).toHaveValue("Final Guest");
  }, 15000);

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem("accessToken");
  });

  it.each([
    [USER_ROLES.TRAVEL_EXPERT, 1, 1],
    [USER_ROLES.ADMIN, 1, 0],
    [USER_ROLES.ACCOUNTS, 0, 0],
    [USER_ROLES.AGENT, 0, 0],
    [USER_ROLES.STAFF, 0, 0],
  ])("gates the second Offline Booking trigger by actual role %i", (role, topCount, bottomCount) => {
    setRole(role);
    const slot = document.createElement("span");
    document.body.appendChild(slot);
    const view = renderHotelList(slot);
    try {
      expect(within(view.container).queryAllByRole("button", { name: "Offline Booking" })).toHaveLength(topCount);
      expect(within(slot).queryAllByRole("button", { name: "Offline Booking" })).toHaveLength(bottomCount);
    } finally {
      view.unmount();
      slot.remove();
    }
  });

  it("recognizes the existing legacy Travel Expert staff account", () => {
    localStorage.setItem("accessToken", `fixture.${btoa(JSON.stringify({ role: USER_ROLES.STAFF, permissionRoleId: LEGACY_PERMISSION_ROLES.TRAVEL_EXPERT, staffId: 50 }))}.test`);
    const slot = document.createElement("span");
    document.body.appendChild(slot);
    const view = renderHotelList(slot);
    try {
      expect(within(slot).getByRole("button", { name: "Offline Booking" })).toBeInTheDocument();
    } finally {
      view.unmount();
      slot.remove();
    }
  });

  it("does not expose the duplicate in read-only mode", () => {
    setRole(USER_ROLES.TRAVEL_EXPERT);
    const slot = document.createElement("span");
    document.body.appendChild(slot);
    const view = renderHotelList(slot, true);
    try {
      expect(screen.queryByRole("button", { name: "Offline Booking" })).toBeNull();
    } finally {
      view.unmount();
      slot.remove();
    }
  });

  it("opens the same Hotel Stays workflow from either trigger and uses the active recommendation", async () => {
    setRole(USER_ROLES.TRAVEL_EXPERT);
    const user = userEvent.setup();
    const list = vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const save = vi.spyOn(offlineHotelBookingApi, "save");
    const slot = document.createElement("span");
    document.body.appendChild(slot);
    const view = renderHotelList(slot);
    try {
      const bottomButton = within(slot).getByRole("button", { name: "Offline Booking" });
      const topButton = within(view.container).getByRole("button", { name: "Offline Booking" });
      await user.click(bottomButton);
      let dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
      expect(await dialog.findByRole("button", { name: /Tea Castle/ })).toBeVisible();
      const staysTable = dialog.getByRole("table", { name: "Hotel stays" });
      expect(within(staysTable).getByRole("columnheader", { name: "Check In" })).toBeVisible();
      expect(within(staysTable).getByRole("columnheader", { name: "Hotel Name" })).toBeVisible();
      hotelRow(dialog, "Tea Castle");
      hotelRow(dialog, "Cloud Valley");
      expect(within(staysTable).getAllByLabelText("Confirmed by")).toHaveLength(2);
      expect(within(staysTable).getAllByLabelText("Email ID")).toHaveLength(2);
      expect(within(staysTable).getAllByRole("combobox", { name: "Status" })).toHaveLength(2);
      expect(activeContacts(dialog).queryByLabelText("Mobile number")).not.toBeInTheDocument();
      expect(dialog.queryByText(/^Editing:/)).not.toBeInTheDocument();
      hotelRow(dialog, "Tea Castle");
      hotelRow(dialog, "Cloud Valley");
      expect(within(staysTable).getAllByRole("button", { name: "Edit hotel contact" })).toHaveLength(2);
      // DVI Hotel Stays inline contact icons V1
      expect(within(staysTable).getAllByRole("button", { name: "Add Email ID" })).toHaveLength(2);
      for (const hotel of ["Tea Castle", "Cloud Valley"]) {
        const row = hotelRow(dialog, hotel);
        const email = row.getByLabelText("Email ID");
        const add = row.getByRole("button", { name: "Add Email ID" });
        const phone = row.getByRole("button", { name: "Edit hotel contact" });
        expect(email.closest("td")).toContainElement(add);
        expect(add.parentElement).toContainElement(phone);
        expect(add.parentElement?.parentElement).toContainElement(email);
        expect(add.textContent?.trim()).toBe("");
      }
      const dateCells = hotelRow(dialog, "Tea Castle").getAllByRole("cell");
      expect(dateCells[1]).toHaveTextContent(/^10 Jan 27$/);
      expect(dateCells[2]).toHaveTextContent(/^12 Jan 27$/);
      expect(within(staysTable).getByRole("checkbox", { name: "Select all hotels for email" })).toBeInTheDocument();
      expect(screen.getAllByRole("dialog", { name: "Hotel Stays" })).toHaveLength(1);
      expect(list).toHaveBeenLastCalledWith(42, 1, expect.any(AbortSignal));
      await user.click(dialog.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Hotel Stays" })).not.toBeInTheDocument());
      await waitFor(() => expect(bottomButton).toHaveFocus());
      await user.click(topButton);
      dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
      expect(await dialog.findByRole("button", { name: /Tea Castle/ })).toBeVisible();
      await user.click(dialog.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Hotel Stays" })).not.toBeInTheDocument());
      const secondGroup = screen.getByRole("tab", { name: /Recommended #2/ });
      await user.click(secondGroup);
      await waitFor(() => expect(secondGroup).toHaveAttribute("aria-selected", "true"));
      await user.click(within(slot).getByRole("button", { name: "Offline Booking" }));
      dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
      expect(await dialog.findByRole("button", { name: /Lake Lodge/ })).toBeVisible();
      expect(list).toHaveBeenLastCalledWith(42, 2, expect.any(AbortSignal));
      expect(save).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      slot.remove();
    }
  }, 15000);

  it("keeps consecutive offline nights with different prices on one voucher", () => {
    const dates = ["2026-12-31", "2027-01-01", "2027-01-02"];
    const rates = [5400, 4900, 4900];
    const rows = dates.map((date, index) => ({
      ...stay({
        itineraryRouteId: 10 + index,
        date,
        destination: "Hampi",
        hotelId: 405,
        hotelName: "Kishkinda Heritage Resort",
        roomType: "COTTAGE",
        noOfRooms: 5,
        providerDisplayName: "VSR",
        // A pre-existing checkout can still be on the local row just after the selection.
        checkOutDate: "2027-01-03",
        selectedPriceSnapshot: { pricingScope: "ROUTE_NIGHT" },
      }),
      roomRate: rates[index],
    }));

    const stays = getOfflineBookingStays(rows, 5);
    expect(stays).toHaveLength(1);
    expect(stays[0]).toMatchObject({
      checkIn: dates[0], checkOut: "2027-01-03", coveredRouteIds: [10, 11, 12], providerLabel: "Offline",
      defaults: { rooms: dates.map((nightDate, index) => ({
        nightDate, category: "COTTAGE", quantity: 5, rate: rates[index],
      })) },
    });
    expect(getOfflineBookingStays([rows[0], rows[2]], 5)).toHaveLength(2);
    expect(getOfflineBookingStays([rows[0], { ...rows[1], roomType: "Suite" }], 5)).toHaveLength(2);
    expect(getOfflineBookingStays([rows[0], { ...rows[1], mealPlan: "CP" }], 5)).toHaveLength(2);

    const alreadySaved = { ...stays[0], version: 1, details: stays[0].defaults };
    expect(retainExistingBookingRanges(stays, [alreadySaved])).toEqual(stays);
    const savedBeforeConsolidation = { ...alreadySaved, checkOut: dates[1] };
    expect(retainExistingBookingRanges(stays, [savedBeforeConsolidation]).map(entry => entry.checkOut))
      .toEqual([dates[1], "2027-01-03"]);
  });

  it("shows the saved continuous stay and its exact nightly prices with sparse or expanded table rows", async () => {
    const dates = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
    const routeIds = [10, 11, 12, 13];
    const rates = [2063.11, 2063.10, 2063.10, 2063.10];
    const hotelName = "Hotel Ramakrishna";
    const savedRoutes = dates.map((routeDate, index) => ({
      routeId: routeIds[index], routeDate, selectionStatus: "SELECTED" as const,
      selected: {
        provider: "tbo", canonicalHotelId: null, providerHotelCode: "1089692", hotelCode: "1089692",
        hotelName, roomType: "Compact A/C Room,1 Double Bed", mealPlan: "CP", roomCount: 1,
        selectionKey: null, rateOptionId: null, supplierBookingCode: null, selectedPriceSnapshot: null,
        pricePerNight: rates[index], totalPrice: rates[index], roomRate: rates[index],
        authoritativeParentRouteId: 10, authoritativeRouteIds: routeIds,
        authoritativeCheckInDate: dates[0], authoritativeCheckOutDate: "2026-12-18",
      },
    }));
    const expanded = dates.map((date, i) => stay({
      date, itineraryRouteId: routeIds[i], hotelName, provider: "tbo", hotelCode: "1089692", hotelId: 0,
    }));
    const destinations = { 10: "Mahabalipuram" };
    const [fullStay] = getOfflineBookingStays(expanded, 1, savedRoutes, destinations);
    const list = vi.spyOn(offlineHotelBookingApi, "list");
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) =>
      ({ ...booking, version: booking.version + 1 }));
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher");
    const user = userEvent.setup();
    const cases = [
      { rows: expanded.slice(0, 1), nightRates: rates, displayedRate: "₹2,063.10", saved: false },
      { rows: expanded, nightRates: rates, displayedRate: "₹2,063.10", saved: true },
      { rows: expanded, nightRates: [2063.12, ...rates.slice(1)], displayedRate: "₹2,063.10 – ₹2,063.12", saved: true },
    ];
    for (const { rows, nightRates, displayedRate, saved } of cases) {
      list.mockResolvedValueOnce(saved ? [{
        ...fullStay, version: 1,
        details: {
          ...fullStay.defaults,
          rooms: fullStay.defaults.rooms.map((room, i) => ({ ...room, rate: nightRates[i] })),
        },
      }] : []);
      let finishPreview!: (voucher: { subject: string; html: string }) => void;
      preview.mockReturnValueOnce(new Promise(resolve => { finishPreview = resolve; }));
      const beforeClick = preview.mock.calls.length;
      const view = render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} savedRoutes={savedRoutes}
        destinations={destinations} roomCount={1} groupChanging={false} />);
      await user.click(bookingButton());
      const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
      expect(dialog.getByText("Recommended #1 · 1 stay")).toHaveClass("sr-only");
      expect(await dialog.findByRole("button", { name: /Hotel Ramakrishna.*14 Dec 2026.*18 Dec 2026/ })).toBeVisible();
      expect(dialog.queryByRole("region", { name: "Room category details" })).toBeNull();
      await user.click(dialog.getByRole("button", { name: "Expand hotel details" }));
      expect(dialog.queryByRole("button", { name: "Room Category Details" })).toBeNull();
      expect(dialog.getByRole("region", { name: "Room category details" })).toBeVisible();
      const rooms = within(dialog.getByRole("region", { name: "Room category details" }));
      const category = rooms.getByRole("combobox", { name: "Room category" });
      expect(category).toHaveValue("Compact A/C Room,1 Double Bed");
      expect(await within(category).findByRole("option", { name: "Deluxe Double Room" })).toBeInTheDocument();
      expect(rooms.queryByText(/Dec 2026/)).not.toBeInTheDocument();
      expect(rooms.getByText(displayedRate)).toBeVisible();
      expect(rooms.getByLabelText("Rate per night")).toHaveAccessibleDescription(displayedRate);
      expect(rooms.getByLabelText("No. of nights")).toHaveTextContent("4");
      expect(rooms.getByLabelText("Meal plan")).toHaveTextContent(/^CP$/);
      const total = rooms.getByLabelText("Total for room category 1");
      expect(total).toHaveTextContent(new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(nightRates.reduce((sum, rate) => sum + rate, 0)));
      // DVI SCRUM-466 centered room fields and calculation card
      expect(total).not.toHaveAttribute("title");
      // DVI SCRUM-466 room total hover card
      expect(screen.queryByTestId("room-price-calculation")).toBeNull();
      await user.hover(total);
      const calculationCard = within(await screen.findByTestId("room-price-calculation"));
      expect(calculationCard.getByText("Price calculation", { selector: "h4" })).toBeVisible();
      expect(calculationCard.getByText("Total price")).toBeVisible();
      expect(calculationCard.getAllByText("Rooms").length).toBeGreaterThan(0);
      expect(calculationCard.getAllByText("=", { selector: "span" }).length).toBeGreaterThanOrEqual(2);
      expect(calculationCard.queryByText(/Compact A\/C Room,1 Double Bed/)).toBeNull();
      await user.pointer([
        { target: dialog.getByRole("searchbox", { name: "Search hotel" }), coords: { clientX: 200, clientY: 100 } },
        { target: dialog.getByRole("searchbox", { name: "Search hotel" }), coords: { clientX: 400, clientY: 200 } },
      ]);
      await waitFor(() => expect(screen.queryByTestId("room-price-calculation")).toBeNull());
      expect(dialog.getByRole("region", { name: "Room category details" })).toBeVisible();
      await user.click(dialog.getByRole("button", { name: "Preview Voucher" }));
      const voucherDialog = within(await screen.findByRole("dialog", { name: "Preview Voucher" }));
      expect(voucherDialog.getByRole("status")).toHaveTextContent("Loading voucher");
      expect(preview).toHaveBeenCalledTimes(beforeClick + 1);
      expect(preview).toHaveBeenLastCalledWith(42, 1, "hotel-voucher", expect.objectContaining({
        checkIn: dates[0], checkOut: "2026-12-18", destination: "Mahabalipuram",
      }), expect.objectContaining({
        rooms: dates.map((nightDate, i) => expect.objectContaining({ nightDate, rate: nightRates[i], quantity: 1 })),
      }));
      finishPreview({ subject: "Hotel Voucher", html: "<h1>Voucher</h1>" });
      expect(await voucherDialog.findByTitle("Hotel voucher email")).toHaveAttribute("srcdoc", "<h1>Voucher</h1>");
      await user.click(voucherDialog.getByRole("button", { name: "Close" }));
      await user.selectOptions(category, "Deluxe Double Room");
      await user.click(dialog.getByRole("button", { name: /^Save$/ }));
      const submit = await dialog.findByRole("button", { name: /^Submit$/ });
      expect(save).toHaveBeenLastCalledWith(42, 1, expect.objectContaining({
        checkIn: dates[0], checkOut: "2026-12-18",
        details: expect.objectContaining({
          rooms: dates.map((nightDate, i) => expect.objectContaining({
            nightDate, rate: nightRates[i], category: "Deluxe Double Room",
          })),
        }),
      }));
      await user.click(submit);
      await waitForBookingToClose();
      view.unmount();
    }
    const existingFirstNight = { ...fullStay, checkOut: dates[1], version: 2, details: fullStay.defaults };
    const split = retainExistingBookingRanges([fullStay], [existingFirstNight]);
    expect(split.map(entry => [entry.routeId, entry.checkIn, entry.checkOut])).toEqual([
      [10, dates[0], dates[1]], [11, dates[1], "2026-12-18"],
    ]);
    expect(split[1].defaults.rooms.map(room => room.nightDate)).toEqual(dates.slice(1));
  }, 15000);

  it("opens the next unsaved stay, finishes on Submit, and restores saved stays after remount", async () => {
    setRole(USER_ROLES.ADMIN);
    const savedByGroup: Record<number, SavedOfflineBooking[]> = {};
    const list = vi.spyOn(offlineHotelBookingApi, "list").mockImplementation(async (_, group) => savedByGroup[group] ?? []);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, group, details) => {
      const saved = { ...details, version: details.version + 1 };
      savedByGroup[group] = [...(savedByGroup[group] ?? []).filter(entry => offlineBookingKey(entry) !== offlineBookingKey(saved)), saved];
      return saved;
    });
    const notifySaved = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    const view = renderHotelList();
    await user.click(bookingButton());
    let dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    expect(dialog.getByText("Recommended #1 · 2 stays")).toHaveClass("sr-only");
    expect(await dialog.findByRole("button", { name: /Tea Castle.*10 Jan 2027.*12 Jan 2027/ })).toBeVisible();
    expect(activeContacts(dialog).getByLabelText("Email ID")).toHaveValue("reservations@tea-castle.example");
    expect(activeContacts(dialog).queryByLabelText("Mobile number")).not.toBeInTheDocument();
    await user.click(activeContacts(dialog).getByRole("button", { name: "Edit hotel contact" }));
    expect(activeContacts(dialog).getByLabelText("Mobile number")).toHaveValue("9876543100");
    expect(activeContacts(dialog).getByLabelText("Confirmed by")).toHaveValue("Assigned Travel Expert");
    expect(dialog.queryByRole("button", { name: /Lake Lodge/ })).toBeNull();
    await user.click(dialog.getByRole("button", { name: /Cloud Valley/ }));
    const editor = within(dialog.getByRole("form", { name: "Booking details for Cloud Valley" }));
    expect(activeContacts(editor).getByLabelText("Confirmed by")).toHaveValue("Assigned Travel Expert");
    expect(activeContacts(editor).getByLabelText("Email ID")).toHaveValue("booking@cloud-valley.example");
    fireEvent.change(activeContacts(editor).getByLabelText("Confirmed by"), { target: { value: "Nandini" } });
    fireEvent.change(activeContacts(editor).getByLabelText("Email ID"), { target: { value: "contact@example.com" } });
    await user.click(activeContacts(editor).getByRole("button", { name: "Edit hotel contact" }));
    fireEvent.change(activeContacts(editor).getByLabelText("Mobile number"), { target: { value: "9876543210" } });
    await user.selectOptions(activeContacts(editor).getByLabelText("Status"), "confirmed");
    fireEvent.change(editor.getByLabelText("Rate per night"), { target: { value: "4500" } });
    await user.click(activeContacts(editor).getByRole("button", { name: "Cancellation" }));
    await user.click(activeContacts(editor).getByRole("button", { name: "Add Cancellation Policy" }));
    fireEvent.change(activeContacts(editor).getByLabelText("Before date"), { target: { value: "2027-01-09" } });
    fireEvent.change(activeContacts(editor).getByLabelText("Cancellation %"), { target: { value: "50" } });
    await user.type(dialog.getByRole("searchbox", { name: "Search hotel" }), "Cloud Valley");
    await user.click(editor.getByRole("button", { name: /^Save$/ }));
    const next = within(await dialog.findByRole("form", { name: "Booking details for Tea Castle" }));
    expect(dialog.getByRole("searchbox", { name: "Search hotel" })).toHaveValue("");
    expect(notifySaved).toHaveBeenCalledWith("Booking details saved.");
    expect(save).toHaveBeenCalledWith(42, 1, expect.objectContaining({
      hotelKey: "tbo:vsr_52", routeId: 12, checkIn: "2027-01-12", checkOut: "2027-01-13", version: 0,
      details: expect.objectContaining({
        status: "confirmed",
        rooms: [expect.objectContaining({ rate: 4500 })],
        cancellationPolicies: [{ beforeDate: "2027-01-09", percentage: 50 }],
      }),
    }));
    await user.click(next.getByRole("button", { name: /^Save$/ }));
    const submit = await next.findByRole("button", { name: /^Submit$/ });
    expect(save).toHaveBeenCalledTimes(2);
    await user.click(submit);
    await waitForBookingToClose();
    expect(save).toHaveBeenCalledTimes(2);
    expect(bookingButton()).toHaveFocus();
    view.unmount();

    renderHotelList();
    await user.click(bookingButton());
    dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.selectOptions(dialog.getByLabelText("Filter by status"), "confirmed");
    expect(await dialog.findByRole("button", { name: /Cloud Valley.*Confirmed/ })).toBeVisible();
    expect(dialog.queryByRole("button", { name: /Tea Castle/ })).toBeNull();
    await user.click(dialog.getByRole("button", { name: /Cloud Valley/ }));
    expect(activeContacts(dialog).getByLabelText("Confirmed by")).toHaveValue("Nandini");
    expect(activeContacts(dialog).getByLabelText("Email ID")).toHaveValue("contact@example.com");
    expect(dialog.getByLabelText("Rate per night")).toHaveValue(4500);
    expect(dialog.getByText("₹4,500.00", { selector: "span" })).toBeInTheDocument();
    expect(dialog.getByLabelText("Total for room category 1")).toHaveTextContent("₹4,500.00");
    await user.click(activeContacts(dialog).getByRole("button", { name: "Cancellation" }));
    expect(activeContacts(dialog).getByLabelText("Cancellation %")).toHaveValue(50);
    expect(dialog.getByRole("button", { name: /^Submit$/ })).toBeVisible();
    fireEvent.change(dialog.getByLabelText("Rate per night"), { target: { value: "4550" } });
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    await user.click(await dialog.findByRole("button", { name: /^Submit$/ }));
    await waitForBookingToClose();
    expect(save).toHaveBeenLastCalledWith(42, 1, expect.objectContaining({ hotelKey: "tbo:vsr_52", version: 1 }));

    const secondGroup = screen.getByRole("tab", { name: /Recommended #2/ });
    await user.click(secondGroup);
    await waitFor(() => expect(secondGroup).toHaveAttribute("aria-selected", "true"), { timeout: 5000 });
    await user.click(bookingButton());
    dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    expect(await dialog.findByRole("button", { name: /Lake Lodge/ })).toBeVisible();
    expect(activeContacts(dialog).getByLabelText("Email ID")).toHaveValue("");
    expect(dialog.queryByRole("button", { name: /Cloud Valley/ })).toBeNull();
    expect(list).toHaveBeenLastCalledWith(42, 2, expect.any(AbortSignal));
  }, 30000);

  it("advances from a saved Bellmount stay without rewriting it and saves Coffee Routes before Submit", async () => {
    const rows = [
      stay({ hotelName: "Bellmount Resorts" }),
      stay({ hotelName: "Coffee Routes", hotelId: 456, hotelCode: "456", itineraryRouteId: 11, date: "2027-01-11", selectionId: 2 }),
    ];
    const [bellmount] = getOfflineBookingStays(rows, 1);
    const list = vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([{
      ...bellmount,
      version: 3,
      details: { ...bellmount.defaults, status: "confirmed", confirmedBy: "Reservations", phone: "9876543210", emails: ["hotel@example.test"] },
    }]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => ({
      ...booking, version: 1,
    }));
    const send = vi.spyOn(offlineHotelBookingApi, "sendVouchers");
    const user = userEvent.setup();
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const first = within(await dialog.findByRole("form", { name: "Booking details for Bellmount Resorts" }));
    await user.click(first.getByRole("button", { name: /^Save$/ }));
    const next = within(await dialog.findByRole("form", { name: "Booking details for Coffee Routes" }));
    expect(save).not.toHaveBeenCalled();
    await user.click(next.getByRole("button", { name: /^Save$/ }));
    await user.click(await next.findByRole("button", { name: /^Submit$/ }));
    await waitForBookingToClose();
    expect(save).toHaveBeenCalledExactlyOnceWith(42, 1, expect.objectContaining({ hotelKey: "offline:456", version: 0 }));
    expect(send).not.toHaveBeenCalled();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("allows Travel Experts to reopen after errors and keeps unsaved inputs when a save fails", async () => {
    setRole(USER_ROLES.TRAVEL_EXPERT);
    const list = vi.spyOn(offlineHotelBookingApi, "list")
      .mockRejectedValueOnce(new Error("Saved details are temporarily unavailable"))
      .mockResolvedValue([]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockRejectedValue(new Error("This stay was updated."));
    const user = userEvent.setup();
    renderHotelList();
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Saved details are temporarily unavailable");
    await user.click(dialog.getByRole("button", { name: "Retry" }));
    fireEvent.change(await waitFor(() => activeContacts(dialog).getByLabelText("Confirmed by")), { target: { value: "Nandini" } });
    await user.click(activeContacts(dialog).getByRole("button", { name: "Edit hotel contact" }));
    fireEvent.change(activeContacts(dialog).getByLabelText("Mobile number"), { target: { value: "" } });
    await user.selectOptions(activeContacts(dialog).getByLabelText("Status"), "confirmed");
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    expect(save).not.toHaveBeenCalled();
    await user.selectOptions(activeContacts(dialog).getByLabelText("Status"), "pending");
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("This stay was updated.");
    expect(screen.getByRole("dialog", { name: "Hotel Stays" })).toBeVisible();
    expect(activeContacts(dialog).getByLabelText("Confirmed by")).toHaveValue("Nandini");
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("shows an empty recommendation for eligible users and hides the action for agents", async () => {
    const list = vi.spyOn(offlineHotelBookingApi, "list");
    setRole(USER_ROLES.AGENT);
    const agentView = renderHotelList();
    expect(screen.queryByRole("button", { name: "Offline Booking" })).toBeNull();
    expect(screen.queryByText("Live and offline hotels are shown together")).toBeNull();
    agentView.unmount();

    setRole(USER_ROLES.TRAVEL_EXPERT);
    const user = userEvent.setup();
    renderHotelList();
    const emptyGroup = screen.getByRole("tab", { name: /Recommended #3/ });
    await user.click(emptyGroup);
    await waitFor(() => expect(emptyGroup).toHaveAttribute("aria-selected", "true"), { timeout: 5000 });
    await user.click(bookingButton());
    expect(await screen.findByText("There are no hotel stays in this recommendation.")).toBeVisible();
    expect(list).not.toHaveBeenCalled();
  });

  it("previews and sends a saved voucher without changing the booking status", async () => {
    setRole(USER_ROLES.ADMIN);
    const booking: SavedOfflineBooking = {
      routeId: 10, hotelKey: "offline:123", checkIn: "2027-01-10", checkOut: "2027-01-12", version: 1,
      details: { confirmedBy: "Aparna", emails: ["booking@example.com", "secondary@example.com"], phone: "", status: "pending", rooms: [], cancellationPolicies: [] },
    };
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([booking]);
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({
      subject: "DVi Travel | Hotel Voucher", html: "<h1>Voucher</h1>",
    });
    const key = JSON.stringify([10, "offline:123", "2027-01-10", "2027-01-12"]);
    const send = vi.spyOn(offlineHotelBookingApi, "sendVouchers").mockResolvedValue({ results: [{ key, status: "sent" }] });
    const save = vi.spyOn(offlineHotelBookingApi, "save");
    const user = userEvent.setup();
    renderHotelList();
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const actions = dialog;
    await dialog.findByRole("group", { name: "Send hotel vouchers" });
    const statuses = ["Awaiting", "Waitinglist", "Blocked", "Confirmed", "Sold Out", "Cancelled"];
    const filter = dialog.getByRole("combobox", { name: "Filter by status" });
    expect(within(filter).getAllByRole("option").map((option) => option.textContent)).toEqual(["All Statuses", ...statuses]);
    const status = activeContacts(dialog).getByRole("combobox", { name: "Status" });
    expect(within(status).getAllByRole("option").map((option) => option.textContent)).toEqual(statuses);
    await user.selectOptions(filter, "blocked");
    expect(dialog.queryByRole("button", { name: /Tea Castle.*Awaiting/ })).not.toBeInTheDocument();
    await user.selectOptions(filter, "pending");
    expect(dialog.getByRole("button", { name: /Tea Castle.*Awaiting/ })).toBeVisible();
    expect(dialog.getByRole("button", { name: /Cloud Valley.*Awaiting/ })).toBeVisible();
    expect(actions.queryByLabelText("Email Template")).not.toBeInTheDocument();
    expect(dialog.queryByRole("region", { name: "Email Actions" })).not.toBeInTheDocument();
    expect(filter.closest("header")).not.toContainElement(hotelRow(dialog, "Tea Castle").getByRole("button", { name: "Preview Voucher" }));
    const sendGroup = dialog.getByRole("group", { name: "Send hotel vouchers" });
    expect(sendGroup.closest("header")).toBe(filter.closest("header"));
    expect(within(sendGroup.closest("header")!).queryByRole("button", { name: "Preview Voucher" })).toBeNull();
    expect(within(sendGroup).getByRole("button", { name: /Send to Selected/ })).toBeInTheDocument();
    expect(within(sendGroup).getByRole("button", { name: "Send to All Hotels" })).toBeInTheDocument();
    expect(dialog.getByRole("form", { name: /Booking details for/ })).not.toContainElement(sendGroup);
    expect(actions.getByRole("button", { name: "Send to Selected (0)" })).toBeDisabled();
    await user.click(hotelRow(dialog, "Tea Castle").getByRole("button", { name: "Preview Voucher" }));
    const voucher = await screen.findByRole("dialog", { name: "Preview Voucher" });
    expect(await within(voucher).findByTitle("Hotel voucher email")).toHaveAttribute("srcdoc", "<h1>Voucher</h1>");
    expect(preview).toHaveBeenCalledWith(42, 1, "hotel-voucher", expect.objectContaining({ hotelName: "Tea Castle" }), expect.any(Object));
    await user.click(within(voucher).getByRole("button", { name: "Close" }));
    await user.click(dialog.getByRole("checkbox", { name: /Select Tea Castle for email/ }));
    await user.click(actions.getByRole("button", { name: "Send to Selected (1)" }));
    expect(await actions.findByText("1 voucher sent.")).toBeVisible();
    expect(send).toHaveBeenCalledWith(42, 1, "hotel-voucher", [expect.objectContaining({ routeId: 10, hotelName: "Tea Castle", recipientEmail: "booking@example.com" })]);
    expect(activeContacts(dialog).getByLabelText("Status", { exact: true })).toHaveValue("pending");
    if (!activeContacts(dialog).queryByLabelText("Mobile number")) await user.click(activeContacts(dialog).getByRole("button", { name: "Edit hotel contact" }));
    expect(activeContacts(dialog).getByLabelText("Mobile number")).not.toBeRequired();
    expect(dialog.getByRole("button", { name: /Cloud Valley.*Awaiting/ })).toBeVisible();
    await user.click(actions.getByRole("button", { name: "Send to Selected (1)" }));
    expect(send).toHaveBeenLastCalledWith(42, 1, "hotel-voucher", [expect.objectContaining({ routeId: 10, version: 1, recipientEmail: "booking@example.com" })]);
    expect(save).not.toHaveBeenCalled();
  }, 15000);

  // DVI SCRUM-466 selected primary recipient and preview notes
  it("edits and saves cancellation text directly from Preview Voucher", async () => {
    const user = userEvent.setup();
    const rows = [stay()];
    const [hotel] = getOfflineBookingStays(rows, 1);
    let saved: SavedOfflineBooking = {
      ...hotel, version: 1, details: { ...hotel.defaults, emails: ["primary@example.com"], cancellationNotes: "" },
    };
    vi.spyOn(offlineHotelBookingApi, "list").mockImplementation(async () => [saved]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => {
      saved = { ...booking, version: booking.version + 1 };
      return saved;
    });
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockImplementation(async (_, __, ___, ____, details) => ({
      subject: "Voucher", html: "<p>" + (details.cancellationNotes || "No details recorded.") + "</p>",
    }));
    const view = render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await dialog.findByRole("button", { name: "Preview Voucher" }));
    const voucher = within(await screen.findByRole("dialog", { name: "Preview Voucher" }));
    await user.click(voucher.getByRole("button", { name: "Edit Cancellation Policy" }));
    fireEvent.change(voucher.getByLabelText("Cancellation policy text"), { target: { value: "No refund after check-in." } });
    await user.click(voucher.getByRole("button", { name: "Save Cancellation Policy" }));
    await waitFor(() => expect(voucher.getByTitle("Hotel voucher email")).toHaveAttribute("srcdoc", "<p>No refund after check-in.</p>"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(saved.details.cancellationNotes).toBe("No refund after check-in.");
    expect(preview).toHaveBeenLastCalledWith(42, 1, "hotel-voucher", expect.any(Object), expect.objectContaining({ cancellationNotes: "No refund after check-in." }));
    view.unmount();
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const reopened = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await reopened.findByRole("button", { name: "Preview Voucher" }));
    const again = within(await screen.findByRole("dialog", { name: "Preview Voucher" }));
    await waitFor(() => expect(again.getByTitle("Hotel voucher email")).toHaveAttribute("srcdoc", "<p>No refund after check-in.</p>"));
  }, 15000);

  it("saves only the selected stay and sends its voucher after explicit confirmation", async () => {
    setRole(USER_ROLES.ADMIN);
    vi.mocked(offlineHotelBookingApi.defaults).mockResolvedValue({ confirmedBy: "", contacts: {} });
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => ({ ...booking, version: 1 }));
    const send = vi.spyOn(offlineHotelBookingApi, "sendVouchers").mockImplementation(async (_, __, ___, stays) => ({
      results: stays.map((entry) => ({ key: offlineBookingKey(entry), status: "sent" })),
    }));
    const user = userEvent.setup();
    renderHotelList();
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const actions = dialog;
    await dialog.findByRole("group", { name: "Send hotel vouchers" });
    const cloudValley = dialog.getByRole("checkbox", { name: /Select Cloud Valley for email/ });
    await user.click(cloudValley);
    expect(cloudValley).toBeChecked();
    const sendSelected = actions.getByRole("button", { name: "Send to Selected (1)" });
    await user.click(sendSelected);
    let validation = within(await screen.findByRole("dialog", { name: "Hotel contacts for vouchers" }));
    expect(validation.getByText("Cloud Valley")).toBeVisible();
    expect(validation.queryByText("Tea Castle")).not.toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    await user.click(validation.getByRole("button", { name: "Back to hotel stays" }));
    expect(cloudValley).toBeChecked();

    await user.type(dialog.getByRole("searchbox", { name: "Search hotel" }), "Tea Castle");
    expect(cloudValley).not.toBeInTheDocument();
    await user.click(sendSelected);
    validation = within(await screen.findByRole("dialog", { name: "Hotel contacts for vouchers" }));
    expect(validation.getByText("Cloud Valley")).toBeVisible();
    expect(send).not.toHaveBeenCalled();
    const email = validation.getByRole("textbox", { name: "Hotel email" });
    await user.type(email, "invalid");
    await user.type(validation.getByRole("textbox", { name: "Mobile number (optional)" }), "+91 98765 43210");
    await user.click(validation.getByRole("button", { name: "Save bookings and send vouchers" }));
    expect(email).toBeInvalid();
    expect(save).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    await user.clear(email);
    await user.type(email, "cloud@example.com");
    await user.click(validation.getByRole("button", { name: "Save bookings and send vouchers" }));
    expect(await actions.findByText("1 voucher sent.")).toBeVisible();
    await waitFor(() => expect(save).toHaveBeenCalledExactlyOnceWith(42, 1, expect.objectContaining({
      routeId: 12,
      version: 0,
      details: expect.objectContaining({ emails: ["cloud@example.com"], phone: "+91 98765 43210", status: "pending" }),
    })));
    expect(send).toHaveBeenCalledExactlyOnceWith(42, 1, "hotel-voucher", [
      expect.objectContaining({ hotelName: "Cloud Valley", version: 1 }),
    ]);
  }, 15000);

  it("saves both pending stays before sending and retries only the failed save", async () => {
    setRole(USER_ROLES.ADMIN);
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    let rejectCloudValley = true;
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => {
      if (booking.routeId === 12 && rejectCloudValley) throw new Error("Unable to save Cloud Valley.");
      return { ...booking, version: 1 };
    });
    const send = vi.spyOn(offlineHotelBookingApi, "sendVouchers").mockImplementation(async (_, __, ___, stays) => ({
      results: stays.map((entry) => ({ key: offlineBookingKey(entry), status: "sent" })),
    }));
    const user = userEvent.setup();
    renderHotelList();
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await user.click(await dialog.findByRole("button", { name: "Send to All Hotels" }));
    const contacts = within(await screen.findByRole("dialog", { name: "Hotel contacts for vouchers" }));
    expect(contacts.getAllByRole("listitem")).toHaveLength(2);
    expect(contacts.getAllByRole("textbox", { name: "Hotel email" }).map((input) => (input as HTMLInputElement).value))
      .toEqual(["reservations@tea-castle.example", "booking@cloud-valley.example"]);
    const submit = contacts.getByRole("button", { name: "Save bookings and send vouchers" });
    await user.click(submit);
    expect(await contacts.findByRole("alert")).toHaveTextContent("Unable to save Cloud Valley.");
    expect(send).not.toHaveBeenCalled();
    expect(contacts.getAllByRole("listitem")).toHaveLength(1);
    rejectCloudValley = false;
    await user.click(submit);
    expect(await dialog.findByText("2 vouchers sent.")).toBeVisible();
    expect(save.mock.calls.map(([, , booking]) => [booking.routeId, booking.version, booking.details.status])).toEqual([
      [10, 0, "pending"], [12, 0, "pending"], [12, 0, "pending"],
    ]);
    expect(send).toHaveBeenCalledExactlyOnceWith(42, 1, "hotel-voucher", [
      expect.objectContaining({ routeId: 10, version: 1 }),
      expect.objectContaining({ routeId: 12, version: 1 }),
    ]);
  }, 15000);

  it("edits contacts on inactive rows independently and saves each hotel's own draft", async () => {
    const user = userEvent.setup();
    const rows = hotels.filter(hotel => hotel.groupType === 1);
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => ({ ...booking, version: 1 }));
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    await dialog.findByRole("button", { name: /Tea Castle/ });
    const first = () => hotelRow(dialog, "Tea Castle");
    const second = () => hotelRow(dialog, "Cloud Valley");
    const firstEmail = first().getByLabelText("Email ID") as HTMLInputElement;
    const secondEmail = second().getByLabelText("Email ID") as HTMLInputElement;
    expect(firstEmail.form).toBe(dialog.getByRole("form", { name: "Booking details for Tea Castle" }));
    expect(secondEmail.form).toBeNull();
    fireEvent.change(first().getByLabelText("Confirmed by"), { target: { value: "First Contact" } });
    fireEvent.change(second().getByLabelText("Confirmed by"), { target: { value: "Second Contact" } });
    fireEvent.change(secondEmail, { target: { value: "invalid" } });
    await user.selectOptions(second().getByLabelText("Status"), "confirmed");
    expect(first().getByLabelText("Status")).toHaveValue("pending");
    expect(firstEmail).toHaveValue("reservations@tea-castle.example");
    expect(save).not.toHaveBeenCalled();
    // An invalid inactive row must not block the first hotel's save.
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    await dialog.findByRole("form", { name: "Booking details for Cloud Valley" });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith(42, 1, expect.objectContaining({ routeId: 10, details: expect.objectContaining({ confirmedBy: "First Contact", status: "pending" }) }));
    expect(second().getByLabelText("Confirmed by")).toHaveValue("Second Contact");
    expect(second().getByLabelText("Email ID")).toHaveValue("invalid");
    expect((second().getByLabelText("Email ID") as HTMLInputElement).form).toBe(dialog.getByRole("form", { name: "Booking details for Cloud Valley" }));
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    expect(save).toHaveBeenCalledTimes(1);
    fireEvent.change(second().getByLabelText("Email ID"), { target: { value: "second@example.com" } });
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    await dialog.findByRole("button", { name: /^Submit$/ });
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(42, 1, expect.objectContaining({ routeId: 12, details: expect.objectContaining({ confirmedBy: "Second Contact", emails: ["second@example.com"], status: "confirmed" }) }));
  }, 15000);

  // DVI Hotel Stays approved expandable table V3
  it("opens row-specific contact, cancellation and voucher controls without switching the active stay", async () => {
    const user = userEvent.setup();
    const rows = hotels.filter(hotel => hotel.groupType === 1);
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const preview = vi.spyOn(offlineHotelBookingApi, "previewVoucher").mockResolvedValue({ subject: "Cloud voucher", html: "<p>Cloud Valley</p>" });
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const hotel = await dialog.findByRole("button", { name: /Cloud Valley/ }) as HTMLElement;
    const row = within(hotel.closest("tbody")!);
    const contact = row.getByRole("button", { name: "Hotel Contact" });
    expect(contact).toHaveAttribute("aria-expanded", "false");
    await user.click(contact);
    expect(row.getByLabelText("Email ID")).toHaveValue("booking@cloud-valley.example");
    await user.click(row.getByRole("button", { name: "Cancellation" }));
    await user.click(row.getByRole("button", { name: "Add Cancellation Policy" }));
    fireEvent.change(row.getByLabelText("Before date"), { target: { value: "2027-01-11" } });
    fireEvent.change(row.getByLabelText("Cancellation %"), { target: { value: "25" } });
    expect(hotelRow(dialog, "Tea Castle").queryByLabelText("Cancellation %")).not.toBeInTheDocument();
    const checkbox = row.getByRole("checkbox", { name: /Select Cloud Valley for email/ });
    const voucherButton = row.getByRole("button", { name: "Preview Voucher" });
    expect(checkbox.compareDocumentPosition(voucherButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(voucherButton);
    const modal = within(await screen.findByRole("dialog", { name: "Preview Voucher" }));
    expect(await modal.findByTitle("Hotel voucher email")).toHaveAttribute("srcdoc", "<p>Cloud Valley</p>");
    expect(preview).toHaveBeenCalledExactlyOnceWith(42, 1, "hotel-voucher", expect.objectContaining({ hotelName: "Cloud Valley", routeId: 12 }), expect.any(Object));
    await user.click(modal.getByRole("button", { name: "Close" }));
    expect(dialog.getByRole("form", { name: "Booking details for Tea Castle" })).toBeVisible();
    expect(checkbox).not.toBeChecked();
    const roomButton = row.getByRole("button", { name: "Expand hotel details" });
    expect(roomButton).toHaveAttribute("aria-expanded", "false");
    await user.click(roomButton);
    const cloudForm = within(await dialog.findByRole("form", { name: "Booking details for Cloud Valley" }));
    const cloudRooms = within(cloudForm.getByRole("region", { name: "Room category details" }));
    fireEvent.change(cloudRooms.getByLabelText("Rate per night"), { target: { value: "4200" } });
    expect(cloudRooms.getByLabelText("Rate per night")).toHaveValue(4200);
    expect(cloudRooms.getByLabelText("No. of nights")).toHaveTextContent("1");
    expect(cloudRooms.getByLabelText("Meal plan")).toHaveTextContent(/^MAP$/);
    const liveTotal = cloudRooms.getByLabelText("Total for room category 1");
    expect(liveTotal).toHaveTextContent("₹4,200.00");
    fireEvent.change(cloudRooms.getByLabelText("Room qty"), { target: { value: "2" } });
    expect(liveTotal).toHaveTextContent("₹8,400.00");
    fireEvent.change(cloudRooms.getByLabelText("Room qty"), { target: { value: "1" } });
    await user.click(dialog.getByRole("button", { name: /Tea Castle/ }));
    const teaForm = within(await dialog.findByRole("form", { name: "Booking details for Tea Castle" }));
    expect(teaForm.getByLabelText("Rate per night")).not.toHaveValue(4200);
    await user.click(dialog.getByRole("button", { name: /Cloud Valley/ }));
    const restored = within(await dialog.findByRole("form", { name: "Booking details for Cloud Valley" }));
    expect(restored.getByLabelText("Rate per night")).toHaveValue(4200);
    const roomToggle = hotelRow(dialog, "Cloud Valley").getByRole("button", { name: "Collapse hotel details" });
    await user.click(roomToggle);
    expect(roomToggle).toHaveAttribute("aria-expanded", "false");
    expect(restored.queryByRole("region", { name: "Room category details" })).toBeNull();
    await user.click(roomToggle);
    expect(restored.getByLabelText("Rate per night")).toHaveValue(4200);
    expect(activeContacts(restored).getByLabelText("Cancellation %")).toHaveValue(25);
    const expanded = hotelRow(dialog, "Cloud Valley");
    await user.click(expanded.getByRole("button", { name: "Collapse hotel details" }));
    expect(expanded.queryByRole("region", { name: "Room category details" })).toBeNull();
    await user.click(expanded.getByRole("button", { name: "Expand hotel details" }));
    expect(expanded.queryByRole("button", { name: "Room Category Details" })).toBeNull();
    expect(expanded.getByRole("region", { name: "Room category details" })).toBeVisible();
    expect(expanded.getByLabelText("Rate per night")).toHaveValue(4200);
  }, 15000);

  // DVI Hotel Stays manual sections and email dropdown V6
  it("starts with all panels closed and manages each stay's extra emails without changing its saved draft", async () => {
    const user = userEvent.setup();
    const rows = hotels.filter(hotel => hotel.groupType === 1);
    vi.spyOn(offlineHotelBookingApi, "list").mockResolvedValue([]);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => ({ ...booking, version: 1 }));
    render(<OfflineHotelBookingDialog planId={42} groupType={1} rows={rows} roomCount={1} groupChanging={false} />);
    await user.click(bookingButton());
    const dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const hotel = await dialog.findByRole("button", { name: /Tea Castle/ }) as HTMLElement;
    const first = within(hotel.closest("tbody")!);
    const other = within((dialog.getByRole("button", { name: /Cloud Valley/ }) as HTMLElement).closest("tbody")!);
    for (const row of [first, other]) {
      expect(row.getByRole("button", { name: "Hotel Contact" })).toHaveAttribute("aria-expanded", "false");
      expect(row.getByRole("button", { name: "Cancellation" })).toHaveAttribute("aria-expanded", "false");
      expect(row.queryByRole("region", { name: "Cancellation policy" })).toBeNull();
    }
    expect(first.queryByRole("region", { name: "Room category details" })).toBeNull();
    await user.click(first.getByRole("button", { name: "Expand hotel details" }));
    expect(first.getByRole("region", { name: "Room category details" })).toBeVisible();
    expect(first.queryByRole("button", { name: "Room Category Details" })).toBeNull();
    expect(other.queryByRole("region", { name: "Room category details" })).toBeNull();
    await user.click(first.getAllByRole("cell")[1]);
    expect(first.queryByRole("region", { name: "Room category details" })).toBeNull();
    await user.click(first.getAllByRole("cell")[1]);
    expect(first.getByRole("region", { name: "Room category details" })).toBeVisible();
    expect(first.getByRole("button", { name: "Hotel Contact" })).toHaveAttribute("aria-expanded", "false");
    expect(first.getByRole("button", { name: "Cancellation" })).toHaveAttribute("aria-expanded", "false");
    await user.click(first.getByRole("button", { name: "Hotel Contact" }));
    expect(first.queryByRole("region", { name: "Cancellation policy" })).toBeNull();
    expect(first.getByLabelText("Email ID")).toHaveValue("reservations@tea-castle.example");
    await user.click(first.getByRole("button", { name: "Add Email ID" }));
    let menu = within(first.getByRole("group", { name: "Additional email addresses" }));
    fireEvent.change(menu.getByLabelText("Email ID 2"), { target: { value: "second@example.test" } });
    await user.click(menu.getByRole("button", { name: "Add another email" }));
    fireEvent.change(menu.getByLabelText("Email ID 3"), { target: { value: "third@example.test" } });
    await user.click(menu.getByRole("button", { name: "Remove email 2" }));
    expect(menu.getByLabelText("Email ID 2")).toHaveValue("third@example.test");
    await user.click(menu.getByRole("button", { name: "Done" }));
    expect(first.queryByRole("group", { name: "Additional email addresses" })).toBeNull();
    await user.click(first.getByRole("button", { name: "Manage email addresses (2)" }));
    menu = within(first.getByRole("group", { name: "Additional email addresses" }));
    expect(menu.getByLabelText("Email ID 2")).toHaveValue("third@example.test");
    fireEvent.change(menu.getByLabelText("Email ID 2"), { target: { value: "invalid" } });
    await user.click(menu.getByRole("button", { name: "Done" }));
    await user.click(first.getByRole("button", { name: "Hotel Contact" }));
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    expect(save).not.toHaveBeenCalled();
    await waitFor(() => expect(first.getByRole("button", { name: "Hotel Contact" })).toHaveAttribute("aria-expanded", "true"));
    menu = within(first.getByRole("group", { name: "Additional email addresses" }));
    fireEvent.change(menu.getByLabelText("Email ID 2"), { target: { value: "third@example.test" } });
    await user.click(menu.getByRole("button", { name: "Done" }));
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenLastCalledWith(42, 1, expect.objectContaining({ routeId: 10, details: expect.objectContaining({ emails: ["reservations@tea-castle.example", "third@example.test"] }) }));
    await dialog.findByRole("form", { name: "Booking details for Cloud Valley" });
    const nextRow = within((dialog.getByRole("button", { name: /Cloud Valley/ }) as HTMLElement).closest("tbody")!);
    expect(nextRow.getByRole("button", { name: "Hotel Contact" })).toHaveAttribute("aria-expanded", "false");
    expect(nextRow.getByRole("button", { name: "Cancellation" })).toHaveAttribute("aria-expanded", "false");
    expect(nextRow.queryByRole("region", { name: "Room category details" })).toBeNull();
    await user.click(nextRow.getByRole("button", { name: "Hotel Contact" }));
    expect(nextRow.getByLabelText("Email ID")).toHaveValue("booking@cloud-valley.example");
  }, 15000);

  it("keeps another hotel's draft when saving advances to it", async () => {
    setRole(USER_ROLES.ADMIN);
    const savedHotels: SavedOfflineBooking[] = [];
    vi.spyOn(offlineHotelBookingApi, "list").mockImplementation(async (_, group) => group === 1 ? [...savedHotels] : []);
    const save = vi.spyOn(offlineHotelBookingApi, "save").mockImplementation(async (_, __, booking) => {
      const saved = { ...booking, version: 1 };
      savedHotels.push(saved);
      return saved;
    });
    const send = vi.spyOn(offlineHotelBookingApi, "sendVouchers").mockResolvedValue({ results: [] });
    const user = userEvent.setup();
    renderHotelList();
    await user.click(bookingButton());
    let dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    const status = () => activeContacts(dialog).getByLabelText("Status", { exact: true });
    await user.selectOptions(await waitFor(() => activeContacts(dialog).getByLabelText("Status", { exact: true })), "confirmed");
    await user.click(dialog.getByRole("button", { name: /Cloud Valley.*Awaiting/ }));
    await user.selectOptions(status(), "cancelled");
    expect(dialog.getByRole("region", { name: "Cancellation policy" })).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Send to All Hotels" }));
    const validation = within(await screen.findByRole("dialog", { name: "Unsaved booking changes" }));
    expect(validation.getAllByRole("listitem")).toHaveLength(2);
    await user.click(validation.getByRole("button", { name: "Open booking to save" }));
    expect(status()).toHaveValue("confirmed");
    expect(dialog.getByRole("button", { name: /Tea Castle.*Awaiting.*Unsaved/ })).toBeVisible();
    expect(save).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    expect(await dialog.findByRole("form", { name: "Booking details for Cloud Valley" })).toBeVisible();
    expect(save.mock.calls.map(([, , booking]) => [booking.routeId, booking.details.status])).toEqual([[10, "confirmed"]]);
    // DVI SCRUM-466 mandatory cancellation policy: reject empty policies, then accept a genuine zero-charge policy.
    expect(status()).toHaveValue("cancelled");
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(dialog.getByText("Add at least one valid cancellation policy before saving a Cancelled hotel.")).toBeVisible();
    const policy = within(dialog.getByRole("region", { name: "Cancellation policy" }));
    await user.click(policy.getByRole("button", { name: "Add Cancellation Policy" }));
    fireEvent.change(policy.getByLabelText("Before date"), { target: { value: "2027-01-11" } });
    fireEvent.change(policy.getByLabelText("Cancellation %"), { target: { value: "0" } });
    await user.click(dialog.getByRole("button", { name: /^Save$/ }));
    await user.click(await dialog.findByRole("button", { name: /^Submit$/ }));
    await waitForBookingToClose();
    expect(save.mock.calls.map(([, , booking]) => [booking.routeId, booking.details.status])).toEqual([
      [10, "confirmed"], [12, "cancelled"],
    ]);
    await user.click(bookingButton());
    dialog = within(await screen.findByRole("dialog", { name: "Hotel Stays" }));
    expect(await dialog.findByRole("button", { name: /Cloud Valley.*Cancelled/ })).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Send to All Hotels" }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledTimes(2);
  }, 15000);
});

// DVI compact room category disclosure V4

// DVI SCRUM-466 room nights and totals
describe("Offline room row totals", () => {
  const room = { category: "Deluxe", quantity: 2, rate: 2000, extraBeds: 1, extraBedRate: 500, childrenWithoutBed: 1, childWithoutBedRate: 300 };
  it("calculates nights and supplements without multiplying extras by room quantity", () => {
    const result = calculateOfflineRoomRowTotal([room], "2026-12-07", "2026-12-10");
    expect(result).toMatchObject({ nights: 3, total: 14400 });
    expect(result.breakdown).toContain("Rooms: 3 nights × 2 × ₹2,000.00 = ₹12,000.00");
    expect(result.breakdown).toContain("Extra beds: 3 nights × 1 × ₹500.00 = ₹1,500.00");
    expect(result.breakdown).toContain("Child no bed: 3 nights × 1 × ₹300.00 = ₹900.00");
  });
  it("sums distinct nightly prices and quantities exactly and only counts the category's own nights", () => {
    const result = calculateOfflineRoomRowTotal([
      { ...room, nightDate: "2026-12-07", rate: 2000.01 },
      { ...room, nightDate: "2026-12-09", quantity: 1, rate: 2500.02 },
    ], "2026-12-07", "2026-12-10");
    expect(result).toMatchObject({ nights: 2, total: 8100.04 });
  });
  it("does not display a misleading total for invalid dates or incomplete prices", () => {
    expect(calculateOfflineRoomRowTotal([room], "2026-12-10", "2026-12-07").total).toBeNull();
    expect(calculateOfflineRoomRowTotal([{ ...room, rate: NaN }], "2026-12-07", "2026-12-10")).toMatchObject({ nights: 3, total: null });
    expect(calculateOfflineRoomRowTotal([{ ...room, nightDate: "2026-12-10" }], "2026-12-07", "2026-12-10").total).toBeNull();
  });
});

// DVI SCRUM-466 meal plan and calculation equals
describe("Offline room meal plan display", () => {
  const stay = { checkIn: "2026-12-16", checkOut: "2026-12-18", mealPlanSegments: [
    { checkIn: "2026-12-16", checkOut: "2026-12-17", mealPlan: "CP" },
    { checkIn: "2026-12-17", checkOut: "2026-12-18", mealPlan: "MAP" },
  ] };
  it("shows actual selected plans for each displayed room-night and retained range", () => {
    expect(offlineRoomMealPlan(stay, [{}])).toBe("CP / MAP");
    expect(offlineRoomMealPlan(stay, [{ nightDate: "2026-12-17" }])).toBe("MAP");
    expect(offlineRoomMealPlan({ ...stay, checkIn: "2026-12-17" }, [{}])).toBe("MAP");
    expect(offlineRoomMealPlan({ ...stay, mealPlanSegments: undefined }, [{}])).toBe("—");
  });
});
