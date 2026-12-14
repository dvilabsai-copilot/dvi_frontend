// DVI_VENDOR_ONE_COMBINED_PDF_V15
// Vendor-only: combine the FOUR genuine PDFs into ONE standard PDF document.
// Pages and original voucher designs are preserved. No ZIP, no fake voucher.
import { PDFDocument } from 'pdf-lib';
import { fetchPdfDocument } from '@/services/itineraryPdf';
import { vendorBookingActions, type VendorConfirmedItineraryDetail } from '@/services/vendorBookingActions';

const cleanName = (value: string) =>
  (value || 'booking').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 90);

async function authenticatedPdf(path: string, fileName: string): Promise<Uint8Array> {
  const result = await fetchPdfDocument(path, fileName, {
    auth: true,
    redirectOnUnauthorized: false,
  });
  try {
    const response = await fetch(result.objectUrl);
    if (!response.ok) throw new Error(`${fileName}: document content is unavailable`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 20 || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') {
      throw new Error(`${fileName}: the server did not return a PDF`);
    }
    return bytes;
  } finally {
    URL.revokeObjectURL(result.objectUrl);
  }
}

// Retain V14's existing vendor-scoped itinerary data and its day-wise detail.
// This creates a real itinerary PDF, not a screenshot or a blank placeholder.
async function itineraryPdf(info: VendorConfirmedItineraryDetail, planId: number): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  if (Number(info.planId) !== planId || !Array.isArray(info.days) || !info.days.length) {
    throw new Error('This Vendor itinerary has no verified route days.');
  }
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 19;
  const pageHeight = pdf.internal.pageSize.getHeight();
  const line = (value: string, fontSize = 10, bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(fontSize);
    const rows = pdf.splitTextToSize(value, 174) as string[];
    for (const row of rows) {
      if (y + 7 > pageHeight - 17) { pdf.addPage(); y = 20; }
      pdf.text(row, 18, y);
      y += fontSize >= 14 ? 8 : 5.5;
    }
  };
  const date = (value?: string | null) => {
    if (!value) return 'Not specified';
    const d = new Date(value);
    return Number.isFinite(d.getTime())
      ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : String(value);
  };
  line('DVI HOLIDAYS  |  CONFIRMED ITINERARY', 16, true);
  y += 2;
  line(`Booking: ${info.bookingId || planId}`, 12, true);
  line(`Assigned vendor: ${info.vendorName || 'Vendor'}`);
  line(`Customer: ${info.primaryCustomer || 'Not specified'}`);
  line(`Travel: ${date(info.startDate)} to ${date(info.endDate)}`);
  y += 5;
  for (const day of info.days) {
    if (y > pageHeight - 45) { pdf.addPage(); y = 20; }
    line(`DAY ${day.day}  -  ${date(day.date)}`, 12, true);
    line(`${day.from || 'Arrival'} to ${day.to || 'Destination'}`);
    if (day.stops.length) {
      line('Route and sightseeing:', 10, true);
      day.stops.forEach((stop, index) => {
        const time = stop.time ? String(stop.time).match(/\d{2}:\d{2}/)?.[0] : '';
        line(`${index + 1}. ${stop.name || 'Route stop'}${time ? ` (${time})` : ''}`);
      });
    } else {
      line('No sightseeing stops recorded for this day.');
    }
    if (day.hotels.length) {
      line('Confirmed stay:', 10, true);
      day.hotels.forEach(hotel => line(`${hotel.name || 'Hotel'}${hotel.location ? ` - ${hotel.location}` : ''}`));
    }
    y += 6;
  }
  return new Uint8Array(pdf.output('arraybuffer'));
}

// Merge actual PDF pages instead of concatenating bytes (which corrupts PDFs)
// or rasterizing them (which makes the text blurry and unsearchable).
export async function mergeVendorDocumentPages(
  documents: ReadonlyArray<{ title: string; bytes: Uint8Array }>,
  bookingId: string,
): Promise<Uint8Array> {
  if (documents.length !== 4) throw new Error('All four Vendor PDF documents are required.');
  const output = await PDFDocument.create();
  output.setTitle(`DVI Holidays - ${bookingId} - Confirmed Booking Documents`);
  output.setAuthor('DVI Holidays');
  output.setSubject('Pluck Card, Itinerary, Hotel Voucher, Vehicle Voucher');
  for (const document of documents) {
    let source: PDFDocument;
    try {
      source = await PDFDocument.load(document.bytes);
    } catch (cause) {
      throw new Error(`${document.title}: invalid or protected PDF (${cause instanceof Error ? cause.message : 'cannot open'})`);
    }
    if (source.getPageCount() < 1) throw new Error(`${document.title}: the PDF contains no pages.`);
    const pages = await output.copyPages(source, source.getPageIndices());
    for (const page of pages) output.addPage(page);
  }
  if (output.getPageCount() < 4) throw new Error('The combined document has fewer than four pages.');
  // Avoid object-stream compatibility issues with some Windows PDF viewers.
  const saved = await output.save({ useObjectStreams: false });
  if (saved.length < 100 || String.fromCharCode(...saved.subarray(0, 5)) !== '%PDF-') {
    throw new Error('Unable to create a standard PDF file.');
  }
  return saved;
}

export async function downloadVendorConfirmedDocuments(
  planId: number,
  confirmedPlanId: number,
  bookingId: string,
): Promise<string> {
  if (!Number.isSafeInteger(planId) || planId <= 0 ||
      !Number.isSafeInteger(confirmedPlanId) || confirmedPlanId <= 0) {
    throw new Error('Confirmed itinerary reference missing. Refresh and try again.');
  }
  // Re-check via the Vendor-scoped endpoint so a tampered booking ID cannot be downloaded.
  const details = await vendorBookingActions.getConfirmedItinerary(confirmedPlanId);
  if (Number(details?.planId) !== planId) {
    throw new Error('The confirmed itinerary does not match this Vendor booking.');
  }
  const safe = cleanName(bookingId || details.bookingId);
  const sources = [
    { title: 'Pluck Card', path: `itineraries/${planId}/pluck-card-pdf` },
    { title: 'Itinerary', path: '' },
    { title: 'Hotel Voucher', path: `itineraries/${planId}/hotel-voucher-pdf` },
    { title: 'Vehicle Voucher', path: `itineraries/${planId}/vehicle-voucher-pdf` },
  ];
  const documents: Array<{ title: string; bytes: Uint8Array }> = [];
  const errors: string[] = [];
  for (const source of sources) {
    try {
      const bytes = source.title === 'Itinerary'
        ? await itineraryPdf(details, planId)
        : await authenticatedPdf(source.path, `${safe}-${cleanName(source.title)}.pdf`);
      documents.push({ title: source.title, bytes });
    } catch (cause) {
      errors.push(`${source.title}: ${cause instanceof Error ? cause.message : 'PDF unavailable'}`);
    }
  }
  // Never produce a partial PDF and label it 'complete'.
  if (errors.length) {
    throw new Error(`Booking is confirmed, but not all PDFs are available. ${errors.join('; ')}`);
  }
  const merged = await mergeVendorDocumentPages(documents, safe);
  const fileName = `${safe}-confirmed-documents.pdf`;
  const bytes = merged.slice().buffer as ArrayBuffer;
  const objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
  }
  return fileName;
}
