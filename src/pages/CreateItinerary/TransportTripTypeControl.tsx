// DVI_TRIP_TYPE_TOUR_UPCOMING_V2
import { CarFront } from "lucide-react";
import type { TransportTripType } from "./helpers/useTransportTripRouting";
import "./transportTripTypeControl.css";

const OPTIONS = [
  { value: "local", label: "Local" },
  { value: "outstation", label: "Tour" },
  { value: "transfer", label: "One Way" },
] as const;

export function TransportTripTypeControl({
  value,
  onChange,
  partnerLocked = false,
  explicitModesEnabled = import.meta.env.VITE_ENABLE_EXPLICIT_TRANSPORT_MODES === "true",
}: {
  value: TransportTripType;
  onChange: (value: TransportTripType) => void;
  partnerLocked?: boolean;
  explicitModesEnabled?: boolean;
}) {
  const existingMode =
    value === "local"
      ? "Local"
      : value === "transfer"
        ? "One Way"
        : null;

  const selectMode = (next: TransportTripType) => {
    if (next === value && next !== "outstation") return;

    if (next !== "outstation" && !explicitModesEnabled) {
      return;
    }

    if (!explicitModesEnabled && existingMode && next === "outstation") {
      const approved = window.confirm(
        `Change this saved ${existingMode} booking to Tour? Cancel to keep the current trip type and departure options.`,
      );
      if (!approved) return;
    }

    onChange(next);
  };

  return (
    <section
      className="dvi-transport-trip-type"
      data-partner-locked={partnerLocked ? "true" : "false"}
    >
      <span className="dvi-transport-trip-type-label">
        Trip Type
      </span>

      <div
        className="dvi-transport-trip-type-options"
        role="group"
        aria-label="Trip Type"
      >
        {OPTIONS.map(({ value: option, label }) => {
          const upcoming =
            option !== "outstation" && !explicitModesEnabled;

          return (
            <button
              key={option}
              type="button"
              className="dvi-transport-trip-type-button"
              aria-pressed={!upcoming && value === option}
              aria-label={upcoming ? `${label}, upcoming` : label}
              title={upcoming ? `${label} - coming soon` : undefined}
              disabled={upcoming}
              onClick={() => selectMode(option)}
            >
              {upcoming ? (
                <span className="dvi-transport-trip-type-upcoming">
                  Up coming...
                </span>
              ) : (
                <>
                  <CarFront size={17} aria-hidden="true" />
                  <span>{label}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {existingMode && !explicitModesEnabled && (
        <p
          className="dvi-transport-trip-type-legacy-note"
          role="status"
        >
          Existing {existingMode} booking preserved. Select Tour and confirm to change its trip type.
        </p>
      )}
    </section>
  );
}
