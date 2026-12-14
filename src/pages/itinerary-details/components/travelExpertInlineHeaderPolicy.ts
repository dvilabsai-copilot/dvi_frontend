/** Only the Travel Expert Latest-Itinerary desktop compact header uses inline badges.
 * Smaller viewports must keep the normal trip overview and guest summary cards.
 */
export interface TravelExpertInlineHeaderContext {
  isLatest: boolean;
  compact: boolean;
  viewportWidth: number;
  embeddedLeg?: boolean;
  hideCurrentSummary?: boolean;
}

export function shouldShowTravelExpertInlineHeader({
  isLatest,
  compact,
  viewportWidth,
  embeddedLeg,
  hideCurrentSummary,
}: TravelExpertInlineHeaderContext): boolean {
  return isLatest && compact && Number.isFinite(viewportWidth) &&
    viewportWidth >= 1024 && !embeddedLeg && !hideCurrentSummary;
}
