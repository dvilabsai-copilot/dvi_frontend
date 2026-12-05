// DVI_VENDOR_CONFIRMED_DOCUMENT_BUNDLE_V11
// Vendor-only: one user-initiated download containing four real documents.
// The PDF sources are authenticated existing endpoints and a Vendor-scoped
// confirmed itinerary. Never manufacture a missing voucher.
import { fetchPdfDocument } from '@/services/itineraryPdf';
import { vendorBookingActions, type VendorConfirmedItineraryDetail } from '@/services/vendorBookingActions';

type ArchiveEntry = { name: string; bytes: Uint8Array };
const cleanName = (s: string) => (s || 'booking').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 90);

async function authenticatedPdf(path: string, name: string): Promise<Uint8Array> {
  const result = await fetchPdfDocument(path, name, { auth: true, redirectOnUnauthorized: false });
  try {
    const response = await fetch(result.objectUrl);
    if (!response.ok) throw new Error(`${name}: downloaded content is unavailable`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 20 || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') {
      throw new Error(`${name}: server did not return a valid PDF`);
    }
    return bytes;
  } finally {
    URL.revokeObjectURL(result.objectUrl);
  }
}

function itineraryPdf(info: VendorConfirmedItineraryDetail, planId: number): Promise<Uint8Array> {
  return import('jspdf').then(({ jsPDF }) => {
    if (Number(info.planId) !== planId || !Array.isArray(info.days) || info.days.length === 0) {
      throw new Error('Confirmed itinerary could not be verified or has no saved route days.');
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
      return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : String(value);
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
    const content = pdf.output('arraybuffer');
    return new Uint8Array(content);
  });
}

// ZIP format (stored, no compression), implemented in TypeScript to avoid
// adding another dependency or relying on Chrome's multiple-download setting.
function crc32(data: Uint8Array): number {
  let crc = -1;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
function writeShort(view: DataView, off: number, value: number) { view.setUint16(off, value, true); }
function writeLong(view: DataView, off: number, value: number) { view.setUint32(off, value, true); }
function concatenate(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, b) => n + b.length, 0);
  const result = new Uint8Array(total);
  let i = 0;
  for (const part of parts) { result.set(part, i); i += part.length; }
  return result;
}
export function packVendorDocuments(entries: ArchiveEntry[]): Uint8Array {
  if (!entries.length || entries.length > 50) throw new Error('Invalid number of documents');
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const bytes = entry.bytes;
    if (name.length > 65535 || bytes.length > 0xffffffff) throw new Error('A document exceeds ZIP format limits');
    const crc = crc32(bytes);
    const lh = new Uint8Array(30 + name.length);
    const l = new DataView(lh.buffer);
    writeLong(l, 0, 0x04034b50); writeShort(l, 4, 20); writeShort(l, 6, 0x0800);
    writeShort(l, 8, 0); writeShort(l, 10, 0); writeShort(l, 12, 0);
    writeLong(l, 14, crc); writeLong(l, 18, bytes.length); writeLong(l, 22, bytes.length);
    writeShort(l, 26, name.length); writeShort(l, 28, 0); lh.set(name, 30);
    local.push(lh, bytes);
    const ch = new Uint8Array(46 + name.length);
    const c = new DataView(ch.buffer);
    writeLong(c, 0, 0x02014b50); writeShort(c, 4, 20); writeShort(c, 6, 20);
    writeShort(c, 8, 0x0800); writeShort(c, 10, 0); writeShort(c, 12, 0); writeShort(c, 14, 0);
    writeLong(c, 16, crc); writeLong(c, 20, bytes.length); writeLong(c, 24, bytes.length);
    writeShort(c, 28, name.length); writeShort(c, 30, 0); writeShort(c, 32, 0);
    writeShort(c, 34, 0); writeShort(c, 36, 0); writeLong(c, 38, 0); writeLong(c, 42, offset);
    ch.set(name, 46); central.push(ch);
    offset += lh.length + bytes.length;
  }
  const centralBytes = concatenate(central);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  writeLong(e, 0, 0x06054b50); writeShort(e, 4, 0); writeShort(e, 6, 0);
  writeShort(e, 8, entries.length); writeShort(e, 10, entries.length);
  writeLong(e, 12, centralBytes.length); writeLong(e, 16, offset); writeShort(e, 20, 0);
  return concatenate([...local, centralBytes, end]);
}

export async function downloadVendorConfirmedDocuments(planId: number, confirmedPlanId: number, bookingId: string): Promise<string> {
  if (!Number.isSafeInteger(planId) || planId <= 0 || !Number.isSafeInteger(confirmedPlanId) || confirmedPlanId <= 0) {
    throw new Error('Confirmed itinerary reference is missing. Refresh the booking list and try again.');
  }
  // The Vendor's own itinerary endpoint verifies booking ownership server-side.
  const detail = await vendorBookingActions.getConfirmedItinerary(confirmedPlanId);
  if (Number(detail?.planId) !== planId) throw new Error('Confirmed itinerary does not match this Vendor booking.');
  const safe = cleanName(bookingId || detail.bookingId);
  const files: ArchiveEntry[] = [];
  const errors: string[] = [];
  const sources = [
    { name: 'Pluck Card', file: `${safe}-pluck-card.pdf`, endpoint: `itineraries/${planId}/pluck-card-pdf` },
    { name: 'Hotel Voucher', file: `${safe}-hotel-voucher.pdf`, endpoint: `itineraries/${planId}/hotel-voucher-pdf` },
    { name: 'Vehicle Voucher', file: `${safe}-vehicle-voucher.pdf`, endpoint: `itineraries/${planId}/vehicle-voucher-pdf` },
  ];
  // Prepare all documents before starting any download. Never quietly return a
  // partial bundle or substitute a made-up voucher for a missing supplier record.
  for (const source of sources) {
    try { files.push({ name: source.file, bytes: await authenticatedPdf(source.endpoint, source.file) }); }
    catch (cause) { errors.push(`${source.name}: ${cause instanceof Error ? cause.message : 'PDF unavailable'}`); }
  }
  try { files.push({ name: `${safe}-itinerary.pdf`, bytes: await itineraryPdf(detail, planId) }); }
  catch (cause) { errors.push(`Itinerary: ${cause instanceof Error ? cause.message : 'PDF unavailable'}`); }
  if (errors.length) throw new Error(`Booking is confirmed, but documents could not all be prepared. ${errors.join('; ')}`);
  const archive = packVendorDocuments(files);
  const name = `${safe}-confirmed-documents.zip`;
  const blob = new Blob([archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength) as ArrayBuffer], { type: 'application/zip' });
  const href = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = href; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  } finally { setTimeout(() => URL.revokeObjectURL(href), 30000); }
  return name;
}
