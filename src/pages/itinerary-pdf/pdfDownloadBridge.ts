/** Same-origin download signalling between Share and the public itinerary page. */
export const PDF_DOWNLOAD_STATUS_TYPE = 'dvi:itinerary-pdf-download-status';

export type PdfDownloadStatus = {
  type: typeof PDF_DOWNLOAD_STATUS_TYPE;
  requestId: string;
  status: 'success' | 'error';
  message?: string;
};

export function buildDirectPdfUrl(
  publicUrl: string,
  currentOrigin: string,
  requestId: string,
  selectedGroups: readonly number[] = [],
): string {
  const source = new URL(publicUrl, currentOrigin);
  if (!/^\/view-itinerary\/[^/?#]+\/?$/.test(source.pathname)) {
    throw new Error('Unexpected public itinerary URL. The PDF was not opened.');
  }
  if (!requestId || !/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) {
    throw new Error('Invalid PDF download request.');
  }
  const url = new URL(source.pathname + source.search, currentOrigin);
  url.searchParams.delete('customer');
  url.searchParams.set('download', '1');
  url.searchParams.set('pdfRequestId', requestId);
  if (selectedGroups.length) {
    url.searchParams.set('recommendations', selectedGroups.join(','));
  } else {
    url.searchParams.delete('recommendations');
  }
  return url.href;
}

export function isExpectedPdfStatus(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  currentOrigin: string,
  iframeWindow: MessageEventSource | null,
  requestId: string,
): event is MessageEvent<PdfDownloadStatus> {
  if (event.origin !== currentOrigin || event.source !== iframeWindow) return false;
  const data: unknown = event.data;
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<PdfDownloadStatus>;
  return candidate.type === PDF_DOWNLOAD_STATUS_TYPE &&
    candidate.requestId === requestId &&
    (candidate.status === 'success' || candidate.status === 'error') &&
    (candidate.message === undefined || typeof candidate.message === 'string');
}

/** Called by the child only after its PDF save resolves or an error is caught. */
export function notifyPdfDownloadParent(status: 'success' | 'error', message?: string): void {
  const requestId = new URLSearchParams(window.location.search).get('pdfRequestId');
  if (!requestId || window.parent === window) return;
  const payload: PdfDownloadStatus = {
    type: PDF_DOWNLOAD_STATUS_TYPE,
    requestId,
    status,
    ...(message ? { message } : {}),
  };
  window.parent.postMessage(payload, window.location.origin);
}
