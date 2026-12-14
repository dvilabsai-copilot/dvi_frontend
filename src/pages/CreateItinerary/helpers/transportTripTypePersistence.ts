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
