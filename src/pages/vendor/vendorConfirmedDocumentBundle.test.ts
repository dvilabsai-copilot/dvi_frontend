import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { mergeVendorDocumentPages } from './vendorConfirmedDocumentBundle';

async function makePdf(widths: number[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  widths.forEach(width => pdf.addPage([width, 500]));
  return pdf.save({ useObjectStreams: false });
}

describe('Vendor confirmed booking one-PDF merge', () => {
  it('preserves every original page and its ordering across four PDFs', async () => {
    const documents = [
      { title: 'Pluck Card', bytes: await makePdf([301]) },
      { title: 'Itinerary', bytes: await makePdf([401, 402]) },
      { title: 'Hotel Voucher', bytes: await makePdf([501]) },
      { title: 'Vehicle Voucher', bytes: await makePdf([601, 602, 603]) },
    ];
    const bytes = await mergeVendorDocumentPages(documents, 'VSR2026120302');
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(7);
    expect(pdf.getPages().map(page => page.getWidth())).toEqual([301, 401, 402, 501, 601, 602, 603]);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  });

  it('refuses missing, corrupt or blank PDFs instead of downloading a partial file', async () => {
    const good = await makePdf([400]);
    const inputs = [
      { title: 'Pluck Card', bytes: good },
      { title: 'Itinerary', bytes: good },
      { title: 'Hotel Voucher', bytes: good },
      { title: 'Vehicle Voucher', bytes: new Uint8Array([1, 2, 3]) },
    ];
    await expect(mergeVendorDocumentPages(inputs, 'VSR2026120302')).rejects.toThrow(/Vehicle Voucher/);
    await expect(mergeVendorDocumentPages(inputs.slice(0, 3), 'VSR2026120302')).rejects.toThrow(/four/);
  });
});
