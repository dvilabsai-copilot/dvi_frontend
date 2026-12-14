// Reconcile only an explicit guest-count edit against fresh route-eligible options.
import type { VehicleRow } from './createItinerary.utils';
import type { SimpleOption } from '@/services/itineraryDropdownsMock';

export type GuestVehicleRequest = { pax: number; vehicleSignature: string };

export function guestVehicleSignature(rows: VehicleRow[]): string {
  return JSON.stringify(rows.map(row => [row.id, row.vehicle_details_id ?? null, String(row.type), Number(row.count)]));
}

export function reconcileGuestVehicleSelection(
  rows: VehicleRow[], options: SimpleOption[], pax: number,
): VehicleRow[] {
  if (!Number.isSafeInteger(pax) || pax < 1 || !rows.length || !options.length) return rows;
  if (rows.some(row => !row.type || !Number.isSafeInteger(Number(row.count)) || Number(row.count) < 1)) return rows;
  const eligible = options.flatMap(option => {
    const capacity = option.capacity;
    return typeof capacity === 'number' && Number.isSafeInteger(capacity) && capacity > 0
      ? [{ id: String(option.id), capacity }] : [];
  }).sort((a, b) => a.capacity - b.capacity || a.id.localeCompare(b.id));
  const capacities = new Map(eligible.map(option => [option.id, option.capacity]));
  const current = rows.map(row => capacities.get(String(row.type)));
  // Do not guess the capacity of an existing vehicle or discard mixed selections.
  if (current.some(capacity => capacity === undefined)) return rows;
  const total = rows.reduce((sum, row, i) => sum + current[i]! * Number(row.count), 0);
  if (total >= pax) return rows;
  if (rows.length === 1) {
    const single = eligible.find(option => option.capacity >= pax);
    if (single) return [{ ...rows[0], type: single.id, count: 1 }];
    // Unknown capacity may conceal a suitable single vehicle.
    if (eligible.length !== options.length) return rows;
    const largest = eligible[eligible.length - 1];
    return largest ? [{ ...rows[0], type: largest.id, count: Math.ceil(pax / largest.capacity) }] : rows;
  }
  // Preserve a deliberately chosen mixed fleet; add only the required quantity.
  const index = current.reduce<number>((best, capacity, i) => capacity! > current[best]! ? i : best, 0);
  return rows.map((row, i) => i === index ? { ...row, count: Number(row.count) + Math.ceil((pax - total) / current[index]!) } : row);
}
