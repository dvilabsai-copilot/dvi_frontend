// DVI_VENDOR_CHART_NO_SCHEMA_UI_V1
// DVI_VENDOR_OWN_CHART_PAGE_V4 — isolated read-only Vendor page
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Search, Truck, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import type {
  VehicleAvailabilityRow,
  VehicleAvailabilityCell,
  TransportAvailabilityPeriod,
} from "@/services/vehicle-availability";

type OwnChart = {
  dates: string[];
  rows: VehicleAvailabilityRow[];
  periods: TransportAvailabilityPeriod[];
  vendorName: string;
};

function monthWindow() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const last = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(2, "0");
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${last}` };
}

function dateLabel(value: string) {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some(v => !Number.isFinite(v))) return value;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString("en-IN", {
    month: "short", day: "2-digit",
  });
}

function overlapsDate(period: TransportAvailabilityPeriod, day: string) {
  const dayStart = Date.parse(`${day}T00:00:00.000Z`);
  const dayEnd = dayStart + 86400000;
  return period.active && Date.parse(period.startsAt) < dayEnd && Date.parse(period.endsAt) > dayStart;
}

function statusForCell(
  row: VehicleAvailabilityRow,
  cell: VehicleAvailabilityCell | undefined,
  date: string,
  periods: TransportAvailabilityPeriod[],
) {
  if (row.registrationConflict) return { label: "Verify registration", cls: "bg-amber-100 text-amber-900" };
  const active = periods.find(p => p.kind !== "driver_leave" && p.resourceId === row.vehicleId && overlapsDate(p, date));
  if (active) {
    const labels: Record<string, string> = { maintenance: "Maintenance", reserved: "Reserved", blocked: "Blocked" };
    const styles: Record<string, string> = {
      maintenance: "bg-slate-200 text-slate-800",
      reserved: "bg-amber-100 text-amber-900",
      blocked: "bg-red-100 text-red-800",
    };
    return { label: labels[active.kind] ?? "Restricted", cls: styles[active.kind] ?? "bg-slate-200 text-slate-800" };
  }
  if (cell?.itineraryPlanId || cell?.isWithinTrip) {
    return { label: "Confirmed booking", cls: "bg-blue-100 text-blue-900" };
  }
  return { label: "Availability not verified", cls: "bg-slate-100 text-slate-600" };
}

/** Only the authenticated Vendor can access this page; vendor ID is resolved on the API. */
export default function VendorOwnAvailabilityPage() {
  const initial = useMemo(monthWindow, []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [vehicleType, setVehicleType] = useState("");
  const [location, setLocation] = useState("");
  const [search, setSearch] = useState("");
  const [chart, setChart] = useState<OwnChart | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (start: string, end: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
      setError("Choose a valid start date and end date.");
      return;
    }
    const durationDays = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;
    if (!Number.isFinite(durationDays) || durationDays > 92) {
      setError("Choose a date range of 93 days or fewer.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ dateFrom: start, dateTo: end });
      // No vendor ID is supplied by the browser: the backend uses the authenticated user.
      const result = (await api(`/vehicle-availability/vendor-own-chart?${params.toString()}`, {
        auth: true,
        cache: "no-store",
        redirectOnForbidden: false,
      })) as OwnChart;
      if (!Array.isArray(result?.rows) || !Array.isArray(result?.dates)) {
        throw new Error("Unexpected availability response. Please refresh the page.");
      }
      setChart({ ...result, periods: Array.isArray(result.periods) ? result.periods : [] });
    } catch (err) {
      setChart(null);
      setError(err instanceof Error ? err.message : "Unable to load your vehicle availability.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(initial.from, initial.to); }, [initial.from, initial.to, load]);

  const types = useMemo(() => Array.from(new Set((chart?.rows ?? []).map(r => r.vehicleTypeTitle).filter(Boolean))).sort(), [chart]);
  const locations = useMemo(() => Array.from(new Set((chart?.rows ?? []).flatMap(r =>
    r.cells.flatMap(c => (c.routeSegments ?? []).flatMap(s => [s.locationName, s.nextVisitingLocation]))
  ).filter(Boolean))).sort(), [chart]);
  const visible = useMemo(() => (chart?.rows ?? []).filter(row => {
    if (vehicleType && row.vehicleTypeTitle !== vehicleType) return false;
    if (location && !row.cells.some(c => (c.routeSegments ?? []).some(s => s.locationName === location || s.nextVisitingLocation === location))) return false;
    const haystack = `${row.vehicleTypeTitle} ${row.registrationNumber}`.toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [chart, vehicleType, location, search]);
  const driverLeaveCount = chart?.periods.filter(p => p.kind === "driver_leave" && p.active).length ?? 0;

  return (
    <div className="w-full min-w-0 space-y-3 py-3">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          <CalendarDays className="h-5 w-5 text-violet-600" />
          <h1 className="text-base font-semibold text-slate-900">List of Vehicle Availability</h1>
          <span className="ml-auto text-xs text-slate-500">{chart?.vendorName || "My vehicles"}</span>
        </div>
        <div className="grid grid-cols-1 items-end gap-3 p-3 md:grid-cols-2 xl:grid-cols-6">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Start Date
            <input aria-label="Start Date" type="date" value={from} onChange={e => setFrom(e.target.value)} className="h-9 rounded-md border border-slate-300 bg-white px-2 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            End Date
            <input aria-label="End Date" type="date" min={from} value={to} onChange={e => setTo(e.target.value)} className="h-9 rounded-md border border-slate-300 bg-white px-2 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Vehicle Type
            <select value={vehicleType} onChange={e => setVehicleType(e.target.value)} className="h-9 rounded-md border border-slate-300 bg-white px-2 font-normal">
              <option value="">All vehicle types</option>
              {types.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            Location
            <select value={location} onChange={e => setLocation(e.target.value)} className="h-9 rounded-md border border-slate-300 bg-white px-2 font-normal">
              <option value="">All locations</option>
              {locations.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <button type="button" disabled={loading} onClick={() => void load(from, to)} className="h-9 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
            {loading ? "Loading…" : "Apply"}
          </button>
          <button type="button" onClick={() => { setFrom(initial.from); setTo(initial.to); setVehicleType(""); setLocation(""); setSearch(""); void load(initial.from, initial.to); }} className="h-9 rounded-md border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-700">
            Clear
          </button>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900"><Truck className="h-4 w-4 text-violet-600" /> Vehicle Availability Chart</div>
          <div className="relative min-w-[180px]">
            <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vehicles" aria-label="Search vehicles" className="h-9 w-full rounded-md border border-slate-300 pl-8 pr-2 text-sm" />
          </div>
        </div>
        <div className="flex flex-wrap gap-3 px-3 py-2 text-xs text-slate-600">
          <span><span className="mr-1 text-emerald-500">●</span>Availability not verified — restrictions data unavailable</span>
          <span><span className="mr-1 text-blue-500">●</span>Confirmed booking</span>
          <span><span className="mr-1 text-slate-500">●</span>Maintenance</span>
          <span><span className="mr-1 text-amber-500">●</span>Reserved / registration conflict</span>
          <span><span className="mr-1 text-red-500">●</span>Blocked</span>
          {driverLeaveCount > 0 && <span><span className="mr-1 text-violet-500">●</span>Driver leave: {driverLeaveCount}</span>}
        </div>
        {error && <div role="alert" className="mx-3 mb-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        <div className="max-h-[68vh] overflow-auto">
          <table className="min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-600 text-white">
              <tr>
                <th className="sticky left-0 z-20 min-w-[180px] border border-slate-300 bg-slate-600 px-2 py-3 text-left">Vehicle Type / Registration</th>
                {(chart?.dates ?? []).map(d => <th key={d} className="min-w-[125px] border border-slate-300 px-2 py-3 text-left">{dateLabel(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {visible.map(row => <tr key={`${row.vendorId}-${row.vehicleId}`}>
                <td className="sticky left-0 z-[5] border border-slate-200 bg-white px-2 py-2 align-middle">
                  <div className="font-semibold text-slate-900">{row.vehicleTypeTitle}</div>
                  <div className="text-blue-700">{row.registrationNumber || "Registration unavailable"}</div>
                </td>
                {(chart?.dates ?? []).map(day => {
                  const cell = row.cells.find(c => c.date === day);
                  const status = statusForCell(row, cell, day, chart?.periods ?? []);
                  return <td key={day} className="border border-slate-200 p-1 text-center align-middle">
                    <span className={`block rounded px-2 py-1 text-[11px] font-medium ${status.cls}`} title={cell?.itineraryQuoteId ?? status.label}>{status.label}</span>
                  </td>;
                })}
              </tr>)}
              {!loading && visible.length === 0 && <tr><td colSpan={Math.max(1, 1 + (chart?.dates?.length ?? 0))} className="p-6 text-center text-slate-500">{error ? "Unable to load availability" : "No vehicles found for the selected filters"}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-xs text-slate-500">
          <span>{visible.length} matching vehicle{visible.length === 1 ? "" : "s"} — Vendor-only, read-only view</span>
          <span className="flex items-center gap-1"><ShieldCheck className="h-4 w-4" /> Vendor identity verified by API</span>
        </div>
      </div>
    </div>
  );
}
