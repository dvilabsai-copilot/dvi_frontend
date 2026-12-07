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
