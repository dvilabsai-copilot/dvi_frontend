export type JourneyTransport = "plane" | "train" | "bus" | "car";
export type CinematicStage = "arrival" | "road" | "departure" | "complete";
export const ARRIVAL_MS = 3600;
export const DEPARTURE_MS = 3200;
export const SUCCESS_MS = 450;
export const MIN_ROAD_MS = 2200;

export function placeTransport(value: unknown, selectedType?: unknown): JourneyTransport {
  const explicit = String(selectedType ?? "").normalize("NFKC").toLowerCase().replace(/[_-]+/g, " ").trim();
  if (/\b(airport|air port|flight|airplane)\b/.test(explicit)) return "plane";
  if (/\b(train|railway|railroad|rail)\b/.test(explicit)) return "train";
  if (/\b(bus|coach)\b/.test(explicit)) return "bus";
  if (/\b(car|cab|vehicle|taxi)\b/.test(explicit)) return "car";
  const place = String(value ?? "").normalize("NFKC").toLowerCase()
    .replace(/[.,()/_-]/g, " ").replace(/\s+/g, " ").trim();
  if (/\b(airport|aerodrome|airfield|airstrip|air terminal|air port|flight|airplane)\b/.test(place)) return "plane";
  if (/\b(railway|rail station|railroad|railway station|train|junction|terminus|egmore|jct|jn|metro station)\b/.test(place) ||
      /\b(chennai central|mumbai central|trivandrum central|thiruvananthapuram central|howrah station|new delhi station)\b/.test(place)) return "train";
  if (/\b(isbt|bus stand|bus station|bus terminal|bus depot|bus stop|busport|bus)\b/.test(place)) return "bus";
  return "car";
}

export function cinematicStage(phase: "saving" | "loading-details" | "arrived", introDone: boolean, outroDone: boolean, reducedMotion: boolean): CinematicStage {
  if (phase === "arrived") return outroDone || reducedMotion ? "complete" : "departure";
  return introDone || reducedMotion || phase === "loading-details" ? "road" : "arrival";
}

export function cinematicClip(stage: CinematicStage, transport: JourneyTransport): "arrival" | "road" | "departure" | null {
  if (stage === "road") return "road";
  if (stage === "complete") return null;
  if (transport === "plane") return stage;
  if (transport === "car") return "road";
  return null;
}
