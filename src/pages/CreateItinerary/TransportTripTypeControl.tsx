// DVI_TRIP_TYPE_TOUR_UPCOMING_V1
import { useEffect } from "react";
import { CarFront } from "lucide-react";
import type { TransportTripType } from "./helpers/useTransportTripRouting";
import "./transportTripTypeControl.css";

// Keep backend/plan value "outstation" for compatibility. The UI label is "Tour".
const OPTIONS = [
  { value: "local", label: "Local", upcoming: true },
  { value: "outstation", label: "Tour", upcoming: false },
  { value: "transfer", label: "One Way", upcoming: true },
] as const;

/** Shared Cabs-only control: Accounts, Travel Expert, Agent and Super Admin. */
export function TransportTripTypeControl({
  value,
  onChange,
  partnerLocked = false,
}: {
  value: TransportTripType;
  onChange: (value: TransportTripType) => void;
  partnerLocked?: boolean;
}) {
  // Older saved drafts can contain Local/One Way. New bookings must not run
  // invisible legacy routing when those options are marked "upcoming".
  useEffect(() => {
    if (value !== "outstation") onChange("outstation");
  }, [value, onChange]);

  return (
    <section className="dvi-transport-trip-type" data-partner-locked={partnerLocked ? "true" : "false"}>
      <span className="dvi-transport-trip-type-label">Trip Type</span>
      <div className="dvi-transport-trip-type-options" role="group" aria-label="Trip Type">
        {OPTIONS.map(({ value: option, label, upcoming }) => (
          <button
            key={option}
            type="button"
            className="dvi-transport-trip-type-button"
            aria-pressed={!upcoming && value === option}
            aria-label={upcoming ? label + ", upcoming" : label}
            title={upcoming ? label + " - coming soon" : undefined}
            data-upcoming={upcoming ? "true" : "false"}
            disabled={upcoming}
            onClick={() => {
              if (!upcoming) onChange("outstation");
            }}
          >
            {upcoming ? (
              <span className="dvi-transport-trip-type-upcoming">Up coming...</span>
            ) : (
              <><CarFront size={17} aria-hidden="true" /><span>Tour</span></>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
