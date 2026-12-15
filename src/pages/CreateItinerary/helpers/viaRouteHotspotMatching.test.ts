import { describe, expect, it } from "vitest";
import type { HotspotListItem } from "@/services/hotspotService";
import { buildViaHotspotIndex, normalizeViaHotspotKey, splitViaHotspotsByPriority } from "./viaRouteHotspotMatching";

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
  it("shows all priorities 1-3, including ties, before optional other matches", () => {
    const all = buildViaHotspotIndex([
      hotspot("4", "Other 4", 4, ["Kanchi"]), hotspot("3", "Top 3 A", 3, ["Kanchi"]),
      hotspot("1", "Top 1", 1, ["Kanchi"]), hotspot("5", "Other unranked", 0, ["Kanchi"]),
      hotspot("6", "Top 3 B", 3, ["Kanchi"]), hotspot("2", "Top 2", 2, ["Kanchi"]),
    ]).get("kanchi") ?? [];
    const groups = splitViaHotspotsByPriority(all);
    expect(groups.priority.map(h => h.id)).toEqual(["1", "2", "3", "6"]);
    expect(groups.additional.map(h => h.id)).toEqual(["4", "5"]);
  });
  it("keeps all options under Add More when no priorities 1-3 exist", () => {
    const groups = splitViaHotspotsByPriority([hotspot("8", "Low", 8, ["Kanchi"])]);
    expect(groups.priority).toHaveLength(0);
    expect(groups.additional.map(h => h.id)).toEqual(["8"]);
  });
});
