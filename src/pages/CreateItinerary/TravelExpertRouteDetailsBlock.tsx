// FILE: src/pages/CreateItinerary/RouteDetailsBlock.tsx

import "./helpers/dviLiveRequiredWarnings.css";
import "./helpers/dviRouteDetailsCompact.css";
import { useDailyVehicleUsagePreview, VehicleUsagePreviewControl, VehicleUsagePreviewDialog } from "./helpers/DailyVehicleUsagePreview";
import type { VehicleUsagePreviewRow } from "./helpers/dailyVehicleUsagePreview.utils";
import { useEffect, useState, useRef } from "react";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AutoSuggestSelect,
  type AutoSuggestOption,
} from "@/components/AutoSuggestSelect";
import { LocationOption } from "@/services/itineraryDropdownsMock";
import { locationsApi } from "@/services/locations";
import { useHouseboatPreference } from "./helpers/useHouseboatPreference";
import { prioritizeExistingItineraryLocation } from "./helpers/prioritizeExistingItineraryLocation";
import { resolveSelectedDepartureRouteEndpoint } from "./helpers/resolveSelectedDepartureRouteEndpoint";

type ViaRouteItem = {
  itinerary_via_location_ID: number;
  itinerary_via_location_name: string;
};

type RouteDetailRow = VehicleUsagePreviewRow & {
  id: number;
  itinerary_route_id?: number;
  day: number;
  date: string;
  source: string;
  next: string;
  via: string;
  via_routes?: ViaRouteItem[];
  no_of_km?: number | string;
  directVisit: "Yes" | "No";
  preferHouseboats?: boolean;
};

type ValidationErrors = {
  [key: string]: string;
};

type RouteDetailsBlockProps = {
  routeDetails: RouteDetailRow[];
  setRouteDetails: React.Dispatch<React.SetStateAction<RouteDetailRow[]>>;
  locations: LocationOption[];
  itineraryPreference?: "both" | "hotel" | "vehicle";
  allowCabsHouseboatPreference?: boolean;

  // optional hooks from parent
  onOpenViaRoutes?: (row: RouteDetailRow) => void;
  isViaRouteDisabled?: (row: RouteDetailRow) => boolean;
  onRefreshRouteDistance?: (row: RouteDetailRow) => Promise<number | string>;
  onDeleteDay?: () => void;
  onDeleteRouteDay?: (deleteIdx: number) => void;
  addDay?: () => void;

  // optional validation from parent
  validationErrors?: ValidationErrors;
  liveWarningsEnabled?: boolean; // DVI_REQUIRED_V4_PARTNER_MEAL_ROUTE_SPACING_20261129

  // Departure location to lock last row's Next Destination
  departureLocation?: string;

  // Hide Intercity KM only where needed
  hideIntercityKm?: boolean;
  travelExpertCabs?: boolean;
  headerExtra?: React.ReactNode;
  // DVI_TE_TOURS_OPTIMIZE_SAFE_V2
  enableToursOptimization?: boolean;
 routeOptimizationBusy?: boolean;
routeOptimizationMessage?: string;
onOptimizeRoute?: () => void;
onUndoRoute?: () => void;
canUndoRoute?: boolean;
onClearRoute?: () => void;
};

const LOCATION_NOT_AVAILABLE_MESSAGE =
  "Place not available in the system. Please contact Admin to add this location.";

async function fetchStoredDestinationLocations(
  source: string,
  options?: {
    dayNo?: number;
    totalNoOfDays?: number;
    departureLocation?: string;
  }
): Promise<LocationOption[]> {
  const data = await locationsApi.list({
    itineraryMode: true,
    type: "destination",
    source,
    dayNo: options?.dayNo,
    totalNoOfDays: options?.totalNoOfDays,
    departureLocation: options?.departureLocation,
  });

  return (data?.rows || [])
    .map((row, index) => {
      const name = String(row.destination_location || "").trim();
      return {
        id: index + 1,
        name,
      };
    })
    .filter((item) => item.name);
}
export const RouteDetailsBlock = ({
  routeDetails,
  setRouteDetails,
  locations,
  itineraryPreference,
  allowCabsHouseboatPreference = false,
  onOpenViaRoutes,
  isViaRouteDisabled,
  onRefreshRouteDistance,
  onDeleteDay,
  onDeleteRouteDay,
  addDay,
  validationErrors,
  liveWarningsEnabled = true,
  departureLocation,
  headerExtra,
  enableToursOptimization = false,
routeOptimizationBusy = false,
routeOptimizationMessage = "",
onOptimizeRoute,
onUndoRoute,
canUndoRoute = false,
onClearRoute,
  hideIntercityKm = false,
  travelExpertCabs = false,
}: RouteDetailsBlockProps) => {
const houseboats = useHouseboatPreference(
  setRouteDetails,
  itineraryPreference,
  allowCabsHouseboatPreference,
);
  const usage = useDailyVehicleUsagePreview(routeDetails, setRouteDetails, itineraryPreference);
  const sanitizeOptions = (options: AutoSuggestOption[]): AutoSuggestOption[] => {
    const seen = new Set<string>();
    return options
      .map((opt) => ({
        value: String(opt.value || "").trim(),
        label: String(opt.label || opt.value || "").trim(),
      }))
      .filter((opt) => {
        if (!opt.value) return false;
        if (seen.has(opt.value)) return false;
        seen.add(opt.value);
        return true;
      });
  };

  const normalizeLocationText = (value: string) =>
    String(value || "")
      .trim()
      .replace(/\s*\([^)]*\)\s*$/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const resolveMatchingOptionValue = (
    options: AutoSuggestOption[],
    selectedValue: string
  ) => {
    const trimmedValue = String(selectedValue || "").trim();
    if (!trimmedValue) return "";

    const exactMatch = options.find(
      (opt) => String(opt.value || "").trim() === trimmedValue
    );
    if (exactMatch) return exactMatch.value;

    const normalizedSelected = normalizeLocationText(trimmedValue).toLowerCase();
    const normalizedMatch = options.find(
      (opt) => normalizeLocationText(opt.value).toLowerCase() === normalizedSelected
    );

    return normalizedMatch?.value || "";
  };

  // Global fallback options (like PHP selectize list)
  const globalLocationOptions: AutoSuggestOption[] = sanitizeOptions(
    locations.map((loc) => ({
      value: loc.name,
      label: loc.name,
    }))
  );

  // Find the departure location object from locations array
  // DVI_PR1212_DEPARTURE_ROUTE_RETRY_20261208: the validated Departure may be available only as a matched destination.
  const departureLocationObj = resolveSelectedDepartureRouteEndpoint(locations, departureLocation);

  // Row-specific NEXT DESTINATION options (per source)
  const [destinationOptionsMap, setDestinationOptionsMap] = useState<
    Record<number, AutoSuggestOption[]>
  >({});
  const [loadedSources, setLoadedSources] = useState<Record<number, string>>(
    {}
  );

  // After adding a day: focus previous last day's "Next Destination"
  const [focusNextIdx, setFocusNextIdx] = useState<number | null>(null);
const [hoveredDirectRouteRow, setHoveredDirectRouteRow] = useState<number | null>(null);

  // Refs for Next Destination Select trigger buttons
  const nextDestinationRefs = useRef<Array<{ focus: () => void } | null>>([]);
  const addDayButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (focusNextIdx === null) return;

    const t = window.setTimeout(() => {
      nextDestinationRefs.current[focusNextIdx]?.focus();
      setFocusNextIdx(null);
    }, 0);

    return () => window.clearTimeout(t);
  }, [focusNextIdx]);

    // For each row that has a source, load destination list if we haven't yet
  useEffect(() => {
    routeDetails.forEach((row, idx) => {
      if (!row.source) return;

      const requestKey = [
        row.source,
        row.day,
        routeDetails.length,
        departureLocation || "",
      ].join("|");

      const alreadyLoadedForThisSource =
        loadedSources[idx] && loadedSources[idx] === requestKey;
      if (alreadyLoadedForThisSource) return;

      (async () => {
        try {
         const data = await locationsApi.list({
  itineraryMode: true,
  type: "destination",
  source: row.source,
  dayNo: row.day,
  totalNoOfDays: routeDetails.length,
  departureLocation,
});

const destLocations = data.rows
  .map((item, index) => ({
    id: index + 1,
    name: String(item.destination_location || "").trim(),
  }))
  .filter((item) => item.name);

          const opts: AutoSuggestOption[] = destLocations.map((loc) => ({
            value: loc.name,
            label: loc.name,
          }));

          setDestinationOptionsMap((prev) => ({
            ...prev,
            [idx]: opts,
          }));

          setLoadedSources((prev) => ({
            ...prev,
            [idx]: requestKey,
          }));
        } catch (err) {
          console.error(
            "Failed to load destination locations for",
            row.source,
            err
          );
        }
      })();
    });
  }, [routeDetails, loadedSources, departureLocation]);

  useEffect(() => {
  if (routeDetails.length <= 1 || !departureLocationObj) return;

  const lastIdx = routeDetails.length - 1;
  const lastRow = routeDetails[lastIdx];

  if (!lastRow) return;
  if (lastRow.next === departureLocationObj.name) return;

  const updatedRow: RouteDetailRow = {
    ...lastRow,
    next: departureLocationObj.name,
  };

  setRouteDetails((prev) =>
    prev.map((r, i) =>
      i === lastIdx ? updatedRow : r
    )
  );

  void onRefreshRouteDistance?.(updatedRow);
}, [routeDetails.length, departureLocationObj?.name]);

  useEffect(() => {
    const hasInvalidDirectVisit = routeDetails.some((row) => {
      const hasViaRoutes = (row.via_routes?.length ?? 0) > 0 || Boolean(row.via?.trim());
      return hasViaRoutes && row.directVisit === "Yes";
    });

    if (!hasInvalidDirectVisit) return;

    setRouteDetails((prev) =>
      prev.map((row) => {
        const hasViaRoutes = (row.via_routes?.length ?? 0) > 0 || Boolean(row.via?.trim());
        return hasViaRoutes ? { ...row, directVisit: "No" } : row;
      })
    );
  }, [routeDetails, setRouteDetails]);

  const parseDDMMYYYY = (value: string): Date | null => {
    if (!value) return null;
    const [d, m, y] = value.split("/").map(Number);
    if (!d || !m || !y) return null;
    const dt = new Date(y, m - 1, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  };

  const addOneDay = (value: string): string => {
    const dt = parseDDMMYYYY(value);
    if (!dt) return "";
    dt.setDate(dt.getDate() + 1);
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

   // DVI_ROUTE_TWO_DAY_PROGRESS_V1: role-scoped navigation only; rows and persistence are unchanged.
  const dviRouteRole = getAuthenticatedRoleId();
  const dviAdvanceTwoDayGroups = dviRouteRole === USER_ROLES.ADMIN ||
    dviRouteRole === USER_ROLES.ACCOUNTS || isTravelExpertUIAccount();

const moveFocusToNextDestination = (currentRowIdx: number, committedDestination: string) => {
  // DVI_ROUTE_TWO_DAY_PROGRESS_V1: after selecting Day 2, 4, 6... move the next two rows into view.
  // Run only on user selection, not on initial/loaded/prepopulated itinerary data.
  const dviFollowingIndex = currentRowIdx + 1;
  const dviPairCompleted = dviAdvanceTwoDayGroups &&
    currentRowIdx % 2 === 1 &&
    Boolean(committedDestination.trim()) &&
    Boolean(routeDetails[currentRowIdx - 1]?.next?.trim()) &&
    dviFollowingIndex < routeDetails.length;
  if (dviPairCompleted) {
    window.setTimeout(() => {
      const nextRow = document.getElementById(`next-destination-${dviFollowingIndex}`);
      if (!nextRow || !nextRow.isConnected) return;
      // Allow space for DVI's upper navigation while placing next pair near top.
      nextRow.style.scrollMarginTop = "190px";
      const reduceMotion = typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      nextRow.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      // Do not focus the last, departure-locked row. Earlier days remain editable.
      if (dviFollowingIndex < routeDetails.length - 1) {
        window.setTimeout(() => {
          const nextControl = nextDestinationRefs.current[dviFollowingIndex];
          if (nextRow.isConnected) nextControl?.focus();
        }, reduceMotion ? 60 : 380);
      }
    }, 60);
    return;
  }

  const nextIdx = currentRowIdx + 1;

  // Final departure day is locked; do not open it.
  if (nextIdx >= routeDetails.length - 1) {
    if (routeDetails.length === 1) {
      addDayButtonRef.current?.focus();
    }
    return;
  }

  window.setTimeout(() => {
    const element = document.getElementById(`next-destination-${nextIdx}`);

    element?.scrollIntoView({
      behavior: "auto",
      block: "nearest",
    });

    // Focus after scrolling has finished.
    window.setTimeout(() => {
      nextDestinationRefs.current[nextIdx]?.focus();
    }, 100);
  }, 0);
};
const handleAddDay = () => {
    if (addDay) {
      addDay();
      // Scroll to new row after a tick
      setTimeout(() => {
        addDayButtonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
      return;
    }

    // PHP-like behaviour:
    // 1) New day date = last date + 1
    // 2) Move final destination (last.next) down to NEW day "next"
    // 3) Copy last.source into NEW day "source"
    // 4) Clear last.next and focus it (user will pick new destination for last day)
    setRouteDetails((prev) => {
      if (!prev.length) {
       return [
  {
    id: 1,
    day: 1,
    date: "",
    source: "",
    next: "",
    via: "",
    via_routes: [],
    no_of_km: 0,
    directVisit: "No",
  },
];
      }

      const lastIdx = prev.length - 1;
      const last = prev[lastIdx];

      const movedFinalDestination = last.next; // goes to new day next
      const copiedSource = last.source; // goes to new day source

      const updated = [...prev];

      // Clear last day destination (so user selects new Day-Last "Next Destination")
      updated[lastIdx] = {
        ...last,
        next: "",
      };

      // Add new day row
  updated.push({
  id: (last.id ?? last.day) + 1,
  day: last.day + 1,
  date: addOneDay(last.date),
  source: copiedSource,
  next: movedFinalDestination,
  via: "",
  via_routes: [],
  no_of_km: 0,
  directVisit: "No",
});

      return updated;
    });

    // Focus previous last row's "Next Destination" (e.g., Day 8 destination)
    setFocusNextIdx(Math.max(0, routeDetails.length - 1));

    // Scroll to the cleared row so user sees what to fill
    setTimeout(() => {
      const prevLastIdx = Math.max(0, routeDetails.length - 1);
      document.getElementById(`next-destination-${prevLastIdx}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };


  const handleDeleteDay = () => {
  try {
    if (onDeleteDay) {
      onDeleteDay();
      return;
    }
  } catch (err) {
    console.error("Delete day callback failed. Falling back to local delete.", err);
  }

  // Fallback: delete last day locally for contexts that don't wire onDeleteDay.
  setRouteDetails((prev) => {
    if (prev.length <= 1) return prev;

    return prev.slice(0, -1).map((row, index) => ({
      ...row,
      id: index + 1,
      day: index + 1,
    }));
  });

  setDestinationOptionsMap((prev) => {
    const next: Record<number, AutoSuggestOption[]> = {};
    Object.entries(prev).forEach(([key, value]) => {
      const idx = Number(key);
      if (!Number.isNaN(idx) && idx < Math.max(0, routeDetails.length - 1)) {
        next[idx] = value;
      }
    });
    return next;
  });

  setLoadedSources((prev) => {
    const next: Record<number, string> = {};
    Object.entries(prev).forEach(([key, value]) => {
      const idx = Number(key);
      if (!Number.isNaN(idx) && idx < Math.max(0, routeDetails.length - 1)) {
        next[idx] = value;
      }
    });
    return next;
  });
};

const handleDeleteRouteDay = (deleteIdx: number) => {
  const totalDays = routeDetails.length;
  const isFirstTwoDays = deleteIdx === 0 || deleteIdx === 1;
  const isLastDay = deleteIdx === totalDays - 1;

  if (totalDays <= 3 || isFirstTwoDays || isLastDay) {
    return;
  }

  setDestinationOptionsMap((prev) => {
    const next: Record<number, AutoSuggestOption[]> = {};

    Object.entries(prev).forEach(([key, value]) => {
      const oldIdx = Number(key);

      if (Number.isNaN(oldIdx)) return;
      if (oldIdx === deleteIdx) return;

      const newIdx = oldIdx > deleteIdx ? oldIdx - 1 : oldIdx;
      next[newIdx] = value;
    });

    return next;
  });

  setLoadedSources((prev) => {
    const next: Record<number, string> = {};

    Object.entries(prev).forEach(([key, value]) => {
      const oldIdx = Number(key);

      if (Number.isNaN(oldIdx)) return;
      if (oldIdx === deleteIdx) return;

      const newIdx = oldIdx > deleteIdx ? oldIdx - 1 : oldIdx;
      next[newIdx] = value;
    });

    return next;
  });

  if (onDeleteRouteDay) {
    onDeleteRouteDay(deleteIdx);
    return;
  }

  // Fallback only: used when parent does not provide date/calendar sync.
  setRouteDetails((prev) =>
    prev
      .filter((_, index) => index !== deleteIdx)
      .map((row, index) => ({
        ...row,
        id: index + 1,
        day: index + 1,
      }))
  );
};

  const firstRouteSourceError = validationErrors?.firstRouteSource;
  const firstRouteNextError = validationErrors?.firstRouteNext;

  return (
    <Card data-dvi-live-route-incomplete={liveWarningsEnabled && (!routeDetails.length || routeDetails.some((row) => !String(row.source || "").trim() || !String(row.next || "").trim() || !String(row.date || "").trim())) ? "true" : undefined} data-dvi-te-route={travelExpertCabs ? "true" : undefined} className="border border-[#efdef8] rounded-lg bg-white shadow-none overflow-visible">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className={travelExpertCabs ? "text-[24px] font-bold text-[#4a4260]" : "text-base font-semibold text-[#4a4260]"}>
            <span data-dvi-route-heading>Route Details</span>
          </CardTitle>
          {usage.visible && (
            <Button type="button" size="sm" variant="outline" className="ml-auto h-8 border-violet-300 text-violet-700" onClick={usage.enableAll}>
              Enable All Vehicles
            </Button>
          )}
          {headerExtra}
        </div>
      </CardHeader>
      <CardContent className="pt-0 overflow-visible pb-4">
<div data-dvi-route-table-wrap="true" className="w-full min-w-0">
  <table
    data-dvi-route-layout="compact"
    data-dvi-route-usage={usage.visible ? "preview" : undefined}
    data-dvi-route-km={hideIntercityKm ? "hidden" : "visible"}
    className="w-full caption-bottom text-sm table-fixed"
  >
  <colgroup>
    <col data-dvi-route-column="day" />
    <col data-dvi-route-column="date" />
    <col data-dvi-route-column="from" />
    <col data-dvi-route-column="via" />
    <col data-dvi-route-column="to" />
    {usage.visible && <col data-dvi-route-column="usage" />}
    {!hideIntercityKm && <col data-dvi-route-column="km" />}
    <col data-dvi-route-column="explore" />
  </colgroup>

  <TableHeader>
    <TableRow className="bg-[#faf1ff]">
      <TableHead className="px-2 text-xs text-[#4a4260]">
        Day
      </TableHead>

      <TableHead className="px-2 text-xs text-[#4a4260]">
        Travel Date
      </TableHead>

      <TableHead className="px-2 text-xs text-[#4a4260]">
        From
      </TableHead>

      <TableHead
        data-dvi-route-column="via"
        className={travelExpertCabs
          ? "px-2 text-center whitespace-nowrap align-middle text-[15px] font-semibold leading-tight text-[#4a4260]"
          : "px-2 text-xs text-[#4a4260] text-center leading-tight"}
        title="Intermediate locations visited during travel."
      >
        {travelExpertCabs ? (
          <span className="inline-flex items-center justify-center gap-1">Via / Enroute <span className="cursor-help">ⓘ</span></span>
        ) : (<>Via / Enroute <span className="cursor-help">ⓘ</span></>)}
      </TableHead>

      <TableHead className="px-2 text-xs text-[#4a4260]">
        To
      </TableHead>
      {usage.visible && (
        <TableHead data-dvi-route-column="usage" className="px-1 text-center text-xs text-[#4a4260]">Vehicle Usage</TableHead>
      )}

      {!hideIntercityKm && (
        <TableHead className="px-2 text-xs text-[#4a4260] text-center">
          Intercity KM
        </TableHead>
      )}

<TableHead
  className={travelExpertCabs
    ? "px-2 text-center whitespace-nowrap align-middle text-[15px] font-semibold leading-tight text-[#4a4260]"
    : "px-0 text-xs text-[#4a4260] text-left leading-tight"}
  data-dvi-route-column="explore"
  title="Explore Destination means local sightseeing after arriving at the destination."
>
  {travelExpertCabs ? (
    <span className="inline-flex items-center justify-center gap-1">Explore Destination <span className="cursor-help">ⓘ</span></span>
  ) : (<>Explore Destination <span className="cursor-help">ⓘ</span></>)}
</TableHead>

    </TableRow>
  </TableHeader>

          <TableBody>
            {routeDetails.map((row, idx) => {
const isFirstRow = idx === 0;
const isLastRow = idx === routeDetails.length - 1;
const shouldLockAsDepartureRow = routeDetails.length > 1 && isLastRow;
const hasViaRoutes = (row.via_routes?.length ?? 0) > 0 || Boolean(row.via?.trim());
const standbyPreview = usage.visible && row.vehicleUsagePreview === "STANDBY";
const viaRouteDisabled = standbyPreview || Boolean(isViaRouteDisabled?.(row));
const exploreDisabled = standbyPreview || hasViaRoutes;
const viaLabels = (row.via_routes?.length
  ? row.via_routes.map((item) => item.itinerary_via_location_name)
  : String(row.via || "").split(",")).map((label) => label.trim()).filter(Boolean);
const viaCount = row.via_routes?.length || viaLabels.length;


              // For last row, if departure location exists, lock to it
              let rowSpecificOptions: AutoSuggestOption[];
              let isLastRowLocked = false;
              let nextDestinationValue = row.next;

            if (shouldLockAsDepartureRow && departureLocationObj) {
  // Lock only the actual last day when total days > 1
  rowSpecificOptions = [
    {
      value: departureLocationObj.name,
      label: departureLocationObj.name,
    },
  ];
  isLastRowLocked = true;
  nextDestinationValue = departureLocationObj.name;
} else {
                // Normal row: use provided options or global fallback
                rowSpecificOptions =
                  destinationOptionsMap[idx] &&
                  destinationOptionsMap[idx]!.length > 0
                    ? destinationOptionsMap[idx]!
                    : globalLocationOptions;
                // Preserve an already-loaded Suggested Route destination.
                const currentSuggestedDestination = String(nextDestinationValue || "").trim();
                if (currentSuggestedDestination && !rowSpecificOptions.some(
                  (option) =>
                    normalizeLocationText(option.value).toLowerCase() ===
                    normalizeLocationText(currentSuggestedDestination).toLowerCase()
                )) {
                  rowSpecificOptions = [
                    { value: currentSuggestedDestination, label: currentSuggestedDestination },
                    ...rowSpecificOptions,
                  ];
                }
              }

              const safeOptions = prioritizeExistingItineraryLocation(sanitizeOptions(rowSpecificOptions), departureLocation);
              const safeNextDestinationValue = resolveMatchingOptionValue(
                safeOptions,
                nextDestinationValue
              ) || undefined;

              return (
<TableRow
  key={idx}
  data-dvi-route-date-missing={liveWarningsEnabled && !String(row.date || "").trim() ? "true" : undefined}
  data-dvi-route-source-missing={liveWarningsEnabled && !String(row.source || "").trim() ? "true" : undefined}
  data-dvi-route-next-missing={liveWarningsEnabled && !String(row.next || "").trim() ? "true" : undefined}
  className="overflow-visible"
  style={{
    position: "relative",
    zIndex:
      hoveredDirectRouteRow === idx
        ? routeDetails.length + 10
        : routeDetails.length - idx,
  }}
>
  <TableCell data-dvi-route-column="day" className="px-2 whitespace-nowrap">
    <div className="flex flex-col items-start gap-0.5">
      <span>{`DAY ${row.day}`}</span>
      {routeDetails.length > 3 && idx > 1 && idx < routeDetails.length - 1 && (
        <button type="button" onClick={() => handleDeleteRouteDay(idx)}
          className="inline-flex h-6 w-6 items-center justify-center rounded text-lg leading-none text-red-600 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500"
          title={`Delete Day ${row.day}`} aria-label={`Delete Day ${row.day}`}>×</button>
      )}
    </div>
  </TableCell>

  <TableCell data-dvi-route-column="date" className="px-2">
    <Input
      tabIndex={-1}
      readOnly
      title={row.date || undefined}
      placeholder="DD/MM/YYYY"
      value={row.date}
      className="h-8 rounded-md border-[#e5d7f6] bg-[#f9f4ff] cursor-not-allowed text-xs"
    />
  </TableCell>

  <TableCell
  data-dvi-route-column="from"
  title={row.source || undefined}
  data-field={isFirstRow ? "firstRouteSource" : undefined}
  className={`px-2 ${isFirstRow && firstRouteSourceError ? "align-top" : ""}`}
>
    <div
      className={
        isFirstRow && firstRouteSourceError
          ? "border border-red-500 rounded-md p-1"
          : ""
      }
    >
      <Input
        tabIndex={-1}
        readOnly
        placeholder="Source Location"
        value={row.source}
        className="h-8 rounded-md border-[#e5d7f6] bg-[#f9f4ff] cursor-not-allowed"
      />
    </div>
    {isFirstRow && firstRouteSourceError && (
      <p className="mt-1 text-xs text-red-500">
        {firstRouteSourceError}
      </p>
    )}
  </TableCell>

 <TableCell data-dvi-route-column="via" className={travelExpertCabs ? "px-2 text-center" : "pl-0 pr-1 text-left"}>
  <button
    type="button"
    disabled={viaRouteDisabled}
    aria-disabled={viaRouteDisabled}
    aria-label={`Day ${row.day}: ${viaCount > 0 ? `${viaCount} Via` : "Add Via Route"}` }
    onClick={() => {
      if (viaRouteDisabled) return;
      onOpenViaRoutes?.(row);
    }}
    className={`btn btn-outline-primary btn-sm max-w-full whitespace-nowrap ${
      viaRouteDisabled ? "opacity-50 cursor-not-allowed" : ""
    }`}
    title={
      standbyPreview ? "No Vehicle (preview)" : viaRouteDisabled
        ? "Enroute Visits are unavailable on Day 1 for an early-morning arrival when travelling to a different destination."
        : viaLabels.join(" → ") || "Add intermediate locations"
    }
  >
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <i className="ti ti-route" aria-hidden="true" />
      {viaCount > 0 ? `${viaCount} Via` : "+ Via"}
    </span>
  </button>
</TableCell>

  <TableCell
  data-dvi-route-column="to"
  data-field={isFirstRow ? "firstRouteNext" : undefined}
  className={`px-2 relative overflow-visible ${
    isFirstRow && firstRouteNextError ? "align-top" : ""
  }`}
>
    <div
      id={`next-destination-${idx}`}
      title={row.next || undefined}
      className={`flex w-full min-w-0 items-center gap-2 ${
        isFirstRow && firstRouteNextError
          ? "border border-red-500 rounded-md p-1"
          : ""
      }`}
    >
<div
  ref={(el) => {
    nextDestinationRefs.current[idx] = el
      ? {
          focus: () => {
            const control = el.querySelector(
              "button, input"
            ) as HTMLElement | null;

            control?.focus();
            control?.click();
          },
        }
      : null;
  }}
className={`min-w-0 flex-1 ${
  isLastRowLocked ? "pointer-events-none opacity-60" : ""
}`}
>
  <AutoSuggestSelect
    mode="single"
    prioritizeMainLocation
    portalDropdown
    dropdownPlacement={idx > 0 && idx === routeDetails.length - 2 ? "top" : "bottom"}
    value={safeNextDestinationValue || ""}
    onChange={async (val) => {
      if (isLastRowLocked) return;

const chosen = String(val || "");

void houseboats.promptForDestination(
  row,
  chosen,
  !isLastRow,
);

      const updatedRow: RouteDetailRow = {
        ...row,
        next: chosen,
        preferHouseboats: chosen === row.next ? row.preferHouseboats : undefined,
        via: "",
        via_routes: [],
        no_of_km: 0,
      };

      // DVI_TE_ROUTE_CHAIN_FIX_V2
      // Every next-day Source must match the previous-day To.
      setRouteDetails((prev) => {
        if (!prev[idx]) return prev;

        const updated = [...prev];

        updated[idx] = {
          ...prev[idx],
          next: chosen,
          preferHouseboats: chosen === prev[idx].next ? prev[idx].preferHouseboats : undefined,
          itinerary_route_id: undefined,
          via: "",
          via_routes: [],
          no_of_km: 0,
          directVisit: "No",
        };

        for (let i = idx + 1; i < updated.length; i++) {
          const expectedSource = String(updated[i - 1].next || "").trim();

          if (updated[i].source === expectedSource) continue;

          updated[i] = {
            ...updated[i],
            source: expectedSource,
            itinerary_route_id: undefined,
            via: "",
            via_routes: [],
            no_of_km: 0,
            directVisit: "No",
          };
        }

        return updated;
      });

const destinationCity = chosen
  .split(",")[0]
  .trim()
  .toLowerCase();

const isAlleppeyHouseboatDestination =
  !isLastRow &&
  chosen !== row.next &&
  (itineraryPreference === "both" ||
    itineraryPreference === "hotel" ||
    (itineraryPreference === "vehicle" && allowCabsHouseboatPreference)) &&
  (destinationCity === "alleppey" ||
    destinationCity === "alappuzha");

if (!isAlleppeyHouseboatDestination) {
  moveFocusToNextDestination(idx, chosen);
}

if (onRefreshRouteDistance) {
        const km = await onRefreshRouteDistance(updatedRow);

        setRouteDetails((prev) => {
          const updated = [...prev];

          if (
            updated[idx].source === updatedRow.source &&
            updated[idx].next === updatedRow.next
          ) {
            updated[idx] = {
              ...updated[idx],
              no_of_km: km ?? 0,
            };
          }

          return updated;
        });
      }

    }}
      options={safeOptions}
    placeholder={
      safeOptions.length === 0
        ? row.source
          ? "Loading destinations…"
          : "Select a source first"
        : "Next Destination"
    }
    noResultsMessage={LOCATION_NOT_AVAILABLE_MESSAGE}
    disabled={isLastRowLocked}
  />
</div>
      {!isLastRow && houseboats.switchFor(row)}
    </div>
    {isFirstRow && firstRouteNextError && (
      <p className="mt-1 text-xs text-red-500">
        {firstRouteNextError}
      </p>
    )}
  </TableCell>


{usage.visible && (
  <TableCell data-dvi-route-column="usage" className="px-1 text-center">
    <VehicleUsagePreviewControl row={row} onClick={() => usage.toggle(row)} disabled={itineraryPreference === "hotel" && !standbyPreview} />
  </TableCell>
)}
{!hideIntercityKm && (
  <TableCell data-dvi-route-column="km" className="px-2 text-center">
  <Input
    tabIndex={-1}
    readOnly
    placeholder="KM"
    value={row.no_of_km ?? 0}
    className="h-8 w-full max-w-[85px] mx-auto rounded-md border-[#e5d7f6] bg-[#f9f4ff] cursor-not-allowed text-xs text-center"
  />
</TableCell>
)}

<TableCell data-dvi-route-column="explore" className="px-2 text-center">
<TooltipProvider delayDuration={100}>
  <Tooltip>
    <TooltipTrigger asChild>
    <span
  className={`inline-flex items-center ${
    exploreDisabled ? "cursor-not-allowed" : ""
  }`}
  tabIndex={exploreDisabled ? 0 : undefined}
  onMouseEnter={() => setHoveredDirectRouteRow(idx)}
  onMouseLeave={() => setHoveredDirectRouteRow(null)}
  onBlur={() => setHoveredDirectRouteRow(null)}
  onFocus={() => setHoveredDirectRouteRow(idx)}
>
        <button
          type="button"
          aria-label={`Day ${row.day}: Explore Destination`}
          aria-pressed={!standbyPreview && row.directVisit === "Yes"}
          aria-disabled={exploreDisabled}
          disabled={exploreDisabled}
          className={`hotel-toggle ${
            !standbyPreview && row.directVisit === "Yes" ? "active" : ""
          } ${exploreDisabled ? "pointer-events-none opacity-50" : ""}`}
          title={
            standbyPreview ? "No Vehicle (preview)" : !hasViaRoutes
              ? "Explore Destination: Include local sightseeing and attractions after arriving at this destination."
              : undefined
          }
          onClick={() => {
            if (exploreDisabled) return;

            setRouteDetails((prev) =>
              prev.map((r, i) =>
                i === idx
                  ? {
                      ...r,
                      directVisit:
                        r.directVisit === "Yes" ? "No" : "Yes",
                    }
                  : r
              )
            );
          }}
        >
          <span className="hotel-toggle-knob"></span>
        </button>
      </span>
    </TooltipTrigger>

    {exploreDisabled && (
      <TooltipContent
        side="top"
        align="center"
        sideOffset={8}
        className="z-[1000] max-w-[240px] rounded-md border border-amber-200 bg-white px-3 py-2 text-left text-xs text-gray-700 shadow-lg"
      >
        <p className="font-semibold text-amber-700">
          {standbyPreview ? "No Vehicle (preview)" : "Via Route already selected"}
        </p>
        <p className="mt-1">
          {standbyPreview ? "Reactivate the vehicle to restore your existing selection." : `Remove the Via Route for Day ${row.day} before enabling Explore Destination.`}
        </p>
      </TooltipContent>
    )}
  </Tooltip>
</TooltipProvider>
</TableCell>

</TableRow>
              );
            })}
          </TableBody>
        </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Button
          ref={addDayButtonRef}
          type="button"
          onClick={handleAddDay}
          className="bg-[#f054b5] hover:bg-[#e249a9]"
        >
          + Add Day
        </Button>
          {enableToursOptimization && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
         <Button type="button" variant="outline" disabled={routeOptimizationBusy || usage.hasStandby} onClick={onOptimizeRoute} className="border-violet-300 font-semibold text-violet-700 hover:bg-violet-50">
  {routeOptimizationBusy ? "Optimizing..." : "Optimize Route"}
</Button>

{onUndoRoute && (
  <Button type="button" variant="outline" disabled={routeOptimizationBusy || usage.hasStandby || !canUndoRoute} onClick={onUndoRoute} className="border-violet-300 font-semibold text-violet-700 hover:bg-violet-50">Undo Route</Button>
)}

<Button type="button" variant="outline" disabled={routeOptimizationBusy || usage.hasStandby} onClick={onClearRoute} className="border-violet-300 font-semibold text-violet-700 hover:bg-violet-50">Clear Route</Button>
            </div>
          )}
        </div>
        {enableToursOptimization && routeOptimizationMessage && (
          <p role="status" className={`mt-2 text-sm font-medium ${routeOptimizationMessage.startsWith("⚠") ? "text-amber-700" : routeOptimizationMessage.startsWith("🎉") ? "text-green-700" : "text-violet-700"}`}>{routeOptimizationMessage}</p>
        )}

      </CardContent>
      {houseboats.dialog}
      {usage.visible && <VehicleUsagePreviewDialog pending={usage.pending} onCancel={usage.cancel} onConfirm={usage.confirm} />}
    </Card>
  );
};
