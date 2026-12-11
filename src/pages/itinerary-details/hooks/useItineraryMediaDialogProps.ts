import type { ComponentProps } from "react";
import { ItineraryMediaDialogs } from "../components/ItineraryMediaDialogs";
import type { useMediaShareState } from "./useMediaShareState";

type MediaProps = ComponentProps<typeof ItineraryMediaDialogs>;

type MediaDialogOptions = {
  mediaShareState: ReturnType<typeof useMediaShareState>;
  itineraryPreference: MediaProps["clipboard"]["preference"];
  paraRecommendations: MediaProps["clipboard"]["recommendations"];
  clipboardLegs: MediaProps["clipboardLegSelection"]["legs"];
  hotelTabs: MediaProps["clipboardLegSelection"]["hotelTabs"];
  hotelSelectionState: MediaProps["clipboardLegSelection"]["hotelSelectionState"];

  onClipboardLegPreview: MediaProps["clipboardLegSelection"]["onPreview"];
  onClipboardLegContinue: MediaProps["clipboardLegSelection"]["onContinue"];
  selectedHotels: MediaProps["clipboard"]["selectedHotels"];
  setSelectedHotels: MediaProps["clipboard"]["onSelectionChange"];
  handleCopyClipboard: MediaProps["clipboard"]["onCopy"];
  sourcePreviewOpen: MediaProps["source"]["open"];
  setSourcePreviewOpen: MediaProps["source"]["setOpen"];
  sourcePreviewHeading: MediaProps["source"]["heading"];
  sourcePreviewLoading: MediaProps["source"]["loading"];
  sourcePreviewError: MediaProps["source"]["error"];
  sourcePreviewMarkdown: MediaProps["source"]["markdown"];
  sourceMap: MediaProps["source"]["map"];
  sourcePreviewComparison: MediaProps["source"]["comparison"];
  quoteId: string;
  allHotspotsPreviewModal: Omit<MediaProps["allHotspotsPreview"], "onOpenChange" | "formatTime" | "formatDuration">;
  onOpenAllHotspotsPreview: MediaProps["allHotspotsPreview"]["onOpenChange"];
  formatTime: MediaProps["allHotspotsPreview"]["formatTime"];
  formatDuration: MediaProps["allHotspotsPreview"]["formatDuration"];
};

export function useItineraryMediaDialogProps(options: MediaDialogOptions): MediaProps {
 const {
  mediaShareState,
  itineraryPreference,
  paraRecommendations,
  clipboardLegs,
  hotelTabs,
hotelSelectionState,
onClipboardLegPreview,
onClipboardLegContinue,
selectedHotels,
  setSelectedHotels,
  handleCopyClipboard,
  sourcePreviewOpen,
  setSourcePreviewOpen,
  sourcePreviewHeading,
  sourcePreviewLoading,
  sourcePreviewError,
  sourcePreviewMarkdown,
  sourcePreviewComparison,
  sourceMap,
  quoteId,
  allHotspotsPreviewModal,
  onOpenAllHotspotsPreview,
  formatTime,
  formatDuration,
} = options;
const {
  galleryModal,
  setGalleryModal,
  galleryActiveIdx,
  setGalleryActiveIdx,
  videoModal,
  setVideoModal,
  clipboardModal,
  clipboardType,
  setClipboardModal,
  clipboardLegModal,
  setClipboardLegModal,
  selectedClipboardLegs,
  setSelectedClipboardLegs,
  selectedClipboardHotelOptions,
  setSelectedClipboardHotelOptions,

  clipboardIncludeSections,
  setClipboardIncludeSections,

  shareModal,
  setShareModal,
} = mediaShareState;

  return {
    gallery: { state: galleryModal, setState: setGalleryModal, activeIndex: galleryActiveIdx, setActiveIndex: setGalleryActiveIdx },
    video: { state: videoModal, setState: setVideoModal },
   clipboard: {
  open: clipboardModal,
  preference: itineraryPreference,
  clipboardType,
  recommendations: paraRecommendations,
  selectedHotels,
  onOpenChange: setClipboardModal,
  onSelectionChange: setSelectedHotels,
  onCopy: handleCopyClipboard,
},

clipboardLegSelection: {
  open: clipboardLegModal,
  legs: clipboardLegs,
  selectedLegs: selectedClipboardLegs,
  hotelTabs,
  hotelSelectionState,

  selectedHotelOptions: selectedClipboardHotelOptions,
  onHotelOptionSelectionChange: setSelectedClipboardHotelOptions,

  includeSections: clipboardIncludeSections,
  onIncludeSectionsChange: setClipboardIncludeSections,

onOpenChange: setClipboardLegModal,
onSelectionChange: setSelectedClipboardLegs,

onPreview: onClipboardLegPreview,
onContinue: onClipboardLegContinue,
},

source: { map: sourceMap, open: sourcePreviewOpen, setOpen: setSourcePreviewOpen, heading: sourcePreviewHeading, loading: sourcePreviewLoading, error: sourcePreviewError, markdown: sourcePreviewMarkdown, comparison: sourcePreviewComparison },
    shareEmail: { open: shareModal, setOpen: setShareModal, quoteId },
    allHotspotsPreview: { ...allHotspotsPreviewModal, onOpenChange: onOpenAllHotspotsPreview, formatTime, formatDuration },
  };
}
