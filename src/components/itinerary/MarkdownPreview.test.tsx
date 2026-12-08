import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { MarkdownPreview } from "./MarkdownPreview";

it("renders Learn changes with table headers and keeps escaped pipes within the hotspot name", () => {
  render(<MarkdownPreview showTables markdown={[
    "## Day 2", "| Hotspot | Change | Reason |", "| --- | --- | --- |",
    "| Museum \\| Gallery | added | Fits the available opening window. |", "", "**After**",
  ].join("\n")} />);
  const changes = screen.getByRole("table", { name: "Sightseeing changes" });
  expect(within(changes).getByRole("columnheader", { name: "Hotspot" })).toBeInTheDocument();
  expect(within(changes).getByRole("cell", { name: "Museum | Gallery" })).toBeInTheDocument();
  expect(screen.getByText("After")).toBeInTheDocument();
});
