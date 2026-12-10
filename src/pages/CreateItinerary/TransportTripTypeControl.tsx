import { ArrowRight, CarFront, MapPin } from "lucide-react";
import type { TransportTripType } from "./helpers/useTransportTripRouting";
import "./transportTripTypeControl.css";

const OPTIONS = [
  { value: "local", label: "Local", Icon: MapPin },
  { value: "outstation", label: "Out Station", Icon: CarFront },
  // Transfer = one-way, point-to-point (one Arrival and one Departure).
  { value: "transfer", label: "One Way", Icon: ArrowRight },
] as const;

/** Controlled trip-mode input. Only the vehicle-only Create Itinerary form mounts it. */
export function TransportTripTypeControl({
  value,
  onChange,
  partnerLocked = false,
}: {
  value: TransportTripType;
  onChange: (value: TransportTripType) => void;
  partnerLocked?: boolean;
}) {
  return (
    <section className="dvi-transport-trip-type" data-partner-locked={partnerLocked ? "true" : "false"}>
      <span className="dvi-transport-trip-type-label">Trip Type</span>
      <div className="dvi-transport-trip-type-options" role="group" aria-label="Trip Type">
        {OPTIONS.map(({ value: option, label, Icon }) => (
          <button key={option} type="button" aria-pressed={value === option}
            className="dvi-transport-trip-type-button"
            onClick={() => onChange(option)}>
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
