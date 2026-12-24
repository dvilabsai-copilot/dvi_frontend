// FILE: src/pages/hotel-form/BasicStep.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { HotelForm } from "./HotelForm";
import { ChipInput } from "./ChipInput";
import type { HotelImage } from "@/services/hotels";
import { resolveUploadUrl } from "@/lib/api";

/* ================== API ctx ================== */
type ApiCtx = {
  apiGet: (p: string) => Promise<any>;
  apiPost: (p: string, b: any) => Promise<any>;
  apiPatch: (p: string, b: any) => Promise<any>;
  apiDelete: (p: string) => Promise<any>;
  apiGetFirst: (ps: string[]) => Promise<any>;
  API_BASE_URL: string;
  token: () => string;
};

/* ===== helpers for value normalization ===== */
const S = (v: any) => (v === null || v === undefined ? "" : String(v)); // to string or ""
const N = (v: any) =>
  v === "" || v === undefined || v === null ? null : Number(v); // to number or null

const findOptionValue = (options: any[], current: string) => {
  const normalized = S(current).trim();
  if (!normalized) return "";

  const exact = options.find((o: any) => S(o?.id ?? o?.value ?? o) === normalized);
  if (exact) return S(exact?.id ?? exact?.value ?? exact);

  const byName = options.find(
    (o: any) => S(o?.name ?? o?.label ?? "").trim().toLowerCase() === normalized.toLowerCase()
  );
  if (byName) return S(byName?.id ?? byName?.value ?? byName);

  return normalized;
};

const asOptions = (value: any): any[] => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.rows)) return value.rows;
  if (Array.isArray(value?.data)) return value.data;
  return [];
};

const makeSavedOption = (
  id: any,
  label: any,
  extra: Record<string, any> = {}
) => {
  const value = S(id).trim();
  if (!value) return null;

  const name = S(label).trim() || value;

  return {
    id: value,
    value,
    name,
    label: name,
    ...extra,
  };
};

const addMissingOption = (options: any[], option: any | null) => {
  if (!option) return options;

  const value = S(option.id ?? option.value ?? option).trim();
  if (!value) return options;

  const exists = options.some(
    (o: any) => S(o?.id ?? o?.value ?? o).trim() === value
  );

  return exists ? options : [option, ...options];
};

const uiErrorMessage = (err: any, fallback: string) => {
  const payload = err?.payload;
  const missing = payload?.errors && typeof payload.errors === "object"
    ? Object.entries(payload.errors)
        .filter(([, required]) => required)
        .map(([key]) => key.replace(/_required$/, "").replace(/^hotel_/, "").replace(/_/g, " "))
    : [];
  if (missing.length) return `Please complete: ${missing.join(", ")}.`;
  const message = payload?.message ?? err?.message;
  if (Array.isArray(message)) return message.join(", ");
  return typeof message === "string" && message.trim() && message !== "Bad Request"
    ? message
    : fallback;
};

export default function BasicStep({
  api,
  isEdit,
  hotelId,
  onNext,
}: {
  api: ApiCtx;
  isEdit: boolean;
  hotelId?: string;
  onNext: (newId: string | number) => void;
}) {
  const qc = useQueryClient();
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [statusKind, setStatusKind] = useState<"success" | "error" | "">("");
  const [editStateOption, setEditStateOption] = useState<any | null>(null);
  const [editCityOption, setEditCityOption] = useState<any | null>(null);
  const [gallery, setGallery] = useState<HotelImage[]>([]);
  const [pendingImages, setPendingImages] = useState<Array<{ file: File; preview: string }>>([]);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryError, setGalleryError] = useState('');
  const pendingImagesRef = useRef(pendingImages);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<HotelForm & { hotel_mobile_arr: string[]; hotel_email_arr: string[] }>({
    defaultValues: {
      hotel_status: 1 as any, // will be string in UI, coerced on submit
      hotel_powerbackup: 0 as any,
      hotel_hotspot_status: 0 as any,
      hotel_mobile_arr: [],
      hotel_email_arr: [],
    } as any,
  });

  const statuses = [
    { id: 1, name: "Active" },
    { id: 0, name: "In-Active" },
  ];

  // helpers for parsing strings from edit payloads
  const splitPhones = (s?: any): string[] =>
    (typeof s === "string" ? s : String(s ?? ""))
      .split(/[,\s/|;]+/)
      .map((x) => x.trim().replace(/[^\d+]/g, ""))
      .filter((x) => x.length >= 7);
  const splitEmails = (s?: any): string[] =>
    (typeof s === "string" ? s : String(s ?? ""))
      .split(/[,\s/|;]+/)
      .map((x) => x.trim())
      .filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));

  // categories
  const { data: categories = [] } = useQuery({
    queryKey: ["hotel-categories"],
    queryFn: () =>
      api
        .apiGetFirst([
          "/api/v1/hotels/categories",
          "/api/v1/hotels/meta/categories",
          "/api/v1/meta/hotels/categories",
          "/api/v1/categories/hotels",
        ])
        .catch(() => []),
  });

  // countries
  const { data: countries = [] } = useQuery({
    queryKey: ["countries"],
    queryFn: () =>
      api
        .apiGetFirst(["/api/v1/meta/countries", "/api/v1/locations/countries", "/api/v1/countries"])
        .catch(() => []),
  });

  const countryId = watch("hotel_country");

  const statesPathList = useMemo(() => {
    const q = `?countryId=${countryId ?? ""}`;
    return [`/api/v1/meta/states${q}`, `/api/v1/locations/states${q}`, `/api/v1/states${q}`];
  }, [countryId]);

  const { data: statesRaw = [] } = useQuery({
    queryKey: ["states", countryId],
    queryFn: () => api.apiGetFirst(statesPathList).catch(() => []),
    enabled: !!countryId,
  });

  const stateId = watch("hotel_state");

  const citiesPathList = useMemo(() => {
    const q = `?stateId=${stateId ?? ""}`;
    return [`/api/v1/meta/cities${q}`, `/api/v1/locations/cities${q}`, `/api/v1/cities${q}`];
  }, [stateId]);

  const { data: citiesRaw = [] } = useQuery({
    queryKey: ["cities", stateId],
    queryFn: () => api.apiGetFirst(citiesPathList).catch(() => []),
    enabled: !!stateId,
  });

  const watchedState = S(watch("hotel_state"));
  const watchedCity = S(watch("hotel_city"));
  const states = useMemo(() => asOptions(statesRaw), [statesRaw]);
  const cities = useMemo(() => asOptions(citiesRaw), [citiesRaw]);

  const stateExistsInOptions = useMemo(() => {
    const current = watchedState.trim();
    if (!current) return false;
    return states.some((s: any) => S(s?.id ?? s?.value ?? s).trim() === current);
  }, [states, watchedState]);

  const { data: stateByIdFallback = null } = useQuery({
    queryKey: ["state-by-id", watchedState],
    queryFn: () =>
      api
        .apiGetFirst([
          `/api/v1/meta/states/${watchedState}`,
          `/api/v1/hotels/meta/states/${watchedState}`,
        ])
        .catch(() => null),
    enabled: !!watchedState && !stateExistsInOptions,
  });

  const stateOptions = useMemo(() => {
    let base = [...states];
    const fallbackId = S(
      (stateByIdFallback as any)?.id ?? (stateByIdFallback as any)?.value ?? ""
    ).trim();
    if (fallbackId && !base.some((s: any) => S(s?.id ?? s?.value ?? s).trim() === fallbackId)) {
      base = [stateByIdFallback, ...base];
    }
    return addMissingOption(base, editStateOption);
  }, [stateByIdFallback, states, editStateOption]);

  const cityExistsInOptions = useMemo(() => {
    const current = watchedCity.trim();
    if (!current) return false;
    return cities.some((c: any) => S(c?.id ?? c?.value ?? c).trim() === current);
  }, [cities, watchedCity]);

  const { data: cityByIdFallback = null } = useQuery({
    queryKey: ["city-by-id", watchedCity],
    queryFn: () =>
      api
        .apiGetFirst([
          `/api/v1/meta/cities/${watchedCity}`,
          `/api/v1/hotels/meta/cities/${watchedCity}`,
        ])
        .catch(() => null),
    enabled: !!watchedCity && !cityExistsInOptions,
  });

  const cityOptions = useMemo(() => {
    let base = [...cities];
    const fallbackId = S((cityByIdFallback as any)?.id ?? (cityByIdFallback as any)?.value ?? "").trim();
    if (fallbackId && !base.some((c: any) => S(c?.id ?? c?.value ?? c).trim() === fallbackId)) {
      base = [cityByIdFallback, ...base];
    }
    return addMissingOption(base, editCityOption);
  }, [cities, cityByIdFallback, editCityOption]);

  /* ====== FIX: re-apply saved state/city once options load (supports id or label payloads) ====== */
  useEffect(() => {
    const current = watchedState.trim();
    if (!current || !stateOptions.length) return;

    const resolved = findOptionValue(stateOptions, current);

    setValue("hotel_state", resolved, { shouldValidate: true, shouldDirty: false });
  }, [stateOptions, watchedState, setValue]);

  useEffect(() => {
    const current = watchedCity.trim();
    if (!current || !cityOptions.length) return;

    const resolved = findOptionValue(cityOptions, current);

    setValue("hotel_city", resolved, { shouldValidate: true, shouldDirty: false });
  }, [cityOptions, watchedCity, setValue]);

  // GST types & percentages
  const { data: gstTypes = [] } = useQuery({
    queryKey: ["gstTypes"],
    queryFn: () =>
      api
        .apiGetFirst(["/api/v1/hotels/meta/gst/types", "/api/v1/meta/gst/types"])
        .catch(() => [
          { id: 1, name: "Included" },
          { id: 2, name: "Excluded" },
        ]),
  });

  const { data: gstPercents = [] } = useQuery({
    queryKey: ["gstPercentages"],
    queryFn: () =>
      api
        .apiGetFirst([
          "/api/v1/hotels/meta/gst/percentages",
          "/api/v1/meta/gst/percentages",
        ])
        .catch(() => [
          { id: 0, name: "0%" },
          { id: 5, name: "5%" },
          { id: 12, name: "12%" },
          { id: 18, name: "18%" },
        ]),
  });

  const gstPercentOptions = useMemo(() => {
    const fallback = [5, 18, 12, 0];
    const raw: number[] = (gstPercents as any[])
      .map((g: any) => {
        const n =
          typeof g === "number"
            ? g
            : Number(g?.value ?? g?.id ?? String(g?.name ?? "").replace("%", ""));
        return Number.isFinite(n) ? n : NaN;
      })
      .filter((n) => Number.isFinite(n)) as number[];

    const preferred = fallback.filter((v) => raw.includes(v));
    const extras = raw.filter((v) => !preferred.includes(v));
    const final = Array.from(new Set([...preferred, ...extras]));
    return final.map((v) => ({
      value: String(v), // STRING to match form value
      label: `${v} % GST - %${v}`,
    }));
  }, [gstPercents]);

  /* EDIT defaults */
  useEffect(() => {
    if (!isEdit || !hotelId) return;
    let alive = true;
    api
      .apiGet(`/api/v1/hotels/${hotelId}`)
      .then((row) => {
        if (!alive || !row) return;
        setGallery(Array.isArray(row.images) ? row.images : []);
        const phones = splitPhones(row.hotel_mobile ?? row.hotel_mobile_no ?? row.phone ?? "");
        const emails = splitEmails(row.hotel_email ?? row.hotel_email_id ?? row.email ?? "");
        const countryValue = S(row.hotel_country_id ?? row.hotel_country ?? row.countryId ?? "");
        const stateValue = S(row.hotel_state_id ?? row.hotel_state ?? row.stateId ?? "");
        const cityValue = S(row.hotel_city_id ?? row.hotel_city ?? row.cityId ?? "");

        setEditStateOption(
          makeSavedOption(
            stateValue,
            row.hotel_state_name ?? row.stateName ?? row.state_name ?? stateValue,
            { country_id: countryValue }
          )
        );

        setEditCityOption(
          makeSavedOption(
            cityValue,
            row.hotel_city_name ?? row.cityName ?? row.city_name ?? cityValue,
            { state_id: stateValue }
          )
        );

        reset({
          hotel_name: row.hotel_name ?? row.name ?? "",
          hotel_place: row.hotel_place ?? row.place ?? "",
          axisrooms_property_id: row.axisrooms_property_id ?? "",
          // force strings for selects
          hotel_status:
            row.status !== undefined
              ? (S(Number(row.status)) as any)
              : row.hotel_status !== undefined
              ? (S(Number(row.hotel_status)) as any)
              : ("1" as any),

          // keep original string fields too, but chip UI reads arrays:
          hotel_mobile_no: row.hotel_mobile ?? row.hotel_mobile_no ?? row.phone ?? "",
          hotel_email_id: row.hotel_email ?? row.hotel_email_id ?? row.email ?? "",
          hotel_mobile_arr: phones,
          hotel_email_arr: emails,

          hotel_category: S(row.hotel_category ?? row.categoryId ?? ""),
          hotel_cancel_policy: row.hotel_cancel_policy ?? "",
          hotel_cancel_policy_percentage: S(row.hotel_cancel_policy_percentage ?? ""),
          hotel_powerbackup:
            (S(
              row.hotel_power_backup !== undefined
                ? Number(row.hotel_power_backup)
                : row.hotel_powerbackup !== undefined
                ? Number(row.hotel_powerbackup)
                : row.powerBackup
                ? 1
                : 0
            ) as any),
          hotel_country: countryValue,
          hotel_state: stateValue,
          hotel_city: cityValue,
          hotel_postal_code: row.hotel_pincode ?? row.hotel_postal_code ?? row.pinCode ?? "",
          hotel_code: row.hotel_code ?? row.code ?? "",
          resavenue_hotel_code: row.resavenue_hotel_code ?? "",
          hotel_margin: S(row.hotel_margin ?? ""),
          hotel_margin_gst_type: S(row.hotel_margin_gst_type ?? ""),
          hotel_margin_gst_percentage: S(row.hotel_margin_gst_percentage ?? ""),
          hotel_latitude:
            row.hotel_latitude !== undefined
              ? S(row.hotel_latitude ?? "")
              : row.latitude !== undefined
              ? S(row.latitude ?? "")
              : "",
          hotel_longitude:
            row.hotel_longitude !== undefined
              ? S(row.hotel_longitude ?? "")
              : row.longitude !== undefined
              ? S(row.longitude ?? "")
              : "",
          hotel_hotspot_status: (S(
            row.hotel_hotspot_status !== undefined ? Number(row.hotel_hotspot_status) : row.hotSpot ? 1 : 0
          ) as any),
          hotel_address: row.hotel_address ?? row.addressLine1 ?? "",
        } as any);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isEdit, hotelId, api, reset]);

  useEffect(() => {
    pendingImagesRef.current = pendingImages;
  }, [pendingImages]);

  useEffect(() => () => {
    pendingImagesRef.current.forEach(({ preview }) => URL.revokeObjectURL(preview));
  }, []);

  const addPendingImages = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    const allowed = selected.filter((file) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 10 * 1024 * 1024,
    );
    if (allowed.length !== selected.length) {
      setGalleryError('Only JPEG, PNG, or WebP images up to 10 MB are allowed.');
    } else {
      setGalleryError('');
    }
    setPendingImages((current) => [
      ...current,
      ...allowed.map((file) => ({ file, preview: URL.createObjectURL(file) })),
    ].slice(0, 12));
    event.target.value = '';
  };

  const uploadPendingImages = async (id: string) => {
    if (pendingImages.length === 0) return;
    setGalleryUploading(true);
    setGalleryError('');
    try {
      const form = new FormData();
      pendingImages.forEach(({ file }) => form.append('images', file));
      const uploaded = await api.apiPost(`/api/v1/hotels/${id}/gallery`, form);
      setGallery((current) => [...current, ...(Array.isArray(uploaded) ? uploaded : [])]);
      pendingImages.forEach(({ preview }) => URL.revokeObjectURL(preview));
      setPendingImages([]);
    } catch (error: any) {
      setGalleryError(error?.message || 'Image upload failed. The hotel was saved; retry the upload.');
      throw error;
    } finally {
      setGalleryUploading(false);
    }
  };

  const makePrimary = async (image: HotelImage) => {
    if (!hotelId || image.isPrimary) return;
    try {
      const updated = await api.apiPatch(`/api/v1/hotels/${hotelId}/gallery/${image.id}/primary`, {});
      if (Array.isArray(updated)) setGallery(updated);
    } catch (error: any) {
      setGalleryError(error?.message || 'Unable to set the primary image.');
    }
  };

  const removeGalleryImage = async (image: HotelImage) => {
    if (!hotelId) return;
    try {
      const updated = await api.apiDelete(`/api/v1/hotels/${hotelId}/gallery/${image.id}`);
      if (Array.isArray(updated)) setGallery(updated);
    } catch (error: any) {
      setGalleryError(error?.message || 'Unable to remove the image.');
    }
  };

    /* Auto-generate hotel code when city changes (only for new hotels) */
  const cityWatch = watch("hotel_city");
  useEffect(() => {
    // Only auto-generate for create mode, and when a city is selected
    if (!cityWatch || isEdit) return;

    let cancelled = false;

    (async () => {
      // IMPORTANT: api.apiGet already prefixes /api/v1 via your global API_BASE_URL,
      // so do NOT put /api/v1 here.
      const tryPaths = [
        `/hotels/code?cityId=${cityWatch}`,
        `/hotels/generate-code?cityId=${cityWatch}`,
        `/hotels/code?city_id=${cityWatch}`,
      ];

      for (const p of tryPaths) {
        try {
          const res = await api.apiGet(p);
          if (cancelled || !res) continue;

          // Support different backend shapes: {code}, {data:{code}}, {hotel_code}, etc.
          const code =
            res?.code ??
            res?.data?.code ??
            res?.hotel_code ??
            res?.data?.hotel_code ??
            "";

          if (code) {
            setValue("hotel_code", code, {
              shouldDirty: true,
              shouldValidate: true,
            });
            break;
          }
        } catch {
          // ignore and try next path
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cityWatch, api, setValue, isEdit]);

  // Join chip arrays to strings for backend compatibility
  const normalizePayload = (
    data: HotelForm & { hotel_mobile_arr?: string[]; hotel_email_arr?: string[] }
  ) => {
    const mobileJoined =
      (data as any).hotel_mobile_arr?.filter(Boolean).join(",") ||
      (data as any).hotel_mobile_no ||
      "";
    const emailJoined =
      (data as any).hotel_email_arr?.filter(Boolean).join(",") ||
      (data as any).hotel_email_id ||
      "";
    const hotelStatus = N((data as any).hotel_status);
    const powerBackup = N((data as any).hotel_powerbackup);
    const hotspotStatus = N((data as any).hotel_hotspot_status);

    return {
      ...data,
      status: hotelStatus,
      hotel_status: hotelStatus,
      hotel_powerbackup: powerBackup,
      hotel_power_backup: powerBackup,
      hotel_hotspot_status: hotspotStatus,
      hotel_country: (data as any).hotel_country,
      hotel_state: (data as any).hotel_state,
      hotel_city: (data as any).hotel_city,
      hotel_category: N((data as any).hotel_category) ?? (data as any).hotel_category,
      hotel_cancel_policy: String((data as any).hotel_cancel_policy ?? "").trim() || null,
      hotel_cancel_policy_percentage: N((data as any).hotel_cancel_policy_percentage),
      hotel_margin: N((data as any).hotel_margin),
      hotel_margin_gst_type: N((data as any).hotel_margin_gst_type) ?? (data as any).hotel_margin_gst_type,
      hotel_margin_gst_percentage: N((data as any).hotel_margin_gst_percentage),
      hotel_latitude: (data as any).hotel_latitude === "" ? null : (data as any).hotel_latitude,
      hotel_longitude: (data as any).hotel_longitude === "" ? null : (data as any).hotel_longitude,
      hotel_mobile_no: mobileJoined,
      hotel_mobile: mobileJoined,
      hotel_email_id: emailJoined,
      hotel_email: emailJoined,
      hotel_postal_code: (data as any).hotel_postal_code,
      hotel_pincode: (data as any).hotel_postal_code,
      resavenue_hotel_code: String((data as any).resavenue_hotel_code ?? "").trim() || null,
      hotel_address: (data as any).hotel_address,
      hotel_address_1: (data as any).hotel_address,
    };
  };

  const createMut = useMutation({
    mutationFn: (payload: HotelForm & { hotel_mobile_arr?: string[]; hotel_email_arr?: string[] }) =>
      api.apiPost("/api/v1/hotels", normalizePayload(payload)),
    onSuccess: async (res: any) => {
      qc.invalidateQueries();
      setStatusKind("success");
      setStatusMessage("Hotel Basic Details Saved.");
      const newId = res?.hotel_id ?? res?.id ?? res?.data?.hotel_id ?? res?.data?.id;
      try {
        await uploadPendingImages(String(newId));
        onNext(newId);
      } catch {}
    },
    onError: (e: any) => {
      setStatusKind("error");
      setStatusMessage(
        uiErrorMessage(e, "Failed to save basic details. Please try again.")
      );
    },
  });

  const updateMut = useMutation({
    mutationFn: (payload: HotelForm & { hotel_mobile_arr?: string[]; hotel_email_arr?: string[] }) =>
      api.apiPatch(`/api/v1/hotels/${hotelId}`, normalizePayload(payload)),
    onSuccess: async () => {
      qc.invalidateQueries();
      setStatusKind("success");
      setStatusMessage("Hotel Basic Details Updated.");
      try {
        await uploadPendingImages(String(hotelId));
        onNext(String(hotelId));
      } catch {}
    },
    onError: (e: any) => {
      setStatusKind("error");
      setStatusMessage(
        uiErrorMessage(e, "Failed to update basic details. Please try again.")
      );
    },
  });

  const onSubmit = (data: any) => {
    setStatusMessage("");
    setStatusKind("");
    return isEdit ? updateMut.mutate(data) : createMut.mutate(data);
  };
  const isSaving = isSubmitting || galleryUploading || (createMut as any).isPending || (updateMut as any).isPending;

  const handleCountryChange = (nextCountryId: string, onChange: (value: string) => void) => {
    onChange(nextCountryId);

    setValue("hotel_state", "", {
      shouldValidate: true,
      shouldDirty: true,
    });

    setValue("hotel_city", "", {
      shouldValidate: true,
      shouldDirty: true,
    });

    setEditStateOption(null);
    setEditCityOption(null);
  };

  const handleStateChange = (nextStateId: string, onChange: (value: string) => void) => {
    onChange(nextStateId);

    setValue("hotel_city", "", {
      shouldValidate: true,
      shouldDirty: true,
    });

    setEditCityOption(null);
  };

  return (
    <>
      <h3 className="text-pink-600 font-semibold mb-4">
        {isEdit ? "Edit Hotel - Basic Details" : "Basic Details"}
      </h3>

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid grid-cols-12 gap-4">
          {/* Name */}
          <div className="col-span-12 md:col-span-6">
            <label className="block text-sm font-medium">Hotel Name *</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the Hotel Name"
              {...register("hotel_name", { required: true })}
            />
            {errors.hotel_name && <p className="text-red-600 text-xs mt-1">Required</p>}
          </div>

          {/* Place */}
          <div className="col-span-12 md:col-span-3">
            <label className="block text-sm font-medium">Place *</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the hotel place"
              {...register("hotel_place", { required: true })}
            />
          </div>

          {/* Status */}
          <div className="col-span-12 md:col-span-3">
            <label className="block text-sm font-medium">Status *</label>
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              {...register("hotel_status", { required: true })}
            >
              {[
                { id: "1", name: "Active" },
                { id: "0", name: "In-Active" },
              ].map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Mobile (chips) */}
          <div className="col-span-12 md:col-span-6">
            <label className="block text-sm font-medium">Mobile *</label>
            <Controller
              control={control}
              name="hotel_mobile_arr"
              rules={{ validate: (v) => (v?.length ?? 0) > 0 || "At least one mobile is required" }}
              render={({ field }) => (
                <ChipInput
                  value={field.value || []}
                  onChange={field.onChange}
                  placeholder="Type a number and press Enter"
                  type="phone"
                />
              )}
            />
            <input type="hidden" {...register("hotel_mobile_no")} />
            {errors as any && (errors as any).hotel_mobile_arr && (
              <p className="text-red-600 text-xs mt-1">
                {(errors as any).hotel_mobile_arr.message as string}
              </p>
            )}
          </div>

          {/* Email (chips) */}
          <div className="col-span-12 md:col-span-6">
            <label className="block text-sm font-medium">Email *</label>
            <Controller
              control={control}
              name="hotel_email_arr"
              rules={{ validate: (v) => (v?.length ?? 0) > 0 || "At least one email is required" }}
              render={({ field }) => (
                <ChipInput
                  value={field.value || []}
                  onChange={field.onChange}
                  placeholder="Type an email and press Enter"
                  type="email"
                />
              )}
            />
            <input type="hidden" {...register("hotel_email_id")} />
            {errors as any && (errors as any).hotel_email_arr && (
              <p className="text-red-600 text-xs mt-1">
                {(errors as any).hotel_email_arr.message as string}
              </p>
            )}
          </div>

          {/* Category */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Category *</label>
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              {...register("hotel_category", { required: true })}
            >
              <option value="">Choose Category</option>
              {categories.map((c: any) => (
                <option key={S(c.id ?? c.value ?? c)} value={S(c.id ?? c.value ?? c)}>
                  {c.name ?? c.label ?? String(c)}
                </option>
              ))}
            </select>
          </div>

          {/* Power Backup */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Power Backup? *</label>
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              {...register("hotel_powerbackup", { required: true })}
            >
              {[
                { id: "1", name: "Yes" },
                { id: "0", name: "No" },
              ].map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          {/* Country / State / City */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Country *</label>

            <Controller
              name="hotel_country"
              control={control}
              rules={{ required: true }}
              render={({ field }) => (
                <select
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                  value={S(field.value)}
                  onChange={(e) => handleCountryChange(e.target.value, field.onChange)}
                  onBlur={field.onBlur}
                  ref={field.ref}
                >
                  <option value="">Choose Country</option>
                  {(countries as any[]).map((c: any) => {
                    const value = S(c.id ?? c.value ?? c);
                    return (
                      <option key={value} value={value}>
                        {c.name ?? c.label ?? String(c)}
                      </option>
                    );
                  })}
                </select>
              )}
            />
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">State *</label>

            <Controller
              name="hotel_state"
              control={control}
              rules={{ required: true }}
              render={({ field }) => (
                <select
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                  disabled={!countryId}
                  value={S(field.value)}
                  onChange={(e) => handleStateChange(e.target.value, field.onChange)}
                  onBlur={field.onBlur}
                  ref={field.ref}
                >
                  <option value="">Please Choose State</option>
                  {stateOptions.map((s: any) => {
                    const value = S(s.id ?? s.value ?? s);
                    return (
                      <option key={value} value={value}>
                        {s.name ?? s.label ?? String(s)}
                      </option>
                    );
                  })}
                </select>
              )}
            />
          </div>

          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">City *</label>

            <Controller
              name="hotel_city"
              control={control}
              rules={{ required: true }}
              render={({ field }) => (
                <select
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                  disabled={!stateId}
                  value={S(field.value)}
                  onChange={(e) => field.onChange(e.target.value)}
                  onBlur={field.onBlur}
                  ref={field.ref}
                >
                  <option value="">Please Choosen City</option>
                  {cityOptions.map((c: any) => {
                    const value = S(c.id ?? c.value ?? c);
                    return (
                      <option key={value} value={value}>
                        {c.name ?? c.label ?? String(c)}
                      </option>
                    );
                  })}
                </select>
              )}
            />
          </div>

          {/* Pincode */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Pincode *</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              maxLength={7}
              placeholder="Enter the Pincode"
              {...register("hotel_postal_code", { required: true })}
            />
          </div>

          {/* Margin */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Hotel Margin (In Percentage) *</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the Margin"
              {...register("hotel_margin", { required: true })}
            />
          </div>

          {/* Offline cancellation policy */}
          <div className="col-span-12 md:col-span-8">
            <label className="block text-sm font-medium">Offline Cancellation Policy</label>
            <textarea
              rows={3}
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Example: Free cancellation until 2026-10-31; 100% charge from 2026-11-01"
              {...register("hotel_cancel_policy")}
            />
            <p className="mt-1 text-xs text-gray-500">
              Used for offline hotel quotation and confirmation details.
            </p>
          </div>
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Offline Cancellation Percentage</label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="100"
              {...register("hotel_cancel_policy_percentage")}
            />
            <p className="mt-1 text-xs text-gray-500">Optional default charge percentage.</p>
          </div>

          {/* GST Type */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Hotel Margin GST Type *</label>
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              {...register("hotel_margin_gst_type", { required: true })}
            >
              {(gstTypes as any[]).map((g: any) => (
                <option key={S(g.id ?? g.value ?? g)} value={S(g.id ?? g.value ?? g)}>
                  {g.name ?? g.label ?? String(g)}
                </option>
              ))}
            </select>
          </div>

          {/* GST % */}
          <div className="col-span-12 md:col-span-4">
            <label className="block text-sm font-medium">Hotel Margin GST Percentage *</label>
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              {...register("hotel_margin_gst_percentage", { required: true })}
            >
              {gstPercentOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {/* Lat/Lng */}
          <div className="col-span-12 md:col-span-2">
            <label className="block text-sm font-medium">Latitude</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the Latitude"
              {...register("hotel_latitude")}
            />
          </div>
          <div className="col-span-12 md:col-span-2">
            <label className="block text-sm font-medium">Longitude</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the Longitude"
              {...register("hotel_longitude")}
            />
          </div>

          <div className="col-span-12 md:col-span-3">
            <label className="block text-sm font-medium">Hotel Code *</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              readOnly
              placeholder="Enter the hotel code"
              {...register("hotel_code", { required: true })}
            />
          </div>

          <div className="col-span-12 md:col-span-3">
            <label className="block text-sm font-medium">ResAvenue Hotel Code</label>
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the ResAvenue hotel code"
              {...register("resavenue_hotel_code")}
            />
          </div>

          {/* Hotspot */}
          <div className="col-span-12 md:col-span-3">
            <label className="block text-sm font-medium">Hotspot Status *</label>
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              {...register("hotel_hotspot_status", { required: true })}
            >
              {[
                { id: "1", name: "Active" },
                { id: "0", name: "In-Active" },
              ].map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Address */}
          <div className="col-span-12">
            <label className="block text-sm font-medium">Address *</label>
            <textarea
              rows={3}
              className="mt-1 w-full border rounded-lg px-3 py-2"
              placeholder="Enter the Address"
              {...register("hotel_address", { required: true })}
            />
          </div>
        </div>

        <section className="mt-8 rounded-xl border border-purple-100 bg-purple-50/30 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="font-semibold text-purple-700">Hotel Photos</h4>
              <p className="text-xs text-gray-600">JPEG, PNG or WebP, up to 10 MB each. The first upload becomes primary.</p>
            </div>
            <label className="cursor-pointer rounded-lg bg-purple-600 px-3 py-2 text-sm text-white hover:bg-purple-700">
              Add photos
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={addPendingImages} />
            </label>
          </div>
          {(gallery.length > 0 || pendingImages.length > 0) && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {gallery.map((image) => (
                <div key={image.id} className="relative overflow-hidden rounded-lg border bg-white">
                  <img src={resolveUploadUrl(image.url)} alt="Hotel" className="h-28 w-full object-cover" />
                  <div className="flex items-center justify-between gap-1 p-1 text-[11px]">
                    <button type="button" className={image.isPrimary ? 'font-semibold text-purple-700' : 'text-gray-600'} onClick={() => makePrimary(image)}>
                      {image.isPrimary ? 'Primary' : 'Make primary'}
                    </button>
                    <button type="button" className="text-red-600" onClick={() => removeGalleryImage(image)}>Remove</button>
                  </div>
                </div>
              ))}
              {pendingImages.map(({ file, preview }, index) => (
                <div key={`${file.name}-${index}`} className="overflow-hidden rounded-lg border bg-white">
                  <img src={preview} alt={file.name} className="h-28 w-full object-cover" />
                  <div className="truncate p-1 text-[11px] text-gray-600">Pending upload</div>
                </div>
              ))}
            </div>
          )}
          {galleryError && <p className="mt-2 text-sm text-red-600">{galleryError}</p>}
        </section>

        {statusMessage && (
          <div
            className={`mt-3 text-sm ${
              statusKind === "success" ? "text-green-600" : "text-red-600"
            }`}
          >
            {statusMessage}
          </div>
        )}

        <div className="flex items-center justify-between mt-8">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2 rounded-lg bg-gradient-to-r from-pink-500 to-purple-600 text-white"
          >
            {isEdit ? "Update & Continue" : "Update & Continue"}
          </button>
        </div>
      </form>
    </>
  );
}
