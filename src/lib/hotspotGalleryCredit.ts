export type HotspotGalleryCredit = {
  title: string;
  photographer: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
};

// A credited image and its metadata share an immutable filename in the gallery.
export function hotspotGalleryCreditUrl(imageUrl: string) {
  const url = URL.parse(imageUrl, window.location.origin);
  if (!url || !/^https?:$/.test(url.protocol) ||
      !/\/uploads\/hotspot_gallery\/credited-[a-f0-9]{32}\.(?:jpg|png)$/.test(url.pathname)) return undefined;
  url.pathname += ".attribution.json";
  url.search = "";
  url.hash = "";
  return url.href;
}
