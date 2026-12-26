import { parkingSampleDownload, parkingSampleExcelRows, parkingLocatedExcelRows, verticalParkingCsv } from "./parkingCsvMatrix";
import { makeParkingStyledXlsx } from "./parkingStyledExcel";
// FILE: src/services/hotspotService.ts

import { api, API_BASE_URL, getToken } from "@/lib/api";
import type { HotspotGalleryCredit } from "@/lib/hotspotGalleryCredit";

function computeFileBase(apiBase: string): string {
  if (!apiBase) return "";
  let s = apiBase.replace(/\/+$/i, "");
  s = s.replace(/\/api(?:\/v\d+)?$/i, "");
  return s;
}

/** Public file base used to prefix `/uploads/...` URLs returned by backend */
const FILE_BASE = computeFileBase(API_BASE_URL);

/* ---------- List & Form shapes ---------- */
type ListRow = {
  modify: number | string;
  hotspot_photo_url: string; // <img ...> HTML
  hotspot_name: string | null;
  hotspot_priority: number | string | null;
  hotspot_locations: string | null; // "a<br>b"
  hotspot_to_locations: string | null; // "a<br>b"; non-empty for via-route hotspots
  local_members: string;   // HTML
  foreign_members: string; // HTML
};

type FormGetResponse = {
  payload: {
    id: number;
    hotspot_name: string;
    hotspot_type: string | null;
    hotspot_priority: number | null;
    hotspot_description: string | null;
    hotspot_disclaimer?: string | null;
    hotspot_landmark: string | null;
    hotspot_address: string | null;
    hotspot_adult_entry_cost?: number | null;
    hotspot_child_entry_cost?: number | null;
    hotspot_infant_entry_cost?: number | null;
    hotspot_foreign_adult_entry_cost?: number | null;
    hotspot_foreign_child_entry_cost?: number | null;
    hotspot_foreign_infant_entry_cost?: number | null;
    hotspot_rating?: number | null;
    hotspot_video_url?: string | null;
    hotspot_duration?: string | null;
    hotspot_latitude?: string | null;
    hotspot_longitude?: string | null;
    hotspot_location_list?: string[];
    hotspot_to_location_list?: string[];
    gallery: Array<{ id?: number | string; name: string; delete?: boolean }>;
    parkingCharges: Array<{ id?: number | string; vehicleTypeId: number; charge: number }>;
    operatingHours?: Record<
      string,
      { open24hrs?: boolean; closed24hrs?: boolean; slots: Array<{ id?: number | string; start: string; end: string }> }
    >;
  };
  options: {
    hotspotTypes: string[];
    locations: string[];
    toLocations: string[];
    vehicleTypes: Array<{ id: number; name: string }>;
  };
};

export type HotspotListItem = {
  id: string;
  imageUrl: string;
  name: string;
  priority: number;
  places: string[];
  toPlaces: string[];
  localHtml: string;
  foreignHtml: string;
};

export type HotspotFormData = {
  id?: number;
  name: string;
  type: string | null;
  priority: number;
  description: string;
  disclaimer?: string;
  landmark: string;
  address: string;
  adultCost: number;
  childCost: number;
  infantCost: number;
  foreignAdultCost: number;
  foreignChildCost: number;
  foreignInfantCost: number;
  rating: number;
  duration?: string;
  latitude: string;
  longitude: string;
  videoUrl: string;
  locations: string[];
  toLocations: string[];
  /** Simple mode: array of URLs or filenames (we’ll extract the filename) */
  galleryImages: string[];
  /** Advanced mode (edit): send objects to preserve IDs and deletes */
  gallery?: Array<{ id?: number | string; name: string; delete?: boolean }>;
  /** key = vehicleTypeId (string/numbery), value = charge */
  parkingCharges: Record<string, number>;
  /** NOTE: include closed24Hours for correct persistence */
  openingHours: Record<string, {
    is24Hours?: boolean;
    closed24Hours?: boolean;
    timeSlots: Array<{ start: string; end: string }>
  }>;
};

export type HotspotAiSource = { title: string; url: string; retrievedAt: string };
export type HotspotAiVideo = { url: string; title: string; source: HotspotAiSource };
export type HotspotAiCandidate = {
  id: string;
  name: string;
  city: string;
  address?: string;
  source: HotspotAiSource;
};
export type HotspotAiSuggestions = Partial<Pick<HotspotFormData,
  "name" | "type" | "description" | "disclaimer" | "address" | "landmark" | "locations" |
  "latitude" | "longitude" | "duration" | "rating" | "openingHours"
>>;
export type HotspotAiPreview = {
  status: "matched" | "ambiguous" | "duplicate" | "partial" | "not_found";
  venue?: HotspotAiCandidate;
  candidates: HotspotAiCandidate[];
  duplicates: { id: number; name: string }[];
  suggestions: HotspotAiSuggestions;
  fieldEvidence: {
    field: string;
    status: "verified" | "suggested" | "unknown" | "conflicting";
    sources: HotspotAiSource[];
  }[];
  warnings: string[];
  accessNote?: { text: string; source: HotspotAiSource };
  usage: { inputTokens: number | null; outputTokens: number | null; totalTokens: number | null; webSearchCalls: number } | null;
  cached: boolean;
  requestId: string;
};

/* ---------- NEW: Parking CSV import shapes ---------- */
export type ParkingUploadResponse = {
  sessionId: string;
  stagedCount: number;
  rejectedCount?: number;
};
export type ParkingTempRow = {
  id: number;
  hotspot_name: string;
  hotspot_location: string;
  vehicle_type_title: string;
  parking_charge: number;
  row_status?: "staged" | "imported" | "rejected";
  reason?: string;
};
export type ParkingTempListResponse = {
  sessionId: string;
  rows: ParkingTempRow[];
};
export type ParkingConfirmResponse = {
  sessionId: string;
  total: number;
  imported: number;
  failed: number;
};
export type ParkingChargeRecordRow = {
  id: number | null;
  hotspotId: number;
  hotspotName: string;
  location: string;
  vehicleTypeId: number;
  vehicleType: string;
  parkingCharge: number;
};
export type ParkingChargeRecordsResponse = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  rows: ParkingChargeRecordRow[];
  options: {
    hotspots: Array<{ id: number; name: string }>;
    vehicleTypes: Array<{ id: number; name: string }>;
  };
};
export type ParkingChargeUpdateRow = {
  hotspotId: number;
  vehicleTypeId: number;
  parkingCharge: number;
};

/* ---------- helpers ---------- */
function imgFromHtml(html: string): string {
  const m = /<img[^>]*src=["']([^"']+)["']/i.exec(html || "");
  return m?.[1] ?? "";
}

function toAbsoluteFileUrl(url: string): string {
  const u = (url || "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  return `${FILE_BASE}${u.startsWith("/") ? "" : "/"}${u}`;
}
function brToArray(s: string | null): string[] {
  return (s || "")
    .split(/<br\s*\/?>/i)
    .map((x) => x.trim())
    .filter(Boolean);
}
function fileNameFromUrl(u: string): string {
  const p = (u || "").split("?")[0]; // strip query if any
  const seg = p.split("/");
  return seg[seg.length - 1] || "";
}

function normalizeDurationHHmm(v: string | null | undefined): string | null {
  const s = (v || "").trim();
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (!m) return null;
  const hh = String(Math.max(0, Math.min(23, Number(m[1])))).padStart(2, "0");
  const mm = String(Math.max(0, Math.min(59, Number(m[2])))).padStart(2, "0");
  return `${hh}:${mm}`;
}
function buildGalleryPayload(form: Partial<HotspotFormData>) {
  // Prefer advanced mode if provided (preserves ids/deletes on edit)
  if (Array.isArray(form.gallery) && form.gallery.length) {
    return form.gallery.map((g) => ({
      ...(g.id != null ? { id: g.id } : {}),
      name: g.name,
      ...(g.delete ? { delete: true } : {}),
    }));
  }
  // Fallback to simple mode: turn image URLs into { name }
  return (form.galleryImages ?? []).map((u) => ({ name: fileNameFromUrl(u) }));
}

/** Convert "hh:mm AM/PM" -> "HH:mm"; if already 24-hr "HH:mm", leave as-is */
function toHHmm24(t: string | null | undefined): string | null {
  const s = (t || "").trim();
  if (!s) return null;
  // Already 24-hr?
  if (/^\d{1,2}:\d{2}$/.test(s) && !/am|pm/i.test(s)) {
    // normalize hour to 2 digits
    const [h, m] = s.split(":");
    const hh = String(Math.max(0, Math.min(23, Number(h)))).padStart(2, "0");
    const mm = String(Math.max(0, Math.min(59, Number(m)))).padStart(2, "0");
    return `${hh}:${mm}`;
  }
  const m = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)\s*$/i.exec(s);
  if (!m) return null;
  let hh = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") hh += 12;
  const mm = Number(m[2]);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function hotspotMasterPayload(form: Partial<HotspotFormData>) {
  return {
    hotspot_name: form.name,
    hotspot_type: form.type ?? null,
    hotspot_priority: form.priority ?? 0,
    hotspot_description: form.description ?? null,
    ...(form.disclaimer !== undefined ? { hotspot_disclaimer: form.disclaimer.trim() || null } : {}),
    hotspot_landmark: form.landmark ?? null,
    hotspot_address: form.address ?? null,
    hotspot_adult_entry_cost: form.adultCost ?? null,
    hotspot_child_entry_cost: form.childCost ?? null,
    hotspot_infant_entry_cost: form.infantCost ?? null,
    hotspot_foreign_adult_entry_cost: form.foreignAdultCost ?? null,
    hotspot_foreign_child_entry_cost: form.foreignChildCost ?? null,
    hotspot_foreign_infant_entry_cost: form.foreignInfantCost ?? null,
    hotspot_rating: form.rating ?? null,
    hotspot_video_url: form.videoUrl ?? null,
    hotspot_duration: normalizeDurationHHmm(form.duration ?? "01:00") ?? "01:00",
    hotspot_latitude: form.latitude?.toString().trim() || null,
    hotspot_longitude: form.longitude?.toString().trim() || null,
    hotspot_location_list: form.locations ?? [],
    hotspot_to_location_list: form.toLocations ?? [],
  };
}

function editDay(day?: HotspotFormData["openingHours"][string]) {
  return {
    is24Hours: !!day?.is24Hours,
    closed24Hours: !!day?.closed24Hours,
    timeSlots: day?.is24Hours || day?.closed24Hours ? [] : day?.timeSlots ?? [],
  };
}

/* ---------- service ---------- */
export const hotspotService = {
  previewAiEnrichment(body: { name: string; cityHint?: string; candidateId?: string }, signal?: AbortSignal,
    editId?: number): Promise<HotspotAiPreview> {
    const path = editId === undefined ? "/hotspots/ai-enrichment/preview" : `/hotspots/${editId}/ai-enrichment/preview`;
    return api(path, { method: "POST", body, signal, redirectOnForbidden: false });
  },

  findGalleryVideo(body: { name: string; cityHint: string }, signal: AbortSignal, editId?: number):
    Promise<{ status: "matched" | "not_found" | "unavailable"; video: HotspotAiVideo | null }> {
    const path = editId === undefined ? "/hotspots/ai-enrichment/gallery-video" : `/hotspots/${editId}/ai-enrichment/gallery-video`;
    return api(path, { method: "POST", body, signal, redirectOnForbidden: false });
  },

  async saveOpeningHoursOnly(
    id: number,
    openingHours: Record<string, {
      is24Hours: boolean;
      closed24Hours: boolean;
      timeSlots: { start: string; end: string }[];
    }>,
  ): Promise<{ ok: boolean; openingHours: typeof openingHours }> {
    return api("/hotspots/" + id + "/opening-hours", {
      method: "PATCH",
      body: { openingHours },
    });
  },

  async listHotspots(page = 1): Promise<HotspotListItem[]> {
    const json = await api(`/hotspots?page=${page}&size=5000`); // GET
    const rows: ListRow[] = json.data ?? [];
    return rows.map((r) => ({
      id: String(r.modify),
      imageUrl: toAbsoluteFileUrl(imgFromHtml(r.hotspot_photo_url)),
      name: r.hotspot_name ?? "",
      priority: Number(r.hotspot_priority ?? 0),
      places: brToArray(r.hotspot_locations),
      toPlaces: brToArray(r.hotspot_to_locations),
      localHtml: r.local_members,
      foreignHtml: r.foreign_members,
    }));
  },

  async getHotspotForm(hotspotId: string, signal?: AbortSignal, includeOptions = true): Promise<FormGetResponse> {
    return api(`/hotspots/${hotspotId}/form${includeOptions ? "" : "?includeOptions=false"}`, { signal });
  },

  async getFormOptions(signal?: AbortSignal) {
    return api("/hotspots/form-options", { signal });
  },

  // ===================== UPDATED: saveHotspot (fixes for timings/parking/gallery) =====================
  async saveHotspot(form: Partial<HotspotFormData>): Promise<{ id: number }> {
    // helpers
    const DAY_ZERO_INDEX: Record<string, number> = {
      monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6,
    };

    // Build gallery payload (names; upload endpoint inserts rows)
    const gallery = buildGalleryPayload(form);

    // Parking charges may arrive either as the form-state object
    // { [vehicleTypeId]: charge } or as an already-normalized array.
    const parkingChargesSource = Array.isArray(form.parkingCharges)
      ? form.parkingCharges.map((row) => ({
          id: row?.id,
          vehicleTypeId: Number(row?.vehicleTypeId),
          charge: Number(row?.charge),
        }))
      : Object.entries(form.parkingCharges ?? {}).map(([k, charge]) => ({
          vehicleTypeId: Number(k),
          charge: Number(charge),
        }));

    const parkingCharges = parkingChargesSource.filter(
      (x) => Number.isFinite(x.vehicleTypeId) && x.vehicleTypeId > 0 && Number.isFinite(x.charge) && x.charge >= 0
    );

    // ---- Convert openingHours (UI) -> operatingHours (backend expects "HH:mm") ----
    const operatingHours = Object.fromEntries(
      Object.entries(form.openingHours ?? {}).map(([day, v]) => [
        day,
        {
          open24hrs: !!v?.is24Hours,
          closed24hrs: !!v?.closed24Hours,
          slots: (v?.timeSlots || [])
            .map((s) => {
              const start24 = toHHmm24(s.start);
              const end24 = toHHmm24(s.end);
              if (!start24 || !end24) return null;
              return { start: start24, end: end24 };
            })
            .filter(Boolean) as Array<{ start: string; end: string }>,
        },
      ])
    );

    // ---- Optional: also send flattened zero-based `timings` (backend ignores if not used) ----
    type TimingRow = {
      day: number;               // 0..6 (0=Mon)
      open24hrs: boolean;
      closed24hrs: boolean;
      start_time: string | null; // "HH:mm:ss" or null
      end_time: string | null;   // "HH:mm:ss" or null
    };
    const timings: TimingRow[] = [];
    for (const [dayKey, def] of Object.entries(form.openingHours ?? {})) {
      const d = (def || {}) as HotspotFormData["openingHours"][string];
      const day = DAY_ZERO_INDEX[dayKey] ?? 0;
      const open24 = !!d.is24Hours;
      const closed24 = !!d.closed24Hours;
      if (open24 || closed24) {
        timings.push({ day, open24hrs: open24, closed24hrs: closed24, start_time: null, end_time: null });
      } else {
        const slots = (d.timeSlots ?? []).length ? d.timeSlots : [{ start: "", end: "" }];
        for (const s of slots) {
          const s24 = toHHmm24(s.start);
          const e24 = toHHmm24(s.end);
          timings.push({
            day,
            open24hrs: false,
            closed24hrs: false,
            start_time: s24 ? `${s24}:00` : null,
            end_time: e24 ? `${e24}:00` : null,
          });
        }
      }
    }

    const body = {
      id: form.id,
      ...hotspotMasterPayload(form),

      // child tables
      operatingHours,     // -> dvi_hotspot_timing (backend reads this; now "HH:mm")
      timings,            // optional helper array (0..6 day index)
      parkingCharges,     // -> dvi_hotspot_vehicle_parking_charges
      gallery,            // -> dvi_hotspot_gallery_details
    };

    return api("/hotspots/form", { method: "POST", body });
  },

  async saveHotspotEdits(form: Partial<HotspotFormData>, baseline: Partial<HotspotFormData>): Promise<{ id: number }> {
    const original = hotspotMasterPayload(baseline);
    const changedFields = Object.entries(hotspotMasterPayload(form)).filter(([field, value]) =>
      JSON.stringify(value) !== JSON.stringify(original[field as keyof typeof original]));
    const changedDays = Object.entries(form.openingHours ?? {}).map(([day, hours]) =>
      [day, editDay(hours)] as const).filter(([day, hours]) =>
      JSON.stringify(hours) !== JSON.stringify(editDay(baseline.openingHours?.[day])));
    const parkingCharges = Object.entries(form.parkingCharges ?? {})
      .filter(([id, charge]) => charge !== (baseline.parkingCharges?.[id] ?? 0))
      .map(([id, charge]) => ({ vehicleTypeId: Number(id), charge }));

    return api(`/hotspots/${form.id}/form`, { method: "PATCH", redirectOnForbidden: false, body: {
      ...Object.fromEntries(changedFields),
      ...(changedDays.length ? { openingHours: Object.fromEntries(changedDays) } : {}),
      ...(parkingCharges.length ? { parkingCharges } : {}),
    } });
  },
  // ==============================================================================

  async deleteHotspot(id: string): Promise<void> {
    await api(`/hotspots/${id}`, { method: "DELETE" });
  },

  async updatePriorityValue(id: string, priority: number) {
    return api("/hotspots/" + id + "/priority-value", {
      method: "PATCH",
      body: { priority },
    });
  },

  async updatePriorityInResults(
    id: string,
    priority: number,
    scope: { id: number; priority: number }[],
  ) {
    return api("/hotspots/" + id + "/priority-in-results", {
      method: "PATCH",
      body: { priority, scope },
    });
  },

  async updatePriority(id: string, priority: number) {
    await api(`/hotspots/${id}/priority`, { method: "PATCH", body: { priority } });
  },

  async uploadGallery(hotspotId: string | number, file: File, attribution?: HotspotGalleryCredit) {
    const fd = new FormData();
    fd.append("file", file);
    if (attribution) fd.append("attribution", JSON.stringify(attribution));
    const action = attribution ? "credited-upload" : "upload";
    const r = await api(`/hotspots/${hotspotId}/gallery/${action}`, {
      method: "POST",
      body: fd,
    });
    // Normalize returned URL to absolute for the UI preview
    return {
      ...r,
      url: r?.url?.startsWith("http") ? r.url : `${FILE_BASE}${r.url || ""}`,
    } as { ok: true; id: number | string; name: string; url: string };
  },

/* ---------- NEW: Parking Charges Bulk Import (CSV) ---------- */
async downloadParkingSampleCsv(): Promise<void> {
  // DVI PARKING DIRECT DOWNLOAD V6: genuine CSV, no ZIP.
  // CSV has no column-width formatting; use the Excel button to view a readable table.
  const token = getToken();
  const baseUrl = API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(baseUrl + '/hotspots/parking-charge/sample.csv', {
    method: 'GET',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
  if (!response.ok) {
    let message = 'Parking CSV download failed (' + response.status + ')';
    try {
      const body = await response.json();
      if (body?.message) message = Array.isArray(body.message)
        ? body.message.join(', ') : String(body.message);
    } catch { /* preserve HTTP status when response is not JSON */ }
    throw new Error(message);
  }
  // Preserves all backend rows, including duplicate hotspot/vehicle names.
  const { csv, filename } = parkingSampleDownload(await response.text());
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
},


/** Download real Excel with readable column widths. CSV cannot save widths. */
async downloadParkingSampleExcel(): Promise<void> {
  const token = getToken();
  const baseUrl = API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(baseUrl + '/hotspots/parking-charge/sample.csv?format=excel', {
    method: 'GET',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
  if (!response.ok) {
    let message = 'Sample Excel download failed (' + response.status + ')';
    try {
      const body = await response.json();
      if (body?.message) message = Array.isArray(body.message) ? body.message.join(', ') : String(body.message);
    } catch { /* preserve status on non-JSON response */ }
    throw new Error(message);
  }
  const rows = parkingLocatedExcelRows(await response.text());
  const bytes = makeParkingStyledXlsx(rows, 'horizontal-location');
  const binary = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([binary], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'DVI_PARKING_CHARGES_BY_VEHICLE.xlsx';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
},

async uploadParkingCsv(file: File): Promise<ParkingUploadResponse> {
    const fd = new FormData();
    const csv = verticalParkingCsv(await file.text());
    const uploadFile = new File([csv], file.name, {
      type: "text/csv",
      lastModified: file.lastModified,
    });
    fd.append("file", uploadFile);
    return api("/hotspots/parking-charge/upload", { method: "POST", body: fd });
  },

  async getParkingTempList(sessionId: string): Promise<ParkingTempListResponse> {
    return api(
      `/hotspots/parking-charge/templist?sessionId=${encodeURIComponent(sessionId)}`
    );
  },

  async confirmParkingImport(
    sessionId: string,
    tempIds: number[]
  ): Promise<ParkingConfirmResponse> {
    return api("/hotspots/parking-charge/confirm", {
      method: "POST",
      body: { sessionId, tempIds },
    });
  },

  async getParkingChargeRecords(params: {
    page: number;
    pageSize: number;
    hotspotId?: number;
    vehicleTypeId?: number;
    hotspotIds?: number[];
    vehicleTypeIds?: number[];
  }): Promise<ParkingChargeRecordsResponse> {
    const query = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.hotspotId) query.set("hotspotId", String(params.hotspotId));
    if (params.vehicleTypeId) query.set("vehicleTypeId", String(params.vehicleTypeId));
    if (params.hotspotIds?.length) {
      query.set("hotspotIds", params.hotspotIds.join(","));
    }
    if (params.vehicleTypeIds?.length) {
      query.set("vehicleTypeIds", params.vehicleTypeIds.join(","));
    }
    return api(`/hotspots/parking-charge/records?${query.toString()}`);
  },

  async updateParkingChargeRecords(rows: ParkingChargeUpdateRow[]) {
    return api("/hotspots/parking-charge/records", {
      method: "PATCH",
      body: { rows },
    });
  },

  async deleteParkingChargeRecord(id: number): Promise<{ ok: true }> {
    return api(`/hotspots/parking-charge/records/${id}`, { method: "DELETE" });
  },

  fileBase(): string {
    return FILE_BASE;
  },
};
