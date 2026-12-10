// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TransportTripTypeControl } from "./TransportTripTypeControl";
import type { TransportTripType } from "./helpers/useTransportTripRouting";

afterEach(cleanup);
describe("TransportTripTypeControl", () => {
  it("shows the three controlled buttons and keeps exactly one active", () => {
    function Example() {
      const [mode, setMode] = useState<TransportTripType>("outstation");
      return <TransportTripTypeControl value={mode} onChange={setMode} />;
    }
    render(<Example />);
    const group = screen.getByRole("group", { name: "Trip Type" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(["Local", "Out Station", "One Way"]);
    expect(buttons[1].getAttribute("aria-pressed")).toBe("true");
    for (const button of [buttons[0], buttons[2], buttons[1]]) {
      fireEvent.click(button);
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(buttons.filter((item) => item.getAttribute("aria-pressed") === "true")).toHaveLength(1);
    }
  });
  it("never submits the booking form", () => {
    let submits = 0;
    render(<form onSubmit={(event) => { event.preventDefault(); submits++; }}>
      <TransportTripTypeControl partnerLocked value="transfer" onChange={() => undefined} />
    </form>);
    const button = screen.getByRole("button", { name: "One Way" });
    fireEvent.click(button);
    expect(button.getAttribute("type")).toBe("button");
    expect(submits).toBe(0);
  });
});
