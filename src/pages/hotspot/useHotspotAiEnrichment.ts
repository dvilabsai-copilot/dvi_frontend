import { useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { hotspotService, type HotspotAiPreview, type HotspotAiSuggestions, type HotspotFormData } from "@/services/hotspotService";

const textFields = {
  name: "Use the canonical name",
  type: "Hotspot type",
  description: "Description",
  disclaimer: "Hotspot Disclaimer",
  address: "Address",
  landmark: "Landmark",
  duration: "Estimated visit duration",
} as const;
const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
type SuggestionRow = {
  id: string;
  label: string;
  value: string;
  currentValue?: string;
  patch: HotspotAiSuggestions;
};

function displayHours(day?: HotspotFormData["openingHours"][string]) {
  if (day?.is24Hours) return "Open 24 hours";
  if (day?.closed24Hours) return "Closed";
  return day?.timeSlots.map(slot => slot.start + "–" + slot.end).join(", ") ?? "";
}

function availableSuggestions(suggestions: HotspotAiSuggestions, form: Partial<HotspotFormData>,
  touched: ReadonlySet<string>, editing: boolean, canEditDisclaimer: boolean): SuggestionRow[] {
  const rows: SuggestionRow[] = [];
  for (const [field, label] of Object.entries(textFields) as [keyof typeof textFields, string][]) {
    if (field === "disclaimer" && !canEditDisclaimer) continue;
    const value = suggestions[field];
    if (!value) continue;
    const current = form[field]?.trim();
    // A canonical name is an explicit opt-in; the entered name is the search query.
    const available = editing || field === "name" ? value !== current
      : !current || (field === "duration" && current === "01:00" && !touched.has(field));
    if (available) rows.push({ id: field, label, value, currentValue: editing ? current ?? "" : undefined,
      patch: { [field]: value } });
  }
  const currentLocations = form.locations ?? [];
  const addedLocations = suggestions.locations?.filter(location =>
    !currentLocations.some(current => current.toLowerCase() === location.toLowerCase()));
  if (addedLocations?.length && (editing || !currentLocations.length)) {
    const locations = [...currentLocations, ...addedLocations];
    rows.push({ id: "locations", label: "DVi location", value: locations.join(", "),
      currentValue: editing ? currentLocations.join(", ") : undefined, patch: { locations } });
  }
  const currentCoordinates = [form.latitude?.trim(), form.longitude?.trim()].filter(Boolean).join(", ");
  const coordinates = suggestions.latitude + ", " + suggestions.longitude;
  if (suggestions.latitude && suggestions.longitude &&
    (editing ? coordinates !== currentCoordinates : !currentCoordinates)) {
    rows.push({ id: "latitude", label: "Coordinates", value: suggestions.latitude + ", " + suggestions.longitude,
      currentValue: editing ? currentCoordinates : undefined,
      patch: { latitude: suggestions.latitude, longitude: suggestions.longitude } });
  }
  if (suggestions.rating && (editing ? suggestions.rating !== form.rating : !form.rating && !touched.has("rating"))) {
    rows.push({ id: "rating", label: "Public rating", value: suggestions.rating + " / 5",
      currentValue: editing ? (form.rating ? form.rating + " / 5" : "") : undefined, patch: { rating: suggestions.rating } });
  }
  for (const day of weekdays) {
    const hours = suggestions.openingHours?.[day];
    const current = form.openingHours?.[day];
    const currentValue = displayHours(current);
    const value = displayHours(hours);
    if (!hours || (editing ? value === currentValue : !!currentValue)) continue;
    rows.push({ id: "openingHours." + day, label: day.charAt(0).toUpperCase() + day.slice(1), value,
      currentValue: editing ? currentValue : undefined,
      patch: { openingHours: { [day]: hours } } });
  }
  return rows;
}

export function useHotspotAiEnrichment({
  enabled, form, setForm, canEditDisclaimer, fitHereCity, routeKey, editId,
}: {
  enabled: boolean;
  form: Partial<HotspotFormData>;
  setForm: React.Dispatch<React.SetStateAction<Partial<HotspotFormData>>>;
  canEditDisclaimer: boolean;
  fitHereCity?: string;
  routeKey: string;
  editId?: number;
}) {
  const [city, setCity] = useState("");
  const [showCityInput, setShowCityInput] = useState(false);
  const selectedCity = form.locations?.length === 1 ? form.locations[0] : "";
  const cityHint = city.trim() || selectedCity || fitHereCity?.trim() || "";
  const name = form.name?.trim() ?? "";
  const key = JSON.stringify([enabled, canEditDisclaimer, routeKey, name, form.locations ?? [], cityHint]);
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
  const editing = editId !== undefined;
  const rows = result ? availableSuggestions(result.suggestions, form, touched.current, editing, canEditDisclaimer) : [];
  const currentDisclaimer = form.disclaimer?.trim();
  const disclaimerSources = canEditDisclaimer && currentDisclaimer && currentDisclaimer === result?.suggestions.disclaimer
    ? result.fieldEvidence.find(item => item.field === "disclaimer")?.sources ?? []
    : [];
  const priorityConfirmed = !applied || (form.priority ?? 0) === reviewedPriority;

  async function preview(candidateId?: string) {
    if (!enabled || name.length < 2 || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRequest({ key, pending: true });
    try {
      const input = { name, cityHint: cityHint || undefined, candidateId };
      const result = editing
        ? await hotspotService.previewAiEnrichment(input, controller.signal, editId)
        : await hotspotService.previewAiEnrichment(input, controller.signal);
      if (controller.signal.aborted) return;
      if (result.status === "ambiguous" || result.status === "not_found") setShowCityInput(true);
      const disclaimer = result.suggestions.disclaimer?.trim();
      if (canEditDisclaimer && !currentDisclaimer && disclaimer && result.venue &&
        (result.status === "matched" || result.status === "partial")) {
        setForm(previous => previous.disclaimer?.trim() ? previous : { ...previous, disclaimer });
      }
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
      for (const row of availableSuggestions(result.suggestions, previous, touched.current, editing, canEditDisclaimer)) {
        if (!fields.has(row.id)) continue;
        const { openingHours, ...patch } = row.patch;
        Object.assign(next, patch);
        if (openingHours) next.openingHours = { ...next.openingHours, ...openingHours };
      }
      return next;
    });
    if (!editing) {
      setApplied(true);
      setReviewedPriority(undefined);
    }
  }

  return {
    enabled, editing, name, city, setCity, showCityInput, cityHint, current, rows, preview, apply,
    applied, priorityConfirmed, disclaimerSources,
    markEdited: (field: "duration" | "rating") => { touched.current.add(field); },
    confirmPriority: (checked: boolean) => setReviewedPriority(checked ? form.priority ?? 0 : undefined),
  };
}

export type HotspotAiEnrichment = ReturnType<typeof useHotspotAiEnrichment>;
