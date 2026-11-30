import type { ItineraryHotelRow } from "../itinerary-details.types";

export type ClipboardHotelRowsByGroup = Record<
  number,
  ItineraryHotelRow[]
>;

const hotelRowsByQuote = new Map<
  string,
  ClipboardHotelRowsByGroup
>();

export function publishClipboardHotelListRows(
  quoteId: string,
  rows: ClipboardHotelRowsByGroup,
): () => void {
  const key = String(quoteId || "").trim();

  if (!key) return () => {};

  hotelRowsByQuote.set(key, rows);

  return () => {
    // Do not remove a newer snapshot for the same quote.
    if (hotelRowsByQuote.get(key) === rows) {
      hotelRowsByQuote.delete(key);
    }
  };
}

export function getClipboardHotelListRows(
  quoteId: string,
): ClipboardHotelRowsByGroup | null {
  return (
    hotelRowsByQuote.get(String(quoteId || "").trim()) ??
    null
  );
}

// DVI_MULTI_NIGHT_CLIPBOARD_SELECTION_V1
// Resolve the same selection used by the table, without changing its booking rows.
export function resolveClipboardHotelRows(
  rowsByGroup: Record<number, any[]>,
  selectedByGroup: Record<number, Record<string, any>>,
  userSelectedByGroup: Record<number, Record<string, any>> | undefined,
  getStayKey: (row: any) => string,
  findSelection: (selections: Record<string, any> | undefined, row: any, key: (row: any) => string) => any,
  getMealPlan: (row: any) => string,
  getRoomType: (row: any) => string,
  isOwnStay: (row: any) => boolean,
  requestedMealPlan: string,
): Record<number, any[]> {
  const normalize = (value: any) => String(value ?? '').trim().toLowerCase();
  const date = (row: any) => {
    const raw = String(row?.date || row?.startDate || row?.checkInDate || row?.routeDate || '').trim();
    const iso = raw.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    if (iso) return iso;
    const parts = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return parts ? parts[3] + '-' + parts[2].padStart(2, '0') + '-' + parts[1].padStart(2, '0') : '';
  };
  const route = (row: any) => Number(row?.itineraryRouteId || row?.routeId || row?.route_id || 0);
  const name = (row: any) => String(row?.hotelName || row?.hotel_name || row?.name || '').trim();
  const real = (row: any) => Boolean(row && name(row) && !/^no hotels? available$|^-$|^own stay$/i.test(name(row)) && !isOwnStay(row));
  const blocked = (row: any) => row?.completeStayBookable === false || row?.hotelStayCompleteStayBookable === false ||
    ['UNAVAILABLE', 'NO_AVAILABILITY', 'NO_SUPPLIER_AVAILABILITY', 'NOT_BOOKABLE', 'USER_REMOVED'].includes(String(row?.selectionStatus || '').toUpperCase());
  const coverage = (row: any): number[] => {
    let snap = row?.selectedPriceSnapshot || row?.selected_price_snapshot || {};
    if (typeof snap === 'string') { try { snap = JSON.parse(snap); } catch { snap = {}; } }
    return [...new Set([route(row), ...[row?.routeIds, snap?.authoritativeRouteIds, snap?.completeStayRouteIds, snap?.routeIds]
      .flatMap(ids => Array.isArray(ids) ? ids : []).map(Number)].filter(id => Number.isFinite(id) && id > 0))];
  };
  const sameDestination = (a: any, b: any) => {
    const left = normalize(a?.destination || a?.destinationName);
    const right = normalize(b?.destination || b?.destinationName);
    return !left || !right || left === right;
  };
  const sameProperty = (a: any, b: any) => normalize(name(a)) === normalize(name(b)) && Boolean(name(a));
  const explicit = (row: any) => row?.isSelected === true || row?.selected === true || Number(row?.selectionId || 0) > 0 ||
    ['SELECTED', 'USER_SELECTED'].includes(String(row?.selectionStatus || row?.selectionOrigin || '').toUpperCase());
  const effective = (row: any) => {
    if (!real(row) || blocked(row)) return false;
    const meal = getMealPlan(row);
    return explicit(row) || (requestedMealPlan === 'MAP' && ['CP', 'EP'].includes(meal)) || !requestedMealPlan || !meal || meal === requestedMealPlan;
  };
  const output: Record<number, any[]> = {};
  Object.entries(rowsByGroup).forEach(([key, rows]) => {
    const group = Number(key);
    const selected = selectedByGroup[group];
    const userSelected = userSelectedByGroup?.[group];
    const candidates = [...Object.values(selected || {}), ...Object.values(userSelected || {}),
      ...rows.filter(row => row?.isDisplayOnlyFallback !== true && explicit(row))]
      .filter(row => effective(row) && (!Number(row?.groupType) || Number(row.groupType) === group));
    const linked = (row: any) => candidates.filter(candidate => {
      const rowRoute = route(row);
      return rowRoute > 0 && coverage(candidate).length > 1 && coverage(candidate).includes(rowRoute) &&
        sameDestination(candidate, row) && Boolean(date(candidate) && date(row) && date(candidate) < date(row));
    });
    output[group] = rows.map(row => {
      if (isOwnStay(row) || row?.completeStayBookable === false || row?.hotelStayCompleteStayBookable === false) return row;
      const exact = findSelection(selected, row, getStayKey) || findSelection(userSelected, row, getStayKey);
      let chosen = effective(exact) && (!Number(exact?.groupType) || Number(exact.groupType) === group) ? exact : undefined;
      let continuation = false;
      const links = row?.isDisplayOnlyFallback === true ? linked(row) : [];
      const uniqueLinks = links.length && links.every(candidate => sameProperty(candidate, links[0]) &&
        getRoomType(candidate) === getRoomType(links[0]) && getMealPlan(candidate) === getMealPlan(links[0]));
      if (!chosen && uniqueLinks) { chosen = links[0]; continuation = true; }
      if (!chosen) return row;
      // A per-day selection wins over the anchor. A repeated full-stay
      // projection carries no additional charge in clipboard-only totals.
      if (row?.isDisplayOnlyFallback === true && (date(chosen) < date(row) ||
        links.some(candidate => sameProperty(candidate, chosen) && getRoomType(candidate) === getRoomType(chosen) && getMealPlan(candidate) === getMealPlan(chosen)))) continuation = true;
      const resolvedDate = date(row);
      return {
        ...row,
        ...chosen,
        groupType: group,
        itineraryRouteId: route(row) || route(chosen),
        routeId: route(row) || route(chosen),
        date: resolvedDate || date(chosen),
        startDate: resolvedDate || date(chosen),
        day: row.day,
        dayNumber: row.dayNumber,
        destination: row.destination || chosen.destination,
        hotelName: name(chosen),
        roomType: getRoomType(chosen) || chosen.roomType || '',
        mealPlan: getMealPlan(chosen) || chosen.mealPlan || requestedMealPlan,
        isDisplayOnlyFallback: false,
        isSelected: true,
        selected: true,
        selectionStatus: 'SELECTED',
        selection: { ...(chosen.selection || {}), isSelected: true, selected: true, selectionStatus: 'SELECTED' },
        ...(continuation ? { totalHotelCost: 0, totalHotelTaxAmount: 0, totalPrice: 0, totalAmount: 0, pricePerNight: 0, perNightAmount: 0, taxAmount: 0 } : {}),
      };
    });
  });
  return output;
}
