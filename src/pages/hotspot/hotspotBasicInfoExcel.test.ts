import { describe, expect, it } from 'vitest';
import { collectHotspotBasicInfo, hotspotBasicInfoMatrix, makeHotspotBasicInfoXlsx } from './hotspotBasicInfoExcel';

function unzipStore(bytes: Uint8Array): Record<string,string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const d = new TextDecoder();
  const entries: Record<string,string> = {};
  let i = 0;
  while (i + 30 < bytes.length && view.getUint32(i,true) === 0x04034b50) {
    const n = view.getUint16(i+26,true), e = view.getUint16(i+28,true), size=view.getUint32(i+18,true);
    const name = d.decode(bytes.subarray(i+30,i+30+n));
    entries[name] = d.decode(bytes.subarray(i+30+n+e, i+30+n+e+size));
    i += 30+n+e+size;
  }
  expect(view.getUint32(i,true)).toBe(0x02014b50);
  return entries;
}
const sample = () => [{
  id: 4, hotspot_name: 'Kapaleeshwarar Temple', hotspot_priority: 1,
  hotspot_adult_entry_cost: 50, hotspot_child_entry_cost: 0, hotspot_infant_entry_cost: 0,
  hotspot_foreign_adult_entry_cost: 150, hotspot_foreign_child_entry_cost: 90,
  hotspot_foreign_infant_entry_cost: 0, hotspot_rating: 4.5,
  hotspot_latitude: '13.03', hotspot_longitude: '80.27', hotspot_duration: '01:00',
  hotspot_description: 'Temple & heritage', hotspot_location_list: ['Chennai International Airport','Chennai Central'],
  hotspot_to_location_list: ['Marina Beach'], hotspot_video_url: 'https://example.com/video',
  gallery: [{name:'image.jpg'}],
}];

describe('Hotspot Basic Info Excel download', () => {
  it('exports all current Basic Info headings in 19 separate columns', () => {
    const matrix = hotspotBasicInfoMatrix(sample());
    expect(matrix[0]).toHaveLength(19);
    expect(matrix[0]).toContain('Hotspot From Location');
    expect(matrix[0]).toContain('Hotspot To Location');
    expect(matrix[0]).not.toContain('HOTSPOT PLACE (first 3)');
    expect(matrix[0]).not.toContain('Vehicle Parking Charge Details');
    expect(matrix[1][1]).toBe(4);
    expect(matrix[1][2]).toBe('Kapaleeshwarar Temple');
    expect(matrix[1][3]).toBe(50);
    expect(matrix[1][4]).toBe(0);
    expect(matrix[1][15]).toBe('Chennai International Airport\nChennai Central');
    expect(matrix[1][16]).toBe('Marina Beach');
    expect(matrix[1][18]).toBe('image.jpg');
  });
  it('creates a real Excel OOXML workbook with readable widths and numeric charges', () => {
    const entries = unzipStore(makeHotspotBasicInfoXlsx(sample()));
    const sheet=entries['xl/worksheets/sheet1.xml'];
    expect(Object.keys(entries)).toHaveLength(6);
    expect(sheet).toContain('<dimension ref="A1:S2"/>');
    expect(sheet).toContain('<c r="D2" s="3"><v>50</v></c>');
    expect(sheet).toContain('<c r="E2" s="3"><v>0</v></c>');
    expect(sheet).toContain('Chennai International Airport\nChennai Central');
    expect(sheet).toContain('<autoFilter ref="A1:S2"/>');
    expect(sheet).toContain('state="frozen"');
    expect(entries['xl/styles.xml']).toContain('wrapText="1"');
    expect(sheet).toContain('width="62"');
  });
  it('keeps duplicate names as distinct rows using saved hotspot IDs', () => {
    const matrix = hotspotBasicInfoMatrix([{id: 1, hotspot_name:'Park'}, {id: 2, hotspot_name:'Park'}]);
    expect(matrix).toHaveLength(3);
    expect(matrix[1][1]).toBe(1);
    expect(matrix[2][1]).toBe(2);
    expect(() => hotspotBasicInfoMatrix([{id:1,hotspot_name:'Park'},{id:1,hotspot_name:'Park'}])).toThrow(/Duplicate hotspot ID/);
  });
  it('preserves missing costs as empty and rejects invalid numbers', () => {
    expect(hotspotBasicInfoMatrix([{id:3,hotspot_name:'A'}])[1][3]).toBe('');
    expect(() => hotspotBasicInfoMatrix([{id:3,hotspot_name:'A',hotspot_adult_entry_cost:Infinity}])).toThrow(/Invalid adult cost/);
  });
  it('loads only saved detail payloads, preserves filtered order and limits concurrency', async () => {
    const rows=Array.from({length:14},(_,i)=>({id:String(i+1),name:'Park '+(i+1)}));
    let inflight=0, peak=0;
    const data=await collectHotspotBasicInfo(rows, async id=>{
      inflight++;peak=Math.max(peak,inflight);
      await Promise.resolve();
      inflight--;
      return {payload:{id:Number(id), hotspot_name:'Park '+id}};
    },undefined,3);
    expect(data.map(d=>d.id)).toEqual(rows.map(r=>Number(r.id)));
    expect(peak).toBeLessThanOrEqual(3);
  });
  it('rejects missing or mismatched saved records instead of downloading partial data', async () => {
    await expect(collectHotspotBasicInfo([{id:'1',name:'A'}],async()=>({payload:{id:2,hotspot_name:'B'}}))).rejects.toThrow(/did not match/);
    await expect(collectHotspotBasicInfo([{id:'1',name:'A'}],async()=>{throw Error('403 Forbidden');})).rejects.toThrow('403 Forbidden');
  });
});
