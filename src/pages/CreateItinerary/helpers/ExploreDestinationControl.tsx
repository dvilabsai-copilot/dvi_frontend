import { useState } from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const warningStyle = "z-[1000] w-auto max-w-[240px] rounded-md border border-amber-200 bg-white px-3 py-2 text-left text-xs text-gray-700 shadow-lg";
const guidance = "Explore Destination means local sightseeing after arriving at the destination.";

function Warning({ days, standby = false }: { days: number[]; standby?: boolean }) {
  const unique = [...new Set(days)].sort((a, b) => a - b);
  return <>
    <p className="font-semibold text-amber-700">{standby ? "No Vehicle (preview)" : "Via Route already selected"}</p>
    <p className="mt-1">{standby ? "Reactivate the vehicle to restore your existing selection." : unique.length === 1 ? `Remove the Via Route for Day ${unique[0]} before enabling Explore Destination.` : `Remove the Via Routes for Days ${unique.join(", ")} before enabling Explore Destination.`}</p>
  </>;
}

export function ExploreDestinationControl({ day, selected, hasViaRoutes, standby, onToggle }: {
  day: number; selected: boolean; hasViaRoutes: boolean; standby: boolean; onToggle: () => void;
}) {
  const blocked = hasViaRoutes || standby;
  const label = `Day ${day}: Explore Destination`;
  if (!blocked) return <button type="button" aria-label={label} aria-pressed={selected}
    className={`hotel-toggle ${selected ? "active" : ""}`} title={guidance} onClick={onToggle}>
    <span className="hotel-toggle-knob" />
  </button>;

  return <BlockedExploreDestination key={day} day={day} standby={standby} />;
}

function BlockedExploreDestination({ day, standby }: { day: number; standby: boolean }) {
  const [clickedOpen, setClickedOpen] = useState(false);
  const [hoveredOpen, setHoveredOpen] = useState(false);
  const label = `Day ${day}: Explore Destination`;
  // The blocked control opens an explanation, never changes directVisit.
  // Keep it focusable/clickable rather than using native disabled or pointer-events-none.
  return <Popover open={clickedOpen} onOpenChange={(next) => { setClickedOpen(next); setHoveredOpen(false); }}>
    <TooltipProvider delayDuration={100}>
      <Tooltip open={hoveredOpen && !clickedOpen} onOpenChange={(next) => setHoveredOpen(next && !clickedOpen)}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button type="button" aria-label={label} aria-disabled="true" aria-pressed={false}
              className="hotel-toggle opacity-50 cursor-not-allowed">
              <span className="hotel-toggle-knob" />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipPrimitive.Portal>
          <TooltipContent side="top" align="center" sideOffset={8} className={warningStyle}>
            <Warning days={[day]} standby={standby} />
          </TooltipContent>
        </TooltipPrimitive.Portal>
      </Tooltip>
    </TooltipProvider>
    <PopoverContent side="top" align="center" sideOffset={8} className={warningStyle}
      aria-label={standby ? "No Vehicle (preview)" : "Via Route already selected"}
      onOpenAutoFocus={(event) => event.preventDefault()}>
      <Warning days={[day]} standby={standby} />
    </PopoverContent>
  </Popover>;
}

export function ExploreDestinationInfo({ viaDays }: { viaDays: number[] }) {
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" aria-label="Explore Destination information" className="cursor-help leading-none">ⓘ</button>
    </PopoverTrigger>
    <PopoverContent side="bottom" align="end" sideOffset={8} className={warningStyle}
      aria-label="Explore Destination information" onOpenAutoFocus={(event) => event.preventDefault()}>
      {viaDays.length ? <Warning days={viaDays} /> : <>
        <p className="font-semibold">Explore Destination</p><p className="mt-1">{guidance}</p>
      </>}
    </PopoverContent>
  </Popover>;
}
