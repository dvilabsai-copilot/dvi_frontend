/**
 * The form already obtains Departure from server-backed source/destination choices.
 * A valid selected destination may exist ONLY in the matched-destination response,
 * not the separate Source master used by the route UI. Preserve that selected
 * endpoint; backend route validation still checks whether each route is possible.
 * This helper does not add options, calculate distances or authorise routes.
 */
export function resolveSelectedDepartureRouteEndpoint(
  sources: readonly { name: string }[],
  selectedDeparture: string | undefined,
): { name: string } | null {
  const selected = String(selectedDeparture ?? "").trim();
  if (!selected) return null;
  const normalize = (value: string) => String(value ?? "")
    .trim().replace(/\s*\([^)]*\)\s*$/g, "").replace(/\s+/g, " ").toLowerCase();
  const sourceMatch = sources.find((location) =>
    normalize(location.name) === normalize(selected));
  return { name: sourceMatch?.name ?? selected };
}
