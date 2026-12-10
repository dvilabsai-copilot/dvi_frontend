/** Small pure layout/image rules shared by the A4 PDF renderer and its tests. */
export type PdfImageSource = {
  image?: string | null;
  galleryImages?: string[] | null;
  activities?: Array<{ image?: string | null; galleryImages?: string[] | null }> | null;
};

/** Preserve every line when splitting a long attraction description across cards. */
export function splitPdfLines(lines: readonly string[], maxLines = 13): string[][] {
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new Error('Invalid PDF line limit');
  const chunks: string[][] = [];
  for (let index = 0; index < lines.length; index += maxLines) {
    chunks.push(lines.slice(index, index + maxLines));
  }
  return chunks;
}

/** Try API/gallery/activity images in order; local /uploads URL is attempted first. */
export function pdfImageCandidates(
  segment: PdfImageSource,
  resolveImageUrl: (path: string) => string,
  currentHref: string,
): string[] {
  const assets = [segment.image, ...(segment.galleryImages ?? []),
    ...(segment.activities ?? []).flatMap((activity) => [activity.image, ...(activity.galleryImages ?? [])])];
  const urls: string[] = [];
  const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(new URL(currentHref).hostname);
  for (const value of assets) {
    const raw = String(value ?? '').trim();
    if (!raw) continue;
    const resolved = resolveImageUrl(raw) || raw;
    if (isLocal) {
      try {
        const url = new URL(resolved, currentHref);
        if (url.pathname.startsWith('/uploads/')) urls.push(url.pathname + url.search);
      } catch { /* Use original URL if it cannot be parsed. */ }
    }
    urls.push(resolved);
  }
  return [...new Set(urls)];
}

/** Sequentially try every supplied asset; one 404 must not hide a valid gallery photo. */
export async function firstAvailablePdfImage(
  candidates: readonly string[],
  load: (url: string) => Promise<string>,
): Promise<string> {
  for (const candidate of candidates) {
    try {
      const result = await load(candidate);
      if (result) return result;
    } catch { /* Try the next supplied candidate. */ }
  }
  return '';
}

/** Explicit 1=hotel only, 2=transport only, 3=transport+hotel compatibility. */
export function getPdfVisibility(value: number | string | null | undefined) {
  const preference = Number(value ?? 3);
  return { hotelOnly: preference === 1, transportOnly: preference === 2 };
}
