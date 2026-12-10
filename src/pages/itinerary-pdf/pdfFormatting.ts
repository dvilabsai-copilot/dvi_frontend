/** Pure formatting and selection rules shared by DVI's A4 itinerary exporter. */

export type HotelPriceInput = {
  groupType: number;
  hotelCost?: number | null;
  totalAmount?: number | null;
  vehicleCost?: number | null;
  totalPackageCost?: number | null;
};

export function plainPdfText(value: unknown): string {
  const source = String(value ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/(?:p|div|h[1-6]|li|tr)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, num: string) => String.fromCodePoint(parseInt(num, 16)))
    .replace(/\u00a0/g, " ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2192|\u2794/g, " to ")
    .replace(/\u20b9/g, "Rs. ")
    .replace(/[\t ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return source;
}

export function readableMoney(value: unknown): string {
  const amount = Number(value ?? 0);
  return (Number.isFinite(amount) ? amount : 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPdfDate(value?: string | null): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "-";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return plainPdfText(raw);
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatPdfDateRange(value?: string | null): string {
  const parts = String(value ?? "").split(/\s+to\s+/i);
  return parts.length === 2
    ? `${formatPdfDate(parts[0])} - ${formatPdfDate(parts[1])}`
    : plainPdfText(value) || "-";
}

/** Null means default all recommendations; [] is an explicit invalid selection. */
export function selectedRecommendationIds(value: string | null): number[] | null {
  if (value === null) return null;
  const numbers = value.split(",").map((part) => Number(part.trim()));
  if (!numbers.length || numbers.some((num) => !Number.isInteger(num) || num < 1 || num > 4)) {
    throw new Error("Invalid hotel recommendations requested for PDF download.");
  }
  return [...new Set(numbers)];
}

/** Match the existing public PDF's issued/saved-total/vehicle/profit calculation. */
export function pdfHotelTotal(
  group: HotelPriceInput,
  issued: boolean,
  savedHotelTotal: unknown,
  savedVehicleTotal: number,
  savedProfit: number,
): number {
  if (issued && group.totalPackageCost != null) return Number(group.totalPackageCost);
  const savedHotel = Number(savedHotelTotal);
  const fallbackHotel = Number(group.hotelCost ?? group.totalAmount ?? 0);
  const hotel = Number.isFinite(savedHotel) && savedHotel > 0 ? savedHotel : fallbackHotel;
  const fallbackVehicle = Number(group.vehicleCost ?? 0);
  const vehicle = Number.isFinite(savedVehicleTotal) && savedVehicleTotal > 0 ? savedVehicleTotal : fallbackVehicle;
  const safe = (value: number) => Number.isFinite(value) ? value : 0;
  return Math.round(safe(hotel) + safe(vehicle) + safe(savedProfit));
}