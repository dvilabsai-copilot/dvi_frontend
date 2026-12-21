import { describe, expect, it } from "vitest";
import {
  readSavedLocalPackage,
  transportLocalPackagePlanFields,
} from "./transportTripTypePersistence";

describe("Local rental package persistence", () => {
  it.each([
    [4, 40],
    [8, 80],
    [12, 120],
  ] as const)("restores %s hours / %s km", (hours, km) => {
    const fields = {
      transport_local_package_hours: hours,
      transport_local_package_km: km,
    };

    expect(readSavedLocalPackage(fields)).toEqual({ hours, km });

    expect(
      transportLocalPackagePlanFields(
        "vehicle",
        "local",
        { hours, km },
      ),
    ).toEqual(fields);
  });

  it("rejects missing Local package", () => {
    expect(() =>
      transportLocalPackagePlanFields("vehicle", "local", null),
    ).toThrow("select a valid rental package");
  });

  it("rejects mismatched package values", () => {
    expect(readSavedLocalPackage({
      transport_local_package_hours: 4,
      transport_local_package_km: 80,
    })).toBeNull();

    expect(() =>
      transportLocalPackagePlanFields(
        "vehicle",
        "local",
        { hours: 4, km: 80 },
      ),
    ).toThrow();
  });

  it("does not invent a package for legacy bookings", () => {
    expect(readSavedLocalPackage({})).toBeNull();
    expect(readSavedLocalPackage(null)).toBeNull();
  });

  it("preserves Tour and One Way payloads", () => {
    expect(
      transportLocalPackagePlanFields("vehicle", "outstation", null),
    ).toEqual({});

    expect(
      transportLocalPackagePlanFields("vehicle", "transfer", null),
    ).toEqual({});
  });

  it("preserves hotel and combined booking payloads", () => {
    expect(
      transportLocalPackagePlanFields("hotel", "local", null),
    ).toEqual({});

    expect(
      transportLocalPackagePlanFields("both", "local", null),
    ).toEqual({});
  });
});