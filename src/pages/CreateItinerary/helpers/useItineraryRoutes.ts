import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
// FILE: src/pages/CreateItinerary/useItineraryRoutes.ts

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchViaRouteForm,
  SimpleOption,
} from "@/services/itineraryDropdownsMock";
import { api } from "@/lib/api";
import { locationsApi } from "@/services/locations";
import {
  splitViaString,
  toDDMMYYYY,
} from "./itineraryUtils";
import { shouldDisableEarlyMorningViaRoutes } from "./transportEarlyArrival";

export type ViaRouteItem = {
  itinerary_via_location_ID: number;
  itinerary_via_location_name: string;
};

export type RouteRow = {
  vehicleUsagePreview?: "STANDBY";
  ownTransportConfirmedFor?: string;
  id: number;
  itinerary_route_id?: number;
  day: number;
  date: string;
  source: string;
  next: string;
  via: string; // comma separated hotspots for this segment
  via_routes: ViaRouteItem[]; // array of via route objects for backend
  /** Per-day explicit hotspot choices, keyed by stored Via Route ID. */
  via_hotspot_selections?: Record<string, number[]>;
  no_of_km?: number | string; // intercity distance between source and next
  directVisit: "Yes" | "No";
  preferHouseboats?: boolean;
};

type ToastFn = (opts: {
  title?: string;
  description?: string;
  variant?: "default" | "destructive";
}) => void;

type UseItineraryRoutesArgs = {
  tripStartDate: string;
  tripEndDate: string;
  startTime: string;
  arrivalLocation: string;
  departureLocation: string;
  itineraryPlanId: number | null;
  inlineRouteStarts?: number[];
  toast: ToastFn;
};

const DEFAULT_INLINE_ROUTE_STARTS: number[] = [0];

export function useItineraryRoutes({
  tripStartDate,
  tripEndDate,
  startTime,
  arrivalLocation,
  departureLocation,
  itineraryPlanId,
  inlineRouteStarts = DEFAULT_INLINE_ROUTE_STARTS,
  toast,
}: UseItineraryRoutesArgs) {
  const [routeDetails, setRouteDetails] = useState<RouteRow[]>([
  {
    id: 1,
    itinerary_route_id: undefined,
    day: 1,
    date: "",
    source: "",
    next: "",
    via: "",
    via_routes: [],
    no_of_km: 0,
    directVisit: "No",
  },
]);

  const [viaDialogOpen, setViaDialogOpen] = useState(false);
  const [activeViaRouteRow, setActiveViaRouteRow] = useState<RouteRow | null>(
    null
  );
    const [viaRoutes, setViaRoutes] = useState<SimpleOption[]>([]);
  const [viaRoutesLoading, setViaRoutesLoading] = useState(false);
  const [viaRoutesError, setViaRoutesError] = useState("");
  const viaRoutesRequestRef = useRef(0);
  /* DVI_TE_VIA_450_INLINE_ERROR_V1: visible, accessible Via Route error inside popup. */
  const [viaValidationError, setViaValidationError] = useState("");

  const [activeViaRouteIds, setActiveViaRouteIds] = useState<string[]>([]);

  const isViaRouteDisabled = useCallback(
    (row: RouteRow): boolean =>
      shouldDisableEarlyMorningViaRoutes({
        day: row.day,
        startTime,
        source: row.source,
        next: row.next,
      }),
    [startTime]
  );

  const refreshRouteDistance = useCallback(
    async (row: RouteRow): Promise<number | string> => {
      if (!row.source || !row.next) return 0;

      try {
        // With no via routes selected, use the stored direct
        // source -> destination route.
        const response = await locationsApi.list({
          source: row.source,
          destination: row.next,
          page: 1,
          pageSize: 1,
        });

        return response.rows[0]?.distance_km ?? 0;
      } catch (err) {
        console.error("Failed to refresh direct route distance", err);
        return 0;
      }
    },
    []
  );

  useEffect(() => {
    const firstRoute =
      routeDetails.find((row) => Number(row.day) === 1) ??
      routeDetails[0];

    if (!firstRoute || !isViaRouteDisabled(firstRoute)) {
      return;
    }

    // If the Via Route dialog is currently open for Day 1,
    // close it immediately when the route becomes unavailable.
    if (activeViaRouteRow?.id === firstRoute.id) {
      ++viaRoutesRequestRef.current;
      setViaRoutesLoading(false);
      setViaRoutesError("");
      setViaDialogOpen(false);
      setActiveViaRouteRow(null);
      setActiveViaRouteIds([]);
    }

    const hasViaRoutes =
      (firstRoute.via_routes?.length ?? 0) > 0 ||
      Boolean(firstRoute.via?.trim());

    if (!hasViaRoutes) {
      return;
    }

    // Early morning + moving to another destination:
    // remove any previously selected Via Routes.
    const clearedRoute: RouteRow = {
      ...firstRoute,
      via: "",
      via_routes: [],
      via_hotspot_selections: {},
      no_of_km: 0,
    };

    setRouteDetails((prev) =>
      prev.map((row) =>
        row.id === firstRoute.id ? clearedRoute : row
      )
    );

    // Restore the direct Source -> Destination distance.
    void refreshRouteDistance(clearedRoute).then((km) => {
      setRouteDetails((prev) =>
        prev.map((row) =>
          row.id === clearedRoute.id &&
          row.source === clearedRoute.source &&
          row.next === clearedRoute.next &&
          isViaRouteDisabled(row) &&
          (row.via_routes?.length ?? 0) === 0 &&
          !row.via?.trim()
            ? {
                ...row,
                no_of_km: km ?? 0,
              }
            : row
        )
      );
    });
  }, [
    activeViaRouteRow,
    isViaRouteDisabled,
    refreshRouteDistance,
    routeDetails,
  ]);

// ----------------- auto-generate routes from dates -----------------

useEffect(() => {
  if (!tripStartDate || !tripEndDate) return;

  const parse = (value: string): Date | null => {
    const [d, m, y] = value.split("/").map(Number);

    if (!d || !m || !y) {
      return null;
    }

    return new Date(y, m - 1, d);
  };

  const start = parse(tripStartDate);
  const end = parse(tripEndDate);

  if (!start || !end || end < start) {
    return;
  }

  // Use calendar days instead of elapsed local milliseconds.
  // This avoids DST/timezone related day-count problems.
  const startUtc = Date.UTC(
    start.getFullYear(),
    start.getMonth(),
    start.getDate()
  );

  const endUtc = Date.UTC(
    end.getFullYear(),
    end.getMonth(),
    end.getDate()
  );

  const ONE_DAY = 24 * 60 * 60 * 1000;

  const totalDays =
    Math.floor((endUtc - startUtc) / ONE_DAY) + 1;

setRouteDetails((prev) => {
  // Inline routes are managed as separate route sections.
  // Do not regenerate their rows using the global trip date range.
  // This prevents Route 2 from being removed or overwritten.
  if (inlineRouteStarts.length > 1) {
    return prev;
  }

  const nextRoutes: RouteRow[] = [];

  for (let i = 0; i < totalDays; i++) {
      const currentDate = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + i
      );

      const existing = prev[i];

    const previousSource = existing?.source ?? "";
const previousNext = existing?.next ?? "";

// If the itinerary is expanded, the route that used to be the final
// day becomes an intermediate day. Its previous final destination must
// not be silently reused as the new intermediate destination.
//
// Example:
// 1D: Chennai -> Chennai Airport
// becomes 2D:
// Day 1 must NOT remain Chennai -> Chennai Airport automatically.
const becameIntermediateRoute =
  totalDays > prev.length &&
  Boolean(existing) &&
  i === prev.length - 1 &&
  i < totalDays - 1 &&
  !inlineRouteStarts.includes(i + 1);
const previousGeneratedDestination =
  i > 0 ? nextRoutes[i - 1]?.next ?? "" : "";

const isNewRouteStart =
  i > 0 && inlineRouteStarts?.includes(i);

const nextSource = isNewRouteStart
  ? previousSource
  : i === 0 && arrivalLocation
    ? arrivalLocation
    : previousSource.trim()
      ? previousSource
      : previousGeneratedDestination;

const nextDestination =
  i === totalDays - 1 && departureLocation
    ? departureLocation
    : becameIntermediateRoute
      ? ""
      : previousNext;

const routeChanged =
  Boolean(existing) &&
  (
    previousSource !== nextSource ||
    previousNext !== nextDestination
  );

      nextRoutes.push({
        id: existing?.id ?? i + 1,

        // A route ID belongs to the previous source/destination pair.
        // Do not reuse it when the route itself has changed.
        itinerary_route_id: routeChanged
          ? undefined
          : existing?.itinerary_route_id,

        day: i + 1,
        date: toDDMMYYYY(currentDate),

        source: nextSource,
        next: nextDestination,
        preferHouseboats: previousNext === nextDestination ? existing?.preferHouseboats : undefined,
        vehicleUsagePreview: !routeChanged && existing?.date === toDDMMYYYY(currentDate) ? existing.vehicleUsagePreview : undefined,
        ownTransportConfirmedFor: !routeChanged && existing?.date === toDDMMYYYY(currentDate) ? existing.ownTransportConfirmedFor : undefined,

        // Via-route and distance information also belong to the old
        // source/destination pair. Clear them only for a genuine route change.
        via: routeChanged
          ? ""
          : existing?.via ?? "",

        via_routes: routeChanged
          ? []
          : existing?.via_routes ?? [],
        via_hotspot_selections: routeChanged ? {} : existing?.via_hotspot_selections ?? {},

        no_of_km: routeChanged
          ? 0
          : existing?.no_of_km ?? 0,

        directVisit: routeChanged
          ? "No"
          : existing?.directVisit ?? "No",
      });
    }

    return nextRoutes;
  });
}, [
  tripStartDate,
  tripEndDate,
  arrivalLocation,
  departureLocation,
  inlineRouteStarts,
]);

  // ----------------- handlers: Via Route popup -----------------

  const openViaRoutes = async (row: RouteRow) => {
    if (row.vehicleUsagePreview === "STANDBY") {
      toast({ title: "No Vehicle (preview)", description: "Reactivate the vehicle to select Via Routes.", variant: "destructive" });
      return;
    }
    if (!row.source || !row.next) {
      toast({
        title: "Select locations first",
        description:
          "Please choose both Source Location and Next Visiting Place before adding via routes.",
        variant: "destructive",
      });
      return;
    }

    if (isViaRouteDisabled(row)) {
      toast({
        title: "Enroute Visits unavailable",
        description:
          "Enroute Visits are not available on Day 1 for an early-morning arrival when the guest is travelling to a different destination.",
        variant: "destructive",
      });
      return;
    }

    const requestId = ++viaRoutesRequestRef.current;
    setViaValidationError("");
    setViaRoutesError("");
    setViaRoutesLoading(true);
    setViaRoutes([]);
    setActiveViaRouteIds((row.via_routes ?? []).map(v => String(v.itinerary_via_location_ID)));
    setActiveViaRouteRow(row);
    setViaDialogOpen(true);

    try {

      const form = await fetchViaRouteForm({
        dayNo: row.day,
        source: row.source,
        next: row.next,
        date: row.date || "",
        itineraryPlanId,
      });

      if (requestId !== viaRoutesRequestRef.current) return;
      setViaRoutes(form.options);

      // For EDIT mode: use IDs from backend (form.existingIds)
      // For NEW mode: use IDs from component state (row.via_routes)
      let currentViaIds: string[] = [];
      
      if (itineraryPlanId && form.existingIds && form.existingIds.length > 0) {
        // Editing existing itinerary - use backend data
        currentViaIds = form.existingIds;
      } else if (row.via_routes && row.via_routes.length > 0) {
        // New itinerary - use state data
        currentViaIds = row.via_routes.map(v => String(v.itinerary_via_location_ID));
      }

      setActiveViaRouteIds(currentViaIds);

      // Update via text display if we have labels
      const viaLabels =
        form.existingLabels && form.existingLabels.length
          ? form.existingLabels
          : row.via_routes && row.via_routes.length > 0
          ? row.via_routes.map(v => v.itinerary_via_location_name)
          : splitViaString(row.via);

      if (viaLabels.length) {
        const viaText = viaLabels.join(", ");

        setRouteDetails((prev) =>
          prev.map((r) => (r.id === row.id ? { ...r, via: viaText } : r))
        );

        setActiveViaRouteRow((prev) =>
          prev && prev.id === row.id ? { ...prev, via: viaText } : prev
        );
      }
    } catch (err) {
      if (requestId !== viaRoutesRequestRef.current) return;
      console.error("Failed to open via routes form", err);
      setViaRoutesError("Via Routes could not be loaded. Check the connection and retry.");
    } finally {
      if (requestId === viaRoutesRequestRef.current) setViaRoutesLoading(false);
    }
  };

  const handleViaDialogSubmit = async (selectedOptions: SimpleOption[], selectedViaHotspots: Record<string, number[]> = {}) => {
  if (viaRoutesLoading || viaRoutesError) return;
  if (!activeViaRouteRow) {
    setViaDialogOpen(false);
    return;
  }

  const currentActiveRoute =
    routeDetails.find((row) => row.id === activeViaRouteRow.id) ??
    activeViaRouteRow;

  if (currentActiveRoute.vehicleUsagePreview === "STANDBY") {
    setViaDialogOpen(false);
    setActiveViaRouteRow(null);
    setActiveViaRouteIds([]);
    return;
  }
  if (isViaRouteDisabled(currentActiveRoute)) {
    setViaDialogOpen(false);
    setActiveViaRouteRow(null);
    setActiveViaRouteIds([]);

    toast({
      title: "Enroute Visits unavailable",
      description:
        "Day 1 Enroute Visits are disabled for an early-morning arrival when the guest is travelling to a different destination.",
      variant: "destructive",
    });

    return;
  }

  try {
    const viaRouteIds = selectedOptions.map((o) => o.id);

    // CASE 1: User removed all via routes → clear VIA and KM only for this row
    if (!viaRouteIds.length) {
  const updatedRow: RouteRow = {
    ...activeViaRouteRow,
    via: "",
    via_routes: [],
    via_hotspot_selections: {},
    no_of_km: 0,
  };

  setRouteDetails((prev) =>
    prev.map((r) =>
      r.id === activeViaRouteRow.id
        ? updatedRow
        : r
    )
  );

  // Recalculate direct source -> destination distance using the same API
  await refreshRouteDistance(updatedRow);

  setViaDialogOpen(false);
  setActiveViaRouteRow(null);
  setActiveViaRouteIds([]);

  toast({
    description: "Via Route removed for this day.",
  });

  return;
}
    // CASE 2: We have via routes selected → validate and read total KM
    const checkBody = {
      source: activeViaRouteRow.source,
      destination: activeViaRouteRow.next,
      via_routes: viaRouteIds,
    };

    const useRoadPreview = isTravelExpertUIAccount() && viaRouteIds.length > 1;
    const checkData = await api(
      useRoadPreview ? "/itinerary-via-routes/optimize-preview" : "/itinerary-via-routes/check-distance-limit",
      {
        method: "POST",
        body: checkBody,
      }
    );
    if (useRoadPreview && checkData?.success) {
      const data = checkData.data;
      if (data?.distance_source !== "osrm" || typeof data.total_km !== "number" || !Number.isFinite(data.total_km) || data.total_km <= 0 ||
          !Array.isArray(data.via_route_ids) || JSON.stringify(data.via_route_ids.map(String)) !== JSON.stringify(viaRouteIds.map(String))) {
        setViaValidationError("Verified Via Route order or distance changed. Reopen the Via Route popup and try again.");
        return;
      }
    }

        /* DVI_TE_DAILY_450KM_V1: Travel Expert only; check this day's whole selected route before accepting a new Via location. */
    if (isTravelExpertUIAccount()) {
      const teKmRaw = checkData?.data?.total_km ?? checkData?.total_km ??
        checkData?.data?.total_distance_km ?? checkData?.total_distance_km ??
        checkData?.data?.distance_km ?? checkData?.distance_km;
      const teNewRouteKm = Number(teKmRaw);
      const teOtherRouteKm = routeDetails.reduce((sum, other) => {
        if (other.id === activeViaRouteRow.id) return sum;
        if (activeViaRouteRow.date && other.date) {
          if (other.date !== activeViaRouteRow.date) return sum;
        } else if (Number(other.day) !== Number(activeViaRouteRow.day)) return sum;
        const km = Number(String(other.no_of_km ?? 0).replace(/,/g, ""));
        return sum + (Number.isFinite(km) && km > 0 ? km : 0);
      }, 0);
      const teDailyTotalKm = teNewRouteKm + teOtherRouteKm;
      if (Number.isFinite(teNewRouteKm) && teDailyTotalKm > 450) {
        setViaValidationError("Day " + activeViaRouteRow.day + ": " + teDailyTotalKm.toFixed(1) + " km exceeds the 450 km daily limit. This Via Route was not accepted. Choose a closer location.");
        return;
      }
      // Successful server checks must include a measured total; never accept an unmeasured detour.
      if (checkData?.success && (!Number.isFinite(teNewRouteKm) || teNewRouteKm < 0)) {
        setViaValidationError("The Via Route distance is unavailable. This location was not accepted; please retry.");
        return;
      }
    }

if (!checkData?.success) {
      const msg =
        checkData?.errors?.result_error || "Distance KM Limit Exceeded !!!";
      if (isTravelExpertUIAccount()) { setViaValidationError(String(msg)); } else { toast({
        title: "Via Route Limit",
        description: msg,
        variant: "destructive",
      }); }
      return;
    }

    // Try to read total KM from API response
    const rawKm =
      checkData?.data?.total_km ??
      checkData?.data?.total_distance_km ??
      checkData?.total_km ??
      checkData?.total_distance_km ??
      checkData?.distance_km;

    const calculatedKm = Number(rawKm);
    const finalKm = Number.isFinite(calculatedKm) ? calculatedKm : 0;

    const viaText = selectedOptions.map((o) => o.label).join(", ");
    const viaRoutesArray = selectedOptions.map((o) => ({
      itinerary_via_location_ID: Number(o.id),
      itinerary_via_location_name: o.label,
    }));

    const updatedActiveRow = {
  ...activeViaRouteRow,
  via: viaText,
  via_routes: viaRoutesArray,
  via_hotspot_selections: (isTravelExpertUIAccount() || [USER_ROLES.ADMIN, USER_ROLES.OPERATION].includes(getAuthenticatedRoleId()))
    ? Object.fromEntries(selectedOptions.map((option) => {
        const viaId = String(option.id);
        const chosen = selectedViaHotspots[viaId] ?? [];
        const valid = [...new Set(chosen.map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
        return [viaId, valid] as const;
      }).filter((entry) => entry[1].length > 0))
    : undefined,
  no_of_km: finalKm,
};

setRouteDetails((prev) =>
  prev.map((r) =>
    r.id === activeViaRouteRow.id
      ? updatedActiveRow
      : r
  )
);

setActiveViaRouteRow(updatedActiveRow);
setViaDialogOpen(false);
setActiveViaRouteRow(null);
setActiveViaRouteIds([]);

toast({
  description: "Via Route Added Successfully",
});
  } catch (err) {
    console.error("Via route submit failed", err);
    if (isTravelExpertUIAccount()) { setViaValidationError(String("Something went wrong while saving via route.")); } else { toast({
      title: "Via Route Error",
      description: "Something went wrong while saving via route.",
      variant: "destructive",
    }); }
  }
};

  const handleViaDialogOpenChange = (isOpen: boolean) => {
    setViaDialogOpen(isOpen);
    if (!isOpen) setViaValidationError("");
    if (!isOpen) {
      ++viaRoutesRequestRef.current;
      setViaRoutesLoading(false);
      setViaRoutesError("");
      setActiveViaRouteRow(null);
      setActiveViaRouteIds([]);
    }
  };



    return {
    routeDetails,
    setRouteDetails,
    viaDialogOpen,
    viaRoutes,
    viaValidationError,
    clearViaValidationError: () => setViaValidationError(""),
    viaRoutesLoading,
    viaRoutesError,
    activeViaRouteRow,
    activeViaRouteIds,
    openViaRoutes,
    handleViaDialogSubmit,
    handleViaDialogOpenChange,
    refreshRouteDistance,
    isViaRouteDisabled,
  };
}
