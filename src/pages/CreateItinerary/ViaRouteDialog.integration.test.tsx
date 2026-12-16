// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
const toggle = () => screen.getByRole("button", { name: /Expand or collapse matching hotspots for Kanchi/i });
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
  it("does not collapse on pointerdown; completes Add and preserves selected hotspots", async () => {
    const p = props(); render(<ViaRouteDialog {...p} />);
    fireEvent.click(toggle());
    const checkbox = await screen.findByRole("checkbox", { name: "Select Temple" });
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.queryByText("Priority 1")).toBeNull();
    fireEvent.pointerDown(add());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    fireEvent.pointerUp(add()); fireEvent.click(add());
    expect(screen.getAllByRole("combobox")).toHaveLength(2);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle());
    expect(screen.getByRole("checkbox", { name: "Select Temple" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], { "1": [11] });
  });
  it("keeps keyboard activation working when another button collapses hotspots", async () => {
    const user = userEvent.setup(); render(<ViaRouteDialog {...props()} />);
    fireEvent.click(toggle());
    await screen.findByRole("checkbox", { name: "Select Temple" });
    add().focus();
    await user.keyboard("{Enter}");
    expect(screen.getAllByRole("combobox")).toHaveLength(2);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });
  it("shows unavailable saved selections even collapsed and expands on Submit", async () => {
    const p = props(); render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": [99] }} />);
    await screen.findByText(/Some saved hotspots are no longer linked/);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(p.onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Clear unavailable" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], {});
  });
  it("keeps blocked saved hotspot load errors visible and retryable", async () => {
    mocks.list.mockRejectedValueOnce(new Error("offline"));
    render(<ViaRouteDialog {...props()} initialHotspotSelections={{ "1": [11] }} />);
    await screen.findByText(/Saved hotspots could not be verified/);
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Show affected hotspots" }));
    const panel = screen.getByRole("region", { name: /Matching Hotspots for Kanchi/ });
    fireEvent.click(within(panel).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Select Temple" })).toBeChecked());
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });
  it("does not create another row once every option is selected", async () => {
    render(<ViaRouteDialog {...props()} routes={[route]} />);
    fireEvent.click(add());
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByText(/No more Via Routes available/)).toBeVisible();
  });
  it.each([1, 8])("role %s shows top priority values and allows extra hotspot selection", async role => {
    mocks.role = role; const p = props();
    mocks.list.mockResolvedValue([
      { ...hotspot, id: "11", name: "Priority One", priority: 1 },
      { ...hotspot, id: "12", name: "Priority Two", priority: 2 },
      { ...hotspot, id: "13", name: "Priority Three A", priority: 3 },
      { ...hotspot, id: "14", name: "Priority Three B", priority: 3 },
      { ...hotspot, id: "15", name: "Priority Four", priority: 4 },
      { ...hotspot, id: "16", name: "Unranked", priority: 0 },
    ]);
    render(<ViaRouteDialog {...p} />); fireEvent.click(toggle());
    const first = await screen.findByRole("checkbox", { name: "Select Priority One" });
    expect(first).not.toBeChecked();
    expect(within(screen.getByRole("group", { name: "Choose matching hotspots" })).getAllByRole("checkbox")).toHaveLength(4);
    expect(screen.queryByRole("checkbox", { name: "Select Priority Four" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Select Visible" }));
    expect(first).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: /Add More Hotspots/ }));
    const extra = screen.getByRole("checkbox", { name: "Select Priority Four" });
    expect(extra).not.toBeChecked(); fireEvent.click(extra); expect(extra).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Show Only Top Priorities" }));
    expect(screen.queryByRole("checkbox", { name: "Select Priority Four" })).toBeNull();
    expect(screen.getByText(/1 additional selected hotspot preserved/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], { "1": [11, 12, 13, 14, 15] });
  });
  it.each([1, 8])("role %s reopens saved additional selection without losing it", async role => {
    mocks.role = role; const p = props();
    mocks.list.mockResolvedValue([{ ...hotspot, id: "11", name: "Top", priority: 1 }, { ...hotspot, id: "15", name: "Extra", priority: 5 }]);
    render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": [15] }} />);
    fireEvent.click(toggle()); await screen.findByRole("checkbox", { name: "Select Top" });
    expect(screen.getByText(/1 additional selected hotspot preserved/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Add More Hotspots/ }));
    expect(screen.getByRole("checkbox", { name: "Select Extra" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], { "1": [15] });
  });
  it.each([4, 6])("does not add hotspots selection permissions to role %s", role => {
    mocks.role = role; render(<ViaRouteDialog {...props()} />);
    expect(screen.queryByRole("button", { name: /Expand or collapse matching hotspots/ })).toBeNull();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it.each([1, 8])("role %s refuses more than 25 unique selections without silently truncating", async role => {
    mocks.role = role; const p = props();
    mocks.list.mockResolvedValue(Array.from({ length: 26 }, (_, i) => ({ ...hotspot, id: String(i + 101), name: "Limit stop " + (i + 1), priority: 1 })));
    render(<ViaRouteDialog {...p} />); fireEvent.click(toggle());
    const first = await screen.findByRole("checkbox", { name: "Select Limit stop 1" });
    fireEvent.click(screen.getByRole("button", { name: "Select Visible" }));
    expect(screen.getByText(/Select at most 25 hotspots for one day/)).toBeVisible();
    expect(first).not.toBeChecked();
    for (let i = 1; i <= 25; i++) fireEvent.click(screen.getByRole("checkbox", { name: "Select Limit stop " + i, exact: true }));
    const last = screen.getByRole("checkbox", { name: "Select Limit stop 26", exact: true });
    fireEvent.click(last); expect(last).not.toBeChecked();
    expect(screen.getByText("25 / 25 unique hotspots selected for this day")).toBeVisible();
    fireEvent.click(first); fireEvent.click(last); expect(last).toBeChecked();
    expect(screen.getByText("25 / 25 unique hotspots selected for this day")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledTimes(1);
    expect(p.onSubmit.mock.calls[0][1]["1"]).toHaveLength(25);
  });
  it.each([1, 8])("role %s Clear Visible preserves hidden saved selections", async role => {
    mocks.role = role; const p = props();
    mocks.list.mockResolvedValue([{ ...hotspot, id: "11", name: "Top", priority: 1 }, { ...hotspot, id: "15", name: "Extra", priority: 5 }]);
    render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": [11, 15] }} />);
    fireEvent.click(toggle());
    const top = await screen.findByRole("checkbox", { name: "Select Top" });
    expect(top).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Clear Visible" }));
    expect(top).not.toBeChecked();
    expect(screen.getByText(/1 additional selected hotspot preserved/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Add More Hotspots/ }));
    expect(screen.getByRole("checkbox", { name: "Select Extra" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(p.onSubmit).toHaveBeenCalledWith([route], { "1": [15] });
  });
  it("blocks an over-limit restored day until the count is reduced", async () => {
    const p = props(); const ids = Array.from({length: 26}, (_, i) => i + 101);
    mocks.list.mockResolvedValue(ids.map(id => ({ ...hotspot, id: String(id), name: "Saved stop " + id, priority: 1 })));
    render(<ViaRouteDialog {...p} initialHotspotSelections={{ "1": ids }} />);
    fireEvent.click(toggle());
    const first = await screen.findByRole("checkbox", { name: "Select Saved stop 101" });
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    fireEvent.click(first);
    expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
  });
});
