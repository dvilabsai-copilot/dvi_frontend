import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { ItineraryService, type LearnComparison, type LearnMapContext } from "@/services/itinerary";

type SourcePreviewControllerOptions = {
  activeRouteQuoteId: string | null | undefined;
  quoteId: string | null | undefined;
  itineraryQuoteId: string | null | undefined;
  setOpen: Dispatch<SetStateAction<boolean>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setMarkdown: Dispatch<SetStateAction<string>>;
  setComparison: Dispatch<SetStateAction<LearnComparison | undefined>>;
  setMap: Dispatch<SetStateAction<LearnMapContext | undefined>>;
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
  setMap,
  setHeading,
}: SourcePreviewControllerOptions) => {
  const generation = useRef(0);
  return useCallback(async (dayNo: number) => {
    const currentQuoteId = String(activeRouteQuoteId || quoteId || itineraryQuoteId || "").trim();
    if (!currentQuoteId) {
      toast.error("Quote ID is not available for learn preview.");
      return;
    }
    const request = ++generation.current;
    setOpen(true);
    setLoading(true);
    setError(null);
    setMarkdown("");
    setComparison(undefined);
    setMap(undefined);
    setHeading("");
    try {
      const result = await ItineraryService.getHotspotScenarioMarkdown(currentQuoteId, dayNo);
      if (request !== generation.current) return;
      setMarkdown(String(result.markdown || ""));
      setComparison(result.comparison);
      setMap({ quoteId: currentQuoteId, day: dayNo, versions: result.mapVersions ?? [],
        ...(window.location.hostname === "staging.dvi.travel" && result.selection && { selection: result.selection }) });
      setHeading(String(result.heading || `${currentQuoteId} Day ${dayNo}`));
    } catch (error) {
      if (request !== generation.current) return;
      const reason = error && typeof error === "object" && "message" in error && error.message;
      setError(String(reason || "Failed to load learn preview."));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [activeRouteQuoteId, itineraryQuoteId, quoteId, setError, setHeading, setLoading, setMarkdown, setComparison, setMap, setOpen]);
};
