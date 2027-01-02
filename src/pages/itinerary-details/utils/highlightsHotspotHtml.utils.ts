import { escapeHtml } from './clipboardFormatting.utils';

type UnknownRecord = Record<string, unknown>;

const asRecord = (value: unknown): UnknownRecord =>
  value !== null && typeof value === 'object'
    ? (value as UnknownRecord)
    : {};

const cleanRouteText = (value: unknown): string =>
  String(value ?? '').trim();

const getViaRouteNames = (
  day: UnknownRecord,
): string[] =>
  Array.isArray(day.viaRoutes)
    ? day.viaRoutes
        .map((item) =>
          cleanRouteText(asRecord(item).name),
        )
        .filter(Boolean)
    : [];

export const formatClipboardViaRoute = (
  dayValue: unknown,
  departureValue?: unknown,
  arrivalValue?: unknown,
): string => {
  const day = asRecord(dayValue);

  const departure = cleanRouteText(
    departureValue ?? day.departure,
  );

  const arrival = cleanRouteText(
    arrivalValue ?? day.arrival,
  );

  const via = getViaRouteNames(day);

  if (!departure || !arrival || !via.length) {
    return '';
  }

  return [
    departure,
    ...via.map((name) => `Via ${name}`),
    arrival,
  ].join(' → ');
};

const routePattern = (value: string): string =>
  value
    .split(/\s+/)
    .map((part) =>
      part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('\\s+');

export const syncClipboardViaRoutes = (
  html: string,
  daysValue: unknown,
): string => {
  if (!html || !Array.isArray(daysValue)) {
    return html;
  }

  const routes = new Map<
    number,
    {
      pattern: RegExp;
      insert: string;
    }
  >();

  daysValue.forEach((value, index) => {
    const day = asRecord(value);

    const dayNumber = Number(
      day.dayNumber ?? index + 1,
    );

    const from = cleanRouteText(day.departure);
    const to = cleanRouteText(day.arrival);
    const via = getViaRouteNames(day);

    if (
      !from ||
      !to ||
      !via.length ||
      !Number.isInteger(dayNumber) ||
      dayNumber < 1
    ) {
      return;
    }

 const pattern = new RegExp(
  '([-–—]\\s*' +
    routePattern(from) +
    ')(\\s+to\\s+|\\s*→\\s*)' +
    routePattern(to) +
    '(?=\\s*(?:[-–—]\\s*)?(?:\\(\\s*[\\d,.]+\\s*KM\\s*\\))?\\s*$)',
  'i',
);

    routes.set(dayNumber, {
      pattern,
      insert:
        ' → ' +
        via.map((name) => `Via ${name}`).join(' → ') +
        ' → ',
    });
  });

  if (!routes.size) {
    return html;
  }

  const doc = new DOMParser().parseFromString(
    html,
    'text/html',
  );

  const selector =
    'td, th, p, div, span, b, strong, font';

  const getMatch = (element: Element) => {
    const text = element.textContent ?? '';

    const dayMatch =
      /^\s*Day\s*[-:]?\s*(\d+)\b/i.exec(text);

    const entry = dayMatch
      ? routes.get(Number(dayMatch[1]))
      : undefined;

    const match = entry?.pattern.exec(text);

    if (!entry || !match) {
      return null;
    }

    const start =
      match.index + match[1].length;

    return {
      start,
      end: start + match[2].length,
      insert: entry.insert,
    };
  };

  let changed = false;

  for (const element of Array.from(
    doc.body.querySelectorAll(selector),
  )) {
    const match = getMatch(element);

    if (
      !match ||
      Array.from(
        element.querySelectorAll(selector),
      ).some((child) => getMatch(child))
    ) {
      continue;
    }

    const walker = doc.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
    );

    let offset = 0;

    let first: Text | null = null;
    let last: Text | null = null;

    let firstOffset = 0;
    let lastOffset = 0;

    let node = walker.nextNode();

    while (node) {
      const textNode = node as Text;
      const next = offset + textNode.length;

      if (
        !first &&
        match.start >= offset &&
        match.start < next
      ) {
        first = textNode;
        firstOffset = match.start - offset;
      }

      if (
        !last &&
        match.end > offset &&
        match.end <= next
      ) {
        last = textNode;
        lastOffset = match.end - offset;
      }

      offset = next;
      node = walker.nextNode();
    }

    if (!first || !last) {
      continue;
    }

    const range = doc.createRange();

    range.setStart(first, firstOffset);
    range.setEnd(last, lastOffset);

    range.deleteContents();

    range.insertNode(
      doc.createTextNode(match.insert),
    );

    changed = true;
  }

  return changed
    ? doc.body.innerHTML
    : html;
};

export const addHotspotDetailsParagraphSpacing = (html: string): string => {
  if (!html) return html;

  const hotspotHeadingMatch = html.match(/Hotspot Details/i);

  if (!hotspotHeadingMatch || hotspotHeadingMatch.index === undefined) {
    return html;
  }

  const hotspotContentStart =
    hotspotHeadingMatch.index + hotspotHeadingMatch[0].length;

  const afterHotspotHeading = html.slice(hotspotContentStart);

  const nextSectionMatchers = [
    /Terms\s*&?\s*Condition/i,
    /Package Includes/i,
    /Package Excludes/i,
    /Inclusion/i,
    /Exclusion/i,
    /Important Instructions/i,
    /Instructions/i,
    /Cancellation/i,
    /Payment Policy/i,
  ];

  const nextSectionIndex = nextSectionMatchers
    .map((regex) => {
      const match = afterHotspotHeading.match(regex);

      return match?.index !== undefined
        ? hotspotContentStart + match.index
        : -1;
    })
    .filter((index) => index > hotspotContentStart)
    .sort((a, b) => a - b)[0];

  const nextSectionTableStart = nextSectionIndex
    ? html.lastIndexOf('<table', nextSectionIndex)
    : -1;

  const hotspotContentEnd =
    nextSectionTableStart > hotspotContentStart
      ? nextSectionTableStart
      : nextSectionIndex || html.length;

  const hotspotContentHtml = html.slice(
    hotspotContentStart,
    hotspotContentEnd,
  );

  const paragraphBreakToken = '__DVI_HOTSPOT_PARAGRAPH_BREAK__';

const spacedHotspotContentHtml = hotspotContentHtml
  .replace(
    /(?:<br\s*\/?>\s*(?:(?:&nbsp;|&#160;)\s*)?)+/gi,
    paragraphBreakToken,
  )
  .split(paragraphBreakToken)
  .map((segment) => segment.trim())
  .filter((segment) => segment.length > 0)
  .map(
    (segment) =>
      `<div style="margin:0 0 14px 0;line-height:1.45;">${segment}</div>`,
  )
  .join('');

  return `${html.slice(
    0,
    hotspotContentStart,
  )}${spacedHotspotContentHtml}${html.slice(hotspotContentEnd)}`;
};

export const buildHighlightsHotspotDetailsHtml = (
  daysValue: unknown,
  options: { vehicleOnlyBody?: boolean } = {},
): string => {
  const days = Array.isArray(daysValue) ? daysValue : [];
  if (!days.length) return '';
  const tableStyle =
  'border-collapse:collapse;background:#fff;font-family:Calibri,Arial,sans-serif;font-size:16px;line-height:1.35;color:#000;';

const borderStyle =
  'border:1px solid #b1b1b1;';

const cellStyle =
  `${borderStyle}padding:6px;text-align:left;vertical-align:middle;`;

const dayCellStyle =
  `${cellStyle}background:#f2f2f2;font-weight:700;`;

const titleStyle =
  'width:700px;font-family:Calibri,Arial,sans-serif;font-size:18px;line-height:24px;font-weight:700;text-align:center;color:#000;margin:8px 0 4px 0;';
  const formatB2BDate = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: '2-digit', year: 'numeric',
    });
  };
const getHotspotLine = (
  day: UnknownRecord,
  isLastDay: boolean,
) => {
  const segments = Array.isArray(day.segments)
    ? day.segments
    : [];

  const attractions = segments.filter(
    (segmentValue) =>
      asRecord(segmentValue).type === 'attraction',
  );

  if (!attractions.length) {
    const finalDestination = String(
      day.arrival || '',
    ).trim();

    if (isLastDay && finalDestination && !options.vehicleOnlyBody) {
      return `After check out proceed to ${escapeHtml(
        finalDestination,
      )}`;
    }

    return 'No Hotspot Details Available';
  }

  return attractions
    .map((segmentValue) => {
      const segment = asRecord(segmentValue);
      const name = escapeHtml(segment.name || '');
      const duration = escapeHtml(segment.duration || '');

      return `<b>${name}</b>${
        duration ? ` - ${duration}` : ''
      }`;
    })
    .join(', ');
};
 const rowsHtml = days.map((dayValue, dayIndex) => {
  const day = asRecord(dayValue);

  const isLastDay =
    dayIndex === days.length - 1;
const fromText = day.departure || '';
const toText = day.arrival || '';

const viaRoute = formatClipboardViaRoute(day);

const routeText = viaRoute
  ? ` - ${escapeHtml(viaRoute)}`
  : fromText || toText
    ? ` - ${escapeHtml(fromText)} to ${escapeHtml(toText)}`
    : '';
    return `
        <tr>
          <td style="${dayCellStyle}">
            Day ${escapeHtml(day.dayNumber)} - ${escapeHtml(formatB2BDate(String(day.date || '')))}
            (${escapeHtml(day.startTime || '')} - ${escapeHtml(day.endTime || '')})${routeText}
          </td>
        </tr>
        <tr>
          <td style="${cellStyle}${options.vehicleOnlyBody ? 'font-weight:700;' : ''}">
            ${getHotspotLine(day, isLastDay)}
          </td>
        </tr>
      `;
  }).join('');
 return `
  ${options.vehicleOnlyBody ? '' : `<div style="${titleStyle}">
    Hotspot Details
  </div>`}

  <table
    width="700"
    border="1"
    cellpadding="0"
    cellspacing="0"
    style="${tableStyle}margin:0;"
  >
    ${rowsHtml}
  </table>
`;
};

export const replaceHighlightsHotspotDetailsHtml = (
  backendHtml: string,
  highlightsHotspotHtml: string,
): string => {
  if (!backendHtml || !highlightsHotspotHtml) return backendHtml;
  const hotspotHeadingMatch = backendHtml.match(/Hotspot Details/i);
  if (!hotspotHeadingMatch || hotspotHeadingMatch.index === undefined) return backendHtml;
  const hotspotTableStart = backendHtml.lastIndexOf('<table', hotspotHeadingMatch.index);
  if (hotspotTableStart === -1) return backendHtml;
  const afterHotspotHtml = backendHtml.slice(hotspotHeadingMatch.index + 'Hotspot Details'.length);
  const nextSectionMatchers = [
    /Terms\s*&?\s*Condition/i, /Package Includes/i, /Package Excludes/i,
    /Inclusion/i, /Exclusion/i, /Important Instructions/i, /Instructions/i,
    /Cancellation/i, /Payment Policy/i,
  ];
  const nextSectionIndex = nextSectionMatchers.map((regex) => {
    const match = afterHotspotHtml.match(regex);
    return match?.index !== undefined
      ? hotspotHeadingMatch.index! + 'Hotspot Details'.length + match.index
      : -1;
  }).filter((index) => index > hotspotHeadingMatch.index!).sort((a, b) => a - b)[0];
  if (!nextSectionIndex) return `${backendHtml.slice(0, hotspotTableStart)}${highlightsHotspotHtml}`;
  const nextSectionTableStart = backendHtml.lastIndexOf('<table', nextSectionIndex);
  const hotspotSectionEnd = nextSectionTableStart > hotspotTableStart ? nextSectionTableStart : nextSectionIndex;
  return `${backendHtml.slice(0, hotspotTableStart)}${highlightsHotspotHtml}${backendHtml.slice(hotspotSectionEnd)}`;
};
