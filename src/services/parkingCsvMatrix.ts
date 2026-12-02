function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === ',') {
      row.push(cell); cell = "";
    } else if (!quoted && (c === '\r' || c === '\n')) {
      row.push(cell);
      if (row.some(value => value.trim())) rows.push(row);
      row = []; cell = "";
      if (c === '\r' && text[i + 1] === '\n') i++;
    } else cell += c;
  }
  if (quoted) throw new Error("CSV contains an unclosed quote.");
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

function writeCsv(rows: string[][]): string {
  return '\uFEFF' + rows.map(row => row.map(value =>
    '"' + value.replace(/"/g, '""') + '"'
  ).join(',')).join('\r\n') + '\r\n';
}

const clean = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

function charge(value: string): string {
  const result = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(result) || !Number.isFinite(Number(result))) {
    throw new Error("Invalid parking charge: " + value + ". Use a non-negative number.");
  }
  return result;
}

export function horizontalParkingCsv(text: string): string {
  const [headers, ...rows] = readCsv(text);
  if (!headers) throw new Error("The parking sample is empty.");
  const h = headers.map(clean);
  const name = h.indexOf('hotspotname');
  const location = h.indexOf('hotspotlocation');
  const vehicle = h.findIndex(value =>
    ['vehicletype', 'vehicletypetitle'].includes(value));
  const amount = h.indexOf('parkingcharge');
  if ([name, location, vehicle, amount].some(index => index < 0)) {
    throw new Error("Unexpected parking sample headers. No file was downloaded.");
  }
  const vehicles: string[] = [];
  const groups = new Map<string, {
    name: string;
    location: string;
    charges: Map<string, string>;
  }>();

  for (const row of rows) {
    if (row.length !== headers.length) {
      throw new Error("Parking sample has an invalid row.");
    }
    const n = row[name].trim();
    const l = row[location].trim();
    const v = row[vehicle].trim();
    if (!n || !l || !v || /[\r\n]/.test(n + l + v)) {
      throw new Error("Parking sample contains missing or unsupported names or locations.");
    }
    const value = charge(row[amount]);
    if (!vehicles.includes(v)) vehicles.push(v);
    const key = JSON.stringify([n, l]);
    if (!groups.has(key)) {
      groups.set(key, { name: n, location: l, charges: new Map() });
    }
    const group = groups.get(key)!;
    if (group.charges.has(v)) {
      throw new Error("Duplicate parking pair: " + n + " / " + v);
    }
    group.charges.set(v, value);
  }
  if (!vehicles.length) {
    throw new Error("No parking sample records are available.");
  }
  return writeCsv([
    ['S.NO', 'Hotspot Name', 'Hotspot Location', ...vehicles],
    ...Array.from(groups.values(), (group, index) => [
      String(index + 1), group.name, group.location,
      ...vehicles.map(vehicle => group.charges.get(vehicle) ?? '')
    ])
  ]);
}

export function verticalParkingCsv(text: string): string {
  const [headers, ...rows] = readCsv(text);
  if (!headers) throw new Error("Choose a non-empty CSV file.");
  const h = headers.map(clean);
  const offset = h[0] === 'sno' ? 1 : 0;
  if (h[offset] !== 'hotspotname' || h[offset + 1] !== 'hotspotlocation') {
    throw new Error("Expected Hotspot Name and Hotspot Location as the first columns after S.NO.");
  }

  if (
    h.length === offset + 4 &&
    ['vehicletype', 'vehicletypetitle'].includes(h[offset + 2]) &&
    h[offset + 3] === 'parkingcharge'
  ) {
    return text;
  }

  const vehicles = headers.slice(offset + 2).map(value => value.trim());
  if (
    !vehicles.length ||
    vehicles.some(value => !value || /[\r\n]/.test(value)) ||
    new Set(vehicles.map(value => value.toLowerCase())).size !== vehicles.length
  ) {
    throw new Error("Vehicle column names must be non-empty and unique.");
  }

  const output = [
    ['S.NO', 'Hotspot Name', 'Hotspot Location', 'Vehicle Type', 'Parking Charge']
  ];
  const seen = new Set<string>();

  for (const row of rows) {
    if (row.length !== headers.length) {
      throw new Error("Each CSV row must match the header column count.");
    }
    const name = row[offset].trim();
    const location = row[offset + 1].trim();
    if (!name || !location || /[\r\n]/.test(name + location)) {
      throw new Error("Each row needs a single-line hotspot name and location.");
    }

    const key = JSON.stringify([name.toLowerCase(), location.toLowerCase()]);
    if (seen.has(key)) {
      throw new Error("Duplicate hotspot row: " + name + " / " + location);
    }
    seen.add(key);

    vehicles.forEach((vehicle, index) => {
      const value = row[offset + 2 + index].trim();
      if (value !== '') {
        output.push([
          String(output.length), name, location, vehicle, charge(value)
        ]);
      }
    });
  }
  if (output.length === 1) {
    throw new Error("No charges to upload. Blank charge cells are skipped.");
  }
  return writeCsv(output);
}

/**
 * Preserve the existing horizontal CSV sample where names are unambiguous.
 * If multiple backend hotspot records have the same displayed name/location,
 * do NOT discard charges or merge them. The original five-column backend CSV
 * is a supported download/upload format, and preserves every supplied row.
 * NOTE: legacy backend import itself matches by name and location; resolving
 * ambiguous rows safely on import requires a separate ID-aware backend fix.
 */
export function parkingSampleDownload(text: string): { csv: string; filename: string } {
  try {
    return { csv: horizontalParkingCsv(text), filename: 'parking_charges_horizontal.csv' };
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith('Duplicate parking pair: ')) {
      throw error;
    }
    const [headers, ...rows] = readCsv(text);
    if (!headers || headers.map(clean).join(',') !==
        'sno,hotspotname,hotspotlocation,vehicletype,parkingcharge') {
      throw new Error('Unexpected parking sample headers. No file was downloaded.');
    }
    for (const row of rows) {
      if (row.length !== 5 ||
          [row[1], row[2], row[3]].some(value => !value.trim() || /[\r\n]/.test(value))) {
        throw new Error('Parking sample contains an invalid row. No file was downloaded.');
      }
      charge(row[4]);
    }
    return { csv: text, filename: 'parking_charges_vertical.csv' };
  }
}

/** Rows for actual XLSX download, with every original backend record preserved. */
export function parkingSampleExcelRows(text: string): Array<Array<string | number>> {
  const [headers, ...records] = readCsv(text);
  if (!headers) throw new Error('Empty parking sample.');
  const normalized = headers.map(clean);
  const offset = normalized[0] === 'sno' ? 1 : 0;
  if (normalized.length !== offset + 4 ||
      normalized[offset] !== 'hotspotname' ||
      normalized[offset + 1] !== 'hotspotlocation' ||
      !['vehicletype', 'vehicletypetitle'].includes(normalized[offset + 2]) ||
      normalized[offset + 3] !== 'parkingcharge') {
    throw new Error('Unexpected parking sample headers. Excel was not downloaded.');
  }
  if (!records.length) throw new Error('No parking sample records are available.');
  if (records.length >= 1048576) throw new Error('Excel row limit exceeded.');
  const output: Array<Array<string | number>> = [
    ['S.No', 'Hotspot Name', 'Hotspot Location', 'Vehicle Type', 'Parking Charge']
  ];
  records.forEach((record, index) => {
    if (record.length !== headers.length) {
      throw new Error('Invalid parking sample row ' + (index + 2));
    }
    const name = record[offset].trim();
    const location = record[offset + 1].trim();
    const vehicle = record[offset + 2].trim();
    if ([name, location, vehicle].some(value => !value || /[\r\n]/.test(value))) {
      throw new Error('Missing parking record field on row ' + (index + 2));
    }
    output.push([index + 1, name, location, vehicle, Number(charge(record[offset + 3]))]);
  });
  return output;
}

/** Extra address and stable ID are supplied only by /sample.csv?format=excel.
 * The ordinary five-column CSV remains unchanged for imports.
 */
export function parkingLocatedExcelRows(text: string): Array<Array<string | number>> {
  const [head, ...sourceRows] = readCsv(text);
  if (!head || head.map(clean).join('|') !==
      'sno|hotspotname|hotspotlocation|vehicletype|parkingcharge|hotspotaddress|hotspotid') {
    throw new Error('Updated DVI backend is required for actual hotspot locations in Excel.');
  }
  if (sourceRows.length === 0) throw new Error('No parking charge records available.');
  const out: Array<Array<string | number>> = [
    ['S.No', 'Hotspot Name', 'Hotspot Location', 'Vehicle Type', 'Parking Charge', 'Hotspot Address', 'Hotspot ID'],
  ];
  for (let i = 0; i < sourceRows.length; i++) {
    const row = sourceRows[i];
    if (row.length !== 7) throw new Error('Invalid parking export row ' + (i + 2));
    const id = Number(row[6]);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid hotspot ID at row ' + (i + 2));
    const name = row[1].trim(), routeLocations = row[2].trim(), vehicle = row[3].trim();
    if (!name || !vehicle) throw new Error('Missing hotspot name or vehicle on row ' + (i + 2));
    out.push([i + 1, name, routeLocations, vehicle, Number(charge(row[4])), row[5].trim(), id]);
  }
  return out;
}
