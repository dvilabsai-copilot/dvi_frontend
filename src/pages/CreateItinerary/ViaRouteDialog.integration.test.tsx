// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ViaRouteDialog } from "./ViaRouteDialog";
const mocks = vi.hoisted(() => ({ role: 1, list: vi.fn(), api: vi.fn() }));
vi.mock("@/services/accessControl", () => ({ getAuthenticatedRoleId: () => mocks.role, isTravelExpertUIAccount: () => mocks.role === 8 }));
vi.mock("@/services/hotspotService", () => ({ hotspotService: { listHotspots: mocks.list } }));
vi.mock("@/lib/api", () => ({ api: mocks.api }));
vi.mock("./TravelExpertViaRouteCreator", () => ({ TravelExpertViaRouteCreator: () => null }));
const route = { id: "1", label: "Kanchi" };
const other = { id: "2", label: "Vellore" };
const activeRoute = { day: 2, date: "11/12/2026", source: "Chennai", next: "Bengaluru", initialSelected: [] };
const hotspot = { id: "11", name: "Temple", places: ["Kanchi"], toPlaces: [], priority: 1 };
const props = () => ({ open: true, onOpenChange: vi.fn(), routes: [route, other], loading: false, activeRoute, onSubmit: vi.fn(), initialIds: ["1"] });
const add = () => screen.getByRole("button", { name: "Add another via route" });
beforeEach(() => { mocks.role = 1; mocks.list.mockReset().mockResolvedValue([hotspot]); mocks.api.mockReset(); });
afterEach(cleanup);
describe("Via Route dialog regression", () => {
  it.each([8, 1, 6, 4])("distinguishes an empty response and no extra dropdown for role %s", async role => {
    mocks.role = role;
    render(<ViaRouteDialog {...props()} routes={[]} initialIds={[]} />);
    fireEvent.click(add());
    expect(screen.getByRole("alert")).toHaveTextContent(/No Via Routes available/);
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByText(/choose a Via Route in the existing empty row first/i)).toBeNull();
  });
  it.each([8, 1, 6, 4])("shows retry instead of empty guidance and disables Submit for role %s", role => {
    mocks.role = role;
    const retry = vi.fn(); const p = props();
    render(<ViaRouteDialog {...p} routes={[]} routesLoadError="Via Routes could not be loaded. Check the connection and retry." onRetryRoutes={retry} />);
    expect(screen.queryByText(/No Via Routes available/)).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry Via Routes" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(p.onSubmit).not.toHaveBeenCalled();
  });
  it("does not create another row once every option is selected", async () => {
    render(<ViaRouteDialog {...props()} routes={[route]} />);
    fireEvent.click(add());
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByText(/No more Via Routes available/)).toBeVisible();
  });
  it.each([1, 8, 4, 6])("role %s has route controls but no hotspot picker or hotspot API request", role => {
    mocks.role = role; const p = props(); render(<ViaRouteDialog {...p} />);
    expect(screen.getByRole("combobox")).toBeVisible();
    expect(screen.queryByText("Matching Hotspots")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText(/unique hotspots selected/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Add More Hotspots|Select Visible|Clear Visible/ })).toBeNull();
    expect(mocks.list).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], {});
  });
  it.each([1, 8])("role %s retains existing saved groups for the unchanged Via Route without a master-list request", role => {
    mocks.role = role; const p = props();
    const saved = { "1": [11, 15], "2": [99] };
    render(<ViaRouteDialog {...p} initialHotspotSelections={saved} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], { "1": [11, 15] });
    expect(saved).toEqual({ "1": [11, 15], "2": [99] });
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it.each([1, 8])("role %s removes a saved group only when its Via Route is removed", role => {
    mocks.role = role; const p = props();
    render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": [11] }} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove this via route" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([], {});
  });
  it("adds a route row with keyboard activation without changing saved hotspot IDs", async () => {
    const p = props(); const user = userEvent.setup();
    render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": [11] }} />);
    add().focus(); await user.keyboard("{Enter}");
    expect(screen.getAllByRole("combobox")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], { "1": [11] });
  });
  it("retains the Travel Expert route-distance validation", () => {
    mocks.role = 8; const p = props();
    const originalScroll = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = vi.fn();
    try {
      render(<ViaRouteDialog {...p} validationError="450 km/day limit exceeded" />);
      expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
      expect(p.onSubmit).not.toHaveBeenCalled();
    } finally { HTMLElement.prototype.scrollIntoView = originalScroll; }
  });
  it.each([1, 8])("role %s can recover invalid legacy choices only after explicit consent", role => {
    mocks.role = role; const p = props(); const saved = { "1": [11, 999] };
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      render(<ViaRouteDialog {...p} initialHotspotSelections={saved} />);
      fireEvent.click(screen.getByRole("button", { name: "Use automatic sightseeing" }));
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
      expect(p.onSubmit).toHaveBeenLastCalledWith([route], saved);
      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole("button", { name: "Use automatic sightseeing" }));
      expect(screen.getByRole("status")).toHaveTextContent(/replace saved hotspot choices/);
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
      expect(p.onSubmit).toHaveBeenLastCalledWith([route], saved);
      fireEvent.click(screen.getByRole("button", { name: "Use automatic sightseeing" }));
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
      expect(p.onSubmit).toHaveBeenLastCalledWith([route], {});
      expect(saved).toEqual({ "1": [11, 999] });
    } finally { confirm.mockRestore(); }
  });
  it("requires explicit day-level AUTO consent for a newly added Via Route", async () => {
    const p = props(); const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    // jsdom does not implement scrollIntoView; Radix Select uses it when focusing an option.
    // Keep the real Select and keyboard interaction, and restore the original descriptor.
    const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    try {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
        configurable: true, writable: true, value: vi.fn(),
      });
      render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": [11] }} />);
      fireEvent.click(add());
      // Radix Select keyboard navigation avoids pointer-capture dependencies in jsdom.
      const second = screen.getAllByRole("combobox")[1];
      second.focus(); await user.keyboard("{Enter}");
      const option = await screen.findByRole("option", { name: "Vellore" });
      option.focus(); await user.keyboard("{Enter}");
      expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
      expect(screen.getByText(/Use automatic sightseeing before adding/)).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Use automatic sightseeing" }));
      expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
      expect(p.onSubmit).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole("button", { name: "Use automatic sightseeing" }));
      expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
      expect(p.onSubmit).toHaveBeenCalledWith([route, other], {});
    } finally {
      confirm.mockRestore();
      if (originalScroll) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScroll);
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      }
    }
  });
  it.each([4, 6])("role %s never gets legacy mode recovery controls", role => {
    mocks.role = role; render(<ViaRouteDialog {...props()} initialHotspotSelections={{ "1": [11] }} />);
    expect(screen.queryByRole("button", { name: "Use automatic sightseeing" })).toBeNull();
  });
});
