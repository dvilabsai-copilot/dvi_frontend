import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shouldShowTravelExpertInlineHeader as visible } from "./travelExpertInlineHeaderPolicy";

const defaults = { isLatest: true, compact: true, viewportWidth: 1365 };

describe("Travel Expert Latest Itinerary compact header", () => {
  it("shows Booking ID and trip cost inline in the scrolled desktop header", () => {
    expect(visible(defaults)).toBe(true);
    expect(visible({ ...defaults, viewportWidth: 1280 })).toBe(true);
  });

  it.each([320, 375, 767, 1024, 1279])(
    "keeps the original trip and guest summary cards at %ipx", (viewportWidth) => {
      expect(visible({ ...defaults, viewportWidth })).toBe(false);
    },
  );

  it("keeps normal, confirmed, embedded and hidden summaries unaffected", () => {
    expect(visible({ ...defaults, compact: false })).toBe(false);
    expect(visible({ ...defaults, isLatest: false })).toBe(false);
    expect(visible({ ...defaults, embeddedLeg: true })).toBe(false);
    expect(visible({ ...defaults, hideCurrentSummary: true })).toBe(false);
    expect(visible({ ...defaults, viewportWidth: Number.NaN })).toBe(false);
  });

  it("keeps the booking badge and cost, but does not clone login/legacy actions", () => {
    const source = readFileSync("src/pages/itinerary-details/components/TravelExpertItineraryHeader.tsx", "utf8");
    expect(source).toContain('data-dvi-te-inline-quote="true"');
    expect(source).toContain('data-dvi-te-inline-cost="true"');
    expect(source).toContain('data-testid="overall-trip-cost"');
    expect(source).not.toContain("data-dvi-te-inline-legacy");
    expect(source).not.toContain("data-dvi-te-inline-logout");
    expect(source).not.toContain("premiumSideRails");
    expect(source).not.toContain('className="dvi-v8-rails"');
  });

  it("limits summary hiding to desktop, and removes legacy floating side rails", () => {
    const css = readFileSync("src/pages/itinerary-details/components/travelExpertPremiumItinerary.css", "utf8");
    expect(css).toContain("@media (min-width: 1280px)");
    expect(css).toContain(".dvi-premium-cards { display: none; }");
    expect(css).not.toContain(".dvi-v8-rails");
    expect(css).not.toContain("data-dvi-side-rails-v8");
    expect(css).not.toContain("DVI_RESTORE_PREVIOUS_SIDE_BUTTONS_V1");
  });
});
