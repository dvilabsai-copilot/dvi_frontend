import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

async function openMonday() {
  vi.mocked(api).mockResolvedValueOnce({ items: [{ latest: monday, approved: monday }], next: null })
    .mockResolvedValueOnce([monday]);
  render(<SightseeingTemplates />);
  fireEvent.click(await screen.findByRole("button", { name: /Madurai.*Monday/ }));
  await screen.findByRole("list", { name: "Ordered hotspots" });
}

describe("Reusable sightseeing editor", () => {
  beforeEach(() => vi.mocked(api).mockReset());

  it("reorders from a dedicated drag handle and saves a draft version with the approved order intact", async () => {
    await openMonday();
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
    expect(vi.mocked(api).mock.calls[2]).toEqual(["sightseeing-templates/5/versions", expect.objectContaining({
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
