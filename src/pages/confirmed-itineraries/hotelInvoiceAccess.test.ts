import { describe, expect, it } from 'vitest';
import { canViewHotelInvoice, hasConfirmedHotelInvoice } from './hotelInvoiceAccess';
import { USER_ROLES } from '../../constants/systemRoles';

describe('confirmed itinerary invoice access', () => {
  it('allows only Admin and Accounts to see the Invoice column', () => {
    for (const role of Object.values(USER_ROLES)) {
      expect(canViewHotelInvoice(role, false)).toBe(role === USER_ROLES.ADMIN || role === USER_ROLES.ACCOUNTS);
      expect(canViewHotelInvoice(role, true)).toBe(false);
    }
    expect(canViewHotelInvoice(0, false)).toBe(false);
  });
  it('shows a downloadable invoice for confirmed Hotel Only, Transport Only and Hotel + Transport bookings', () => {
    for (const preference of [1, 2, 3]) {
      expect(hasConfirmedHotelInvoice({ itinerary_preference: preference, confirmed_itinerary_plan_ID: 123 })).toBe(true);
    }
    expect(hasConfirmedHotelInvoice({ itinerary_preference: 99, confirmed_itinerary_plan_ID: 123 })).toBe(false);
    expect(hasConfirmedHotelInvoice({ itinerary_preference: 1, confirmed_itinerary_plan_ID: 0 })).toBe(false);
    expect(hasConfirmedHotelInvoice({ itinerary_preference: 3 })).toBe(false);
    expect(hasConfirmedHotelInvoice({ itinerary_preference: 2, confirmed_itinerary_plan_ID: 0 })).toBe(false);
    expect(hasConfirmedHotelInvoice({ itinerary_preference: 2 })).toBe(false);
  });
});
