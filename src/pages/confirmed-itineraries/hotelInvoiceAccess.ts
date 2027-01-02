import { USER_ROLES } from '../../constants/systemRoles';

export function canViewHotelInvoice(role: number, impersonating: boolean): boolean {
  return !impersonating && (role === USER_ROLES.ADMIN || role === USER_ROLES.ACCOUNTS);
}

export function hasConfirmedHotelInvoice(
  itinerary: { itinerary_preference?: number; confirmed_itinerary_plan_ID?: number | null },
): boolean {
  const confirmedId = Number(itinerary.confirmed_itinerary_plan_ID);
  return [1, 2, 3].includes(Number(itinerary.itinerary_preference)) &&
    Number.isSafeInteger(confirmedId) && confirmedId > 0;
}
