/**
 * Small self-contained OOXML workbook writer for the Parking Charge report.
 * CSV remains the authoritative import/export format.  This is a readable XLSX
 * report with explicit cell wrapping, row heights, and column widths.
 *
 * Uses ZIP STORE entries, so it needs no additional frontend dependency.
 */
export type ParkingExcelRecord = Array<string | number>;

const UTF8 = new TextEncoder();
const EXCEL_CELL_LIMIT = 32767;
const EXCEL_MAX_ROW = 1048576;

function xml(value: string): string {
  const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
  return clean.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function textCell(address: string, value: string, style = 0): string {
  if (value.length > EXCEL_CELL_LIMIT) {
    throw new Error('Excel cell limit exceeded at ' + address + '; CSV remains available with all original data.');
  }
  return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

function numberCell(address: string, value: number, style = 3): string {
  if (!Number.isFinite(value)) throw new Error('Invalid numeric parking value at ' + address);
  return `<c r="${address}" s="${style}"><v>${value}</v></c>`;
}

/** A single Excel row per original sample record; location tokens appear on separate lines. */
export function parkingExcelLocationDisplay(location: string): { display: string; height: number } {
  const locations = location.split('|').map(part => part.trim()).filter(Boolean);
  const pieces = locations.length ? locations : [location];
  const display = pieces.join('\n');
  // Column C is 60 characters wide.  Long individual names may also wrap.
  const lines = pieces.reduce((count, part) => count + Math.max(1, Math.ceil(part.length / 56)), 0);
  return { display, height: Math.min(405, Math.max(23, 7 + lines * 16)) };
}

const STYLE_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5E3A82"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

function sheetXml(records: ParkingExcelRecord[]): string {
  if (records.length < 2) throw new Error('No parking records are available.');
  if (records.length > EXCEL_MAX_ROW) throw new Error('Excel row limit exceeded.');
  const output: string[] = [];
  output.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  output.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  output.push(`<dimension ref="A1:E${records.length}"/>`);
  output.push('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>');
  output.push('<sheetFormatPr defaultRowHeight="21"/>');
  output.push('<cols><col min="1" max="1" width="10" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/><col min="3" max="3" width="60" customWidth="1"/><col min="4" max="4" width="35" customWidth="1"/><col min="5" max="5" width="19" customWidth="1"/></cols>');
  output.push('<sheetData>');
  const headings = ['S.No', 'Hotspot Name', 'Hotspot Location', 'Vehicle Type', 'Parking Charge'];
  output.push('<row r="1" ht="33" customHeight="1">' + headings.map((head, i) => textCell('ABCDE'[i] + '1', head, 1)).join('') + '</row>');
  records.slice(1).forEach((row, index) => {
    const r = index + 2;
    if (row.length !== 5) throw new Error('Invalid Excel record on row ' + r);
    const [serial, name, location, vehicle, price] = row;
    if (typeof serial !== 'number' || typeof name !== 'string' || typeof location !== 'string' ||
        typeof vehicle !== 'string' || typeof price !== 'number') throw new Error('Invalid Excel record types on row ' + r);
    const info = parkingExcelLocationDisplay(location);
    output.push(`<row r="${r}" ht="${info.height}" customHeight="1">` +
      numberCell('A' + r, serial) +
      textCell('B' + r, name, 2) +
      textCell('C' + r, info.display, 2) +
      textCell('D' + r, vehicle, 2) +
      numberCell('E' + r, price) + '</row>');
  });
  output.push(`</sheetData><autoFilter ref="A1:E${records.length}"/></worksheet>`);
  return output.join('');
}

// ZIP STORE, valid OPC XLSX container: no third-party package and no network I/O.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let value = n;
  for (let j = 0; j < 8; j++) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
  CRC_TABLE[n] = value >>> 0;
}
function crc32(buffer: Uint8Array): number {
  let value = 0xFFFFFFFF;
  for (const b of buffer) value = CRC_TABLE[(value ^ b) & 255] ^ (value >>> 8);
  return (value ^ 0xFFFFFFFF) >>> 0;
}
function u16(view: DataView, offset: number, value: number): void { view.setUint16(offset, value, true); }
function u32(view: DataView, offset: number, value: number): void { view.setUint32(offset, value >>> 0, true); }

function zipStore(files: Array<{ path: string; xml: string }>): Uint8Array {
  const entries = files.map(file => ({
    name: UTF8.encode(file.path), body: UTF8.encode(file.xml), localAt: 0, crc: 0,
  }));
  let localSize = 0;
  let centralSize = 0;
  for (const e of entries) {
    e.localAt = localSize;
    e.crc = crc32(e.body);
    localSize += 30 + e.name.length + e.body.length;
    centralSize += 46 + e.name.length;
  }
  if (localSize + centralSize + 22 > 0xFFFFFFFF) throw new Error('Excel file is too large for this download.');
  const result = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(result.buffer);
  let offset = 0;
  for (const e of entries) {
    u32(view, offset, 0x04034B50);
    u16(view, offset + 4, 20); // ZIP version needed
    u16(view, offset + 6, 0); // no data descriptor, no encryption
    u16(view, offset + 8, 0); // STORE; Excel reads this format directly
    u16(view, offset + 10, 0);
    u16(view, offset + 12, 33); // 1980-01-01, valid MS-DOS date
    u32(view, offset + 14, e.crc);
    u32(view, offset + 18, e.body.length);
    u32(view, offset + 22, e.body.length);
    u16(view, offset + 26, e.name.length);
    u16(view, offset + 28, 0);
    offset += 30;
    result.set(e.name, offset); offset += e.name.length;
    result.set(e.body, offset); offset += e.body.length;
  }
  const centralAt = offset;
  for (const e of entries) {
    u32(view, offset, 0x02014B50);
    u16(view, offset + 4, 20);
    u16(view, offset + 6, 20);
    u16(view, offset + 8, 0);
    u16(view, offset + 10, 0);
    u16(view, offset + 12, 0);
    u16(view, offset + 14, 33);
    u32(view, offset + 16, e.crc);
    u32(view, offset + 20, e.body.length);
    u32(view, offset + 24, e.body.length);
    u16(view, offset + 28, e.name.length);
    u16(view, offset + 30, 0);
    u16(view, offset + 32, 0);
    u16(view, offset + 34, 0);
    u16(view, offset + 36, 0);
    u32(view, offset + 38, 0);
    u32(view, offset + 42, e.localAt);
    offset += 46;
    result.set(e.name, offset); offset += e.name.length;
  }
  u32(view, offset, 0x06054B50);
  u16(view, offset + 4, 0);
  u16(view, offset + 6, 0);
  u16(view, offset + 8, entries.length);
  u16(view, offset + 10, entries.length);
  u32(view, offset + 12, offset - centralAt);
  u32(view, offset + 16, centralAt);
  u16(view, offset + 20, 0);
  return result;
}

/** Generate a styled Excel workbook: full wrapped locations, 5 columns, filters and numeric charges. */
/** DVI PARKING HORIZONTAL VEHICLES V9
 * Export presentation only: locations remain in the backend CSV input and upload.
 * Make one Excel row for each distinguishable hotspot occurrence and put vehicle
 * types across columns. Repeated vehicle pairs create an additional row rather
 * than silently overwriting a parking charge.
 */
function parkingHorizontalSheetXml(records: ParkingExcelRecord[]): string {
  const header = records[0];
  if (!header || header.length !== 5 ||
      header.map(value => String(value).trim().toLowerCase()).join('|') !==
      's.no|hotspot name|hotspot location|vehicle type|parking charge') {
    throw new Error('Unexpected parking sample headings for horizontal Excel export.');
  }
  const safe = (v: string) => v.trim().toLocaleLowerCase();
  type Row = { name: string; location: string; vehicle: string; price: number };
  const all: Row[] = [], vehicles: string[] = [], vehicleIds = new Map<string, number>();
  for (let i = 1; i < records.length; i++) {
    const r = records[i];
    if (!r || r.length !== 5 || typeof r[1] !== 'string' || typeof r[2] !== 'string' ||
        typeof r[3] !== 'string' || typeof r[4] !== 'number' || !Number.isFinite(r[4]) || r[4] < 0) {
      throw new Error('Invalid parking sample record at row ' + (i + 1));
    }
    const name = r[1].trim(), location = r[2].trim(), vehicle = r[3].trim();
    if (!name || !location || !vehicle) throw new Error('Missing hotspot, location or vehicle at row ' + (i + 1));
    const key = safe(vehicle);
    if (!vehicleIds.has(key)) { vehicleIds.set(key, vehicles.length); vehicles.push(vehicle); }
    all.push({ name, location, vehicle, price: r[4] });
  }
  if (!all.length) throw new Error('No parking charges available to export.');
  if (vehicles.length + 2 > 16384) throw new Error('Too many vehicle types for Excel columns.');
  // The backend exports one COMPLETE ordered vehicle block per hotspot.
  // Only collapse a block when the complete-matrix ordering is validated.
  // Original block boundaries preserve distinct hotspots with identical labels.
  const width = vehicles.length;
  const complete = all.length % width === 0 && all.every((r, i) => {
    const first = all[i - (i % width)];
    return safe(r.vehicle) === safe(vehicles[i % width]) &&
      safe(r.name) === safe(first.name) && safe(r.location) === safe(first.location);
  });
  type Group = { name: string; charges: Map<number, number> };
  const groups: Group[] = [];
  if (complete) {
    for (let start = 0; start < all.length; start += width) {
      const charges = new Map<number, number>();
      for (let i = start; i < start + width; i++) {
        charges.set(vehicleIds.get(safe(all[i].vehicle))!, all[i].price);
      }
      groups.push({ name: all[start].name, charges });
    }
  } else {
    // Without stable hotspot IDs, partial/interleaved input is ambiguous.
    // Keep each original source record separate rather than guessing/merging.
    for (const r of all) {
      groups.push({ name: r.name, charges: new Map([[vehicleIds.get(safe(r.vehicle))!, r.price]]) });
    }
  }
  if (groups.length + 1 > EXCEL_MAX_ROW) throw new Error('Too many hotspot rows for Excel.');
  function col(n: number): string {
    let s = '';
    while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); }
    return s;
  }
  const last = col(vehicles.length + 2), rows = groups.length + 1;
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  out.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  out.push('<dimension ref="A1:' + last + rows + '"/>');
  out.push('<sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews>');
  out.push('<sheetFormatPr defaultRowHeight="23"/>');
  out.push('<cols><col min="1" max="1" width="10" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/>');
  vehicles.forEach((v, i) => {
    const w = Math.max(20, Math.min(43, v.length + 6));
    out.push('<col min="' + (i + 3) + '" max="' + (i + 3) + '" width="' + w + '" customWidth="1"/>');
  });
  out.push('</cols><sheetData>');
  out.push('<row r="1" ht="34" customHeight="1">' +
    ['S.No', 'Hotspot Name', ...vehicles].map((v, i) => textCell(col(i + 1) + '1', v, 1)).join('') + '</row>');
  groups.forEach((g, i) => {
    const row = i + 2;
    const cells = [numberCell('A' + row, i + 1), textCell('B' + row, g.name, 2)];
    for (const [j, cost] of g.charges) cells.push(numberCell(col(j + 3) + row, cost));
    out.push('<row r="' + row + '" ht="24" customHeight="1">' + cells.join('') + '</row>');
  });
  out.push('</sheetData><autoFilter ref="A1:' + last + rows + '"/></worksheet>');
  return out.join('');
}



/** Actual hotspot addresses + database IDs, retained without modifying upload CSV.
 * Excel columns: S.No | Hotspot Name | Location | vehicle types... .
 */
/**
 * Display-only locality + city derived conservatively from the saved hotspot_address.
 * Do not mistake the route's hotspot_location list for a physical address.
 * The full saved address and unique hotspot ID are retained in the source data.
 * Addresses without enough structure are shown without invented place names.
 */
const DVI_LOCATION_STATES = new Set([
  'andhra pradesh','arunachal pradesh','assam','bihar','chhattisgarh','goa',
  'gujarat','haryana','himachal pradesh','jharkhand','karnataka','kerala',
  'madhya pradesh','maharashtra','manipur','meghalaya','mizoram','nagaland',
  'odisha','orissa','punjab','rajasthan','sikkim','tamil nadu','telangana',
  'telengana','tripura','uttar pradesh','uttarakhand','west bengal',
  'andaman and nicobar islands','chandigarh','dadra and nagar haveli',
  'daman and diu','delhi','nct of delhi','jammu and kashmir','ladakh',
  'lakshadweep','puducherry','pondicherry',
]);
function dviCleanAddressSegment(segment: string): string {
  return segment
    .replace(/&#(?:0*39|x0*27);|&apos;/gi,"'")
    .replace(/\b\d{6}\b/g,' ')
    .replace(/\s*\((?:madras|bombay|calcutta|bangalore|india|bharat)\)/gi, ' ')
    .replace(/\b(?:india|bharat)\s*$/i,' ')
    .replace(/\s+/g,' ')
    .replace(/^[\s.,-]+|[\s.,-]+$/g,'')
    .trim();
}
export function parkingShortLocation(fullAddress: string): string {
  const parts = String(fullAddress || '').split(/[,|\n;]+/)
    .map(dviCleanAddressSegment).filter(Boolean);
  while(parts.length>1 && DVI_LOCATION_STATES.has(parts[parts.length-1].toLocaleLowerCase())) parts.pop();
  if (!parts.length) return 'Not recorded';
  const city=parts[parts.length-1];
  const area=parts.length>1?parts[parts.length-2]:'';
  // A street/building is not a locality. Show just the city in that case.
  const streetOrBuilding=/(?:\b(?:road|rd|street|st|lane|ln|highway|hwy|avenue|ave|salai|marg|bypass|expressway|flyover|hospital|hotel|school|airport|station)\b\.?|\b(?:main road|cross road))$/i;
  const notLocality=streetOrBuilding.test(area) || /^\d+(?:[\w+/-]*)?$/.test(area) || area.toLocaleLowerCase()===city.toLocaleLowerCase();
  return area && !notLocality ? area+', '+city : city;
}

function parkingHorizontalActualLocationSheetXml(records: ParkingExcelRecord[]): string {
  const expected = 's.no|hotspot name|hotspot location|vehicle type|parking charge|hotspot address|hotspot id';
  const header = records[0];
  if (!header || header.length !== 7 ||
      header.map(v => String(v).trim().toLowerCase()).join('|') !== expected) {
    throw new Error('Invalid location-aware parking Excel headings.');
  }
  const vehicles: string[] = [], vehicleIndex = new Map<string,number>();
  type Group = { name: string; address: string; charges: Map<number,number> };
  const groups = new Map<number,Group>();
  for (let i = 1; i < records.length; i++) {
    const r = records[i];
    if (!r || r.length !== 7 || typeof r[1] !== 'string' || typeof r[3] !== 'string' ||
        typeof r[4] !== 'number' || !Number.isFinite(r[4]) || r[4] < 0 ||
        typeof r[5] !== 'string' || typeof r[6] !== 'number' ||
        !Number.isSafeInteger(r[6]) || r[6] <= 0) throw new Error('Invalid location export row ' + (i+1));
    const name = r[1].trim(), vehicle = r[3].trim(), address = r[5].trim(), id = r[6];
    if (!name || !vehicle) throw new Error('Missing hotspot or vehicle on row ' + (i+1));
    const vehicleKey = vehicle.toLocaleLowerCase();
    if (!vehicleIndex.has(vehicleKey)) { vehicleIndex.set(vehicleKey,vehicles.length); vehicles.push(vehicle); }
    const index = vehicleIndex.get(vehicleKey)!;
    let group = groups.get(id);
    if (!group) { group = {name,address,charges:new Map()}; groups.set(id,group); }
    if (group.name !== name || group.address !== address) throw new Error('Conflicting details for hotspot ID '+id);
    if (group.charges.has(index)) throw new Error('Duplicate charge for hotspot ID '+id+' / '+vehicle);
    group.charges.set(index,r[4]);
  }
  if (!groups.size || !vehicles.length) throw new Error('No parking charges available to export.');
  if (vehicles.length + 3 > 16384) throw new Error('Excel column limit exceeded.');
  if (groups.size + 1 > EXCEL_MAX_ROW) throw new Error('Excel row limit exceeded.');
  const col = (n: number): string => {
    let s=''; while(n>0) { n--; s=String.fromCharCode(65+n%26)+s; n=Math.floor(n/26); }
    return s;
  };
  const last=col(vehicles.length+3), finalRow=groups.size+1;
  const output: string[] = [];
  output.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>');
  output.push('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  output.push('<dimension ref="A1:'+last+finalRow+'"/>');
  output.push('<sheetViews><sheetView workbookViewId="0"><pane xSplit="3" ySplit="1" topLeftCell="D2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="D2" sqref="D2"/></sheetView></sheetViews>');
  output.push('<sheetFormatPr defaultRowHeight="25"/>');
  output.push('<cols><col min="1" max="1" width="10" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/><col min="3" max="3" width="52" customWidth="1"/>');
  vehicles.forEach((v,i)=>output.push('<col min="'+(i+4)+'" max="'+(i+4)+'" width="'+Math.max(20,Math.min(43,v.length+6))+'" customWidth="1"/>'));
  output.push('</cols><sheetData>');
  output.push('<row r="1" ht="34" customHeight="1">'+
    ['S.No','Hotspot Name','Location',...vehicles].map((v,i)=>textCell(col(i+1)+'1',v,1)).join('')+'</row>');
  let i=0;
  for(const group of groups.values()) {
    const row=++i+1;
    const cells=[numberCell('A'+row,i),textCell('B'+row,group.name,2),textCell('C'+row,parkingShortLocation(group.address),2)];
    for(const [idx,cost] of group.charges) cells.push(numberCell(col(idx+4)+row,cost));
    output.push('<row r="'+row+'" ht="27" customHeight="1">'+cells.join('')+'</row>');
  }
  output.push('</sheetData><autoFilter ref="A1:'+last+finalRow+'"/></worksheet>');
  return output.join('');
}

export function makeParkingStyledXlsx(records: ParkingExcelRecord[], layout: 'vertical' | 'horizontal' | 'horizontal-location' = 'vertical'): Uint8Array {
  return zipStore([
    { path: '[Content_Types].xml', xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { path: '_rels/.rels', xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { path: 'xl/workbook.xml', xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Parking Charges" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { path: 'xl/_rels/workbook.xml.rels', xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { path: 'xl/styles.xml', xml: STYLE_XML },
    { path: 'xl/worksheets/sheet1.xml', xml: layout === 'horizontal-location' ? parkingHorizontalActualLocationSheetXml(records) : layout === 'horizontal' ? parkingHorizontalSheetXml(records) : sheetXml(records) },
  ]);
}
