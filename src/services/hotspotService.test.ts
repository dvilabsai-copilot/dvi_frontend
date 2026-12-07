import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { hotspotService, type HotspotFormData } from "./hotspotService";

vi.mock("@/lib/api", () => ({ api: vi.fn(), API_BASE_URL: "", getToken: () => "" }));

describe("Hotspot Master selective edits", () => {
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
