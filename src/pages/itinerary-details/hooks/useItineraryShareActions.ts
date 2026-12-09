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
    const groups = Array.from(
      new Set(selectedGroups ?? []),
    ).filter(
      (group) =>
        Number.isInteger(group) &&
        group >= 1 &&
        group <= 4,
    );

    if (selectedGroups !== undefined && !groups.length) {
      toast.error(
        "Please select at least one recommendation.",
      );
      return;
    }

    const preview = window.open("", "_blank");

    if (!preview) {
      toast.error("Please allow popups to download PDF.");
      return;
    }

    preview.opener = null;
    preview.document.body.textContent =
      "Preparing your itinerary PDF...";

    try {
      const publicUrl = await createPublicShareUrl();

      const url = new URL(
        publicUrl,
        window.location.origin,
      );

      url.searchParams.set("download", "1");

      if (groups.length) {
        url.searchParams.set(
          "recommendations",
          groups.join(","),
        );
      } else {
        url.searchParams.delete("recommendations");
      }

      if (!preview.closed) {
        preview.location.replace(url.toString());
      }
    } catch (error) {
      preview.close();

      console.error(
        "Failed to prepare itinerary PDF",
        error,
      );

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