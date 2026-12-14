import { describe, expect, it } from "vitest";
import type { HotspotListItem } from "@/services/hotspotService";
import { buildViaHotspotIndex, normalizeViaHotspotKey } from "./viaRouteHotspotMatching";

const hotspot = (id: string, name: string, priority: number, places: string[], toPlaces: string[] = []): HotspotListItem => ({
  id, name, priority, places, toPlaces, imageUrl: "", localHtml: "", foreignHtml: "",
});

describe("Via Route matching hotspots", () => {
  it("matches exact stored From/To location associations ignoring case and spacing", () => {
    const index = buildViaHotspotIndex([
      hotspot("2", "Museum", 5, ["Chennai Central Railway Station"]),
      hotspot("3", "Heritage stop", 1, ["Chennai International Airport"], ["Chennai Central Railway Station"]),
      hotspot("4", "Unrelated Chennai city hotspot", 1, ["Chennai Domestic Airport"]),
    ]);
    expect(index.get(normalizeViaHotspotKey(" CHENNAI   CENTRAL RAILWAY STATION "))?.map((x) => x.id)).toEqual(["3", "2"]);
  });
  it("does not duplicate a hotspot assigned on both sides", () => {
    const index = buildViaHotspotIndex([
      hotspot("1", "Linked both ways", 2, ["Chennai Central Railway Station"], ["chennai central railway station"]),
    ]);
    expect(index.get("chennai central railway station")?.map((x) => x.id)).toEqual(["1"]);
  });
  it("puts unspecified priority last and never matches partial location names", () => {
    const index = buildViaHotspotIndex([
      hotspot("1", "A zero priority", 0, ["Chennai Central Railway Station"]),
      hotspot("2", "A ranked hotspot", 4, ["Chennai Central Railway Station"]),
    ]);
    expect(index.get("chennai central railway station")?.map((x) => x.id)).toEqual(["2", "1"]);
    expect(index.get("chennai central")).toBeUndefined();
  });
});
