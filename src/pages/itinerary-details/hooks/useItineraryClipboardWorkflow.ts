import { useCallback } from "react";
import { toast } from "sonner";
import type { ItineraryClipboardMode } from "@/services/itinerary";
import type { ClipboardIncludeSections } from "./useMediaShareState";
import type {
  ItineraryDetailsResponse,
  ItineraryHotelDetailsResponse,
} from "../itinerary-details.types";
import { useClipboardContentBuilder } from "./useClipboardContentBuilder";
import { useHotelClipboardAction } from "./useHotelClipboardAction";
import { useItineraryClipboardSelectionWorkflow } from "./useItineraryClipboardSelectionWorkflow";
import { useVehicleOnlyClipboardAction } from "./useVehicleOnlyClipboardAction";
import {
  buildHighlightsHotspotDetailsHtml,
  replaceHighlightsHotspotDetailsHtml,
} from "../utils/highlightsHotspotHtml.utils";
import { copyHtmlToClipboard } from "../utils/copyHtmlToClipboard.utils";
import { htmlToPlainText } from "../utils/htmlToPlainText.utils";
import { mergeClipboardWithB2BRecommendedPackages } from "../utils/clipboardHtmlMerge.utils";

type ClipboardWorkflowOptions = {
  quoteId?: string;
  itineraryPreference: number;
  itinerary: ItineraryDetailsResponse | null;
  hotelDetails: ItineraryHotelDetailsResponse | null;

  isAgentLogin: boolean;
  activeHotelGroupType: number | null;
  selectedHotelTotal: number;
  setActiveHotelGroupType: (value: number) => void;
  setClipboardRatesVisible: (value: boolean) => void;

  clipboardModal: boolean;
  clipboardType: ItineraryClipboardMode;
  setClipboardType: (
    mode: ItineraryClipboardMode,
  ) => void;

  paraRecommendations: Array<{
    label: string;
    groupType: number;
    hotels: ItineraryHotelDetailsResponse["hotels"];
  }>;

  selectedHotels: Record<string, boolean>;

  setSelectedHotels: (
    value: Record<string, boolean>,
  ) => void;

  setClipboardModal: (open: boolean) => void;

  shouldShowHotels: boolean;
  shouldShowVehicles: boolean;

  computedVehicleAmount: number;
  computedVehicleQty: number;

  selectedClipboardLegs: Record<
    string,
    boolean
  >;

  selectedClipboardHotelOptions: Record<
    string,
    number[]
  >;

clipboardIncludeSections: ClipboardIncludeSections;
currentOverallTripCost?: number;

liveGuideCost?: number;
liveActivityCost?: number;
};
/** Owns selection, rendering, and copy actions for itinerary clipboard variants. */
export function useItineraryClipboardWorkflow({
  quoteId,
  itineraryPreference,
  itinerary,
  hotelDetails,
  isAgentLogin,
  activeHotelGroupType,
  selectedHotelTotal,
  setActiveHotelGroupType,
  setClipboardRatesVisible,

  clipboardModal,
  clipboardType,
  setClipboardType,
  paraRecommendations,
  selectedHotels,
  setSelectedHotels,
  setClipboardModal,
  shouldShowHotels,
  shouldShowVehicles,
  computedVehicleAmount,
  computedVehicleQty,
  selectedClipboardLegs,
selectedClipboardHotelOptions,
clipboardIncludeSections,
currentOverallTripCost,
liveGuideCost,
liveActivityCost,
}: ClipboardWorkflowOptions) {
  const { buildDefaultClipboardSelection } =
    useItineraryClipboardSelectionWorkflow({
      hotelDetails,
      activeHotelGroupType,
      setActiveHotelGroupType,
      setClipboardRatesVisible,
      clipboardModal,
      paraRecommendations,
      selectedHotels,
      setSelectedHotels,
    });

const {
  getSelectedClipboardGroups,
  buildClipboardHtml,
} = useClipboardContentBuilder({
  hotelDetails,
  itinerary,
  paraRecommendations,
  selectedHotels,
  shouldShowHotels,
  shouldShowVehicles,
  computedVehicleAmount,
  computedVehicleQty,
  isAgentLogin,
  activeHotelGroupType,
  selectedHotelTotal,
  currentOverallTripCost,
  liveGuideCost,
  liveActivityCost,
});



  const buildHighlightsHotspotDetailsHtmlForClipboard =
    useCallback(
      () =>
        buildHighlightsHotspotDetailsHtml(
          itinerary?.days,
        ),
      [itinerary?.days],
    );

const handleVehicleOnlyClipboardCopyRefactored =
  useVehicleOnlyClipboardAction({
    quoteId: quoteId || null,
    itineraryPreference,
    itinerary,
    currentOverallTripCost,
    liveGuideCost,
    liveActivityCost,
    replaceHighlightsHotspotDetailsHtml,
    buildHighlightsHotspotDetailsHtml:
      buildHighlightsHotspotDetailsHtmlForClipboard,
    htmlToPlainText,
    copyHtmlToClipboard: async (
      html,
      plainText,
    ) => {
      await copyHtmlToClipboard(
        html,
        plainText,
      );
    },
  });
const handleCopyClipboard =
  useHotelClipboardAction({
    selectedHotels,
    clipboardType,
    hotelDetails,
    itinerary,
    getSelectedClipboardGroups,
    buildClipboardHtml,
    mergeClipboardWithB2BRecommendedPackages,
    replaceHighlightsHotspotDetailsHtml,
    buildHighlightsHotspotDetailsHtml:
      buildHighlightsHotspotDetailsHtmlForClipboard,
    copyHtmlToClipboard,
    htmlToPlainText,
    setClipboardModal,
    setSelectedHotels,
    selectedClipboardLegs,
    selectedClipboardHotelOptions,
    clipboardIncludeSections,
  });
const handlePreviewClipboard =
  useCallback(
    () =>
      handleCopyClipboard({
        previewOnly: true,
      }),
    [handleCopyClipboard],
  );
  const handleClipboardMode = useCallback(
    (mode: ItineraryClipboardMode) => {
      if (itineraryPreference === 2) {
        void handleVehicleOnlyClipboardCopyRefactored(
          mode,
        );
        return;
      }

      if (itineraryPreference === 1) {
        const groupType = Number(activeHotelGroupType ?? itinerary?.selectedHotelGroupType ?? hotelDetails?.hotelTabs?.[0]?.groupType ?? 1);
        const group = paraRecommendations.find((item) => Number(item.groupType) === groupType);
        if (!group) {
          toast.error("Selected hotel details are not available. Please refresh and try again.");
          return;
        }
        setClipboardType(mode);
        setClipboardModal(false);
        void handleCopyClipboard({ mode, hotelOnlyGroup: group });
        return;
      }

      setClipboardType(mode);

      setSelectedHotels(
        buildDefaultClipboardSelection(),
      );

      setClipboardModal(true);
    },
    [
      activeHotelGroupType,
      itinerary,
      hotelDetails,
      paraRecommendations,
      handleCopyClipboard,
      buildDefaultClipboardSelection,
      handleVehicleOnlyClipboardCopyRefactored,
      itineraryPreference,
      setClipboardModal,
      setClipboardType,
      setSelectedHotels,
    ],
  );

return {
  buildDefaultClipboardSelection,
  handleVehicleOnlyClipboardCopyRefactored,
  handleCopyClipboard,
  handlePreviewClipboard,
  handleClipboardMode,
};
}
