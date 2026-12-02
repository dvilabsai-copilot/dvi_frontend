import { describe, expect, it, vi } from 'vitest';
import { resolveActivePreviewResolution } from '../pages/itinerary-details/utils/activePreviewResolution.utils';
import { resolveActivePreviewTimeline } from '../pages/itinerary-details/utils/activePreviewTimeline.utils';
import { getFitHereTriedState } from '../pages/itinerary-details/utils/fitHereAttemptStatus.utils';
import { normalizeAvailableHotspots } from '../pages/itinerary-details/utils/hotspotAvailability.utils';
import type { AvailableHotspot } from '../pages/itinerary-details/itinerary-details.types';
import { getHotelOptionKey } from '../pages/hotel-list/hotelList.utils';
import { mergeHotelSelections } from '../pages/itinerary-details/hooks/useHotelSelectionsChangeMutation';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useRouteHotelPrefetch } from '../pages/itinerary-details/hooks/useRouteHotelPrefetch';
import { useRouteOptionSwitchController } from '../pages/itinerary-details/hooks/useRouteOptionSwitchController';
import { normalizeRouteOptionList } from '../pages/itinerary-details/utils/routeOptions.utils';
import { useHotelListRows } from '../pages/hotel-list/useHotelListRows';

const hotspot = (id: number, name = `Hotspot ${id}`): AvailableHotspot => ({
  id,
  name,
  amount: 0,
  description: '',
  timeSpend: 60,
  locationMap: null,
});

describe('itinerary details pure utilities', () => {
  it.each(['DVI20261185', 'VSR2026120060'])('keeps and orders route options for %s', (quoteId) => {
    expect(normalizeRouteOptionList([
      { quoteId: `${quoteId}-R2` },
      { quote_id: `${quoteId}-R1` },
      `${quoteId}-R1`,
      { quoteId: '12427' },
    ])).toEqual([
      { quoteId: `${quoteId}-R1`, label: 'Route 1' },
      { quoteId: `${quoteId}-R2`, label: 'Route 2' },
    ]);
  });

  it('resolves manual preview state before group and selected-hotspot fallbacks', () => {
    const selected = { source: 'selected' };
    const group = { source: 'group' };
    const manual = { source: 'manual', resolution: { source: 'manual-resolution' } };

    expect(resolveActivePreviewResolution<typeof group>(manual, group, 7, { 7: selected })).toEqual(manual.resolution);
    expect(resolveActivePreviewResolution(null, group, 7, { 7: selected })).toEqual(group);
    expect(resolveActivePreviewResolution(null, null, 7, { 7: selected })).toEqual(selected);
    expect(resolveActivePreviewResolution(null, null, null, {})).toBeNull();
  });

  it('normalizes active and excluded hotspot actions without dropping backend rows', () => {
    const rows = [
      hotspot(1),
      { ...hotspot(2), availabilityStatus: 'EXCLUDED_BY_ROUTE' as const },
      hotspot(3),
    ];

    const normalized = normalizeAvailableHotspots(rows, {
      excludedIds: [2],
      activeIds: new Set([1]),
      manualMetaById: new Map([[1, { routeHotspotId: 101, isManual: true }]]),
    });

    expect(normalized).toHaveLength(3);
    expect(normalized[0]).toMatchObject({
      alreadyAdded: true,
      availabilityStatus: 'ACTIVE_THIS_ROUTE',
      actionDisabled: true,
      buttonLabel: 'Added',
      routeHotspotId: 101,
      isManual: true,
    });
    expect(normalized[1]).toMatchObject({
      availabilityStatus: 'EXCLUDED_BY_ROUTE',
      actionDisabled: false,
      buttonLabel: 'Preview',
    });
    expect(normalized[2]).toEqual(rows[2]);
  });

  it('filters removed and unrelated route rows, then orders a preview by schedule', () => {
    const rows = [
      { id: 10, itinerary_route_ID: 2, timeRange: '09:00 AM - 10:00 AM', type: 'attraction' },
      { id: 11, itinerary_route_ID: 1, timeRange: '11:00 AM - 12:00 PM', type: 'attraction' },
      { id: 12, itinerary_route_ID: 1, timeRange: '08:00 AM - 09:00 AM', type: 'travel' },
      { id: 13, hotspotId: 13, itinerary_route_ID: 1, timeRange: '10:00 AM - 11:00 AM', type: 'attraction' },
    ];

    expect(resolveActivePreviewTimeline(rows, { removedHotspots: [{ id: 13 }] }, 1)).toEqual([
      rows[2],
      rows[1],
    ]);
  });

  it('maps fit-here result types to stable user-facing status labels', () => {
    expect(getFitHereTriedState('FITS_DIRECTLY')).toEqual({ status: 'DIRECT_FIT', label: 'Tried: fits directly' });
    expect(getFitHereTriedState('requires_p3_confirmation')).toEqual({
      status: 'P3_CONFIRMATION',
      label: 'Tried: needs P3 confirmation',
    });
    expect(getFitHereTriedState('unknown')).toEqual({ status: 'CANNOT_FIT', label: 'Tried: does not fit' });
  });

  it('treats room, meal, booking, and supplier identity changes as rate changes even at the same price', () => {
    const confirmed = {
      provider: 'staah',
      hotelCode: '629',
      hotelName: 'Paloma Back Water Resort',
      bookingCode: 'old-booking',
      searchReference: 'old-search',
      roomType: 'Deluxe Room',
      mealPlan: 'CP',
      roomId: 'room-1',
      rateId: 'rate-1',
      totalHotelCost: 8900,
      totalHotelTaxAmount: 0,
    };

    expect(getHotelOptionKey({ ...confirmed })).toBe(getHotelOptionKey({ ...confirmed }));
    expect(getHotelOptionKey({ ...confirmed, roomType: 'Suite Room' })).not.toBe(getHotelOptionKey(confirmed));
    expect(getHotelOptionKey({ ...confirmed, mealPlan: 'MAP' })).not.toBe(getHotelOptionKey(confirmed));
    expect(getHotelOptionKey({ ...confirmed, bookingCode: 'new-booking', totalHotelCost: 8900 })).not.toBe(getHotelOptionKey(confirmed));
    expect(getHotelOptionKey({ ...confirmed, totalHotelCost: 9500 })).not.toBe(getHotelOptionKey(confirmed));
    expect(getHotelOptionKey({ ...confirmed, nightlyRates: [{ date: '2026-07-28', baseAmount: 8900, sellAmount: 8900 }] })).not.toBe(getHotelOptionKey(confirmed));
  });

  it('replaces the complete affected selection instead of carrying old rate fields', () => {
    const previous = {
      provider: 'staah',
      hotelCode: '629',
      hotelName: 'Paloma Back Water Resort',
      bookingCode: 'old-booking',
      searchReference: 'old-search',
      roomType: 'Deluxe Room',
      mealPlan: 'CP',
      netAmount: 8900,
      checkInDate: '2026-07-28',
      checkOutDate: '2026-07-29',
      groupType: 1,
      nightlyRates: [{ date: '2026-07-28', amountAfterTax: 8900 }],
    };
    const next = {
      ...previous,
      bookingCode: 'new-booking',
      searchReference: 'new-search',
      roomType: 'Suite Room',
      mealPlan: 'MAP',
      netAmount: 9500,
      nightlyRates: [{ date: '2026-07-28', amountAfterTax: 9500 }],
    };

    const merged = mergeHotelSelections({ 42: previous }, { 42: next });
    expect(merged[42]).toEqual({ ...next, routeId: 42 });
    expect(merged[42].bookingCode).toBe('new-booking');
    expect(merged[42].nightlyRates).toEqual([{ date: '2026-07-28', amountAfterTax: 9500 }]);
  });

  it('hydrates the persisted selection instead of choosing the cheapest option', () => {
    const persisted = { itineraryRouteId: 10, date: '2026-07-28', day: 'Day 2', groupType: 1, hotelName: 'Persisted Hotel', hotelId: 2, category: 3, totalHotelCost: 500 } as any;
    const cheaper = { ...persisted, hotelName: 'Cheaper Hotel', hotelId: 3, category: 4, totalHotelCost: 100 } as any;
    const { result } = renderHook(() => useHotelListRows({
      localHotels: [persisted, cheaper],
      activeGroupType: 1,
      selectedByGroup: { 1: { '10::2026-07-28': persisted } },
      userSelectedByGroup: {},
      readOnly: false,
      roomCount: 1,
      hotelTabs: [{ groupType: 1, label: 'Recommended #1', totalAmount: 0 }],
      dayDestinationFallback: {},
      selectedVoucherRows: {},
      setSelectedVoucherRows: () => undefined,
      helpers: {
        getStayKey: (hotel: any) => `${hotel.itineraryRouteId}::${hotel.date}`,
        getHotelOptionKey: (hotel: any) => `${hotel.hotelId}`,
        getHotelAmountWithRooms: (hotel: any) => Number(hotel.totalHotelCost),
        isExternalStayRow: () => false,
        isPlaceholderHotel: () => false,
        isSelectableHotel: () => true,
        findMatchingRoomMealInStay: () => null,
        sortStayGroupsByDate: (groups: any[]) => groups,
        getAutoSelectableHotelsRespectingPreviousRoomMeal: (rows: any[]) => rows,
        toNumber: (value: unknown, fallback = 0) => Number(value) || fallback,
      },
    }));

    expect(result.current.currentHotelRows).toHaveLength(1);
    expect(result.current.currentHotelRows[0].hotelName).toBe('Persisted Hotel');
  });

  it('keeps a zero-price USER_REMOVED row visible as an own stay', () => {
    const removed = {
      itineraryRouteId: 10,
      date: '2026-07-28',
      day: 'Day 1',
      groupType: 1,
      hotelName: '',
      hotelId: 0,
      selectionOrigin: 'USER_REMOVED',
      availabilityStatus: 'UNAVAILABLE',
      totalHotelCost: 0,
      pricePerNight: 0,
    } as any;
    const { result } = renderHook(() => useHotelListRows({
      localHotels: [removed],
      activeGroupType: 1,
      selectedByGroup: {},
      userSelectedByGroup: {},
      readOnly: false,
      roomCount: 1,
      hotelTabs: [{ groupType: 1, label: 'Recommended #1', totalAmount: 0 }],
      dayDestinationFallback: {},
      selectedVoucherRows: {},
      setSelectedVoucherRows: () => undefined,
      helpers: {
        getStayKey: (hotel: any) => `${hotel.itineraryRouteId}::${hotel.date}`,
        getHotelOptionKey: (hotel: any) => `${hotel.hotelId}`,
        getHotelAmountWithRooms: (hotel: any) => Number(hotel.totalHotelCost),
        isExternalStayRow: () => false,
        isPlaceholderHotel: () => true,
        isSelectableHotel: () => false,
        findMatchingRoomMealInStay: () => null,
        sortStayGroupsByDate: (groups: any[]) => groups,
        getAutoSelectableHotelsRespectingPreviousRoomMeal: (rows: any[]) => rows,
        toNumber: (value: unknown, fallback = 0) => Number(value) || fallback,
      },
    }));

    expect(result.current.currentHotelRows).toHaveLength(1);
    expect(result.current.currentHotelRows[0]).toMatchObject({
      selectionOrigin: 'USER_REMOVED',
      hotelName: '',
      totalHotelCost: 0,
    });
  });

  it('keeps the stay unselected when live and offline inventory are present', () => {
    const offline = { itineraryRouteId: 10, date: '2026-07-28', day: 'Day 1', groupType: 1, hotelName: 'Offline Hotel', hotelId: 1, provider: 'offline', totalHotelCost: 100 } as any;
    const live = { itineraryRouteId: 10, date: '2026-07-28', day: 'Day 1', groupType: 1, hotelName: 'Live Hotel', hotelId: 2, provider: 'staah', totalHotelCost: 200 } as any;
    const { result } = renderHook(() => useHotelListRows({
      localHotels: [offline, live],
      activeGroupType: 1,
      selectedByGroup: {},
      userSelectedByGroup: {},
      readOnly: false,
      roomCount: 1,
      hotelTabs: [{ groupType: 1, label: 'Recommended #1', totalAmount: 0 }],
      dayDestinationFallback: {},
      selectedVoucherRows: {},
      setSelectedVoucherRows: () => undefined,
      helpers: {
        getStayKey: (hotel: any) => `${hotel.itineraryRouteId}::${hotel.date}`,
        getHotelOptionKey: (hotel: any) => `${hotel.hotelId}`,
        getHotelAmountWithRooms: (hotel: any) => Number(hotel.totalHotelCost),
        isExternalStayRow: () => false,
        isPlaceholderHotel: () => false,
        isSelectableHotel: () => true,
        findMatchingRoomMealInStay: () => null,
        sortStayGroupsByDate: (groups: any[]) => groups,
        getAutoSelectableHotelsRespectingPreviousRoomMeal: (rows: any[]) => rows,
        toNumber: (value: unknown, fallback = 0) => Number(value) || fallback,
      },
    }));

    expect(result.current.currentHotelRows).toHaveLength(1);
    expect(result.current.currentHotelRows[0]).toMatchObject({
      itineraryRouteId: 10,
      date: '2026-07-28',
      hotelName: '',
      isSelected: false,
      isSelectable: false,
      isDisplayOnlyFallback: true,
      totalHotelCost: 0,
    });
  });

  it('keeps missing route days visible when a raw multi-night row has no date', () => {
    const { result } = renderHook(() => useHotelListRows({
      localHotels: [{
        itineraryRouteId: 10,
        routeIds: [10, 11, 12],
        groupType: 2,
        hotelName: 'Persisted multi-night hotel',
        hotelId: 2,
        totalHotelCost: 500,
      } as any],
      activeGroupType: 2,
      selectedByGroup: {},
      userSelectedByGroup: {},
      readOnly: false,
      roomCount: 1,
      hotelTabs: [{ groupType: 2, label: 'Recommended #2', totalAmount: 0 }],
      stayRoutes: [
        { routeId: 10, dayNumber: 1, date: '2026-08-22', destination: 'Munnar' },
        { routeId: 11, dayNumber: 2, date: '2026-08-23', destination: 'Munnar' },
        { routeId: 12, dayNumber: 3, date: '2026-08-24', destination: 'Thekkady' },
      ],
      dayDestinationFallback: {},
      selectedVoucherRows: {},
      setSelectedVoucherRows: () => undefined,
      helpers: {
        getStayKey: (hotel: any) => `${hotel.itineraryRouteId}::${hotel.date || hotel.day || ''}`,
        getHotelOptionKey: (hotel: any) => `${hotel.hotelId}`,
        getHotelAmountWithRooms: (hotel: any) => Number(hotel.totalHotelCost),
        isExternalStayRow: () => false,
        isPlaceholderHotel: () => false,
        isSelectableHotel: (hotel: any) => Number(hotel.hotelId || 0) > 0,
        findMatchingRoomMealInStay: () => null,
        sortStayGroupsByDate: (groups: any[]) => groups,
        getAutoSelectableHotelsRespectingPreviousRoomMeal: (rows: any[]) => rows,
        toNumber: (value: unknown, fallback = 0) => Number(value) || fallback,
      },
    }));

    expect(result.current.currentHotelRows.map((row: any) => row.day)).toEqual([
      'Day 1 | 2026-08-22',
      'Day 2 | 2026-08-23',
      'Day 3 | 2026-08-24',
    ]);
  });

  it.each(['DVI', 'VSR'])('reads a switched %s route once and skips the initial quote', async (prefix) => {
    const baseQuoteId = `${prefix}2026120060`;
    const switchedQuoteId = `${baseQuoteId}-R1`;
    const loadAndCacheRouteHotelDetails = vi.fn().mockResolvedValue(null);
    const routeHotelPrefetchedRef = { current: new Set<string>() };
    const { rerender } = renderHook((props) => useRouteHotelPrefetch(props), {
      initialProps: {
        itinerary: { quoteId: baseQuoteId },
        shouldShowHotels: true,
        isConfirmedItinerary: false,
        activeRouteQuoteId: null,
        quoteId: baseQuoteId,
        itineraryRouteOptions: [],
        routeHotelPrefetchedRef,
        loadAndCacheRouteHotelDetails,
      },
    });

    expect(loadAndCacheRouteHotelDetails).not.toHaveBeenCalled();
    rerender({
      itinerary: { quoteId: baseQuoteId },
      shouldShowHotels: true,
      isConfirmedItinerary: false,
      activeRouteQuoteId: switchedQuoteId,
      quoteId: baseQuoteId,
      itineraryRouteOptions: [],
      routeHotelPrefetchedRef,
      loadAndCacheRouteHotelDetails,
    });
    await Promise.resolve();
    expect(loadAndCacheRouteHotelDetails).toHaveBeenCalledTimes(1);
    expect(loadAndCacheRouteHotelDetails).toHaveBeenCalledWith(switchedQuoteId);
  });

  it('opens a VSR route option and loads its own hotel data', async () => {
    const quoteId = 'VSR2026120060';
    const selected = `${quoteId}-R1`;
    const getDetailsDeduped = vi.fn().mockResolvedValue({ itineraryPreference: 3 });
    const loadAndCacheRouteHotelDetails = vi.fn().mockResolvedValue(null);
    const { result } = renderHook(() => useRouteOptionSwitchController({
      activeRouteQuoteId: null,
      quoteId,
      isMountedRef: { current: true },
      latestRouteRequestRef: { current: 0 },
      switchedRouteRef: { current: null },
      currentFetchRef: { current: null },
      setIsSwitchingRouteOption: vi.fn(),
      setActiveRouteQuoteId: vi.fn(),
      setError: vi.fn(),
      setPageReady: vi.fn(),
      setLoading: vi.fn(),
      setLoadingHotels: vi.fn(),
      setItinerary: vi.fn(),
      setHotelDetails: vi.fn(),
      setActiveHotelListTotal: vi.fn(),
      pushPageLoaderStage: vi.fn(),
      getDetailsDeduped,
      loadAndCacheRouteHotelDetails,
    }), {
      wrapper: ({ children }: { children: ReactNode }) => createElement(MemoryRouter, null, children),
    });

    await act(() => result.current(selected));
    expect(getDetailsDeduped).toHaveBeenCalledWith(selected);
    expect(loadAndCacheRouteHotelDetails).toHaveBeenCalledWith(selected);
  });
});
