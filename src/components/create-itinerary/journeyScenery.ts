import type { DviJourneyLeg } from "@/lib/dviJourneyEvents";

export const ROAD_SCENE_MS = 2400;

const coastalAirports = /\b(cochin|kochi|nedumbassery|trivandrum|thiruvananthapuram|calicut|kozhikode|kannur|mangalore|mangaluru|goa|dabolim|mopa|cok|trv|ccj|cnn|ixe|goi|gox)\b/i;
const hillCountry = /\b(munnar|thekkady|periyar|kumily|vagamon|wayanad|idukki|ooty|coonoor|kodaikanal|valparai|munroe hills|coorg|kodagu|madikeri|yercaud|nelliampathy|ponmudi|athirappilly)\b/i;
const backwaters = /\b(alleppey|alappuzha|kumarakom|kuttanad|ashtamudi|vembanad|marari|munroe island|munrothuruthu|poovar|backwaters)\b/i;
const coast = /\b(fort kochi|cherai|varkala|kovalam|kanyakumari|rameswaram|dhanushkodi|mahabalipuram|pondicherry|puducherry|goa|gokarna|bekal|beach)\b/i;

export type RoadScenery = "coast" | "hills" | "backwaters" | "city";
export type AirportScenery = "airport-rain" | "airport-clear" | "airport-sunset";

export function roadScenery(place: string): RoadScenery {
  if (hillCountry.test(place)) return "hills";
  if (backwaters.test(place)) return "backwaters";
  if (coast.test(place)) return "coast";
  return "city";
}

export function airportScenery(place: string, stage: "arrival" | "departure"): AirportScenery {
  if (stage === "departure") return "airport-sunset";
  return coastalAirports.test(place) ? "airport-rain" : "airport-clear";
}

export function roadStops(legs: DviJourneyLeg[]) {
  const stops: string[] = [];
  for (const leg of legs) {
    for (const place of [...leg.via, leg.to]) {
      if (place.toLowerCase() !== stops[stops.length - 1]?.toLowerCase()) stops.push(place);
    }
  }
  return stops;
}
