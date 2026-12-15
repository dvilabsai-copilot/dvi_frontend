import { USER_ROLES } from "@/constants/systemRoles";

// FILE: src/pages/CreateItinerary/ViaRouteDialog.tsx

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { ArrowDown, ArrowUp, ChevronDown, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SimpleOption } from "@/services/itineraryDropdownsMock";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { hotspotService, type HotspotListItem } from "@/services/hotspotService";
import { buildViaHotspotIndex, normalizeViaHotspotKey, splitViaHotspotsByPriority, MAX_VIA_HOTSPOTS_PER_DAY, countActiveViaHotspots, canUpdateViaHotspots } from "./helpers/viaRouteHotspotMatching";
import { TravelExpertViaRouteCreator } from "./TravelExpertViaRouteCreator";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ActiveRouteInfo = {
  day: number;
  date: string;
  source: string;
  next: string;
  initialSelected: string[];
};

type ViaRouteDialogProps = {
    /* DVI_TE_VIA_450_INLINE_ERROR_V1 */
  validationError?: string;
  onRouteSelectionChange?: () => void;
  submitting?: boolean;
  submitLabel?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;

  routes: SimpleOption[];
  loading: boolean;
  routesLoadError?: string;
  onRetryRoutes?: () => void;

  activeRoute: ActiveRouteInfo | null;
  maxRoutes?: number;

  initialIds?: string[];
  initialHotspotSelections?: Record<string, number[]>;

  onSubmit: (
    selectedOptions: SimpleOption[],
    selectedViaHotspots: Record<string, number[]>,
  ) => void | Promise<void>;
};

const viaNameKey = (value: unknown) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const viaSelectionKey = (ids: string[]) => JSON.stringify([...ids].sort());
type ViaOrderPreview = { key: string; ids: string[]; km: number; originalKm: number; exact: boolean; error?: string };

type ViaRow = {
  id: number;
  selectedId: string;
};

type MatchingHotspotsProps = {
  route?: SimpleOption;
  hotspotsByRoute: Map<string, HotspotListItem[]>;
  loading: boolean;
  error: string;
  selectedIds: number[];
  onSelectedIdsChange: (ids: number[]) => void;
  onRetry: () => void;
  expanded: boolean;
  onToggle: () => void;
};

function MatchingViaRouteHotspots({
  route, hotspotsByRoute, loading, error, selectedIds, onSelectedIdsChange, onRetry, expanded, onToggle,
}: MatchingHotspotsProps) {
  const hotspots = route ? (hotspotsByRoute.get(normalizeViaHotspotKey(route.label)) ?? []) : [];
  const { priority, additional } = splitViaHotspotsByPriority(hotspots);
  const [showAdditional, setShowAdditional] = useState(false);
  const visibleHotspots = showAdditional ? hotspots : priority;
  const validIds = new Set(hotspots.map(spot => Number(spot.id)).filter(id => Number.isSafeInteger(id) && id > 0));
  const visibleIds = [...new Set(visibleHotspots.map(h => Number(h.id)).filter(id => validIds.has(id)))];
  const chosen = new Set(selectedIds);
  const selectedCount = [...validIds].filter(id => chosen.has(id)).length;
  const selectedVisibleCount = visibleIds.filter(id => chosen.has(id)).length;
  const additionalSelected = additional.filter(h => chosen.has(Number(h.id))).length;

  return (
    <section data-via-hotspot-area aria-label={`Matching Hotspots for ${route?.label || "selected Via Route"}`}
      className="min-w-0 rounded-lg border border-[#eadff6] bg-[#faf8ff] px-3 py-2">
      <button type="button" aria-expanded={expanded}
        aria-label={`Expand or collapse matching hotspots for ${route?.label || "selected Via Route"}`}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 text-left text-xs text-[#4a4260]">
        <span className="font-semibold">Matching Hotspots</span>
        {!loading && !error && <span aria-live="polite" className="ml-auto text-muted-foreground">{hotspots.length} found · {selectedCount} selected</span>}
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {!loading && !error && selectedIds.some(id => !validIds.has(id)) && (
        <div role="alert" className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-red-700">
          <span>Some saved hotspots are no longer linked to this Via Route. Clear the unavailable selections before saving.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => onSelectedIdsChange(selectedIds.filter(id => validIds.has(id)))}>Clear unavailable</Button>
        </div>
      )}
      {expanded && <>
      {loading ? (
        <p role="status" className="mt-2 text-xs text-muted-foreground">Loading matching hotspots...</p>
      ) : error ? (
        <div role="alert" className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-red-700">
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" className="h-7" onClick={onRetry}>Retry</Button>
        </div>
      ) : !hotspots.length ? (
        <p className="mt-2 text-xs text-muted-foreground">No hotspots are linked to this Via Route in the Hotspot master.</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs"
              disabled={visibleIds.length === 0 || selectedVisibleCount === visibleIds.length}
              onClick={() => onSelectedIdsChange([...new Set([...selectedIds, ...visibleIds])])}>Select Visible</Button>
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs"
              disabled={selectedVisibleCount === 0}
              onClick={() => onSelectedIdsChange(selectedIds.filter(id => !visibleIds.includes(id)))}>Clear Visible</Button>
          </div>
          <p className="mt-2 text-xs text-[#695778]">Priority 1–3 first · {priority.length} priority · {hotspots.length} total</p>
          {!showAdditional && priority.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No Priority 1–3 hotspots here. Use Add More Hotspots for other matches.</p>}
          {!showAdditional && additionalSelected > 0 && <p className="mt-2 text-xs text-[#68478a]" aria-live="polite">{additionalSelected} additional selected hotspot{additionalSelected === 1 ? "" : "s"} preserved. Use Add More Hotspots to review.</p>}
          <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1" role="group" aria-label="Choose matching hotspots">
            {visibleHotspots.map((hotspot) => {
              const hotspotId = Number(hotspot.id);
              const valid = validIds.has(hotspotId);
              return (
                <label key={hotspot.id} className="flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-md bg-white px-2 py-2 text-xs hover:bg-[#f6eeff]">
                  <span className="flex min-w-0 items-center gap-2">
                    <input type="checkbox" disabled={!valid} aria-label={`Select ${hotspot.name}`}
                      className="h-4 w-4 shrink-0 accent-violet-600"
                      checked={valid && chosen.has(hotspotId)}
                      onChange={(event) => {
                        const next = new Set(selectedIds);
                        if (event.target.checked) next.add(hotspotId);
                        else next.delete(hotspotId);
                        onSelectedIdsChange([...next]);
                      }} />
                    <span className="min-w-0 break-words text-[#4a4260]">{hotspot.name}</span>
                  </span>

                </label>
              );
            })}
          </div>
          {additional.length > 0 && <div className="mt-2 flex justify-center">
            <Button type="button" variant="outline" size="sm" className="min-h-9 w-full border-[#d8c2eb] bg-white text-xs text-[#724393] sm:w-auto"
              aria-expanded={showAdditional} onClick={() => setShowAdditional(v => !v)}>
              {showAdditional ? "Show Only Top Priorities" : "Add More Hotspots (" + additional.length + ")"}
            </Button>
          </div>}
        </>
      )}
      </>}
    </section>
  );
}

export const ViaRouteDialog = ({
  validationError = "", onRouteSelectionChange,
  submitting = false,
  submitLabel = "Submit",
  open,
  onOpenChange,
  routes,
  loading,
  routesLoadError = "",
  onRetryRoutes,
  activeRoute,
  onSubmit,
  initialIds = [],
  initialHotspotSelections,
}: ViaRouteDialogProps) => {
  // Keep the Via Route UI at 25 rows even if an older parent passes maxRoutes={2}.
  const effectiveMaxRoutes = 25;
  // DVI_TE_VIA_ROUTE_CREATE_V2: only Travel Expert sees the route-creation form.
  const isTravelExpert = isTravelExpertUIAccount();
  const inlineErrorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isTravelExpert && open && validationError) {
      inlineErrorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [isTravelExpert, open, validationError]);

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [routeAvailabilityError, setRouteAvailabilityError] = useState("");
  const [expandedHotspotRowId, setExpandedHotspotRowId] = useState<number | null>(null);
  const [createdOptions, setCreatedOptions] = useState<SimpleOption[]>([]);
  const availableRoutes = [...routes, ...createdOptions.filter((option) =>
    !routes.some((existing) => String(existing.id) === String(option.id))
  )];

  // Build initial rows from saved route IDs or names.
  const buildInitialRows = (): ViaRow[] => {
    if (initialIds.length > 0) {
      const uniqueIds = Array.from(
        new Set(
          initialIds
            .map((value) =>
              value == null ? "" : String(value).trim()
            )
            .filter(Boolean)
        )
      );

      const mappedById = uniqueIds.map((id, index) => ({
        id: index + 1,
        selectedId: id,
      }));

      return mappedById.length > 0
        ? mappedById.slice(0, effectiveMaxRoutes)
        : [{ id: 1, selectedId: "" }];
    }

    const labels = activeRoute?.initialSelected ?? [];

    if (labels.length === 0) {
      return [{ id: 1, selectedId: "" }];
    }

    const mapped = labels
      .map((label, index) => {
        const option = availableRoutes.find(
          (route) => route.label === label
        );

        return {
          id: index + 1,
          selectedId: option ? String(option.id) : "",
        };
      })
      .filter((row) => row.selectedId !== "");

    return mapped.length > 0
      ? mapped.slice(0, effectiveMaxRoutes)
      : [{ id: 1, selectedId: "" }];
  };

  const [rows, setRows] = useState<ViaRow[]>(buildInitialRows);
  // Explicit per-day selections for Super Admin and Travel Expert.
  const showMatchingHotspots = isTravelExpert || getAuthenticatedRoleId() === USER_ROLES.ADMIN;
  const hasSelectedViaRoute = rows.some((row) => Boolean(row.selectedId));
  const [hotspotRows, setHotspotRows] = useState<HotspotListItem[]>([]);
  const [hotspotsLoading, setHotspotsLoading] = useState(false);
  const [hotspotsError, setHotspotsError] = useState("");
  const [hotspotsRetry, setHotspotsRetry] = useState(0);
  const hotspotsByRoute = useMemo(() => buildViaHotspotIndex(hotspotRows), [hotspotRows]);
  const [selectedHotspotIdsByVia, setSelectedHotspotIdsByVia] = useState<Record<string, number[]>>({});
  const [hotspotLimitWarning, setHotspotLimitWarning] = useState(false);
  const selectionsLoadedForLegRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open) { selectionsLoadedForLegRef.current = null; setHotspotLimitWarning(false); return; }
    const leg = [activeRoute?.day, activeRoute?.date, activeRoute?.source, activeRoute?.next].join("|");
    if (selectionsLoadedForLegRef.current === leg) return; // Keep ongoing checkbox edits.
    selectionsLoadedForLegRef.current = leg;
    setHotspotLimitWarning(false);
    setSelectedHotspotIdsByVia(Object.fromEntries(
      Object.entries(initialHotspotSelections ?? {}).map(([viaId, ids]) => [
        String(viaId), Array.isArray(ids) ? [...new Set(ids.map(Number).filter(id => Number.isSafeInteger(id) && id > 0))] : [],
      ]),
    ));
  }, [open, activeRoute?.day, activeRoute?.date, activeRoute?.source, activeRoute?.next, initialHotspotSelections]);

  useEffect(() => {
    if (!open || !showMatchingHotspots || !hasSelectedViaRoute) {
      setHotspotRows([]);
      setHotspotsError("");
      setHotspotsLoading(false);
      return;
    }
    let active = true;
    setHotspotsLoading(true);
    setHotspotsError("");
    void (async () => {
      try {
        const all: HotspotListItem[] = [];
        const seen = new Set<string>();
        // Existing paged Hotspot API; no new backend endpoint or DB mutation.
        for (let page = 1; ; page++) {
          const batch = await hotspotService.listHotspots(page);
          for (const hotspot of batch) {
            if (seen.has(hotspot.id)) throw new Error("Duplicate hotspot pages returned");
            seen.add(hotspot.id);
            all.push(hotspot);
          }
          if (batch.length < 5000) break;
        }
        if (active) setHotspotRows(all);
      } catch (error) {
        if (active) {
          console.warn("Could not load Via Route hotspots", error);
          setHotspotRows([]);
          setHotspotsError("Hotspots could not be loaded. Check the connection and retry.");
        }
      } finally {
        if (active) setHotspotsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [open, showMatchingHotspots, hasSelectedViaRoute, hotspotsRetry]);


  const [orderPreview, setOrderPreview] = useState<ViaOrderPreview | null>(null);
  const selectedIds = rows.filter(row => row.selectedId).map(row => row.selectedId);
  const dailyHotspotCount = showMatchingHotspots ? countActiveViaHotspots(selectedIds, selectedHotspotIdsByVia) : 0;
  const dailyHotspotLimitExceeded = dailyHotspotCount > MAX_VIA_HOTSPOTS_PER_DAY;
  const updateViaHotspotSelection = (viaId: string, ids: number[]) => {
    if (!canUpdateViaHotspots(selectedIds, selectedHotspotIdsByVia, viaId, ids)) {
      setHotspotLimitWarning(true);
      return;
    }
    setHotspotLimitWarning(false);
    setSelectedHotspotIdsByVia(prev => canUpdateViaHotspots(selectedIds, prev, viaId, ids)
      ? { ...prev, [viaId]: ids } : prev);
  };
  const selectedOptions = selectedIds.map(id => availableRoutes.find(option => String(option.id) === id));
  const invalidSelection = isTravelExpert && (selectedOptions.some(option => !option || !viaNameKey(option.label)) ||
    new Set(selectedIds).size !== selectedIds.length ||
    new Set(selectedOptions.map(option => viaNameKey(option?.label))).size !== selectedIds.length);
  const needsOrder = isTravelExpert && selectedIds.length > 1;
  const membership = viaSelectionKey(selectedIds);
  const previewKey = JSON.stringify([activeRoute?.day, activeRoute?.date, activeRoute?.source, activeRoute?.next, membership]);
  const orderReady = !needsOrder || (orderPreview?.key === previewKey && !orderPreview.error);
  const orderError = needsOrder && orderPreview?.key === previewKey ? orderPreview.error : undefined;
  const selectionLoadBlocked = showMatchingHotspots && selectedIds.some(id => (selectedHotspotIdsByVia[id]?.length ?? 0) > 0) && (hotspotsLoading || Boolean(hotspotsError));
  // Resolve the affected saved row even when its accordion is collapsed.
  const savedSelectionProblemRow = showMatchingHotspots ? rows.find(row => {
    const ids = selectedHotspotIdsByVia[row.selectedId] ?? [];
    if (!row.selectedId || !ids.length) return false;
    if (hotspotsLoading || hotspotsError) return true;
    const route = availableRoutes.find(option => String(option.id) === row.selectedId);
    if (!route) return true;
    const allowed = new Set((hotspotsByRoute.get(normalizeViaHotspotKey(route.label)) ?? [])
      .map(hotspot => Number(hotspot.id)));
    return ids.some(id => !allowed.has(id));
  }) : undefined;
  const unavailableRouteMessage = (availableRoutes.length === 0 ? "No Via Routes available for this journey." : "No more Via Routes available.")
    + (isTravelExpert ? ' Click "+ Add Via Route" to create one.' : " Add a Via Route in Locations or ask an administrator.");
  const optionTaken = (option: SimpleOption, rowId?: number) => rows.some(row => {
    if (row.id === rowId || !row.selectedId) return false;
    const other = availableRoutes.find(item => String(item.id) === row.selectedId);
    return row.selectedId === String(option.id) || Boolean(isTravelExpert && other && viaNameKey(other.label) === viaNameKey(option.label));
  });

  // Only the selected membership matters. Applying the returned order must not
  // start another preview. Ignore responses from a previous day or selection.
  useEffect(() => {
    setOrderPreview(null);
    if (!open || loading || !needsOrder || invalidSelection || !activeRoute) return;
    let cancelled = false;
    const ids = [...selectedIds];
    const timer = window.setTimeout(async () => {
      try {
        const response = await api("/itinerary-via-routes/optimize-preview", {
          method: "POST", auth: true,
          body: { source: activeRoute.source, destination: activeRoute.next, via_routes: ids },
        });
        const data = response?.data;
        const ordered = Array.isArray(data?.via_route_ids) ? data.via_route_ids.map(String) : [];
        if (response?.success !== true || data?.distance_source !== "osrm" ||
            viaSelectionKey(ordered) !== membership ||
            typeof data.total_km !== "number" || !Number.isFinite(data.total_km) || data.total_km <= 0 ||
            typeof data.original_km !== "number" || !Number.isFinite(data.original_km) || data.original_km < data.total_km) {
          throw new Error(response?.errors?.result_error || "Verified road distance is unavailable.");
        }
        if (cancelled) return;
        setRows(previous => {
          if (viaSelectionKey(previous.filter(row => row.selectedId).map(row => row.selectedId)) !== membership) return previous;
          const byId = new Map(previous.filter(row => row.selectedId).map(row => [row.selectedId, row]));
          return [...ordered.map((id: string) => byId.get(id)!), ...previous.filter(row => !row.selectedId)];
        });
        setOrderPreview({ key: previewKey, ids: ordered, km: data.total_km, originalKm: data.original_km, exact: data.exact_matrix === true });
      } catch (error) {
        if (!cancelled) setOrderPreview({ key: previewKey, ids: [], km: 0, originalKm: 0, exact: false,
          error: error instanceof Error ? error.message : "Verified road distance is unavailable." });
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading, needsOrder, invalidSelection, previewKey]);

  const rowsEditedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      setRouteAvailabilityError("");
      setExpandedHotspotRowId(null);
      setCreatedOptions([]);
      setCreatorOpen(false);
    }
  }, [open]);
  const activeLegRef = useRef<string | null>(null);

  // Load saved routes when the dialog opens, or when
  // another itinerary day/leg is selected.
  // Do not overwrite changes made inside the dialog.
  useEffect(() => {
    if (!open) {
      rowsEditedRef.current = false;
      activeLegRef.current = null;
      return;
    }

    const legKey = [
      activeRoute?.day ?? "",
      activeRoute?.date ?? "",
      activeRoute?.source ?? "",
      activeRoute?.next ?? "",
    ].join("|");

    if (activeLegRef.current !== legKey) {
      activeLegRef.current = legKey;
      setRouteAvailabilityError("");
      setExpandedHotspotRowId(null);
      rowsEditedRef.current = false;
    }

    if (!rowsEditedRef.current) {
      setRows(buildInitialRows());
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    activeRoute?.day,
    activeRoute?.date,
    activeRoute?.source,
    activeRoute?.next,
    routes,
    initialIds.join("|"),
    effectiveMaxRoutes,
  ]);

  // Update only the selected dropdown.
  const handleChangeRowValue = (
    rowId: number,
    newId: string
  ) => {
    const choice = availableRoutes.find(option => String(option.id) === newId);
    if (!choice || optionTaken(choice, rowId) || routesLoadError || loading) return;
    onRouteSelectionChange?.();
    setRouteAvailabilityError("");
    setExpandedHotspotRowId(rowId);
    rowsEditedRef.current = true;

    setRows((previous) =>
      previous.map((row) =>
        row.id === rowId
          ? { ...row, selectedId: newId }
          : row
      )
    );
  };

  // Never open a second blank selector unless there is a different available route.
  const handleAddRow = () => {
    setExpandedHotspotRowId(null);
    if (loading || routesLoadError || rows.length >= effectiveMaxRoutes) return;
    if (!availableRoutes.some((option) => !optionTaken(option))) {
      setRouteAvailabilityError(unavailableRouteMessage);
      return;
    }
    if (rows.some((row) => !row.selectedId)) {
      setRouteAvailabilityError("Please choose a Via Route in the existing empty row first.");
      return;
    }
    setRouteAvailabilityError("");
    rowsEditedRef.current = true;
    setRows((previous) => {
      if (previous.length >= effectiveMaxRoutes) return previous;
      const nextId = Math.max(0, ...previous.map((row) => row.id)) + 1;
      return [...previous, { id: nextId, selectedId: "" }];
    });
  };

  const handleMoveRow = (rowId: number, direction: -1 | 1) => {
    if (needsOrder) return;
    setExpandedHotspotRowId(null);
    onRouteSelectionChange?.();
    rowsEditedRef.current = true;
    setRows((previous) => {
      const index = previous.findIndex((row) => row.id === rowId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  // Delete only the clicked Via Route row.
  // Always keep one empty input when all rows are removed.
  const handleDeleteRow = (rowId: number) => {
    setExpandedHotspotRowId(null);
    setRouteAvailabilityError("");
    onRouteSelectionChange?.();
    rowsEditedRef.current = true;

    setRows((previous) => {
      const remaining = previous.filter(
        (row) => row.id !== rowId
      );

      if (remaining.length === 0) {
        return [{ id: 1, selectedId: "" }];
      }

      return remaining;
    });
  };

  // Submit existing selected routes, preserving their order.
    // Add only server-confirmed, stored via-route IDs. Preserve other row selections.
  const handleCreatedRoute = (option: SimpleOption) => {
    if (isTravelExpert && optionTaken(option)) return;
    setRouteAvailabilityError("");
    setExpandedHotspotRowId(null);
    onRouteSelectionChange?.();
    rowsEditedRef.current = true;
    setCreatedOptions((prev) => [...prev.filter((existing) => String(existing.id) !== String(option.id)), option]);
    setRows((prev) => {
      const firstEmpty = prev.findIndex((row) => !row.selectedId);
      if (firstEmpty >= 0) return prev.map((row, i) =>
        i === firstEmpty ? { ...row, selectedId: String(option.id) } : row
      );
      if (prev.length >= effectiveMaxRoutes) return prev;
      return [...prev, { id: Math.max(0, ...prev.map((row) => row.id)) + 1, selectedId: String(option.id) }];
    });
  };

const handleSubmit = () => {
    if (submitting || loading || routesLoadError || invalidSelection || !orderReady || (isTravelExpert && Boolean(validationError))) return;
    if (savedSelectionProblemRow) {
      setExpandedHotspotRowId(savedSelectionProblemRow.id);
      return;
    }
    if (selectionLoadBlocked || dailyHotspotLimitExceeded) return;
    setExpandedHotspotRowId(null);
    const seen = new Set<string>();
    const selectedOptions: SimpleOption[] = [];

    rows.forEach((row) => {
      if (!row.selectedId) return;

      const option = availableRoutes.find(
        (route) =>
          String(route.id) === String(row.selectedId)
      );

      if (!option) return;

      const optionId = String(option.id);

      if (seen.has(optionId)) return;

      seen.add(optionId);
      selectedOptions.push(option);
    });

    const result = needsOrder ? orderPreview!.ids.map(id => selectedOptions.find(option => String(option.id) === id)!) : selectedOptions;
    if (result.some(option => !option)) return;
    const selectedViaHotspots: Record<string, number[]> = {};
    if (showMatchingHotspots) for (const option of result.slice(0, effectiveMaxRoutes)) {
      const viaId = String(option.id);
      const allowed = new Set((hotspotsByRoute.get(normalizeViaHotspotKey(option.label)) ?? [])
        .map(h => Number(h.id)).filter(id => Number.isSafeInteger(id) && id > 0));
      const selected = [...new Set((selectedHotspotIdsByVia[viaId] ?? []).filter(id => allowed.has(id)))];
      if (selected.length !== (selectedHotspotIdsByVia[viaId] ?? []).length) return;
      if (selected.length) selectedViaHotspots[viaId] = selected;
    }

    void onSubmit(result.slice(0, effectiveMaxRoutes), selectedViaHotspots);
  };

  const titleText =
    activeRoute?.day && activeRoute?.date
      ? `Day ${activeRoute.day} | ${activeRoute.date} | Via Route`
      : "Via Route";

  return (
    <>
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!nextOpen && (creatorOpen || submitting)) return;
      onOpenChange(nextOpen);
    }}>
      <DialogContent
        onClick={(event) => {
          // A completed click (including keyboard activation) cannot shift a button
          // before its action. Ignore portal clicks and all hotspot controls.
          if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
          if (event.target.closest("[data-via-hotspot-area], [data-via-submit]")) return;
          setExpandedHotspotRowId(null);
        }}
        className="z-[10001] w-[calc(100vw-2rem)] min-w-0 sm:max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-[#4a4260]">
            {titleText}
          </DialogTitle>
        </DialogHeader>

        {/* Source and destination */}
        {activeRoute && (
          <div className="mt-2 mb-4 grid grid-cols-1 gap-6 border-b border-[#ece2fb] pb-4 md:grid-cols-2">
            <div>
              <div className="text-xs uppercase tracking-wide text-[#a093c0]">
                Source Location
              </div>

              <div className="mt-1 text-sm font-medium text-[#4a4260]">
                {activeRoute.source || "-"}
              </div>
            </div>

            <div>
              <div className="text-xs uppercase tracking-wide text-[#a093c0]">
                Next Visiting Place
              </div>

              <div className="mt-1 text-sm font-medium text-[#4a4260]">
                {activeRoute.next || "-"}
              </div>
            </div>
          </div>
        )}

        {/* Via Route selection */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-sm text-[#4a4260]">
            Via Routes
          </Label>
            {isTravelExpert && (
              <Button type="button" variant="outline" size="sm"
                className="border-[#fce7f3] bg-[#fce7f3] text-[#c12987] hover:bg-[#fbd5e9]"
                disabled={loading || Boolean(routesLoadError) || !activeRoute || (rows.length >= effectiveMaxRoutes && rows.every((row) => row.selectedId))}
                onClick={() => { setExpandedHotspotRowId(null); setCreatorOpen(true); }} aria-label="Add Via Route">
                + Add Via Route
              </Button>
            )}
          </div>

          {loading && (
            <div className="text-xs text-muted-foreground">
            {submitting ? "Saving Via Routes..." : "Loading routes..."}
            </div>
          )}

          {!loading && routesLoadError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <span>{routesLoadError}</span>
              <Button type="button" variant="outline" size="sm" onClick={onRetryRoutes} disabled={!onRetryRoutes}>Retry Via Routes</Button>
            </div>
          )}
          {!loading && !routesLoadError && (availableRoutes.length === 0 || routeAvailabilityError) && (
            <p role="alert" aria-live="polite" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {availableRoutes.length === 0 ? unavailableRouteMessage : routeAvailabilityError}
            </p>
          )}

          {!loading && !routesLoadError &&
            rows.map((row, index) => (
              <div
                key={row.id}
                className="flex w-full min-w-0 flex-wrap items-center gap-2"
              >
                <div className="min-w-0 flex-1">
                  <Select
                    value={row.selectedId}
                    onValueChange={(value) =>
                      handleChangeRowValue(row.id, value)
                    }
                  >
                    <SelectTrigger
                      onKeyDown={(event) => {
                        if (["Enter", " ", "ArrowUp", "ArrowDown"].includes(event.key)) setExpandedHotspotRowId(null);
                      }}
                      className="h-10 w-full min-w-0 border-[#e5d7f6] bg-white text-sm text-[#4a4260] shadow-sm focus:ring-1 focus:ring-[#c09bff]"
                    >
                      <SelectValue
                        placeholder="Choose Routes"
                      />
                    </SelectTrigger>

                    <SelectContent
                      position="popper" avoidCollisions={true} collisionPadding={12}
                      side="bottom"
                      align="start"
                      className="z-[10002] max-h-[min(18rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]"
                    >
                      {availableRoutes.filter((option) =>
                        String(option.id) === row.selectedId ||
                        !optionTaken(option, row.id)
                      ).map((option) => (
                        <SelectItem
                          key={option.id}
                          value={String(option.id)}
                          className="min-w-0 overflow-hidden whitespace-nowrap [&>span:last-child]:truncate"
                          title={option.label}
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button type="button" variant="outline" size="icon"
                  className="h-9 w-9 shrink-0" disabled={needsOrder || index === 0}
                  aria-label={`Move Via ${index + 1} up`} title="Move up"
                  onClick={() => handleMoveRow(row.id, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button type="button" variant="outline" size="icon"
                  className="h-9 w-9 shrink-0" disabled={needsOrder || index === rows.length - 1}
                  aria-label={`Move Via ${index + 1} down`} title="Move down"
                  onClick={() => handleMoveRow(row.id, 1)}>
                  <ArrowDown className="h-4 w-4" />
                </Button>

                {/* Original + icon beside the last Via Route dropdown. */}
                {index === rows.length - 1 && rows.length < effectiveMaxRoutes && (
                  <Button
                    type="button"
                    size="icon"
                    className="h-9 w-9 shrink-0 rounded-md bg-gradient-to-r from-[#ff68b4] to-[#9b5cff]"
                    onClick={handleAddRow}
                    title="Add another via route"
                    aria-label="Add another via route"
                  >
                    +
                  </Button>
                )}

                {/* Remove only this row */}
                {row.selectedId && (
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-9 w-9 shrink-0 border-[#f1c4d0] text-[#c0392b] hover:bg-red-50"
                    onClick={() =>
                      handleDeleteRow(row.id)
                    }
                    title="Remove this via route"
                    aria-label="Remove this via route"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
                {showMatchingHotspots && row.selectedId && (
                  <div className="basis-full min-w-0">
                    <MatchingViaRouteHotspots
                      key={String(row.id) + ":" + row.selectedId}
                      route={availableRoutes.find((option) => String(option.id) === row.selectedId)}
                      hotspotsByRoute={hotspotsByRoute}
                      loading={hotspotsLoading}
                      error={hotspotsError}
                      selectedIds={selectedHotspotIdsByVia[String(row.selectedId)] ?? []}
                      onSelectedIdsChange={(ids) => updateViaHotspotSelection(String(row.selectedId), ids)}
                      onRetry={() => setHotspotsRetry((attempt) => attempt + 1)}
                      expanded={expandedHotspotRowId === row.id}
                      onToggle={() => setExpandedHotspotRowId((current) => current === row.id ? null : row.id)}
                    />
                  </div>
                )}
              </div>
            ))}

        </div>

        {!loading && !routesLoadError && selectionLoadBlocked && savedSelectionProblemRow && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-red-700" data-via-hotspot-area>
            <span>{hotspotsLoading ? "Wait for saved hotspots to load before submitting." : "Saved hotspots could not be verified. Retry before submitting."}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => setExpandedHotspotRowId(savedSelectionProblemRow.id)}>Show affected hotspots</Button>
          </div>
        )}
        {showMatchingHotspots && hasSelectedViaRoute && (
          <div data-via-hotspot-area className="rounded-md border border-[#eadff6] bg-[#faf8ff] px-3 py-2 text-xs">
            <p aria-live="polite" className="text-[#4a4260]">{dailyHotspotCount} / {MAX_VIA_HOTSPOTS_PER_DAY} unique hotspots selected for this day</p>
            {(hotspotLimitWarning || dailyHotspotLimitExceeded) && (
              <p role="alert" className="mt-1 text-red-700">Select at most 25 hotspots for one day. Remove selections or choose fewer hotspots.</p>
            )}
          </div>
        )}
        {isTravelExpert && invalidSelection && <p role="alert" className="text-sm text-red-700">Remove duplicate or unavailable Via Routes before saving.</p>}
        {needsOrder && !invalidSelection && (
          <div aria-live="polite" className="text-sm">
            {orderError ? <p role="alert" className="text-red-700">{orderError} Change a selection or reopen the dialog to retry.</p> : !orderReady ?
              <p className="text-muted-foreground">Optimizing Via Routes using road distances…</p> :
              <p className="text-green-700">{orderPreview!.km.toFixed(2)} km (road-network distance). {orderPreview!.originalKm > orderPreview!.km ? `Saved ${(orderPreview!.originalKm - orderPreview!.km).toFixed(2)} km. ` : "No shorter verified candidate found. "}{orderPreview!.exact ? "Selected stops ordered automatically." : "Best candidate found within search budget."}</p>}
          </div>
        )}

        {/* DVI_TE_VIA_450_INLINE_ERROR_V1: show rejection at selection instead of obscured bottom-right toast. */}
        {isTravelExpert && validationError && (
          <div ref={inlineErrorRef} data-dvi-te-via-distance-error="true" role="alert" aria-live="assertive"
            className="rounded-lg border-2 border-red-400 bg-red-50 px-4 py-3 text-red-950 shadow-sm">
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="text-xl leading-none">⚠</span>
              <div className="min-w-0">
                <p className="font-semibold text-sm">{validationError.includes("450 km") ? "450 km/day limit exceeded" : "Via Route not accepted"}</p>
                <p className="mt-1 text-sm leading-relaxed">{validationError}</p>
                <p className="mt-2 text-xs font-medium">Choose a closer Via Route or remove this selection to continue.</p>
              </div>
            </div>
          </div>
        )}

          <DialogFooter className="mt-6 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>

          <Button data-via-submit disabled={loading || Boolean(routesLoadError) || submitting || invalidSelection || !orderReady || selectionLoadBlocked || dailyHotspotLimitExceeded || (isTravelExpert && Boolean(validationError))}
            type="button"
            size="sm"
            onClick={handleSubmit}
          >
            {submitting ? "Saving..." : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {isTravelExpert && (
      <TravelExpertViaRouteCreator
        open={open && creatorOpen}
        onOpenChange={setCreatorOpen}
        activeRoute={activeRoute}
        onCreated={handleCreatedRoute}
      />
    )}
    </>
  );
};
