export type CalendarDate = string | Date | null | undefined;

/** Use calendar dates, not elapsed hours. Strings must be YYYY-MM-DD, DD-MM-YYYY or DD/MM/YYYY. */
function dayNumber(value: CalendarDate): number | null {
  let year: number, month: number, day: number;
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    year = value.getFullYear(); month = value.getMonth() + 1; day = value.getDate();
  } else if (typeof value === 'string') {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    const dmy = /^(\d{2})([-\/])(\d{2})\2(\d{4})$/.exec(value.trim());
    if (iso) { year = +iso[1]; month = +iso[2]; day = +iso[3]; }
    else if (dmy) { year = +dmy[4]; month = +dmy[3]; day = +dmy[1]; }
    else return null;
  } else return null;
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null;
  return utc.getTime() / 86_400_000;
}

export function getTripDuration(arrival: CalendarDate, departure: CalendarDate) {
  const start = dayNumber(arrival), end = dayNumber(departure);
  if (start === null || end === null || end < start) return null;
  const nights = end - start;
  return { nights, days: nights + 1, dateKey: `${start}-${end}` };
}

export function durationLabel(nights: number, days: number) {
  return `${nights} ${nights === 1 ? 'Night' : 'Nights'} · ${days} ${days === 1 ? 'Day' : 'Days'}`;
}
