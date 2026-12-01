import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TravelExpertToursRoomsGuests } from "./TravelExpertToursRoomsGuests";
import { INITIAL_ROOM_TEMPLATE, cloneRoomFromTemplate } from "./helpers/useRoomsAndTravellers";

describe("Rooms & Guests customization default", () => {
  it("opens on every dialog visit, allows manual collapse and preserves draft edits", () => {
    const setRooms = vi.fn();
    render(<TravelExpertToursRoomsGuests rooms={[cloneRoomFromTemplate(INITIAL_ROOM_TEMPLATE, 1, 1)]}
      setRooms={setRooms} defaultRoomTemplate={INITIAL_ROOM_TEMPLATE} />);
    const trigger = screen.getByRole("button", { name: /1 Room, 2 Adults/ });
    fireEvent.click(trigger);
    let dialog = within(screen.getByRole("dialog", { name: "Tours rooms and guests" }));
    const summary = () => dialog.getByText(/Customize individual rooms, infants & child beds/);
    const details = () => summary().closest("details") as HTMLDetailsElement;
    expect(details().open).toBe(true);
    fireEvent.click(summary());
    expect(details().open).toBe(false);
    fireEvent.click(dialog.getByRole("button", { name: "Increase Adults" }));
    expect(details().open).toBe(false);
    fireEvent.click(summary());
    expect(details().open).toBe(true);
    expect(setRooms).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(setRooms).not.toHaveBeenCalled();
    fireEvent.click(trigger);
    dialog = within(screen.getByRole("dialog", { name: "Tours rooms and guests" }));
    expect(details().open).toBe(true);
    fireEvent.click(dialog.getByRole("button", { name: "Apply" }));
    expect(setRooms).toHaveBeenCalledWith([expect.objectContaining({ adults: 2, roomCount: 1 })]);
  });
});
