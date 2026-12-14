import { describe, expect, it } from "vitest";
import { localDestinationOptions } from "./useTransportTripRouting";
import type { LocationRow } from "@/services/locations";

const route = (source: string, srcCity: string, dest: string, destCity: string, state = "Tamil Nadu") => ({
  location_ID: 1,
  source_location: source,
  source_city: srcCity,
  source_state: state,
  source_latitude: "13.0",
  source_longitude: "80.0",
  destination_location: dest,
  destination_city: destCity,
  destination_state: state,
  destination_latitude: "13.0",
  destination_longitude: "80.0",
  distance_km: 10,
  duration_text: "30 mins",
}) satisfies LocationRow;

describe("localDestinationOptions", () => {
  it("returns only verified same-city destinations for the selected arrival", () => {
    const rows = [
      route("Chennai Central", "Chennai", "Marina Beach", "Chennai"),
      route("Chennai Central", "Chennai", "MAriNa Beach", "Chennai"),
      route("Chennai Central", "Chennai", "Mahabalipuram", "Mahabalipuram"),
      route("Madurai", "Madurai", "Meenakshi Temple", "Madurai"),
      route("Chennai Central", "", "Unknown Place", "Chennai"),
    ];
    expect(localDestinationOptions(rows, " chennai central ").map(x => x.label)).toEqual(["Marina Beach"]);
  });
  it("rejects same-named cities in different states", () => {
    const row = route("Salem", "Salem", "Example", "Salem");
    expect(localDestinationOptions([{ ...row, destination_state: "Oregon" }], "Salem")).toEqual([]);
  });
  it("never treats missing city metadata as local", () => {
    const row = route("Chennai", "", "Kanchipuram", "");
    expect(localDestinationOptions([row], "Chennai")).toEqual([]);
  });
});

describe('Local city-wide eligibility', () => {
  it('includes a city location that appears under another route source', () => {
    const rows = [
      route('Chennai Central', 'Chennai', 'Marina Beach', 'Chennai'),
      route('Egmore Station', 'Chennai', 'Valluvar Kottam', 'Chennai'),
      route('Bangalore', 'Bangalore', 'Cubbon Park', 'Bangalore'),
    ];
    expect(localDestinationOptions(rows, 'Chennai Central').map(x => x.label)).toContain('Valluvar Kottam');
    expect(localDestinationOptions(rows, 'Chennai Central').map(x => x.label)).not.toContain('Cubbon Park');
  });
  it('does not treat missing state metadata as a verified city match', () => {
    const rows = [route('Chennai Central', 'Chennai', 'Unknown', 'Chennai')];
    expect(localDestinationOptions([{ ...rows[0], destination_state: '' }], 'Chennai Central')).toEqual([]);
  });
  it('accepts city-name aliases only when both city IDs match', () => {
    const row = route('Airport', 'Bengaluru', 'Railway Station', 'Bangalore');
    const withIds = { ...row, source_city_id: 24, destination_city_id: 24 };
    expect(localDestinationOptions([withIds], 'Airport').map(x => x.label)).toEqual(['Railway Station']);
    expect(localDestinationOptions([{ ...withIds, destination_city_id: 99 }], 'Airport')).toEqual([]);
  });
  it('rejects duplicate pickup names mapped to different states', () => {
    const rows = [
      route('Salem', 'Salem', 'Destination A', 'Salem'),
      { ...route('Salem', 'Salem', 'Destination B', 'Salem', 'Oregon'), source_state: 'Oregon' },
    ];
    expect(localDestinationOptions(rows, 'Salem')).toEqual([]);
  });
});
