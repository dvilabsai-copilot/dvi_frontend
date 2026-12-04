import { useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CarFront, PauseCircle } from "lucide-react";
import { clearStandbyPreview, confirmDailyVehicleUsage, hasStandbyPreview, isDailyVehicleUsageDraftEnabled, type VehicleUsagePreviewRow } from "./dailyVehicleUsagePreview.utils";

type PreviewRoute = VehicleUsagePreviewRow & {
  id: number;
  day: number;
  date: string;
  source: string;
  next: string;
};

const identity = (row: PreviewRoute) => JSON.stringify([row.id, row.date, row.source, row.next]);
const complete = (row: PreviewRoute) => Boolean(row.source.trim() && row.next.trim() && row.date.trim());
const different = (row: PreviewRoute) => row.source.trim().toLowerCase() !== row.next.trim().toLowerCase();

/** Draft service selection; final confirmation remains gated. */
export function useDailyVehicleUsagePreview<T extends PreviewRoute>(
  rows: T[], setRows: Dispatch<SetStateAction<T[]>>, preference?: "both" | "hotel" | "vehicle",
) {
  const [pending, setPending] = useState<T | null>(null);
  const hasStandby = hasStandbyPreview(rows);
  const visible = isDailyVehicleUsageDraftEnabled() && (preference !== "hotel" || hasStandby);
  const enableAll = () => { setPending(null); setRows((prev) => prev.map(clearStandbyPreview)); };
  const toggle = (row: T) => {
    if (!visible) return;
    if (row.vehicleUsagePreview === "STANDBY") {
      setRows((prev) => prev.map((r) => identity(r) === identity(row) ? clearStandbyPreview(r) : r));
    } else if (preference !== "hotel" && complete(row)) setPending(row);
  };
  const confirm = () => {
    if (pending && visible && preference !== "hotel") {
      setRows((prev) => prev.map((r) => identity(r) === identity(pending) && complete(r)
        ? confirmDailyVehicleUsage(r) : r));
    }
    setPending(null);
  };
  return { visible, hasStandby, pending, toggle, confirm, enableAll, cancel: () => setPending(null) };
}

export function VehicleUsagePreviewControl({ row, onClick, disabled = false }: { row: PreviewRoute; onClick: () => void; disabled?: boolean }) {
  const standby = row.vehicleUsagePreview === "STANDBY";
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5">
      <button type="button" role="switch" aria-checked={!standby} aria-label={`Day ${row.day}: Vehicle Usage`}
        disabled={disabled || (!standby && !complete(row))} onClick={onClick}
        title={!complete(row) ? "Select From and To first" : standby ? "No Vehicle — click to enable" : "Vehicle Active — click to change"}
        className={`inline-flex h-8 max-w-full items-center justify-center gap-1 whitespace-nowrap rounded-md border px-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${standby ? "border-amber-200 bg-amber-50 text-amber-800" : "border-green-200 bg-green-50 text-green-700"}`}>
        {standby ? <PauseCircle className="h-3.5 w-3.5 shrink-0" /> : <CarFront className="h-3.5 w-3.5 shrink-0" />}
        {standby ? "No Vehicle" : "Active"}
      </button>
      {standby && different(row) && <span className="text-[10px] text-amber-800">Own Transport</span>}
    </div>
  );
}

export function VehicleUsagePreviewDialog({ pending, onCancel, onConfirm }: { pending: PreviewRoute | null; onCancel: () => void; onConfirm: () => void }) {
  return <Dialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) onCancel(); }}>
    <DialogContent className="z-[10001] sm:max-w-md">
      <DialogHeader>
        <DialogTitle>No Vehicle Required?</DialogTitle>
        <DialogDescription>Day {pending?.day} — No scheduled vehicle service. Rental charges remain applicable; hotel bookings are unaffected.</DialogDescription>
      </DialogHeader>
      <div className="space-y-2 text-sm text-slate-700">
        {pending && different(pending) && <p className="font-medium text-amber-800">Arrange your own transport from {pending.source} to {pending.next}.</p>}
        <p className="text-xs text-amber-800">Via stops and vehicle sightseeing will be cleared. For own transfers, reserved vehicle movement and rental remain chargeable. Draft only. Final booking confirmation is not yet enabled.</p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="button" className="bg-amber-600 hover:bg-amber-700" onClick={onConfirm}>Confirm</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
