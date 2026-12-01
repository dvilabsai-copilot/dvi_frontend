import { describe, expect, it } from 'vitest';
import {
  getHotelCardProviderDisplayName,
  getHotelProviderDisplayName,
  isDirectApiTboRate,
  isHoldableVsrRate,
  replaceHotelProviderBrandForDisplay,
  replaceStaahBrandForDisplay,
} from './hotelProviderDisplay';

describe('hotel card provider labels', () => {
  it.each(['staah', 'STAAH', 'StAaH', ' STAAH '])('displays %s as SH', (provider) => {
    expect(getHotelCardProviderDisplayName(provider)).toBe('SH');
    expect(getHotelProviderDisplayName(undefined, provider)).toBe('SH');
  });

  it('uses SH in supplier messages alongside existing provider labels', () => {
    expect(replaceHotelProviderBrandForDisplay('StAaH rates and TBO policies')).toBe('SH rates and VSR policies');
    expect(replaceStaahBrandForDisplay('staah_ROOM_MAPPING_FAILED')).toBe('SH_ROOM_MAPPING_FAILED');
    expect(replaceStaahBrandForDisplay('TBO and AxisRooms')).toBe('TBO and AxisRooms');
    expect(replaceStaahBrandForDisplay(undefined)).toBe('');
  });

  it('marks priority VSR cards with an asterisk', () => {
    expect(getHotelCardProviderDisplayName('tbo', undefined, true)).toBe('VSR*');
  });

  it('marks a priority VSR card with # when its rate is direct from the API', () => {
    expect(getHotelCardProviderDisplayName('tbo', undefined, true, true)).toBe('VSR*#');
  });

  it('marks a non-priority direct VSR rate with #', () => {
    expect(getHotelCardProviderDisplayName('tbo', undefined, false, true)).toBe('VSR#');
  });

  it('keeps non-priority VSR and other provider labels unchanged', () => {
    expect(getHotelCardProviderDisplayName('tbo', undefined, false)).toBe('VSR');
    expect(getHotelCardProviderDisplayName('axisrooms', undefined, true)).toBe('AX');
    expect(getHotelCardProviderDisplayName('offline', undefined, true)).toBe('Offline');
  });

  it('recognizes live TBO rates but excludes synthetic MAP fallback rates', () => {
    expect(isDirectApiTboRate({ provider: 'tbo', priceSource: 'LIVE_API' })).toBe(true);
    expect(isDirectApiTboRate({ provider: 'tbo', isLiveRate: true })).toBe(true);
    expect(isDirectApiTboRate({
      provider: 'tbo',
      priceSource: 'LIVE_API',
      isLiveRate: true,
      tboMapFallbackApplied: true,
    })).toBe(false);
  });

  it('never marks offline rates as direct supplier API rates', () => {
    expect(isDirectApiTboRate({ provider: 'offline', priceSource: 'LIVE_API', isLiveRate: true })).toBe(false);
    expect(getHotelCardProviderDisplayName('offline', undefined, false, true)).toBe('Offline');
  });

  it('marks only refundable VSR rates as holdable', () => {
    expect(isHoldableVsrRate('tbo', { isRefundable: true })).toBe(true);
    expect(isHoldableVsrRate('tbo', { isRefundable: false })).toBe(false);
    expect(isHoldableVsrRate('axisrooms', { isRefundable: true })).toBe(false);
    expect(isHoldableVsrRate('offline', { isRefundable: true })).toBe(false);
  });

  it('recognizes refundable flags on nested supplier rate options', () => {
    expect(isHoldableVsrRate('tbo', {
      rateOptions: [{ isRefundable: true }],
    })).toBe(true);
    expect(isHoldableVsrRate('tbo', {
      roomTypes: [{ IsRefundable: 1 }],
    })).toBe(true);
    expect(isHoldableVsrRate('tbo', {
      rateOptions: [{ isRefundable: false }],
    })).toBe(false);
  });
});
