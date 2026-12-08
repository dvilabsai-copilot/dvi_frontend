import type { AutoSuggestOption } from "@/components/AutoSuggestSelect";
import type { LocationOption } from "@/services/itineraryDropdownsMock";

/**
 * Keep all server-returned matching destinations prominent, without removing
 * other saved Source locations. No invented places; preserve the master label
 * for duplicates. Only changes presentation order, NOT route validation.
 */
export function mergeCompleteDepartureLocationOptions(
  sources: readonly LocationOption[],
  matchedDestinations: readonly LocationOption[],
  arrivalLocation: string,
): AutoSuggestOption[] {
  const normalize = (text: unknown) => String(text ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const canonical = new Map<string, string>();
  for (const location of sources) {
    const value = String(location.name ?? "").trim();
    const key = normalize(value);
    if (key && !canonical.has(key)) canonical.set(key, value);
  }
  const seen = new Set<string>();
  const output: AutoSuggestOption[] = [];
  // Matching destinations first; general master locations remain available.
  for (const location of [...matchedDestinations, ...sources]) {
    const raw = String(location.name ?? "").trim();
    const key = normalize(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const name = canonical.get(key) ?? raw;
    output.push({ value: name, label: name });
  }
  const selectedKey = normalize(arrivalLocation);
  if (!selectedKey) return output;
  const index = output.findIndex((item) => normalize(item.value) === selectedKey);
  if (index > 0) output.unshift(...output.splice(index, 1));
  return output;
}
