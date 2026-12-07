export type HotspotGalleryPhoto = {
  id: number;
  title: string;
  url: string;
  sourceUrl: string;
  creator: string;
  license: string;
  licenseUrl: string;
};

type CommonsImage = {
  mime?: string;
  thumburl?: string;
  extmetadata?: Record<string, { value?: string }>;
};

const maxUploadBytes = 8 * 1024 * 1024;
const licenses = /^https?:\/\/creativecommons\.org\/(?:licenses\/(?:by|by-sa)\/[234]\.\d|publicdomain\/(?:zero|mark)\/1\.0)\/?$/i;
const photoMime = /^image\/(?:jpeg|png)$/i;

function isCommonsPhotoUrl(value?: string): value is string {
  if (!value) return false;
  const url = URL.parse(value);
  return !!url && url.protocol === "https:" && !url.port && !url.username && !url.password &&
    ["thumb.wikimedia.org", "upload.wikimedia.org"].includes(url.hostname) &&
    url.pathname.startsWith("/wikipedia/commons/");
}

function plainText(html = "") {
  const template = document.createElement("template");
  template.innerHTML = html;
  return (template.content.textContent ?? "").replace(/\s+/g, " ").trim();
}

export async function findHotspotGalleryPhotos(name: string, city: string, signal: AbortSignal) {
  const query = new URLSearchParams({
    action: "query", generator: "search", gsrnamespace: "6", gsrlimit: "8",
    gsrsearch: `${name} ${city} filetype:bitmap`,
    prop: "imageinfo", iiprop: "url|mime|extmetadata", iiurlwidth: "960",
    iiextmetadatafilter: "Artist|Attribution|LicenseShortName|LicenseUrl|NonFree|Restrictions",
    format: "json", formatversion: "2", origin: "*",
  });
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${query}`, {
    credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
    headers: { "Api-User-Agent": "DViHotspotGallery/1.0 (https://dvi.travel/)" },
  });
  if (!response.ok) throw new Error("Wikimedia Commons lookup failed");
  const data = await response.json() as {
    error?: unknown;
    query?: { pages?: Array<{ pageid: number; index: number; title: string; imageinfo?: CommonsImage[] }> };
  };
  if (data.error) throw new Error("Wikimedia Commons lookup failed");
  const photos: HotspotGalleryPhoto[] = [];
  for (const page of (data.query?.pages ?? []).sort((a, b) => a.index - b.index)) {
    const image = page.imageinfo?.[0];
    const metadata = image?.extmetadata;
    const licenseUrl = metadata?.LicenseUrl?.value;
    const license = plainText(metadata?.LicenseShortName?.value);
    const creator = plainText(metadata?.Attribution?.value || metadata?.Artist?.value);
    if (!Number.isSafeInteger(page.pageid) || page.pageid <= 0 || !page.title ||
        !isCommonsPhotoUrl(image?.thumburl) || !photoMime.test(image?.mime ?? "") ||
        !licenseUrl || !licenses.test(licenseUrl) || !license || !creator || creator.length > 300 ||
        metadata?.Restrictions?.value || metadata?.NonFree?.value === "true") continue;
    photos.push({
      id: page.pageid,
      title: page.title.replace(/^File:/i, "").replace(/\.[^.]+$/, ""),
      url: image.thumburl,
      sourceUrl: `https://commons.wikimedia.org/?curid=${page.pageid}`,
      creator,
      license,
      licenseUrl: licenseUrl.replace(/^http:/i, "https:"),
    });
  }
  return photos;
}

export async function prepareHotspotGalleryPhoto(photo: HotspotGalleryPhoto) {
  if (!isCommonsPhotoUrl(photo.url)) throw new Error("Invalid gallery photo source");
  const response = await fetch(photo.url, {
    credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || Number(response.headers.get("Content-Length")) > maxUploadBytes) {
    throw new Error("Gallery photo could not be downloaded");
  }
  const image = await response.blob();
  if (!photoMime.test(image.type) || image.size > maxUploadBytes) throw new Error("Invalid gallery photo");

  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    canvas.width = Math.max(960, width);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Gallery photo could not be credited");

    // Include the credit in the saved file because itinerary galleries reuse the image by URL.
    const caption = `${photo.title}\nPhoto: ${photo.creator} · ${photo.license}\n${photo.sourceUrl}\n${photo.licenseUrl} · Resized with credit added`;
    context.font = "20px sans-serif";
    const lines = caption.split("\n").flatMap(line => {
      const wrapped: string[] = [];
      let current = "";
      for (const word of line.split(" ")) {
        const next = current ? current + " " + word : word;
        if (current && context.measureText(next).width > canvas.width - 48) {
          wrapped.push(current);
          current = word;
        } else {
          current = next;
        }
      }
      return [...wrapped, current];
    });
    canvas.height = height + 28 * lines.length + 36;
    context.fillStyle = "#182230";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, Math.round((canvas.width - width) / 2), 0, width, height);
    context.fillStyle = "#ffffff";
    context.font = "20px sans-serif";
    lines.forEach((line, index) => context.fillText(line, 24, height + 32 + index * 28, canvas.width - 48));
    const credited = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!credited || credited.size > maxUploadBytes) throw new Error("Gallery photo could not be saved");
    return new File([credited], `commons-${photo.id}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
