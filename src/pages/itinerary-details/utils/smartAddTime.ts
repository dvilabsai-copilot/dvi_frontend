export function clock(minutes: number) {
  return [Math.floor(minutes / 60), Math.floor(minutes % 60)].map(n => String(n).padStart(2, "0")).join(":");
}
