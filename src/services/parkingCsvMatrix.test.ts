import { describe, expect, it } from 'vitest';
import { parkingSampleDownload, parkingSampleExcelRows, verticalParkingCsv } from './parkingCsvMatrix';
const csv = (...rows: string[]) => rows.join('\r\n') + '\r\n';
const headers = 'S.NO,Hotspot Name,Hotspot Location,Vehicle Type,Parking Charge';

describe('shared parking sample CSV download (Super Admin/Accounts)', () => {
  it('retains horizontal format for unique hotspot-vehicle pairs', () => {
    const input = csv(headers,
      '1,adya,Chennai,Sedan,100',
      '2,adya,Chennai,SUV,200',
      '3,Beach,Chennai,Sedan,50');
    const output = parkingSampleDownload(input);
    expect(output.filename).toBe('parking_charges_horizontal.csv');
    expect(output.csv).toContain('"Hotspot Name","Hotspot Location","Sedan","SUV"');
    expect(output.csv).toContain('"adya","Chennai","100","200"');
  });

  it('downloads ALL records rather than throwing on duplicate displayed names', () => {
    const input = csv(headers,
      '1,adya,Chennai,Sedan,100',
      '2,adya,Chennai,SUV,200',
      '3,adya,Chennai,Sedan,150',
      '4,adya,Chennai,SUV,250');
    const output = parkingSampleDownload(input);
    expect(output.filename).toBe('parking_charges_vertical.csv');
    expect(output.csv).toBe(input);
    expect(verticalParkingCsv(output.csv)).toBe(input);
  });

  it('supports quoted comma-containing names in fallback records', () => {
    const input = csv(headers,
      '1,"adya, park",Chennai,Sedan,100',
      '2,"adya, park",Chennai,Sedan,150');
    const output = parkingSampleDownload(input);
    expect(output.filename).toBe('parking_charges_vertical.csv');
    expect(output.csv).toBe(input);
  });

  it('never masks invalid later charge data after a duplicate', () => {
    const input = csv(headers,
      '1,adya,Chennai,Sedan,100',
      '2,adya,Chennai,Sedan,150',
      '3,Other,Chennai,SUV,-7');
    expect(() => parkingSampleDownload(input)).toThrow(/Invalid parking charge/);
  });

  it('continues to reject malformed sample headers', () => {
    expect(() => parkingSampleDownload(csv('Wrong,Header', 'foo,bar')))
      .toThrow(/Unexpected parking sample headers/);
  });
});

describe('readable parking Excel data', () => {
  it('preserves duplicate name/location/vehicle pairs as distinct numeric rows', () => {
    const out = parkingSampleExcelRows(csv(headers,
      '1,adya,Chennai,Sedan,50', '2,adya,Chennai,Sedan,75'));
    expect(out).toHaveLength(3);
    expect(out[1]).toEqual([1, 'adya', 'Chennai', 'Sedan', 50]);
    expect(out[2]).toEqual([2, 'adya', 'Chennai', 'Sedan', 75]);
  });
  it('preserves commas inside quoted text cells', () => {
    const out = parkingSampleExcelRows(csv(headers,
      '1,"Fort, East","Chennai, Tamil Nadu",Sedan,12.5'));
    expect(out[1]).toEqual([1, 'Fort, East', 'Chennai, Tamil Nadu', 'Sedan', 12.5]);
  });
  it('supports legacy four-column CSV and numeric zero', () => {
    const out = parkingSampleExcelRows(csv(
      'Hotspot Name,Hotspot Location,Vehicle Type,Parking Charge',
      'Beach,Goa,Sedan,0'));
    expect(out[1]).toEqual([1, 'Beach', 'Goa', 'Sedan', 0]);
  });
  it('rejects invalid rows, headers and negative amounts', () => {
    expect(() => parkingSampleExcelRows(csv(headers, '1,A,B,Sedan,-1'))).toThrow(/Invalid parking charge/);
    expect(() => parkingSampleExcelRows(csv(headers, '1,A,B,Sedan'))).toThrow(/Invalid parking sample row/);
    expect(() => parkingSampleExcelRows(csv('Bad,Header', 'a,b'))).toThrow(/Unexpected parking sample headers/);
  });
});

