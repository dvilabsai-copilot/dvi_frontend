import React, { useState } from "react";
import { FloatingHoverTooltip, getFloatingTooltipPosition } from "@/components/FloatingHoverTooltip";
import type { ItineraryHotelRow } from "../itinerary-details/itinerary-details.types";
import { getSavedTboMultiBatchStay } from "../itinerary-details/utils/tboMultiBatchBookingSelection.utils";
import { buildOfflineMealSummary, buildTboBatchMealSummary, buildTboFallbackMealSummary, getNightlyHotelSubtotal, selectOfflineMealBreakdown } from "./hotelMealBreakdown.utils";

const money = (value: unknown) => `₹ ${Number(value ?? 0).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Read an API field without deriving a replacement value in the browser. */
export const readApiNumber = (source: Record<string, unknown>, ...keys: string[]) => {
  for (const key of keys) {
    const value = numeric(source[key]);
    if (value !== null) return value;
  }
  return null;
};

/**
 * The API owns hotel pricing. This component deliberately only renders the
 * already-calculated row breakdown. The payable amount is owned by the API.
 */
export const HotelRowPriceTooltip: React.FC<{
  hotel: ItineraryHotelRow;
  grandTotal: number;
  roomCount?: number;
  extraBedCount?: number;
  childWithBedCount?: number;
  childWithoutBedCount?: number;
  hotelMarginPercentage?: number;
  routeDate?: string | null;
  children: React.ReactNode;
}> = ({ hotel, grandTotal, roomCount, extraBedCount = 0, childWithBedCount = 0, childWithoutBedCount = 0, hotelMarginPercentage = 0, routeDate, children }) => {
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const row = hotel as unknown as Record<string, unknown>;
  const rawSnapshot = row.selectedPriceSnapshot ?? row.selected_price_snapshot;
  let snapshot: Record<string, unknown> = {};
  if (rawSnapshot && typeof rawSnapshot === "object") {
    snapshot = rawSnapshot as Record<string, unknown>;
  } else if (typeof rawSnapshot === "string" && rawSnapshot.trim()) {
    try {
      const parsed = JSON.parse(rawSnapshot);
      if (parsed && typeof parsed === "object") snapshot = parsed as Record<string, unknown>;
    } catch {
      // The normalized API row remains the source when a snapshot is invalid.
    }
  }

  // Availability refreshes keep the old selection until the user accepts the
  // change, but the API places the freshly checked values in
  // pendingAvailabilityChange.option. Display that server response so a
  // valid supplement is not shown as zero while the acknowledgement is
  // pending. This still performs no calculation in the browser.
  const pendingChange = snapshot.pendingAvailabilityChange;
  const option = pendingChange && typeof pendingChange === "object" && "option" in pendingChange
    ? pendingChange.option
    : undefined;
  const pendingOption = option && typeof option === "object" ? option : null;
  const pricingSnapshot = pendingOption ? { ...snapshot, ...pendingOption } : snapshot;
  const provider = String(row.provider || '').trim().toLowerCase();
  const isVsr = provider === 'tbo' || provider === 'vsr' ||
    String(row.providerDisplayName || pricingSnapshot.providerDisplayName || '').trim().toLowerCase() === 'vsr';
  const batchStay = pendingOption
    ? getSavedTboMultiBatchStay(pendingOption as Record<string, unknown>)
    : getSavedTboMultiBatchStay(snapshot) ?? (row.isSelected === true ? getSavedTboMultiBatchStay(row) : null);
  const batchMeals = isVsr ? buildTboBatchMealSummary(batchStay) : null;
  const rawMealPlanBreakdown = row.mealPlanBreakdown ?? pricingSnapshot.mealPlanBreakdown;
  const mealPlanBreakdown = rawMealPlanBreakdown && typeof rawMealPlanBreakdown === 'object'
    ? rawMealPlanBreakdown as Record<string, unknown>
    : null;
  const mealPlanCode = String(
    row.mealPlanCode || row.mealPlan || pricingSnapshot.mealPlanCode || pricingSnapshot.mealPlan || '',
  ).trim();
  const readPositiveApiNumber = (...keys: string[]) => {
    for (const source of [row, pricingSnapshot]) {
      for (const key of keys) {
        const value = readApiNumber(source, key);
        if (value !== null && value > 0) return value;
      }
    }
    return null;
  };
  // The backend marks a TBO CP -> MAP conversion explicitly. Keep this
  // display API-owned: the browser only renders the supplied supplement
  // values and never derives dinner from the room price.
  const tboMapFallbackApplied = row.tboMapFallbackApplied === true ||
    pricingSnapshot.tboMapFallbackApplied === true;
  const tboMapFallbackTargetMealPlan = String(
    row.tboMapFallbackTargetMealPlan ||
    pricingSnapshot.tboMapFallbackTargetMealPlan ||
    mealPlanCode ||
    'MAP',
  ).trim().toUpperCase();
  const tboMapFallbackBreakfastRate = tboMapFallbackApplied
    ? readPositiveApiNumber('tboMapFallbackBreakfastRate', 'tboMapFallbackBreakfastPerPerson') ?? 0
    : 0;
  const tboMapFallbackBreakfastPerNight = tboMapFallbackApplied
    ? readPositiveApiNumber('tboMapFallbackBreakfastPerNight', 'tboMapFallbackBreakfastTotal') ?? 0
    : 0;
  const tboMapFallbackLunchRate = tboMapFallbackApplied
    ? readPositiveApiNumber('tboMapFallbackLunchRate', 'tboMapFallbackLunchPerPerson') ?? 0
    : 0;
  const tboMapFallbackLunchPerNight = tboMapFallbackApplied
    ? readPositiveApiNumber('tboMapFallbackLunchPerNight', 'tboMapFallbackLunchTotal') ?? 0
    : 0;
  const tboMapFallbackDinnerRate = tboMapFallbackApplied
    ? readPositiveApiNumber('tboMapFallbackDinnerRate', 'tboMapFallbackDinnerPerPerson') ?? 0
    : 0;
  const explicitFallbackDinnerComponent = tboMapFallbackApplied
    ? [row, pricingSnapshot]
        .map((source) => readApiNumber(source, 'tboMapFallbackDinnerComponentPerNight'))
        .find((value) => value !== null)
    : null;
  const fallbackMealPerNight = tboMapFallbackApplied
    ? readPositiveApiNumber('tboMapFallbackDinnerPerNight', 'tboMapFallbackDinnerTotal', 'totalHotelMealPlanCost', 'hotelMealPlanCost') ?? 0
    : 0;
  const tboMapFallbackDinnerPerNight = explicitFallbackDinnerComponent ?? Math.max(
    fallbackMealPerNight - tboMapFallbackBreakfastPerNight - tboMapFallbackLunchPerNight,
    0,
  );
  const selectedOfflineMeal = provider === 'offline'
    ? selectOfflineMealBreakdown({
        aggregate: mealPlanBreakdown,
        nightlyBreakdown: pricingSnapshot.nightlyMealPlanBreakdown ?? row.nightlyMealPlanBreakdown,
        nightlyRates: pricingSnapshot.nightlyRates ?? row.nightlyRates,
        routeDate: routeDate ?? row.routeDate ?? row.date ?? row.checkInDate,
      })
    : null;
  const offlineMealSummary = provider === 'offline'
    ? buildOfflineMealSummary(mealPlanCode, selectedOfflineMeal?.breakdown ?? null, selectedOfflineMeal?.scope)
    : null;
  const fallbackMealSummary = tboMapFallbackApplied
    ? buildTboFallbackMealSummary({
        planCode: tboMapFallbackTargetMealPlan,
        breakfastRate: tboMapFallbackBreakfastRate,
        breakfastCostPerNight: tboMapFallbackBreakfastPerNight,
        lunchRate: tboMapFallbackLunchRate,
        lunchCostPerNight: tboMapFallbackLunchPerNight,
        dinnerRate: tboMapFallbackDinnerRate,
        dinnerCostPerNight: tboMapFallbackDinnerPerNight,
      })
    : null;
  const mealSummary = provider === 'offline' ? offlineMealSummary : fallbackMealSummary;
  // Multi-room category edits persist one authoritative record per physical
  // room. Aggregate these records only for presentation.
  const roomTypeBreakdown = Array.isArray(pricingSnapshot.roomTypeBreakdown)
    ? pricingSnapshot.roomTypeBreakdown.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    : [];
  const rawTboRoomNightBreakdown = row.tboRoomNightBreakdown ?? pricingSnapshot.tboRoomNightBreakdown;
  const requestedNight = String(routeDate ?? row.routeDate ?? row.date ?? row.checkInDate ?? '').slice(0, 10);
  const rawTboDates = Array.isArray(rawTboRoomNightBreakdown)
    ? new Set(rawTboRoomNightBreakdown.map((item) => String((item as Record<string, unknown>)?.date || '').slice(0, 10)).filter(Boolean))
    : new Set<string>();
  const tboRoomNightBreakdown = isVsr && Array.isArray(rawTboRoomNightBreakdown) &&
    (Boolean(requestedNight) || rawTboDates.size <= 1)
    ? rawTboRoomNightBreakdown.filter((item): item is Record<string, unknown> => (
        Boolean(item && typeof item === 'object') &&
        (!requestedNight || String(item.date || '').slice(0, 10) === requestedNight)
      ))
    : [];
  const groupedRoomTypes = Array.from(roomTypeBreakdown.reduce((groups, item) => {
    const name = String(item.roomType || item.roomTypeName || '').trim() || 'Room type';
    const group = groups.get(name) || {
      name, rooms: 0, roomCost: 0, roomRate: numeric(item.roomRate) ?? 0,
      extraBedCount: 0, extraBedCost: 0, extraBedRate: numeric(item.extraBedRate) ?? 0,
      childWithBedCount: 0, childWithBedCost: 0, childWithBedRate: numeric(item.childWithBedRate) ?? 0,
      childWithoutBedCount: 0, childWithoutBedCost: 0, childWithoutBedRate: numeric(item.childWithoutBedRate) ?? 0,
      subtotal: 0,
    };
    group.rooms += numeric(item.roomCount) ?? 1;
    group.roomCost += numeric(item.roomCost) ?? 0;
    group.extraBedCount += numeric(item.extraBedCount) ?? 0;
    group.extraBedCost += numeric(item.extraBedCost) ?? 0;
    group.childWithBedCount += numeric(item.childWithBedCount) ?? 0;
    group.childWithBedCost += numeric(item.childWithBedCost) ?? 0;
    group.childWithoutBedCount += numeric(item.childWithoutBedCount) ?? 0;
    group.childWithoutBedCost += numeric(item.childWithoutBedCost) ?? 0;
    group.subtotal += numeric(item.subtotal) ?? 0;
    groups.set(name, group);
    return groups;
  }, new Map<string, any>()).values());

  const read = (...keys: string[]) => {
    const rowValue = readApiNumber(row, ...keys);
    if (rowValue !== null && rowValue > 0) return rowValue;
    return readApiNumber(pricingSnapshot, ...keys) ?? rowValue;
  };
  // Persisted row adapters may contain a placeholder zero while the API's
  // authoritative calculated value is present in selectedPriceSnapshot.
  // Prefer that snapshot for aggregate financial fields; this only selects a
  // value supplied by the API and never derives a price in the browser.
  const readFinancial = (...keys: string[]) => {
    const rowValue = readApiNumber(row, ...keys);
    if (rowValue !== null && rowValue > 0) return rowValue;
    const snapshotValue = readApiNumber(pricingSnapshot, ...keys);
    return snapshotValue ?? rowValue;
  };
  // Offline and AxisRooms selections have a canonical occupancy breakdown in
  // selectedPriceSnapshot. Older row adapters can still expose flattened
  // aggregate fields from a previous calculation, so those fields must only
  // be used as a fallback when the selected snapshot has no specific amount.
  const readOccupancyCost = (snapshotKeys: string[], rowKeys: string[]) => {
    if (provider === 'offline' || provider === 'axisrooms') {
      const snapshotValue = readApiNumber(pricingSnapshot, ...snapshotKeys);
      if (snapshotValue !== null && snapshotValue > 0) return snapshotValue;
    }
    return read(...rowKeys);
  };
  const roomRate = read("roomRate", "room_rate");
  const roomCost = read("totalRoomCost", "total_room_cost");
  const extraBedRate = read("extraBedRate", "extra_bed_rate");
  const extraBedCost = readOccupancyCost(
    ["extraBedAmount", "extra_bed_amount", "totalExtraBedCost", "total_extra_bed_cost"],
    ["extraBedAmount", "extra_bed_amount", "totalExtraBedCost", "total_extra_bed_cost"],
  );
  const childWithBedRate = read("childWithBedRate", "child_with_bed_rate");
  const childWithBedCost = readOccupancyCost(
    ["childWithBedAmount", "child_with_bed_amount", "totalChildWithBedCost", "total_child_with_bed_cost"],
    ["totalChildWithBedCost", "total_child_with_bed_cost", "childWithBedAmount", "child_with_bed_amount"],
  );
  const childWithoutBedRate = read("childWithoutBedRate", "child_without_bed_rate");
  const childWithoutBedCost = readOccupancyCost(
    [
      "childWithoutBedAmount",
      "child_without_bed_amount",
      "extraChildAmount",
      "extra_child_amount",
      "totalChildWithoutBedCost",
      "total_child_without_bed_cost",
    ],
    ["childWithoutBedAmount", "child_without_bed_amount", "totalChildWithoutBedCost", "total_child_without_bed_cost"],
  );
  const marginPercentage = read("hotelMarginPercentage", "hotel_margin_percentage") ?? numeric(hotelMarginPercentage) ?? 0;
  // A persisted row can retain the old flattened margin while the selected
  // room-allocation snapshot already contains the authoritative aggregate.
  // For mixed-room selections, prefer that snapshot so the displayed margin
  // belongs to the same allocation as the total and grand total.
  const marginAmount = roomTypeBreakdown.length > 0
    ? readApiNumber(pricingSnapshot, "hotelMarginTotalAmount", "hotel_margin_total_amount", "hotelMarginAmount", "hotel_margin_amount")
    : readFinancial("hotelMarginTotalAmount", "hotel_margin_total_amount", "hotelMarginAmount", "hotel_margin_amount");
  // AxisRooms selection responses expose the API-calculated pre-margin total
  // as baseTotalPrice. It is the same direct value as hotelMarginBaseAmount;
  // never reconstruct it from the room/supplement lines here.
  const subtotal = readFinancial("hotelMarginBaseAmount", "hotel_margin_base_amount", "baseTotalPrice", "base_total_price", "subtotal", "hotelSubtotal", "hotel_subtotal");
  const tax = readFinancial("totalHotelTaxAmount", "total_hotel_tax_amount", "hotelTaxAmount", "hotel_tax_amount");
  const aggregateMealSummary = provider === 'offline'
    ? buildOfflineMealSummary(mealPlanCode, mealPlanBreakdown)
    : null;
  const nightlySubtotal = selectedOfflineMeal?.scope === 'night' && offlineMealSummary && aggregateMealSummary
    ? getNightlyHotelSubtotal({
        aggregateSubtotal: subtotal,
        roomCost,
        aggregateMealSubtotal: aggregateMealSummary.subtotal,
        nightlyMealSubtotal: offlineMealSummary.subtotal,
      })
    : null;
  // The table has already resolved the authoritative API-backed amount for
  // this exact row and passes it as grandTotal. Keep that value for ordinary
  // rows; a selected nightly meal snapshot is the one exception because the
  // row's persisted total can still be the complete-stay aggregate.
  const rowGrandTotal = numeric(grandTotal);
  const payable = nightlySubtotal !== null
    ? nightlySubtotal + (marginAmount ?? 0) + (tax ?? 0)
    : rowGrandTotal !== null && rowGrandTotal > 0
    ? rowGrandTotal
    : readFinancial("totalHotelCost", "total_hotel_cost", "totalPrice", "total_price", "selectedTotalPrice", "selected_total_price") ?? rowGrandTotal ?? 0;

  const hasTboRoomNightAmounts = tboRoomNightBreakdown.length > 0 &&
    tboRoomNightBreakdown.every((item) => (readApiNumber(item, 'allInAmount') ?? -1) >= 0);
  const hasTboFallbackAmounts = tboMapFallbackApplied && hasTboRoomNightAmounts &&
    tboRoomNightBreakdown.every((item) => (readApiNumber(item, 'payableAmount') ?? -1) >= 0);
  const supplierNightSubtotal = hasTboRoomNightAmounts
    ? tboRoomNightBreakdown.reduce((sum, item) => sum + Number(hasTboFallbackAmounts ? item.payableAmount : item.allInAmount), 0)
    : null;
  const matchesPayable = (base: number | null, additionalTax = 0) => base !== null && base > 0 &&
    Math.abs(Math.round((base + (marginAmount ?? 0) + additionalTax) * 100) - Math.round(payable * 100)) <= 1;
  const hasTboRoomNightBreakdown = matchesPayable(supplierNightSubtotal) || matchesPayable(supplierNightSubtotal, tax ?? 0);
  const hasTboFallbackRoomAmounts = hasTboRoomNightBreakdown && hasTboFallbackAmounts;
  const hasEqualRatesForDifferentOccupancies = hasTboRoomNightBreakdown &&
    new Set(tboRoomNightBreakdown.map((item) => JSON.stringify([
      item.adults, item.children, item.childrenAges || [],
    ]))).size > 1 &&
    new Set(tboRoomNightBreakdown.map((item) => readApiNumber(item, 'allInAmount'))).size === 1;

  // The supplier allocation can survive a change to the selected nightly price.
  // Use the selected API's pricing fields when that allocation no longer adds up.
  const hasConflictingVsrBreakdown = tboRoomNightBreakdown.length > 0 && !hasTboRoomNightBreakdown;
  const selectedVsrSubtotal = [subtotal, roomCost].find((amount) =>
    matchesPayable(amount) || matchesPayable(amount, tax ?? 0),
  ) ?? null;
  const displaySubtotal = hasTboRoomNightBreakdown ? supplierNightSubtotal
    : hasConflictingVsrBreakdown ? selectedVsrSubtotal : nightlySubtotal ?? subtotal;
  const displayRoomCost = hasConflictingVsrBreakdown
    ? !batchMeals && !tboMapFallbackApplied ? selectedVsrSubtotal : null
    : roomCost;
  const displayMargin = !hasConflictingVsrBreakdown || displaySubtotal !== null;
  const displayTax = tax !== null && tax > 0 && (
    hasTboRoomNightBreakdown || hasConflictingVsrBreakdown
      ? !matchesPayable(displaySubtotal) && matchesPayable(displaySubtotal, tax)
      : true
  );

  const count = (apiKeys: string[], fallback: number) => read(...apiKeys) ?? fallback;
  // The row's noOfRooms can be stale after a room/category edit. The count
  // supplied by the itinerary header is the current occupancy requirement.
  // Keep all monetary values API-owned; only use this authoritative count for
  // the label and the API-provided room-cost breakdown display.
  const rooms = Math.max(Number(roomCount || 1), 1);
  // Supplier/manual rows can expose roomRate as either a per-room or an
  // aggregate value. totalRoomCost is the authoritative aggregate for the
  // selected rooms, so derive only the display unit from it to keep the
  // equation mathematically consistent without changing payable amounts.
  const displayRoomRate = displayRoomCost !== null
    ? displayRoomCost / rooms
    : roomRate;
  const extraBeds = count(["extraBedCount", "extra_bed_count"], extraBedCount);
  const childrenWithBed = count(["childWithBedCount", "child_with_bed_count"], childWithBedCount);
  const childrenWithoutBed = count(["childWithoutBedCount", "child_without_bed_count"], childWithoutBedCount);
  const showOccupancyLine = (occupancyCount: number, occupancyCost: number | null) =>
    occupancyCount > 0 && occupancyCost !== null && !isVsr;
  const tooltipHeight = batchMeals
    ? 255 + batchMeals.groups.length * 52 + batchMeals.lines.length * 24
    : hasEqualRatesForDifferentOccupancies ? 440 : 280;
  const scrollable = Boolean(batchMeals) || hasEqualRatesForDifferentOccupancies;
  const positionTooltip = (x: number, y: number) =>
    setPosition(getFloatingTooltipPosition(x, y, 330, tooltipHeight));

  const show = (event: React.MouseEvent<HTMLElement>) => {
    positionTooltip(event.clientX, event.clientY);
  };

  return (
    <span
      className="cursor-help"
      tabIndex={0}
      onMouseEnter={show}
      onMouseMove={show}
      onMouseLeave={() => setPosition(null)}
      onFocus={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        positionTooltip(rect.right, rect.top);
      }}
      onBlur={() => setPosition(null)}
      aria-label="Show hotel price breakdown"
    >
      {children}
      {position && (
        <FloatingHoverTooltip left={position.left} top={position.top} className="w-[330px] max-w-[calc(100vw-24px)]" style={{ pointerEvents: "auto", ...(scrollable ? { maxHeight: `calc(100vh - ${position.top + 12}px)`, overflowY: "auto" } : {}) }}>
          <div className="space-y-2 text-xs">
             <div className="flex justify-between"><span>Total No. of Rooms</span><span>{rooms}</span></div>
             {hasEqualRatesForDifferentOccupancies && (
               <div className="whitespace-normal rounded-md bg-slate-50 p-2 text-slate-600">
                 <div className="font-medium">Combined quote · room allocations</div>
                 <p>VSR returned equal day rates for these different occupancies. Room amounts are allocated from the combined quote; separate room searches may return different prices.</p>
               </div>
             )}
             {hasTboRoomNightBreakdown && tboRoomNightBreakdown.map((item) => {
               const roomNumber = readApiNumber(item, 'roomNumber') ?? 0;
               const adults = readApiNumber(item, 'adults') ?? 0;
               const children = readApiNumber(item, 'children') ?? 0;
               const ages = Array.isArray(item.childrenAges)
                 ? item.childrenAges.map(Number).filter(Number.isFinite)
                 : [];
               const occupancy = [
                 adults > 0 ? `${adults} ${adults === 1 ? 'adult' : 'adults'}` : '',
                 children > 0
                   ? `${children} ${children === 1 ? 'child' : 'children'}${ages.length ? `, age${ages.length === 1 ? '' : 's'} ${ages.join(', ')}` : ''}`
                   : '',
               ].filter(Boolean).join(' + ');
               return (
                 <div key={`${String(item.date)}-${roomNumber}`} className="space-y-1 border-t border-gray-100 pt-2 first:border-t-0 first:pt-0">
                   <div className="flex justify-between gap-4 font-medium">
                     <span>Room {roomNumber}{occupancy ? ` · ${occupancy}` : ''}</span>
                     <span className="shrink-0 text-right tabular-nums">{money(hasTboFallbackRoomAmounts ? item.payableAmount : item.allInAmount)}</span>
                   </div>
                   {hasTboFallbackRoomAmounts && <>
                     <div className="flex justify-between"><span>Room rate</span><span>{money(item.allInAmount)}</span></div>
                     {readApiNumber(item, 'fallbackBreakfastAmount') !== null && Number(item.fallbackBreakfastAmount) > 0 && <div className="flex justify-between"><span>Breakfast</span><span>{tboMapFallbackBreakfastRate > 0 ? `${Number((Number(item.fallbackBreakfastAmount) / tboMapFallbackBreakfastRate).toFixed(2))} × ${money(tboMapFallbackBreakfastRate)} = ` : ''}{money(item.fallbackBreakfastAmount)}</span></div>}
                     {readApiNumber(item, 'fallbackLunchAmount') !== null && Number(item.fallbackLunchAmount) > 0 && <div className="flex justify-between"><span>Lunch</span><span>{money(item.fallbackLunchAmount)}</span></div>}
                     {readApiNumber(item, 'fallbackDinnerAmount') !== null && Number(item.fallbackDinnerAmount) > 0 && <div className="flex justify-between"><span>Dinner</span><span>{money(item.fallbackDinnerAmount)}</span></div>}
                     <div className="flex justify-between border-t border-gray-100 pt-1 font-semibold"><span>Room total</span><span>{money(item.payableAmount)}</span></div>
                   </>}
                 </div>
               );
             })}
             {!hasTboRoomNightBreakdown && !hasConflictingVsrBreakdown && groupedRoomTypes.map((group) => (
               <div key={group.name} className="space-y-1 border-t border-gray-100 pt-2 first:border-t-0 first:pt-0">
                 <div className="flex justify-between font-semibold"><span>{group.name}</span><span>{group.rooms} {group.rooms === 1 ? 'room' : 'rooms'}</span></div>
                 <div className="flex justify-between"><span>Room Cost</span><span>{group.rooms} x {money(group.roomCost / Math.max(group.rooms, 1))} = {money(group.roomCost)}</span></div>
                 {showOccupancyLine(group.extraBedCount, group.extraBedCost) && <div className="flex justify-between"><span>Extra Bed Cost</span><span>{group.extraBedCount} x {money(group.extraBedRate)} = {money(group.extraBedCost)}</span></div>}
                 {showOccupancyLine(group.childWithBedCount, group.childWithBedCost) && <div className="flex justify-between"><span>With Bed Cost</span><span>{group.childWithBedCount} x {money(group.childWithBedRate)} = {money(group.childWithBedCost)}</span></div>}
                 {showOccupancyLine(group.childWithoutBedCount, group.childWithoutBedCost) && <div className="flex justify-between"><span>Without Bed Cost</span><span>{group.childWithoutBedCount} x {money(group.childWithoutBedRate)} = {money(group.childWithoutBedCost)}</span></div>}
                 <div className="flex justify-between font-medium"><span>Subtotal</span><span>{money(group.subtotal)}</span></div>
               </div>
             ))}
             {!hasTboRoomNightBreakdown && (hasConflictingVsrBreakdown || groupedRoomTypes.length === 0) && <>
            {displayRoomCost !== null && <div className="flex justify-between"><span>Room Cost</span><span>{rooms} × {money(displayRoomRate ?? 0)} = {money(displayRoomCost)}</span></div>}
            {showOccupancyLine(extraBeds, extraBedCost) && <div className="flex justify-between"><span>Extra Bed Cost</span><span>{extraBeds} × {money(extraBedRate ?? 0)} = {money(extraBedCost)}</span></div>}
            {showOccupancyLine(childrenWithBed, childWithBedCost) && <div className="flex justify-between"><span>With Bed Cost</span><span>{childrenWithBed} × {money(childWithBedRate ?? 0)} = {money(childWithBedCost)}</span></div>}
            {showOccupancyLine(childrenWithoutBed, childWithoutBedCost) && <div className="flex justify-between"><span>Without Bed Cost</span><span>{childrenWithoutBed} × {money(childWithoutBedRate ?? 0)} = {money(childWithoutBedCost)}</span></div>}
             </>}
             {batchMeals && (
               <section aria-label="VSR meal breakdown by room group" className="space-y-2 whitespace-normal rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5">
                 <div className="font-semibold">{pendingOption ? 'Proposed VSR meals by room group' : 'VSR meals by room group'}</div>
                 <ul className="space-y-1.5">
                   {batchMeals.groups.map((group, index) => (
                     <li key={index}>
                       <div className="font-medium">
                         {group.rooms} × {group.roomType} · {group.guests} {group.guests === 1 ? 'guest' : 'guests'}
                       </div>
                       <div className="text-gray-600">
                         {group.supplierMeal}{group.addedMeals && ` · ${group.addedMeals} added by DVI`}
                       </div>
                     </li>
                   ))}
                 </ul>
                 {batchMeals.lines.map((line) => (
                   <div key={line.key} className="flex justify-between gap-3">
                     <span>DVI {line.key} / night</span>
                     <span className="text-right tabular-nums">
                       {line.guests > 0 && line.rate ? `${line.guests} guests × ${money(line.rate)} = ` : ''}{money(line.amount)}
                     </span>
                   </div>
                 ))}
                 {batchMeals.planCode !== 'EP' && !batchMeals.breakfastAdded && (
                   <div className="flex justify-between gap-3"><span>DVI breakfast / night</span><span>{money(0)}</span></div>
                 )}
                 <div className="flex justify-between gap-3 border-t border-gray-200 pt-1 font-medium">
                   <span className="shrink-0">Final meal plan</span>
                   <span className="text-right">
                     {batchMeals.planCode} · {batchMeals.planName}
                     {batchMeals.planCode !== 'EP' && ` for ${batchMeals.totalGuests} guests`}
                   </span>
                 </div>
               </section>
             )}
             {!batchMeals && mealSummary && !hasTboFallbackRoomAmounts && <div aria-label="Meal plan cost breakdown" className="space-y-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5">
               {mealSummary.lines.map((line) => <div key={line.key} className="flex justify-between gap-4"><span>{line.label}</span><span className="shrink-0 text-right tabular-nums">{line.quantity && line.rate ? `${line.quantity} × ${money(line.rate)} = ` : ''}{money(line.amount)}</span></div>)}
               <div className="flex justify-between gap-4 border-t border-gray-200 pt-1 font-medium">
                 <span>Meal Plan ({mealSummary.planCode}){mealSummary.scope === 'night' ? ' / Night' : ''}</span>
                 <span className="shrink-0 text-right tabular-nums">{mealSummary.included ? 'Included' : money(mealSummary.subtotal)}</span>
               </div>
             </div>}
             {displaySubtotal !== null && <div className="flex justify-between gap-4 border-t border-gray-200 pt-2 font-semibold"><span>Total</span><span className="shrink-0 text-right tabular-nums">{money(displaySubtotal)}</span></div>}
            {displayMargin && marginAmount !== null && <div className="flex justify-between gap-4"><span>Hotel Margin ({marginPercentage}%)</span><span className="shrink-0 text-right tabular-nums">{money(marginAmount)}</span></div>}
            {displayTax && <div className="flex justify-between gap-4"><span>Service Tax</span><span className="shrink-0 text-right tabular-nums">{money(tax)}</span></div>}
            <div className="flex justify-between gap-4 border-t border-gray-200 pt-2 font-semibold text-[#d546ab]"><span>Grand Total</span><span className="shrink-0 text-right tabular-nums">{money(payable)}</span></div>
          </div>
        </FloatingHoverTooltip>
      )}
    </span>
  );
};

export default HotelRowPriceTooltip;
