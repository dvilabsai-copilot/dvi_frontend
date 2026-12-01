import type { HotelRoomDetail } from './hotelList.types';

export function getTboSupplierCodeFromRate(rate: HotelRoomDetail): string {
  return [rate.searchReference, rate.bookingCode, rate.rateOptionId]
    .map(reference => String(reference || '').trim().match(/^(\d+)!TB!/i)?.[1])
    .find(Boolean) || '';
}

export function getVerifiedTboRatePropertyCode(rate: HotelRoomDetail): string {
  const propertyCode = String(rate.providerHotelCode || rate.hotelCode || '').trim();
  const supplierCode = getTboSupplierCodeFromRate(rate);
  // A trusted alias is per rate. For ordinary rates the token must still
  // identify the displayed property before that rate can be used on its card.
  if (propertyCode && supplierCode && supplierCode === rate.tboAvailabilityHotelCode) {
    return propertyCode;
  }
  return supplierCode || propertyCode;
}
