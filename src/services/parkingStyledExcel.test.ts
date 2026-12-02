import { describe, expect, it } from 'vitest';
import { makeParkingStyledXlsx, parkingExcelLocationDisplay } from './parkingStyledExcel';

const header: Array<string | number> = ['S.No', 'Hotspot Name', 'Hotspot Location', 'Vehicle Type', 'Parking Charge'];

/** Extract ZIP STORE entries to inspect OOXML output without another dependency. */
function unzipStore(bytes: Uint8Array): Record<string, string> {
  const files: Record<string, string> = {};
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let pos = 0;
  while (pos + 30 <= bytes.length && view.getUint32(pos, true) === 0x04034B50) {
    expect(view.getUint16(pos + 8, true)).toBe(0);
    const contentLen = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const from = pos + 30 + nameLen + extraLen;
    files[name] = decoder.decode(bytes.subarray(from, from + contentLen));
    pos = from + contentLen;
  }
  expect(view.getUint32(pos, true)).toBe(0x02014B50);
  return files;
}

describe('readable Parking Charge Excel workbook', () => {
  const entries = () => unzipStore(makeParkingStyledXlsx([
    header,
    [1, 'Kapaleeshwarar Temple', 'Chennai International Airport|Chennai Domestic Airport|Chennai Central', 'Sedan', 50],
    [2, 'adya', 'A&B, Chennai|Central', 'SUV 6+1', 75.5],
    [3, 'adya', 'A&B, Chennai|Central', 'SUV 6+1', 0],
  ]));

  it('produces a self-contained XLSX with all necessary OOXML parts', () => {
    const files = entries();
    expect(Object.keys(files).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml'].sort());
    expect(files['xl/workbook.xml']).toContain('Parking Charges');
  });

  it('wraps full pipe-separated hotspot locations into visible multiline Excel cells', () => {
    const files = entries();
    const sheet = files['xl/worksheets/sheet1.xml'];
    expect(files['xl/styles.xml']).toContain('wrapText="1"');
    expect(sheet).toContain('Chennai International Airport\nChennai Domestic Airport\nChennai Central');
    expect(sheet).toMatch(/<row r="2" ht="[5-9]\d" customHeight="1">/);
    expect(sheet).toContain('width="60"');
  });

  it('retains duplicate-name rows and numeric parking charges as separate cells', () => {
    const sheet = entries()['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<c r="E3" s="3"><v>75.5</v></c>');
    expect(sheet).toContain('<c r="E4" s="3"><v>0</v></c>');
    expect((sheet.match(/A&amp;B, Chennai/g) || [])).toHaveLength(2);
  });

  it('provides frozen headers and filtering without altering the CSV import', () => {
    const sheet = entries()['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:E4"/>');
  });

  it('calculates safe heights and rejects overlong Excel cells', () => {
    expect(parkingExcelLocationDisplay('City A|City B|City C')).toEqual({ display: 'City A\nCity B\nCity C', height: 55 });
    expect(parkingExcelLocationDisplay(Array.from({ length: 100 }, (_, i) => 'Place ' + i).join('|')).height).toBe(405);
    expect(() => makeParkingStyledXlsx([header, [1, 'Name', 'A'.repeat(32768), 'Sedan', 50]])).toThrow(/Excel cell limit/);
  });
});
