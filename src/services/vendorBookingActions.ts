import { api } from '@/lib/api';

export type VendorBookingVehicle = {
  vehicleId: number;
  vendorId: number;
  vendorVehicleTypeId: number;
  vehicleTypeTitle: string;
  registrationNumber: string;
  isAvailable: boolean;
  isAssignedToCurrent: boolean;
  availability: string;
  driverId: number | null;
  driverName: string;
};

export type VendorBookingDriver = {
  driverId: number;
  name: string;
  mobile: string;
  label: string;
  vendorVehicleTypeId: number;
  isAvailable: boolean;
  isAssignedToCurrent: boolean;
  availability: string;
};

export type VendorBookingVoucher = {
  id: number;
  bookingStatus: number;
  reservationNo: string;
  vehicleTypeId: number;
};

// DVI_VENDOR_CONFIRM_WAITLIST_SEPARATE_V7
export type VendorBookingResponse = {
  eligibleId: number;
  voucherId: number | null;
  label: string;
  bookingStatus: number;
  waitlistReason: string;
  canRespond: boolean;
  error?: string;
};

export type VendorBookingWorkspace = {
  vendorId: number;
  vendorName: string;
  availabilityError?: string;
  // DVI_VENDOR_FLEET_DRIVER_V5
  driverAvailabilityError?: string;
  vehicles: VendorBookingVehicle[];
  drivers: VendorBookingDriver[];
  vouchers: VendorBookingVoucher[];
  bookingResponses: VendorBookingResponse[];
};

// DVI_VENDOR_CONFIRMED_DETAIL_V4
export type VendorConfirmedItineraryDetail = {
  confirmedPlanId: number;
  planId: number;
  bookingId: string;
  vendorName: string;
  primaryCustomer: string;
  // DVI_VENDOR_FULL_SAFE_DETAILS_V14 - Vendor-safe operational fields only.
  arrivalLocation: string;
  departureLocation: string;
  arrivalAt: string | null;
  departureAt: string | null;
  arrivalTransport: string;
  departureTransport: string;
  travellers: { adults: number; children: number; infants: number };
  totalDays: number;
  totalNights: number;
  specialInstructions: string;
  startDate: string;
  endDate: string;
  days: Array<{
    day: number; routeId: number; date: string | null; from: string; to: string;
    routeStartTime: string | null; routeEndTime: string | null; distanceKm: string | null;
    stops: Array<{ id: number; order: number; type: number; name: string; time: string | null; endTime: string | null; viaLocation: string | null; distanceKm: string | null }>;
    hotels: Array<{ name: string; location: string; checkIn: string | null; checkOut: string | null; rooms: number }>;
  }>;
};

const path = (planId: number) => `vendor-booking/${planId}`;

export const vendorBookingActions = {
  get: (planId: number, signal?: AbortSignal): Promise<VendorBookingWorkspace> =>
    api(path(planId), { auth: true, cache: 'no-store', redirectOnForbidden: false, signal }),

  getConfirmedItinerary: (confirmedPlanId: number, signal?: AbortSignal): Promise<VendorConfirmedItineraryDetail> =>
    api(`vendor-booking/confirmed/${confirmedPlanId}/itinerary`, { auth: true, cache: 'no-store', redirectOnForbidden: false, signal }),

  saveVehicle: (planId: number, vehicleId: number, vendorVehicleTypeId: number) =>
    api(`${path(planId)}/vehicle`, {
      method: 'POST', auth: true, redirectOnForbidden: false,
      body: { vehicleId, vendorVehicleTypeId },
    }),

  saveDriver: (planId: number, driverId: number, vehicleId: number) =>
    api(`${path(planId)}/driver`, {
      method: 'POST', auth: true, redirectOnForbidden: false,
      body: { driverId, vehicleId },
    }),

  saveStatus: (planId: number, eligibleId: number, status: 'confirmed' | 'waitlist', reason: string) =>
    api(`${path(planId)}/status`, {
      method: 'POST', auth: true, redirectOnForbidden: false,
      body: { eligibleId, status, reason },
    }),
};
