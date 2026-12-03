import { describe, expect, it } from "vitest";
import {
  dateOnly,
  isExpiredAllocationDeparture,
  isTransportApiLoadingError,
  getActionableAllocationApiFailureRows,
  getAllocationApiIssuePreview,
  isTransportManagerRole,
} from "./transportAllocationStatus";

const now = new Date("2026-12-03T08:30:00.000Z");
const booking = (id: string, departure_date: string, warnings: string[] = [], vehicleLoaded = true) => ({
  booking: { booking_quote_id: id, itinerary_plan_ID: Number(id.replace(/\D/g, "")) || 1, departure_date },
  warnings, vehicleLoaded,
});

describe("Transport Allocation expiry (Asia/Kolkata)", () => {
  it("accepts ISO and DD-MM-YYYY, rejects impossible dates", () => {
    expect(dateOnly("2026-12-03T00:00:00Z")).toBe("2026-12-03");
    expect(dateOnly("03-12-2026")).toBe("2026-12-03");
    expect(dateOnly("31-02-2026")).toBe("");
    expect(dateOnly("bad")).toBe("");
  });
  it("blurs only departure before today, not today or tomorrow", () => {
    expect(isExpiredAllocationDeparture("2026-12-02", now)).toBe(true);
    expect(isExpiredAllocationDeparture("2026-12-03", now)).toBe(false);
    expect(isExpiredAllocationDeparture("2026-12-04", now)).toBe(false);
    expect(isExpiredAllocationDeparture("", now)).toBe(false);
  });
  it("handles India midnight independently of browser timezone", () => {
    const indiaNextDay = new Date("2026-12-02T18:31:00Z");
    expect(isExpiredAllocationDeparture("2026-12-02", indiaNextDay)).toBe(true);
    expect(isExpiredAllocationDeparture("2026-12-03", indiaNextDay)).toBe(false);
  });
  it("does not mark invalid clocks as expired", () => {
    expect(isExpiredAllocationDeparture("2026-12-02", new Date(NaN))).toBe(false);
  });
});

describe("Transport Allocation role isolation", () => {
  it("applies expiry styling only to Super Admin and Accounts", () => {
    expect(isTransportManagerRole(1, 1, 6)).toBe(true);
    expect(isTransportManagerRole(6, 1, 6)).toBe(true);
    expect(isTransportManagerRole(2, 1, 6)).toBe(false);
    expect(isTransportManagerRole(7, 1, 6)).toBe(false);
  });
});

describe("Transport Allocation API warning summary", () => {
  it("counts true loading failures only for current/upcoming bookings", () => {
    const rows = [
      booking("OLD", "2026-11-30", ["Vehicle availability could not be loaded"], false),
      booking("TODAY", "2026-12-03", ["Vehicle availability could not be loaded"], false),
      booking("FUTURE", "2026-12-12", ["Trip details could not be loaded"]),
      booking("OK", "2026-12-12", ["Confirmed booked vehicle type could not be verified"]),
      booking("UNVERIFIED", "2026-12-12", ["Recorded driver conflicts with saved allocation data"]),
    ];
    expect(getActionableAllocationApiFailureRows(rows, now).map(x => x.booking.booking_quote_id))
      .toEqual(["TODAY", "FUTURE"]);
  });
  it("does not hide a vehicle response failure lacking a warning", () => {
    expect(getActionableAllocationApiFailureRows([booking("X", "2026-12-12", [], false)], now))
      .toHaveLength(1);
  });
  it("reports exact IDs and reasons, limited to three", () => {
    const rows = [
      booking("DVI-1", "2026-12-12", ["Assigned driver details could not be loaded"]),
      booking("DVI-2", "2026-12-13", [], false),
    ];
    expect(getAllocationApiIssuePreview(rows)).toBe(
      "DVI-1: Assigned driver details could not be loaded · DVI-2: Vehicle details were not loaded"
    );
    expect(getAllocationApiIssuePreview(rows, 1)).not.toContain("DVI-2");
  });
  it("does not call allocation/data warnings API load failures", () => {
    expect(isTransportApiLoadingError("Saved allocation could not be verified: Sedan")).toBe(false);
    expect(isTransportApiLoadingError("Vehicle availability could not be loaded")).toBe(true);
  });
});

// Source contract: the soft blur must not be applied to the entire TR or EXPIRED badge.
// This supplements the pure unit tests; browser QA remains necessary for appearance.
import { readFileSync } from "node:fs";
describe("Expired booking presentation safety", () => {
  it("keeps the booking ID and badge sharp, with a hover-to-read detail blur", () => {
    const source = readFileSync("src/pages/transport-allocation/TransportAllocationTable.tsx", "utf8");
    expect(source).toContain('const expiredDetailCell = blurExpired');
    expect(source).toContain('blur-[0.7px] hover:blur-0 focus-within:blur-0');
    expect(source).not.toContain('blur-[0.9px] opacity-95');
    expect(source).toContain('EXPIRED');
  });
  it("retries only the affected bookings rather than all historical trips", () => {
    const source = readFileSync("src/pages/transport-allocation/TransportAllocationTable.tsx", "utf8");
    expect(source).toContain('for (const failed of actionableApiFailureRows)');
    expect(source).toContain('pendingAssignmentRefresh.current.add(id)');
  });
});
