import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { hotspotService, type HotspotFormData } from "./hotspotService";

vi.mock("@/lib/api", () => ({ api: vi.fn(), API_BASE_URL: "", getToken: () => "" }));

describe("Hotspot Master selective edits", () => {
  it("creates a hotspot with an optional trimmed disclaimer", async () => {
    await hotspotService.saveHotspot({ name: "Temple", disclaimer: "  Remove footwear  " });
    expect(api).toHaveBeenLastCalledWith("/hotspots/form", expect.objectContaining({
      method: "POST", body: expect.objectContaining({ hotspot_disclaimer: "Remove footwear" }),
    }));
    await hotspotService.saveHotspot({ name: "Temple" });
    expect(vi.mocked(api).mock.calls.at(-1)?.[1]?.body).not.toHaveProperty("hotspot_disclaimer");
  });

  it("updates, clears, and preserves an unchanged disclaimer", async () => {
    const original = { id: 5, name: "Temple", description: "Original", disclaimer: "Old note" };
    await hotspotService.saveHotspotEdits({ ...original, disclaimer: "  New note  " }, original);
    expect(api).toHaveBeenLastCalledWith("/hotspots/5/form", expect.objectContaining({
      method: "PATCH", body: { hotspot_disclaimer: "New note" },
    }));
    await hotspotService.saveHotspotEdits({ ...original, disclaimer: "   " }, original);
    expect(api).toHaveBeenLastCalledWith("/hotspots/5/form", expect.objectContaining({
      method: "PATCH", body: { hotspot_disclaimer: null },
    }));
    await hotspotService.saveHotspotEdits({ ...original, description: "Updated" }, original);
    expect(api).toHaveBeenLastCalledWith("/hotspots/5/form", expect.objectContaining({
      method: "PATCH", body: { hotspot_description: "Updated" },
    }));
  });

  it("sends only changed fields and one changed weekday, without replacing children", async () => {
    const sunday = { is24Hours: true, closed24Hours: false, timeSlots: [{ start: "00:00", end: "23:59" }] };
    const original: Partial<HotspotFormData> = {
      id: 5, name: "Museum", description: "Original", latitude: "", longitude: "", duration: "01:00",
      locations: ["Mysore"], parkingCharges: { "2": 70 }, galleryImages: ["/image.jpg"],
      openingHours: { sunday, monday: { timeSlots: [{ start: "08:00", end: "09:00" }] } },
    };
    const monday = { is24Hours: false, closed24Hours: false, timeSlots: [{ start: "09:00", end: "17:00" }] };
    await hotspotService.saveHotspotEdits({
      ...original, description: "Reviewed", openingHours: { sunday, monday },
      galleryImages: [...original.galleryImages, "/just-uploaded.jpg"],
    }, original);
    expect(api).toHaveBeenLastCalledWith("/hotspots/5/form", expect.objectContaining({
      method: "PATCH", body: { hotspot_description: "Reviewed", openingHours: { monday } },
    }));
  });
});
