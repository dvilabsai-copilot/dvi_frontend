// DVI_TE_INTERNATIONAL_UI_V2
import { Pencil as PremiumEditIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { ViaRouteDialog } from "@/pages/CreateItinerary/ViaRouteDialog";
import {
  fetchViaRouteForm,
  type SimpleOption,
  type ViaRouteFormResult,
} from "@/services/itineraryDropdownsMock";
import type { ItineraryDay } from "../itinerary-details.types";

type Props = {
  planId: number;
  day: ItineraryDay;
};

type SaveResult = {
  success: boolean;
  changed: boolean;
  postProcessErrors?: Array<{ stage: string; message: string }>;
};

function routeDateForForm(value: string): string {
  const date = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(String(value));
  if (date) return `${date[3]}/${date[2]}/${date[1]}`;
  return /^\d{2}\/\d{2}\/\d{4}$/.test(value) ? value : "";
}

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

export function LatestItineraryViaRouteButton({ planId, day }: Props) {
  const [form, setForm] = useState<ViaRouteFormResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState("");
  const busy = useRef(false);
  const source = String(day.departure ?? "").trim();
  const next = String(day.arrival ?? "").trim();
  const date = routeDateForForm(day.date);

  const openDialog = async () => {
    if (busy.current || form) return;
    if (!date || !source || !next || !Number.isSafeInteger(planId) || planId <= 0 ||
        !Number.isSafeInteger(day.id) || day.id <= 0) {
      toast.error("Unable to identify this saved itinerary route.");
      return;
    }
    busy.current = true;
    setLoading(true);
    setValidationError("");
    try {
      const result = await fetchViaRouteForm({
        dayNo: day.dayNumber,
        source,
        next,
        date,
        itineraryPlanId: planId,
        itineraryRouteId: day.id,
      });
      const options = new Set(result.options.map((option) => String(option.id)));
      if (result.existingIds.some((id) => !options.has(id)) ||
          result.existingIds.length !== result.existingLabels.length ||
          (day.viaRoutes?.length && result.existingIds.length === 0)) {
        throw new Error("Existing Via Routes could not be loaded safely. Refresh the itinerary and try again.");
      }
      setForm(result);
    } catch (error) {
      toast.error(errorMessage(error, "Unable to load Via Routes."));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const save = async (selection: SimpleOption[]) => {
    if (!form || busy.current) return;
    busy.current = true;
    setSaving(true);
    setValidationError("");
    try {
  const result: SaveResult = await api(
  `/itineraries/${planId}/route/${day.id}/via-routes`,
  {
    method: "PATCH",
    auth: true,
    body: {
      viaRouteIds: selection.map((option) => String(option.id)),
      expectedViaRouteIds: form.existingIds,
    },
  }
);
      if (result?.success !== true) throw new Error("The server did not confirm the Via Route update.");
      setForm(null);
      if (result.postProcessErrors?.length) {
        // The route transaction committed; never tell the user to save it again.
        window.alert("Via Routes were saved, but cost recalculation did not fully complete. Review the refreshed itinerary before continuing.");
      }
      if (result.changed) window.location.reload();
    } catch (error) {
      const message = errorMessage(error, "Unable to save Via Routes. Refresh the itinerary before retrying if the connection was interrupted.");
      if (/limit|450 km|distance|coordinate|hotspot|activity|enroute/i.test(message)) {
        setValidationError(message);
      } else {
        toast.error(message);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const hasVia = Boolean(day.viaRoutes?.length);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-dvi-add-via-route="true"
        aria-label={`${hasVia ? "Edit" : "Add"} Via Route for Day ${day.dayNumber}`}
        title="Add or edit intermediate route locations"
        disabled={loading || saving}
        onClick={() => void openDialog()}
        className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[#d546ab]/60 bg-white px-2 text-[11px] font-semibold text-[#c12987] shadow-sm transition-colors hover:border-[#d546ab] hover:bg-[#fce7f3] hover:text-[#a92174]"
      >
        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#d546ab] text-white">
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : hasVia ? <PremiumEditIcon className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
        </span>
        {loading ? "Loading..." : hasVia ? "Edit Via Route" : "Add Via Route"}
      </Button>
      {form && (
        <ViaRouteDialog
          open
          onOpenChange={(open) => {
            if (!open && !busy.current) {
              setForm(null);
              setValidationError("");
            }
          }}
          routes={form.options}
          initialIds={form.existingIds}
          activeRoute={{ day: day.dayNumber, date, source, next, initialSelected: form.existingLabels }}
          loading={saving}
          submitting={saving}
          submitLabel="Save"
          validationError={validationError}
          onRouteSelectionChange={() => setValidationError("")}
          onSubmit={save}
        />
      )}
    </>
  );
}