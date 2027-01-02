import React from "react";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RoomsStep from "./RoomsStep";
import AmenitiesStep from "./AmenitiesStep";
import PriceBookStep from "./PriceBookStep";
import { RoomTypeAutocomplete } from "./RoomFieldPickers";

const role = vi.hoisted(() => ({ current: -11 }));
vi.mock("@/services/accessControl", () => ({
  getAuthenticatedRoleId: () => role.current,
}));
vi.mock("@/lib/api", () => ({
  API_BASE_URL: "http://localhost:4006/api/v1",
  getToken: () => "",
  resolveUploadUrl: (url: string) => url,
}));
// Exercise the real Price Book controller and its editable state with a small view.
vi.mock("./PriceBookStepView", () => ({
  PriceBookStepView: ({ context }: { context: Record<string, any> }) => (
    <div>
      <input aria-label="Hotel margin" value={context.hotelMargin}
        onChange={(e) => context.setHotelMargin(e.target.value)} />
      <input aria-label="Breakfast price" value={context.breakfastCost}
        onChange={(e) => context.setBreakfastCost(e.target.value)} />
      <button type="button"
        disabled={context.hotelDetailsMut.isPending}
        onClick={() => context.hotelDetailsMut.mutate()}>
        Update hotel details
      </button>
      {context.hotelDetailsSuccess && <div>{context.hotelDetailsSuccess}</div>}
    </div>
  ),
}));

const clients: QueryClient[] = [];
const hotelId = "43686";
const roomTypes = [{ id: 649, name: "(Dormitory)" }, { id: 755, name: "01 Bed Room (02 Pax)" }];
const props = { hotelId, onPrev: vi.fn(), onNext: vi.fn() };

function mount(element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  return client;
}

const storageDescriptor = Object.getOwnPropertyDescriptor(window, "localStorage");

beforeEach(() => {
  role.current = -11;
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(() => null),
      length: 0,
    },
  });
});

afterEach(() => {
  if (storageDescriptor) {
    Object.defineProperty(window, "localStorage", storageDescriptor);
  } else {
    Reflect.deleteProperty(window, "localStorage");
  }
});
afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  focusManager.setFocused(undefined);
  vi.clearAllMocks();
});

describe("Operation room type identity and hotel draft protection", () => {
  it("resolves the saved ID after room options load and saves the selected ID", () => {
    const onChange = vi.fn();
    const view = render(<RoomTypeAutocomplete value="649" options={[]} onChange={onChange} dropdownId="room-type" />);
    const input = screen.getByRole("combobox") as HTMLInputElement;
    expect(input.value).toBe("");
    view.rerender(<RoomTypeAutocomplete value="649" options={roomTypes} onChange={onChange} dropdownId="room-type" />);
    expect(input.value).toBe("(Dormitory)");
    fireEvent.change(input, { target: { value: "01" } });
    fireEvent.click(screen.getByRole("option", { name: /01\s*Bed Room \(02 Pax\)/ }));
    expect(onChange).toHaveBeenLastCalledWith("755");
  });

  it("keeps legacy behavior for Admin", () => {
    role.current = 1;
    const onChange = vi.fn();
    render(<RoomTypeAutocomplete value="649" options={roomTypes} onChange={onChange} dropdownId="admin-room-type" />);
    const input = screen.getByRole("combobox") as HTMLInputElement;
    expect(input.value).toBe("649");
    fireEvent.change(input, { target: { value: "Dorm" } });
    fireEvent.click(screen.getByRole("option", { name: "(Dormitory)" }));
    expect(onChange).toHaveBeenLastCalledWith("(Dormitory)");
  });

  it("preserves room edits when the browser regains focus or a room query refetches", async () => {
    let title = "Original title";
    const apiGetFirst = vi.fn(async (paths: string[]) => {
      if (paths[0] === `/api/v1/hotels/${hotelId}/rooms`) {
        return [{ room_ID: 21, room_type_id: 649, room_title: title, room_ref_code: "ROOM-21" }];
      }
      if (paths[0].includes("roomtypes")) return roomTypes;
      return [];
    });
    const api = { apiGetFirst, apiGet: vi.fn(), apiPost: vi.fn(async () => ({ success: true })) };
    const client = mount(<RoomsStep api={api} {...props} />);
    const input = await screen.findByDisplayValue("Original title") as HTMLInputElement;
    await screen.findByDisplayValue("(Dormitory)");
    fireEvent.change(input, { target: { value: "Edited room" } });
    title = "Background server value";
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await client.invalidateQueries({ queryKey: ["hotel-rooms", hotelId] });
    });
    await waitFor(() => {
      expect(client.getQueryData<any[]>(["hotel-rooms", hotelId])?.[0].room_title).toBe(title);
      expect(input.value).toBe("Edited room");
    });
    fireEvent.click(screen.getByRole("button", { name: "Update & Continue" }));
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith(
      `/api/v1/hotels/${hotelId}/rooms/bulk`,
      { items: [expect.objectContaining({ room_type_id: 649, room_title: "Edited room" })] },
    ));
  });

  it("preserves amenity edits during a successful background refresh", async () => {
    let title = "Pool";
    const api = {
      apiGetFirst: vi.fn(async () => [{ id: 31, amenities_title: title, quantity: 1, status: 1 }]),
      apiPost: vi.fn(async () => ({ success: true })),
    };
    const client = mount(<AmenitiesStep api={api} {...props} />);
    const input = await screen.findByDisplayValue("Pool") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Indoor pool" } });
    title = "Server pool";
    await act(async () => { await client.invalidateQueries({ queryKey: ["hotel-amenities", hotelId] }); });
    await waitFor(() => {
      expect(client.getQueryData<any[]>(["hotel-amenities", hotelId])?.[0].amenities_title).toBe(title);
      expect(input.value).toBe("Indoor pool");
    });
  });


  it("accepts refreshed server values after a successful margin save", async () => {
    let margin = 10;
    const api = {
      apiGetFirst: vi.fn(async (paths: string[]) =>
        paths[0] === "/api/v1/hotels/" + hotelId
          ? { hotel_margin: margin, hotel_margin_gst_type: 1, hotel_margin_gst_percentage: 5 }
          : []),
      apiPost: vi.fn(async () => ({ success: true })),
    };

    const client = mount(<PriceBookStep api={api} {...props} />);
    const input = await screen.findByRole("textbox", { name: "Hotel margin" }) as HTMLInputElement;

    await waitFor(() => expect(input.value).toBe("10"));

    fireEvent.change(input, { target: { value: "18" } });
    fireEvent.click(screen.getByRole("button", { name: "Update hotel details" }));

    await screen.findByText("Hotel details updated successfully.");
    await waitFor(() => expect(input.value).toBe("10"));

    margin = 12;

    await act(async () => {
      await client.invalidateQueries({
        queryKey: ["hotel-basic-info-for-pricebook", hotelId],
      });
    });

    await waitFor(() => expect(input.value).toBe("12"));
  });

  it("protects a newer margin edit made while a save is pending", async () => {
    let margin = 10;
    let completeSave!: () => void;

    const api = {
      apiGetFirst: vi.fn(async (paths: string[]) =>
        paths[0] === "/api/v1/hotels/" + hotelId
          ? { hotel_margin: margin, hotel_margin_gst_type: 1, hotel_margin_gst_percentage: 5 }
          : []),
      apiPost: vi.fn(() => new Promise<{ success: boolean }>((resolve) => {
        completeSave = () => resolve({ success: true });
      })),
    };

    const client = mount(<PriceBookStep api={api} {...props} />);
    const input = await screen.findByRole("textbox", { name: "Hotel margin" }) as HTMLInputElement;

    await waitFor(() => expect(input.value).toBe("10"));

    fireEvent.change(input, { target: { value: "18" } });
    fireEvent.click(screen.getByRole("button", { name: "Update hotel details" }));

    await waitFor(() => expect(api.apiPost).toHaveBeenCalled());

    fireEvent.change(input, { target: { value: "22" } });
    margin = 18;

    await act(async () => completeSave());

    await screen.findByText("Hotel details updated successfully.");
    expect(input.value).toBe("22");

    margin = 19;

    await act(async () => {
      await client.invalidateQueries({
        queryKey: ["hotel-basic-info-for-pricebook", hotelId],
      });
    });

    expect(input.value).toBe("22");
  });

  it("preserves the hotel margin and meal price draft when Price Book data refreshes", async () => {
    let margin = 10;
    const api = {
      apiGetFirst: vi.fn(async (paths: string[]) => paths[0] === `/api/v1/hotels/${hotelId}`
        ? { hotel_margin: margin, hotel_margin_gst_type: 1, hotel_margin_gst_percentage: 5 }
        : []),
      apiPost: vi.fn(async () => ({ success: true })),
    };
    const client = mount(<PriceBookStep api={api} {...props} />);
    const input = await screen.findByDisplayValue("10") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "18" } });
    const breakfast = screen.getByRole("textbox", { name: "Breakfast price" }) as HTMLInputElement;
    fireEvent.change(breakfast, { target: { value: "300" } });
    margin = 12;
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["hotel-basic-info-for-pricebook", hotelId] });
    });
    await waitFor(() => {
      expect(client.getQueryData<any>(["hotel-basic-info-for-pricebook", hotelId])?.hotel_margin).toBe(12);
      expect(input.value).toBe("18");
      expect(breakfast.value).toBe("300");
    });
  });
});
