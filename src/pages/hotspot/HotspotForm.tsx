/* eslint-disable @typescript-eslint/no-explicit-any */
// FILE: src/pages/hotspots/HotspotForm.tsx

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import type { HotspotAnchor } from "@/pages/itinerary-details/itinerary-details.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { hotspotService, HotspotFormData } from "@/services/hotspotService";
import { toast } from "sonner";

/* -------------------------------------------------------------------------- */
/*                             Time-picker helpers                             */
/* -------------------------------------------------------------------------- */


type OpeningSlot = { start: string; end: string }; // "hh:mm AM" (12-hr)
type OpeningDay = {
  is24Hours?: boolean;
  closed24Hours?: boolean;
  timeSlots: OpeningSlot[];
};

type SpecialOpeningDate = {
  id: number;
  date: string;
  isClosed: boolean;
  start: string;
  end: string;
  note: string;
};

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function normalizeDurationHHmm(value: string): string {
  const trimmed = String(value || "").trim();
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  if (!match) return "01:00";
  return `${String(Math.max(0, Math.min(23, Number(match[1])))).padStart(2, "0")}:${String(Math.max(0, Math.min(59, Number(match[2])))).padStart(2, "0")}`;
}



import { HotspotFormView } from "./HotspotFormView";
import { useHotspotAiEnrichment } from "./useHotspotAiEnrichment";
import { prepareHotspotGalleryPhoto, type HotspotGalleryPhoto } from "./hotspotGalleryPhotos";
import { TimePickerField } from "./HotspotTimePickerField";
export default function HotspotForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const isEdit = !!id;
  const hotspotRoleId = getAuthenticatedRoleId();
  const canEditDisclaimer =
    hotspotRoleId === USER_ROLES.ADMIN ||
    isTravelExpertUIAccount();
  const hideAdminAccountsHotspotFields = hotspotRoleId === USER_ROLES.ADMIN || hotspotRoleId === USER_ROLES.OPERATION || hotspotRoleId === USER_ROLES.ACCOUNTS || isTravelExpertUIAccount(); // DVI HOTSPOT SA ACCOUNTS HIDE V2; DVI HOTSPOT TE PARITY V9
  type FitHereReturnContext = {
    returnTo: string;
    planId: number | null;
    routeId: number | null;
    locationId: number | null;
    locationName: string;
    searchQuery: string;
    anchor?: HotspotAnchor | null;
  };
  const candidate = (location.state as { dviFitHereReturn?: FitHereReturnContext } | null)?.dviFitHereReturn;
  const fitHereReturn = !isEdit && isTravelExpertUIAccount() &&
    candidate && typeof candidate.returnTo === "string" &&
    /^\/itinerary-details\/[^/?#]+(?:\?.*)?$/.test(candidate.returnTo) &&
    Number(candidate.planId) > 0 && Number(candidate.routeId) > 0
      ? candidate : null;

  type SmartAddReturnContext = { returnTo: string; planId: number; routeId: number; searchQuery: string };
  const smartAddCandidate = (location.state as { dviSmartAddReturn?: SmartAddReturnContext } | null)?.dviSmartAddReturn;
  const smartAddReturn = !isEdit && smartAddCandidate &&
    /^\/itinerary-details\/[^/?#]+(?:\?.*)?$/.test(smartAddCandidate.returnTo) &&
    Number.isSafeInteger(smartAddCandidate.planId) && smartAddCandidate.planId > 0 &&
    Number.isSafeInteger(smartAddCandidate.routeId) && smartAddCandidate.routeId > 0
      ? smartAddCandidate : null;
  const returnToSmartAdd = (record?: { id: number; name: string }) => {
    if (!smartAddReturn) return;
    navigate(smartAddReturn.returnTo, { state: { dviSmartAddRestore: {
      planId: smartAddReturn.planId, routeId: smartAddReturn.routeId,
      searchQuery: smartAddReturn.searchQuery, createdId: record?.id, hotspotName: record?.name,
    } } });
  };

  const [form, setForm] = useState<Partial<HotspotFormData>>({
    name: "",
    type: null,
    priority: 0,
    description: "",
    disclaimer: canEditDisclaimer ? "" : undefined,
    landmark: "",
    address: "",
    adultCost: 0,
    childCost: 0,
    infantCost: 0,
    foreignAdultCost: 0,
    foreignChildCost: 0,
    foreignInfantCost: 0,
    rating: 0,
    duration: "01:00",
    latitude: "",
    longitude: "",
    videoUrl: "",
    locations: [],
    toLocations: [],
    galleryImages: [],
    parkingCharges: {},
    openingHours: DAYS.reduce(
      (acc, d) => ({ ...acc, [d]: { is24Hours: false, closed24Hours: false, timeSlots: [] } }),
      {} as Record<string, OpeningDay>
    ),
  });

  const editBaseline = useRef<Partial<HotspotFormData> | null>(null);
  const editReady = isEdit && form.id === Number(id) && editBaseline.current?.id === form.id;
  const hotspotAi = useHotspotAiEnrichment({
    enabled: (!isEdit || editReady) && [USER_ROLES.ADMIN, USER_ROLES.OPERATION, USER_ROLES.ACCOUNTS, USER_ROLES.STAFF, USER_ROLES.TRAVEL_EXPERT]
      .some(role => role === hotspotRoleId),
    form, setForm, canEditDisclaimer, fitHereCity: fitHereReturn?.locationName, routeKey: location.key,
    editId: isEdit ? Number(id) : undefined,
  });

  useEffect(() => {
    if (!fitHereReturn && !smartAddReturn) return;
    const searched = String((fitHereReturn ?? smartAddReturn)?.searchQuery ?? "").trim();
    if (searched) setForm((previous) => ({ ...previous, name: searched }));
  }, [location.key, isEdit]);

  const [options, setOptions] = useState<{
    types: string[];
    locations: string[];
    vehicleTypes: Array<{ id: number; name: string }>;
  }>({ types: [], locations: [], vehicleTypes: [] });

  const [loading, setLoading] = useState(false);
  const [optionsReadyKey, setOptionsReadyKey] = useState<string | null>(null);
  const optionsReady = optionsReadyKey === location.key;
  // Persist after a successful master save: a subsequent upload failure must not
  // create a duplicate hotspot when the user clicks Save again.
  const savedHotspotIdRef = useRef<number | null>(null);
  const uploadedGalleryFilesRef = useRef(new Set<File | HotspotGalleryPhoto>());
  const [timingSaving, setTimingSaving] = useState(false);
  const timingSaveLock = useRef(false);
  const [locationInput, setLocationInput] = useState("");
const [locationOpen, setLocationOpen] = useState(false);

const [toLocationInput, setToLocationInput] = useState("");
const [toLocationOpen, setToLocationOpen] = useState(false);
const [pendingGalleryFiles, setPendingGalleryFiles] = useState<File[]>([]);
const [queuedPhotos, setQueuedPhotos] = useState<HotspotGalleryPhoto[]>([]);
const galleryInputRef = useRef<HTMLInputElement | null>(null);

const [specialOpeningDates, setSpecialOpeningDates] = useState<SpecialOpeningDate[]>([]);
const [showSpecialDateForm, setShowSpecialDateForm] = useState(false);
const [specialDateForm, setSpecialDateForm] = useState({
  date: "",
  endDate: "",
  isClosed: false,
  start: "",
  end: "",
  note: "",
});

const specialOpeningDatesStorageKey = `hotspot_special_opening_dates_${id || "new"}`;

useEffect(() => {
  const savedSpecialDates = localStorage.getItem(specialOpeningDatesStorageKey);

  if (!savedSpecialDates) {
    return;
  }

  try {
    const parsedSpecialDates = JSON.parse(savedSpecialDates);

    if (Array.isArray(parsedSpecialDates)) {
      setSpecialOpeningDates(parsedSpecialDates);
    }
  } catch {
    setSpecialOpeningDates([]);
  }
}, [specialOpeningDatesStorageKey]);

useEffect(() => {
  localStorage.setItem(specialOpeningDatesStorageKey, JSON.stringify(specialOpeningDates));
}, [specialOpeningDates, specialOpeningDatesStorageKey]);

useEffect(() => {
    const controller = new AbortController();
    setOptionsReadyKey(null);
    void loadOptions(controller.signal);
    return () => controller.abort();
  }, [id, location.key]);

  useEffect(() => {
    savedHotspotIdRef.current = null;
    uploadedGalleryFilesRef.current.clear();
    setQueuedPhotos([]);
  }, [id, location.key]);


  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    editBaseline.current = null;
    void loadEdit(id, controller.signal);
    return () => controller.abort();
  }, [id, isEdit]);

  async function loadOptions(signal: AbortSignal) {
    try {
      const j = await hotspotService.getFormOptions(signal);
      if (signal.aborted) return;
      setOptionsReadyKey(location.key);
      setOptions({
        types: j.hotspotTypes || [],
        locations: j.locations || [],
        vehicleTypes: j.vehicleTypes || [],
      });
    } catch {
      if (!signal.aborted) toast.error("Failed to load options. Refresh to retry.");
    }
  }

  async function loadEdit(hotspotId: string, signal: AbortSignal) {
    try {
      setLoading(true);
      const j = await hotspotService.getHotspotForm(hotspotId, signal, false);
      if (signal.aborted) return;
      const p = j.payload;


      const initial: Partial<HotspotFormData> = {
        id: p.id,
        name: p.hotspot_name,
        type: p.hotspot_type,
        priority: p.hotspot_priority ?? 0,
        description: p.hotspot_description ?? "",
        disclaimer: canEditDisclaimer ? p.hotspot_disclaimer ?? "" : undefined,
        landmark: p.hotspot_landmark ?? "",
        address: p.hotspot_address ?? "",
        adultCost: Number(p.hotspot_adult_entry_cost ?? 0),
        childCost: Number(p.hotspot_child_entry_cost ?? 0),
        infantCost: Number(p.hotspot_infant_entry_cost ?? 0),
        foreignAdultCost: Number(p.hotspot_foreign_adult_entry_cost ?? 0),
        foreignChildCost: Number(p.hotspot_foreign_child_entry_cost ?? 0),
        foreignInfantCost: Number(p.hotspot_foreign_infant_entry_cost ?? 0),
        rating: Number(p.hotspot_rating ?? 0),
        duration: normalizeDurationHHmm(p.hotspot_duration ?? "01:00"),
        latitude: p.hotspot_latitude ?? "",
        longitude: p.hotspot_longitude ?? "",
        videoUrl: p.hotspot_video_url ?? "",
        locations: p.hotspot_location_list ?? [],
        toLocations: p.hotspot_to_location_list ?? [],
        galleryImages: (p.gallery || []).map(
          (g) => `${hotspotService.fileBase()}/uploads/hotspot_gallery/${g.name}`
        ),
        parkingCharges: Object.fromEntries(
          (p.parkingCharges || []).map((pc) => [String(pc.vehicleTypeId), Number(pc.charge)])
        ),
        openingHours: Object.fromEntries(
          Object.entries(p.operatingHours || {}).map(([k, v]: any) => [
            k,
            {
              is24Hours: !!v.open24hrs,
              closed24Hours: !!v.closed24hrs,
              timeSlots: (v.slots || []).map((s: any) => ({ start: s.start, end: s.end })),
            } as OpeningDay,
          ])
        ),
      };
      editBaseline.current = initial;
      setForm(initial);
      setPendingGalleryFiles([]);
    } catch {
      if (!signal.aborted) toast.error("Failed to load hotspot");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  async function onUploadFiles(files: FileList | null) {
    if (!files || !files.length) return;
    if (!form.id) {
      const selected = Array.from(files);
      setPendingGalleryFiles((prev) => [...prev, ...selected]);
      setForm((prev) => ({
        ...prev,
        galleryImages: [
          ...(prev.galleryImages || []),
          ...selected.map((f) => URL.createObjectURL(f)),
        ],
      }));
      toast.message("Images queued. They will upload after hotspot is saved.");
      return;
    }
    try {
      const uploads = await Promise.all(
        Array.from(files).map((f) => hotspotService.uploadGallery(form.id!, f))
      );
      setForm((prev) => ({
        ...prev,
        galleryImages: [
          ...(prev.galleryImages || []),
          // support both { url } and { name } shapes
          ...uploads.map((u: any) =>
            u?.url
              ? u.url
              : `${hotspotService.fileBase()}/uploads/hotspot_gallery/${u.name}`
          ),
        ],
      }));
    } catch {
      toast.error("Failed to upload images");
    }
  }

  function onQueuePhotos(photos: HotspotGalleryPhoto[]) {
    setQueuedPhotos(previous => [...previous, ...photos.filter(photo => !previous.some(item => item.id === photo.id))]);
  }

  function onRemoveQueuedPhoto(photo: HotspotGalleryPhoto) {
    if (!uploadedGalleryFilesRef.current.has(photo)) {
      setQueuedPhotos(previous => previous.filter(item => item !== photo));
    }
  }


  async function saveOpeningHoursOnly(day: string, allDays = false) {
    if (loading || timingSaveLock.current) return;

    const hotspotId = Number(form.id ?? id);
    if (!Number.isSafeInteger(hotspotId) || hotspotId <= 0) {
      toast.error("Save the new hotspot first, then save its opening hours.");
      return;
    }

    const selected = form.openingHours?.[day] as OpeningDay | undefined;
    if (!selected) {
      toast.error("Enter opening hours for " + day);
      return;
    }

    if (!selected.is24Hours && !selected.closed24Hours &&
        (!selected.timeSlots?.length ||
         selected.timeSlots.some(slot => !slot.start?.trim() || !slot.end?.trim()))) {
      toast.error("Complete every opening and closing time for " + day);
      return;
    }

    const targets = allDays ? DAYS : [day];
    const openingHours = Object.fromEntries(targets.map(target => [
      target,
      {
        is24Hours: !!selected.is24Hours,
        closed24Hours: !!selected.closed24Hours,
        timeSlots: selected.is24Hours || selected.closed24Hours
          ? []
          : (selected.timeSlots ?? []).map(slot => ({
              start: slot.start,
              end: slot.end,
            })),
      },
    ]));

    timingSaveLock.current = true;
    setTimingSaving(true);
    try {
      const saved = await hotspotService.saveOpeningHoursOnly(hotspotId, openingHours);
      if (!saved.ok || !saved.openingHours) {
        throw new Error("Unexpected timing save response");
      }

      if (editBaseline.current?.id === hotspotId) {
        editBaseline.current = {
          ...editBaseline.current,
          openingHours: { ...editBaseline.current.openingHours, ...saved.openingHours },
        };
      }
      setForm(prev => ({
        ...prev,
        openingHours: {
          ...prev.openingHours,
          ...saved.openingHours,
        },
      }));

      toast.success(allDays
        ? "Monday's hours saved for all seven days"
        : day.charAt(0).toUpperCase() + day.slice(1) + " hours saved");
    } catch (error) {
      toast.error(error instanceof Error
        ? error.message
        : "Could not save opening hours. Please retry.");
    } finally {
      timingSaveLock.current = false;
      setTimingSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!optionsReady) {
      toast.error("Please wait for hotspot options to load.");
      return;
    }
    if (loading || timingSaveLock.current) return;
    if (!isEdit && !hotspotAi.priorityConfirmed) {
      toast.error("Review and confirm the hotspot priority before saving.");
      return;
    }
    const baseline = editBaseline.current;
    if (isEdit && (!editReady || !baseline)) {
      toast.error("Hotspot details did not load completely. Refresh before updating.");
      return;
    }

    if (!isEdit && !form.locations?.length) {
      toast.error("Hotspot Location is required");
      return;
    }
    try {
      setLoading(true);

      let hotspotIdForUpload = savedHotspotIdRef.current;
      if (hotspotIdForUpload === null) {
        const saved = isEdit && baseline
          ? await hotspotService.saveHotspotEdits(form, baseline)
          : await hotspotService.saveHotspot(hideAdminAccountsHotspotFields ? { ...form, parkingCharges: {} } : form);
        const newId = Number(form.id ?? saved?.id);
        if (!Number.isSafeInteger(newId) || newId <= 0) {
          throw new Error("Hotspot save did not return a valid ID; check the hotspot list before retrying.");
        }
        savedHotspotIdRef.current = newId;
        hotspotIdForUpload = newId;
      }

      // Upload one by one and remember successes, so a retry cannot duplicate
      // either the hotspot master row or already uploaded gallery files.
      for (const item of [...pendingGalleryFiles, ...queuedPhotos]) {
        if (uploadedGalleryFilesRef.current.has(item)) continue;
        try {
          if (item instanceof File) {
            await hotspotService.uploadGallery(hotspotIdForUpload, item);
          } else {
            const { title, creator, sourceUrl, license, licenseUrl } = item;
            await hotspotService.uploadGallery(hotspotIdForUpload, await prepareHotspotGalleryPhoto(item), {
              title, photographer: creator, sourceUrl, license, licenseUrl,
            });
          }
          uploadedGalleryFilesRef.current.add(item);
        } catch (error) {
          toast.error(`Hotspot saved, but a gallery photo failed. Click ${isEdit ? "Update" : "Save"} again to retry the remaining images.`);
          console.warn("Hotspot gallery upload failed after master save", error);
          return;
        }
      }

      toast.success("Hotspot saved successfully");
      if (fitHereReturn) {
        returnToFitHere({ id: hotspotIdForUpload, name: String(form.name || "").trim() });
      } else if (smartAddReturn) {
        returnToSmartAdd({ id: hotspotIdForUpload, name: String(form.name || "").trim() });
      } else {
        navigate("/hotspots", {
          state: {
            prefillSearch: String(form.name || "").trim(),
            createdId: hotspotIdForUpload,
          },
        });
      }
    } catch (error) {
      toast.error((isEdit || isTravelExpertUIAccount()) && error instanceof Error
        ? error.message
        : "Failed to save hotspot");
    } finally {
      setLoading(false);
    }
  }

  function returnToFitHere(record: { id: number; name: string }) {
    if (!fitHereReturn) return;
    navigate(fitHereReturn.returnTo, {
      state: { dviFitHereRestore: { ...fitHereReturn, hotspotName: record.name, createdId: record.id } },
    });
  }

  const vehNamesById = useMemo(
    () => Object.fromEntries(options.vehicleTypes.map((v) => [String(v.id), v.name])),
    [options]
  );

  const locationOptionsFiltered = useMemo(() => {
  const selected = new Set((form.locations || []).map((x) => x.toLowerCase()));
  const query = locationInput.trim().toLowerCase();
  return options.locations
    .filter((loc) => !selected.has(loc.toLowerCase()))
    .filter((loc) => (!query ? true : loc.toLowerCase().includes(query)))
    .slice(0, 12);
}, [options.locations, form.locations, locationInput]);

const toLocationOptionsFiltered = useMemo(() => {
  const selected = new Set((form.toLocations || []).map((x) => x.toLowerCase()));
  const query = toLocationInput.trim().toLowerCase();
  return options.locations
    .filter((loc) => !selected.has(loc.toLowerCase()))
    .filter((loc) => (!query ? true : loc.toLowerCase().includes(query)))
    .slice(0, 12);
}, [options.locations, form.toLocations, toLocationInput]);

function addLocation(raw: string) {
  const v = raw.trim();
  if (!v) return;
  setForm((prev) => {
    const next = prev.locations || [];
    if (next.some((x) => x.toLowerCase() === v.toLowerCase())) {
      return prev;
    }
    return { ...prev, locations: [...next, v] };
  });
  setLocationInput("");
  setLocationOpen(false);
}

function removeLocation(v: string) {
  setForm((prev) => ({
    ...prev,
    locations: (prev.locations || []).filter((x) => x !== v),
  }));
}

function addToLocation(raw: string) {
  const v = raw.trim();
  if (!v) return;
  setForm((prev) => {
    const next = prev.toLocations || [];
    if (next.some((x) => x.toLowerCase() === v.toLowerCase())) {
      return prev;
    }
    return { ...prev, toLocations: [...next, v] };
  });
  setToLocationInput("");
  setToLocationOpen(false);
}

function removeToLocation(v: string) {
  setForm((prev) => ({
    ...prev,
    toLocations: (prev.toLocations || []).filter((x) => x !== v),
  }));
}

function formatSpecialDateForDisplay(value: string) {
  if (!value) return "";

  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;

  const date = new Date(Number(year), Number(month) - 1, Number(day));

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function handleSaveSpecialDate() {
  const fromDate = specialDateForm.date.trim();
  const endDate = specialDateForm.endDate.trim();

  if (!fromDate) {
    toast.error("Please select from date");
    return;
  }

  if (!endDate) {
    toast.error("Please select end date");
    return;
  }

  if (endDate < fromDate) {
    toast.error("End date cannot be earlier than from date");
    return;
  }

  if (!specialDateForm.isClosed && (!specialDateForm.start || !specialDateForm.end)) {
    toast.error("Please select start and end time");
    return;
  }

  const selectedDates: string[] = [];
  const currentDate = new Date(`${fromDate}T00:00:00Z`);
  const lastDate = new Date(`${endDate}T00:00:00Z`);

  while (currentDate.getTime() <= lastDate.getTime()) {
    selectedDates.push(currentDate.toISOString().slice(0, 10));
    currentDate.setUTCDate(currentDate.getUTCDate() + 1);
  }

  const duplicateDate = selectedDates.find((date) =>
    specialOpeningDates.some((item) => item.date === date)
  );

  if (duplicateDate) {
    toast.error(
      `Special timing already added for ${formatSpecialDateForDisplay(duplicateDate)}`
    );
    return;
  }

  const createdAt = Date.now();

  setSpecialOpeningDates((prev) => [
    ...prev,
    ...selectedDates.map((date, index) => ({
      id: createdAt + index,
      date,
      isClosed: specialDateForm.isClosed,
      start: specialDateForm.isClosed ? "" : specialDateForm.start,
      end: specialDateForm.isClosed ? "" : specialDateForm.end,
      note: specialDateForm.note.trim(),
    })),
  ]);

  setSpecialDateForm({
    date: "",
    endDate: "",
    isClosed: false,
    start: "",
    end: "",
    note: "",
  });

  setShowSpecialDateForm(false);
  toast.success("Special date timings added successfully");
}

function handleCancelSpecialDate() {
  setSpecialDateForm({
    date: "",
    endDate: "",
    isClosed: false,
    start: "",
    end: "",
    note: "",
  });

  setShowSpecialDateForm(false);
}

function handleDeleteSpecialDate(id: number) {
  setSpecialOpeningDates((prev) => prev.filter((item) => item.id !== id));
  toast.success("Special date timing removed successfully");
}



  const hotspotFormViewContext = {
    navigate: fitHereReturn || smartAddReturn
      ? ((to: string, options?: { replace?: boolean; state?: unknown }) => {
          if (to === "/hotspots") {
            if (fitHereReturn) navigate(fitHereReturn.returnTo, {
              replace: true, state: { dviFitHereRestore: fitHereReturn },
            });
            else returnToSmartAdd();
            return;
          }
          navigate(to, options);
        })
      : navigate,
    timingSaving, saveOpeningHoursOnly,
    isEdit, editReady, form, setForm, options, optionsReady, loading, hotspotAi,
    useExistingHotspot: fitHereReturn ? returnToFitHere : smartAddReturn ? returnToSmartAdd : undefined,
    locationInput, setLocationInput, locationOpen, setLocationOpen, toLocationInput,
    setToLocationInput, toLocationOpen, setToLocationOpen, pendingGalleryFiles, galleryInputRef,
    onUploadFiles, queuedPhotos, onQueuePhotos, onRemoveQueuedPhoto,
    isQueuedPhotoUploaded: (photo: HotspotGalleryPhoto) => uploadedGalleryFilesRef.current.has(photo),
    vehNamesById, locationOptionsFiltered, toLocationOptionsFiltered,
    addLocation, removeLocation, addToLocation, removeToLocation, normalizeDurationHHmm,
    DAYS, TimePickerField, specialOpeningDates, formatSpecialDateForDisplay,
    handleDeleteSpecialDate, showSpecialDateForm, setShowSpecialDateForm, specialDateForm,
    setSpecialDateForm, handleSaveSpecialDate, handleCancelSpecialDate, handleSubmit,
    hideAdminAccountsHotspotFields, canEditDisclaimer,
  };
  return <HotspotFormView context={hotspotFormViewContext} />;
}
