import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { hotspotGalleryCreditUrl, type HotspotGalleryCredit } from "@/lib/hotspotGalleryCredit";

function readCredit(value: unknown): HotspotGalleryCredit | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { title, photographer, sourceUrl, license, licenseUrl } = value as Partial<HotspotGalleryCredit>;
  if (typeof title !== "string" || typeof photographer !== "string" || typeof license !== "string" ||
      typeof sourceUrl !== "string" || !/^https:\/\/commons\.wikimedia\.org\//.test(sourceUrl) ||
      typeof licenseUrl !== "string" || !/^https:\/\/creativecommons\.org\/(licenses|publicdomain)\//.test(licenseUrl)) return undefined;
  return { title, photographer, sourceUrl, license, licenseUrl };
}

export function HotspotGalleryCaption({ imageUrl, className }: { imageUrl: string; className?: string }) {
  const url = hotspotGalleryCreditUrl(imageUrl);
  const [loaded, setLoaded] = useState<{ url: string; credit: HotspotGalleryCredit }>();
  useEffect(() => {
    if (!url) return;
    const request = new AbortController();
    void (async () => {
      try {
        const response = await fetch(url, { signal: request.signal, credentials: "omit" });
        if (!response.ok) return;
        const credit = readCredit(await response.json());
        if (credit && !request.signal.aborted) setLoaded({ url, credit });
      } catch {
        // Image display is independent of the credit request.
      }
    })();
    return () => request.abort();
  }, [url]);
  const credit = loaded?.url === url ? loaded?.credit : undefined;
  if (!credit) return null;
  return (
    <figcaption className={cn("break-words text-xs leading-relaxed text-muted-foreground", className)}>
      <span className="block font-medium text-foreground">{credit.title}</span>
      <span>Photo by {credit.photographer} · </span>
      <a className="underline" href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>
      {" · "}
      <a className="underline" href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.license}</a>
    </figcaption>
  );
}
