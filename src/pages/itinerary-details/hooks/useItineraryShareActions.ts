import { useCallback, type Dispatch, type SetStateAction } from "react";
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

const handleDownloadPdf = useCallback(
  async (selectedGroups?: number[]) => {
    const groups = Array.from(new Set(selectedGroups ?? []))
      .filter((group) => Number.isInteger(group) && group >= 1 && group <= 4);
    if (selectedGroups !== undefined && !groups.length) {
      toast.error("Please select at least one recommendation.");
      return;
    }

    try {
      const publicUrl = await createPublicShareUrl();
      const url = new URL(publicUrl, window.location.origin);
      url.searchParams.set("download", "1");
      if (groups.length) url.searchParams.set("recommendations", groups.join(","));
      else url.searchParams.delete("recommendations");

      // Keep the itinerary page visible while its same-origin page saves the PDF.
      document.querySelector('iframe[data-dvi-itinerary-pdf-download="true"]')?.remove();
      const frame = document.createElement("iframe");
      frame.dataset.dviItineraryPdfDownload = "true";
      frame.title = "Preparing itinerary PDF";
      frame.style.cssText =
        "position:fixed;left:-10000px;top:0;width:1100px;height:800px;border:0;opacity:0;pointer-events:none;";
      frame.src = url.toString();
      document.body.appendChild(frame);
      window.setTimeout(() => frame.remove(), 180000);
    } catch (error) {
      console.error("Failed to prepare itinerary PDF", error);
      toast.error("Failed to prepare itinerary PDF");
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