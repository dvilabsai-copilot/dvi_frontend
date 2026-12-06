import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { DailyOptimization } from "./DailyOptimization";

vi.mock("@/lib/api", () => ({ api: vi.fn(), isImpersonationBrowserSession: () => false }));
vi.mock("@/services/accessControl", () => ({ getAuthenticatedRoleId: () => 1 }));

const options = [
  { id: 1, name: "Museum", duration: 60, preference: null, priority: 1, detourKm: 2, detourMinutes: 9 },
  { id: 2, name: "Garden", duration: 45, preference: null, priority: 2, detourKm: 3, detourMinutes: 12 },
];

function result(order: number[], date: string, revision = false) {
  const requested = order.map(id => ({ id, preference: null }));
  return {
    id: revision ? 2 : 1, rootId: 1, reused: false, revision, source: "ai", date, savedDate: "2026-12-16",
    origin: "City airport", destination: "Selected hotel", start: 600, deadline: 1200, departureKind: null,
    departure: null, lunch: true, via: [], fixed: [], eligible: options, ineligible: [],
    recommendation: { sequence: [], additional: [], alternatives: [] }, autoAdded: [], rejectedSuggestions: [],
    usage: null, apiRequests: revision ? 0 : 1,
    validation: { status: "fits", requested, skipped: [], blockers: [], warnings: [], direct: null,
      saved: { stops: [], discrepancies: [], arrival: 1050, scheduledDriveMinutes: 180, road: null },
      proposed: { arrival: 1000, stops: [], road: null, bufferedDriveMinutes: 160 },
    },
  };
}

describe("Daily optimization editor", () => {
  it("submits a drag as a draft revision and shows the returned order with zero API calls", async () => {
    vi.mocked(api).mockReset().mockResolvedValueOnce(result([1, 2], "2026-12-16"))
      .mockResolvedValueOnce(result([2, 1], "2026-12-16", true));
    render(<DailyOptimization quoteId="DVI-TEST" day={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Optimize Day with AI" }));
    fireEvent.click(screen.getByRole("button", { name: "Generate or reuse draft" }));
    const handle = await screen.findByTitle("Drag Museum");
    const target = within(screen.getByRole("region", { name: "Editable hotspot order" })).getAllByRole("listitem")[1];
    const dataTransfer = { setData: vi.fn(), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(handle, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    expect(await screen.findByText("Draft revision saved")).toBeVisible();
    expect(screen.getByText("0 new API requests")).toBeVisible();
    expect(vi.mocked(api).mock.calls[1][0]).toContain("/drafts/1/revisions");
    expect(vi.mocked(api).mock.calls[1][1]?.body).toEqual({ stops: [{ id: 2, preference: null }, { id: 1, preference: null }] });
    expect(screen.getByText("1. Garden")).toBeVisible();
  });

  it("submits an alternate date without changing the saved travel date", async () => {
    vi.mocked(api).mockReset().mockResolvedValueOnce(result([1, 2], "2026-12-21"));
    render(<DailyOptimization quoteId="DVI-TEST" day={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Optimize Day with AI" }));
    fireEvent.change(screen.getByLabelText("Preview date"), { target: { value: "2026-12-21" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate or reuse draft" }));
    expect(await screen.findByText(/21 Dec 2026.*Alternate date preview/)).toBeVisible();
    expect(vi.mocked(api).mock.calls[0][1]?.body).toEqual({ regenerate: false, previewDate: "2026-12-21" });
  });

  it("opens a saved draft and recalculates with DVi without requesting AI generation", async () => {
    vi.mocked(api).mockReset().mockResolvedValueOnce({ ...result([1], "2026-12-16"), reused: true, apiRequests: 0 })
      .mockResolvedValueOnce({ ...result([1, 2], "2026-12-16", true), recalculated: true });
    render(<DailyOptimization quoteId="DVI-TEST" day={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Optimize Day with AI" }));
    fireEvent.click(screen.getByRole("button", { name: "Open saved draft" }));
    expect(await screen.findByText("Saved draft reused")).toBeVisible();
    expect(vi.mocked(api).mock.calls[0][1]?.method).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Recalculate with DVi" }));
    expect(await screen.findByText("Recalculated from saved draft")).toBeVisible();
    expect(screen.getByText("0 new API requests")).toBeVisible();
    expect(vi.mocked(api).mock.calls[1][0]).toContain("/drafts/1/recalculate");
  });
});
