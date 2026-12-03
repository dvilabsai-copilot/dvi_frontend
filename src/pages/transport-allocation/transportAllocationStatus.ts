// DVI_PR1195_FOLLOWUP_RETRY_READABLE_TESTED_20261203: pure expiry and transport API-warning classification.
// Keep this module independent of React and network calls for focused unit tests.
export function dateOnly(value?: string): string {
  if (!value) return "";

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(value);
  const parts = iso
    ? [iso[1], iso[2], iso[3]]
    : dmy
      ? [dmy[3], dmy[2], dmy[1]]
      : null;
  if (!parts) return "";
  const result = parts.join("-");
  const date = new Date(result + "T00:00:00Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === result
    ? result
    : "";
}

export function isExpiredAllocationDeparture(
  departureValue?: string,
  now: Date = new Date(),
): boolean {
  const departure = dateOnly(departureValue);
  if (!departure || !Number.isFinite(now.getTime())) return false;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? "";
  const today = [part("year"), part("month"), part("day")].join("-");
  return departure < today;
}

export function isTransportManagerRole(roleId: number, adminRole: number, accountsRole: number): boolean {
  return roleId === adminRole || roleId === accountsRole;
}

export type TransportApiWarningRow = {
  booking: { departure_date: string; booking_quote_id: string; itinerary_plan_ID: number };
  vehicleLoaded: boolean;
  warnings: string[];
};

export const TRANSPORT_API_LOADING_ERRORS = [
  "Trip details could not be loaded",
  "Vehicle availability could not be loaded",
  "Assigned driver details could not be loaded",
  "Availability refresh failed. Use Refresh to retry.",
] as const;

export function isTransportApiLoadingError(warning: string): boolean {
  return TRANSPORT_API_LOADING_ERRORS.some(error => error === warning);
}

export function getActionableAllocationApiFailureRows<T extends TransportApiWarningRow>(
  rows: readonly T[], now: Date = new Date(),
): T[] {
  return rows.filter(row =>
    !isExpiredAllocationDeparture(row.booking.departure_date, now) &&
    (!row.vehicleLoaded || row.warnings.some(isTransportApiLoadingError))
  );
}

export function getAllocationApiIssuePreview(
  rows: readonly TransportApiWarningRow[], limit = 3,
): string {
  return rows.slice(0, Math.max(0, limit)).map(row => {
    const id = String(row.booking.booking_quote_id || "").trim() ||
      String(row.booking.itinerary_plan_ID || "Unknown booking");
    const reason = row.warnings.find(isTransportApiLoadingError) ||
      "Vehicle details were not loaded";
    return id + ": " + reason;
  }).join(" · ");
}
