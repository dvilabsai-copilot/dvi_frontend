import { afterEach, expect, it, vi } from "vitest";
import { findHotspotGalleryPhotos } from "./hotspotGalleryPhotos";

afterEach(() => vi.unstubAllGlobals());

it("returns Commons photos with reusable licenses and text-only credits", async () => {
  const imageinfo = {
    mime: "image/jpeg",
    thumburl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/photo.jpg/960px-photo.jpg",
    extmetadata: {
      Artist: { value: '<a href="/wiki/User:Photographer">J. &amp; A.</a>' },
      LicenseShortName: { value: "CC BY-SA 4.0" },
      LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" },
    },
  };
  const page = { pageid: 14, index: 1, title: "File:Temple tower.jpg", imageinfo: [imageinfo] };
  const search = vi.fn().mockResolvedValue(Response.json({ query: {
    pages: [
      page,
      { ...page, pageid: 15, imageinfo: [{ ...imageinfo, thumburl: "https://third-party.example/photo.jpg" }] },
      { ...page, pageid: 16, imageinfo: [{ ...imageinfo, extmetadata: {
        ...imageinfo.extmetadata, LicenseUrl: { value: "https://creativecommons.org/licenses/by-nc/4.0/" },
      } }] },
      { ...page, pageid: 17, imageinfo: [{ ...imageinfo, extmetadata: {
        ...imageinfo.extmetadata, Restrictions: { value: "trademarked" },
      } }] },
    ],
  } }));
  vi.stubGlobal("fetch", search);
  expect(await findHotspotGalleryPhotos("Temple name", "Chennai", new AbortController().signal)).toEqual([{
    id: 14, title: "Temple tower", url: imageinfo.thumburl, sourceUrl: "https://commons.wikimedia.org/?curid=14",
    creator: "J. & A.", license: "CC BY-SA 4.0", licenseUrl: imageinfo.extmetadata.LicenseUrl.value,
  }]);
  const [endpoint, request] = search.mock.calls[0];
  expect(new URL(endpoint).searchParams.get("gsrsearch")).toBe("Temple name Chennai filetype:bitmap");
  expect(request.credentials).toBe("omit");
});
