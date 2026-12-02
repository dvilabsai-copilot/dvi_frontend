import { describe, it, expect } from 'vitest';
import { makeParkingStyledXlsx } from './parkingStyledExcel';

const header = ['S.No', 'Hotspot Name', 'Hotspot Location', 'Vehicle Type', 'Parking Charge'];
function sheet(rows: Array<Array<string | number>>) {
  const bytes = makeParkingStyledXlsx([header, ...rows], 'horizontal');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    const size = view.getUint32(offset + 18, true);
    const nlen = view.getUint16(offset + 26, true);
    const extra = view.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nlen));
    const start = offset + 30 + nlen + extra;
    if (name === 'xl/worksheets/sheet1.xml') return decoder.decode(bytes.subarray(start, start + size));
    offset = start + size;
  }
  throw new Error('No worksheet found in workbook');
}

describe('horizontal vehicle parking workbook', () => {
  it('shows vehicle types as columns and hides the entire Hotspot Location column', () => {
    const xml = sheet([
      [1, 'Kapaleeshwarar Temple', 'Chennai International Airport|Chennai', 'Sedan', 50],
      [2, 'Kapaleeshwarar Temple', 'Chennai International Airport|Chennai', 'MUV 6+1', 75],
    ]);
    expect(xml).toContain('<dimension ref="A1:D2"/>');
    expect(xml).toContain('Hotspot Name');
    expect(xml).toContain('Sedan');
    expect(xml).toContain('MUV 6+1');
    expect(xml).not.toContain('Hotspot Location');
    expect(xml).not.toContain('Chennai International Airport');
    expect(xml).toContain('<c r="C2" s="3"><v>50</v></c>');
    expect(xml).toContain('<c r="D2" s="3"><v>75</v></c>');
    expect(xml).toContain('<autoFilter ref="A1:D2"/>');
  });

  it('preserves repeated same-name/same-location vehicle pairs in separate hotspot rows', () => {
    const xml = sheet([
      [1, 'adya', 'Chennai', 'Sedan', 50],
      [2, 'adya', 'Chennai', 'MUV 6+1', 75],
      [3, 'adya', 'Chennai', 'Sedan', 100],
      [4, 'adya', 'Chennai', 'MUV 6+1', 125],
    ]);
    expect(xml).toContain('<dimension ref="A1:D3"/>');
    expect(xml).toContain('<c r="C2" s="3"><v>50</v></c>');
    expect(xml).toContain('<c r="D2" s="3"><v>75</v></c>');
    expect(xml).toContain('<c r="C3" s="3"><v>100</v></c>');
    expect(xml).toContain('<c r="D3" s="3"><v>125</v></c>');
  });

  it('keeps same-named hotspots in different locations separate, but does not display locations', () => {
    const xml = sheet([
      [1, 'Temple', 'Chennai', 'Sedan', 50],
      [2, 'Temple', 'Madurai', 'Sedan', 90],
    ]);
    expect(xml).toContain('<dimension ref="A1:C3"/>');
    expect(xml).toContain('<c r="C2" s="3"><v>50</v></c>');
    expect(xml).toContain('<c r="C3" s="3"><v>90</v></c>');
    expect(xml).not.toContain('Madurai');
    expect(xml).not.toContain('Chennai');
  });

  it('preserves zero and decimals as numeric cells; leaves missing vehicle combinations blank', () => {
    const xml = sheet([
      [1, 'Temple A', 'Chennai', 'Sedan', 0],
      [2, 'Temple B', 'Chennai', 'MUV 6+1', 75.5],
    ]);
    expect(xml).toContain('<c r="C2" s="3"><v>0</v></c>');
    expect(xml).toContain('<c r="D3" s="3"><v>75.5</v></c>');
    expect(xml).not.toContain('r="D2"');
    expect(xml).not.toContain('r="C3"');
  });

  it('validates invalid/missing records and retains the previous vertical workbook default', () => {
    expect(() => sheet([[1, 'Temple', 'Chennai', 'Sedan', -5]])).toThrow(/Invalid parking sample record/);
    expect(() => sheet([[1, '', 'Chennai', 'Sedan', 5]])).toThrow(/Missing hotspot/);
    expect(() => sheet([])).toThrow(/No parking charges/);
    const old = makeParkingStyledXlsx([header, [1, 'Temple', 'Chennai', 'Sedan', 50]]);
    expect(old.length).toBeGreaterThan(1000);
  });
});

describe('PR 1185 duplicate hotspot identity safeguards', () => {
  it('keeps duplicate label/location hotspots in separate complete matrix blocks', () => {
    const xml = sheet([
      [1, 'Park', 'Chennai', 'Sedan', 10],
      [2, 'Park', 'Chennai', 'MUV 6+1', 20],
      [3, 'Park', 'Chennai', 'Sedan', 30],
      [4, 'Park', 'Chennai', 'MUV 6+1', 40],
    ]);
    expect(xml).toContain('<dimension ref="A1:D3"/>');
    expect(xml).toContain('<c r="C2" s="3"><v>10</v></c>');
    expect(xml).toContain('<c r="D2" s="3"><v>20</v></c>');
    expect(xml).toContain('<c r="C3" s="3"><v>30</v></c>');
    expect(xml).toContain('<c r="D3" s="3"><v>40</v></c>');
  });
  it('never merges noncontiguous same-name records from partial input', () => {
    const xml = sheet([
      [1, 'Park', 'Chennai', 'Sedan', 11],
      [2, 'Market', 'Chennai', 'Sedan', 22],
      [3, 'Park', 'Chennai', 'MUV 6+1', 33],
    ]);
    expect(xml).toContain('<dimension ref="A1:D4"/>');
    expect(xml).toContain('<c r="C2" s="3"><v>11</v></c>');
    expect(xml).toContain('<c r="C3" s="3"><v>22</v></c>');
    expect(xml).toContain('<c r="D4" s="3"><v>33</v></c>');
  });
  it('retains repeated pair charges and numeric zero in incomplete data', () => {
    const xml = sheet([
      [1, 'Park', 'Chennai', 'Sedan', 0],
      [2, 'Park', 'Chennai', 'MUV 6+1', 75.5],
      [3, 'Park', 'Chennai', 'Sedan', 99],
    ]);
    expect(xml).toContain('<dimension ref="A1:D4"/>');
    expect(xml).toContain('<c r="C2" s="3"><v>0</v></c>');
    expect(xml).toContain('<c r="D3" s="3"><v>75.5</v></c>');
    expect(xml).toContain('<c r="C4" s="3"><v>99</v></c>');
  });
});
