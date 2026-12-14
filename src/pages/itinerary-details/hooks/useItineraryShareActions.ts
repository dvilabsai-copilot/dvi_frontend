import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { buildDirectPdfUrl, isExpectedPdfStatus } from "../../itinerary-pdf/pdfDownloadBridge";
import { toast } from "sonner";
import { ItineraryService } from "@/services/itinerary";

export function useItineraryShareActions(
  setShareModal: Dispatch<SetStateAction<boolean>>,
  itineraryPlanId: number,
  groupType: number,
) {
  const createPublicShareUrl = useCallback(async () => {
    if (!itineraryPlanId || !groupType) {
      throw new Error("Missing itinerary plan or group type");
    }

    const response = (await ItineraryService.createPublicLink(
      itineraryPlanId,
      groupType,
    )) as {
      url?: string;
      expiresAt?: string;
    };

    const url = String(response?.url || "").trim();

    if (!url) {
      throw new Error("Public itinerary URL was not returned");
    }

    return url;
  }, [itineraryPlanId, groupType]);

  const handleCopyLink = useCallback(async () => {
  try {
    const publicUrl =
      await createPublicShareUrl();

    const url =
      new URL(
        publicUrl,
        window.location.origin,
      );

    url.searchParams.set(
      "customer",
      "1",
    );

    await navigator.clipboard.writeText(
      url.toString(),
    );

    toast.success(
      "Link copied to clipboard!",
    );
  } catch (error) {
    console.error(
      "Failed to create public itinerary link",
      error,
    );

    toast.error(
      "Failed to create itinerary link",
    );
  }
}, [createPublicShareUrl]);

const downloadInFlightRef = useRef(false);

const handleDownloadPdf = useCallback(
  async (selectedGroups?: number[]) => {
    if (downloadInFlightRef.current) return;
    const groups = Array.from(new Set(selectedGroups ?? []))
      .filter((group) => Number.isInteger(group) && group >= 1 && group <= 4);
    if (selectedGroups !== undefined && !groups.length) {
      toast.error('Please select at least one recommendation.');
      return;
    }
    downloadInFlightRef.current = true;
    try {
      const publicUrl = await createPublicShareUrl();
      const requestId = window.crypto?.randomUUID?.() ??
        'pdf-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      const url = buildDirectPdfUrl(publicUrl, window.location.origin, requestId, groups);
      await new Promise<void>((resolve, reject) => {
        const frame = document.createElement('iframe');
        frame.dataset.dviItineraryPdfDownload = 'true';
        frame.title = 'Preparing itinerary PDF';
        frame.style.cssText =
          'position:fixed;left:-10000px;top:0;width:1100px;height:800px;border:0;opacity:0;pointer-events:none;';
        let completed = false;
        let timeout = 0;
        const cleanup = () => {
          window.removeEventListener('message', onMessage);
          window.clearTimeout(timeout);
          frame.remove();
        };
        const finish = (error?: Error) => {
          if (completed) return;
          completed = true;
          cleanup();
          if (error) reject(error);
          else resolve();
        };
        const onMessage = (event: MessageEvent) => {
          if (!isExpectedPdfStatus(event, window.location.origin, frame.contentWindow, requestId)) return;
          if (event.data.status === 'success') finish();
          else finish(new Error(event.data.message || 'The itinerary PDF could not be downloaded.'));
        };
        window.addEventListener('message', onMessage);
        frame.onerror = () => finish(new Error('The public itinerary could not be loaded.'));
        timeout = window.setTimeout(() => finish(new Error('PDF export did not respond. Please retry.')), 180000);
        document.body.appendChild(frame);
        frame.src = url;
      });
      toast.success('Itinerary PDF download started.');
    } catch (error) {
      console.error('Failed to download itinerary PDF', error);
      toast.error(error instanceof Error ? error.message : 'Unable to download itinerary PDF.');
    } finally {
      downloadInFlightRef.current = false;
    }
  },
  [createPublicShareUrl],
);

  const handleShareEmail = useCallback(
    () => setShareModal(true),
    [setShareModal],
  );

 return {
  handleCopyLink,
  handleDownloadPdf,
  handleShareEmail,
};
}