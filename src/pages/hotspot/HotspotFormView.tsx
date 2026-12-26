/* eslint-disable @typescript-eslint/no-explicit-any */
// DVI HOTSPOT ADD HEADER V10: portal only on the Add Hotspot route
import { useEffect, useState } from "react";
import { WholeTripSettings } from "../Settings/WholeTripSettings";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useLocation } from "react-router-dom";
import { isTravelExpertUIAccount } from "@/services/accessControl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HotspotGalleryCaption } from "@/components/HotspotGalleryCaption";
import { hotspotGalleryCreditUrl } from "@/lib/hotspotGalleryCredit";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { HotspotAiAction, HotspotAiPanel } from "./HotspotAiPanel";
import type { HotspotAiEnrichment } from "./useHotspotAiEnrichment";
import type { HotspotGalleryPhoto } from "./hotspotGalleryPhotos";
import { HotspotAiGallery } from "./HotspotAiGallery";
type OpeningSlot = { start: string; end: string };
type OpeningDay = { is24Hours?: boolean; closed24Hours?: boolean; timeSlots: OpeningSlot[] };
export const HotspotFormView = ({ context }: { context: Record<string, any> }) => {
  const { navigate, isEdit, form, setForm, options, loading, locationInput, setLocationInput, locationOpen, setLocationOpen, toLocationInput, setToLocationInput, toLocationOpen, setToLocationOpen, pendingGalleryFiles, galleryInputRef, onUploadFiles, vehNamesById, locationOptionsFiltered, toLocationOptionsFiltered, addLocation, removeLocation, addToLocation, removeToLocation, normalizeDurationHHmm, DAYS, TimePickerField, specialOpeningDates, formatSpecialDateForDisplay, handleDeleteSpecialDate, showSpecialDateForm, setShowSpecialDateForm, specialDateForm, setSpecialDateForm, handleSaveSpecialDate, handleCancelSpecialDate, handleSubmit } = context;
  const { timingSaving, saveOpeningHoursOnly, hideAdminAccountsHotspotFields } = context; // DVI HOTSPOT SA ACCOUNTS HIDE V2
  const location = useLocation();
  const optionsReady = context.optionsReady !== false;
  const hotspotAi: HotspotAiEnrichment | undefined = context.hotspotAi;
  const ai = /^\/hotspots\/(?:new|\d+\/edit)\/?$/i.test(location.pathname) && hotspotAi?.enabled ? hotspotAi : undefined;
  const aiAction = ai && <HotspotAiAction ai={ai} disabled={loading || timingSaving || !optionsReady} />;
  const queuedPhotos: HotspotGalleryPhoto[] = context.queuedPhotos ?? [];
  const venue = ai?.current?.result?.status !== "duplicate" ? ai?.current?.result?.venue : undefined;
  const galleryName = venue?.name ?? ai?.name;
  const galleryCity = venue?.city ?? ai?.cityHint;
  const editAiPanel = isEdit && ai && (
    <HotspotAiPanel ai={ai} disabled={loading || timingSaving} className="col-span-full md:order-last" />
  );
  function updateOptionalDefault(field: "duration" | "rating", value: string | number) {
    ai?.markEdited(field);
    setForm((previous: any) => ({ ...previous, [field]: value }));
  }
  const isDviHotspotAddHeader = hideAdminAccountsHotspotFields && !isEdit &&
    /^\/hotspots\/new\/?$/.test(location.pathname.toLowerCase());
  const isTravelExpertAddHotspot = isDviHotspotAddHeader && isTravelExpertUIAccount();
  const [dviHotspotAddSlot, setDviHotspotAddSlot] = useState<HTMLElement | null>(null);
  const [galleryPreview, setGalleryPreview] = useState<string>();
  useEffect(() => {
    setDviHotspotAddSlot(isDviHotspotAddHeader
      ? document.getElementById("dvi-hotspot-add-header-slot")
      : null);
  }, [isDviHotspotAddHeader]);

  const handleBack = () => {
    navigate("/hotspots", {
      replace: true,
      state: {
        hotspotListFilters:
          location.state?.hotspotListFilters,
      },
    });
  };
// DVI HOTSPOT SA ACCOUNTS LOCATION ROW V4
  // DVI HOTSPOT SA ACCOUNTS ROW ALIGN V5
  // DVI HOTSPOT SA ACCOUNTS CHIPS SCROLL V7
  // DVI HOTSPOT SA ACCOUNTS COMPACT SELECTORS V8
    // DVI HOTSPOT ADD ALL DAYS FORM COPY V13: new-hotspot form-state copy, without requiring a saved ID.
  const applyMondayToAllDaysOnAdd = () => {
    const monday = form.openingHours?.monday;
    const opens24Hours = !!monday?.is24Hours;
    const closes24Hours = !!monday?.closed24Hours;
    const slots = monday?.timeSlots ?? [];

    if (opens24Hours && closes24Hours) {
      toast.error("Choose only one Monday 24-hour option.");
      return;
    }
    if (!opens24Hours && !closes24Hours &&
        (!slots.length || slots.some(slot =>
          !String(slot.start ?? "").trim() || !String(slot.end ?? "").trim()))) {
      toast.error("Complete Monday's opening and closing times before selecting All Days.");
      return;
    }

    const sameMondayHours = Object.fromEntries(DAYS.map(day => [day, {
      is24Hours: opens24Hours,
      closed24Hours: closes24Hours,
      timeSlots: (opens24Hours || closes24Hours) ? [] :
        slots.map(slot => ({ start: slot.start, end: slot.end })),
    }]));
    // The regular Hotspot Save action persists form.openingHours for new records.
    // Every day receives its own copy of the slot objects (no shared references).
    setForm(prev => ({
      ...prev,
      openingHours: { ...(prev.openingHours ?? {}), ...sameMondayHours },
    }));
    toast.success("Monday timings copied to all days. Save the hotspot to keep them.");
  };

  const hotspotFromLocationFieldsV4 = (
<div className="space-y-2">
            <Label htmlFor="hotspotLocation">{hideAdminAccountsHotspotFields ? "Hotspot From Location *" : "Hotspot Location *"}</Label>
            <div className={hideAdminAccountsHotspotFields ? ((form.locations || []).length ? "grid h-[116px] min-h-[116px] min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)_40px] gap-x-2 gap-y-1 rounded-md border p-2" : "grid h-[116px] min-h-[116px] min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[40px] content-center gap-x-2 rounded-md border p-2") : "rounded-md border p-2 space-y-2"}>
              <div className={hideAdminAccountsHotspotFields ? ((form.locations || []).length ? "col-span-2 flex min-h-0 min-w-0 flex-wrap content-start items-start gap-1 overflow-y-auto overscroll-contain pr-1" : "hidden") : "flex flex-wrap gap-2"}>
                {(form.locations || []).map((loc) => (
                  <span
                    key={loc}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs"
                  >
                    {loc}
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground"
                      disabled={!optionsReady}
                  onClick={() => removeLocation(loc)}
                      aria-label={`Remove ${loc}`}
                    >
                      x
                    </button>
                  </span>
                ))}
              </div>

              <div className={hideAdminAccountsHotspotFields ? "relative min-w-0" : "relative"}>
                <Input
                  id="hotspotLocation"
                  disabled={!optionsReady}
                  value={locationInput}
                  onFocus={() => setLocationOpen(true)}
                  onChange={(e) => {
                    setLocationInput(e.target.value);
                    setLocationOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addLocation(locationInput.replace(/,+$/g, ""));
                    }
                    if (e.key === "Backspace" && !locationInput && (form.locations || []).length) {
                      const last = (form.locations || [])[form.locations!.length - 1];
                      if (last) removeLocation(last);
                    }
                  }}
                  placeholder={hideAdminAccountsHotspotFields ? "Search locations" : "Type to search locations and press Enter to add"}
                />
                {optionsReady && locationOpen && locationOptionsFiltered.length > 0 && (
                  <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-white p-1 shadow-md">
                    {locationOptionsFiltered.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        disabled={!optionsReady}
                  onClick={() => addLocation(loc)}
                        className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted"
                      >
                        {loc}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className={hideAdminAccountsHotspotFields ? "flex items-center justify-end" : "flex justify-end"}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!optionsReady}
                  onClick={() => addLocation(locationInput)}
                >
                  Add Location
                </Button>
              </div>
            </div>
            {(form.locations?.length ?? 0) === 0 && (
              <p className="text-xs text-destructive mt-1">Location is required.</p>
            )}
          </div>
  );
  const hotspotToLocationFieldsV4 = (
<div className={hideAdminAccountsHotspotFields ? "space-y-2" : undefined}>
  <Label>Hotspot To Location</Label>

  <div className={hideAdminAccountsHotspotFields ? ((form.toLocations || []).length ? "grid h-[116px] min-h-[116px] min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)_40px] gap-x-2 gap-y-1 rounded-md border p-2" : "grid h-[116px] min-h-[116px] min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[40px] content-center gap-x-2 rounded-md border p-2") : "rounded-md border p-3 space-y-3"}>
    <div className={hideAdminAccountsHotspotFields ? ((form.toLocations || []).length ? "col-span-2 flex min-h-0 min-w-0 flex-wrap content-start items-start gap-1 overflow-y-auto overscroll-contain pr-1" : "hidden") : "flex flex-wrap gap-2"}>
      {(form.toLocations || []).map((loc) => (
        <span
          key={loc}
          className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs"
        >
          {loc}
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground"
            disabled={!optionsReady}
                  onClick={() => removeToLocation(loc)}
            aria-label={`Remove ${loc}`}
          >
            x
          </button>
        </span>
      ))}
    </div>

    <div className={hideAdminAccountsHotspotFields ? "relative min-w-0" : "relative"}>
      <Input
        id="hotspotToLocation"
                  disabled={!optionsReady}
        value={toLocationInput}
        onFocus={() => setToLocationOpen(true)}
        onChange={(e) => {
          setToLocationInput(e.target.value);
          setToLocationOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addToLocation(toLocationInput.replace(/,+$/g, ""));
          }
          if (
            e.key === "Backspace" &&
            !toLocationInput &&
            (form.toLocations || []).length
          ) {
            const last = (form.toLocations || [])[form.toLocations!.length - 1];
            if (last) removeToLocation(last);
          }
        }}
        placeholder={hideAdminAccountsHotspotFields ? "Search locations" : "Type to search locations and press Enter to add"}
      />

      {optionsReady && toLocationOpen && toLocationOptionsFiltered.length > 0 && (
        <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-white p-1 shadow-md">
          {toLocationOptionsFiltered.map((loc) => (
            <button
              key={loc}
              type="button"
              disabled={!optionsReady}
                  onClick={() => addToLocation(loc)}
              className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted"
            >
              {loc}
            </button>
          ))}
        </div>
      )}
    </div>

    <div className={hideAdminAccountsHotspotFields ? "flex items-center justify-end" : "flex justify-end"}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!optionsReady}
                  onClick={() => addToLocation(toLocationInput)}
      >
        Add Location
      </Button>
    </div>
  </div>
</div>
  );

  // Travel Expert Add only: keep all five fields inside one actual form card.
  const dviHotspotQuickFields = (
        <div data-dvi-hotspot-add-quickfields="true" className="grid min-w-0 w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1.45fr)_minmax(92px,.62fr)_minmax(138px,1fr)_minmax(138px,1fr)_minmax(115px,.73fr)]">
          <div>
                  <Label htmlFor="name">Hotspot Name *</Label>
                  <Input form="dvi-hotspot-add-form"
                    id="name"
                    value={form.name || ""}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                    placeholder="Hotspot Name"
                  />
                  {!isEdit && aiAction}
                </div>
          
            <div>
              <Label htmlFor="priority">Hotspot Priority *</Label>
              <Input form="dvi-hotspot-add-form"
                id="priority"
                type="number"
                value={form.priority ?? 0}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                placeholder="Hotspot Priority"
                required
              />
            </div>
            <div>
              <Label htmlFor="latitude">Latitude *</Label>
              <Input form="dvi-hotspot-add-form"
                id="latitude"
                value={form.latitude || ""}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                placeholder="Latitude"
                required
              />
            </div>
            <div>
              <Label htmlFor="longitude">Longitude *</Label>
              <Input form="dvi-hotspot-add-form"
                id="longitude"
                value={form.longitude || ""}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                placeholder="Longitude"
                required
              />
            </div>
            <div>
              <Label htmlFor="duration">Duration *</Label>
              <Input form="dvi-hotspot-add-form"
                id="duration"
                type="text"
                value={form.duration || "01:00"}
                onChange={(e) => updateOptionalDefault("duration", e.target.value)}
                onBlur={(e) => {
                  const normalized = normalizeDurationHHmm((e.target as HTMLInputElement).value);
                  if (normalized !== form.duration) {
                    setForm((f) => ({ ...f, duration: normalized }));
                  }
                }}
                placeholder="HH:mm"
                pattern="^([01]?\d|2[0-3]):[0-5]\d$"
                required
              />
            </div>
          
        </div>
  );

  return (
    <div className="px-6 py-3">
      {isDviHotspotAddHeader && !isTravelExpertAddHotspot && dviHotspotAddSlot &&
        createPortal(dviHotspotQuickFields, dviHotspotAddSlot)}
      <form id="dvi-hotspot-add-form" onSubmit={handleSubmit} noValidate={isEdit} className="space-y-6">
        {/* ----------------------------- Basic Info ---------------------------- */}
        {/* DVI HOTSPOT ADD SECTION ORDER V11: description, locations and media before entry costs (Add only) */}
        {/* DVI HOTSPOT ADD COMPACT AND MONDAY ALL DAYS V12: Add-only compact card, gallery and Monday action */}
        <div className={isDviHotspotAddHeader ? "relative bg-white rounded-lg border p-4 flex flex-col gap-3" : "bg-white rounded-lg border p-6 space-y-4"} data-section="basic-info">
          <div className={isTravelExpertAddHotspot ? "flex w-full items-center justify-end" : isDviHotspotAddHeader ? "absolute right-4 top-2 z-10" : "flex items-center justify-between gap-3"}>
            {!isDviHotspotAddHeader && (
              <h2 className="text-lg font-semibold text-primary">Basic Info</h2>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {isEdit && aiAction}
              <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleBack}
            >
              Back
            </Button>
            </div>
          </div>
          {isTravelExpertAddHotspot && (
            <div data-dvi-te-hotspot-top-fields="true" className="w-full min-w-0">
              {dviHotspotQuickFields}
            </div>
          )}
          {isDviHotspotAddHeader && ai && <HotspotAiPanel ai={ai} disabled={loading} onUseExisting={context.useExistingHotspot} />}

          {/* DVI HOTSPOT SA ACCOUNTS FIRST ROWS V6: four aligned inputs per row for Super Admin / Accounts only */}
          {hideAdminAccountsHotspotFields ? (
            <>
              {/* Row 1: Name + Adult + Child + Infant */}
              <div className={isDviHotspotAddHeader ? "order-10 grid grid-cols-1 md:grid-cols-3 gap-4" : "grid grid-cols-1 md:grid-cols-4 gap-4"}>
                {!isDviHotspotAddHeader && (
<div>
                  <Label htmlFor="name">Hotspot Name *</Label>
                  <Input
                    id="name"
                    value={form.name || ""}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                    placeholder="Hotspot Name"
                  />
                  {!isEdit && aiAction}
                </div>
                )}
                {editAiPanel}
                <div>
                  <Label htmlFor="adultCost">Adult Entry Cost (₹)*</Label>
                  <Input
                    id="adultCost"
                    type="number"
                    value={form.adultCost ?? 0}
                    onChange={(e) => setForm({ ...form, adultCost: Number(e.target.value) })}
                    placeholder="Adult Entry Cost"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="childCost">Child Entry Cost (₹)*</Label>
                  <Input
                    id="childCost"
                    type="number"
                    value={form.childCost ?? 0}
                    onChange={(e) => setForm({ ...form, childCost: Number(e.target.value) })}
                    placeholder="Child Entry Cost"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="infantCost">Infant Entry Cost (₹)*</Label>
                  <Input
                    id="infantCost"
                    type="number"
                    value={form.infantCost ?? 0}
                    onChange={(e) => setForm({ ...form, infantCost: Number(e.target.value) })}
                    placeholder="Infant Entry Cost"
                    required
                  />
                </div>
              </div>
              {/* Row 2: Foreign Adult + Foreign Child + Foreign Infant + Rating */}
              <div className={isDviHotspotAddHeader ? "order-10 grid grid-cols-1 md:grid-cols-4 gap-4" : "grid grid-cols-1 md:grid-cols-4 gap-4"}>
                <div>
                  <Label htmlFor="foreignAdultCost">Foreign Adult Entry Cost (₹)*</Label>
                  <Input
                    id="foreignAdultCost"
                    type="number"
                    value={form.foreignAdultCost ?? 0}
                    onChange={(e) =>
                      setForm({ ...form, foreignAdultCost: Number(e.target.value) })
                    }
                    placeholder="Foreign Adult Entry Cost"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="foreignChildCost">Foreign Child Entry Cost (₹)*</Label>
                  <Input
                    id="foreignChildCost"
                    type="number"
                    value={form.foreignChildCost ?? 0}
                    onChange={(e) =>
                      setForm({ ...form, foreignChildCost: Number(e.target.value) })
                    }
                    placeholder="Foreign Child Entry Cost"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="foreignInfantCost">Foreign Infant Entry Cost (₹)*</Label>
                  <Input
                    id="foreignInfantCost"
                    type="number"
                    value={form.foreignInfantCost ?? 0}
                    onChange={(e) =>
                      setForm({ ...form, foreignInfantCost: Number(e.target.value) })
                    }
                    placeholder="Foreign Infant Entry Cost"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="rating">Rating *</Label>
                  <Input
                    id="rating"
                    type="number"
                    step={0.1}
                    value={form.rating ?? 0}
                    onChange={(e) => updateOptionalDefault("rating", Number(e.target.value))}
                    placeholder="Rating"
                    required
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Row 1 */}
                        <div className={hideAdminAccountsHotspotFields ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "grid grid-cols-1 md:grid-cols-3 gap-4"}>
                          <div>
                            <Label htmlFor="name">Hotspot Name *</Label>
                            <Input
                              id="name"
                              value={form.name || ""}
                              onChange={(e) => setForm({ ...form, name: e.target.value })}
                              required
                              placeholder="Hotspot Name"
                            />
                            {!isEdit && aiAction}
                          </div>
                          {editAiPanel}
                          {!hideAdminAccountsHotspotFields && (
              <div>
                            <Label htmlFor="type">Hotspot Type *</Label>
                            <Input
                              id="type"
                  disabled={!optionsReady}
                              list="hotspot-type-options"
                              value={form.type ?? ""}
                              onChange={(e) => setForm({ ...form, type: e.target.value || null })}
                              placeholder="Choose Hotspot Type"
                              required
                            />
                            <datalist id="hotspot-type-options">
                              {options.types.map((t) => (
                                <option key={t} value={t} />
                              ))}
                            </datalist>
                          </div>
                          )}
                          <div>
                            <Label htmlFor="adultCost">Adult Entry Cost (₹)*</Label>
                            <Input
                              id="adultCost"
                              type="number"
                              value={form.adultCost ?? 0}
                              onChange={(e) => setForm({ ...form, adultCost: Number(e.target.value) })}
                              placeholder="Adult Entry Cost"
                              required
                            />
                          </div>
                        </div>
              
                        {/* Row 2 */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <Label htmlFor="childCost">Child Entry Cost (₹)*</Label>
                            <Input
                              id="childCost"
                              type="number"
                              value={form.childCost ?? 0}
                              onChange={(e) => setForm({ ...form, childCost: Number(e.target.value) })}
                              placeholder="Child Entry Cost"
                              required
                            />
                          </div>
                          <div>
                            <Label htmlFor="infantCost">Infant Entry Cost (₹)*</Label>
                            <Input
                              id="infantCost"
                              type="number"
                              value={form.infantCost ?? 0}
                              onChange={(e) => setForm({ ...form, infantCost: Number(e.target.value) })}
                              placeholder="Infant Entry Cost"
                              required
                            />
                          </div>
                          <div>
                            <Label htmlFor="foreignAdultCost">Foreign Adult Entry Cost (₹)*</Label>
                            <Input
                              id="foreignAdultCost"
                              type="number"
                              value={form.foreignAdultCost ?? 0}
                              onChange={(e) =>
                                setForm({ ...form, foreignAdultCost: Number(e.target.value) })
                              }
                              placeholder="Foreign Adult Entry Cost"
                              required
                            />
                          </div>
                        </div>
              
                        {/* Row 3 */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <Label htmlFor="foreignChildCost">Foreign Child Entry Cost (₹)*</Label>
                            <Input
                              id="foreignChildCost"
                              type="number"
                              value={form.foreignChildCost ?? 0}
                              onChange={(e) =>
                                setForm({ ...form, foreignChildCost: Number(e.target.value) })
                              }
                              placeholder="Foreign Child Entry Cost"
                              required
                            />
                          </div>
                          <div>
                            <Label htmlFor="foreignInfantCost">Foreign Infant Entry Cost (₹)*</Label>
                            <Input
                              id="foreignInfantCost"
                              type="number"
                              value={form.foreignInfantCost ?? 0}
                              onChange={(e) =>
                                setForm({ ...form, foreignInfantCost: Number(e.target.value) })
                              }
                              placeholder="Foreign Infant Entry Cost"
                              required
                            />
                          </div>
                          <div>
                            <Label htmlFor="rating">Rating *</Label>
                            <Input
                              id="rating"
                              type="number"
                              step={0.1}
                              value={form.rating ?? 0}
                              onChange={(e) => updateOptionalDefault("rating", Number(e.target.value))}
                              placeholder="Rating"
                              required
                            />
                          </div>
                        </div>
            </>
          )}
          {/* Row 4 */}
          {!isDviHotspotAddHeader && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="priority">Hotspot Priority *</Label>
              <Input
                id="priority"
                type="number"
                value={form.priority ?? 0}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                placeholder="Hotspot Priority"
                required
              />
            </div>
            <div>
              <Label htmlFor="latitude">Latitude *</Label>
              <Input
                id="latitude"
                value={form.latitude || ""}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                placeholder="Latitude"
                required
              />
            </div>
            <div>
              <Label htmlFor="longitude">Longitude *</Label>
              <Input
                id="longitude"
                value={form.longitude || ""}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                placeholder="Longitude"
                required
              />
            </div>
            <div>
              <Label htmlFor="duration">Duration *</Label>
              <Input
                id="duration"
                type="text"
                value={form.duration || "01:00"}
                onChange={(e) => updateOptionalDefault("duration", e.target.value)}
                onBlur={(e) => {
                  const normalized = normalizeDurationHHmm((e.target as HTMLInputElement).value);
                  if (normalized !== form.duration) {
                    setForm((f) => ({ ...f, duration: normalized }));
                  }
                }}
                placeholder="HH:mm"
                pattern="^([01]?\d|2[0-3]):[0-5]\d$"
                required
              />
            </div>
          </div>
          )}

          {!isEdit && !isDviHotspotAddHeader && ai && <HotspotAiPanel ai={ai} disabled={loading || timingSaving} />}

          {/* Row 5 — DVI HOTSPOT SA ACCOUNTS HIDE LANDMARK ADDRESS V3 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {!hideAdminAccountsHotspotFields && (
<div>
              <Label htmlFor="landmark">Hotspot Landmark *</Label>
              <Textarea
                id="landmark"
                value={form.landmark || ""}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                placeholder="Hotspot Landmark"
                rows={3}
                required
              />
            </div>
            )}
            {!hideAdminAccountsHotspotFields && (
<div>
              <Label htmlFor="address">Address *</Label>
              <Textarea
                id="address"
                value={form.address || ""}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Address"
                rows={3}
                required
              />
            </div>
            )}
            <div className={hideAdminAccountsHotspotFields ? "space-y-2" : undefined}>
              <Label htmlFor="description">Hotspot Description *</Label>
              <Textarea
                id="description"
                value={form.description || ""}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Hotspot Description"
                rows={3}
                required
               className={hideAdminAccountsHotspotFields ? "h-[116px] min-h-[116px] resize-y" : undefined}/>
              {context.canEditDisclaimer && (
                <div className="mt-3 space-y-2">
                  <Label htmlFor="hotspot-disclaimer">Hotspot Disclaimer (Optional)</Label>
                  <Textarea
                    id="hotspot-disclaimer"
                    value={form.disclaimer ?? ""}
                    onChange={(e) => setForm({ ...form, disclaimer: e.target.value })}
                    placeholder="Enter important visitor information"
                    rows={3}
                    maxLength={2000}
                  />
                </div>
              )}
            </div>
          
            {hideAdminAccountsHotspotFields && (<div className="min-w-0">{hotspotFromLocationFieldsV4}</div>)}
            {hideAdminAccountsHotspotFields && (<div className="min-w-0">{hotspotToLocationFieldsV4}</div>)}
          </div>

          {/* Row 6: Hotspot Location (multi-select with type/search) */}
          {!hideAdminAccountsHotspotFields && hotspotFromLocationFieldsV4}

{!hideAdminAccountsHotspotFields && hotspotToLocationFieldsV4}
          {/* Row 7: Gallery | Video URL */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Hotspot Gallery*</Label>
              <Input
                ref={galleryInputRef}
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => onUploadFiles(e.target.files)}
              />
              {!!pendingGalleryFiles.length && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {pendingGalleryFiles.length} image(s) queued for upload on save.
                </p>
              )}
              {!!queuedPhotos.length && (
                <div className="mt-2 space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {queuedPhotos.length} suggested {queuedPhotos.length === 1 ? "photo" : "photos"} queued for upload on {isEdit ? "update" : "save"}.
                  </p>
                  <ul className="space-y-1.5">
                    {queuedPhotos.map(photo => (
                      <li key={photo.id} className="flex items-center gap-2 rounded-md border p-1.5">
                        <img src={photo.url} alt="" loading="lazy" className="h-10 w-14 shrink-0 rounded object-contain" />
                        <span className="min-w-0 flex-1 break-words text-xs">{photo.title}</span>
                        {context.isQueuedPhotoUploaded(photo) ? <span className="text-xs">Uploaded</span> : (
                          <Button type="button" size="sm" variant="ghost" disabled={loading}
                            aria-label={`Remove queued photo ${photo.title}`} onClick={() => context.onRemoveQueuedPhoto(photo)}>
                            Remove
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div>
              <Label htmlFor="videoUrl">Hotspot Video URL *</Label>
              <Input
                id="videoUrl"
                value={form.videoUrl || ""}
                onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                placeholder="Hotspot Video URL"
                required
              />
            </div>
          </div>

          {ai && (
            <section id="hotspot-gallery-photos" tabIndex={-1} aria-label="Gallery photo suggestions" className="scroll-mt-16 rounded-md">
              {galleryName && galleryName.length >= 2 && galleryCity ? (
                <HotspotAiGallery key={JSON.stringify([galleryName, galleryCity])}
                  venue={{ name: galleryName, city: galleryCity }} disabled={loading || timingSaving}
                  queued={queuedPhotos} onQueue={context.onQueuePhotos}
                  editId={isEdit ? form.id : undefined} currentVideoUrl={form.videoUrl}
                  onUseVideo={videoUrl => setForm(previous => ({ ...previous, videoUrl }))} />
              ) : <p className="text-xs text-muted-foreground">Enter a hotspot name and city or confirm the venue with Auto-fill with AI to find gallery photos and video.</p>}
            </section>
          )}

          {/* Thumbnails preview */}
          <div className={isDviHotspotAddHeader ? ((form.galleryImages || []).length ? "flex flex-wrap items-center gap-2" : "hidden") : "mt-2"}>
            <p className={isDviHotspotAddHeader ? "shrink-0 text-xs font-medium" : "text-sm font-medium mb-2"}>Uploaded hotspot Gallery</p>
            <div className={isDviHotspotAddHeader ? "flex flex-wrap items-center gap-2" : "flex gap-3 flex-wrap"}>
              {(form.galleryImages || []).map((img, i) => {
                const hasCredit = !!hotspotGalleryCreditUrl(img);
                return (
                  <figure key={i} className={hasCredit ? "w-52 space-y-1.5" : undefined}>
                    <button type="button" className="block overflow-hidden rounded-md border bg-muted/20"
                      onClick={() => hasCredit ? setGalleryPreview(img) : window.open(img, "_blank", "noopener,noreferrer")}
                      title="Open image preview">
                      <img src={img} alt={`Hotspot Gallery ${i + 1}`}
                        className={hasCredit ? "h-28 w-52 object-cover"
                          : isDviHotspotAddHeader ? "h-12 w-16 object-cover" : "h-24 w-36 object-cover"} />
                    </button>
                    {hasCredit && <HotspotGalleryCaption imageUrl={img} />}
                  </figure>
                );
              })}
              {(!form.galleryImages || form.galleryImages.length === 0) && (
                <p className="text-xs text-muted-foreground">No gallery images uploaded yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* ---------------------- Vehicle Parking Charge Details --------------------- */}
        {!hideAdminAccountsHotspotFields && (
<div className="bg-white rounded-lg border p-6 space-y-4">
          <h2 className="text-lg font-semibold text-primary">Vehicle Parking Charge Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {!optionsReady && (
              <p role="status" className="col-span-full text-sm text-muted-foreground">
                Loading vehicle parking options...
              </p>
            )}
            {optionsReady && options.vehicleTypes.map((v) => (
              <div key={v.id}>
                <Label>{v.name}</Label>
                <Input
                  type="number"
                  value={Number(form.parkingCharges?.[String(v.id)] ?? 0)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      parkingCharges: {
                        ...(form.parkingCharges || {}),
                        [String(v.id)]: Number(e.target.value),
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
        )}

        {/* ----------------------------- Opening Hours ------------------------------ */}
        <div className="bg-white rounded-lg border p-6 space-y-4">
          <h2 className="text-lg font-semibold text-primary">Opening Hours</h2>

          {!isDviHotspotAddHeader && (
          <Button
            type="button"
            disabled={loading || timingSaving || !form.id}
            onClick={() => { void saveOpeningHoursOnly("monday", true); }}
          >
            {timingSaving ? "Saving..." : "Save Monday for All Days"}
          </Button>
          )}
          <p className={isDviHotspotAddHeader ? "hidden" : "text-sm text-muted-foreground"}>
            Copy Monday to all days, or use each day's Save Changes button.
            Opening-hours saves keep you on this page.
            {!form.id && " Save the new hotspot first to enable these buttons."}
          </p>

          {/* header row */}
          <div className="hidden md:grid grid-cols-12 font-medium text-muted-foreground bg-muted/40 rounded-md px-4 py-2">
            <div className="col-span-2">DAY</div>
            <div className="col-span-2 text-center">OPENS 24 HOURS</div>
            <div className="col-span-2 text-center">CLOSES 24 HOURS</div>
            <div className="col-span-4 text-center">NEW TIMINGS</div>
            <div className="col-span-2 text-center">ACTION</div>
          </div>

          <fieldset disabled={loading || timingSaving} className="space-y-2">
            {DAYS.map((day) => {
              const current =
                (form.openingHours as Record<string, any> | undefined)?.[day] ??
                ({ is24Hours: false, closed24Hours: false, timeSlots: [] } as OpeningDay);

              const setDay = (next: any) =>
                setForm((prev) => ({
                  ...prev,
                  openingHours: {
                    ...((prev.openingHours as Record<string, any> | undefined) ?? {}),
                    [day]: next,
                  },
                }));

              const addSlot = () => {
                const next = {
                  ...current,
                  timeSlots: [...(current.timeSlots || []), { start: "", end: "" }],
                };
                setDay(next);
              };

              const removeSlot = (idx: number) => {
                const next = {
                  ...current,
                  timeSlots: (current.timeSlots || []).filter((_: any, i: number) => i !== idx),
                };
                setDay(next);
              };

              // materialize the first slot so edits persist
              const updateSlot = (idx: number, key: "start" | "end", val: string) => {
                const base =
                  current.timeSlots && current.timeSlots.length > 0
                    ? [...current.timeSlots]
                    : [{ start: "", end: "" }];

                if (!base[idx]) base[idx] = { start: "", end: "" };
                base[idx] = { ...base[idx], [key]: val };
                setDay({ ...current, timeSlots: base });
              };

              const disabled = !!current.is24Hours || !!current.closed24Hours;

              return (
                <div key={day} className="grid grid-cols-1 md:grid-cols-12 border rounded-md px-4 py-3 gap-3">
                  {/* Day */}
                  <div className="md:col-span-2 capitalize font-medium">{day}</div>

                  {/* Opens 24 Hours */}
                  <div className="md:col-span-2 flex md:justify-center items-center gap-2">
                    <span className="text-xs text-muted-foreground md:hidden">Opens 24 Hours</span>
                    <Switch
                      checked={!!current.is24Hours}
                      disabled={!!current.closed24Hours}
                      onCheckedChange={(checked) => {
                        setDay({
                          ...current,
                          is24Hours: checked,
                          timeSlots: checked ? [] : current.timeSlots ?? [],
                          closed24Hours: checked ? false : current.closed24Hours ?? false,
                        });
                      }}
                    />
                  </div>

                  {/* Closes 24 Hours */}
                  <div className="md:col-span-2 flex md:justify-center items-center gap-2">
                    <span className="text-xs text-muted-foreground md:hidden">Closes 24 Hours</span>
                    <Switch
                      checked={!!current.closed24Hours}
                      disabled={!!current.is24Hours}
                      onCheckedChange={(checked) => {
                        setDay({
                          ...current,
                          closed24Hours: checked,
                          timeSlots: checked ? [] : current.timeSlots ?? [],
                          is24Hours: checked ? false : current.is24Hours ?? false,
                        });
                      }}
                    />
                  </div>

                  {/* New Timings */}
                  <div className="md:col-span-4">
                    {current.is24Hours ? (
                      <span className="inline-block text-xs px-3 py-1 rounded-md bg-pink-50 text-pink-600 font-semibold">
                        Opens 24 Hours
                      </span>
                    ) : current.closed24Hours ? (
                      <span className="inline-block text-xs px-3 py-1 rounded-md bg-pink-50 text-pink-600 font-semibold">
                        Closed
                      </span>
                    ) : (
                      <div className="space-y-2">
                        {(current.timeSlots?.length ? current.timeSlots : [{ start: "", end: "" }]).map(
                          (slot: OpeningSlot, idx: number) => (
                            <div key={idx} className="flex flex-wrap items-center gap-3">
                              <TimePickerField
                                value={slot.start || ""}
                                onChange={(v) => updateSlot(idx, "start", v)}
                                disabled={disabled}
                              />
                              <span className="text-muted-foreground">TO</span>
                              {isDviHotspotAddHeader && day === "monday" && idx === 0 && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="default"
                                  className="h-9 shrink-0 whitespace-nowrap rounded-lg border border-violet-700 bg-violet-600 px-3 text-xs font-bold text-white shadow-md hover:bg-violet-700 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50"
                                  title="Copy Monday timings to all days (saved with this hotspot)"
                                  aria-label="All Days — copy Monday timings to all days"
                                  disabled={loading || timingSaving}
                                  onClick={applyMondayToAllDaysOnAdd}
                                >
                                  All Days
                                </Button>
                              )}
                              <TimePickerField
                                value={slot.end || ""}
                                onChange={(v) => updateSlot(idx, "end", v)}
                                disabled={disabled}
                              />
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => removeSlot(idx)}
                                disabled={disabled || (current.timeSlots?.length ?? 0) === 0}
                                className="md:ml-1"
                              >
                                Remove
                              </Button>
                            </div>
                          )
                        )}
                      </div>
                    )}
                    {isDviHotspotAddHeader && day === "monday" && (current.is24Hours || current.closed24Hours) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        className="mt-2 h-9 shrink-0 whitespace-nowrap rounded-lg border border-violet-700 bg-violet-600 px-3 text-xs font-bold text-white shadow-md hover:bg-violet-700 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50"
                        title="Copy Monday timings to all days (saved with this hotspot)"
                        aria-label="All Days — copy Monday timings to all days"
                        disabled={loading || timingSaving}
                        onClick={applyMondayToAllDaysOnAdd}
                      >
                        All Days
                      </Button>
                    )}
                  </div>

                  {/* Action */}
                  <div className="md:col-span-2 flex flex-col items-start gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={addSlot}
                      disabled={!!current.is24Hours || !!current.closed24Hours}
                      className="bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white hover:opacity-90"
                    >
                      Add More
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading || timingSaving || !form.id}
                      onClick={() => { void saveOpeningHoursOnly(day); }}
                    >
                      Save Changes
                    </Button>
                  </div>
                </div>
              );
            })}


                  </fieldset>
        </div>

        {/* ---------------------- Monthly Calendar / Special Date Timings ---------------------- */}
        <div className="bg-white rounded-lg border p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-primary">
              Monthly Calendar / Special Date Timings
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Select a particular date and set custom opening timing or mark it closed for that date.
            </p>
          </div>

          <div className="overflow-hidden rounded-lg border">
            <div className="hidden md:grid grid-cols-12 font-medium text-muted-foreground bg-muted/40 px-4 py-3 text-sm">
              <div className="col-span-3">DATE</div>
              <div className="col-span-2">STATUS</div>
              <div className="col-span-3">TIMING</div>
              <div className="col-span-3">NOTE</div>
              <div className="col-span-1 text-center">ACTION</div>
            </div>

            <div className="divide-y">
              {specialOpeningDates.length > 0 ? (
                specialOpeningDates.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 px-4 py-4 items-center"
                  >
                    <div className="md:col-span-3 flex items-center gap-3">
                      <div className="h-8 w-8 rounded-md bg-muted flex items-center justify-center text-muted-foreground">
                        📅
                      </div>
                      <span className="font-semibold text-sm">
                        {formatSpecialDateForDisplay(item.date)}
                      </span>
                    </div>

                    <div className="md:col-span-2">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          item.isClosed
                            ? "bg-red-50 text-red-600"
                            : "bg-green-50 text-green-600"
                        }`}
                      >
                        {item.isClosed ? "Closed" : "Open"}
                      </span>
                    </div>

                    <div className="md:col-span-3 text-sm text-muted-foreground">
                      {item.isClosed ? "Full day closed" : `${item.start} TO ${item.end}`}
                    </div>

                    <div className="md:col-span-3 text-sm text-muted-foreground">
                      {item.note || "-"}
                    </div>

                    <div className="md:col-span-1 flex md:justify-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteSpecialDate(item.id)}
                        className="text-muted-foreground hover:text-red-500"
                        title="Delete special date"
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No special date timings added yet.
                </div>
              )}
            </div>
          </div>

          {!showSpecialDateForm && (
            <Button
              type="button"
              onClick={() => setShowSpecialDateForm(true)}
              className="bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white hover:opacity-90"
            >
              + Add Special Date
            </Button>
          )}

          {showSpecialDateForm && (
            <div className="rounded-lg border bg-white p-5 space-y-4">
            {specialDateForm.date && (
  <div className="flex items-center gap-3 text-sm">
    <span className="font-semibold">
      {specialDateForm.endDate &&
      specialDateForm.endDate !== specialDateForm.date
        ? `${formatSpecialDateForDisplay(
            specialDateForm.date
          )} - ${formatSpecialDateForDisplay(specialDateForm.endDate)}`
        : formatSpecialDateForDisplay(specialDateForm.date)}
    </span>
    <span className="rounded bg-muted px-2 py-1 text-[10px] font-semibold uppercase">
      Date Override
    </span>
  </div>
)}

              <div>
                <h3 className="text-base font-semibold">Add Special Date Timing</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  This date-wise timing will override normal weekly opening hours.
                </p>
              </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
 
<div>
  <Label htmlFor="special-from-date">
    From Date
  </Label>

  <div className="relative">
    <Input
      type="text"
      value={
        specialDateForm.date
          ? specialDateForm.date.split("-").reverse().join("/")
          : ""
      }
      placeholder="DD/MM/YYYY"
      readOnly
      className="pointer-events-none pr-10"
      aria-label="From Date in DD/MM/YYYY format"
    />

    <Input
      id="special-from-date"
      type="date"
      value={specialDateForm.date}
      onClick={(e) => {
        const input = e.currentTarget as HTMLInputElement & {
          showPicker?: () => void;
        };

        input.showPicker?.();
      }}
      onChange={(e) => {
        const nextDate = e.target.value;

        setSpecialDateForm((prev) => ({
          ...prev,
          date: nextDate,
          endDate:
            !prev.endDate || prev.endDate < nextDate
              ? nextDate
              : prev.endDate,
        }));
      }}
      className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
      aria-label="Select from date"
    />
  </div>
</div>

<div>
  <Label htmlFor="special-end-date">
    End Date
  </Label>

  <div className="relative">
    <Input
      type="text"
      value={
        specialDateForm.endDate
          ? specialDateForm.endDate.split("-").reverse().join("/")
          : ""
      }
      placeholder="DD/MM/YYYY"
      readOnly
      className="pointer-events-none pr-10"
      aria-label="End Date in DD/MM/YYYY format"
    />

    <Input
      id="special-end-date"
      type="date"
      min={specialDateForm.date || undefined}
      value={specialDateForm.endDate}
      onClick={(e) => {
        const input = e.currentTarget as HTMLInputElement & {
          showPicker?: () => void;
        };

        input.showPicker?.();
      }}
      onChange={(e) =>
        setSpecialDateForm((prev) => ({
          ...prev,
          endDate: e.target.value,
        }))
      }
      className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
      aria-label="Select end date"
    />
  </div>
</div>

  <div className="flex items-end gap-3">
    <Switch
      checked={specialDateForm.isClosed}
      onCheckedChange={(checked) =>
        setSpecialDateForm((prev) => ({
          ...prev,
          isClosed: checked,
          start: checked ? "" : prev.start,
          end: checked ? "" : prev.end,
        }))
      }
    />
    <span className="pb-2 text-sm font-medium">Closed Full Day</span>
  </div>

  <div>
    <Label>Start Time</Label>
    <TimePickerField
      value={specialDateForm.start}
      onChange={(value) =>
        setSpecialDateForm((prev) => ({
          ...prev,
          start: value,
        }))
      }
      disabled={specialDateForm.isClosed}
    />
  </div>

  <div>
    <Label>End Time</Label>
    <TimePickerField
      value={specialDateForm.end}
      onChange={(value) =>
        setSpecialDateForm((prev) => ({
          ...prev,
          end: value,
        }))
      }
      disabled={specialDateForm.isClosed}
    />
  </div>
</div>

              <div>
                <Label htmlFor="special-date-note">Reason / Note</Label>
                <Textarea
                  id="special-date-note"
                  value={specialDateForm.note}
                  onChange={(e) =>
                    setSpecialDateForm((prev) => ({
                      ...prev,
                      note: e.target.value,
                    }))
                  }
                  placeholder="Example: Special temple timing, festival closure, maintenance..."
                  rows={3}
                />
              </div>

              <div className="flex gap-3">
                <Button
                  type="button"
                  onClick={handleSaveSpecialDate}
                  className="bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white hover:opacity-90"
                >
                  Save
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCancelSpecialDate}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {ai?.applied && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                checked={ai.priorityConfirmed} onChange={e => ai.confirmPriority(e.target.checked)} />
              <span>I’ve reviewed the priority and hours. Verify entry fees and parking charges separately.</span>
            </label>
          )}
          {!optionsReady && (
            <span role="status" className="text-sm text-muted-foreground">
              Waiting for hotspot options. Refresh if loading fails.
            </span>
          )}
          <Button type="submit" disabled={!optionsReady || loading || timingSaving || (isEdit && context.editReady === false) || (ai && !ai.priorityConfirmed)}>
            {isEdit ? "Update" : "Save"}
          </Button>
        </div>


      </form>
      {isEdit && context.editReady && Number(form.id) > 0 && <WholeTripSettings hotspotId={Number(form.id)} />}
      <Dialog open={!!galleryPreview} onOpenChange={open => { if (!open) setGalleryPreview(undefined); }}>
        {galleryPreview && (
          <DialogContent className="sm:max-w-3xl" aria-describedby={undefined}>
            <DialogHeader><DialogTitle>Hotspot photo</DialogTitle></DialogHeader>
            <figure className="space-y-2">
              <img src={galleryPreview} alt={`${form.name} gallery photo`} className="max-h-[65vh] w-full rounded-md object-contain" />
              <HotspotGalleryCaption imageUrl={galleryPreview} />
            </figure>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
};

