export type ItinerarySummaryEditSection = "rooms" | "dates";

export function getItinerarySummaryEditSection(search: string): ItinerarySummaryEditSection | null {
  const params = new URLSearchParams(search);
  const id = Number(params.get("id"));
  const section = params.get("dviEditSection");
  return Number.isSafeInteger(id) && id > 0 && (section === "rooms" || section === "dates")
    ? section : null;
}

export function getItinerarySummaryBookmarkSelector(section: ItinerarySummaryEditSection, cabs: boolean): string {
  if (section === "rooms") return cabs
    ? '[data-dvi-transport-trip-guests="true"]'
    : '[data-dvi-te-tours-guest-row="true"] [data-field="rooms"]';
  return cabs ? '[data-field="tripStartDate"]'
    : '[aria-label="Arrival and departure details"] [data-field="tripStartDate"]';
}

export function findItinerarySummaryBookmark(root: ParentNode, section: ItinerarySummaryEditSection, cabs: boolean): HTMLElement | undefined {
  return Array.from(root.querySelectorAll<HTMLElement>(getItinerarySummaryBookmarkSelector(section, cabs)))
    .find(element => element.getClientRects().length > 0);
}

// Only activate the original editor triggers, never counters or action buttons.
export function openItinerarySummaryBookmark(field: HTMLElement, section: ItinerarySummaryEditSection, cabs: boolean): boolean {
  if (field.closest('[inert], fieldset:disabled')) return false;
  const inlineGuests = cabs && section === "rooms";
  const selector = inlineGuests
    ? 'input:not([type="hidden"])'
    : section === "rooms"
      ? 'button[aria-controls="te-tours-rooms-guests-panel"]'
      : cabs ? 'button[aria-haspopup="dialog"]' : 'button[aria-label^="Check-In:"]';
  const control = Array.from(field.querySelectorAll<HTMLElement>(selector)).find(element =>
    element.getClientRects().length > 0 && !element.matches(':disabled, [aria-disabled="true"]'));
  if (!control) return false;
  field.scrollIntoView({ block: "center", behavior: "auto" });
  control.focus({ preventScroll: true });
  if (!inlineGuests && control.getAttribute("aria-expanded") !== "true") control.click();
  return true;
}
