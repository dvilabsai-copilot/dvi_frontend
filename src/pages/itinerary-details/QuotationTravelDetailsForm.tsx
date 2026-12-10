import type { Dispatch, SetStateAction } from "react";
import { PlaneLanding, PlaneTakeoff } from "lucide-react";
import type { GuestDetails } from "./hooks/useQuotationState";

type QuotationTravelDetailsFormProps = {
  guestDetails: GuestDetails;
  setGuestDetails: Dispatch<SetStateAction<GuestDetails>>;
  handleArrivalDateTimeChange: (
    value: string
  ) => void | Promise<void>;
  disabled?: boolean;
};

function readTravelText(raw: string): string {
  if (!raw?.trim()) return "";

  try {
    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed === "object") {
      return [
        parsed.mode === "train"
          ? "Train"
          : parsed.mode === "flight"
            ? "Flight"
            : "",
        parsed.name || parsed.airline || parsed.trainName,
        parsed.number || parsed.flightNo || parsed.trainNo,
        [parsed.from, parsed.to].filter(Boolean).join(" → "),
        parsed.date,
        parsed.time,
        parsed.notes,
      ]
        .filter(Boolean)
        .join(" | ");
    }
  } catch {
    // Existing plain-text travel details.
  }

  return raw;
}

export function QuotationTravelDetailsForm({
  guestDetails,
  setGuestDetails,
  disabled = false,
}: QuotationTravelDetailsFormProps) {
  const inputClass =
    "mt-2 w-full resize-y rounded-lg border " +
    "border-[#e5d9f2] bg-white px-3 py-2.5 " +
    "text-sm text-slate-700 outline-none " +
    "focus:border-[#5c24e5] focus:ring-1 " +
    "focus:ring-[#5c24e5]";

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

      {/* Arrival Details */}

      <div className="min-w-0">
        <label
          htmlFor="booking-arrival-details"
          className="flex items-center gap-2 text-sm font-semibold text-[#4a4260]"
        >
          <PlaneLanding className="h-4 w-4 text-[#5c24e5]" />
          Arrival Details
        </label>

        <textarea
          id="booking-arrival-details"
          rows={2}
          disabled={disabled}
          className={inputClass}
          placeholder="Enter flight or train name, number, location, date and time..."
          value={readTravelText(
            guestDetails.arrivalFlightDetails
          )}
          onChange={(e) =>
            setGuestDetails((previous) => ({
              ...previous,
              arrivalFlightDetails: e.target.value,
            }))
          }
        />
      </div>

      {/* Departure Details */}

      <div className="min-w-0">
        <label
          htmlFor="booking-departure-details"
          className="flex items-center gap-2 text-sm font-semibold text-[#4a4260]"
        >
          <PlaneTakeoff className="h-4 w-4 text-[#5c24e5]" />
          Departure Details
        </label>

        <textarea
          id="booking-departure-details"
          rows={2}
          disabled={disabled}
          className={inputClass}
          placeholder="Enter flight or train name, number, location, date and time..."
          value={readTravelText(
            guestDetails.departureFlightDetails
          )}
          onChange={(e) =>
            setGuestDetails((previous) => ({
              ...previous,
              departureFlightDetails: e.target.value,
            }))
          }
        />
      </div>

    </div>
  );
}