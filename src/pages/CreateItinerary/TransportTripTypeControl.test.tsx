// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransportTripTypeControl } from "./TransportTripTypeControl";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Trip Type selection", () => {
  it("keeps explicit modes gated by default", () => {
    const onChange = vi.fn();
    render(<TransportTripTypeControl value="outstation" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Tour" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /Local/ }).hasAttribute("disabled")).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(["local", "transfer"] as const)("preserves %s on render and switches without a browser popup", (mode) => {
    const onChange = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<TransportTripTypeControl value={mode} onChange={onChange} explicitModesEnabled />);
    expect(screen.getByRole("button", { name: mode === "local" ? "Local" : "One Way" }).getAttribute("aria-pressed")).toBe("true");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tour" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith("outstation");
  });
});
