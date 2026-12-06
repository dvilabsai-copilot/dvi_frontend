
// FILE: src/pages/CreateItinerary/ViaRouteDialog.tsx

import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleOption } from "@/services/itineraryDropdownsMock";
import { isTravelExpertUIAccount } from "@/services/accessControl";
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
  open: boolean;
  onOpenChange: (open: boolean) => void;

  routes: SimpleOption[];
  loading: boolean;

  activeRoute: ActiveRouteInfo | null;
  maxRoutes?: number;

  initialIds?: string[];

  onSubmit: (
    selectedOptions: SimpleOption[]
  ) => void | Promise<void>;
};

type ViaRow = {
  id: number;
  selectedId: string;
};

export const ViaRouteDialog = ({
  validationError = "", onRouteSelectionChange,
  open,
  onOpenChange,
  routes,
  loading,
  activeRoute,
  onSubmit,
  initialIds = [],
}: ViaRouteDialogProps) => {
  // Keep the Via Route UI at 25 rows even if an older parent passes maxRoutes={2}.
  const effectiveMaxRoutes = 25;
  // DVI_TE_VIA_ROUTE_CREATE_V2: only Travel Expert sees the route-creation form.
  const isTravelExpert = isTravelExpertUIAccount();
  /* DVI_SA_VIA_450_UI_PARITY_V4: enable the existing 450 km alert and Add Via Route creator for Super Admin. */
  const canUseDailyVia450 = isTravelExpert || getAuthenticatedRoleId() === USER_ROLES.ADMIN;
  const inlineErrorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (canUseDailyVia450 && open && validationError) {
      inlineErrorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [canUseDailyVia450, open, validationError]);

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [viaSearch, setViaSearch] = useState("");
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

  const rowsEditedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      setViaSearch("");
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
      setViaSearch("");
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
    onRouteSelectionChange?.();
    rowsEditedRef.current = true;

    setRows((previous) =>
      previous.map((row) =>
        row.id === rowId
          ? { ...row, selectedId: newId }
          : row
      )
    );
  };

  // Add one new Via Route dropdown.
  const handleAddRow = () => {
    rowsEditedRef.current = true;

    setRows((previous) => {
      if (previous.length >= effectiveMaxRoutes) {
        return previous;
      }

      const nextId =
        Math.max(0, ...previous.map((row) => row.id)) + 1;

      return [
        ...previous,
        {
          id: nextId,
          selectedId: "",
        },
      ];
    });
  };

  const handleMoveRow = (rowId: number, direction: -1 | 1) => {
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

    onSubmit(selectedOptions.slice(0, effectiveMaxRoutes));
  };

  const titleText =
    activeRoute?.day && activeRoute?.date
      ? `Day ${activeRoute.day} | ${activeRoute.date} | Via Route`
      : "Via Route";

  return (
    <>
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!nextOpen && creatorOpen) return;
      onOpenChange(nextOpen);
    }}>
      <DialogContent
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
            {canUseDailyVia450 && (
              <Button type="button" variant="outline" size="sm"
                className="border-[#fce7f3] bg-[#fce7f3] text-[#c12987] hover:bg-[#fbd5e9]"
                disabled={loading || !activeRoute || (rows.length >= effectiveMaxRoutes && rows.every((row) => row.selectedId))}
                onClick={() => setCreatorOpen(true)} aria-label="Add Via Route">
                + Add Via Route
              </Button>
            )}
          </div>

          {canUseDailyVia450 && (
            <p data-dvi-sa-via-450-hint="true" className="text-xs text-muted-foreground">
              Maximum travel distance: 450 km per day. Via Routes are checked when you submit.
            </p>
          )}

          {loading && (
            <div className="text-xs text-muted-foreground">
              Loading routes...
            </div>
          )}

          {!loading && (
            <Input
              aria-label="Search Via Routes"
              placeholder="Search Via Routes…"
              value={viaSearch}
              onChange={(event) => setViaSearch(event.target.value)}
              className="h-9 border-[#e5d7f6]"
            />
          )}

          {!loading &&
            rows.map((row, index) => (
              <div
                key={row.id}
                className="flex w-full min-w-0 items-center gap-2"
              >
                <div className="min-w-0 flex-1">
                  <Select
                    value={row.selectedId}
                    onValueChange={(value) =>
                      handleChangeRowValue(row.id, value)
                    }
                  >
                    <SelectTrigger
                      className="h-10 w-full min-w-0 border-[#e5d7f6] bg-white text-sm text-[#4a4260] shadow-sm focus:ring-1 focus:ring-[#c09bff]"
                    >
                      <SelectValue
                        placeholder="Choose Routes"
                      />
                    </SelectTrigger>

                    <SelectContent
                      position="popper"
                      side="bottom"
                      align="start"
                      className="z-[10002] w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]"
                    >
                      {availableRoutes.filter((option) =>
                        String(option.id) === row.selectedId ||
                        String(option.label || "").toLowerCase().includes(viaSearch.trim().toLowerCase())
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
                  className="h-9 w-9 shrink-0" disabled={index === 0}
                  aria-label={`Move Via ${index + 1} up`} title="Move up"
                  onClick={() => handleMoveRow(row.id, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button type="button" variant="outline" size="icon"
                  className="h-9 w-9 shrink-0" disabled={index === rows.length - 1}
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
              </div>
            ))}

        </div>

        {/* DVI_TE_VIA_450_INLINE_ERROR_V1: show rejection at selection instead of obscured bottom-right toast. */}
        {canUseDailyVia450 && validationError && (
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
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>

          <Button disabled={canUseDailyVia450 && Boolean(validationError)}
            type="button"
            size="sm"
            onClick={handleSubmit}
          >
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {canUseDailyVia450 && (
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
