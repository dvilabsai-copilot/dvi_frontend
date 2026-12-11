
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { firstAvailablePdfImage, getPdfVisibility, pdfImageCandidates, splitPdfLines } from './pdfRenderPolicy';
import { replaceStaahBrandForDisplay } from "@/utils/hotelProviderDisplay";
import {
  formatPdfDate,
  formatPdfDateRange,
  pdfHotelTotal,
  plainPdfText,
  readableMoney,
  selectedRecommendationIds,
} from "./pdfFormatting";

type ActivitySegment = {
  type?: string | null;
  title?: string | null;
  name?: string | null;
  text?: string | null;
  location?: string | null;
  description?: string | null;
  from?: string | null;
  to?: string | null;
  timeRange?: string | null;
  time?: string | null;
  visitTime?: string | null;
  duration?: string | null;
  distance?: string | null;
  note?: string | null;
  image?: string | null;
  galleryImages?: string[] | null;
  activities?: Array<{ image?: string | null; galleryImages?: string[] | null }> | null;
  hotelName?: string | null;
};

type TripDay = {
  dayNumber?: number;
  date?: string | null;
  departure?: string | null;
  arrival?: string | null;
  distance?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  segments?: ActivitySegment[];
};

type HotelRow = {
  day?: string | null;
  date?: string | null;
  destination?: string | null;
  hotelName?: string | null;
  roomType?: string | null;
  mealPlan?: string | null;
};

type HotelGroup = {
  groupType: number;
  label?: string;
  totalAmount?: number;
  vehicleCost?: number;
  hotelCost?: number;
  totalPackageCost?: number;
  hotels?: HotelRow[];
};

type ItineraryInput = {
  quoteId?: string;
  dateRange?: string;
  nightCount?: number;
  dayCount?: number;
  adults?: number;
  children?: number;
  infants?: number;
  roomCount?: number;
  extraBed?: number;
  childWithBed?: number;
  childWithoutBed?: number;
  itineraryPreference?: number | string | null;
  days?: TripDay[];
  hotelGroups?: HotelGroup[];
  packageIncludes?: {
    description?: string;
    houseBoatNote?: string;
    rateNote?: string;
  };
  agentDetails?: {
    companyName?: string | null;
    email?: string | null;
    contactNo?: string | null;
    address?: string | null;
  } | null;
  staffContact?: { email?: string | null; phone?: string | null } | null;
  pdfHeaderContact?: { email?: string | null; phone?: string | null } | null;
};

export type ReadablePdfOptions = {
  itinerary: ItineraryInput;
  isIssued: boolean;
  pdfVehicleTotal: number;
  pdfProfitAmount: number;
  transportOnlyPackageCost: number;
  logoElement: HTMLImageElement | null;
  resolveImageUrl: (image?: string | null) => string;
};

type RGB = readonly [number, number, number];
const C = {
  ink: [39, 46, 68] as RGB,
  muted: [94, 101, 119] as RGB,
  purple: [119, 48, 151] as RGB,
  pink: [205, 40, 151] as RGB,
  cyan: [0, 167, 197] as RGB,
  cyanPale: [235, 249, 251] as RGB,
  lilacPale: [247, 238, 251] as RGB,
  grayPale: [246, 248, 251] as RGB,
  border: [218, 224, 232] as RGB,
  white: [255, 255, 255] as RGB,
};
const A4_WIDTH = 210;
const A4_HEIGHT = 297;
const SIDE = 14;
const CONTENT = A4_WIDTH - 2 * SIDE;
const BODY_TOP = 35;
const BODY_BOTTOM = 271;

function rgb(pdf: jsPDF, colour: RGB, action: "text" | "fill" | "stroke"): void {
  if (action === "text") pdf.setTextColor(...colour);
  else if (action === "fill") pdf.setFillColor(...colour);
  else pdf.setDrawColor(...colour);
}

function font(pdf: jsPDF, size: number, colour: RGB = C.ink, bold = false): void {
  pdf.setFont("helvetica", bold ? "bold" : "normal");
  pdf.setFontSize(size);
  rgb(pdf, colour, "text");
}

function safe(input: unknown, fallback = "-"): string {
  return plainPdfText(input) || fallback;
}

function linesFor(pdf: jsPDF, input: unknown, width: number, size: number): string[] {
  font(pdf, size);
  const all = safe(input, "");
  if (!all) return [];
  return all.split(/\n/).flatMap((paragraph) => {
    if (!paragraph.trim()) return [""];
    return pdf.splitTextToSize(paragraph, width) as string[];
  });
}

function lineHeight(size: number): number {
  return size * 0.352778 * 1.28;
}

function writeLines(
  pdf: jsPDF,
  lines: string[],
  x: number,
  y: number,
  size: number,
  colour: RGB = C.ink,
  bold = false,
): number {
  font(pdf, size, colour, bold);
  const height = lineHeight(size);
  lines.forEach((line, index) => pdf.text(line || " ", x, y + index * height));
  return lines.length * height;
}

function drawTagline(pdf: jsPDF, options: ReadablePdfOptions, pageNumber: number, pageCount: number, logo: string): void {
  pdf.setFillColor(0, 171, 201); pdf.rect(0, 0, A4_WIDTH * 0.36, 1.35, "F");
  pdf.setFillColor(120, 64, 192); pdf.rect(A4_WIDTH * 0.36, 0, A4_WIDTH * 0.30, 1.35, "F");
  pdf.setFillColor(215, 46, 149); pdf.rect(A4_WIDTH * 0.66, 0, A4_WIDTH * 0.34, 1.35, "F");

  if (logo) {
    try { pdf.addImage(logo, "PNG", SIDE, 5.1, 15, 15); } catch {  }
  }
  if (!logo) { font(pdf, 13, C.purple, true); pdf.text("DVI", SIDE, 13); }
  font(pdf, 7, C.pink, true);
  pdf.text("THE JOURNEY, BEAUTIFULLY PLANNED", A4_WIDTH - SIDE, 9.0, { align: "right" });
  const headerEmail = safe(options.itinerary.pdfHeaderContact?.email ?? options.itinerary.staffContact?.email ?? options.itinerary.agentDetails?.email, "");
  const headerPhone = safe(options.itinerary.pdfHeaderContact?.phone ?? options.itinerary.staffContact?.phone ?? options.itinerary.agentDetails?.contactNo, "");
  font(pdf, 7, C.muted);
  if (headerEmail) pdf.text(`Email: ${headerEmail}`, A4_WIDTH - SIDE, 14, { align: "right", maxWidth: 125 });
  if (headerPhone) pdf.text(`Phone: ${headerPhone}`, A4_WIDTH - SIDE, 19, { align: "right", maxWidth: 125 });
  rgb(pdf, C.border, "stroke"); pdf.setLineWidth(0.28);
  pdf.line(SIDE, 25.5, A4_WIDTH - SIDE, 25.5);

  pdf.line(SIDE, 279.5, A4_WIDTH - SIDE, 279.5);
  const company = safe(options.itinerary.agentDetails?.companyName, "DVI Holidays");
  font(pdf, 7.4, C.muted, true); pdf.text(company, SIDE, 286, { maxWidth: 71 });
  font(pdf, 6.6, C.muted);
  pdf.text("DVI Holidays | dvi.travel", SIDE, 291, { maxWidth: 76 });
  font(pdf, 7.0, C.muted);
  pdf.text("ITINERARY", A4_WIDTH / 2, 286.5, { align: "center" });
  font(pdf, 7.7, C.pink, true);
  pdf.text(`PAGE ${String(pageNumber).padStart(2, "0")} / ${String(pageCount).padStart(2, "0")}`,
    A4_WIDTH - SIDE, 287.8, { align: "right" });
}

async function imageFromElement(img: HTMLImageElement | null): Promise<string> {
  if (!img) return "";
  if (!img.complete && img.src) {
    await Promise.race([
      new Promise<void>((done) => {
        img.addEventListener("load", () => done(), { once: true });
        img.addEventListener("error", () => done(), { once: true });
      }),
      new Promise<void>((done) => window.setTimeout(done, 3000)),
    ]);
  }
  if (!img.naturalWidth || !img.naturalHeight) return "";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  } catch { return ""; }
}

async function imageFromUrl(src: string): Promise<string> {
  if (!src) return "";
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (data: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(data);
    };
    const timeout = window.setTimeout(() => finish(""), 4000);
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish("");
        const w = 480; const h = 360;
        canvas.width = w; canvas.height = h;
        const ratio = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const sw = w / ratio; const sh = h / ratio;
        ctx.drawImage(img,
          (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh,
          0, 0, w, h);
        finish(canvas.toDataURL("image/jpeg", 0.80));
      } catch { finish(""); }
    };
    img.onerror = () => finish("");
    img.src = src;
  });
}

export async function downloadReadableItineraryPdf(options: ReadablePdfOptions): Promise<void> {
  const { itinerary, isIssued } = options;
  const { hotelOnly, transportOnly } = getPdfVisibility(itinerary.itineraryPreference);
  const requested = selectedRecommendationIds(new URLSearchParams(window.location.search).get("recommendations"));
  const allGroups = Array.isArray(itinerary.hotelGroups) ? itinerary.hotelGroups : [];
  const groups = transportOnly ? [] :
    requested === null ? allGroups : allGroups.filter((g) => requested.includes(Number(g.groupType)));
  if (requested && requested.some((number) => !groups.some((group) => Number(group.groupType) === number))) {
    throw new Error("One or more selected hotel recommendations are unavailable.");
  }

  const candidatesFor = (segment: ActivitySegment): string[] =>
    pdfImageCandidates(segment, options.resolveImageUrl, window.location.href);
  const photoSegments = hotelOnly ? [] : (itinerary.days ?? [])
    .flatMap((day) => day.segments ?? [])
    .filter((s) => String(s.type ?? "").toLowerCase() === "attraction" && candidatesFor(s).length > 0);
  const thumbnails = new Map<ActivitySegment, string>();
  await Promise.all(photoSegments.map(async (segment) => {
    const photo = await firstAvailablePdfImage(candidatesFor(segment), imageFromUrl);
    if (photo) thumbnails.set(segment, photo);
  }));

  const logo = await imageFromElement(options.logoElement);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  let y = BODY_TOP;
  let activeDayLabel = "";
  let activeTerms = false;
  const newPage = () => {
    pdf.addPage(); y = BODY_TOP;
    if (activeDayLabel) {
      font(pdf, 9.0, C.purple, true);
      pdf.text(`${activeDayLabel} (continued)`, SIDE, y + 2, { maxWidth: CONTENT });
      y += 10;
    } else if (activeTerms) {
      font(pdf, 10.2, C.purple, true);
      pdf.text("Package Includes & Hotel Terms (continued)", SIDE, y + 2);
      y += 10;
    }
  };
  const ensure = (height: number) => { if (y + height > BODY_BOTTOM) newPage(); };
  const drawParagraph = (value: unknown, size = 9.6, colour: RGB = C.ink, left = SIDE, width = CONTENT) => {
    const allLines = linesFor(pdf, value, width, size);
    const lh = lineHeight(size);
    for (const oneLine of allLines) {
      ensure(lh + 0.5);
      writeLines(pdf, [oneLine], left, y + lh * 0.80, size, colour);
      y += lh;
    }
  };

  font(pdf, 8, C.purple, true); pdf.text("TRAVEL ITINERARY / PRINT DESIGN", SIDE, y); y += 7;
  font(pdf, 17, C.ink, true); pdf.text("Your Travel Itinerary", SIDE, y); y += 6;
  font(pdf, 9.5, C.muted); pdf.text("A clear, easy-to-read travel plan with activities, hotels and trip information.", SIDE, y); y += 8;

  const summary: Array<[string, string]> = [
    ["QUOTATION", safe(itinerary.quoteId)],
    ["TRAVEL DATES", formatPdfDateRange(itinerary.dateRange)],
    ["TRIP DURATION", `${itinerary.nightCount ?? 0} nights / ${itinerary.dayCount ?? 0} days`],
    ["GUESTS", `${itinerary.adults ?? 0} adults | ${itinerary.children ?? 0} child | ${itinerary.infants ?? 0} infants`],
    ["ACCOMMODATION", `${itinerary.roomCount ?? 0} rooms | ${itinerary.extraBed ?? 0} extra beds`],
    ["TRIP TYPE", hotelOnly ? "Hotel Only" : transportOnly ? "Transportation Only" : "Transportation + Hotel"],
  ];
  // Each cell expands to fit its full value; never truncate summary data.
  const summaryValues = summary.map(([, value]) => linesFor(pdf, value, 54, 9.2));
  const summaryRows = [0, 1].map((row) => Math.max(15,
    9 + Math.max(...summaryValues.slice(row * 3, row * 3 + 3).map((v) => v.length)) * lineHeight(9.2)));
  const summaryHeight = summaryRows[0] + summaryRows[1] + 5 + (transportOnly ? 10 : 0);
  ensure(summaryHeight + 8);
  rgb(pdf, C.grayPale, "fill"); pdf.roundedRect(SIDE, y, CONTENT, summaryHeight, 2, 2, "F");
  summary.forEach(([label], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const left = SIDE + 5 + col * 60;
    const top = y + 6 + (row === 0 ? 0 : summaryRows[0]);
    font(pdf, 7.7, C.muted, true); pdf.text(label, left, top);
    writeLines(pdf, summaryValues[idx], left, top + 5, 9.2, C.ink, true);
  });
  if (transportOnly) {
    font(pdf, 10.0, C.purple, true);
    pdf.text(`Total Package Cost: Rs. ${readableMoney(options.transportOnlyPackageCost)}`,
      SIDE + 5, y + summaryHeight - 4);
  }
  y += summaryHeight + 9;

  const agent = itinerary.agentDetails;
  const agentContact = [
    agent?.companyName ? `Agency: ${safe(agent.companyName)}` : "",
    agent?.email ? `Email: ${safe(agent.email)}` : "",
    agent?.contactNo ? `Phone: ${safe(agent.contactNo)}` : "",
    agent?.address ? `Address: ${safe(agent.address)}` : "",
  ].filter(Boolean).join(" | ");
  if (agentContact) {
    const contactLines = linesFor(pdf, agentContact, CONTENT - 8, 8.8);
    const contactHeight = contactLines.length * lineHeight(8.8) + 8;
    ensure(contactHeight + 2);
    rgb(pdf, C.grayPale, "fill");
    pdf.roundedRect(SIDE, y, CONTENT, contactHeight, 1.5, 1.5, "F");
    writeLines(pdf, contactLines, SIDE + 4, y + 5.7, 8.8, C.muted);
    y += contactHeight + 7;
  }

  const drawDay = (day: TripDay, fallbackDay: number) => {
    // A new day must not be labelled as a continuation of the preceding day.
    activeDayLabel = "";
    const heading = `DAY ${day.dayNumber ?? fallbackDay} - ${formatPdfDate(day.date)}`;
    const dayLines = linesFor(pdf, heading, 60, 8.9);
    const routeLines = linesFor(pdf,
      `${safe(day.departure, "Start")} to ${safe(day.arrival, "Destination")}`, 88, 8.8);
    const kmLines = linesFor(pdf, safe(day.distance, "--"), 23, 8.5);
    const headerHeight = Math.max(12,
      5 + Math.max(dayLines.length * lineHeight(8.9),
        routeLines.length * lineHeight(8.8), kmLines.length * lineHeight(8.5)));
    ensure(Math.max(42, headerHeight + 22));
    rgb(pdf, C.cyan, "stroke"); pdf.setLineWidth(0.38);
    pdf.roundedRect(SIDE, y, CONTENT, headerHeight, 1.2, 1.2, "S");
    writeLines(pdf, dayLines, SIDE + 3, y + 5.8, 8.9, C.cyan, true);
    writeLines(pdf, routeLines, SIDE + 65, y + 5.8, 8.8, C.ink);
    writeLines(pdf, kmLines, A4_WIDTH - SIDE - 27, y + 5.8, 8.5, C.cyan, true);
    activeDayLabel = heading;
    y += headerHeight + 5;
    font(pdf, 8.7, C.pink, true);
    const timeLines = linesFor(pdf,
      [day.startTime, day.endTime].filter(Boolean).join(" - ") || "Scheduled journey", CONTENT, 8.7);
    writeLines(pdf, timeLines, SIDE, y, 8.7, C.pink, true);
    y += timeLines.length * lineHeight(8.7) + 3;
  };

  const drawSimple = (segment: ActivitySegment) => {
    const title = safe(segment.title || segment.name || segment.text || segment.location || segment.hotelName, "Itinerary detail");
    const note = [segment.hotelName, segment.timeRange || segment.visitTime || segment.time].filter(Boolean).map((x) => safe(x)).join(" | ");
    const titleLines = linesFor(pdf, title, CONTENT - 10, 9.5);
    const noteLines = note ? linesFor(pdf, note, CONTENT - 10, 8.0) : [];
    const height = 6 + titleLines.length * lineHeight(9.5) + noteLines.length * lineHeight(8) + 2;
    ensure(height + 2);
    rgb(pdf, C.grayPale, "fill"); pdf.roundedRect(SIDE, y, CONTENT, height, 1.5, 1.5, "F");
    writeLines(pdf, titleLines, SIDE + 4, y + 5, 9.5, C.ink, true);
    if (noteLines.length) writeLines(pdf, noteLines, SIDE + 4,
      y + 5 + titleLines.length * lineHeight(9.5), 8, C.muted);
    y += height + 3;
  };

  const drawTravel = (segment: ActivitySegment) => {
    const from = safe(segment.from, "Origin"); const to = safe(segment.to, "Destination");
    const titleLines = linesFor(pdf, `${from} to ${to}`, CONTENT - 35, 9.5);
    const meta = [segment.timeRange, segment.distance, segment.duration].filter(Boolean).map((x) => safe(x)).join(" | ");
    const metaLines = meta ? linesFor(pdf, meta, CONTENT - 35, 8.0) : [];
    const noteLines = segment.note ? linesFor(pdf, segment.note, CONTENT - 35, 8) : [];
    const totalTextHeight = titleLines.length * lineHeight(9.5) +
      (metaLines.length + noteLines.length) * lineHeight(8);
    const height = Math.max(15, totalTextHeight + 5.5);
    ensure(height + 2);
    rgb(pdf, C.cyanPale, "fill"); pdf.roundedRect(SIDE, y, CONTENT, height, 1.5, 1.5, "F");
    rgb(pdf, C.cyan, "fill"); pdf.rect(SIDE, y, 0.8, height, "F");
    font(pdf, 7.7, C.cyan, true); pdf.text("DRIVE", SIDE + 4, y + 6.3);
    let textY = y + 5.4;
    writeLines(pdf, titleLines, SIDE + 29, textY, 9.5, C.ink, true);
    textY += titleLines.length * lineHeight(9.5);
    if (metaLines.length) { writeLines(pdf, metaLines, SIDE + 29, textY, 8, C.muted); textY += metaLines.length * lineHeight(8); }
    if (noteLines.length) writeLines(pdf, noteLines, SIDE + 29, textY, 8, C.muted);
    y += height + 2;
  };

  const drawAttraction = (segment: ActivitySegment) => {
    const title = safe(segment.name || segment.title, "Attraction");
    const image = thumbnails.get(segment) || "";
    const showPhotoSlot = Boolean(image || candidatesFor(segment).length);
    const textWidth = showPhotoSlot ? CONTENT - 54 : CONTENT - 10;
    const descriptionLines = linesFor(pdf, segment.description, textWidth, 9.25);
    const detail = [segment.visitTime || segment.timeRange || segment.time, segment.duration]
      .filter(Boolean).map((value) => safe(value)).join(" | ");
    const sourceLines = descriptionLines.length ? descriptionLines : [""];
    const chunks = splitPdfLines(sourceLines);
    chunks.forEach((descLines, chunkIndex) => {
      const heading = chunkIndex ? `${title} (continued)` : title;
      const titleLines = linesFor(pdf, heading, textWidth, 10.4);
      const metaLines = detail && chunkIndex === 0 ? linesFor(pdf, detail, textWidth, 8.25) : [];
      const minHeight = showPhotoSlot && chunkIndex === 0 ? 31 : 0;
      const height = Math.max(
        9 + titleLines.length * lineHeight(10.4) +
          descLines.length * lineHeight(9.25) + metaLines.length * lineHeight(8.25),
        minHeight,
      ) + 3;
      ensure(height + 2.5);
      rgb(pdf, C.lilacPale, "fill"); pdf.roundedRect(SIDE, y, CONTENT, height, 1.6, 1.6, "F");
      rgb(pdf, C.purple, "fill"); pdf.rect(SIDE, y, 0.8, height, "F");
      let textY = y + 5.5;
      writeLines(pdf, titleLines, SIDE + 4, textY, 10.4, C.ink, true);
      textY += titleLines.length * lineHeight(10.4) + 0.9;
      if (descLines.length && descLines[0]) {
        writeLines(pdf, descLines, SIDE + 4, textY, 9.25, C.ink);
        textY += descLines.length * lineHeight(9.25) + 1.2;
      }
      if (metaLines.length) writeLines(pdf, metaLines, SIDE + 4, textY, 8.25, C.purple, true);
      if (showPhotoSlot && chunkIndex === 0) {
        const imageWidth = 42; const imageHeight = 28;
        const imageX = A4_WIDTH - SIDE - imageWidth - 2;
        const imageY = y + (height - imageHeight) / 2;
        let drawn = false;
        if (image) {
          try { pdf.addImage(image, 'JPEG', imageX, imageY, imageWidth, imageHeight); drawn = true; }
          catch { /* Show an explicit placeholder rather than an empty photo box. */ }
        }
        if (!drawn) {
          rgb(pdf, C.grayPale, 'fill');
          pdf.roundedRect(imageX, imageY, imageWidth, imageHeight, 1.5, 1.5, 'F');
          font(pdf, 7.2, C.muted);
          pdf.text('Photo unavailable', imageX + imageWidth / 2, imageY + imageHeight / 2,
            { align: 'center', maxWidth: imageWidth - 4 });
        }
      }
      y += height + 2.5;
    });
  };

  if (!hotelOnly) {
    (itinerary.days ?? []).forEach((day, index) => {
      drawDay(day, index + 1);
      for (const segment of day.segments ?? []) {
        const type = String(segment.type ?? "").toLowerCase();
        if (type === "hotspot") continue; // Legacy interaction placeholder, not customer information.
        if (type === "travel") drawTravel(segment);
        else if (type === "attraction") drawAttraction(segment);
        else if (type === "checkin") drawSimple({ ...segment, title: "Hotel check-in" });
        else if (type === "start") drawSimple({ ...segment, title: segment.title || "Start your journey" });
        else drawSimple(segment);
      }
      y += 5;
    });
  }

  activeDayLabel = "";
  const storedTotals: Record<string, number> = {};
  if (!isIssued && itinerary.quoteId) {
    try {
      const saved = window.localStorage.getItem(`public-itinerary-hotel-totals:${itinerary.quoteId}`);
      if (saved) Object.assign(storedTotals, JSON.parse(saved));
    } catch {  }
  }
  if (groups.length) {
    ensure(26);
    font(pdf, 13, C.ink, true); pdf.text("Recommended Hotels", SIDE, y); y += 6.5;
    font(pdf, 8.7, C.muted);
    pdf.text("Hotel choices, room details, meal plans and package totals", SIDE, y); y += 8;

    for (const group of groups) {
      const groupName = safe(group.label, `Recommended #${group.groupType}`);
      const total = pdfHotelTotal(group, isIssued,
        storedTotals[String(group.groupType)], options.pdfVehicleTotal, options.pdfProfitAmount);
      ensure(33);
      rgb(pdf, C.lilacPale, "fill"); pdf.roundedRect(SIDE, y, CONTENT, 11, 1.4, 1.4, "F");
      rgb(pdf, C.purple, "fill"); pdf.rect(SIDE, y, 0.8, 11, "F");
      font(pdf, 10.2, C.ink, true); pdf.text(groupName, SIDE + 3, y + 7, { maxWidth: 90 });
      font(pdf, 9, C.purple, true);
      pdf.text(`Total package cost: Rs. ${readableMoney(total)}`, A4_WIDTH - SIDE - 3,
        y + 7, { align: "right", maxWidth: 86 });
      y += 12;
      const hotels = group.hotels ?? [];
      const rows = hotels.length ? hotels.map((hotel) => [
        `${safe(hotel.day, "Day")}${hotel.date ? ` - ${formatPdfDate(hotel.date)}` : ""}`,
        safe(hotel.destination), safe(replaceStaahBrandForDisplay(hotel.hotelName)), safe(hotel.roomType), safe(hotel.mealPlan),
      ]) : [["-", "-", "Hotel details are not available", "-", "-"]];
      autoTable(pdf, {
        startY: y,
        margin: { left: SIDE, right: SIDE, top: BODY_TOP + 10, bottom: A4_HEIGHT - BODY_BOTTOM },
        tableWidth: CONTENT,
        theme: "grid",
        pageBreak: "auto",
        rowPageBreak: "avoid",
        showHead: "everyPage",
        head: [["DAY", "DESTINATION", "HOTEL NAME", "ROOM TYPE", "MEAL"]],
        body: rows,
        styles: {
          font: "helvetica", fontSize: 9.1, cellPadding: 2.4,
          overflow: "linebreak", valign: "middle", textColor: [...C.ink],
          lineColor: [...C.border], lineWidth: 0.12, minCellHeight: 10,
        },
        headStyles: { fillColor: [235, 241, 247], textColor: [...C.ink], fontStyle: "bold", fontSize: 8.3 },
        alternateRowStyles: { fillColor: [249, 250, 252] },
        columnStyles: {
          0: { cellWidth: 29 }, 1: { cellWidth: 28 }, 2: { cellWidth: 48 },
          3: { cellWidth: 57 }, 4: { cellWidth: 20 },
        },
        willDrawPage: (pageInfo) => {
          if (pageInfo.pageNumber <= 1) return;
          font(pdf, 9.2, C.purple, true);
          pdf.text(`${groupName} (continued)`, SIDE, BODY_TOP + 5, { maxWidth: CONTENT });
        },
      });
      y = ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
    }
  }

  activeDayLabel = "";
  activeTerms = false;
  const packageText = [
    itinerary.packageIncludes?.description,
    itinerary.packageIncludes?.houseBoatNote,
    itinerary.packageIncludes?.rateNote,
  ].map(plainPdfText).filter(Boolean).join("\n\n");
  if (packageText.length > 280 && BODY_BOTTOM - y < 95) newPage();
  ensure(26);
  font(pdf, 13, C.ink, true); pdf.text("Package Includes & Hotel Terms", SIDE, y); y += 8;
  activeTerms = true;
  if (!packageText) {
    drawParagraph("Package inclusion details are not available.", 9.7, C.muted);
  } else {
    // Preserve every paragraph; never strand a heading or short paragraph at a page bottom.
    const paragraphs = packageText.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    for (const paragraph of paragraphs) {
      const headingMatch = paragraph.match(/^([^:]{3,64})(:+)\s*(.+)$/s);
      if (headingMatch) {
        const headingLines = linesFor(pdf, headingMatch[1] + headingMatch[2], CONTENT, 10);
        const bodyLines = linesFor(pdf, headingMatch[3], CONTENT, 9.65);
        const needed = headingLines.length * lineHeight(10) +
          bodyLines.length * lineHeight(9.65) + 5;
        if (needed <= BODY_BOTTOM - BODY_TOP - 12 && y + needed > BODY_BOTTOM) newPage();
        else ensure(headingLines.length * lineHeight(10) + lineHeight(9.65) * 2 + 3);
        writeLines(pdf, headingLines, SIDE, y + 3, 10, C.purple, true);
        y += headingLines.length * lineHeight(10) + 2;
        drawParagraph(headingMatch[3], 9.65, C.ink);
      } else {
        const paraLines = linesFor(pdf, paragraph, CONTENT, 9.65);
        const needed = paraLines.length * lineHeight(9.65) + 2;
        if (needed <= BODY_BOTTOM - BODY_TOP - 12 && y + needed > BODY_BOTTOM) newPage();
        drawParagraph(paragraph, 9.65, C.ink);
      }
      y += 2;
    }
  }
  activeTerms = false;

  const count = pdf.getNumberOfPages();
  for (let page = 1; page <= count; page++) {
    pdf.setPage(page);
    drawTagline(pdf, options, page, count, logo);
  }
  const filename = `${safe(itinerary.quoteId, "itinerary").replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`;
  // Await jsPDF's save promise before reporting completion to the Share menu.
  await pdf.save(filename, { returnPromise: true });
}