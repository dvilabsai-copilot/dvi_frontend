// Display-only: never recalculate tolls or allocate an unexplained difference.
export interface TollPlazaPreview {
  from: string;
  to: string;
  reason: string;
  estimatedTotal: number | null;
  plazas: Array<{ name: string; charge: number | null; note: string }>;
}

export interface TollDayInput {
  date?: string;
  dayLabel?: string;
  route?: string;
  tollCharges?: number | string | null;
  tollBreakupText?: string[];
  tollPlazaPreviews?: TollPlazaPreview[];
}

export interface TollBreakdownInput {
  tollCharges?: number | string | null;
  dayWisePricing?: TollDayInput[];
}

export interface TollLeg {
  label: string;
  paise: number;
}

export function toTollPaise(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const clean = String(value).replace(/,/g, "").trim();
  if (!clean || !/^-?\d+(?:\.\d+)?$/.test(clean)) return null;
  const amount = Number(clean);
  const paise = Math.round((Math.abs(amount) + Number.EPSILON) * 100) * Math.sign(amount);
  return Number.isSafeInteger(paise) ? paise : null;
}

function parseLeg(value: string): TollLeg | null {
  // DVI's existing API emits "Source → Destination - ₹ 275.00".
  // Match the final amount so hyphens and arrows within place names are preserved.
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(.+?)\s+-\s+(?:₹|Rs\.?|INR)\s*(-?[\d,]+(?:\.\d+)?)\s*$/u);
  if (!match) return null;
  const label = match[1].trim();
  const paise = toTollPaise(match[2]);
  return label && paise !== null ? { label, paise } : null;
}

export function buildVehicleTollBreakdown(vehicle: TollBreakdownInput) {
  const totalPaise = toTollPaise(vehicle.tollCharges);
  const days = (vehicle.dayWisePricing ?? []).map((day, index) => {
    const paise = toTollPaise(day.tollCharges);
    const notes = Array.isArray(day.tollBreakupText) ? day.tollBreakupText : [];
    const parsed = notes.map(parseLeg);
    const legs = parsed.filter((leg): leg is TollLeg => leg !== null);
    // The API may return a route aggregate or reconstruct the legs using the
    // current master. Only display the detail when it reconciles to the saved day.
    const detailMatches = paise !== null && notes.length > 0 &&
      legs.length === notes.length && legs.reduce((sum, leg) => sum + leg.paise, 0) === paise;
    return {
      label: day.dayLabel?.trim() || (day.date ? `Day ${index + 1} | ${day.date}` : `Day ${index + 1}`),
      route: day.route?.trim() || "",
      paise,
      legs: detailMatches ? legs : [],
      plazaPreviews: Array.isArray(day.tollPlazaPreviews) ? day.tollPlazaPreviews : [],
    };
  });
  const knownPaise = days.reduce((sum, day) => sum + (day.paise ?? 0), 0);
  const allDaysKnown = days.length > 0 && days.every((day) => day.paise !== null);
  const dayTotalPaise = allDaysKnown ? knownPaise : null;
  const differencePaise = totalPaise !== null && dayTotalPaise !== null
    ? totalPaise - dayTotalPaise : null;
  return { totalPaise, days, knownPaise, dayTotalPaise, differencePaise };
}
