import { useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { hotspotService, type HotspotAiPreview, type HotspotAiSuggestions, type HotspotFormData } from "@/services/hotspotService";

const textFields = {
  name: "Use the canonical name",
  type: "Hotspot type",
  description: "Description",
  address: "Address",
  landmark: "Landmark",
  duration: "Estimated visit duration",
} as const;
const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
type SuggestionRow = {
  id: string;
  label: string;
  value: string;
  patch: HotspotAiSuggestions;
};

function availableSuggestions(suggestions: HotspotAiSuggestions, form: Partial<HotspotFormData>,
  touched: ReadonlySet<string>): SuggestionRow[] {
  const rows: SuggestionRow[] = [];
  for (const [field, label] of Object.entries(textFields) as [keyof typeof textFields, string][]) {
    const value = suggestions[field];
    if (!value) continue;
    const current = form[field]?.trim();
    // A canonical name is an explicit opt-in; the entered name is the search query.
    const available = field === "name" ? value !== current
      : !current || (field === "duration" && current === "01:00" && !touched.has(field));
    if (available) rows.push({ id: field, label, value, patch: { [field]: value } });
  }
  if (suggestions.locations?.length && !form.locations?.length) {
    rows.push({ id: "locations", label: "DVi location", value: suggestions.locations.join(", "),
      patch: { locations: suggestions.locations } });
  }
  if (suggestions.latitude && suggestions.longitude && !form.latitude?.trim() && !form.longitude?.trim()) {
    rows.push({ id: "latitude", label: "Coordinates", value: suggestions.latitude + ", " + suggestions.longitude,
      patch: { latitude: suggestions.latitude, longitude: suggestions.longitude } });
  }
  if (suggestions.rating && !form.rating && !touched.has("rating")) {
    rows.push({ id: "rating", label: "Public rating", value: suggestions.rating + " / 5", patch: { rating: suggestions.rating } });
  }
  for (const day of weekdays) {
    const hours = suggestions.openingHours?.[day];
    const current = form.openingHours?.[day];
    if (!hours || current?.is24Hours || current?.closed24Hours || current?.timeSlots.length) continue;
    const value = hours.is24Hours ? "Open 24 hours" : hours.closed24Hours ? "Closed"
      : hours.timeSlots.map(slot => slot.start + "–" + slot.end).join(", ");
    rows.push({ id: "openingHours." + day, label: day.charAt(0).toUpperCase() + day.slice(1), value,
      patch: { openingHours: { [day]: hours } } });
  }
  return rows;
}

export function useHotspotAiEnrichment({
  enabled, form, setForm, fitHereCity, routeKey,
}: {
  enabled: boolean;
  form: Partial<HotspotFormData>;
  setForm: React.Dispatch<React.SetStateAction<Partial<HotspotFormData>>>;
  fitHereCity?: string;
  routeKey: string;
}) {
  const [city, setCity] = useState("");
  const [showCityInput, setShowCityInput] = useState(false);
  const selectedCity = form.locations?.length === 1 ? form.locations[0] : "";
  const cityHint = city.trim() || selectedCity || fitHereCity?.trim() || "";
  const name = form.name?.trim() ?? "";
  const key = JSON.stringify([enabled, routeKey, name, form.locations ?? [], cityHint]);
  const active = useRef<AbortController | null>(null);
  const touched = useRef(new Set<string>());
  const [request, setRequest] = useState<{ key: string; pending?: boolean; error?: string; result?: HotspotAiPreview }>();
  const [reviewedPriority, setReviewedPriority] = useState<number>();
  const [applied, setApplied] = useState(false);

  useLayoutEffect(() => {
    setRequest(undefined);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [key]);

  const current = request?.key === key ? request : undefined;
  const result = current?.result;
  const rows = result ? availableSuggestions(result.suggestions, form, touched.current) : [];
  const priorityConfirmed = !applied || (form.priority ?? 0) === reviewedPriority;

  async function preview(candidateId?: string) {
    if (!enabled || name.length < 2 || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRequest({ key, pending: true });
    try {
      const result = await hotspotService.previewAiEnrichment({ name, cityHint: cityHint || undefined, candidateId }, controller.signal);
      if (controller.signal.aborted) return;
      if (result.status === "ambiguous" || result.status === "not_found") setShowCityInput(true);
      setRequest({ key, result });
    } catch (error) {
      if (controller.signal.aborted) return;
      setRequest({ key, error: error instanceof ApiError && [403, 429].includes(error.status)
        ? error.message : "Hotspot search failed. Try again or continue manually." });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  function apply(fields: ReadonlySet<string>) {
    if (!result || !rows.some(row => fields.has(row.id))) return;
    setForm(previous => {
      const next = { ...previous };
      for (const row of availableSuggestions(result.suggestions, previous, touched.current)) {
        if (!fields.has(row.id)) continue;
        const { openingHours, ...patch } = row.patch;
        Object.assign(next, patch);
        if (openingHours) next.openingHours = { ...next.openingHours, ...openingHours };
      }
      return next;
    });
    setApplied(true);
    setReviewedPriority(undefined);
  }

  return {
    enabled, name, city, setCity, showCityInput, cityHint, current, rows, preview, apply,
    applied, priorityConfirmed,
    markEdited: (field: "duration" | "rating") => { touched.current.add(field); },
    confirmPriority: (checked: boolean) => setReviewedPriority(checked ? form.priority ?? 0 : undefined),
  };
}

export type HotspotAiEnrichment = ReturnType<typeof useHotspotAiEnrichment>;
