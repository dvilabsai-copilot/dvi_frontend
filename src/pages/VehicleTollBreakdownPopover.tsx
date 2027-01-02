import { useState } from "react";
import { Info, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buildVehicleTollBreakdown, toTollPaise, type TollBreakdownInput } from "./vehicleTollBreakdown";

type TollVendor = TollBreakdownInput & {
  vendorName?: string | null;
  branchName?: string | null;
};

type Props = {
  vendors: TollVendor[];
  vehicleTypeLabel: string;
  triggerText: string;
  triggerLabel: string;
  defaultIndex?: number;
  kind: "label" | "amount";
  formatCurrencyINR: (value: number | string | undefined | null) => string;
};

const vendorTitle = (vendor: TollVendor, index: number) =>
  vendor.vendorName?.trim() || `Vendor ${index + 1}`;

export function VehicleTollBreakdownPopover({
  vendors, vehicleTypeLabel, triggerText, triggerLabel,
  defaultIndex = 0, kind, formatCurrencyINR,
}: Props) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(defaultIndex);
  const selectedIndex = vendors[activeIndex] ? activeIndex : 0;
  const vendor = vendors[selectedIndex];
  if (!vendor) return <>{triggerText}</>;
  const changeOpen = (next: boolean) => {
    if (next) setActiveIndex(defaultIndex);
    setOpen(next);
  };
  const breakdown = buildVehicleTollBreakdown(vendor);
  const money = (paise: number | null) => paise === null ? "—" : formatCurrencyINR(paise / 100);
  const name = vendorTitle(vendor, selectedIndex);

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={triggerLabel}
          title="View toll charge breakup"
          className={`inline-flex items-center gap-1 rounded-sm text-purple-700 underline decoration-purple-300 underline-offset-2 hover:text-purple-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 ${kind === "label" ? "text-left" : "justify-end tabular-nums"}`}
        >
          {triggerText}
          {kind === "label" && <Info aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align={kind === "label" ? "start" : "end"}
        sideOffset={8}
        collisionPadding={12}
        aria-label="Toll charge breakup"
        className="z-[100] flex w-[420px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border-purple-200 bg-white p-0 text-gray-800 shadow-xl"
        style={{ maxHeight: "min(72vh, var(--radix-popover-content-available-height))" }}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-purple-100 bg-purple-50 px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-purple-950">Toll Charge Breakup</h3>
            <p className="mt-0.5 break-words text-xs text-purple-800">{name} · {vehicleTypeLabel}</p>
          </div>
          <button
            type="button"
            aria-label="Close toll charge breakup"
            onClick={() => changeOpen(false)}
            className="rounded p-1 text-purple-700 hover:bg-purple-100 focus-visible:outline focus-visible:outline-purple-600"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          {vendors.length > 1 && (
            <label className="block text-xs font-medium text-gray-700">
              Vendor
              <select
                aria-label="Toll breakdown vendor"
                value={selectedIndex}
                onChange={(event) => setActiveIndex(Number(event.target.value))}
                className="mt-1 block w-full rounded-md border border-purple-200 bg-white p-2 text-xs"
              >
                {vendors.map((item, index) => (
                  <option key={index} value={index}>
                    {vendorTitle(item, index)}{item.branchName ? ` — ${item.branchName}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {breakdown.days.length === 0 && (
            <p className="rounded-md bg-gray-50 p-3 text-gray-600">Day-wise toll details are not available for this quote.</p>
          )}
          {breakdown.days.map((day, index) => (
            <div key={index} className="overflow-hidden rounded-lg border border-gray-200">
              <div className="flex items-start justify-between gap-3 bg-gray-50 px-3 py-2">
                <span className="font-semibold text-gray-800">{day.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-purple-800">{money(day.paise)}</span>
              </div>
              <div className="space-y-1.5 px-3 py-2">
                {day.route && <p className="break-words text-gray-700">{day.route}</p>}
                {day.legs.filter(leg => leg.label.trim().replace(/\s+/g, " ").toLowerCase() !== day.route.trim().replace(/\s+/g, " ").toLowerCase()).map((leg, legIndex) => (
                  <div key={legIndex} className="flex items-start justify-between gap-3 border-t border-dashed border-gray-200 pt-1.5 text-gray-600">
                    <span className="min-w-0 break-words">{leg.label}</span>
                    <span className="shrink-0 tabular-nums font-medium">{money(leg.paise)}</span>
                  </div>
                ))}
                {(day.plazaPreviews ?? []).map((preview, previewIndex) => (
                  <div key={previewIndex} className="space-y-1.5 border-t border-purple-100 pt-2">
                    <p className="font-medium text-gray-700">
                      {day.route.trim().replace(/\s+/g, " ").toLowerCase() === `${preview.from} → ${preview.to}`.trim().replace(/\s+/g, " ").toLowerCase()
                        ? "Toll plaza reference" : `${preview.from} → ${preview.to} · Toll plaza reference`}
                    </p>
                    {preview.plazas.map((plaza, plazaIndex) => (
                      <div key={plazaIndex} className="flex items-start justify-between gap-3 border-t border-dashed border-gray-200 pt-1.5">
                        <div className="min-w-0">
                          <p className="break-words text-gray-800">{plaza.name}</p>
                          <p className="text-[11px] text-gray-500">
                            {plaza.charge === null ? "Potential plaza · charge not verified" : "Estimated toll"}
                            {plaza.charge === null && plaza.note ? ` · ${plaza.note}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 tabular-nums">{money(toTollPaise(plaza.charge))}</span>
                      </div>
                    ))}
                    {preview.estimatedTotal !== null ? (
                      <p className="flex justify-between gap-2 font-medium text-purple-800">
                        <span>Route estimate per vehicle</span>
                        <span>{money(toTollPaise(preview.estimatedTotal))}</span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-gray-500">{preview.reason || "Plaza details unavailable."}</p>
                    )}
                  </div>
                ))}
                {!day.legs.length && (
                  <p className="text-[11px] text-gray-500">
                    {day.paise === null ? "Day amount unavailable." :
                      day.paise === 0 ? "No toll charge recorded." : "Detailed route split unavailable; showing the saved day total."}
                  </p>
                )}
              </div>
            </div>
          ))}
          {breakdown.differencePaise !== null && breakdown.differencePaise !== 0 && (
            <div role="status" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
              Day-wise subtotal: {money(breakdown.dayTotalPaise)}.
              Difference from quoted total: {money(breakdown.differencePaise)}. No route allocation is available for this difference.
            </div>
          )}
          {breakdown.days.length > 0 && breakdown.dayTotalPaise === null && (
            <p role="status" className="rounded-md bg-amber-50 p-2 text-amber-900">
              Some day amounts are unavailable. Known day subtotal: {money(breakdown.knownPaise)}.
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-gray-500">
            Saved quote charges are unchanged. Plaza references are estimates, not verified FASTag transactions.
          </p>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-purple-200 bg-purple-50 px-4 py-3">
          <span className="text-xs font-semibold text-purple-950">Total Toll Charges</span>
          <span className="text-base font-bold tabular-nums text-purple-900" data-testid="toll-breakdown-total">{money(breakdown.totalPaise)}</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
