// DVI_TE_HOTEL_ROOMS_COLUMN_V1: hide Stay N labels, show selected room count per search box.
import { useEffect, useState } from "react";
import { resolveUploadUrl } from "@/lib/api";
import { Building2, Check, Loader2, Search } from "lucide-react";
import { getHotelProviderDisplayName, replaceStaahBrandForDisplay } from "@/utils/hotelProviderDisplay";
import type { HotelSearchSectionSnapshot } from "./TravelExpertHotelSearch";
import { OnlineHotelBookingReview, type OnlineHotelReviewStay } from "./OnlineHotelBookingReview";

// DVI_TE_HOTELS_INLINE_SELECTION_V1
// This is a pre-itinerary supplier-availability preview. The real saved itinerary
// Hotel List's state, booking actions, and rate confirmation remain separate.

type Props = {
  searchRequestId: number;
  sectionIds: string[];
  snapshots: Record<string, HotelSearchSectionSnapshot>;
  bookingAgentId?: number | null;
};

type HotelData = Record<string, unknown>;

function asRecord(value: unknown): HotelData {
  return value && typeof value === "object" && !Array.isArray(value) ? value as HotelData : {};
}

function firstRecord(value: unknown): HotelData {
  return Array.isArray(value) && value.length ? asRecord(value[0]) : {};
}

// DVI_PR1003_REVIEW_FIX_V1: each property may have several independent room/rate choices.
function rateOptionsFor(hotel: HotelData): HotelData[] {
  const rates = Array.isArray(hotel.rateOptions)
    ? hotel.rateOptions.map(asRecord).filter((item) => Object.keys(item).length > 0)
    : [];
  return rates.length ? rates : [hotel];
}

function stringValue(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || "—";
}

function hotelImages(hotel: HotelData): string[] {
  const rows = [hotel, ...rateOptionsFor(hotel)];
  const candidates = rows.flatMap(row => [row.primaryImageUrl, row.imageUrl,
    ...(Array.isArray(row.images) ? row.images : [])]);
  return Array.from(new Set(candidates.flatMap(value => {
    const raw = typeof value === "string" ? value.trim() : stringValue(asRecord(value).url, asRecord(value).imageUrl);
    if (!raw || /^(null|undefined|none)$/i.test(raw)) return [];
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)) return [];
    return [resolveUploadUrl(raw)].filter(Boolean);
  })));
}

function roomType(hotel: HotelData): string {
  const firstRoom = firstRecord(hotel.roomTypes);
  const firstRate = firstRecord(hotel.rateOptions);
  const firstSelection = firstRecord(hotel.roomSelections);
  return stringValue(hotel.roomType, hotel.roomName, firstSelection.roomType, firstSelection.roomName,
    firstRoom.roomTypeName, firstRoom.roomName, firstRate.roomType, firstRate.roomName) || "Room type unavailable";
}

function amount(hotel: HotelData): { value: number; basis: "stay" | "night" | "unspecified"; currency: string } | null {
  const currency = stringValue(hotel.currency) || "INR";
  const total = Number(hotel.totalStayPrice || 0);
  if (Number.isFinite(total) && total > 0) return { value: total, basis: "stay", currency };
  const nightly = Number(hotel.pricePerNight || 0);
  if (Number.isFinite(nightly) && nightly > 0) return { value: nightly, basis: "night", currency };
  const unknown = Number(hotel.price || 0);
  if (Number.isFinite(unknown) && unknown > 0) return { value: unknown, basis: "unspecified", currency };
  return null;
}

function rateLabel(hotel: HotelData): string {
  const price = amount(hotel);
  if (!price) return stringValue(hotel.priceLabel) || "Rate on request";
  const formatted = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(price.value);
  return `${price.currency === "INR" ? "₹" : price.currency + " "}${formatted}${price.basis === "night" ? " / night" : price.basis === "stay" ? " / stay" : ""}`;
}

function isSelectable(hotel: HotelData): boolean {
  const allowed = (item: HotelData) => {
    const status = stringValue(item.availabilityStatus).toUpperCase();
    return item.isSelectable !== false && status !== "UNAVAILABLE" && status !== "RESTRICTED";
  };
  return rateOptionsFor(hotel).some((rate) => allowed({ ...hotel, ...rate }));
}

function messageFor(result: HotelSearchSectionSnapshot | null): string {
  if (!result) return "Waiting for availability search…";
  if (!result.city) return "Select a location for this hotel search box.";
  if (!result.checkIn || !result.checkOut || result.checkOut <= result.checkIn) return "Select valid Check-In and Check-Out dates.";
  if (result.status === "stale") return "Search settings changed. Click Search Hotels again to refresh results.";
  if (result.status === "error") return result.error || "Hotel availability could not be loaded.";
  if (result.status === "loading" || result.status === "waiting") return "Searching hotels…";
  if (!result.hotels.length) return "No hotels returned for this location and dates. Try another city, date, category or meal plan.";
  return "No selectable hotel is available for this location.";
}

function roomsLabel(result: HotelSearchSectionSnapshot | null): string {
  const count = result?.roomCount;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1) return "—";
  return `${count} Room${count === 1 ? "" : "s"}`;
}


// DVI_TE_HOTELS_REQUESTED_MEAL_IN_LIST_V1: keep the user's selected meal plan visible without claiming supplier confirmation.
function supplierMealPlan(hotel: HotelData): string {
  const rate = firstRecord(hotel.rateOptions);
  const room = firstRecord(hotel.rooms);
  const selection = firstRecord(hotel.roomSelections);
  const candidates = [hotel.mealPlan, hotel.mealType, hotel.MealPlan, rate.mealPlan,
    rate.mealType, selection.mealPlan, room.mealPlan, room.mealType];
  for (const value of candidates) {
    const plan = stringValue(value);
    if (plan && !/^(UNKNOWN|N\/?A|NOT PROVIDED|NONE|UNSPECIFIED|-|NULL)$/i.test(plan)) return plan;
  }
  return "";
}
function knownMealCode(value: string): string {
  const plan = String(value || "").trim().toUpperCase();
  const match = /^(MAP|CP|EP|AP)(?=$|[\s\-:()])/i.exec(plan);
  if (match) return match[1];
  if (/MODIFIED AMERICAN/.test(plan)) return "MAP";
  if (/CONTINENTAL PLAN|BREAKFAST ONLY/.test(plan)) return "CP";
  if (/EUROPEAN PLAN|ROOM ONLY/.test(plan)) return "EP";
  if (/AMERICAN PLAN|FULL BOARD/.test(plan)) return "AP";
  return plan;
}
function RequestedMealPlan({ hotel, requested }: { hotel: HotelData; requested?: string }) {
  const selected = String(requested || "").trim().toUpperCase();
  const supplier = supplierMealPlan(hotel);
  if (!selected) return <span>{supplier || "Not provided"}</span>;
  const agrees = supplier && knownMealCode(supplier) === knownMealCode(selected);
  return (
    <span className="block">
      <strong className="block font-semibold text-[#443b52]">{selected}</strong>
      {supplier ? (
        agrees
          ? <span className="block text-[11px] text-[#6c6076]">Supplier: {supplier}</span>
          : <span className="block text-[11px] text-amber-700">Requested; supplier lists {supplier}</span>
      ) : <span className="block text-[11px] text-amber-700">Requested · supplier not confirmed</span>}
    </span>
  );
}

function HotelPhoto({ hotel }: { hotel: HotelData }) {
  const [index, setIndex] = useState(0);
  const image = hotelImages(hotel)[index];
  return image ? <img src={image} onError={() => setIndex(current => current + 1)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center bg-violet-50 text-violet-400"><Building2 className="h-12 w-12" /></div>;
}

export function TravelExpertHotelResultsTable({ searchRequestId, sectionIds, snapshots, bookingAgentId }: Props) {
  const [active, setActive] = useState("primary");
  const [query, setQuery] = useState("");

  const [meal, setMeal] = useState("");
  const [stars, setStars] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [choices, setChoices] = useState<Record<string, { hotel: HotelData; snapshot: HotelSearchSectionSnapshot; index: number; rate: number }>>({});
  const [rates, setRates] = useState<Record<string, number>>({});
  const [reviewOpen, setReviewOpen] = useState(false);
  useEffect(() => { setReviewOpen(false); setActive("primary"); setChoices({}); setRates({}); setQuery(""); setMeal(""); setStars(""); setMaxPrice("");  }, [searchRequestId]);
  if (searchRequestId <= 0) return null;
  const rows = sectionIds.map(id => ({ id, result: snapshots[id]?.requestId === searchRequestId ? snapshots[id] : null }));
  const current = rows.find(row => row.id === active) || rows[0];
  if (!current) return null;
  const result = current.result;
  const validChoices = rows.flatMap(row => { const choice = choices[row.id]; return choice && row.result === choice.snapshot && row.result.status === "done" ? [{ ...choice, id: row.id }] : []; });
  const move = (id: string) => { setActive(id); setQuery(""); setMeal(""); setStars(""); setMaxPrice(""); };
  const hotels = result?.status === "done" ? result.hotels.map((raw, index) => {
    const hotel = asRecord(raw); const options = rateOptionsFor(hotel);
    const key = `${current.id}:${index}`;
    const rate = Math.min(rates[key] ?? Math.max(0, options.findIndex(item => isSelectable({ ...hotel, ...item, rateOptions: [] }))), options.length - 1);
    const rated = { ...hotel, ...options[rate], rateOptions: [] };
    return { hotel, rated, index, options, rate, key };
  }) : [];
  // Filter and sort by the same INR amount displayed on the hotel card.
  // Do not infer a stay total from a rate with an unspecified basis.
  const displayedPrice = (hotel: HotelData): number | null => {
    const rate = amount(hotel);
    return rate?.currency === "INR" ? rate.value : null;
  };
  const priceLimit = maxPrice.trim() === "" ? null : Number(maxPrice);
  const matchesPrice = (hotel: HotelData) => {
    if (priceLimit === null) return true;
    const price = displayedPrice(hotel);
    return Number.isFinite(priceLimit) && priceLimit >= 0 && price !== null && price <= priceLimit;
  };
  const visible = hotels.filter(({ hotel, rated }) => (!query || stringValue(hotel.hotelName).toLowerCase().includes(query.toLowerCase())) && (!meal || knownMealCode(supplierMealPlan(rated)) === meal) && (!stars || Number(hotel.starRating ?? hotel.rating) === Number(stars)) && matchesPrice(rated));
  visible.sort((a,b) => (displayedPrice(a.rated) ?? Infinity) - (displayedPrice(b.rated) ?? Infinity));
  const totals = validChoices.map(choice => amount(choice.hotel));
  const total = totals.every(x => x?.basis === "stay" && x.currency === "INR") ? totals.reduce((sum,x) => sum + (x?.value || 0),0) : null;
  const canReview = rows.length > 0 && validChoices.length === rows.length;
  const reviewStays: OnlineHotelReviewStay[] = validChoices.map(({ id, snapshot, hotel }) => ({
    id,
    city: snapshot.city,
    checkIn: formatDate(snapshot.checkIn),
    checkOut: formatDate(snapshot.checkOut),
    roomCount: snapshot.roomCount,
    occupancy: snapshot.occupancy,
    hotelName: replaceStaahBrandForDisplay(stringValue(hotel.hotelName)) || "Hotel",
    provider: getHotelProviderDisplayName(hotel.provider, hotel.providerDisplayName),
    roomType: roomType(hotel),
    requestedMeal: snapshot.requestedMealPlanCode,
    supplierMeal: supplierMealPlan(hotel),
    rate: rateLabel(hotel),
    checkout: { city: snapshot.city, checkIn: snapshot.checkIn, checkOut: snapshot.checkOut,
      provider: stringValue(hotel.provider), hotelCode: stringValue(hotel.providerHotelCode, hotel.hotelCode),
      roomType: roomType(hotel), mealPlan: knownMealCode(supplierMealPlan(hotel)), roomCount: snapshot.roomCount,
      adults: snapshot.occupancy?.adults, children: snapshot.occupancy?.children, infants: snapshot.occupancy?.infants,
      extraBeds: snapshot.extraBeds, categoryIds: snapshot.categoryIds,
      refundable: typeof hotel.isRefundable === "boolean" ? hotel.isRefundable : typeof hotel.IsRefundable === "boolean" ? hotel.IsRefundable : undefined },
  }));
  return <section className="mt-5 rounded-xl border bg-white p-4" aria-label="Hotel search results" data-dvi-te-hotel-results-table>
    <div className="mb-4 flex justify-between gap-2"><h3 className="font-bold">Select hotels for your stays</h3><span className="text-xs text-slate-500">Availability preview — not booked</span></div>
    <div className="mb-5 flex gap-3 overflow-x-auto pb-3" aria-label="Hotel destinations">
      {rows.map(({id,result},i) => <button key={id} type="button" aria-pressed={current.id === id} onClick={() => move(id)} className={`min-w-[220px] shrink-0 rounded-xl border p-3 text-left ${current.id === id ? "border-pink-500 bg-pink-50" : "border-slate-200"}`}><strong>Stay {i+1} · {result?.city || "Destination"}</strong><span className="block text-xs">{formatDate(result?.checkIn || "")} — {formatDate(result?.checkOut || "")}</span>{validChoices.some(c => c.id === id) && <span className="text-xs text-green-700">✓ Selected</span>}</button>)}
    </div>
    <div className="space-y-3">
      <div className="flex items-center gap-2 overflow-x-auto rounded-lg border border-pink-200 bg-pink-50/70 px-2 py-1.5" aria-label="Hotel filters">
        <h4 className="shrink-0 whitespace-nowrap text-sm font-bold text-[#54256e]">Hotels in {result?.city || "destination"}</h4>
        <div className="flex min-w-[440px] flex-1 items-center gap-1.5">
          <input aria-label="Hotel name" placeholder="Search hotels" className="h-8 w-0 min-w-[105px] flex-[1.3] rounded-lg border border-pink-200 bg-white px-2 text-xs focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-200" value={query} onChange={e => setQuery(e.target.value)} />
          <select aria-label="Category / rating" className="h-8 w-0 min-w-[95px] flex-1 rounded-lg border border-pink-200 bg-white px-2 text-xs font-medium text-[#54256e]" value={stars} onChange={e => setStars(e.target.value)}><option value="">All ratings</option>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n} star</option>)}</select>
          <select aria-label="Meal plan" className="h-8 w-0 min-w-[90px] flex-1 rounded-lg border border-pink-200 bg-white px-2 text-xs font-medium text-[#54256e]" value={meal} onChange={e => setMeal(e.target.value)}><option value="">All meals</option>{["EP","CP","MAP","AP"].map(m => <option key={m}>{m}</option>)}</select>
          <input aria-label="Maximum displayed price in INR" title="Maximum displayed INR price (per stay or per night as shown)" type="number" min="0" step="any" placeholder="Max price (₹)" className="h-8 w-0 min-w-[100px] flex-1 rounded-lg border border-pink-200 bg-white px-2 text-xs" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} />
          <button type="button" className="h-8 shrink-0 rounded-lg border border-pink-300 bg-pink-100 px-2 text-xs font-semibold text-pink-800 hover:bg-pink-200" onClick={() => {setQuery("");setStars("");setMeal("");setMaxPrice("");}}>Clear</button>
        </div>
      </div>
      <div className="min-w-0 space-y-3">
      {result?.status !== "done" || !hotels.length ? <p role="status" className="flex gap-2 p-4 text-sm">{(!result || result.status === "loading" || result.status === "waiting") && <Loader2 className="h-4 w-4 animate-spin" />}{messageFor(result)}</p> : !visible.length ? <p>No hotels match your filters.</p> : visible.map(({hotel,rated,index,options,rate,key}) => { const selected = validChoices.some(c => c.id === current.id && c.index === index && c.rate === rate); return <article key={key} className="grid overflow-hidden rounded-xl border sm:grid-cols-[160px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_165px]"><div className="min-h-36"><HotelPhoto key={JSON.stringify(hotelImages(hotel))} hotel={hotel}/></div><div className="space-y-2 p-3 text-sm"><h5 className="font-bold">{replaceStaahBrandForDisplay(hotel.hotelName) || "Hotel"}</h5><p className="text-xs text-slate-500">{stringValue(hotel.address)} {stringValue(hotel.rating) && ` · Rating ${stringValue(hotel.rating)}`}</p><p>{roomType(rated)} · {roomsLabel(result)}</p><RequestedMealPlan hotel={rated} requested={result?.requestedMealPlanCode}/><p className="text-xs">{getHotelProviderDisplayName(rated.provider,rated.providerDisplayName)}</p>{Array.isArray(hotel.amenities) && <p className="text-xs">{hotel.amenities.map(x => stringValue(x)).filter(Boolean).slice(0,5).join(" · ")}</p>}{options.length > 1 && <select aria-label="Choose room and rate" className="w-full rounded border p-1 text-xs" value={rate} onChange={e => setRates(old => ({...old,[key]:Number(e.target.value)}))}>{options.map((item,i) => <option key={i} value={i}>{roomType({...hotel,...item})} · {rateLabel({...hotel,...item})}</option>)}</select>}</div><div className="flex flex-col justify-center gap-2 border-t p-3 xl:border-l xl:border-t-0"><strong className="text-lg">{rateLabel(rated)}</strong><button type="button" disabled={!isSelectable(rated) || selected} className="rounded-full bg-pink-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50" onClick={() => { if (!result) return; setReviewOpen(false); setChoices(old => ({...old,[current.id]:{hotel:rated,snapshot:result,index,rate}})); const next = rows[rows.findIndex(r => r.id === current.id)+1]; if(next) move(next.id); }}>{selected ? "✓ Selected" : isSelectable(rated) ? "Select Hotel →" : "Unavailable"}</button></div></article>; })}</div>
    </div>
    <div className="sticky bottom-0 mt-4 rounded-xl border border-pink-200 bg-white p-3 shadow-md"><strong>{validChoices.length} of {rows.length} stays selected</strong><div className="flex flex-wrap gap-3 text-xs">{validChoices.map(c => <span key={c.id}><Check className="inline h-3 w-3"/> {stringValue(c.hotel.hotelName)} · {rateLabel(c.hotel)}</span>)}</div>{validChoices.length === rows.length && <p className="mt-2 font-semibold">{total === null ? "Final total calculated after supplier verification" : `Total stay price: ₹${total.toLocaleString("en-IN")}`}</p>}<div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{canReview ? "Review your selected stays and enter guest details." : "Choose a hotel for every stay to continue."}</p>
        <button type="button" disabled={!canReview} onClick={() => setReviewOpen(true)}
          className="rounded-full bg-[#5c24e5] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#4c1cc2] disabled:cursor-not-allowed disabled:opacity-50">
          Continue to Hotel Booking →
        </button>
      </div></div>
      {canReview && <OnlineHotelBookingReview
        key={JSON.stringify([bookingAgentId, searchRequestId, validChoices.map(c => [c.id, c.index, c.rate])])}
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        stays={reviewStays}
        total={total}
        agentId={bookingAgentId}
      />}
  </section>;
}
