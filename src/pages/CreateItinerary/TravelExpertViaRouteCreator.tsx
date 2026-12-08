import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { locationsApi, type CreateLocationPayload } from "@/services/locations";
import { fetchViaRouteForm, type SimpleOption } from "@/services/itineraryDropdownsMock";
import { evaluateViaPlaceSearch, getPostedViaMasterLocation, rememberPostedViaMasterLocation } from "./travelExpertViaPlaceSafety";

type RouteContext = { source: string; next: string; day?: number; date?: string } | null;
type ViaRouteDraft = {
  via_route_location: string;
  via_route_location_city: string;
  via_route_location_state: string;
  via_route_location_lattitude: string;
  via_route_location_longitude: string;
  distance_from_source_location: string;
  duration_from_source_location: string;
};
const EMPTY_DRAFT: ViaRouteDraft = {
  via_route_location: "", via_route_location_city: "", via_route_location_state: "",
  via_route_location_lattitude: "", via_route_location_longitude: "",
  distance_from_source_location: "", duration_from_source_location: "",
};
const EMPTY_MASTER_LOCATION: CreateLocationPayload = {
  source_location: "", source_city: "", source_state: "",
  source_latitude: "", source_longitude: "",
};
const MASTER_LOCATION_FIELDS: Array<{ key: keyof CreateLocationPayload; label: string; placeholder: string }> = [
  { key: "source_location", label: "Source Location *", placeholder: "Enter location name" },
  { key: "source_city", label: "Source Location City *", placeholder: "Enter city" },
  { key: "source_state", label: "Source Location State *", placeholder: "Enter state" },
  { key: "source_latitude", label: "Source Location Latitude *", placeholder: "Enter latitude" },
  { key: "source_longitude", label: "Source Location Longitude *", placeholder: "Enter longitude" },
];

const FIELDS: Array<{ key: keyof ViaRouteDraft; label: string; placeholder: string }> = [
  { key: "via_route_location_city", label: "Place City", placeholder: "Enter place city" },
  { key: "via_route_location_state", label: "Place State", placeholder: "Enter place state" },
  { key: "via_route_location_lattitude", label: "Place Latitude", placeholder: "Enter latitude" },
  { key: "via_route_location_longitude", label: "Place Longitude", placeholder: "Enter longitude" },
  { key: "distance_from_source_location", label: "Distance from Source", placeholder: "Enter distance" },
  { key: "duration_from_source_location", label: "Duration from Source", placeholder: "Enter duration" },
];

/* DVI_TE_CREATOR_DAILY_450_WARNING_V3: an available kilometre reading/coordinate distance is the minimum
 * known daily distance; never fabricate a value when it cannot be calculated. */
type TeRouteEndpoints = { sourceLat: number; sourceLng: number; destLat: number; destLng: number };
function teCoord(value: unknown, bound: number): number | null {
  if(value === null || value === undefined || String(value).trim() === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && Math.abs(numeric) <= bound ? numeric : null;
}
function teHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2-lat1);
  const dLon = radians(lon2-lon1);
  const a = Math.sin(dLat/2)**2 + Math.cos(radians(lat1))*Math.cos(radians(lat2))*Math.sin(dLon/2)**2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0,1-a)));
}


export function TravelExpertViaRouteCreator({ open, onOpenChange, activeRoute, onCreated }: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  activeRoute: RouteContext;
  onCreated: (option: SimpleOption) => void;
}) {
  const [form, setForm] = useState<ViaRouteDraft>(EMPTY_DRAFT);
  const [locationId, setLocationId] = useState<number | null>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // DVI_TE_VIA_PLACE_NO_RESULTS_V4: isolated to this Travel Expert creator.
  const [verifiedPlace, setVerifiedPlace] = useState("");
  const [placeOpen, setPlaceOpen] = useState(false);
  const [placeResults, setPlaceResults] = useState<string[]>([]);
  const [placeBusy, setPlaceBusy] = useState(false);
  const [placeProblem, setPlaceProblem] = useState("");
  const [placeSearchVersion, setPlaceSearchVersion] = useState(0);
  const [placeHighlight, setPlaceHighlight] = useState(0);
  const [addingMaster, setAddingMaster] = useState(false);
  const [masterDraft, setMasterDraft] = useState<CreateLocationPayload>({ ...EMPTY_MASTER_LOCATION });
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterError, setMasterError] = useState("");
  const savedMasterNameRef = useRef("");
  const masterInFlightRef = useRef(false);
  /* DVI_TE_CREATOR_DAILY_450_WARNING_V3: store coordinates only for this selected Source → Destination. */
  const [routeEndpoints, setRouteEndpoints] = useState<TeRouteEndpoints | null>(null);


  useEffect(() => {
    setForm(EMPTY_DRAFT);
    setVerifiedPlace("");
    setPlaceOpen(false);
    setPlaceResults([]);
    setPlaceProblem("");
    setAddingMaster(false);
    setMasterDraft({ ...EMPTY_MASTER_LOCATION });
    setMasterError("");
    savedMasterNameRef.current = "";
    setLocationId(null);
    setRouteEndpoints(null);
    setError("");
    if (!open || !activeRoute?.source?.trim() || !activeRoute?.next?.trim()) return;
    let cancelled = false;
    setLoadingLocation(true);
    // Existing Locations API filters both endpoints exactly, matching the
    // parent route used by /itinerary-via-routes/form and distance validation.
    void locationsApi.list({ source: activeRoute.source, destination: activeRoute.next, page: 1, pageSize: 30 })
      .then((result) => {
        if (cancelled) return;
        const match = result.rows.find((row) =>
          row.source_location.trim().toLowerCase() === activeRoute.source.trim().toLowerCase() &&
          row.destination_location.trim().toLowerCase() === activeRoute.next.trim().toLowerCase()
        );
        const id = Number(match?.location_ID);
        if (!Number.isSafeInteger(id) || id <= 0) throw new Error("No stored Source → Destination route was found. Add that route in Locations first.");
        setLocationId(id);
        const sourceLat = teCoord(match?.source_latitude, 90);
        const sourceLng = teCoord(match?.source_longitude, 180);
        const destLat = teCoord(match?.destination_latitude, 90);
        const destLng = teCoord(match?.destination_longitude, 180);
        if(sourceLat !== null && sourceLng !== null && destLat !== null && destLng !== null) {
          setRouteEndpoints({ sourceLat, sourceLng, destLat, destLng });
        }
      })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof Error ? e.message : "Unable to load this route."); })
      .finally(() => { if (!cancelled) setLoadingLocation(false); });
    return () => { cancelled = true; };
  }, [open, activeRoute?.source, activeRoute?.next]);

  // Same stored-place autofill used by the Locations Preview Add Via Route form.
  useEffect(() => {
    if (!open || !locationId || form.via_route_location.trim().length < 3) return;
    let cancelled = false;
    const requested = form.via_route_location.trim();
    const timer = window.setTimeout(() => {
      setLookupLoading(true);
      void locationsApi.lookupViaRoutePlace(locationId, requested)
        .then((result) => {
          if (cancelled || !result.found || !result.data) return;
          setForm((current) => {
            if (current.via_route_location.trim().toLowerCase() !== requested.toLowerCase()) return current;
            const found = result.data!;
            return {
              ...current,
              via_route_location_city: current.via_route_location_city || found.via_route_location_city,
              via_route_location_state: current.via_route_location_state || found.via_route_location_state,
              via_route_location_lattitude: current.via_route_location_lattitude || found.via_route_location_lattitude,
              via_route_location_longitude: current.via_route_location_longitude || found.via_route_location_longitude,
              distance_from_source_location: current.distance_from_source_location || found.distance_from_source_location,
              duration_from_source_location: current.duration_from_source_location || found.duration_from_source_location,
            };
          });
        })
        .catch(() => { /* Autofill is optional; Save reports its own failures. */ })
        .finally(() => { if (!cancelled) setLookupLoading(false); });
    }, 650);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, locationId, form.via_route_location]);

  // DVI_PR1209_FOLLOWUP_SEARCH_SAVE_FOCUS_CI_V2: all required checks must pass before showing "not available".
  // Server-backed options only. Never add the raw typed phrase as a fake suggestion.
  // A failed lookup shows Retry, not an incorrect "not available" message.
  useEffect(() => {
    const phrase = form.via_route_location.trim();
    if (!open || addingMaster || !phrase || verifiedPlace.toLowerCase() === phrase.toLowerCase()) {
      setPlaceResults([]);
      setPlaceBusy(false);
      setPlaceProblem("");
      return;
    }
    if (!locationId) {
      setPlaceBusy(false);
      setPlaceResults([]);
      setPlaceProblem("Route details are not loaded. Check Source and Destination, then retry.");
      return;
    }
    let active = true;
    setPlaceBusy(true);
    setPlaceProblem("");
    setPlaceResults([]);
    const timer = window.setTimeout(async () => {
      const requests: Array<Promise<string[]>> = [
        locationsApi.searchSources(phrase),
      ];
      if (activeRoute?.source) {
        requests.push(locationsApi.searchDestinations(phrase, activeRoute.source));
      }
      if (locationId) {
        requests.push(locationsApi.getViaRoutes(locationId).then((result) =>
          result.data.map((row: { via_route_location?: string }) =>
            String(row.via_route_location ?? "").trim())));
      }
      const responses = await Promise.allSettled(requests);
      if (!active) return;
      const outcome = evaluateViaPlaceSearch(phrase, responses);
      if (outcome.kind === "unavailable") {
        setPlaceProblem("Locations could not be checked completely. Please retry.");
        setPlaceResults([]);
      } else {
        setPlaceResults(outcome.names);
        setPlaceHighlight(0);
      }
      setPlaceBusy(false);
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, addingMaster, form.via_route_location, verifiedPlace,
    activeRoute?.source, locationId, placeSearchVersion]);

  const selectExistingPlace = (name: string) => {
    setVerifiedPlace(name);
    setForm((previous) => ({ ...previous, via_route_location: name }));
    setPlaceOpen(false);
    setPlaceProblem("");
    setError("");
  };

  const startAddingPlace = () => {
    const searched = form.via_route_location.trim();
    if (!searched || placeBusy || placeProblem || placeResults.length > 0) return;
    const alreadyPosted = getPostedViaMasterLocation(searched);
    savedMasterNameRef.current = alreadyPosted?.source_location ?? "";
    setMasterDraft(alreadyPosted ?? { ...EMPTY_MASTER_LOCATION, source_location: searched });
    setMasterError("");
    setPlaceOpen(false);
    setAddingMaster(true);
  };

  const saveMasterPlace = async () => {
    if (masterInFlightRef.current) return;
    const payload: CreateLocationPayload = {
      source_location: masterDraft.source_location.trim(),
      source_city: masterDraft.source_city.trim(),
      source_state: masterDraft.source_state.trim(),
      source_latitude: masterDraft.source_latitude.trim(),
      source_longitude: masterDraft.source_longitude.trim(),
    };
    if (!payload.source_location || !payload.source_city || !payload.source_state ||
        !payload.source_latitude || !payload.source_longitude ||
        teCoord(payload.source_latitude, 90) === null ||
        teCoord(payload.source_longitude, 180) === null) {
      setMasterError("Complete all location fields and enter valid latitude (-90 to 90) and longitude (-180 to 180).");
      return;
    }
    if (savedMasterNameRef.current &&
        savedMasterNameRef.current.toLowerCase() !== payload.source_location.toLowerCase()) {
      setMasterError("This location was already submitted. Keep its original name and retry verification.");
      return;
    }
    masterInFlightRef.current = true;
    setMasterBusy(true);
    setMasterError("");
    try {
      if (!savedMasterNameRef.current) {
        // An exact master match could have appeared since the dropdown search.
        const existing = await locationsApi.searchSources(payload.source_location);
        const alreadyStored = existing.find((item) => String(item).trim().toLowerCase() === payload.source_location.toLowerCase());
        if (alreadyStored) {
          // Don't overwrite canonical master coordinates with manually entered guesses.
          setForm({ ...EMPTY_DRAFT, via_route_location: alreadyStored });
          setVerifiedPlace(alreadyStored);
          setPlaceOpen(false);
          setAddingMaster(false);
          setError("Existing master location selected. Confirm its Via Route city and coordinates before saving.");
          return;
        }
        await locationsApi.create(payload);
        rememberPostedViaMasterLocation(payload);
        savedMasterNameRef.current = payload.source_location;
        // Mark POST completion before refreshing, so a refresh failure cannot POST twice.
      }
      // Reuse the original submitted coordinates if verification was retried after reopening.
      const postedPayload = getPostedViaMasterLocation(savedMasterNameRef.current) ?? payload;
      const candidates = await locationsApi.searchSources(savedMasterNameRef.current);
      const confirmed = candidates.find((candidate) =>
        String(candidate).trim().toLowerCase() === savedMasterNameRef.current.toLowerCase());
      if (!confirmed) {
        setMasterError("Location saved, but the location list has not refreshed yet. Click Verify Again; the location will not be created twice.");
        return;
      }
      setForm({
        ...EMPTY_DRAFT,
        via_route_location: confirmed,
        via_route_location_city: postedPayload.source_city,
        via_route_location_state: postedPayload.source_state,
        via_route_location_lattitude: postedPayload.source_latitude,
        via_route_location_longitude: postedPayload.source_longitude,
      });
      setVerifiedPlace(confirmed);
      setPlaceOpen(false);
      setAddingMaster(false);
      setError("");
      setMasterError("");
      // Via Route is NOT saved here; it still requires its own 450 km-checked Save.
    } catch (reason) {
      setMasterError(reason instanceof Error ? reason.message : "Unable to save or verify the location.");
    } finally {
      masterInFlightRef.current = false;
      setMasterBusy(false);
    }
  };

  const changePlace = (value: string) => {
    setError("");
    setVerifiedPlace("");
    setPlaceOpen(Boolean(value.trim()));
    setPlaceResults([]);
    setPlaceBusy(Boolean(value.trim()));
    setPlaceProblem("");
    setForm((prev) => prev.via_route_location.trim().toLowerCase() === value.trim().toLowerCase()
      ? { ...prev, via_route_location: value }
      : { ...EMPTY_DRAFT, via_route_location: value });
  };
    /* DVI_TE_CREATOR_DAILY_450_WARNING_V3: react immediately to field edits; no POST needed to warn. */
  const manualKmText = form.distance_from_source_location.trim();
  const manualSourceKm = manualKmText && Number.isFinite(Number(manualKmText)) && Number(manualKmText) >= 0
    ? Number(manualKmText) : null;
  const lat = teCoord(form.via_route_location_lattitude, 90);
  const lng = teCoord(form.via_route_location_longitude, 180);
  const sourceStraightKm = routeEndpoints && lat !== null && lng !== null
    ? teHaversineKm(routeEndpoints.sourceLat, routeEndpoints.sourceLng, lat, lng) : null;
  const remainingStraightKm = routeEndpoints && lat !== null && lng !== null
    ? teHaversineKm(lat, lng, routeEndpoints.destLat, routeEndpoints.destLng) : null;
  const sourceLegKm = manualSourceKm !== null && sourceStraightKm !== null
    ? Math.max(manualSourceKm, sourceStraightKm) : manualSourceKm ?? sourceStraightKm;
  const dayTravelKm = sourceLegKm !== null && remainingStraightKm !== null
    ? sourceLegKm + remainingStraightKm : manualSourceKm !== null && manualSourceKm > 450 ? manualSourceKm : null;
  const dailyLimitExceeded = dayTravelKm !== null && Number.isFinite(dayTravelKm) && dayTravelKm > 450;

const save = async () => {
    /* DVI_TE_CREATOR_DAILY_450_WARNING_V3: Hide Save AND block the handler while over limit. */
    if (dailyLimitExceeded) return;
    if (saving) return;
    if (!activeRoute?.source || !activeRoute.next || !locationId) {
      setError("Wait for the Source → Destination route to load before saving."); return;
    }
    const name = form.via_route_location.trim();
    if (!name) { setError("Place Location is required."); return; }
    if (!verifiedPlace || verifiedPlace.trim().toLowerCase() !== name.toLowerCase()) {
      setError("Select a registered location or use + Add Locations before saving this Via Route."); return;
    }
    const latitude = form.via_route_location_lattitude.trim();
    const longitude = form.via_route_location_longitude.trim();
    /* DVI_TE_CREATOR_COORD_REQUIRED_V2: never persist a Via Route that cannot pass the coordinate-based distance check. */
    if (!latitude || !longitude) {
      setError("Place Latitude and Longitude are required before saving this Via Route."); return;
    }
    if (teCoord(latitude, 90) === null || teCoord(longitude, 180) === null) {
      setError("Enter valid latitude (-90 to 90) and longitude (-180 to 180)."); return;
    }
    if (!routeEndpoints || dayTravelKm === null || !Number.isFinite(dayTravelKm) || dayTravelKm <= 0) {
      setError("Source, destination or daily travel distance is unavailable. Cannot validate this Via Route; please check Locations."); return;
    }
        /* DVI_TE_DAILY_450KM_V1: reject entered source distance above 450 km before any DB write. */
    const teDistanceFromSource = form.distance_from_source_location.trim();
    if (teDistanceFromSource) {
      const km = Number(teDistanceFromSource);
      if (!Number.isFinite(km) || km < 0) {
        setError("Enter a valid non-negative distance in kilometres."); return;
      }
      if (km > 450) {
        setError("Day " + String(activeRoute?.day ?? "?") + ": " + km.toFixed(1) + " km exceeds the 450 km daily limit. This location cannot be saved.");
        return;
      }
    }
setSaving(true);
    setError("");
    try {
      const result = await locationsApi.addViaRoute(locationId, {
        via_route_location: name,
        via_route_location_city: form.via_route_location_city.trim(),
        via_route_location_state: form.via_route_location_state.trim(),
        via_route_location_lattitude: latitude,
        via_route_location_longitude: longitude,
        distance_from_source_location: form.distance_from_source_location.trim(),
        duration_from_source_location: form.duration_from_source_location.trim(),
      });
      if (!result.ok) throw new Error("The server did not confirm the via route was saved.");
      const saved = result.data.find((row) =>
        String(row.via_route_location ?? "").trim().toLowerCase() === name.toLowerCase()
      );
      const savedId = Number(saved?.via_route_location_ID);
      if (!Number.isSafeInteger(savedId) || savedId <= 0) {
        throw new Error("The route may be saved, but the server did not return its ID. Reopen Via Route before retrying.");
      }
      // Verify that itinerary selection uses the same persisted identifier.
      const refreshed = await fetchViaRouteForm({
        source: activeRoute.source, next: activeRoute.next,
        dayNo: activeRoute.day, date: activeRoute.date,
      });
      const selectable = refreshed.options.find((option) => String(option.id) === String(savedId));
      if (!selectable) throw new Error("The route was saved but did not appear in the itinerary dropdown. Reopen Via Route to refresh; do not save it twice.");
      onCreated(selectable);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save Via Route.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!saving && !masterBusy && !masterInFlightRef.current) onOpenChange(value); }}>
      <DialogContent className="z-[10021] w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{addingMaster ? "Add Location" : "Add Via Route Details"}</DialogTitle></DialogHeader>
        <div className="rounded-md bg-purple-50 px-3 py-2 text-xs text-[#4a4260]">
          {activeRoute?.source || "Source"} → {activeRoute?.next || "Destination"}
        </div>
                {addingMaster ? (
          <div data-dvi-te-via-add-location="true" className="space-y-3">
            <p className="text-xs text-muted-foreground">Add this place to the existing Locations master. After verification, you will return to Via Route details.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              {MASTER_LOCATION_FIELDS.map((field, index) => (
                <div key={field.key} className={`min-w-0 ${index < 3 ? "sm:col-span-2" : "sm:col-span-3"}`}>
                  <Label className="mb-1.5 block text-sm">{field.label}</Label>
                  <Input value={masterDraft[field.key]} placeholder={field.placeholder}
                    disabled={masterBusy || Boolean(savedMasterNameRef.current)}
                    onChange={(event) => setMasterDraft((previous) => ({ ...previous, [field.key]: event.target.value }))} />
                </div>
              ))}
            </div>
            {masterError && <p role="alert" className="text-sm text-red-600">{masterError}</p>}
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label className="mb-2 block">Place Location *</Label>
                        <div className="relative" data-dvi-te-via-place-picker="true"
              onBlurCapture={(event) => {
                const next = event.relatedTarget;
                if (next instanceof Node && event.currentTarget.contains(next)) return;
                setPlaceOpen(false);
              }}>
              <Input
                role="combobox"
                aria-label="Place Location"
                aria-autocomplete="list"
                aria-expanded={placeOpen && Boolean(form.via_route_location.trim()) && !verifiedPlace}
                aria-controls="dvi-te-via-place-list"
                value={form.via_route_location}
                placeholder="Search or enter place location"
                onChange={(event) => changePlace(event.target.value)}
                onFocus={() => { if (form.via_route_location.trim() && !verifiedPlace) setPlaceOpen(true); }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") { setPlaceOpen(false); return; }
                  if (!placeOpen || !placeResults.length || placeBusy) return;
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setPlaceHighlight((value) => (value + 1) % placeResults.length);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setPlaceHighlight((value) => (value - 1 + placeResults.length) % placeResults.length);
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    selectExistingPlace(placeResults[placeHighlight] ?? placeResults[0]);
                  }
                }}
              />
              {placeOpen && Boolean(form.via_route_location.trim()) && !verifiedPlace && (
                <div id="dvi-te-via-place-list" role="listbox"
                  className="absolute left-0 right-0 top-full z-[10024] mt-1 max-h-52 overflow-y-auto rounded-md border border-[#e7d8f8] bg-white p-2 shadow-lg">
                  {placeBusy ? (
                    <p className="px-2 py-1 text-xs text-muted-foreground">Searching locations...</p>
                  ) : placeProblem ? (
                    <div role="alert" className="px-2 py-1 text-xs text-red-700">
                      <p>{placeProblem}</p>
                      <Button type="button" size="sm" variant="outline" className="mt-2 w-full"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => setPlaceSearchVersion((value) => value + 1)}>
                        Retry location search
                      </Button>
                    </div>
                  ) : placeResults.length ? (
                    placeResults.map((name, index) => (
                      <div key={name} role="option" aria-selected={index === placeHighlight} tabIndex={0}
                        className={`cursor-pointer rounded px-3 py-2 text-sm ${index === placeHighlight ? "bg-purple-100 text-purple-900" : "hover:bg-purple-50"}`}
                        onMouseDown={(event) => { event.preventDefault(); selectExistingPlace(name); }}
                        onClick={() => selectExistingPlace(name)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectExistingPlace(name);
                          }
                        }}>
                        {name}
                      </div>
                    ))
                  ) : (
                    <div className="space-y-2 px-1 py-1">
                      <p className="text-xs leading-4 text-muted-foreground">
                        Place not available in the system. Please contact Admin to add this location.
                      </p>
                      <Button type="button" size="sm"
                        className="w-full bg-[#7137d1] text-white hover:bg-[#6025bc]"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={startAddingPlace}>
                        + Add Locations
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
            {lookupLoading && <p className="mt-1 text-xs text-muted-foreground">Checking stored place details...</p>}
          </div>
          {FIELDS.map((field) => (
            <div key={field.key}>
              <Label className="mb-2 block">{field.label}</Label>
              <Input value={form[field.key]} placeholder={field.placeholder}
                onChange={(event) => setForm((old) => ({ ...old, [field.key]: event.target.value }))} />
            </div>
          ))}
          {/* DVI_TE_CREATOR_DAILY_450_WARNING_V3: right-hand final grid cell, beside Duration from Source. */}
          {dailyLimitExceeded && (
            <div data-dvi-te-creator-daily-limit="true" role="alert" aria-live="assertive"
              className="self-start rounded-lg border border-red-400 bg-red-50 px-3 py-3 text-red-950 shadow-sm">
              <p className="text-sm font-bold">Daily Travel Limit Exceeded</p>
              <p className="mt-1 text-xs leading-relaxed">
                Day {activeRoute?.day ?? 1}: Your selected Via Route increases the total travel distance
                {remainingStraightKm === null ? " to at least " : " to "}
                <strong>{dayTravelKm!.toFixed(1)} km</strong>, exceeding the maximum daily limit of <strong>450 km</strong>.
              </p>
              <p className="mt-1 text-xs leading-relaxed">Please select a closer Via Route or remove the selected location to continue.</p>
            </div>
          )}
        </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {addingMaster ? (
        <DialogFooter className="mt-4 gap-2">
          <Button type="button" variant="outline" disabled={masterBusy}
            onClick={() => { setAddingMaster(false); setMasterError(""); setPlaceOpen(true); }}>
            Back to Via Route
          </Button>
          <Button type="button" disabled={masterBusy} onClick={() => void saveMasterPlace()}>
            {masterBusy ? "Saving..." : savedMasterNameRef.current ? "Verify Again" : "Save Location"}
          </Button>
        </DialogFooter>
        ) : (
        <DialogFooter className="mt-4 gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button>
          {!dailyLimitExceeded && (
          <Button type="button" disabled={saving || loadingLocation || !locationId} onClick={() => void save()}>
            {saving ? "Saving..." : "Save"}
          </Button>
          )}
        </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
