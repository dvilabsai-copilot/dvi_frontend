import type { TransportTripType } from "./useTransportTripRouting";

export function readSavedTransportTripType(value: unknown): TransportTripType {
  return value === "local" || value === "transfer" ? value : "outstation";
}

/** Only Cabs submit the Trip Type; hotel and mixed flows keep existing contract. */
export function transportTripTypePlanField(
  preference: "vehicle" | "hotel" | "both",
  mode: TransportTripType,
): { transport_trip_type?: TransportTripType } {
  return preference === "vehicle" ? { transport_trip_type: readSavedTransportTripType(mode) } : {};
}

export type LocalPackageFields = {
  transport_local_package_hours?: number | null;
  transport_local_package_km?: number | null;
};

export type SavedLocalPackage = {
  hours: 4 | 8 | 12;
  km: 40 | 80 | 120;
};

export function readSavedLocalPackage(
  fields: LocalPackageFields | null | undefined,
): SavedLocalPackage | null {
  const hours = fields?.transport_local_package_hours;
  const km = fields?.transport_local_package_km;

  if (hours === 4 && km === 40) return { hours: 4, km: 40 };
  if (hours === 8 && km === 80) return { hours: 8, km: 80 };
  if (hours === 12 && km === 120) return { hours: 12, km: 120 };

  return null;
}

export function transportLocalPackagePlanFields(
  preference: "vehicle" | "hotel" | "both",
  mode: TransportTripType,
  selected: SavedLocalPackage | null,
): LocalPackageFields {
  if (preference !== "vehicle" || mode !== "local") {
    return {};
  }

  const fields = {
    transport_local_package_hours: selected?.hours,
    transport_local_package_km: selected?.km,
  };

  if (!readSavedLocalPackage(fields)) {
    throw new Error(
      "Local: select a valid rental package before continuing.",
    );
  }

  return fields;
}
