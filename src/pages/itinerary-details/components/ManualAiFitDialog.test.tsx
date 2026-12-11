import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ManualAiFitDialog, type ManualFitResult } from "./ManualAiFitDialog";

const day = { day: 1, entry: 0, parking: 100, arrival: 700, target: 900, timeline: [
  { kind: "Drive", name: "Temple", start: 540, end: 556, km: 5.1 },
  { kind: "Visit", name: "Temple", start: 556, end: 676, km: null },
]};
const result: ManualFitResult = { fits: true, reasons: [], order: [{ id: 208, name: "Temple" }], removed: [],
  review: { id: 99, state: "ready", after: [day], before: [day] } };
const preview = (data: ManualFitResult) => <ManualAiFitDialog name="Temple" selectedId={208} planId={1} result={data} onClose={() => {}} />;

it("shows the validated route first, marks only the visit and states when nothing is removed", () => {
  render(preview(result));
  const cards = within(screen.getByRole("region", { name: "Day 1 proposed route" })).getAllByRole("listitem");
  expect(within(cards[0]).getByText("Travel to Temple")).toBeVisible();
  expect(within(cards[0]).getByText("09:00–09:16 · 5.1 km")).toBeVisible();
  expect(within(cards[0]).queryByText("INSERTED")).toBeNull();
  expect(within(cards[1]).getByText("INSERTED")).toBeVisible();
  expect(screen.getByText("No hotspots removed.")).toBeVisible();
  expect(screen.getByRole("button", {name: "Confirm this route"})).toBeEnabled();
});
it("lists actual replacements and requires acknowledgment before confirmation", () => {
  render(preview({ ...result, removed: ["Garden"] }));
  const removals = within(screen.getByRole("region", {name: "Hotspots removed to fit this visit"}));
  expect(removals.getByText("Garden")).toBeVisible();
  const confirm = screen.getByRole("button", {name: "Confirm this route"});
  expect(confirm).toBeDisabled();
  fireEvent.click(removals.getByRole("checkbox"));
  expect(confirm).toBeEnabled();
});
it("keeps an unsuccessful attempt out of the proposed route diagram", () => {
  render(preview({fits: false, reasons: ["Closed"], order: result.order}));
  expect(screen.getByText("Closed")).toBeVisible();
  expect(screen.queryByText("No hotspots removed.")).toBeNull();
  expect(screen.queryByRole("button", {name: "Confirm this route"})).toBeNull();
});
