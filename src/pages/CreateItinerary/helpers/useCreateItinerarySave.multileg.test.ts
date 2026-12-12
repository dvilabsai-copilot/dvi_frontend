import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useCreateItinerarySave } from './useCreateItinerarySave';
import { useCreateItineraryRouteSave } from './useCreateItineraryRouteSave';
import { getAuthenticatedRoleId, isTravelExpertUIAccount } from '@/services/accessControl';
import { ApiError } from '@/lib/api';
import { confirmDailyVehicleUsage } from './dailyVehicleUsagePreview.utils';
import { ItinerarySaveNoticeDialog } from './ItinerarySaveNoticeDialog';
import { locationsApi } from '@/services/locations';

vi.mock('@/services/accessControl', () => ({ isTravelExpertUIAccount: vi.fn(), getAuthenticatedRoleId: vi.fn(() => 1) }));
vi.mock('@/lib/api', () => ({ api: {}, ApiError: class ApiError extends Error {} }));
vi.mock('@/services/auth', () => ({ quickOnboardAgent: vi.fn(), resendPartnerActivation: vi.fn() }));
vi.mock('@/services/locations', () => ({ locationsApi: { list: vi.fn() } }));
vi.mock('@/pages/itinerary-details/utils/details-dedupe', () => ({ getDetailsDeduped: vi.fn(), invalidateDetailsDeduped: vi.fn() }));
vi.mock('@/pages/ItineraryDetails', () => ({ default: () => null }));
vi.mock('@/lib/dviJourneyEvents', () => ({ startDviJourney: vi.fn(), awaitDviJourneyDetails: vi.fn(), cancelDviJourney: vi.fn(), completeDviJourneyWithoutDetails: vi.fn(), getDviJourneySnapshot: vi.fn() }));

const decision = { previousDayBillingDecisionProvided: false, previousDayBillingConfirmed: false };
const makeRow = (day: number, date: string, source: string, next: string, km: number) => ({
  id: day, day, date, source, next, no_of_km: km, via: '', via_routes: [], directVisit: 'No',
});
function form(rows: ReturnType<typeof makeRow>[]) {
  return {
    agentId: 7, arrivalLocation: rows[0].source, departureLocation: rows[rows.length-1].next,
    tripStartDate: rows[0].date, tripEndDate: rows[rows.length-1].date,
    startTime: '12:00', endTime: '14:00', itineraryPreference: 'vehicle', itineraryTypeSelect: '1',
    routeDetails: rows, noOfDays: rows.length, noOfNights: rows.length - 1,
    vehicles: [{type: '23', count: 1}], budget: '',
    buildTravellers: () => ({totalAdults: 2, totalChildren: 0, totalInfants: 0, totalExtraBeds: 0, travellerRows: []}),
    arrivalPolicyDecision: decision,
  };
}

describe('SCRUM-471 Active multi-leg Save & Continue', () => {
  it.each([[false, 0, false], [true, 0, false], [false, 1, false], [false, 2, false], [true, 1, false], [true, 2, false], [false, 2, true]] as const)('saves valid manual legs / blocks alternatives (Travel Expert=%s, No Vehicle leg=%s, Smart Booking=%s)', async (te, standbyLeg, smartBooking) => {
    vi.stubEnv('DEV', true);
    vi.mocked(isTravelExpertUIAccount).mockReturnValue(te);
    const mainRows = [makeRow(1, '14/12/2030', 'Chennai Airport', 'Mahabalipuram', 60), makeRow(2, '15/12/2030', 'Mahabalipuram', 'Puducherry', 100)];
    const nextRows = [makeRow(1, '16/12/2030', 'Puducherry', 'Chennai', 160)];
    if (standbyLeg === 1) mainRows[0] = confirmDailyVehicleUsage(mainRows[0]);
    if (standbyLeg === 2) nextRows[0] = confirmDailyVehicleUsage(nextRows[0]);
    const primary = useCreateItinerarySave(form(mainRows));
    const secondary = useCreateItinerarySave(form(nextRows));
    const create = vi.fn().mockResolvedValueOnce({planId: 501, quoteId: 'TEST-1'}).mockResolvedValueOnce({planId: 502, quoteId: 'TEST-2'});
    const setSaveErrorMessage = vi.fn(), navigate = vi.fn();
    const {result} = renderHook(() => useCreateItineraryRouteSave({
      buildPayload: primary.buildPayload, getAdditionalLegPayloads: () => [secondary.buildPayload()],
      routeDetails: mainRows, inlineRouteStarts: [0, 2], itineraryPreference: 'vehicle',
      arrivalPolicyDecisionRef: {current: decision}, ItineraryService: {create},
      isDefaultItineraryTypeSelected: () => smartBooking, suggestedDefaultRoutes: smartBooking ? [{ id: 1 }] : [],
      setIsSaving: vi.fn(), setActiveSaveType: vi.fn(), setEstimatedSaveMs: vi.fn(),
      startSaveProgress: vi.fn(), getEstimatedSaveMs: () => 1, setSaveProgressPercent: vi.fn(),
      toast: vi.fn(), setSaveErrorMessage, setShowRouteConfirm: vi.fn(), navigate,
      stopSaveProgress: vi.fn(), setTransportLoadingMessageIndex: vi.fn(),
    }));
    await result.current.handleSaveWithType(standbyLeg ? 'itineary_basic_info_with_optimized_route' : 'itineary_basic_info');
    if (smartBooking) {
      expect(create).not.toHaveBeenCalled();
      expect(setSaveErrorMessage).toHaveBeenCalledWith(expect.stringContaining('Smart Booking'));
      vi.unstubAllEnvs();
      return;
    }
    expect(create.mock.calls.every(([, type]) => type === 'itineary_basic_info')).toBe(true);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0].routes.map((r: any) => r.location_name)).toEqual(['Chennai Airport', 'Mahabalipuram']);
    expect(create.mock.calls[1][0].routes[0].location_name).toBe('Puducherry');
    expect(create.mock.calls[1][0].plan.continue_from_plan_id).toBe(501);
    for (const [payload] of create.mock.calls) for (const route of payload.routes) {
      expect(route.location_name).toBeTruthy();
      expect(route.next_visiting_location).toBeTruthy();
      expect(route.itinerary_route_date).toBeTruthy();
      expect(['ACTIVE', 'STANDBY']).toContain(route.vehicle_usage);
    }
    expect(create.mock.calls[0][0].routes.map((r: any) => r.vehicle_usage)).toEqual([standbyLeg === 1 ? 'STANDBY' : 'ACTIVE', 'ACTIVE']);
    expect(create.mock.calls[1][0].routes[0].vehicle_usage).toBe(standbyLeg === 2 ? 'STANDBY' : 'ACTIVE');
    expect(setSaveErrorMessage.mock.calls.every(([error]) => error === null)).toBe(true);
    vi.unstubAllEnvs();
    expect(navigate).toHaveBeenCalledWith('/itinerary-details/TEST-2', expect.anything());
  });
});


it.each([
  ['airport', 'Day 1. The 08:00 pickup is expected to reach Madurai Airport at 12:02. Pick up by 06:58.'],
  ['airport', 'Day 1. The hotel pickup to Madurai Airport could not be verified. The airport transfer is unscheduled.'],
  ['hotel', 'No hotels available in the following cities: Kanyakumari. Review the overnight hotel options in Itinerary Details before confirming.'],
  ['arrival', 'The arrival hotel policy could not be checked. Review early check-in in Itinerary Details before arranging the stay.'],
  ['road', 'Day 1. The road distance from Kodaikanal to Madurai Airport could not be checked by the Locations service.'],
] as const)('acknowledges a %s warning and opens saved details without submitting another save', async (kind, warning) => {
  vi.mocked(isTravelExpertUIAccount).mockReturnValue(kind === 'road');
  if (kind === 'road') vi.mocked(locationsApi.list).mockRejectedValueOnce(new Error('Locations unavailable'));
  const routeDetails = [makeRow(1, '14/12/2030', 'Kodaikanal', 'Madurai Airport', kind === 'road' ? 0 : 160)];
  const { buildPayload } = useCreateItinerarySave(form(routeDetails));
  const create = vi.fn().mockResolvedValue({
    planId: 501, quoteId: 'TEST-1',
    ...(kind === 'airport' ? { airportPickupWarnings: [warning] } : {}),
    ...(kind === 'hotel' ? { itineraryReviewWarnings: [warning] } : {}),
  });
  const navigate = vi.fn();
  const { result } = renderHook(() => useCreateItineraryRouteSave({
    buildPayload, routeDetails, itineraryPreference: 'vehicle',
    arrivalPolicyDecisionRef: { current: { ...decision, reviewRequired: kind === 'arrival' } }, ItineraryService: { create },
    isDefaultItineraryTypeSelected: () => false, suggestedDefaultRoutes: [],
    setIsSaving: vi.fn(), setActiveSaveType: vi.fn(), setEstimatedSaveMs: vi.fn(),
    startSaveProgress: vi.fn(), getEstimatedSaveMs: () => 1, setSaveProgressPercent: vi.fn(),
    toast: vi.fn(), setSaveErrorMessage: vi.fn(), setShowRouteConfirm: vi.fn(),
    navigate, stopSaveProgress: vi.fn(), setTransportLoadingMessageIndex: vi.fn(),
  }));
  let save: Promise<void>;
  act(() => { save = result.current.handleSaveWithType('itineary_basic_info'); });
  await waitFor(() => expect(result.current.saveNotice?.messages).toEqual([warning]));
  expect(navigate).not.toHaveBeenCalled();
  await result.current.handleSaveWithType('itineary_basic_info');

  render(createElement(ItinerarySaveNoticeDialog, { notice: result.current.saveNotice }));
  expect(screen.getByText(warning)).toBeVisible();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'I understand and continue' }));
    await save;
  });
  expect(create).toHaveBeenCalledTimes(1);
  if (kind === 'arrival') expect(create.mock.calls[0][0]).toMatchObject(decision);
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(navigate).toHaveBeenCalledWith('/itinerary-details/TEST-1', expect.anything());
});

it('recovers the saved first leg after pricing fails without creating further legs or duplicate drafts', async () => {
  vi.stubEnv('DEV', true);
  try {
    vi.mocked(isTravelExpertUIAccount).mockReturnValue(false);
    const mainRows = [confirmDailyVehicleUsage(makeRow(1, '22/12/2030', 'Pondicherry Airport', 'Pondicherry', 8)), makeRow(2, '23/12/2030', 'Pondicherry', 'Pondicherry', 0)];
    const nextRows = [makeRow(1, '24/12/2030', 'Pondicherry', 'Chennai', 160)];
    const primary = useCreateItinerarySave(form(mainRows));
    const secondary = useCreateItinerarySave(form(nextRows));
    const partial = { creationStatus: 'PARTIAL', code: 'VEHICLE_BUILD_FAILED', planId: 501, quoteId: 'TEST-1', vehicleBuild: { status: 'FAILED', buildRunId: 'run-1' } };
    const error = Object.assign(new ApiError('Vehicle pricing failed' as any, 422 as any, partial as any), { status: 422, payload: partial });
    const create = vi.fn().mockRejectedValue(error);
    const setSaveErrorMessage = vi.fn(), navigate = vi.fn();
    const { result } = renderHook(() => useCreateItineraryRouteSave({
      buildPayload: primary.buildPayload, getAdditionalLegPayloads: () => [secondary.buildPayload()],
      routeDetails: mainRows, inlineRouteStarts: [0,2], itineraryPreference: 'vehicle',
      arrivalPolicyDecisionRef: { current: decision }, ItineraryService: { create },
      isDefaultItineraryTypeSelected: () => false, suggestedDefaultRoutes: [],
      setIsSaving: vi.fn(), setActiveSaveType: vi.fn(), setEstimatedSaveMs: vi.fn(), startSaveProgress: vi.fn(),
      getEstimatedSaveMs: () => 1, setSaveProgressPercent: vi.fn(), toast: vi.fn(), setSaveErrorMessage,
      setShowRouteConfirm: vi.fn(), navigate, stopSaveProgress: vi.fn(), setTransportLoadingMessageIndex: vi.fn(),
    }));
    let save: Promise<void>;
    act(() => { save = result.current.handleSaveWithType('itineary_basic_info'); });
    await waitFor(() => expect(result.current.saveNotice?.messages[0]).toContain('Vehicle pricing could not be completed'));
    expect(create).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    await result.current.handleSaveWithType('itineary_basic_info');
    await act(async () => { result.current.saveNotice?.onContinue(); await save; });
    expect(create).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/itinerary-details/TEST-1', { replace: true, state: { partialSave: expect.objectContaining({ planId: 501, quoteId: 'TEST-1', vehicleBuild: expect.objectContaining({ status: 'FAILED', buildRunId: 'run-1' }) }) } });
  } finally { vi.unstubAllEnvs(); }
});

it.each([true, false])('offers last-saved Details for a lunch conflict only when a saved draft exists (%s)', async existing => {
  vi.mocked(isTravelExpertUIAccount).mockReturnValue(false);
  const routeDetails = [makeRow(1, '14/12/2030', 'Trivandrum', 'Kanyakumari', 160)];
  const { buildPayload } = useCreateItinerarySave(form(routeDetails));
  const message = 'The lunch break overlaps with scheduled travel.';
  const payload = { code: 'ITINERARY_LUNCH_CONFLICT', ...(existing ? { savedItinerary: { planId: 501, quoteId: 'TEST-1' } } : {}) };
  const error = Object.assign(new ApiError(message), { status: 400, payload });
  const create = vi.fn().mockRejectedValue(error);
  const setSaveErrorMessage = vi.fn(), navigate = vi.fn();
  const { result } = renderHook(() => useCreateItineraryRouteSave({
    buildPayload, routeDetails, itineraryPreference: 'vehicle', itineraryPlanId: existing ? 501 : null,
    arrivalPolicyDecisionRef: { current: decision }, ItineraryService: { create },
    isDefaultItineraryTypeSelected: () => false, suggestedDefaultRoutes: [],
    setIsSaving: vi.fn(), setActiveSaveType: vi.fn(), setEstimatedSaveMs: vi.fn(),
    startSaveProgress: vi.fn(), getEstimatedSaveMs: () => 1, setSaveProgressPercent: vi.fn(),
    toast: vi.fn(), setSaveErrorMessage, setShowRouteConfirm: vi.fn(),
    navigate, stopSaveProgress: vi.fn(), setTransportLoadingMessageIndex: vi.fn(),
  }));
  if (existing) {
    let save: Promise<void>;
    act(() => { save = result.current.handleSaveWithType('itineary_basic_info'); });
    await waitFor(() => expect(result.current.saveNotice?.description).toContain('could not be saved'));
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => { result.current.saveNotice?.onContinue(); await save; });
    expect(navigate).toHaveBeenCalledWith('/itinerary-details/TEST-1', { replace: true });
  } else {
    await result.current.handleSaveWithType('itineary_basic_info');
    expect(setSaveErrorMessage).toHaveBeenLastCalledWith(message);
    expect(navigate).not.toHaveBeenCalled();
  }
  expect(create).toHaveBeenCalledTimes(1);
});

it('defers the initial arrival lookup outage without supplying a billing decision', async () => {
  const applyArrivalPolicyDecision = vi.fn();
  const resolveHotelArrivalPolicy = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  const { runArrivalPolicyGate } = useCreateItinerarySave({
    ItineraryService: { resolveHotelArrivalPolicy }, applyArrivalPolicyDecision,
    setIsResolvingArrivalPolicy: vi.fn(), toast: vi.fn(),
  });
  const request = {
    routeDate: '2027-01-23', arrivalDateTime: '2027-01-23T06:00:00',
    arrivalCityName: 'Trivandrum', routeSourceCityName: 'Trivandrum', nightStayCityName: 'Trivandrum',
    previousDayBillingDecisionProvided: false,
    previousDayBillingConfirmed: false,
  };
  expect(await runArrivalPolicyGate(request, true)).toBe(true);
  expect(applyArrivalPolicyDecision).toHaveBeenCalledWith({ ...decision, reviewRequired: true });
  applyArrivalPolicyDecision.mockClear();
  expect(await runArrivalPolicyGate(request)).toBe(false);
  expect(applyArrivalPolicyDecision).not.toHaveBeenCalled();
});
it.each([[1,false,true],[8,true,true],[6,false,false]] as const)('preserves child-leg selected hotspots only for authorized roles (%s)', (role,te,allowed) => {
  vi.mocked(getAuthenticatedRoleId).mockReturnValue(role);
  vi.mocked(isTravelExpertUIAccount).mockReturnValue(te);
  try {
    const row = {...makeRow(1,'16/12/2030','Puducherry','Chennai',160),via:'Mahabalipuram',via_routes:[{itinerary_via_location_ID:91,itinerary_via_location_name:'Mahabalipuram'}],via_hotspot_selections:{'91':[15,453]}};
    const payload = useCreateItinerarySave(form([row as any])).buildPayload();
    expect((payload.routes[0] as any).via_selected_hotspot_ids).toEqual(allowed ? [15,453] : undefined);
  } finally {
    vi.mocked(getAuthenticatedRoleId).mockReturnValue(1);
    vi.mocked(isTravelExpertUIAccount).mockReturnValue(false);
  }
});
