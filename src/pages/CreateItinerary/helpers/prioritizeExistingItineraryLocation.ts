/**
 * Prefer a previously selected, REAL location without inventing route or dropdown records.
 * This changes display order only; it does not select values or bypass route validation.
 */
export function prioritizeExistingItineraryLocation<T extends { value: string }>(
  options: T[],
  selectedLocation: string | undefined,
): T[] {
  const normalize = (value: string) =>
    String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const selected = normalize(selectedLocation ?? "");
  if (!selected) return options;
  const index = options.findIndex((option) => normalize(option.value) === selected);
  if (index <= 0) return options;
  return [options[index], ...options.slice(0, index), ...options.slice(index + 1)];
}
