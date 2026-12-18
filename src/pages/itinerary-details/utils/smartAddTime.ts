import type { SmartDay } from "@/services/smartAdd";

export function roadTotal(day: SmartDay, field: "km" | "road") {
  const drives = day.timeline.filter(r => r.kind === "Drive" || r.km != null || r.road != null);
  if (!drives.length || drives.some(r => r[field] == null)) return null;
  return drives.reduce((total, r) => total + (r[field] ?? 0), 0);
}

export function clock(minutes: number) {
  return [Math.floor(minutes / 60), Math.floor(minutes % 60)].map(n => String(n).padStart(2, "0")).join(":");
}
