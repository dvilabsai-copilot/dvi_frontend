import { useEffect, useState } from 'react';
import { vendorBookingActions, type VendorBookingResponse } from '@/services/vendorBookingActions';

type VendorBadgeState = {
  label: string;
  appearance: 'confirmed' | 'waitlist' | 'partial' | 'unavailable';
  description?: string;
};

// DVI_VENDOR_LIST_PERSISTED_STATUS_V10
// Never infer a Vendor's response from a vehicle assignment or a frontend click.
// The badges below are based only on Vendor-scoped, saved voucher statuses.
export function getVendorBookingStatusSummary(responses: VendorBookingResponse[]): VendorBadgeState | null {
  if (!responses.length) return null;
  const statuses = responses.map(row => Number(row.bookingStatus));
  const confirmed = statuses.filter(status => status === 4).length;
  const waitlisted = statuses.filter(status => status === 2).length;
  const reason = responses
    .filter(row => Number(row.bookingStatus) === 2)
    .map(row => String(row.waitlistReason || '').trim())
    .filter(Boolean).join(' | ');
  if (confirmed === statuses.length) {
    return { label: 'Vendor Confirmed', appearance: 'confirmed' };
  }
  if (waitlisted === statuses.length) {
    return { label: 'Waitlist', appearance: 'waitlist', description: reason };
  }
  if (confirmed || waitlisted) {
    return {
      label: `${confirmed + waitlisted} / ${statuses.length} responded`,
      appearance: 'partial',
      description: 'Some vehicle categories still need a response.' + (reason ? ` Waitlist reason: ${reason}` : ''),
    };
  }
  // Pending/blocked rows are not falsely shown as Vendor Confirmed.
  return null;
}

export function VendorBookingStatusBadge({ planId, refreshVersion = 0 }: {
  planId: number;
  refreshVersion?: number;
}) {
  const [status, setStatus] = useState<VendorBadgeState | null>(null);
  useEffect(() => {
    if (!Number.isSafeInteger(planId) || planId <= 0) {
      setStatus(null);
      return;
    }
    const controller = new AbortController();
    setStatus(null);
    vendorBookingActions.get(planId, controller.signal)
      .then(workspace => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(workspace?.bookingResponses)) {
          setStatus({ label: 'Status unavailable', appearance: 'unavailable', description: 'Unexpected Vendor status response.' });
          return;
        }
        setStatus(getVendorBookingStatusSummary(workspace.bookingResponses));
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setStatus({ label: 'Status unavailable', appearance: 'unavailable',
            description: error instanceof Error ? error.message : 'Unable to read Vendor booking status.' });
        }
      });
    return () => controller.abort();
  }, [planId, refreshVersion]);

  if (!status) return null;
  const colors: Record<VendorBadgeState['appearance'], string> = {
    confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    waitlist: 'border-amber-200 bg-amber-50 text-amber-900',
    partial: 'border-violet-200 bg-violet-50 text-violet-800',
    unavailable: 'border-slate-200 bg-slate-50 text-slate-600',
  };
  return (
    <span role="status" title={status.description || status.label}
      className={`inline-block max-w-[114px] rounded-xl border px-2.5 py-2 text-center text-[11px] font-semibold leading-4 ${colors[status.appearance]}`}>
      {status.label}
    </span>
  );
}
