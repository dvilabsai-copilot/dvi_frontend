export type VehicleUsagePreviewRow = { vehicleUsagePreview?: "STANDBY"; ownTransportConfirmedFor?: string };

export const STANDBY_PREVIEW_SAVE_ERROR =
  "No Vehicle is not ready for booking. Enable all vehicles to save. Nothing has been saved.";

export function hasStandbyPreview(rows: readonly VehicleUsagePreviewRow[]): boolean {
  return rows.some((row) => row.vehicleUsagePreview === "STANDBY");
}

export function assertNoStandbyPreview(rows: readonly VehicleUsagePreviewRow[]): void {
  if (hasStandbyPreview(rows)) throw new Error(STANDBY_PREVIEW_SAVE_ERROR);
}

export function clearStandbyPreview<T extends VehicleUsagePreviewRow>(row: T): T {
  if (!row.vehicleUsagePreview) return row;
  const { vehicleUsagePreview: _preview, ownTransportConfirmedFor: _confirmation, ...active } = row;
  return active as T;
}

export type UsageRoute = VehicleUsagePreviewRow & { date: string; source: string; next: string };
const placeKey = (value: string) => value.trim().toLowerCase();
export const ownTransportRouteKey = (row: UsageRoute) => JSON.stringify([row.date.trim(), placeKey(row.source), placeKey(row.next)]);
export function confirmDailyVehicleUsage<T extends UsageRoute>(row: T): T {
  return { ...row, via: "", via_routes: [], directVisit: "No" as const, vehicleUsagePreview: "STANDBY", ownTransportConfirmedFor: placeKey(row.source) !== placeKey(row.next) ? ownTransportRouteKey(row) : undefined };
}
/** Serialize service state separately from tariff KM. The release gate remains in place. */
export function buildDailyVehicleUsageFields(row: UsageRoute) {
  if (row.vehicleUsagePreview !== "STANDBY") return { vehicle_usage: "ACTIVE" as const, own_transport_confirmed: false };
  const requiresOwnTransfer = placeKey(row.source) !== placeKey(row.next);
  if (requiresOwnTransfer && row.ownTransportConfirmedFor !== ownTransportRouteKey(row)) {
    throw new Error("Confirm own transport for the current route before saving.");
  }
  return { vehicle_usage: "STANDBY" as const, own_transport_confirmed: requiresOwnTransfer };
}

/** Local draft scope: any complete day; an own transfer must be explicitly confirmed. */
export function stationaryNoVehicleDraftError(rows: readonly (UsageRoute & { via?: unknown; via_routes?: unknown; directVisit?: unknown; preferHouseboats?: unknown })[]): string | undefined {
  if (!hasStandbyPreview(rows)) return undefined;
  const same = (a: string, b: string) => Boolean(a?.trim()) && placeKey(a) === placeKey(b ?? "");
  for (const [i, row] of rows.entries()) {
    if (row.vehicleUsagePreview !== "STANDBY") continue;
    if (!row.source?.trim() || !row.next?.trim() || (i > 0 && !same(rows[i-1]?.next, row.source)) || (i < rows.length - 1 && !same(rows[i+1]?.source, row.next)))
      return `Day ${i+1}: Complete the route with continuous locations before saving No Vehicle.`;
    if (!same(row.source, row.next) && row.ownTransportConfirmedFor !== ownTransportRouteKey(row))
      return `Day ${i+1}: Confirm your own transport for the current From and To locations.`;
    if (String(row.via ?? "").trim() || (Array.isArray(row.via_routes) && row.via_routes.length) || row.directVisit === "Yes")
      return `Day ${i+1}: Remove Via stops and Explore Destination before choosing No Vehicle.`;
  }
  return undefined;
}

/** Reopen persisted draft service state without discarding the confirmed route identity. */
export function restoreDailyVehicleUsage(row: { vehicle_usage?: unknown; own_transport_confirmed?: unknown }, date: string, source: string, next: string): VehicleUsagePreviewRow {
  if (row.vehicle_usage !== "STANDBY") return {};
  const usage = { date, source, next };
  return { vehicleUsagePreview: "STANDBY", ownTransportConfirmedFor: row.own_transport_confirmed === true ? ownTransportRouteKey(usage) : undefined };
}

/** Staging draft review only; final confirmation is still gated by the API. */
export function isDailyVehicleUsageDraftEnabled(): boolean {
  return import.meta.env.DEV || (typeof window !== "undefined" && window.location.hostname === "staging.dvi.travel");
}
