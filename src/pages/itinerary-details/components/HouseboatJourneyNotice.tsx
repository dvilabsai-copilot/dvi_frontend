import React from "react";
import { Ship } from "lucide-react";

interface HouseboatJourneyNoticeProps {
  preferHouseboats?: boolean;
  hasSightseeing: boolean;
}

/** Presentation only: do not alter backend timeline slots or trip totals. */
export function HouseboatJourneyNotice({ preferHouseboats, hasSightseeing }: HouseboatJourneyNoticeProps) {
  if (preferHouseboats !== true || hasSightseeing) return null;

  return (
    <aside
      aria-label="Houseboat experience"
      data-dvi-houseboat-journey-notice="true"
      className="mt-3 flex items-start gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3"
    >
      <Ship aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-teal-900">Enjoy Your Houseboat Experience</p>
        <p className="mt-1 text-sm leading-relaxed text-teal-800">
          A houseboat stay has been selected for this day. Relax, enjoy the scenic backwaters and make the most of your peaceful journey. Additional sightseeing is not scheduled on houseboat days.
        </p>
      </div>
    </aside>
  );
}
