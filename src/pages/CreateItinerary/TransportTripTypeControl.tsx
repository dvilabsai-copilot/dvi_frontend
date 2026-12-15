// DVI_TRIP_TYPE_TOUR_UPCOMING_V2 - preserve existing bookings until user confirms.
import { CarFront } from "lucide-react";
import type { TransportTripType } from "./helpers/useTransportTripRouting";
import "./transportTripTypeControl.css";

// The UI shows "Tour" while the existing persisted/backend value stays "outstation".
const OPTIONS = [
  { value: "local", label: "Local", upcoming: true },
  { value: "outstation", label: "Tour", upcoming: false },
  { value: "transfer", label: "One Way", upcoming: true },
] as const;

/** The shared Cabs selector used by Accounts, Travel Expert, Agent and Super Admin. */
export function TransportTripTypeControl({
  value,
  onChange,
  partnerLocked = false,
}: {
  value: TransportTripType;
  onChange: (value: TransportTripType) => void;
  partnerLocked?: boolean;
}) {
  const existingMode = value === "local" ? "Local" : value === "transfer" ? "One Way" : null;
  const selectTour = () => {
    if (existingMode) {
      // Never rewrite a restored Local/One Way booking during mount or render.
      // An explicit click AND explicit confirmation are needed to switch it.
      const approved = window.confirm(
        `Change this saved ${existingMode} booking to Tour? This can update the available departure options. Select Cancel to preserve the original trip type.`,
      );
      if (!approved) return;
    }
    onChange("outstation");
  };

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
            aria-label={upcoming ? `${label}, upcoming` : label}
            title={upcoming ? `${label} - coming soon` : undefined}
            data-upcoming={upcoming ? "true" : "false"}
            disabled={upcoming}
            onClick={() => {
              if (!upcoming) selectTour();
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
      {existingMode && (
        <p className="dvi-transport-trip-type-legacy-note" role="status">
          Existing {existingMode} booking preserved. Select Tour and confirm to change its trip type.
        </p>
      )}
    </section>
  );
}
