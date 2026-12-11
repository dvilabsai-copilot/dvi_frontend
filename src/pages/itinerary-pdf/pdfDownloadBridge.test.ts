import { describe, expect, it } from 'vitest';
import { buildDirectPdfUrl, isExpectedPdfStatus, PDF_DOWNLOAD_STATUS_TYPE } from './pdfDownloadBridge';

describe('One-click itinerary PDF download handshake', () => {
  it('uses the local current origin even if the link points to another frontend host', () => {
    const url = new URL(buildDirectPdfUrl(
      'https://staging.dvi.travel/view-itinerary/token_123?customer=1',
      'http://127.0.0.1:8081', 'request1234', [3, 1],
    ));
    expect(url.origin).toBe('http://127.0.0.1:8081');
    expect(url.pathname).toBe('/view-itinerary/token_123');
    expect(url.searchParams.get('download')).toBe('1');
    expect(url.searchParams.get('recommendations')).toBe('3,1');
    expect(url.searchParams.get('pdfRequestId')).toBe('request1234');
    expect(url.searchParams.has('customer')).toBe(false);
  });
  it('rejects unrelated destinations and keeps the default recommendation selection', () => {
    expect(() => buildDirectPdfUrl('https://example.org/other-path', 'http://localhost:8081', 'request1234')).toThrow();
    const url = new URL(buildDirectPdfUrl('/view-itinerary/token_456', 'http://localhost:8081', 'request5678'));
    expect(url.searchParams.has('recommendations')).toBe(false);
  });
  it('ignores unrelated frames, origins and stale request IDs', () => {
    const frame = {} as MessageEventSource;
    const valid = { origin: 'http://localhost:8081', source: frame, data: {
      type: PDF_DOWNLOAD_STATUS_TYPE, requestId: 'request1234', status: 'error', message: 'Image failed',
    } };
    expect(isExpectedPdfStatus(valid, valid.origin, frame, 'request1234')).toBe(true);
    expect(isExpectedPdfStatus({ ...valid, origin: 'https://other.site' }, valid.origin, frame, 'request1234')).toBe(false);
    expect(isExpectedPdfStatus({ ...valid, source: {} as MessageEventSource }, valid.origin, frame, 'request1234')).toBe(false);
    expect(isExpectedPdfStatus(valid, valid.origin, frame, 'old_request')).toBe(false);
  });
});
