import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shouldShowTravelExpertInlineHeader as visible } from "./travelExpertInlineHeaderPolicy";

const defaults = { isLatest: true, compact: true, viewportWidth: 1365 };

describe("Travel Expert Latest Itinerary compact header", () => {
  it("shows Booking ID and trip cost inline in the stable desktop header", () => {
    expect(visible(defaults)).toBe(true);
    expect(visible({ ...defaults, viewportWidth: 1024 })).toBe(true);
    expect(visible({ ...defaults, viewportWidth: 1279 })).toBe(true);
  });

  it.each([320, 375, 767, 1023])(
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
    expect(css).toContain("@media (min-width: 1024px)");
    expect(css).toContain(".dvi-premium-cards { display: none; }");
    expect(css).not.toContain(".dvi-v8-rails");
    expect(css).not.toContain("data-dvi-side-rails-v8");
    expect(css).not.toContain("DVI_RESTORE_PREVIOUS_SIDE_BUTTONS_V1");
  });
});


describe("stable Latest Itinerary layout", () => {
  it("does not switch the inline trip summary while scrolling and preserves dates and guests", () => {
    const source = readFileSync("src/pages/itinerary-details/components/TravelExpertItineraryHeader.tsx", "utf8");
    const tracking = source.split("// DVI_TE_ACTIVE_DAY_V1")[1]?.split("const selectedDayId")[0] ?? "";

    expect(tracking).toContain('addEventListener("scroll", schedule, { passive: true })');
    expect(tracking).toContain('removeEventListener("scroll", schedule)');
    expect(tracking).toContain("setActiveDayId");
    expect(tracking).not.toContain("setPremiumViewportWidth");
    expect(source.match(/addEventListener\("scroll"/g) ?? []).toHaveLength(1);
    expect(source).toContain("compact: true");
    expect(source).toContain('aria-label="Trip dates"');
    expect(source).toContain('aria-label="Guest counts"');
    expect(source).toContain('inlineHeaderControls ? "sr-only" : undefined');
    const actions = source.indexOf('<div data-dvi-te-confirmed-actions="true"');
    const date = source.indexOf('aria-label="Trip dates"');
    const back = source.indexOf('<a href={backToListHref}>', actions);
    const jump = source.indexOf('aria-label="Jump to itinerary day"');
    const guests = source.indexOf('aria-label="Guest counts"');
    expect(actions < date && date < back).toBe(true);
    expect(jump < guests).toBe(true);
    for (const field of ["dateRange", "nightCount", "dayCount", "adults", "children", "infants"]) {
      expect(source).toContain("itinerary." + field);
    }
  });
  it("keeps all Travel Expert navigation stable and retains the original logo", () => {
    const source = readFileSync("src/layouts/TravelExpertMainLayout.tsx", "utf8");
    expect(source).toContain("if (isTravelExpertLayout) return;");
    expect(source).toContain('data-dvi-stable-navigation={isTravelExpertLayout ? "true" : undefined}');
    expect(source).toContain("data-dvi-scroll-mini={isTravelExpertLayout ? undefined");
    expect(source).toContain('"/assets/img/dvi-header-white-red-v2.png"');
    expect(source).toContain("compactOnScroll={!isTravelExpertLayout && isDviMenuCompact}");
  });
  it("uses the meal icon only for lunch, and keeps other break icons and the complete title", () => {
    const source = readFileSync("src/pages/itinerary-details/components/ItinerarySegments.tsx", "utf8");
    expect(source).toContain('segment.location === "Lunch Break" ? Utensils : Clock');
    expect(source).toContain('data-dvi-lunch={premiumLatest');
    expect(source).toContain('premiumLatest ? "min-w-0 whitespace-normal break-words');
  });
});

describe("Travel Expert navigation visibility", () => {
  it("retains Hotspot and Activity and existing staff permission filtering", () => {
    const sidebar = readFileSync("src/layouts/TravelExpertSidebar.tsx", "utf8");
    expect(sidebar).toContain('id: "hotspot"');
    expect(sidebar).toContain('id: "activity"');
    expect(sidebar).toContain("filterMenuItemsForStaff(");
    const topbar = readFileSync("src/layouts/TravelExpertTopbar.tsx", "utf8");
    expect(topbar).toContain("isTravelExpertUIAccount(loggedInTravelExpert)");
    expect(topbar).toContain("loggedInTravelExpertName");
    const css = readFileSync("src/layouts/dvi-mmt-hero.css", "utf8");
    expect(css).toContain("repeat(auto-fit,minmax(58px,1fr))");
    expect(css).toContain('data-dvi-stable-navigation="true"');
  });
});
