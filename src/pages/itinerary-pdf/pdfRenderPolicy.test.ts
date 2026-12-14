import { describe, expect, it } from 'vitest';
import { firstAvailablePdfImage, getPdfVisibility, pdfImageCandidates, splitPdfLines } from './pdfRenderPolicy';

describe('A4 itinerary image and pagination policy', () => {
  it('splits 34 description lines without dropping or reordering any data', () => {
    const source = Array.from({ length: 34 }, (_, index) => `Detail ${index + 1}`);
    const chunks = splitPdfLines(source);
    expect(chunks.map((chunk) => chunk.length)).toEqual([13, 13, 8]);
    expect(chunks.flat()).toEqual(source);
  });
  it('preserves candidate order and tries gallery alternatives after a missing primary', () => {
    const images = pdfImageCandidates({
      image: '/uploads/hotspot_gallery/missing.jpg',
      galleryImages: ['/uploads/hotspot_gallery/other.jpg'],
      activities: [{ image: '/uploads/hotspot_gallery/activity.jpg' }],
    }, (url) => `http://127.0.0.1:4006${url}`, 'http://127.0.0.1:8081/view-itinerary/abc');
    expect(images.slice(0, 4)).toEqual([
      '/uploads/hotspot_gallery/missing.jpg',
      'http://127.0.0.1:4006/uploads/hotspot_gallery/missing.jpg',
      '/uploads/hotspot_gallery/other.jpg',
      'http://127.0.0.1:4006/uploads/hotspot_gallery/other.jpg',
    ]);
    expect(images).toContain('/uploads/hotspot_gallery/activity.jpg');
  });
  it('retries actual image loads after primary 404 or failed image decoder', async () => {
    const attempted: string[] = [];
    const photo = await firstAvailablePdfImage(['missing.jpg', 'bad.jpg', 'gallery.jpg'], async (src) => {
      attempted.push(src);
      if (src === 'missing.jpg') throw new Error('404');
      return src === 'gallery.jpg' ? 'jpeg-base64' : '';
    });
    expect(photo).toBe('jpeg-base64');
    expect(attempted).toEqual(['missing.jpg', 'bad.jpg', 'gallery.jpg']);
    expect(await firstAvailablePdfImage(['missing.jpg'], async () => '')).toBe('');
  });
  it('preserves hotel-only / transport-only / combined export visibility', () => {
    expect(getPdfVisibility(1)).toEqual({ hotelOnly: true, transportOnly: false });
    expect(getPdfVisibility('2')).toEqual({ hotelOnly: false, transportOnly: true });
    expect(getPdfVisibility(3)).toEqual({ hotelOnly: false, transportOnly: false });
  });
  it('does not fabricate photos when all inputs are missing', () => {
    expect(pdfImageCandidates({}, (x) => x, 'https://dvi.travel/view-itinerary/abc')).toEqual([]);
  });
});
