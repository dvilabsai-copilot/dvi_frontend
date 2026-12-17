import { describe, expect, it } from "vitest";
import type { LocationRow } from "@/services/locations";
import { oneWayDestinationOptions } from "./useTransportTripRouting";

function row(
  source: string,
  destination: string,
  destinationCity: string,
  destinationCityId: number,
): LocationRow {
  return {
    source_location: source,
    source_city: "Chennai",
    source_state: "Tamil Nadu",
    source_city_id: 1,
    destination_location: destination,
    destination_city: destinationCity,
    destination_state: "Tamil Nadu",
    destination_city_id: destinationCityId,
  } as LocationRow;
}

describe("One Way canonical city validation", () => {
  it("excludes another location within the pickup city", () => {
    const rows = [
      row("Chennai Airport", "Chennai Central", "Chennai", 1),
      row("Chennai Airport", "Madurai", "Madurai", 2),
    ];

    expect(
      oneWayDestinationOptions(rows, "Chennai Airport"),
    ).toEqual([
      { value: "Madurai", label: "Madurai" },
    ]);
  });

  it("rejects unknown pickup locations", () => {
    expect(
      oneWayDestinationOptions(
        [row("Chennai", "Madurai", "Madurai", 2)],
        "Unknown",
      ),
    ).toEqual([]);
  });

  it("rejects unverified destination cities", () => {
    expect(
      oneWayDestinationOptions(
        [row("Chennai", "Unknown", "", 0)],
        "Chennai",
      ),
    ).toEqual([]);
  });

  it("rejects ambiguous destination labels", () => {
    const rows = [
      row("Chennai", "Central", "Madurai", 2),
      row("Chennai", "Central", "Trichy", 3),
    ];

    expect(
      oneWayDestinationOptions(rows, "Chennai"),
    ).toEqual([]);
  });

  it("deduplicates verified destinations", () => {
    const item = row("Chennai", "Madurai", "Madurai", 2);

    expect(
      oneWayDestinationOptions([item, item], "Chennai"),
    ).toHaveLength(1);
  });
});