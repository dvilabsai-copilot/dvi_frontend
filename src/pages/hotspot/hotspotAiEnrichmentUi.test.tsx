import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HotspotForm from "./HotspotForm";
import { hotspotService, type HotspotAiPreview } from "@/services/hotspotService";
import { findHotspotGalleryPhotos, prepareHotspotGalleryPhoto, type HotspotGalleryPhoto } from "./hotspotGalleryPhotos";
vi.mock("./hotspotGalleryPhotos", () => ({
  findHotspotGalleryPhotos: vi.fn(),
  prepareHotspotGalleryPhoto: vi.fn(),
}));

const auth = vi.hoisted(() => ({ role: 1 }));
vi.mock("@/services/accessControl", () => ({
  getAuthenticatedRoleId: () => auth.role,
  isTravelExpertUIAccount: () => auth.role === 8,
}));
vi.mock("@/services/hotspotService", () => ({
  hotspotService: {
    getFormOptions: vi.fn(),
    getHotspotForm: vi.fn(),
    previewAiEnrichment: vi.fn(),
    findGalleryVideo: vi.fn(),
    saveHotspot: vi.fn(),
    saveHotspotEdits: vi.fn(),
    fileBase: () => "https://example.com",
    uploadGallery: vi.fn(),
  },
}));

const source = { title: "Venue operator", url: "https://museum.example/visit", retrievedAt: "2026-12-07T00:00:00.000Z" };
const disclaimer = "Remove footwear before entering the inner courtyard.";
const disclaimerLabel = "Hotspot Disclaimer (Optional)";
const monday = { is24Hours: false, closed24Hours: false,
  timeSlots: [{ start: "09:00", end: "12:00" }, { start: "16:00", end: "20:00" }] };
const venue = { id: "candidate-one", name: "Palace Museum", city: "Mysore", source };
const galleryPhotos: HotspotGalleryPhoto[] = ["Museum facade", "Museum courtyard", "Museum entrance"].map((title, index) => ({
  id: index + 1, title, url: "https://upload.wikimedia.org/wikipedia/commons/sample.jpg",
  sourceUrl: `https://commons.wikimedia.org/?curid=${index + 1}`, creator: "Venue photographer",
  license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
}));
const result: HotspotAiPreview = {
  status: "partial", venue, duplicates: [], candidates: [], warnings: [], usage: null, cached: false, requestId: "request-1",
  suggestions: {
    name: venue.name, description: "A sourced description", disclaimer, latitude: "12.3", longitude: "76.6",
    duration: "01:30", rating: 4.2, locations: ["Mysore"], type: "museum",
    openingHours: { monday, sunday: { is24Hours: true, closed24Hours: false, timeSlots: [] } },
  },
  fieldEvidence: [{ field: "duration", status: "suggested", sources: [source] },
    { field: "disclaimer", status: "verified", sources: [source] }],
};

function Returned() {
  const location = useLocation();
  return <output aria-label="Restored navigation">{JSON.stringify(location.state)}</output>;
}

function mount(path = "/hotspots/new", state?: object) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <div id="dvi-hotspot-add-header-slot" />
      <Routes>
        <Route path="/hotspots/new" element={<HotspotForm />} />
        <Route path="/hotspots/:id/edit" element={<HotspotForm />} />
        <Route path="/hotspots" element={<Returned />} />
        <Route path="/itinerary-details/:id" element={<Returned />} />
      </Routes>
    </MemoryRouter>,
  );
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit() {
  fireEvent.submit(document.getElementById("dvi-hotspot-add-form")!);
}

function previewButton() {
  return screen.getByRole("button", { name: "Auto-fill with AI" });
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  auth.role = 1;
  vi.mocked(hotspotService.getFormOptions).mockResolvedValue({
    hotspotTypes: ["museum"], locations: ["Mysore", "Kochi"], toLocations: [], vehicleTypes: [],
  });
  vi.mocked(hotspotService.previewAiEnrichment).mockResolvedValue(result);
  vi.mocked(hotspotService.findGalleryVideo).mockResolvedValue({ status: "not_found", video: null });
  vi.mocked(hotspotService.saveHotspot).mockResolvedValue({ id: 27 });
  vi.mocked(hotspotService.uploadGallery).mockResolvedValue({ ok: true, id: 2, url: "/image.jpg", name: "image.jpg" });
  vi.mocked(findHotspotGalleryPhotos).mockResolvedValue(galleryPhotos);
  vi.mocked(prepareHotspotGalleryPhoto).mockImplementation(async photo =>
    new File(["test fixture"], `commons-${photo.id}.jpg`, { type: "image/jpeg" }));
});

afterEach(cleanup);

describe("Hotspot Master AI preview", () => {
  it("uses a single portal action and only fills reviewed suggestions before one explicit master Save", async () => {
    const video = { title: "Palace Museum tour", url: "https://www.youtube.com/watch?v=abcdefghijk", source };
    vi.mocked(hotspotService.findGalleryVideo).mockResolvedValue({ status: "matched", video });
    mount();
    expect(previewButton()).toBeDisabled();
    expect(screen.getAllByLabelText("Hotspot Name *")).toHaveLength(1);
    expect(screen.queryByLabelText("Hotspot Type *")).not.toBeInTheDocument();
    change("Hotspot Name *", "Palace museum");
    change("Hotspot Priority *", "14");
    change("Adult Entry Cost (₹)*", "50");
    change("Hotspot Description *", "Original description");
    change("Hotspot Video URL *", "https://example.com/video");
    change("Duration *", "01:15");
    change("Duration *", "01:00");
    expect(hotspotService.previewAiEnrichment).not.toHaveBeenCalled();
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    await screen.findByText(/Choose suggestions to apply/);
    expect(screen.getByText("09:00–12:00, 16:00–20:00")).toBeInTheDocument();
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue(disclaimer);
    expect(screen.getByText("Hotspot Disclaimer sources").closest("p")).toHaveTextContent(source.title);
    expect(hotspotService.saveHotspot).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply selected suggestions" }));
    expect(screen.getByLabelText("Latitude *")).toHaveValue("12.3");
    expect(screen.getByLabelText("Hotspot Name *")).toHaveValue("Palace museum");
    expect(screen.getByLabelText("Duration *")).toHaveValue("01:00");
    expect(screen.getByLabelText("Hotspot Description *")).toHaveValue("Original description");
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue(disclaimer);
    expect(screen.getByLabelText("Hotspot Priority *")).toHaveValue(14);
    expect(screen.getByLabelText("Adult Entry Cost (₹)*")).toHaveValue(50);
    fireEvent.click(screen.getByRole("button", { name: "Find gallery photos and video" }));
    const useVideo = await screen.findByRole("button", { name: "Replace video URL" });
    expect(screen.getByRole("link", { name: video.title })).toHaveAttribute("href", video.url);
    expect(screen.getByLabelText("Hotspot Video URL *")).toHaveValue("https://example.com/video");
    fireEvent.click(useVideo);
    expect(screen.getByLabelText("Hotspot Video URL *")).toHaveValue(video.url);
    const facade = await screen.findByRole("checkbox", { name: "Museum facade" });
    expect(facade).not.toBeChecked();
    fireEvent.click(facade);
    fireEvent.click(screen.getByRole("button", { name: "Add selected photos to gallery" }));
    expect(screen.getByText("1 suggested photo queued for upload on save.")).toBeInTheDocument();
    expect(hotspotService.uploadGallery).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Save$/ })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/reviewed the priority/i));
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    await screen.findByLabelText("Restored navigation");
    expect(hotspotService.previewAiEnrichment).toHaveBeenCalledTimes(1);
    expect(hotspotService.saveHotspot).toHaveBeenCalledTimes(1);
    expect(hotspotService.saveHotspot).toHaveBeenCalledWith(expect.objectContaining({ videoUrl: video.url }));
    expect(findHotspotGalleryPhotos).toHaveBeenCalledWith("Palace museum", venue.city, expect.any(AbortSignal));
    expect(prepareHotspotGalleryPhoto).toHaveBeenCalledExactlyOnceWith(galleryPhotos[0]);
    expect(hotspotService.uploadGallery).toHaveBeenCalledExactlyOnceWith(27, expect.any(File), {
      title: galleryPhotos[0].title, photographer: galleryPhotos[0].creator, sourceUrl: galleryPhotos[0].sourceUrl,
      license: galleryPhotos[0].license, licenseUrl: galleryPhotos[0].licenseUrl,
    });
    expect(hotspotService.saveHotspot).toHaveBeenCalledWith(expect.objectContaining({
      priority: 14, adultCost: 50, toLocations: [], disclaimer,
      openingHours: expect.objectContaining({
        monday, sunday: expect.objectContaining({ is24Hours: true }),
        friday: { is24Hours: false, closed24Hours: false, timeSlots: [] },
      }),
    }));
  }, 15_000);

  it.each([1, 3])("keeps a manually entered disclaimer and respects editor permissions (role %s)", async role => {
    auth.role = role;
    mount();
    change("Hotspot Name *", venue.name);
    if (role === 1) change(disclaimerLabel, "Existing visitor note");
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    fireEvent.click(await screen.findByRole("button", { name: "Apply selected suggestions" }));
    expect(screen.queryByRole("checkbox", { name: /Hotspot Disclaimer/ })).not.toBeInTheDocument();
    if (role === 1) expect(screen.getByLabelText(disclaimerLabel)).toHaveValue("Existing visitor note");
    else expect(screen.queryByLabelText(disclaimerLabel)).not.toBeInTheDocument();
  });

  it("aborts and discards a late response after the name or location changes", async () => {
    let finish!: (value: HotspotAiPreview) => void;
    vi.mocked(hotspotService.previewAiEnrichment).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    mount();
    change("Hotspot Name *", "First name");
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    const signal = vi.mocked(hotspotService.previewAiEnrichment).mock.calls[0][1];
    change("Hotspot Name *", "Second name");
    expect(signal?.aborted).toBe(true);
    await act(async () => { finish(result); });
    expect(screen.queryByText("Apply selected suggestions")).not.toBeInTheDocument();
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue("");
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    await screen.findByText("Apply selected suggestions");
    change("Hotspot From Location *", "Kochi");
    fireEvent.keyDown(screen.getByLabelText("Hotspot From Location *"), { key: "Enter" });
    expect(screen.queryByText("Apply selected suggestions")).not.toBeInTheDocument();
    expect(hotspotService.previewAiEnrichment).toHaveBeenCalledTimes(2);
  });

  it("keeps a visitor note entered during a lookup or before a repeat lookup", async () => {
    let finish!: (value: HotspotAiPreview) => void;
    vi.mocked(hotspotService.previewAiEnrichment).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    mount();
    change("Hotspot Name *", venue.name);
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    change(disclaimerLabel, "My visitor note");
    await act(async () => { finish(result); });
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue("My visitor note");
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    await screen.findByText("Apply selected suggestions");
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue("My visitor note");
  });

  it("returns a newly saved hotspot to Smart Add without adding it to the itinerary", async () => {
    auth.role = 3;
    vi.mocked(hotspotService.previewAiEnrichment).mockRejectedValueOnce(new Error('unavailable'));
    mount('/hotspots/new', {dviSmartAddReturn: {
      returnTo: '/itinerary-details/quote', planId: 12, routeId: 22, searchQuery: 'New Museum',
    }});
    expect(screen.getByLabelText('Hotspot Name *')).toHaveValue('New Museum');
    change('Hotspot Location *', 'Mysore');
    fireEvent.keyDown(screen.getByLabelText('Hotspot Location *'), {key: 'Enter'});
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    await screen.findByText(/search failed.*continue manually/);
    await waitFor(() => expect(screen.getByRole('button', {name: /^Save$/})).toBeEnabled());
    submit();
    const returned = await screen.findByLabelText('Restored navigation');
    expect(returned).toHaveTextContent('"createdId":27');
    expect(returned).toHaveTextContent('"routeId":22');
    expect(returned).toHaveTextContent('"hotspotName":"New Museum"');
    expect(hotspotService.saveHotspot).toHaveBeenCalledTimes(1);
  });

  it("uses the Fit Here city for Travel Expert and returns an existing duplicate without a new save", async () => {
    auth.role = 8;
    vi.mocked(hotspotService.previewAiEnrichment).mockResolvedValue({
      ...result, status: "duplicate", duplicates: [{ id: 120, name: venue.name }], suggestions: {},
    });
    mount("/hotspots/new", {
      dviFitHereReturn: { returnTo: "/itinerary-details/88", planId: 88, routeId: 3, locationName: "Mysore", searchQuery: venue.name },
    });
    expect(screen.getByLabelText("Hotspot Name *")).toHaveValue(venue.name);
    expect(screen.getByLabelText("Hotspot Name *")).toBeInTheDocument();
    expect(document.querySelector("[data-dvi-te-hotspot-top-fields]")).toContainElement(previewButton());
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    fireEvent.click(await screen.findByRole("button", { name: "Use existing hotspot" }));
    expect(hotspotService.previewAiEnrichment).toHaveBeenCalledWith(
      { name: venue.name, cityHint: "Mysore", candidateId: undefined }, expect.any(AbortSignal),
    );
    expect(screen.getByLabelText("Restored navigation")).toHaveTextContent('"createdId":120');
    expect(hotspotService.saveHotspot).not.toHaveBeenCalled();
  });

  it("resolves ambiguous candidates only on selection and provides a city input", async () => {
    vi.mocked(hotspotService.previewAiEnrichment)
      .mockResolvedValueOnce({ ...result, status: "ambiguous", venue: undefined, candidates: [venue], suggestions: {} });
    mount();
    change("Hotspot Name *", venue.name);
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    expect(await screen.findByLabelText("City for AI search")).toBeInTheDocument();
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Select venue" }));
    await screen.findByText("Apply selected suggestions");
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue(disclaimer);
    expect(hotspotService.previewAiEnrichment).toHaveBeenLastCalledWith(
      { name: venue.name, cityHint: undefined, candidateId: venue.id }, expect.any(AbortSignal),
    );
  });

  it("keeps Staff’s manual flow available after search failure and retries gallery without a duplicate master", async () => {
    auth.role = 3;
    vi.mocked(hotspotService.previewAiEnrichment).mockRejectedValueOnce(new Error("unavailable"));
    vi.mocked(hotspotService.uploadGallery).mockRejectedValueOnce(new Error("upload failed"));
    mount();
    expect(screen.getByLabelText("Hotspot Type *")).toBeInTheDocument();
    change("Hotspot Name *", venue.name);
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    await screen.findByText(/search failed.*continue manually/);
    change("Hotspot Location *", "Mysore");
    fireEvent.keyDown(screen.getByLabelText("Hotspot Location *"), { key: "Enter" });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [new File(["fake"], "sample.jpg", { type: "image/jpeg" })] },
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      submit();
      await waitFor(() => expect(hotspotService.uploadGallery).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByRole("button", { name: /^Save$/ })).toBeEnabled());
      submit();
      await screen.findByLabelText("Restored navigation");
      expect(hotspotService.saveHotspot).toHaveBeenCalledTimes(1);
      expect(hotspotService.uploadGallery).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
    }
  });

  it("does not request AI or enable an update when edit details fail to load", async () => {
    vi.mocked(hotspotService.getHotspotForm).mockRejectedValueOnce(new Error("fixture"));
    mount("/hotspots/5/edit");
    await waitFor(() => expect(hotspotService.getHotspotForm).toHaveBeenCalledWith("5", expect.any(AbortSignal), false));
    expect(screen.queryByRole("button", { name: "Auto-fill with AI" })).not.toBeInTheDocument();
    expect(hotspotService.previewAiEnrichment).not.toHaveBeenCalled();
  });

  it("requires explicit selections on edit and preserves existing fields and weekdays", async () => {
    const originalMonday = { open24hrs: false, closed24hrs: false, slots: [{ id: 101, start: "07:00", end: "10:00" }] };
    const originalSunday = { open24hrs: false, closed24hrs: true, slots: [{ id: 102, start: "00:00", end: "23:59" }] };
    vi.mocked(hotspotService.getHotspotForm).mockResolvedValue({
      payload: {
        id: 5, hotspot_name: venue.name, hotspot_type: "museum", hotspot_priority: 14,
        hotspot_description: "Existing description", hotspot_landmark: null, hotspot_address: "Original address",
        hotspot_disclaimer: "Existing visitor note",
        hotspot_duration: "03:00", hotspot_location_list: ["Mysore"], hotspot_to_location_list: ["Kochi"],
        hotspot_adult_entry_cost: 25, hotspot_latitude: null, hotspot_longitude: null,
        gallery: [{ id: 4, name: "image.jpg" }], parkingCharges: [{ id: "38", vehicleTypeId: 1, charge: 90 }],
        operatingHours: { monday: originalMonday, sunday: originalSunday },
      },
      options: { hotspotTypes: ["museum"], locations: ["Mysore"], toLocations: [], vehicleTypes: [] },
    });
    vi.mocked(hotspotService.saveHotspotEdits).mockResolvedValue({ id: 5 });
    let finish!: (value: HotspotAiPreview) => void;
    vi.mocked(hotspotService.previewAiEnrichment).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    mount("/hotspots/5/edit");
    await screen.findByDisplayValue("Existing description");
    expect(hotspotService.previewAiEnrichment).not.toHaveBeenCalled();
    await waitFor(() => expect(previewButton()).toBeEnabled());
    fireEvent.click(previewButton());
    expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
    const panel = screen.getByRole("region", { name: "Hotspot suggestions" });
    expect(panel).toHaveTextContent("Searching for the venue and its sources…");
    expect(panel.compareDocumentPosition(screen.getByLabelText("Adult Entry Cost (₹)*")) &
      Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await act(async () => {
      finish({ ...result, venue: undefined, suggestions: {}, fieldEvidence: [],
        warnings: ["AI search is unavailable. You can continue entering the hotspot manually."] });
    });
    expect(panel).toHaveTextContent("AI search is unavailable");
    expect(screen.getByLabelText("Hotspot Description *")).toHaveValue("Existing description");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const apply = await screen.findByRole("button", { name: "Apply selected suggestions" });
    expect(hotspotService.previewAiEnrichment).toHaveBeenCalledTimes(2);
    expect(apply).toBeDisabled();
    expect(screen.getByText("Current · Existing description")).toBeInTheDocument();
    expect(screen.getByText("Current · 07:00–10:00")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Sunday.*Current.*Closed.*Suggested.*Open 24 hours/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: /Description.*Existing description.*A sourced description/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Monday.*07:00–10:00.*09:00–12:00/ }));
    fireEvent.click(apply);
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue("Existing visitor note");
    const disclaimerSuggestion = screen.getByRole("checkbox", { name: /Hotspot Disclaimer.*Existing visitor note/ });
    expect(disclaimerSuggestion).not.toBeChecked();
    fireEvent.click(disclaimerSuggestion);
    fireEvent.click(apply);
    expect(screen.getByLabelText(disclaimerLabel)).toHaveValue(disclaimer);
    expect(screen.getByLabelText("Hotspot Description *")).toHaveValue("A sourced description");
    expect(screen.getByLabelText("Duration *")).toHaveValue("03:00");
    expect(screen.getByLabelText("Hotspot Priority *")).toHaveValue(14);
    expect(hotspotService.saveHotspotEdits).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Go to gallery photos and video" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Museum facade" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Museum courtyard" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Museum entrance" }));
    fireEvent.click(screen.getByRole("button", { name: "Add selected photos to gallery" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove queued photo Museum entrance" }));
    expect(hotspotService.uploadGallery).not.toHaveBeenCalled();
    vi.mocked(hotspotService.uploadGallery)
      .mockResolvedValueOnce({ ok: true, id: 2, url: "/first.jpg", name: "first.jpg" })
      .mockRejectedValueOnce(new Error("Temporary upload failure"));
    fireEvent.click(screen.getByRole("button", { name: /^Update$/ }));
    await screen.findByText("Uploaded");
    expect(screen.getByRole("button", { name: "Remove queued photo Museum courtyard" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /^Update$/ }));
    await screen.findByLabelText("Restored navigation");
    expect(hotspotService.saveHotspotEdits).toHaveBeenCalledTimes(1);
    expect(hotspotService.findGalleryVideo).toHaveBeenCalledWith({ name: venue.name, cityHint: venue.city }, expect.any(AbortSignal), 5);
    expect(vi.mocked(hotspotService.uploadGallery).mock.calls.map(([id, file]) => [id, file.name])).toEqual([
      [5, "commons-1.jpg"], [5, "commons-2.jpg"], [5, "commons-2.jpg"],
    ]);
    expect(hotspotService.uploadGallery).toHaveBeenLastCalledWith(5, expect.any(File), {
      title: galleryPhotos[1].title, photographer: galleryPhotos[1].creator, sourceUrl: galleryPhotos[1].sourceUrl,
      license: galleryPhotos[1].license, licenseUrl: galleryPhotos[1].licenseUrl,
    });
    expect(hotspotService.previewAiEnrichment).toHaveBeenCalledWith(
      expect.objectContaining({ name: venue.name, cityHint: "Mysore" }), expect.any(AbortSignal), 5,
    );
    const [updated, baseline] = vi.mocked(hotspotService.saveHotspotEdits).mock.calls[0];
    expect(updated).toMatchObject({ id: 5, address: "Original address", duration: "03:00", priority: 14,
      adultCost: 25, disclaimer, parkingCharges: { "1": 90 }, toLocations: ["Kochi"], openingHours: { monday } });
    expect(updated.openingHours.sunday).toBe(baseline.openingHours.sunday);
    expect(updated.galleryImages).toBe(baseline.galleryImages);
    expect(hotspotService.saveHotspot).not.toHaveBeenCalled();
  }, 15_000);
});
