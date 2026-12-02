export function hasItineraryQuotePrefix(value: string): boolean {
  return value.startsWith("DVI") || value.startsWith("VSR");
}
