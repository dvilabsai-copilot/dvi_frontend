import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import SightseeingTemplates from "./SightseeingTemplates";

vi.mock("@/lib/api", () => ({ api: vi.fn() }));

const monday = {
  id: 5, templateKey: "monday", version: 1, active: true, status: "approved",
  definition: { start: 540, end: 1200, profile: { from: { name: "Madurai" }, to: { name: "Madurai" },
    weekday: 1, dayType: "sightseeing", vehicle: "active", exploreDestination: false, vias: [] } },
  reference: { quote: "DVI-REF", day: 2, date: "2026-12-28", draft: 12 },
  stops: [{ id: 1, name: "Temple" }, { id: 2, name: "Museum", preference: "morning" }],
  reuseCount: 1, cacheHits: 1, aiCallsAvoided: 1, estimatedSavingsUsd: null,
  approvedAt: null, approvedBy: 1, verification: null,
};

const cities = {
  from: ["Madurai", "Trichy"], to: ["Madurai", "Madurai Airport"], via: ["Karaikudi", "Pudukkottai"],
  routes: [
    { from: "Madurai", to: "Madurai Airport", via: null },
    { from: "Trichy", to: "Madurai", via: "Karaikudi" },
    { from: "Trichy", to: "Madurai Airport", via: "Pudukkottai" },
  ],
};

async function openMonday() {
  vi.mocked(api).mockResolvedValueOnce({ items: [{ latest: monday, approved: monday }], next: null })
    .mockResolvedValueOnce(cities).mockResolvedValueOnce([monday]);
  render(<SightseeingTemplates />);
  fireEvent.click(await screen.findByRole("button", { name: /Madurai.*Monday/ }));
  await screen.findByRole("list", { name: "Ordered hotspots" });
}

describe("Reusable sightseeing editor", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(api).mockReset();
  });

  it("combines route filters across pages and displays the approved day as a wrapped timeline", async () => {
    const routed = {
      ...monday,
      definition: { ...monday.definition, profile: { ...monday.definition.profile, from: { name: "Trichy" },
        vias: [{ name: "Karaikudi" }] } },
      verification: { source: "approved-ai-improvement", eligible: [], validation: { proposed: {
        road: { minutes: 17, km: 4.2 },
        stops: [{ id: 1, name: "Temple", kind: "visit", departPrevious: 540, arrive: 567, start: 575, end: 635, fallback: false }],
      } } },
    };
    const item = { latest: routed, approved: routed };
    vi.mocked(api).mockResolvedValueOnce({ items: [], next: null }).mockResolvedValueOnce(cities).mockResolvedValueOnce({ items: [item], next: 31 })
      .mockResolvedValueOnce([routed]).mockResolvedValueOnce({ items: [], next: null }).mockResolvedValueOnce({ items: [item], next: null });
    render(<SightseeingTemplates />);
    const filters = within(screen.getByRole("form", { name: "Search sightseeing templates" }));
    await screen.findByText("No matching plans.");
    const user = userEvent.setup();
    async function selectCity(label: string, term: string, city: string) {
      const trigger = filters.getByRole("button", { name: label });
      await user.click(trigger);
      const input = await screen.findByRole("combobox", { name: `Search ${label.toLowerCase()}` });
      await user.type(input, term);
      await user.click(await screen.findByRole("option", { name: city, exact: true }));
      await waitFor(() => expect(trigger).toHaveFocus());
    }
    await selectCity("From city", "tri", "Trichy");
    await selectCity("To city", "mad", "Madurai");
    await selectCity("Via city", "kara", "Karaikudi");
    fireEvent.click(filters.getByRole("button", { name: "Search plans" }));
    expect(api).toHaveBeenLastCalledWith("sightseeing-templates?from=Trichy&to=Madurai&via=Karaikudi&exact=1", expect.anything());

    fireEvent.click(await screen.findByRole("button", { name: /Trichy.*Day 2.*Monday.*Karaikudi/ }));
    const timeline = within(await screen.findByRole("region", { name: "Saved template timeline" }));
    expect(timeline.getByRole("heading", { name: "Day 2 · Monday" })).toBeVisible();
    expect(timeline.getByText("Travel to Temple")).toBeVisible();
    expect(timeline.getByText("09:00–09:27")).toBeVisible();
    expect(timeline.getByText("09:35–10:35")).toBeVisible();
    expect(timeline.getByText("17 min driving · 4.2 km")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Older plans" }));
    expect(api).toHaveBeenLastCalledWith("sightseeing-templates?from=Trichy&to=Madurai&via=Karaikudi&exact=1&before=31", expect.anything());
    await screen.findByText("No matching plans.");
    fireEvent.click(filters.getByRole("button", { name: "Clear filters" }));
    expect(api).toHaveBeenLastCalledWith("sightseeing-templates?", expect.anything());
    expect(filters.getByRole("button", { name: "Via city" })).toHaveTextContent("Any city");
    await screen.findByRole("button", { name: /Trichy.*Monday/ });
  });

  it("restores all selected cities and opens the template from a direct link", async () => {
    const url = window.location.href;
    window.history.replaceState({}, "", "?from=Trichy&to=Madurai&via=Karaikudi&version=5");
    try {
      vi.mocked(api).mockResolvedValueOnce({ items: [{ latest: monday, approved: monday }], next: null })
        .mockResolvedValueOnce(cities).mockResolvedValueOnce([monday]);
      render(<SightseeingTemplates />);
      expect(await screen.findByRole("region", { name: "Saved template timeline" })).toBeVisible();
      expect(api).toHaveBeenCalledWith("sightseeing-templates?from=Trichy&to=Madurai&via=Karaikudi&exact=1", expect.anything());
      expect(screen.getByRole("button", { name: "Via city" })).toHaveTextContent("Karaikudi");
    } finally {
      window.history.replaceState({}, "", url);
    }
  });

  it("clears downstream selections and shows only cities matching the current route", async () => {
    const url = window.location.href;
    window.history.replaceState({}, "", "?from=Trichy&to=Madurai&via=Karaikudi");
    try {
      vi.mocked(api).mockResolvedValueOnce({ items: [], next: null }).mockResolvedValueOnce(cities)
        .mockResolvedValueOnce({ items: [], next: null });
      render(<SightseeingTemplates />);
      const user = userEvent.setup();
      const filters = within(screen.getByRole("form", { name: "Search sightseeing templates" }));
      const from = filters.getByRole("button", { name: "From city" });
      const to = filters.getByRole("button", { name: "To city" });
      const via = filters.getByRole("button", { name: "Via city" });
      await waitFor(() => expect(to).toBeEnabled());
      expect(to).toHaveTextContent("Madurai");
      expect(via).toHaveTextContent("Karaikudi");

      await user.click(to);
      await user.click(await screen.findByRole("option", { name: "Madurai Airport" }));
      await waitFor(() => expect(to).toHaveFocus());
      expect(via).toHaveTextContent("Any city");
      await user.click(via);
      expect(await screen.findByRole("option", { name: "Pudukkottai" })).toBeVisible();
      expect(screen.queryByRole("option", { name: "Karaikudi" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("option", { name: "Pudukkottai" }));
      await waitFor(() => expect(via).toHaveFocus());

      await user.click(from);
      await user.click(await screen.findByRole("option", { name: "Madurai", exact: true }));
      await waitFor(() => expect(from).toHaveFocus());
      expect(to).toHaveTextContent("Any city");
      expect(via).toHaveTextContent("Any city");

      await user.click(to);
      expect(await screen.findByRole("option", { name: "Madurai Airport" })).toBeVisible();
      expect(screen.queryByRole("option", { name: "Madurai", exact: true })).not.toBeInTheDocument();
      await user.click(screen.getByRole("option", { name: "Madurai Airport" }));
      await waitFor(() => expect(to).toHaveFocus());
      await user.click(via);
      expect(await screen.findByRole("option", { name: "Any city" })).toBeVisible();
      expect(screen.queryByRole("option", { name: /Karaikudi|Pudukkottai/ })).not.toBeInTheDocument();
      await user.click(screen.getByRole("option", { name: "Any city" }));
      await waitFor(() => expect(via).toHaveFocus());

      await user.click(filters.getByRole("button", { name: "Search plans" }));
      expect(api).toHaveBeenLastCalledWith("sightseeing-templates?from=Madurai&to=Madurai+Airport&exact=1", expect.anything());
    } finally {
      window.history.replaceState({}, "", url);
    }
  });

  it("reorders from a dedicated drag handle and saves a draft version with the approved order intact", async () => {
    await openMonday();
    const timeline = within(screen.getByRole("region", { name: "Saved template timeline" }));
    expect(timeline.getByText("Temple")).toBeVisible();
    expect(timeline.getByText("Recalculate with DVi to see visit and transfer times.")).toBeVisible();
    const rows = within(screen.getByRole("list", { name: "Ordered hotspots" })).getAllByRole("listitem");
    const dataTransfer = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(screen.getByTitle("Drag Museum"), { dataTransfer });
    fireEvent.dragOver(rows[0], { dataTransfer });
    fireEvent.drop(rows[0], { dataTransfer });
    expect(screen.getByText("1. Museum")).toBeVisible();
    vi.mocked(api).mockResolvedValueOnce({ id: 6 }).mockResolvedValueOnce({ items: [], next: null })
      .mockResolvedValueOnce([{ ...monday, id: 6, version: 2, active: false, status: "draft", stops: [...monday.stops].reverse() }, monday]);
    fireEvent.click(screen.getByRole("button", { name: "Save new version" }));
    expect(await screen.findByText("New version saved.")).toBeVisible();
    expect(vi.mocked(api).mock.calls[3]).toEqual(["sightseeing-templates/5/versions", expect.objectContaining({
      body: { stops: [{ id: 2, preference: "morning" }, { id: 1 }] },
    })]);
    expect(screen.getByRole("option", { name: "v1 · Approved" })).toBeVisible();
  });

  it("checks the displayed alternate date without triggering AI or changing the reference", async () => {
    await openMonday();
    fireEvent.click(screen.getByText("Check against another quotation"));
    const form = within(screen.getByRole("form", { name: "Cross-quotation validation" }));
    fireEvent.change(form.getByLabelText("Quotation"), { target: { value: "DVI-OTHER" } });
    fireEvent.change(form.getByLabelText("Day"), { target: { value: "4" } });
    fireEvent.change(form.getByLabelText("Date"), { target: { value: "2027-01-18" } });
    vi.mocked(api).mockResolvedValueOnce({ quote: "DVI-OTHER", day: 4, date: "2027-01-18", eligible: [], orderFits: false,
      validation: { status: "conflict", blockers: [], warnings: [], skipped: [], proposed: null } });
    fireEvent.click(screen.getByRole("button", { name: "Check current day" }));
    await waitFor(() => expect(api).toHaveBeenLastCalledWith("sightseeing-templates/5/check", expect.objectContaining({
      body: { quote: "DVI-OTHER", day: 4, date: "2027-01-18" },
    })));
    expect(await screen.findByText(/DVI-OTHER.*2027-01-18/)).toBeVisible();
  });
});
