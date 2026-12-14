import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { hotspotGalleryCreditUrl } from "@/lib/hotspotGalleryCredit";
import { HotspotGalleryCaption } from "./HotspotGalleryCaption";

const photo = "https://staging.dvi.travel/uploads/hotspot_gallery/credited-0123456789abcdef0123456789abcdef.jpg";
const credit = {
  title: "Temple hall", photographer: "Sailko", sourceUrl: "https://commons.wikimedia.org/wiki/File:Temple_hall.jpg",
  license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("uses a separate caption with live source and license links", async () => {
  const request = vi.fn().mockResolvedValue(Response.json(credit));
  vi.stubGlobal("fetch", request);
  const { container, rerender } = render(<figure><HotspotGalleryCaption imageUrl={photo} /></figure>);
  expect(await screen.findByText("Photo by Sailko", { exact: false })).toBeInTheDocument();
  expect(container.querySelector("figcaption")).toHaveTextContent("Temple hall");
  expect(screen.getByRole("link", { name: "Wikimedia Commons" })).toHaveAttribute("href", credit.sourceUrl);
  expect(screen.getByRole("link", { name: credit.license })).toHaveAttribute("href", credit.licenseUrl);
  expect(request).toHaveBeenCalledExactlyOnceWith(photo + ".attribution.json", expect.objectContaining({ credentials: "omit" }));
  rerender(<figure><HotspotGalleryCaption imageUrl="/uploads/hotspot_gallery/original.jpg" /></figure>);
  expect(container.querySelector("figcaption")).not.toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
});

it("does not request captions for activity gallery or original photos", () => {
  expect(hotspotGalleryCreditUrl("/uploads/activity/credited-0123456789abcdef0123456789abcdef.jpg")).toBeUndefined();
  expect(hotspotGalleryCreditUrl("/uploads/hotspot_gallery/original.jpg")).toBeUndefined();
  const png = photo.replace(/\.jpg$/, ".png");
  expect(hotspotGalleryCreditUrl(png)).toBe(png + ".attribution.json");
});
