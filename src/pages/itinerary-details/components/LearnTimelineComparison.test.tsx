import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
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
  expect(within(screen.getByRole("region", { name: "Day 2 DVi system proposal" })).getByText("Botanical Garden")).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Day 2 AI-reviewed proposal (not saved)" })).getByText("Gandhi Museum")).toBeVisible();
  expect(screen.getByText(/91.9 to 92.2 km/)).toBeVisible();
  expect(screen.getByText(/proposal increases driving distance/)).toBeVisible();
});
