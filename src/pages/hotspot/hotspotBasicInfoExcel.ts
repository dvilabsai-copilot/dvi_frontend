/** DVI Hotspot Basic Info XLSX export. Read-only; saves no backend records. */
export type HotspotBasicInfoSource = {
  id: number;
  hotspot_name: string;
  hotspot_priority?: number | null;
  hotspot_rating?: number | null;
  hotspot_latitude?: string | number | null;
  hotspot_longitude?: string | number | null;
  hotspot_duration?: string | null;
  hotspot_description?: string | null;
  hotspot_adult_entry_cost?: number | null;
  hotspot_child_entry_cost?: number | null;
  hotspot_infant_entry_cost?: number | null;
  hotspot_foreign_adult_entry_cost?: number | null;
  hotspot_foreign_child_entry_cost?: number | null;
  hotspot_foreign_infant_entry_cost?: number | null;
  hotspot_location_list?: string[] | null;
  hotspot_to_location_list?: string[] | null;
  hotspot_video_url?: string | null;
  gallery?: Array<{ name: string }>;
};

type Cell = string | number;
export const HOTSPOT_BASIC_INFO_HEADERS = [
  'S.No', 'Hotspot ID', 'Hotspot Name', 'Adult Entry Cost (₹)',
  'Child Entry Cost (₹)', 'Infant Entry Cost (₹)',
  'Foreign Adult Entry Cost (₹)', 'Foreign Child Entry Cost (₹)',
  'Foreign Infant Entry Cost (₹)', 'Rating', 'Hotspot Priority',
  'Latitude', 'Longitude', 'Duration (HH:mm)', 'Hotspot Description',
  'Hotspot From Location', 'Hotspot To Location', 'Hotspot Video URL',
  'Hotspot Gallery Files',
] as const;
const TEXT_ENCODER = new TextEncoder();
const CELL_LIMIT = 32767;
const MAX_ROW = 1048576;

function excelNumber(value: unknown, field: string, id: number): number | '' {
  if (value === null || value === undefined || value === '') return '';
  const result = Number(value);
  if (!Number.isFinite(result)) throw new Error(`Invalid ${field} for hotspot ${id}`);
  return result;
}
function joinLabels(values: string[] | null | undefined): string {
  if (!Array.isArray(values)) return '';
  return values.map(value => String(value ?? '').trim()).filter(Boolean).join('\n');
}

/** Fetch the saved form for every filtered hotspot without overwhelming the API. */
export async function collectHotspotBasicInfo(
  hotspots: ReadonlyArray<{ id: string; name: string }>,
  fetchOne: (id: string) => Promise<{ payload: HotspotBasicInfoSource }>,
  onProgress?: (done: number, total: number) => void,
  concurrency = 5,
): Promise<HotspotBasicInfoSource[]> {
  if (!hotspots.length) throw new Error('No hotspots are available to export.');
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 10) {
    throw new Error('Invalid export concurrency.');
  }
  const result: HotspotBasicInfoSource[] = new Array(hotspots.length);
  const uniqueIds = new Set<string>();
  for (const row of hotspots) {
    if (uniqueIds.has(row.id)) throw new Error('Duplicate hotspot in export: ' + row.id);
    uniqueIds.add(row.id);
  }
  let cursor = 0;
  let finished = 0;
  let firstError: Error | null = null;
  async function worker(): Promise<void> {
    while (!firstError) {
      const index = cursor++;
      if (index >= hotspots.length) return;
      try {
        const entry = await fetchOne(hotspots[index].id);
        const payload = entry?.payload;
        if (!payload || Number(payload.id) !== Number(hotspots[index].id) ||
            !String(payload.hotspot_name ?? '').trim()) {
          throw new Error('Saved hotspot details did not match hotspot ' + hotspots[index].id);
        }
        result[index] = payload;
      } catch (error) {
        firstError = error instanceof Error ? error : new Error(String(error));
      } finally {
        finished++;
        onProgress?.(finished, hotspots.length);
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(concurrency, hotspots.length)}, worker));
  if (firstError) throw firstError;
  if (result.some(entry => !entry)) throw new Error('Hotspot export is incomplete.');
  return result;
}

export function hotspotBasicInfoMatrix(records: ReadonlyArray<HotspotBasicInfoSource>): Cell[][] {
  if (!records.length) throw new Error('No hotspots are available to export.');
  if (records.length + 1 > MAX_ROW) throw new Error('Excel row limit exceeded.');
  const ids = new Set<number>();
  const result: Cell[][] = [[...HOTSPOT_BASIC_INFO_HEADERS]];
  records.forEach((p, i) => {
    if (!Number.isSafeInteger(Number(p?.id)) || Number(p.id) <= 0) {
      throw new Error('Hotspot record has an invalid ID.');
    }
    if (ids.has(Number(p.id))) throw new Error('Duplicate hotspot ID ' + p.id);
    ids.add(Number(p.id));
    const name = String(p.hotspot_name ?? '').trim();
    if (!name) throw new Error('Hotspot ' + p.id + ' has no name.');
    result.push([
      i + 1, Number(p.id), name,
      excelNumber(p.hotspot_adult_entry_cost, 'adult cost', p.id),
      excelNumber(p.hotspot_child_entry_cost, 'child cost', p.id),
      excelNumber(p.hotspot_infant_entry_cost, 'infant cost', p.id),
      excelNumber(p.hotspot_foreign_adult_entry_cost, 'foreign adult cost', p.id),
      excelNumber(p.hotspot_foreign_child_entry_cost, 'foreign child cost', p.id),
      excelNumber(p.hotspot_foreign_infant_entry_cost, 'foreign infant cost', p.id),
      excelNumber(p.hotspot_rating, 'rating', p.id),
      excelNumber(p.hotspot_priority, 'priority', p.id),
      String(p.hotspot_latitude ?? ''), String(p.hotspot_longitude ?? ''),
      String(p.hotspot_duration ?? ''), String(p.hotspot_description ?? ''),
      joinLabels(p.hotspot_location_list), joinLabels(p.hotspot_to_location_list),
      String(p.hotspot_video_url ?? ''),
      (p.gallery ?? []).map(g => String(g?.name ?? '').trim()).filter(Boolean).join('\n'),
    ]);
  });
  return result;
}
function xml(value: string): string {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function col(n: number): string {
  let s = '';
  while (n) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); }
  return s;
}
function excelCell(address: string, value: Cell, style: number): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Invalid number at ' + address);
    return `<c r="${address}" s="${style}"><v>${value}</v></c>`;
  }
  if (value.length > CELL_LIMIT) throw new Error('Excel cell limit exceeded at ' + address);
  return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}
const WIDTHS = [9, 13, 39, 19, 19, 19, 22, 22, 22, 12, 18, 19, 19, 18, 62, 46, 46, 46, 47];
const COST_COLUMNS = new Set([3, 4, 5, 6, 7, 8]);
const TEXT_COLUMNS = new Set([14, 15, 16, 17, 18]);
const STYLE_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;₹&quot;#,##0.00"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5E3A82"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
function worksheet(matrix: Cell[][]): string {
  const lastCol = col(HOTSPOT_BASIC_INFO_HEADERS.length);
  const xmls = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<dimension ref="A1:${lastCol}${matrix.length}"/>`,
    '<sheetViews><sheetView workbookViewId="0"><pane xSplit="3" ySplit="1" topLeftCell="D2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="D2" sqref="D2"/></sheetView></sheetViews>',
    '<sheetFormatPr defaultRowHeight="24"/>',
    '<cols>',
    ...WIDTHS.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`),
    '</cols><sheetData>',
  ];
  matrix.forEach((row, i) => {
    const height = i === 0 ? 44 : Math.min(112, Math.max(27,
      12 + Math.max(...[14, 15, 16, 18].map(j => {
        const value = String(row[j] ?? '');
        return value.split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / (WIDTHS[j] - 4))), 0);
      })) * 15));
    const cells = row.map((value, j) => {
      const style = i === 0 ? 1 : COST_COLUMNS.has(j) && typeof value === 'number' ? 3 :
        typeof value === 'number' ? 4 : 2;
      return excelCell(col(j + 1) + (i + 1), value, style);
    });
    xmls.push(`<row r="${i + 1}" ht="${height}" customHeight="1">${cells.join('')}</row>`);
  });
  xmls.push(`</sheetData><autoFilter ref="A1:${lastCol}${matrix.length}"/></worksheet>`);
  return xmls.join('');
}
// Valid ZIP STORE implementation. XLSX is a ZIP-based Office Open XML workbook.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let x = n;
  for (let i = 0; i < 8; i++) x = x & 1 ? 0xEDB88320 ^ (x >>> 1) : x >>> 1;
  CRC_TABLE[n] = x >>> 0;
}
function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (const b of data) crc = CRC_TABLE[(crc ^ b) & 255] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function zip(files: Array<{name: string; body: string}>): Uint8Array {
  const entries = files.map(file => ({name: TEXT_ENCODER.encode(file.name), body: TEXT_ENCODER.encode(file.body), offset: 0, crc: 0}));
  const sizeOfLocal = entries.reduce((sum, item) => sum + 30 + item.name.length + item.body.length, 0);
  const sizeOfCentral = entries.reduce((sum, item) => sum + 46 + item.name.length, 0);
  if (sizeOfLocal + sizeOfCentral + 22 > 0xFFFFFFFF) throw new Error('XLSX file too large.');
  const data = new Uint8Array(sizeOfLocal + sizeOfCentral + 22);
  const v = new DataView(data.buffer);
  const u16 = (p: number, n: number) => v.setUint16(p, n, true);
  const u32 = (p: number, n: number) => v.setUint32(p, n >>> 0, true);
  let cursor = 0;
  for (const item of entries) {
    item.offset = cursor;
    item.crc = crc32(item.body);
    u32(cursor, 0x04034B50); u16(cursor + 4, 20); u16(cursor + 6, 0); u16(cursor + 8, 0);
    u16(cursor + 10, 0); u16(cursor + 12, 33); // 1980-01-01, valid DOS timestamp
    u32(cursor + 14, item.crc); u32(cursor + 18, item.body.length); u32(cursor + 22, item.body.length);
    u16(cursor + 26, item.name.length); u16(cursor + 28, 0);
    cursor += 30;
    data.set(item.name, cursor); cursor += item.name.length;
    data.set(item.body, cursor); cursor += item.body.length;
  }
  const centralAt = cursor;
  for (const item of entries) {
    u32(cursor, 0x02014B50); u16(cursor + 4, 20); u16(cursor + 6, 20); u16(cursor + 8, 0);
    u16(cursor + 10, 0); u16(cursor + 12, 0); u16(cursor + 14, 33);
    u32(cursor + 16, item.crc); u32(cursor + 20, item.body.length); u32(cursor + 24, item.body.length);
    u16(cursor + 28, item.name.length); u16(cursor + 30, 0); u16(cursor + 32, 0);
    u16(cursor + 34, 0); u16(cursor + 36, 0); u32(cursor + 38, 0); u32(cursor + 42, item.offset);
    cursor += 46;
    data.set(item.name, cursor); cursor += item.name.length;
  }
  u32(cursor, 0x06054B50); u16(cursor + 4, 0); u16(cursor + 6, 0);
  u16(cursor + 8, entries.length); u16(cursor + 10, entries.length);
  u32(cursor + 12, cursor - centralAt); u32(cursor + 16, centralAt); u16(cursor + 20, 0);
  return data;
}
export function makeHotspotBasicInfoXlsx(records: ReadonlyArray<HotspotBasicInfoSource>): Uint8Array {
  const matrix = hotspotBasicInfoMatrix(records);
  return zip([
    {name:'[Content_Types].xml',body:'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'},
    {name:'_rels/.rels',body:'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name:'xl/workbook.xml',body:'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="Hotspot Basic Info" sheetId="1" r:id="rId1"/></sheets></workbook>'},
    {name:'xl/_rels/workbook.xml.rels',body:'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'},
    {name:'xl/styles.xml',body:STYLE_XML},
    {name:'xl/worksheets/sheet1.xml',body:worksheet(matrix)},
  ]);
}
