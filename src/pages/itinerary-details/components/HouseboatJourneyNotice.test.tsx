import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HouseboatJourneyNotice } from "./HouseboatJourneyNotice";

describe("HouseboatJourneyNotice", () => {
  it("explains why sightseeing is not scheduled on each houseboat day", () => {
    const html = renderToStaticMarkup(<><HouseboatJourneyNotice preferHouseboats hasSightseeing={false} /><HouseboatJourneyNotice preferHouseboats hasSightseeing={false} /></>);
    expect(html.match(/data-dvi-houseboat-journey-notice/g)).toHaveLength(2);
    expect(html).toContain("Enjoy Your Houseboat Experience");
    expect(html).toContain("Additional sightseeing is not scheduled");
  });
  it("does not display on normal or unspecified days", () => {
    expect(renderToStaticMarkup(<HouseboatJourneyNotice preferHouseboats={false} hasSightseeing={false} />)).toBe("");
    expect(renderToStaticMarkup(<HouseboatJourneyNotice hasSightseeing={false} />)).toBe("");
  });
  it("does not claim sightseeing is absent when an attraction is scheduled", () => {
    expect(renderToStaticMarkup(<HouseboatJourneyNotice preferHouseboats hasSightseeing />)).toBe("");
  });
});
