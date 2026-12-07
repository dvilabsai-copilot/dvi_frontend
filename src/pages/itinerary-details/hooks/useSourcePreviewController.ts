import { useCallback, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ItineraryService, type LearnComparison } from "@/services/itinerary";

type SourcePreviewControllerOptions = {
  activeRouteQuoteId: string | null | undefined;
  quoteId: string | null | undefined;
  itineraryQuoteId: string | null | undefined;
  setOpen: Dispatch<SetStateAction<boolean>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setMarkdown: Dispatch<SetStateAction<string>>;
  setComparison: Dispatch<SetStateAction<LearnComparison | undefined>>;
  setHeading: Dispatch<SetStateAction<string>>;
};

/** Owns source-markdown preview loading and its modal state transitions. */
export const useSourcePreviewController = ({
  activeRouteQuoteId,
  quoteId,
  itineraryQuoteId,
  setOpen,
  setLoading,
  setError,
  setMarkdown,
  setComparison,
  setHeading,
}: SourcePreviewControllerOptions) => useCallback(async (dayNo: number) => {
  const currentQuoteId = String(activeRouteQuoteId || quoteId || itineraryQuoteId || "").trim();
 if (!currentQuoteId) {
  toast.error("Quote ID is not available for learn preview.");
  return;
}

  setOpen(true);
  setLoading(true);
  setError(null);
  setMarkdown("");
  setComparison(undefined);
  setHeading("");

  try {
    const result = await ItineraryService.getHotspotScenarioMarkdown(currentQuoteId, dayNo);
    setMarkdown(String(result.markdown || ""));
    setComparison(result.comparison);
    setHeading(String(result.heading || `${currentQuoteId} Day ${dayNo}`));
} catch (error) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String(
          (error as { message?: unknown }).message ||
            "Failed to load learn preview."
        )
      : "Failed to load learn preview.";

  setError(message);
}finally {
    setLoading(false);
  }
}, [activeRouteQuoteId, itineraryQuoteId, quoteId, setError, setHeading, setLoading, setMarkdown, setComparison, setOpen]);
