import { api } from "../lib/api";

export type MarginRate = { percentage: number; gstIncluded: boolean; gstPercentage: number };
export type MarginRule = MarginRate & { fromDate: string; toDate: string };
export type ServiceMarginConfig = { transportDefault: MarginRate; hotelRules: MarginRule[]; transportRules: MarginRule[] };

function normalizeSettingsHtml(
  value: string | null | undefined,
): string {
  const raw = value || "";

  if (!/&(?:amp;)*lt;/i.test(raw)) {
    return raw;
  }

  let decoded = raw;

  for (let i = 0; i < 2; i++) {
    const document = new DOMParser().parseFromString(
      decoded,
      "text/html",
    );

    const next = document.body.textContent || "";

    if (next === decoded) break;

    decoded = next;

    if (/<(?:p|div|span|strong|ul|ol|li)\b/i.test(decoded)) {
      return decoded;
    }
  }

  return raw;
}

// ---------- Shared DTO helpers (same style as rolePermissionService) ----------

type ListResponseDTO<T> = { data: T[]; meta?: any } | T[];
type OneResponseDTO<T> = { data: T } | T;

const unwrapList = <T,>(res: ListResponseDTO<T>): { rows: T[]; meta?: any } => {
  if (Array.isArray(res)) return { rows: res };
  if (res && Array.isArray((res as any).data)) {
    return { rows: (res as any).data, meta: (res as any).meta };
  }
  return { rows: [] };
};

const unwrapOne = <T,>(res: OneResponseDTO<T>): T => {
  if (res && typeof res === "object" && "data" in (res as any)) {
    return (res as any).data;
  }
  return res as T;
};

export const DEFAULT_HOLD_REMINDER_MILESTONES: Record<string, number[]> = {
  "4": [3, 2, 1, 0.25],
  "12": [6, 3, 0.25],
  "48": [36, 24, 12, 1, 0.25],
  "240": [216, 192, 168, 144, 120, 96, 72, 48, 24, 12, 1, 0.25],
};

export const normalizeHoldReminderMilestones = (value: unknown): string => {
  let parsed: Record<string, unknown> = {};
  try {
    const candidate = JSON.parse(String(value || "{}"));
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) parsed = candidate;
  } catch {
    // Use defaults when older or malformed settings cannot be parsed.
  }
  return JSON.stringify({ ...DEFAULT_HOLD_REMINDER_MILESTONES, ...parsed });
};

const toBool = (v: any): boolean => {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "1" || s === "true" || s === "yes";
  }
  return false;
};

const toNumber = (v: any, fallback = 0): number => {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const toTimeInput = (value: string | null | undefined): string => {
  if (!value) return "";

  const direct = value.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (direct) return `${direct[1].padStart(2, "0")}:${direct[2]}`;

  // Prisma serializes MySQL TIME columns as ISO date strings. Preserve the
  // stored clock value instead of passing the full ISO value to <input type=time>.
  const isoTime = value.match(/T(\d{2}):(\d{2})/);
  if (isoTime) return `${isoTime[1]}:${isoTime[2]}`;

  return value;
};

const normalizeTime = (value: string | null | undefined): string | null => {
  const time = toTimeInput(value);
  return time ? `${time}:00` : null;
};

// ---------- Backend DTO shapes ----------

type GlobalSettingsDTO = Partial<{
  global_settings_ID: number | string;

  eligibile_country_code: string | null;
  vsr_hotel_card_limit: number | string | null;
  hobse_search_enabled: number | string | null;
  show_ep_hotels: number | string | null;
  show_hobse_ep_hotels: number | string | null;
  tbo_map_fallback_enabled: number | string | null;
  tbo_map_breakfast_rate: number | string | null;
  tbo_map_dinner_rate_3_star: number | string | null;
  tbo_map_dinner_rate_4_star: number | string | null;
  tbo_map_dinner_rate_5_star: number | string | null;
  tbo_map_lunch_rate_3_star: number | string | null;
  tbo_map_lunch_rate_4_star: number | string | null;
  tbo_map_lunch_rate_5_star: number | string | null;
  houseboat_only_cities?: Array<{ id: number; name: string; stateName?: string | null }>;
  houseboat_only_city_ids?: number[];
  hotel_blocked_cutoff_time: number | string | null;
  hotel_hold_no_block_before_hours: number | string | null;
  hotel_hold_min_lead_days: number | string | null;
  hotel_hold_short_lead_days: number | string | null;
  hotel_hold_medium_lead_days: number | string | null;
  hotel_hold_long_lead_days: number | string | null;
  hotel_hold_short_duration_hours: number | string | null;
  hotel_hold_medium_duration_hours: number | string | null;
  hotel_hold_long_duration_hours: number | string | null;
  hotel_hold_extended_duration_hours: number | string | null;
  hotel_hold_reminders_enabled: number | string | null;
  hotel_hold_reminder_email_enabled: number | string | null;
  hotel_hold_reminder_milestones: string | null;
  hotel_hold_final_reminder_minutes: number | string | null;
  tbo_hold_lcd_buffer_days: number | string | null;
  hotel_choose_rate_reuse_minutes?: number | string | null;
  automatic_hotspot_ai_enabled: boolean;
  block_oyo_hotels: boolean;
  same_city_hotspot_rank_enabled: number | string | null;
  same_city_hotspot_max_rank: number | string | null;
  same_city_hotspot_base_increment: number | string | null;
  same_city_hotspot_distribution_mode: string | null;

  extrabed_rate_percentage: number | string | null;
  childwithbed_rate_percentage: number | string | null;
  childnobed_rate_percentage: number | string | null;

  dvi_service_margin_config: ServiceMarginConfig | null;
  hotel_margin: number | string | null;
  hotel_margin_gst_type: any;
  hotel_margin_gst_percentage: number | string | null;

  itinerary_distance_limit: number | string | null;
  allowed_km_limit_per_day: number | string | null;
  itinerary_common_buffer_time: string | null;

  itinerary_travel_by_flight_buffer_time: string | null;
  itinerary_travel_by_train_buffer_time: string | null;
  itinerary_travel_by_road_buffer_time: string | null;
  itinerary_break_time: string | null;

  itinerary_hotel_start: string | null;
  itinerary_hotel_return: string | null;
  itinerary_additional_margin_percentage: number | string | null;
  itinerary_additional_margin_day_limit: number | string | null;

  custom_hotspot_or_activity: string | null;
  accommodation_return: string | null;
  vehicle_terms_condition: string | null;

  itinerary_local_speed_limit: number | string | null;
  itinerary_outstation_speed_limit: number | string | null;

  agent_referral_bonus_credit: number | string | null;

  hotel_terms_condition: string | null;
  hotel_voucher_terms_condition: string | null;
  vehicle_voucher_terms_condition: string | null;

  site_title: string | null;

  company_name: string | null;
  company_address: string | null;
  company_pincode: string | null;
  company_gstin_no: string | null;
  company_pan_no: string | null;
  company_contact_no: string | null;
  company_email_id: string | null;
  company_logo: string | null;

  hotel_hsn: string | null;
  vehicle_hsn: string | null;
  service_component_hsn: string | null;

  site_seeing_restriction_km_limit: number | string | null;

  youtube_link: string | null;
  facebook_link: string | null;
  instagram_link: string | null;
  linkedin_link: string | null;

  cc_email_id: string | null;
  default_hotel_voucher_email_id: string | null;
  default_vehicle_voucher_email_id: string | null;
  default_accounts_email_id: string | null;

  company_cin: string | null;
  bank_acc_holder_name: string | null;
  bank_acc_no: string | null;
  bank_ifsc_code: string | null;
  bank_name: string | null;
  branch_name: string | null;

  // bookkeeping
  createdby: number | null;
  createdon: string | null;
  updatedon: string | null;
  status: number | null;
  deleted: number | null;
}>;

type StateDTO = Partial<{
  id: number | string;
  name: string;
  country_id: number | string;
  vehicle_onground_support_number: string | null;
  vehicle_escalation_call_number: string | null;
}>;

type StateConfigDTO = Partial<{
  stateId: number | string;
  countryId: number | string;
  stateName: string;
  vehicleOngroundSupportNumber: string | null;
  vehicleEscalationCallNumber: string | null;
}>;

// ---------- Frontend types (used by GlobalSettings.tsx) ----------

export type GlobalSettings = {
  global_settings_ID?: string;

  // State configuration – UI only, stored in dvi_states via separate calls
  state_id?: string;
  state_name?: string;
  onground_support_number?: string;
  escalation_call_number?: string;

  // Hotel API Config
  tbo_eligible_country: string;
  vsr_hotel_card_limit: number;
  hobse_search_enabled: number;
  show_ep_hotels: number;
  show_hobse_ep_hotels: number;
  tbo_map_fallback_enabled: number;
  tbo_map_breakfast_rate: number;
  tbo_map_dinner_rate_3_star: number;
  tbo_map_dinner_rate_4_star: number;
  tbo_map_dinner_rate_5_star: number;
  tbo_map_lunch_rate_3_star: number;
  tbo_map_lunch_rate_4_star: number;
  tbo_map_lunch_rate_5_star: number;
  houseboat_only_cities: Array<{ id: number; name: string; stateName?: string | null }>;
  hotel_blocked_cutoff_time: number;
  hotel_hold_no_block_before_hours: number;
  hotel_hold_min_lead_days: number;
  hotel_hold_short_lead_days: number;
  hotel_hold_medium_lead_days: number;
  hotel_hold_long_lead_days: number;
  hotel_hold_short_duration_hours: number;
  hotel_hold_medium_duration_hours: number;
  hotel_hold_long_duration_hours: number;
  hotel_hold_extended_duration_hours: number;
  hotel_hold_reminders_enabled: number;
  hotel_hold_reminder_email_enabled: number;
  hotel_hold_reminder_milestones: string;
  hotel_hold_final_reminder_minutes: number;
  tbo_hold_lcd_buffer_days: number;
  hotel_choose_rate_reuse_minutes: number;
  automatic_hotspot_ai_enabled: boolean;
  block_oyo_hotels?: boolean;
  same_city_hotspot_rank_enabled: number;
  same_city_hotspot_max_rank: number;
  same_city_hotspot_base_increment: number;
  same_city_hotspot_distribution_mode: string;

  // Extra Occupancy
  extrabed_rate_percentage: number;
  childwithbed_rate_percentage: number;
  child_nobed_rate_percentage: number;

  // Hotel Default Margin
  dvi_service_margin_config?: ServiceMarginConfig | null;
  hotel_margin_in_percentage: number;
  hotel_margin_gst_type: boolean;
  hotel_margin_gst_percentage: number;

  // Itinerary Distance
  itinerary_distance_limit: number;
  allowed_km_per_day: number;
  common_buffer_time: string; // "HH:MM" or "HH:MM:SS"

  // Site Seeing KM Limit Restriction
  site_seeing_km_limit: number;

  // Itinerary Travel Buffer Time
  flight_buffer_time: string;
  train_buffer_time: string;
  road_buffer_time: string;

  // Itinerary Customize Text
  journey_start_text: string;
  between_day_start_text: string;
  between_day_end_text: string;
  hotel_terms_condition: string;
  vehicle_terms_condition: string;
  hotel_voucher_terms: string;
  vehicle_voucher_terms: string;

  // Itinerary Travel Speed
  local_travel_speed_limit: number;
  outstation_travel_speed_limit: number;

  // Itinerary Additional Margin Settings
  additional_margin_percentage: number;
  additional_margin_day_limit: number;
  referral_bonus_credit: number;

  // Site Settings
  site_title: string;
  company_name: string;
  address: string;
  pincode: string;
  gstin_no: string;
  pan_no: string;
  contact_no: string;
  email_id: string;
  cc_email_id: string;

  hotel_voucher_email: string;
  vehicle_voucher_email: string;
  accounts_email: string;

  hotel_hsn: string;
  vehicle_hsn: string;
  guide_hotspot_activity_hsn: string;

  logo_path: string;
  cin_number: string;

  youtube_link: string;
  facebook_link: string;
  instagram_link: string;
  linkedin_link: string;

  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  bank_name: string;
  branch_name: string;
};

export type State = {
  id: string;
  name: string;
  countryId?: number;
  vehicleOngroundSupportNumber?: string | null;
  vehicleEscalationCallNumber?: string | null;
};

export type StateConfig = {
  stateId: string;
  countryId: number | null;
  stateName: string;
  vehicleOngroundSupportNumber: string | null;
  vehicleEscalationCallNumber: string | null;
};

export type StateConfigUpdatePayload = {
  stateId: string | number;
  vehicleOngroundSupportNumber?: string | null;
  vehicleEscalationCallNumber?: string | null;
};


export type ExtraMarginVendorOption = {
  id: number;
  label: string;
};

export type ExtraMarginRuleVendor = {
  vendor_id: number;
  vendor_name: string;
};

export type ExtraMarginRule = {
  rule_id: number;
  vendor_ids: number[];
  vendors: ExtraMarginRuleVendor[];
  min_nights: number;
  max_nights: number;
  adjustment_type: "percentage" | "fixed_amount";
  adjustment_value: number;
  application_mode: "add" | "override";
  priority: number;
  status: number;
};

export type ExtraMarginRuleInput = {
  vendor_ids: number[];
  min_nights: number;
  max_nights: number;
  adjustment_type: "percentage" | "fixed_amount";
  adjustment_value: number;
  application_mode: "add" | "override";
  priority: number;
  status: 0 | 1;
};


// ---------- Mapping functions ----------

const toGlobalSettings = (r: GlobalSettingsDTO): GlobalSettings => {
  const id = r.global_settings_ID ?? 1;

  return {
    global_settings_ID: String(id),

    // UI-only state fields (not coming from dvi_global_settings)
    state_id: "",
    state_name: "",
    onground_support_number: "",
    escalation_call_number: "",

    tbo_eligible_country: r.eligibile_country_code ?? "",
    vsr_hotel_card_limit: Math.max(1, Math.min(500, Math.trunc(toNumber(r.vsr_hotel_card_limit, 50)))),
    hobse_search_enabled: toNumber(r.hobse_search_enabled, 1) === 1 ? 1 : 0,
    show_ep_hotels: toNumber(r.show_ep_hotels, 0) === 1 ? 1 : 0,
    show_hobse_ep_hotels: toNumber(r.show_hobse_ep_hotels, 1) === 1 ? 1 : 0,
    tbo_map_fallback_enabled: toNumber(r.tbo_map_fallback_enabled, 1) === 1 ? 1 : 0,
    tbo_map_breakfast_rate: Math.max(0, toNumber(r.tbo_map_breakfast_rate, 400)),
    tbo_map_dinner_rate_3_star: Math.max(0, toNumber(r.tbo_map_dinner_rate_3_star, 900)),
    tbo_map_dinner_rate_4_star: Math.max(0, toNumber(r.tbo_map_dinner_rate_4_star, 1500)),
    tbo_map_dinner_rate_5_star: Math.max(0, toNumber(r.tbo_map_dinner_rate_5_star, 2500)),
    tbo_map_lunch_rate_3_star: Math.max(0, toNumber(r.tbo_map_lunch_rate_3_star, 900)),
    tbo_map_lunch_rate_4_star: Math.max(0, toNumber(r.tbo_map_lunch_rate_4_star, 1500)),
    tbo_map_lunch_rate_5_star: Math.max(0, toNumber(r.tbo_map_lunch_rate_5_star, 2500)),
    houseboat_only_cities: r.houseboat_only_cities ?? [],
    hotel_blocked_cutoff_time: Math.max(0, toNumber(r.hotel_blocked_cutoff_time, 1)),
    hotel_hold_no_block_before_hours: Math.max(0, toNumber(r.hotel_hold_no_block_before_hours, 48)),
    hotel_hold_min_lead_days: Math.max(1, Math.trunc(toNumber(r.hotel_hold_min_lead_days, 1))),
    hotel_hold_short_lead_days: Math.max(0, Math.trunc(toNumber(r.hotel_hold_short_lead_days, 15))),
    hotel_hold_medium_lead_days: Math.max(0, Math.trunc(toNumber(r.hotel_hold_medium_lead_days, 30))),
    hotel_hold_long_lead_days: Math.max(0, Math.trunc(toNumber(r.hotel_hold_long_lead_days, 60))),
    hotel_hold_short_duration_hours: Math.max(0, toNumber(r.hotel_hold_short_duration_hours, 48)),
    hotel_hold_medium_duration_hours: Math.max(0, toNumber(r.hotel_hold_medium_duration_hours, 12)),
    hotel_hold_long_duration_hours: Math.max(0, toNumber(r.hotel_hold_long_duration_hours, 48)),
    hotel_hold_extended_duration_hours: Math.max(0, toNumber(r.hotel_hold_extended_duration_hours, 240)),
    hotel_hold_reminders_enabled: toNumber(r.hotel_hold_reminders_enabled, 1) === 1 ? 1 : 0,
    hotel_hold_reminder_email_enabled: toNumber(r.hotel_hold_reminder_email_enabled, 1) === 1 ? 1 : 0,
    hotel_hold_reminder_milestones: normalizeHoldReminderMilestones(r.hotel_hold_reminder_milestones),
    hotel_hold_final_reminder_minutes: Math.max(1, Math.trunc(toNumber(r.hotel_hold_final_reminder_minutes, 15))),
    tbo_hold_lcd_buffer_days: Math.max(0, Math.trunc(toNumber(r.tbo_hold_lcd_buffer_days, 1))),
    hotel_choose_rate_reuse_minutes: Math.max(0, Math.trunc(toNumber(r.hotel_choose_rate_reuse_minutes, 0))),
    automatic_hotspot_ai_enabled: r.automatic_hotspot_ai_enabled === true,
    block_oyo_hotels: r.block_oyo_hotels === true,
    same_city_hotspot_rank_enabled: toNumber(r.same_city_hotspot_rank_enabled, 0) === 1 ? 1 : 0,
    same_city_hotspot_max_rank: Math.max(1, Math.trunc(toNumber(r.same_city_hotspot_max_rank, 30))),
    same_city_hotspot_base_increment: Math.max(1, Math.trunc(toNumber(r.same_city_hotspot_base_increment, 10))),
    same_city_hotspot_distribution_mode: String(r.same_city_hotspot_distribution_mode || "BALANCED").toUpperCase(),

    extrabed_rate_percentage: toNumber(r.extrabed_rate_percentage),
    childwithbed_rate_percentage: toNumber(r.childwithbed_rate_percentage),
    child_nobed_rate_percentage: toNumber(r.childnobed_rate_percentage),

    dvi_service_margin_config: r.dvi_service_margin_config,
    hotel_margin_in_percentage: toNumber(r.hotel_margin),
    hotel_margin_gst_type: toBool(r.hotel_margin_gst_type),
    hotel_margin_gst_percentage: toNumber(r.hotel_margin_gst_percentage),

    itinerary_distance_limit: toNumber(r.itinerary_distance_limit, 600),
    allowed_km_per_day: toNumber(r.allowed_km_limit_per_day, 450),
    common_buffer_time: toTimeInput(r.itinerary_common_buffer_time) || "01:00",

    site_seeing_km_limit: toNumber(r.site_seeing_restriction_km_limit, 25),

    flight_buffer_time: toTimeInput(r.itinerary_travel_by_flight_buffer_time) || "02:00",
    train_buffer_time: toTimeInput(r.itinerary_travel_by_train_buffer_time) || "01:00",
    road_buffer_time: toTimeInput(r.itinerary_travel_by_road_buffer_time) || "01:00",

    // Keep the same field mapping as the PHP form:
    // Journey Start -> itinerary_break_time,
    // In-Between Start -> itinerary_hotel_start,
    // In-Between End -> itinerary_hotel_return.
    journey_start_text: r.itinerary_break_time || "",
    between_day_start_text: r.itinerary_hotel_start || "",
    between_day_end_text: r.itinerary_hotel_return || "",
 hotel_terms_condition: normalizeSettingsHtml(
  r.hotel_terms_condition,
),

vehicle_terms_condition: normalizeSettingsHtml(
  r.vehicle_terms_condition,
),

hotel_voucher_terms: normalizeSettingsHtml(
  r.hotel_voucher_terms_condition,
),

vehicle_voucher_terms: normalizeSettingsHtml(
  r.vehicle_voucher_terms_condition,
),

    local_travel_speed_limit: toNumber(r.itinerary_local_speed_limit, 40),
    outstation_travel_speed_limit: toNumber(r.itinerary_outstation_speed_limit, 60),

    additional_margin_percentage: toNumber(r.itinerary_additional_margin_percentage, 10),
    additional_margin_day_limit: toNumber(r.itinerary_additional_margin_day_limit, 3),
    referral_bonus_credit: toNumber(r.agent_referral_bonus_credit, 20),

    site_title: r.site_title || "",
    company_name: r.company_name || "",
    address: r.company_address || "",
    pincode: r.company_pincode || "",
    gstin_no: r.company_gstin_no || "",
    pan_no: r.company_pan_no || "",
    contact_no: r.company_contact_no || "",
    email_id: r.company_email_id || "",
    cc_email_id: r.cc_email_id || "",

    hotel_voucher_email: r.default_hotel_voucher_email_id || "",
    vehicle_voucher_email: r.default_vehicle_voucher_email_id || "",
    accounts_email: r.default_accounts_email_id || "",

    hotel_hsn: r.hotel_hsn || "",
    vehicle_hsn: r.vehicle_hsn || "",
    guide_hotspot_activity_hsn: r.service_component_hsn || "",

    logo_path: r.company_logo || "",
    cin_number: r.company_cin || "",

    youtube_link: r.youtube_link || "",
    facebook_link: r.facebook_link || "",
    instagram_link: r.instagram_link || "",
    linkedin_link: r.linkedin_link || "",

    account_holder_name: r.bank_acc_holder_name || "",
    account_number: r.bank_acc_no || "",
    ifsc_code: r.bank_ifsc_code || "",
    bank_name: r.bank_name || "",
    branch_name: r.branch_name || "",
  };
};

const fromGlobalSettings = (g: GlobalSettings): Partial<GlobalSettingsDTO> => {
  return {
    eligibile_country_code: g.tbo_eligible_country || null,
    vsr_hotel_card_limit: Math.max(1, Math.min(500, Math.trunc(toNumber(g.vsr_hotel_card_limit, 50)))),
    hobse_search_enabled: g.hobse_search_enabled ? 1 : 0,
    show_ep_hotels: g.show_ep_hotels ? 1 : 0,
    show_hobse_ep_hotels: g.show_hobse_ep_hotels ? 1 : 0,
    tbo_map_fallback_enabled: g.tbo_map_fallback_enabled ? 1 : 0,
    tbo_map_breakfast_rate: Math.max(0, toNumber(g.tbo_map_breakfast_rate, 400)),
    tbo_map_dinner_rate_3_star: Math.max(0, toNumber(g.tbo_map_dinner_rate_3_star, 900)),
    tbo_map_dinner_rate_4_star: Math.max(0, toNumber(g.tbo_map_dinner_rate_4_star, 1500)),
    tbo_map_dinner_rate_5_star: Math.max(0, toNumber(g.tbo_map_dinner_rate_5_star, 2500)),
    tbo_map_lunch_rate_3_star: Math.max(0, toNumber(g.tbo_map_lunch_rate_3_star, 900)),
    tbo_map_lunch_rate_4_star: Math.max(0, toNumber(g.tbo_map_lunch_rate_4_star, 1500)),
    tbo_map_lunch_rate_5_star: Math.max(0, toNumber(g.tbo_map_lunch_rate_5_star, 2500)),
    houseboat_only_city_ids: g.houseboat_only_cities.map(city => city.id),
    hotel_blocked_cutoff_time: Math.max(0, toNumber(g.hotel_blocked_cutoff_time, 1)),
    hotel_hold_no_block_before_hours: Math.max(0, toNumber(g.hotel_hold_no_block_before_hours, 48)),
    hotel_hold_min_lead_days: Math.max(1, Math.trunc(toNumber(g.hotel_hold_min_lead_days, 1))),
    hotel_hold_short_lead_days: Math.max(0, Math.trunc(toNumber(g.hotel_hold_short_lead_days, 15))),
    hotel_hold_medium_lead_days: Math.max(0, Math.trunc(toNumber(g.hotel_hold_medium_lead_days, 30))),
    hotel_hold_long_lead_days: Math.max(0, Math.trunc(toNumber(g.hotel_hold_long_lead_days, 60))),
    hotel_hold_short_duration_hours: Math.max(0, toNumber(g.hotel_hold_short_duration_hours, 48)),
    hotel_hold_medium_duration_hours: Math.max(0, toNumber(g.hotel_hold_medium_duration_hours, 12)),
    hotel_hold_long_duration_hours: Math.max(0, toNumber(g.hotel_hold_long_duration_hours, 48)),
    hotel_hold_extended_duration_hours: Math.max(0, toNumber(g.hotel_hold_extended_duration_hours, 240)),
    hotel_hold_reminders_enabled: g.hotel_hold_reminders_enabled ? 1 : 0,
    hotel_hold_reminder_email_enabled: g.hotel_hold_reminder_email_enabled ? 1 : 0,
    hotel_hold_reminder_milestones: normalizeHoldReminderMilestones(g.hotel_hold_reminder_milestones),
    hotel_hold_final_reminder_minutes: Math.max(1, Math.trunc(toNumber(g.hotel_hold_final_reminder_minutes, 15))),
    tbo_hold_lcd_buffer_days: Math.max(0, Math.trunc(toNumber(g.tbo_hold_lcd_buffer_days, 1))),
    hotel_choose_rate_reuse_minutes: g.hotel_choose_rate_reuse_minutes,
    same_city_hotspot_rank_enabled: g.same_city_hotspot_rank_enabled ? 1 : 0,
    same_city_hotspot_max_rank: Math.max(1, Math.trunc(toNumber(g.same_city_hotspot_max_rank, 30))),
    same_city_hotspot_base_increment: Math.max(1, Math.trunc(toNumber(g.same_city_hotspot_base_increment, 10))),
    same_city_hotspot_distribution_mode: String(g.same_city_hotspot_distribution_mode || "BALANCED").toUpperCase(),

    extrabed_rate_percentage: g.extrabed_rate_percentage,
    childwithbed_rate_percentage: g.childwithbed_rate_percentage,
    childnobed_rate_percentage: g.child_nobed_rate_percentage,

    hotel_margin: g.hotel_margin_in_percentage,
    hotel_margin_gst_type: g.hotel_margin_gst_type,
    hotel_margin_gst_percentage: g.hotel_margin_gst_percentage,

    itinerary_distance_limit: g.itinerary_distance_limit,
    allowed_km_limit_per_day: g.allowed_km_per_day,
    itinerary_common_buffer_time: normalizeTime(g.common_buffer_time),

    itinerary_travel_by_flight_buffer_time: normalizeTime(g.flight_buffer_time),
    itinerary_travel_by_train_buffer_time: normalizeTime(g.train_buffer_time),
    itinerary_travel_by_road_buffer_time: normalizeTime(g.road_buffer_time),

    itinerary_break_time: g.journey_start_text,
    itinerary_hotel_start: g.between_day_start_text,
    itinerary_hotel_return: g.between_day_end_text,
    hotel_terms_condition: g.hotel_terms_condition,
    vehicle_terms_condition: g.vehicle_terms_condition,
    hotel_voucher_terms_condition: g.hotel_voucher_terms,
    vehicle_voucher_terms_condition: g.vehicle_voucher_terms,

    itinerary_local_speed_limit: g.local_travel_speed_limit,
    itinerary_outstation_speed_limit: g.outstation_travel_speed_limit,
    site_seeing_restriction_km_limit: g.site_seeing_km_limit,

    itinerary_additional_margin_percentage: g.additional_margin_percentage,
    itinerary_additional_margin_day_limit: g.additional_margin_day_limit,
    agent_referral_bonus_credit: g.referral_bonus_credit,

    site_title: g.site_title,
    company_name: g.company_name,
    company_address: g.address,
    company_pincode: g.pincode,
    company_gstin_no: g.gstin_no,
    company_pan_no: g.pan_no,
    company_contact_no: g.contact_no,
    company_email_id: g.email_id,

    cc_email_id: g.cc_email_id,
    default_hotel_voucher_email_id: g.hotel_voucher_email,
    default_vehicle_voucher_email_id: g.vehicle_voucher_email,
    default_accounts_email_id: g.accounts_email,

    hotel_hsn: g.hotel_hsn,
    vehicle_hsn: g.vehicle_hsn,
    service_component_hsn: g.guide_hotspot_activity_hsn,

    company_logo: g.logo_path,
    company_cin: g.cin_number,

    youtube_link: g.youtube_link,
    facebook_link: g.facebook_link,
    instagram_link: g.instagram_link,
    linkedin_link: g.linkedin_link,

    bank_acc_holder_name: g.account_holder_name,
    bank_acc_no: g.account_number,
    bank_ifsc_code: g.ifsc_code,
    bank_name: g.bank_name,
    branch_name: g.branch_name,
  };
};

const toState = (s: StateDTO): State => {
  const id = s.id ?? s.country_id ?? "";
  const name = String(s.name ?? "").trim();

  return {
    id: String(id),
    name,
    countryId: typeof s.country_id === "number" ? s.country_id : undefined,
    vehicleOngroundSupportNumber: s.vehicle_onground_support_number ?? null,
    vehicleEscalationCallNumber: s.vehicle_escalation_call_number ?? null,
  };
};

const toStateConfig = (r: StateConfigDTO): StateConfig => {
  return {
    stateId: String(r.stateId ?? ""),
    countryId: typeof r.countryId === "number" ? r.countryId : r.countryId != null ? Number(r.countryId) : null,
    stateName: String(r.stateName ?? "").trim(),
    vehicleOngroundSupportNumber: r.vehicleOngroundSupportNumber ?? null,
    vehicleEscalationCallNumber: r.vehicleEscalationCallNumber ?? null,
  };
};

// ---------- Base paths ----------

const GLOBAL_BASE = "/global-settings";

// ---------- Main service (rolePermissionService-style) ----------

export const globalSettingsService = {
  /**
   * GET /global-settings
   * Returns the single global settings row.
   */
  async get(): Promise<GlobalSettings> {
    const res = (await api(GLOBAL_BASE)) as OneResponseDTO<GlobalSettingsDTO>;
    const dto = unwrapOne(res);
    return toGlobalSettings(dto);
  },

  /**
   * PUT /global-settings
   * Body: mapped GlobalSettings → dvi_global_settings columns.
   */
  async update(payload: GlobalSettings, automaticHotspotAiEnabled?: boolean, blockOyoHotels?: boolean, serviceMarginConfig?: ServiceMarginConfig): Promise<GlobalSettings> {
    const body = {
      ...fromGlobalSettings(payload),
      ...(serviceMarginConfig !== undefined && { dvi_service_margin_config: serviceMarginConfig }),
      ...(automaticHotspotAiEnabled !== undefined && { automatic_hotspot_ai_enabled: automaticHotspotAiEnabled }),
      ...(blockOyoHotels !== undefined && { block_oyo_hotels: blockOyoHotels }),
    };
    const res = (await api(GLOBAL_BASE, {
      method: "PUT",
      body,
    })) as OneResponseDTO<GlobalSettingsDTO>;

    const dto = unwrapOne(res);
    if (serviceMarginConfig !== undefined && !dto.dvi_service_margin_config) throw new Error("Backend did not return the saved margin configuration.");
    return toGlobalSettings(dto);
  },

  /**
   * GET /global-settings/states
   * Optional ?countryId=
   */
  async listStates(countryId?: number): Promise<State[]> {
    const query =
      typeof countryId === "number" && !Number.isNaN(countryId)
        ? `?countryId=${countryId}`
        : "";
    const res = (await api(`${GLOBAL_BASE}/states${query}`)) as ListResponseDTO<StateDTO>;
    const { rows } = unwrapList(res);
    return rows.map(toState);
  },

  /**
   * GET /global-settings/state-config?stateId=XX
   * Fetch current on-ground / escalation numbers for a state.
   */
  async getStateConfig(stateId: string | number): Promise<StateConfig> {
    const res = (await api(
      `${GLOBAL_BASE}/state-config?stateId=${encodeURIComponent(String(stateId))}`,
    )) as OneResponseDTO<StateConfigDTO>;
    const dto = unwrapOne(res);
    return toStateConfig(dto);
  },

  /**
   * PUT /global-settings/state-config
   * Body: { stateId, vehicleOngroundSupportNumber?, vehicleEscalationCallNumber? }
   */
    async updateStateConfig(payload: StateConfigUpdatePayload): Promise<StateConfig> {
    const res = (await api(`${GLOBAL_BASE}/state-config`, {
      method: "PUT",
      body: {
        stateId: payload.stateId,
        vehicleOngroundSupportNumber:
          payload.vehicleOngroundSupportNumber ?? null,
        vehicleEscalationCallNumber:
          payload.vehicleEscalationCallNumber ?? null,
      },
    })) as OneResponseDTO<StateConfigDTO>;

    const dto = unwrapOne(res);
    return toStateConfig(dto);
  },

  

   async listExtraMarginVendors(): Promise<
    ExtraMarginVendorOption[]
  > {
    const res = (await api(
      `${GLOBAL_BASE}/extra-margin-vendors`,
    )) as ListResponseDTO<ExtraMarginVendorOption>;

    const { rows } = unwrapList(res);

    return rows;
  },

  async listExtraMarginRules(): Promise<ExtraMarginRule[]> {
    const res = (await api(
      `${GLOBAL_BASE}/extra-margin-rules`,
    )) as ListResponseDTO<ExtraMarginRule>;

    const { rows } = unwrapList(res);

    return rows;
  },
  async createExtraMarginRule(
    payload: ExtraMarginRuleInput,
  ): Promise<ExtraMarginRule> {
    return (await api(
      `${GLOBAL_BASE}/extra-margin-rules`,
      {
        method: "POST",
        body: payload,
      },
    )) as ExtraMarginRule;
  },

  async updateExtraMarginRule(
    ruleId: number,
    payload: ExtraMarginRuleInput,
  ): Promise<ExtraMarginRule> {
    return (await api(
      `${GLOBAL_BASE}/extra-margin-rules/${ruleId}`,
      {
        method: "PUT",
        body: payload,
      },
    )) as ExtraMarginRule;
  },

  async deleteExtraMarginRule(
    ruleId: number,
  ): Promise<void> {
    await api(
      `${GLOBAL_BASE}/extra-margin-rules/${ruleId}`,
      {
        method: "DELETE",
      },
    );
  },
};

// ---------- Named helpers (so GlobalSettings.tsx can import functions directly) ----------

export async function getGlobalSettings(): Promise<GlobalSettings> {
  return globalSettingsService.get();
}

export async function updateGlobalSettings(payload: GlobalSettings, automaticHotspotAiEnabled?: boolean, blockOyoHotels?: boolean, serviceMarginConfig?: ServiceMarginConfig): Promise<GlobalSettings> {
  return globalSettingsService.update(payload, automaticHotspotAiEnabled, blockOyoHotels, serviceMarginConfig);
}

export async function getStates(countryId?: number): Promise<State[]> {
  return globalSettingsService.listStates(countryId);
}

export async function getStateConfig(stateId: string | number): Promise<StateConfig> {
  return globalSettingsService.getStateConfig(stateId);
}

export async function updateStateConfig(
  payload: StateConfigUpdatePayload,
): Promise<StateConfig> {
  return globalSettingsService.updateStateConfig(payload);
}

export async function getExtraMarginVendors(): Promise<
  ExtraMarginVendorOption[]
> {
  return globalSettingsService.listExtraMarginVendors();
}

export async function getExtraMarginRules(): Promise<
  ExtraMarginRule[]
> {
  return globalSettingsService.listExtraMarginRules();
}

export async function createExtraMarginRule(
  payload: ExtraMarginRuleInput,
): Promise<ExtraMarginRule> {
  return globalSettingsService.createExtraMarginRule(
    payload,
  );
}

export async function updateExtraMarginRule(
  ruleId: number,
  payload: ExtraMarginRuleInput,
): Promise<ExtraMarginRule> {
  return globalSettingsService.updateExtraMarginRule(
    ruleId,
    payload,
  );
}

export async function deleteExtraMarginRule(
  ruleId: number,
): Promise<void> {
  return globalSettingsService.deleteExtraMarginRule(
    ruleId,
  );
}
