import { PDFDocument } from "pdf-lib";
import { fetchPdfDocument } from "./itineraryPdf";

export type VoucherBrand = "agent" | "dvi";

export function getVoucherDocuments(preference: number, branding?: VoucherBrand) {
  const pluck = branding ? `${branding}-pluck-card` : "pluck-card";
  const vehicle = branding ? `${branding}-vehicle-voucher` : "vehicle-voucher";
  const hotel = branding === "agent" ? "agent-hotel-voucher" : "hotel-voucher";
  switch (preference) {
    case 1:
      return [pluck, hotel];
    case 2:
      return [pluck, vehicle];
    case 3:
      return [pluck, vehicle, hotel];
    default:
      throw new Error("Invalid itinerary preference.");
  }
}

export async function createCombinedVoucherPdf(
  planId: number,
  preference: number,
  branding?: VoucherBrand,
): Promise<string> {
  if (!Number.isSafeInteger(planId) || planId <= 0) {
    throw new Error("Invalid itinerary ID.");
  }

  const documents = getVoucherDocuments(preference, branding);
  const combinedPdf = await PDFDocument.create();

  for (const document of documents) {
    const result = await fetchPdfDocument(
      `itineraries/${planId}/${document}-pdf`,
      `${document}-${planId}.pdf`,
    );

    try {
      const response = await fetch(result.objectUrl);

      if (!response.ok) {
        throw new Error(`Unable to read ${document}.`);
      }

      const bytes = await response.arrayBuffer();
      const sourcePdf = await PDFDocument.load(bytes);

      if (sourcePdf.getPageCount() === 0) {
        throw new Error(`${document} has no pages.`);
      }
const pages = await combinedPdf.copyPages(
  sourcePdf,
  sourcePdf.getPageIndices(),
);

pages.forEach((page) => {
  combinedPdf.addPage(page);
});
    } finally {
      URL.revokeObjectURL(result.objectUrl);
    }
  }

  const pdfBytes = await combinedPdf.save();

  const buffer = new Uint8Array(pdfBytes).buffer;

  const blob = new Blob([buffer], {
    type: "application/pdf",
  });

  return URL.createObjectURL(blob);
}