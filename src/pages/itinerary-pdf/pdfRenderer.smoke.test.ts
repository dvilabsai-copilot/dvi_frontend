import { describe, expect, it, vi } from 'vitest';

// Exercise the actual renderer with a lightweight jsPDF drawing recorder.
const state = vi.hoisted(() => ({ current: null as any }));
vi.mock('jspdf', () => {
  class RecordingPdf {
    pages: Array<Array<{ text: string; x: number; y: number }>> = [[]];
    currentPage = 0;
    filename = '';
    constructor() { state.current = this; }
    setFillColor() {} setTextColor() {} setDrawColor() {}
    setLineWidth() {} setFont() {} setFontSize() {}
    rect() {} roundedRect() {} line() {} addImage() {}
    text(value: string, x: number, y: number) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Nonfinite PDF position');
      this.pages[this.currentPage].push({ text: String(value), x, y });
    }
    splitTextToSize(value: string, width: number): string[] {
      const size = Math.max(15, Math.floor(width / 2.6));
      const lines: string[] = [];
      let remaining = String(value);
      while (remaining.length > size) {
        const end = Math.max(8, remaining.lastIndexOf(' ', size));
        lines.push(remaining.slice(0, end));
        remaining = remaining.slice(end).trimStart();
      }
      if (remaining) lines.push(remaining);
      return lines;
    }
    addPage() { this.pages.push([]); this.currentPage = this.pages.length - 1; }
    setPage(page: number) { this.currentPage = page - 1; }
    getNumberOfPages() { return this.pages.length; }
    save(filename: string) { this.filename = filename; return Promise.resolve(this); }
  }
  return { jsPDF: RecordingPdf };
});
vi.mock('jspdf-autotable', () => ({ default: () => {} }));
vi.mock('@/utils/hotelProviderDisplay', () => ({ replaceStaahBrandForDisplay: (name: string) => name }));

import { downloadReadableItineraryPdf } from './downloadReadableItineraryPdf';

const base = {
  quoteId: 'DVI_LAYOUT_TEST',
  dateRange: '2026-12-10 to 2026-12-13',
  dayCount: 4, nightCount: 3, adults: 2, roomCount: 1,
  packageIncludes: { description: 'Includes sightseeing and transport. '.repeat(230) },
  hotelGroups: [],
};
const options = {
  isIssued: false, pdfVehicleTotal: 3000, pdfProfitAmount: 500,
  transportOnlyPackageCost: 3500, logoElement: null,
  resolveImageUrl: (image: string) => image,
};

describe('Readable A4 PDF layout smoke checks', () => {
  it('keeps the final hotspot and long terms across continued A4 pages', async () => {
    const descriptions = Array.from({ length: 18 }, (_, index) => ({
      type: 'attraction', name: `Hotspot ${index + 1}`,
      description: 'Detailed sightseeing information with times and guest information. '.repeat(8),
      visitTime: '09:00 AM', duration: '45 minutes',
    }));
    await downloadReadableItineraryPdf({
      ...options,
      itinerary: { ...base, itineraryPreference: 3, days: [{
        dayNumber: 1, date: '2026-12-10',
        departure: 'A very long pickup location name near the railway station and central bus terminal',
        arrival: 'A second very long sightseeing destination and coastal village',
        segments: descriptions,
      }] },
    });
    const pdf = state.current;
    const items = pdf.pages.flat();
    const words = items.map((item: { text: string }) => item.text);
    expect(pdf.pages.length).toBeGreaterThan(2);
    expect(words.some((line: string) => line.includes('Hotspot 18'))).toBe(true);
    expect(words.some((line: string) => line.includes('continued'))).toBe(true);
    expect(words.some((line: string) => line.includes('Package Includes'))).toBe(true);
    expect(words.some((line: string) => line.includes('railway station'))).toBe(true);
    expect(pdf.filename).toBe('DVI_LAYOUT_TEST.pdf');
    expect(items.every((item: { x: number; y: number }) =>
      item.x >= 0 && item.x <= 210 && item.y >= 0 && item.y <= 297,
    )).toBe(true);
  });
  it('omits sightseeing for hotel-only but retains transportation for transport-only', async () => {
    const day = { dayNumber: 1, date: '2026-12-10', departure: 'Chennai', arrival: 'Puducherry',
      segments: [{ type: 'travel', from: 'Chennai', to: 'Puducherry', distance: '150 km' }] };
    await downloadReadableItineraryPdf({ ...options,
      itinerary: { ...base, itineraryPreference: 1, days: [day] } });
    expect(state.current.pages.flat().some((item: { text: string }) => item.text.includes('DAY 1'))).toBe(false);
    await downloadReadableItineraryPdf({ ...options,
      itinerary: { ...base, itineraryPreference: 2, days: [day] } });
    const lines = state.current.pages.flat().map((item: { text: string }) => item.text);
    expect(lines.some((line: string) => line.includes('DAY 1'))).toBe(true);
    expect(lines.some((line: string) => line.includes('Total Package Cost'))).toBe(true);
    expect(lines.some((line: string) => line.includes('Recommended Hotels'))).toBe(false);
  });
});
