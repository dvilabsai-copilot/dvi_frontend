import { describe, it, expect } from 'vitest';
import { parkingLocatedExcelRows } from './parkingCsvMatrix';
import { makeParkingStyledXlsx, parkingShortLocation } from './parkingStyledExcel';
const rows = (...line: string[]) => line.join('\r\n')+'\r\n';
const headers = 'S.NO,Hotspot Name,Hotspot Location,Vehicle Type,Parking Charge,Hotspot Address,Hotspot ID';
function xml(bytes: Uint8Array): string {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const decoder=new TextDecoder();let p=0;
  while(p+30<=bytes.length && view.getUint32(p,true)===0x04034b50) {
    const size=view.getUint32(p+18,true), n=view.getUint16(p+26,true), ext=view.getUint16(p+28,true);
    const name=decoder.decode(bytes.subarray(p+30,p+30+n)), from=p+30+n+ext;
    if(name==='xl/worksheets/sheet1.xml')return decoder.decode(bytes.subarray(from,from+size));
    p=from+size;
  }
  throw Error('Worksheet not found');
}
describe('Parking Excel physical-location display',()=>{
  it('places address in column C and vehicles to its right',()=>{
    const x=parkingLocatedExcelRows(rows(headers,
      '1,Kapaleeshwarar Temple,Chennai International Airport|Chennai Central,Sedan,50,"Mylapore, Chennai, Tamil Nadu",4',
      '2,Kapaleeshwarar Temple,Chennai International Airport|Chennai Central,MUV 6+1,75,"Mylapore, Chennai, Tamil Nadu",4'));
    const sheet=xml(makeParkingStyledXlsx(x,'horizontal-location'));
    expect(sheet).toContain('<dimension ref="A1:E2"/>');
    expect(sheet).toContain('>Location</t>');
    expect(sheet).toContain('Mylapore, Chennai');
    expect(sheet).not.toContain('Tamil Nadu');
    expect(sheet).not.toContain('Chennai International Airport');
    expect(sheet).toContain('<c r="D2" s="3"><v>50</v></c>');
    expect(sheet).toContain('<c r="E2" s="3"><v>75</v></c>');
  });
  it('distinguishes same-name hotspots using the backend ID and preserves zero',()=>{
    const x=parkingLocatedExcelRows(rows(headers,
      '1,Park,Chennai,Sedan,0,"North Chennai",101',
      '2,Park,Chennai,Sedan,90,"South Chennai",202'));
    const sheet=xml(makeParkingStyledXlsx(x,'horizontal-location'));
    expect(sheet).toContain('<dimension ref="A1:D3"/>');
    expect(sheet).toContain('North Chennai');expect(sheet).toContain('South Chennai');
    expect(sheet).toContain('<c r="D2" s="3"><v>0</v></c>');
    expect(sheet).toContain('<c r="D3" s="3"><v>90</v></c>');
  });
  it('avoids inventing locations where master hotspot address is blank',()=>{
    const x=parkingLocatedExcelRows(rows(headers,'1,Park,Chennai,Sedan,0,,101'));
    expect(xml(makeParkingStyledXlsx(x,'horizontal-location'))).toContain('Not recorded');
  });
  it('rejects legacy exports without physical address and stable hotspot ID',()=>{
    expect(()=>parkingLocatedExcelRows(rows('S.NO,Hotspot Name,Hotspot Location,Vehicle Type,Parking Charge','1,A,Chennai,Sedan,50')))
      .toThrow(/Updated DVI backend/);
  });
  it('rejects duplicate ID/vehicle values rather than overwriting charges',()=>{
    const x=parkingLocatedExcelRows(rows(headers,'1,A,Chennai,Sedan,50,Chennai,101','2,A,Chennai,Sedan,70,Chennai,101'));
    expect(()=>makeParkingStyledXlsx(x,'horizontal-location')).toThrow(/Duplicate charge/);
  });
});

describe('V11 short, actual hotspot location display', () => {
  it('uses locality + city instead of full street address', () => {
    expect(parkingShortLocation('234, Ramakrishna Mutt Rd, Vinayaka Nagar Colony, Mylapore, Chennai, Tamil Nadu 600004'))
      .toBe('Mylapore, Chennai');
    expect(parkingShortLocation('Government Maternity Hospital, Pantheon Rd, Egmore, Chennai, Tamil Nadu 600008'))
      .toBe('Egmore, Chennai');
    expect(parkingShortLocation('Rajaji Rd, near Legislature and Secretariat, Fort St George, Chennai, Tamil Nadu 600009'))
      .toBe('Fort St George, Chennai');
  });
  it('shows only city when the preceding part is a road', () => {
    expect(parkingShortLocation('Marina Beach Road, Chennai (Madras) 600005 India'))
      .toBe('Chennai');
  });
  it('ignores PIN/state and handles another locality without inventing data', () => {
    expect(parkingShortLocation('38, Santhome High Rd, Dummingkuppam, Mylapore, Chennai, Tamil Nadu 600004'))
      .toBe('Mylapore, Chennai');
    expect(parkingShortLocation('3734+X27, Royapettah, Peter&#039;s Rd, Peters Colony, Thousand Lights, Chennai, Tamil Nadu 600086'))
      .toBe('Thousand Lights, Chennai');
    expect(parkingShortLocation('')).toBe('Not recorded');
  });
  it('keeps original address in source rows but displays abbreviated Excel location', () => {
    const address='234, Ramakrishna Mutt Rd, Vinayaka Nagar Colony, Mylapore, Chennai, Tamil Nadu 600004';
    const x=parkingLocatedExcelRows(rows(headers,'1,Kapaleeshwarar Temple,Chennai,Sedan,50,"'+address+'",4'));
    expect(x[1][5]).toBe(address);
    const s=xml(makeParkingStyledXlsx(x,'horizontal-location'));
    expect(s).toContain('Mylapore, Chennai');
    expect(s).not.toContain('Ramakrishna Mutt Rd');
    expect(s).toContain('<c r="D2" s="3"><v>50</v></c>');
  });
});
