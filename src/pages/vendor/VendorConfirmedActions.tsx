import { useCallback, useEffect, useMemo, useState } from 'react';
import { CarFront, CheckCircle2, Clock3, FileUser, Loader2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { vendorBookingActions, type VendorBookingVehicle, type VendorBookingWorkspace } from '@/services/vendorBookingActions';
import { downloadVendorConfirmedDocuments } from '@/pages/vendor/vendorConfirmedDocumentBundle';

type Tab = 'vehicle' | 'driver' | 'handler' | 'confirm';
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  planId: number | null;
  bookingId: string;
  confirmedPlanId?: number | null;
  onStatusSaved?: (planId: number) => void;
};

const statuses: Record<number, string> = {
  0: 'Pending', 1: 'Pending', 2: 'Waitlist', 3: 'Blocked', 4: 'Confirmed', 5: 'Sold Out', 6: 'Cancelled',
};

export function VendorConfirmedActions({ open, onOpenChange, planId, bookingId, onStatusSaved, confirmedPlanId }: Props) {
  const [tab, setTab] = useState<Tab>('vehicle');
  const [data, setData] = useState<VendorBookingWorkspace | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingDocuments, setDownloadingDocuments] = useState(false);
  const [error, setError] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [eligibleId, setEligibleId] = useState('');
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistReason, setWaitlistReason] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!planId) return;
    setLoading(true);
    setError('');
    try {
      const result = await vendorBookingActions.get(planId, signal);
      if (signal?.aborted) return;
      if (!result || !Array.isArray(result.vehicles) || !Array.isArray(result.drivers) || !Array.isArray(result.vouchers)) {
        throw new Error('Unexpected Vendor booking response.');
      }
      setData(result);
    } catch (cause) {
      if (signal?.aborted) return;
      setData(null);
      setError(cause instanceof Error ? cause.message : 'Unable to load your booking.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    if (!open || !planId) return;
    setTab('vehicle');
    setData(null);
    setVehicleId('');
    setDriverId('');
    setEligibleId('');
    setWaitlistOpen(false);
    setWaitlistReason('');
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [open, planId, load]);

  const vehicles = data?.vehicles ?? [];
  const assignedVehicles = useMemo(() => vehicles.filter(v => v.isAssignedToCurrent), [vehicles]);
  // DVI_VENDOR_VEHICLE_SELECTION_SYNC_V6: Vehicle and Driver tabs share ONE selection.
  const selectedVehicle = vehicles.find(v => String(v.vehicleId) === vehicleId);
  const activeDriverVehicle = selectedVehicle;
  const eligibleDrivers = (data?.drivers ?? []).filter(d => d.vendorVehicleTypeId === activeDriverVehicle?.vendorVehicleTypeId);
  // DVI_VENDOR_DRIVER_SAVE_PERSISTENCE_V9: restore the real server-side
  // vehicle AND driver assignment after every load; never lose the driver on Save.
  useEffect(() => {
    if (!data) return;
    const assigned = data.vehicles.filter(v => v.isAssignedToCurrent);
    const chosen = data.vehicles.find(v => String(v.vehicleId) === vehicleId) ??
      (assigned.length === 1 ? assigned[0] : undefined);
    setVehicleId(chosen ? String(chosen.vehicleId) : '');
    const storedDriverId = Number(chosen?.driverId || 0);
    setDriverId(storedDriverId > 0 && data.drivers.some(d =>
      d.driverId === storedDriverId && d.vendorVehicleTypeId === chosen?.vendorVehicleTypeId)
      ? String(storedDriverId) : '');
  }, [data]);
  // DVI_VENDOR_CONFIRM_WAITLIST_SEPARATE_V7
  const bookingResponses = data?.bookingResponses ?? [];
  const selectedResponse = bookingResponses.find(item => String(item.eligibleId) === eligibleId) ??
    (bookingResponses.length === 1 ? bookingResponses[0] : undefined);
  useEffect(() => {
    if (!data) return;
    setEligibleId(current => bookingResponses.some(item => String(item.eligibleId) === current)
      ? current : bookingResponses.length === 1 ? String(bookingResponses[0].eligibleId) : '');
  }, [data]);
  useEffect(() => {
    setWaitlistReason(selectedResponse?.waitlistReason ?? '');
    setWaitlistOpen(false);
  }, [selectedResponse?.eligibleId, selectedResponse?.waitlistReason]);

  // DVI_VENDOR_CONFIRMED_DOCUMENT_BUNDLE_V11: one archive avoids Chrome blocking multiple automatic downloads.
  const downloadAndToast = async () => {
    if (!planId || !confirmedPlanId || downloadingDocuments) {
      if (!confirmedPlanId) setError('The confirmed itinerary ID is missing. Refresh the list before downloading.');
      return;
    }
    setDownloadingDocuments(true);
    setError('');
    try {
      // Never allow document downloads on pending or another Vendor's booking.
      const latest = await vendorBookingActions.get(planId);
      const verifiedResponse = latest.bookingResponses?.find(item => item.eligibleId === selectedResponse?.eligibleId);
      if (!verifiedResponse || Number(verifiedResponse.bookingStatus) !== 4) {
        throw new Error('Vendor confirmation has not been saved. Confirm the booking first.');
      }
      const file = await downloadVendorConfirmedDocuments(planId, confirmedPlanId, bookingId);
      toast.success('Four documents downloaded in ' + file);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'Please retry the document download.';
      setError(reason);
      toast.error('Booking remains confirmed. Document download failed: ' + reason);
    } finally {
      setDownloadingDocuments(false);
    }
  };

  const submitBookingResponse = async (response: 'confirmed' | 'waitlist') => {
    if (!planId || !selectedResponse || saving || !selectedResponse.canRespond) return;
    setError('');
    if (response === 'waitlist' && (waitlistReason.trim().length < 5 || waitlistReason.trim().length > 1000)) {
      setError('Enter a Waitlist reason (5–1000 characters).');
      return;
    }
    setSaving(true);
    try {
      await vendorBookingActions.saveStatus(planId, selectedResponse.eligibleId, response,
        response === 'waitlist' ? waitlistReason.trim() : '');
      // DVI_VENDOR_LIST_PERSISTED_STATUS_V10: the list badge and success message must reflect DB read-back.
      const persisted = await vendorBookingActions.get(planId);
      const stored = persisted.bookingResponses?.find(item => item.eligibleId === selectedResponse.eligibleId);
      const expectedStatus = response === 'confirmed' ? 4 : 2;
      if (!stored || Number(stored.bookingStatus) !== expectedStatus ||
          (response === 'waitlist' && String(stored.waitlistReason || '').trim() !== waitlistReason.trim())) {
        throw new Error('Vendor response was submitted, but the saved status could not be verified. Refresh and check the booking.');
      }
      setData(persisted);
      onStatusSaved?.(planId);
      toast.success(response === 'confirmed' ? 'Vendor booking confirmed successfully' : 'Booking moved to Waitlist; reason saved');
      setWaitlistOpen(false);
      if (response === 'confirmed') {
        // Status was already verified by the V10 database read-back above.
        await downloadAndToast();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save your booking response.');
    } finally {
      setSaving(false);
    }
  };

  const refresh = async () => {
    // A refresh must not clear a confirmed driver selection.
    await load();
  };

  // A successful POST response is not sufficient proof of persistence.
  // Verify the actual committed assignment through the Vendor-scoped GET.
  const verifySavedAssignment = async (vehicle: VendorBookingVehicle, expectedDriverId?: number) => {
    if (!planId) throw new Error('Booking ID is missing.');
    const latest = await vendorBookingActions.get(planId);
    if (!latest || !Array.isArray(latest.vehicles) || !Array.isArray(latest.drivers)) {
      throw new Error('The booking was saved, but its current assignments could not be verified.');
    }
    const assigned = latest.vehicles.filter(v => v.vehicleId === vehicle.vehicleId &&
      v.vendorVehicleTypeId === vehicle.vendorVehicleTypeId && v.isAssignedToCurrent);
    if (assigned.length !== 1) {
      throw new Error('Vehicle assignment was not verified after Save. No success was reported.');
    }
    if (expectedDriverId !== undefined && Number(assigned[0].driverId) !== expectedDriverId) {
      throw new Error('The selected driver was not saved in the booking. Check the backend assignment before retrying.');
    }
    setData(latest);
    return assigned[0];
  };

  const submit = async () => {
    if (!planId || saving) return;
    setError('');
    setSaving(true);
    try {
      if (tab === 'vehicle') {
        if (!selectedVehicle || !selectedVehicle.isAvailable) {
          throw new Error('Select an available vehicle belonging to your Vendor.');
        }
        await vendorBookingActions.saveVehicle(planId, selectedVehicle.vehicleId, selectedVehicle.vendorVehicleTypeId);
        await verifySavedAssignment(selectedVehicle);
        toast.success('Vendor vehicle saved');
        setTab('driver'); // Vehicle -> Driver
      } else if (tab === 'driver') {
        const selected = eligibleDrivers.find(d => d.driverId === Number(driverId));
        if (!activeDriverVehicle || !activeDriverVehicle.isAvailable) {
          throw new Error('Choose an available Vendor vehicle.');
        }
        if (!selected || !selected.isAvailable) {
          throw new Error('Select an available Vendor driver.');
        }
        let vehicleSaved = false;
        if (!activeDriverVehicle.isAssignedToCurrent) {
          await vendorBookingActions.saveVehicle(planId, activeDriverVehicle.vehicleId, activeDriverVehicle.vendorVehicleTypeId);
          vehicleSaved = true;
        }
        try {
          await vendorBookingActions.saveDriver(planId, selected.driverId, activeDriverVehicle.vehicleId);
          await verifySavedAssignment(activeDriverVehicle, selected.driverId);
        } catch (cause) {
          if (vehicleSaved) {
            await refresh();
            throw new Error('Vehicle was assigned, but the driver save was not verified. ' +
              (cause instanceof Error ? cause.message : 'Refresh the booking and retry.'));
          }
          throw cause;
        }
        toast.success('Vendor driver saved and verified');
        setTab('handler'); // Driver -> File Handler
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { value: Tab; label: string; Icon: typeof CarFront }[] = [
    { value: 'vehicle', label: 'Vehicle', Icon: CarFront },
    { value: 'driver', label: 'Driver', Icon: UserRound },
    { value: 'handler', label: 'File Handler', Icon: FileUser },
    { value: 'confirm', label: 'Confirm Booking', Icon: CheckCircle2 },
  ];

  const selectClass = 'mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-100';
  const messageClass = 'rounded-lg border border-violet-100 bg-violet-50 px-4 py-3 text-sm text-violet-900';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto p-0">
        <DialogHeader className="border-b border-slate-100 px-5 pt-5 pb-4">
          <DialogTitle>Manage Booking · {bookingId}</DialogTitle>
          <DialogDescription>Only resources assigned to your logged-in Vendor are available here.</DialogDescription>
        </DialogHeader>
        <div className="px-5 pb-5">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-50 p-1 sm:grid-cols-4" role="tablist" aria-label="Vendor booking actions">
            {tabs.map(({ value, label, Icon }) => (
              <button type="button" role="tab" aria-selected={tab === value} key={value}
                onClick={() => { setTab(value); setError(''); }}
                className={`flex min-h-10 items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-semibold transition-colors ${tab === value ? 'bg-gradient-to-r from-violet-700 to-pink-500 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>
                <Icon className="h-4 w-4 shrink-0" />{label}
              </button>
            ))}
          </div>
          {loading && <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading your Vendor resources…</div>}
          {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
          {!loading && data && <>
            {(tab === 'vehicle' || tab === 'driver') && data.availabilityError && <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{data.availabilityError}</p>}
            {tab === 'driver' && data.driverAvailabilityError && <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{data.driverAvailabilityError}</p>}
            {tab === 'vehicle' && <div className="space-y-4">
              <p className={messageClass}>Your Vendor vehicles only. Available vehicles are checked against existing booking allocations.</p>
              <div><Label htmlFor="vendor-booking-vehicle">Select vehicle</Label>
                <select id="vendor-booking-vehicle" className={selectClass} value={vehicleId} onChange={e => { setVehicleId(e.target.value); setDriverId(''); }}>
                  <option value="">Choose an available vehicle</option>
                  {vehicles.map(v => <option key={`${v.vendorVehicleTypeId}-${v.vehicleId}`} value={v.vehicleId} disabled={!v.isAvailable}>
                    {v.vehicleTypeTitle} · {v.registrationNumber}{v.isAssignedToCurrent ? ' (currently assigned)' : ''}{!v.isAvailable ? ` (${v.availability})` : ''}
                  </option>)}
                </select>
                {!vehicles.length && <p className="mt-2 text-sm text-amber-700">No verified Vendor vehicles are available for this booking.</p>}
              </div>
            </div>}
            {tab === 'driver' && <div className="space-y-4">
              <p className={messageClass}>
                Select your Vendor vehicle, then a matching Vendor driver.
                If the vehicle is not yet allocated, saving will allocate it first.
              </p>
              <div>
                <Label htmlFor="vendor-booking-assigned-vehicle">Vendor vehicle</Label>
                <select id="vendor-booking-assigned-vehicle" className={selectClass}
                  value={vehicleId}
                  onChange={e => { setVehicleId(e.target.value); setDriverId(''); }}>
                  <option value="">Choose your vehicle</option>
                  {vehicles.map(v => <option key={`${v.vendorVehicleTypeId}-${v.vehicleId}`}
                    value={v.vehicleId} disabled={!v.isAvailable}>
                    {v.vehicleTypeTitle} · {v.registrationNumber}
                    {v.isAssignedToCurrent ? ' (assigned)' : ' (available)'}
                    {!v.isAvailable ? ` (${v.availability})` : ''}
                  </option>)}
                </select>
                {!vehicles.length && <p role="alert" className="mt-2 text-sm text-amber-700">
                  No matching vehicle was found in your Vendor fleet for this booking.
                  Check your Vendor's Vehicle Type and active vehicle registration.
                </p>}
                {vehicles.length > 0 && vehicles.every(v => !v.isAvailable) && <p role="alert" className="mt-2 text-sm text-amber-700">
                  No available vehicles. Review overlapping trips and vehicle registrations.
                </p>}
                {activeDriverVehicle && !activeDriverVehicle.isAssignedToCurrent && <p className="mt-2 text-xs text-violet-700">
                  This vehicle will be allocated to this booking before its driver is saved.
                </p>}
              </div>
              <div>
                <Label htmlFor="vendor-booking-driver">Select driver</Label>
                <select id="vendor-booking-driver" className={selectClass} value={driverId}
                  onChange={e => setDriverId(e.target.value)} disabled={!activeDriverVehicle}>
                  <option value="">Choose an available driver</option>
                  {eligibleDrivers.map(d => <option key={`${d.vendorVehicleTypeId}-${d.driverId}`}
                    value={d.driverId} disabled={!d.isAvailable}>
                    {d.label}{d.isAssignedToCurrent ? ' (currently assigned)' : ''}
                    {!d.isAvailable ? ` (${d.availability})` : ''}
                  </option>)}
                </select>
                {activeDriverVehicle && !eligibleDrivers.length && <p role="alert" className="mt-2 text-sm text-amber-700">
                  Your Vendor has no driver matching this vehicle type. Check Driver master vehicle type.
                </p>}
                {activeDriverVehicle?.driverId && <p role="status" className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  Saved driver: <strong>{activeDriverVehicle.driverName ||
                    eligibleDrivers.find(d => d.driverId === activeDriverVehicle.driverId)?.name ||
                    `Driver #${activeDriverVehicle.driverId}`}</strong>
                </p>}
              </div>
            </div>}
            {tab === 'handler' && <div className="space-y-3">
              <p className={messageClass}>The File Handler is restricted to the authenticated Vendor; no other Vendor accounts are selectable.</p>
              <div className="rounded-xl border border-slate-200 px-4 py-3"><p className="text-xs font-medium uppercase text-slate-500">File Handler · Vendor only</p><p className="mt-1 font-semibold text-slate-900">{data.vendorName}</p></div>
            </div>}
            {/* DVI_VENDOR_CONFIRM_WAITLIST_SEPARATE_V7: two independent Vendor responses. */}
            {tab === 'confirm' && <div className="space-y-4">
              <p className={messageClass}>Choose one response for this Vendor booking. Confirm accepts the booking. Waitlist records the reason it cannot be confirmed yet.</p>
              {bookingResponses.length > 1 && <div>
                <Label htmlFor="vendor-response-type">Vendor vehicle category</Label>
                <select id="vendor-response-type" className={selectClass} value={eligibleId}
                  onChange={e => { setEligibleId(e.target.value); setWaitlistOpen(false); setWaitlistReason(''); }}>
                  <option value="">Select vehicle category</option>
                  {bookingResponses.map(item => <option key={item.eligibleId} value={item.eligibleId}>{item.label}</option>)}
                </select>
              </div>}
              {bookingResponses.length === 0 && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No eligible Vendor allocation was found. Contact DVI to assign this booking to your Vendor account.</p>}
              {selectedResponse && <div className="rounded-lg border border-slate-200 p-3 text-sm">
                <p><span className="text-slate-500">Vehicle:</span> <strong>{selectedResponse.label}</strong></p>
                <p className="mt-1"><span className="text-slate-500">Current status:</span> <strong>{statuses[selectedResponse.bookingStatus] ?? 'Unknown'}</strong></p>
                {selectedResponse.bookingStatus === 2 && selectedResponse.waitlistReason &&
                  <p className="mt-2 rounded-md bg-amber-50 p-2 text-amber-900">Waitlist reason: {selectedResponse.waitlistReason}</p>}
                {!selectedResponse.voucherId && <p className="mt-2 text-xs text-slate-500">No voucher issued yet. Your response will create a Vendor voucher for this existing assigned booking.</p>}
                {selectedResponse.error && <p role="alert" className="mt-2 text-red-700">{selectedResponse.error}</p>}
                {selectedResponse.bookingStatus === 4 && <p className="mt-2 font-medium text-emerald-700">This booking is already confirmed. You can download its documents below.</p>}
              </div>}
              <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" disabled={saving || downloadingDocuments || !selectedResponse || !selectedResponse.canRespond || ![0, 1, 2, 3, 4].includes(selectedResponse.bookingStatus)}
                  onClick={() => {
                    if (selectedResponse?.bookingStatus === 4) { void downloadAndToast(); return; }
                    if (!window.confirm(`Confirm Vendor booking ${bookingId}? This will update its booking status to Vendor Confirmed and download four PDFs.`)) return;
                    void submitBookingResponse('confirmed');
                  }}
                  className="flex min-h-[94px] flex-col items-start justify-center rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-left text-emerald-900 transition hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">
                  <span className="inline-flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" />{selectedResponse?.bookingStatus === 4 ? 'Download documents' : 'Confirm'}</span>
                  <span className="mt-1 text-xs">{selectedResponse?.bookingStatus === 4 ? 'Download the 4 PDF documents again.' : 'Confirm this booking and download 4 PDFs.'}</span>
                </button>
                <button type="button" disabled={saving || !selectedResponse || !selectedResponse.canRespond || ![0, 1, 2, 3].includes(selectedResponse.bookingStatus)}
                  onClick={() => setWaitlistOpen(true)}
                  className={`flex min-h-[94px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-50 ${waitlistOpen ? 'border-amber-500 bg-amber-100 text-amber-950' : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'}`}>
                  <span className="inline-flex items-center gap-2 font-semibold"><Clock3 className="h-5 w-5" />Waitlist</span>
                  <span className="mt-1 text-xs">Give a reason and move this Vendor booking to Waitlist.</span>
                </button>
              </div>
              {downloadingDocuments && <p role="status" className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-800">Preparing Pluck Card, Itinerary, Hotel Voucher and Vehicle Voucher as one ZIP download…</p>}
              {waitlistOpen && selectedResponse && selectedResponse.bookingStatus !== 4 && <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <Label htmlFor="vendor-waitlist-reason">Reason for Waitlist *</Label>
                <textarea id="vendor-waitlist-reason" value={waitlistReason}
                  onChange={e => setWaitlistReason(e.target.value)} maxLength={1000} required rows={4}
                  placeholder="Explain why this booking is being waitlisted (for example, vehicle not available on the requested dates)."
                  className="mt-2 w-full resize-y rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                <p className="mt-1 text-xs text-slate-600">Minimum 5 characters. The reason is saved against this Vendor booking.</p>
                <div className="mt-3 flex justify-end">
                  <Button type="button" disabled={saving || waitlistReason.trim().length < 5 || waitlistReason.trim().length > 1000}
                    onClick={() => void submitBookingResponse('waitlist')}
                    className="bg-amber-600 text-white hover:bg-amber-700">
                    {saving ? 'Saving…' : 'Submit Waitlist'}
                  </Button>
                </div>
              </div>}
            </div>}
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Close</Button>
              {tab === 'handler' && <Button type="button" onClick={() => { setError(''); setTab('confirm'); }}
                className="bg-gradient-to-r from-violet-700 to-pink-500 text-white hover:opacity-90">
                Next: Confirm Booking
              </Button>}
              {(tab === 'vehicle' || tab === 'driver') && <Button type="button" onClick={() => void submit()} disabled={saving || loading || (tab === 'vehicle' && !selectedVehicle) || (tab === 'driver' && (!driverId || !activeDriverVehicle || !activeDriverVehicle.isAvailable))}
                className="bg-gradient-to-r from-violet-700 to-pink-500 text-white hover:opacity-90">
                {saving ? 'Saving…' : 'Save'}
              </Button>}
            </div>
          </>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
