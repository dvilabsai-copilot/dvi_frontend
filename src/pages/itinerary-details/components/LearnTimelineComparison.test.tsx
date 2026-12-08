import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { MarkdownPreview } from "@/components/itinerary/MarkdownPreview";
import { LearnTimelineComparison } from "./LearnTimelineComparison";

it("shows DVi above the unsaved AI proposal and explains the comparison", () => {
  const garden = { id: 1, kind: "visit", name: "Botanical Garden", start: 600, end: 660, fixed: false, priority: 2 };
  const museum = { ...garden, id: 2, name: "Gandhi Museum" };
  const { container } = render(<LearnTimelineComparison comparison={{
    decisionId: 241, saved: false, rolledBack: false, reason: "Estimated driving time ties and the proposal increases driving distance.",
    before: { minutes: 119, km: 91.9 }, after: { minutes: 119, km: 92.2 },
    days: [{ day: 2, date: "2026-12-29", rules: true, changes: [],
      baseline: { road: null, stops: [garden] }, reviewed: { road: null, stops: [museum] } }],
  }} />);
  const ordered = [...container.querySelectorAll("h3")].map(node => node.textContent);
  expect(ordered).toEqual(["DVi system proposal", "AI-reviewed proposal (not saved)", "Why the saved itinerary was kept"]);
  const baseline = screen.getByRole("region", { name: "Day 2 DVi system proposal" });
  expect(within(baseline).getByRole("listitem")).toHaveTextContent("Botanical Garden");
  expect(baseline).not.toHaveClass("overflow-x-auto");
  expect(within(screen.getByRole("region", { name: "Day 2 AI-reviewed proposal (not saved)" })).getByText("Gandhi Museum")).toBeVisible();
  expect(screen.getByText(/91.9 to 92.2 km/)).toBeVisible();
  expect(screen.getByText(/proposal increases driving distance/)).toBeVisible();
});

it("shows the three actual alternatives and the persisted rules winner independently", () => {
  const stop = { id: 1, kind: "visit", name: "Garden", start: 600, end: 660, fixed: false, priority: 2 };
  const original = { road: { minutes: 60, km: 23 }, stops: [{ ...stop, name: "Original visit" }] };
  const rules = { road: { minutes: 40, km: 18 }, stops: [stop] };
  const ai = { road: { minutes: 50, km: 21 }, stops: [{ ...stop, name: "AI suggestion" }] };
  render(<LearnTimelineComparison comparison={{
    decisionId: 300, saved: true, rolledBack: false, winner: "rules", candidateSource: "ai",
    reason: "DVi rules reduced driving.", before: original.road, after: rules.road,
    days: [{ day: 1, date: "2026-12-20", rules: true, changes: [], baseline: rules, reviewed: rules,
      savedBefore: original, deterministic: rules, candidate: ai, persisted: rules }],
  }} />);
  expect(screen.getByText(/DVi rules selected/)).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Day 1 Previously saved itinerary" })).getByText("Original visit")).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Day 1 AI-assisted proposal" })).getByText("AI suggestion")).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Day 1 Saved itinerary" })).getByText("Garden")).toBeVisible();
  expect(screen.getByText("50 min driving · 21.0 km")).toBeVisible();
});

it("lets Learn history fit the dialog and supplies labels for stacked table cells", () => {
  render(<MarkdownPreview showTables fitWidth markdown={[
    "| Hotspot | Change | Before | After | Reason |",
    "| --- | --- | --- | --- | --- |",
    "| Gandhi Museum | moved | Day 1 | Day 2 | Fits the required opening window. |",
  ].join("\n")} />);
  const table = screen.getByRole("table", { name: "Sightseeing changes" });
  expect(table).not.toHaveClass("min-w-[38rem]");
  const reason = within(table).getByRole("cell", { name: "Fits the required opening window." });
  expect(within(reason).getByText("Reason")).toBeInTheDocument();
});

it("identifies an unvalidated saved itinerary as a blocked comparison", () => {
  const baselineIssue = "The saved travel time could not be verified.";
  render(<LearnTimelineComparison comparison={{
    decisionId: 315, saved: false, rolledBack: false, winner: "saved", candidateSource: "reuse",
    baselineIssue, reason: `No proposal passed current validation. ${baselineIssue}`,
    before: null, after: null, days: [],
  }} />);
  expect(screen.getByText("Comparison #315 · No plan passed validation")).toBeVisible();
  expect(screen.getByText("Why the saved itinerary was kept")).toBeVisible();
});
