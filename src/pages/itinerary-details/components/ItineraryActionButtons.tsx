import React, { useState } from "react";
import { BriefcaseBusiness, CreditCard, FileText, Loader2, Plus, Receipt, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useRef } from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

export type ClipboardMode = "recommended" | "highlights" | "para";

type ItineraryActionButtonsProps = {
  offlineBookingSlotRef?: React.RefCallback<HTMLSpanElement>;
  isConfirmedPresentation: boolean;
  onCopyClipboard: (mode: ClipboardMode) => void;
  onDownloadPluckCard: () => void | Promise<void>;
  onOpenVoucher: () => void;
  onOpenIncidentalExpenses: () => void;
  modifyItineraryHref: string;
continueItineraryHref: string;
onDownloadInvoice: (kind: "tax" | "proforma") => void | Promise<void>;
  readOnly: boolean;
  isConfirmedItinerary: boolean;
  onExtendTrip: () => void;
  onConfirmQuotation: () => void;
  isOpeningConfirmQuotation: boolean;
  canConfirmQuotation: boolean;
  isExpiredItinerary: boolean;
  itineraryDateRange?: string;
onCopyLink: () => void;
onDownloadPdf: (
  selectedGroups?: number[],
) => void | Promise<void>;

itineraryPreference: number;

pdfRecommendations: Array<{
  groupType: number;
  label?: string;
}>;
onShareEmail: () => void;
onBackToTop: () => void;
};

/** Keeps action menus and presentation-only controls out of the page controller. */
export const ItineraryActionButtons: React.FC<ItineraryActionButtonsProps> = ({
  offlineBookingSlotRef,
  isConfirmedPresentation,
  onCopyClipboard,
  onDownloadPluckCard,
  onOpenVoucher,
 onOpenIncidentalExpenses,
modifyItineraryHref,
continueItineraryHref,
onDownloadInvoice,
  readOnly,
  isConfirmedItinerary,
  onExtendTrip,
  onConfirmQuotation,
  isOpeningConfirmQuotation,
  canConfirmQuotation,
  isExpiredItinerary,
  itineraryDateRange,
onCopyLink,
onDownloadPdf,
onShareEmail,
onBackToTop,
itineraryPreference,
pdfRecommendations,
}) => {
  const [expiredAlertOpen, setExpiredAlertOpen] = useState(false);
  const [pdfSelectionOpen, setPdfSelectionOpen] =
  useState(false);

const [selectedPdfGroups, setSelectedPdfGroups] =
  useState<number[]>([]);

const [pdfPreparing, setPdfPreparing] =
  useState(false);

const pdfBusyRef = useRef(false);

const availablePdfGroups = Array.from(
  new Set(
    pdfRecommendations
      .map((item) => Number(item.groupType))
      .filter(
        (group) =>
          Number.isInteger(group) &&
          group >= 1 &&
          group <= 4,
      ),
  ),
);

const handleDirectPdfDownload = async () => {
  if (pdfBusyRef.current) return;
  pdfBusyRef.current = true;
  setPdfPreparing(true);
  try {
    await onDownloadPdf();
  } finally {
    pdfBusyRef.current = false;
    setPdfPreparing(false);
  }
};

const handleOpenPdfSelection = async () => {
  if (pdfBusyRef.current) return;

  // Transportation Only does not require hotel selection.
  if (Number(itineraryPreference) === 2) {
    pdfBusyRef.current = true;
    setPdfPreparing(true);

    try {
      await onDownloadPdf();
    } finally {
      pdfBusyRef.current = false;
      setPdfPreparing(false);
    }

    return;
  }

  setSelectedPdfGroups([...availablePdfGroups]);
  setPdfSelectionOpen(true);
};

const togglePdfRecommendation = (group: number) => {
  setSelectedPdfGroups((previous) =>
    previous.includes(group)
      ? previous.filter((item) => item !== group)
      : [...previous, group].sort((a, b) => a - b),
  );
};

const handleSelectedPdfDownload = async () => {
  if (pdfBusyRef.current) return;

  const validGroups = selectedPdfGroups.filter(
    (group) => availablePdfGroups.includes(group),
  );

  if (!validGroups.length) return;

  pdfBusyRef.current = true;
  setPdfPreparing(true);

  try {
    await onDownloadPdf(validGroups);
    setPdfSelectionOpen(false);
  } finally {
    pdfBusyRef.current = false;
    setPdfPreparing(false);
  }
};

  return <>
    {!isConfirmedPresentation && (
      <div className="flex flex-wrap justify-center gap-3">
         <div className="group relative">
          <Button className="bg-[#8b43d1] hover:bg-[#7c37c1] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8b43d1]">
            Clipboard ▼
          </Button>

          <div className="invisible absolute bottom-full left-0 z-[100] mb-2 w-60 max-w-[90vw] overflow-hidden rounded-lg border border-gray-200 bg-white opacity-0 shadow-lg transition-all duration-200 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
            {(["recommended", "highlights", "para"] as ClipboardMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`w-full whitespace-nowrap px-4 py-3 text-left text-[#4a4260] hover:bg-[#f8f5fc] ${
                  mode !== "recommended" ? "border-t border-gray-100" : ""
                }`}
                onClick={() => onCopyClipboard(mode)}
              >
                {mode === "recommended"
                  ? "Copy Recommended"
                  : mode === "highlights"
                    ? "Copy to Highlights"
                    : "Copy to Para"}
              </button>
            ))}
          </div>
        </div>

        {isConfirmedPresentation ? (
          <>
            <Button variant="outline" className="border-[#d546ab] text-[#d546ab] hover:bg-[#fdf6ff]" onClick={() => void onDownloadPluckCard()}>
              <CreditCard className="mr-2 h-4 w-4" /> Download Pluck Card
            </Button>
            <Button variant="outline" className="border-[#28a745] text-[#28a745] hover:bg-[#28a745] hover:text-white" onClick={onOpenVoucher}>
              <FileText className="mr-2 h-4 w-4" /> Voucher Details
            </Button>
            <Button variant="outline" className="border-[#fd7e14] text-[#fd7e14] hover:bg-[#fd7e14] hover:text-white" onClick={onOpenIncidentalExpenses}>
              <Plus className="mr-2 h-4 w-4" /> Add Incidental Expenses
            </Button>
            <Link to={modifyItineraryHref}>
              <Button variant="outline" className="border-[#dc3545] text-[#dc3545] hover:bg-[#dc3545] hover:text-white">
                <Trash2 className="mr-2 h-4 w-4" /> Extend Trip
              </Button>
            </Link>
            <Button variant="outline" className="border-[#17a2b8] text-[#17a2b8] hover:bg-[#17a2b8] hover:text-white" onClick={() => void onDownloadInvoice("tax")}>
              <Receipt className="mr-2 h-4 w-4" /> Invoice Tax
            </Button>
            <Button variant="outline" className="border-[#fd7e14] text-[#fd7e14] hover:bg-[#fd7e14] hover:text-white" onClick={() => void onDownloadInvoice("proforma")}>
              <FileText className="mr-2 h-4 w-4" /> Invoice Proforma
            </Button>
          </>
        ) : (
          <>
            <Link to={continueItineraryHref}>
  <Button className="bg-[#28a745] hover:bg-[#218838]">
    Continue Planning
  </Button>
</Link>
            {offlineBookingSlotRef && !readOnly && !isConfirmedItinerary && !isExpiredItinerary && (
              <span ref={offlineBookingSlotRef} className="contents" />
            )}
            {(readOnly || isConfirmedItinerary) && <Button variant="outline" className="border-[#dc3545] text-[#dc3545] hover:bg-[#dc3545] hover:text-white" onClick={onExtendTrip}><Trash2 className="mr-2 h-4 w-4" /> Extend Trip</Button>}
            <Button
              className="bg-[#d546ab] hover:bg-[#c03d9f]"
              onClick={() => {
                if (isExpiredItinerary) {
                  setExpiredAlertOpen(true);
                  return;
                }
                onConfirmQuotation();
              }}
              disabled={isOpeningConfirmQuotation || (!canConfirmQuotation && !isExpiredItinerary)}
              title={isExpiredItinerary ? "This itinerary has expired and cannot be confirmed." : !canConfirmQuotation ? "Select a vehicle with valid rates before confirming." : undefined}
            >
              {isOpeningConfirmQuotation ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Preparing Package...</> : <><BriefcaseBusiness className="mr-2 h-4 w-4" />Book Total Package</>}
            </Button>
          </>
        )}

      <div className="group relative">
  <Button className="bg-[#17a2b8] hover:bg-[#138496] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#17a2b8]">
    Share ▼
  </Button>

  <div className="invisible absolute bottom-full right-0 z-50 mb-2 w-56 max-w-[80vw] rounded-lg border border-gray-200 bg-white opacity-0 shadow-lg transition-all duration-200 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">

    <button
      type="button"
      className="w-full rounded-t-lg px-4 py-2 text-left text-[#4a4260] hover:bg-[#f8f5fc]"
      onClick={onCopyLink}
    >
      🔗 Copy Link
    </button>

   <button
  type="button"
  className="w-full px-4 py-2 text-left text-[#4a4260] hover:bg-[#f8f5fc] disabled:opacity-50"
  disabled={pdfPreparing}
  onClick={() => void handleDirectPdfDownload()}
>
  📄 Download PDF
</button>

{Number(itineraryPreference) !== 2 && availablePdfGroups.length > 0 && (
  <button
    type="button"
    className="w-full px-4 py-2 text-left text-[#4a4260] hover:bg-[#f8f5fc] disabled:opacity-50"
    disabled={pdfPreparing}
    onClick={() => void handleOpenPdfSelection()}
  >
    Choose Recommendations
  </button>
)}

    <button
      type="button"
      className="w-full rounded-b-lg px-4 py-2 text-left text-[#4a4260] hover:bg-[#f8f5fc]"
      onClick={onShareEmail}
    >
      ✉️ Share via Email
    </button>

  </div>
</div>
      </div>
    )}
    <div className="buy-now">
      <button id="scrollToTopButton" type="button" aria-label="Back to top" title="Back to top" onClick={onBackToTop} className="fixed bottom-12 right-3 z-[1080] inline-flex h-10 w-10 items-center justify-center rounded-md bg-[#7367f0] text-white shadow-[0_1px_20px_1px_#ea5455] transition-shadow hover:shadow-none">
        ↑
      </button>
    </div>
    <Dialog
  open={pdfSelectionOpen}
  onOpenChange={(open) => {
    if (!pdfBusyRef.current) {
      setPdfSelectionOpen(open);
    }
  }}
>
  <DialogContent className="sm:max-w-xl">

    <DialogHeader>
      <DialogTitle className="text-lg font-semibold">
        Download Recommended Itinerary
      </DialogTitle>

      <DialogDescription>
        Select the recommended hotel options to
        include in your PDF.
      </DialogDescription>
    </DialogHeader>

    {availablePdfGroups.length === 0 ? (
      <p className="py-6 text-center text-sm text-gray-500">
        No hotel recommendations available.
      </p>
    ) : (
      <>
        <div className="flex items-center justify-between border-b pb-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#5f259f]"
              checked={availablePdfGroups.every(
                (group) =>
                  selectedPdfGroups.includes(group),
              )}
              disabled={pdfPreparing}
              onChange={(event) =>
                setSelectedPdfGroups(
                  event.target.checked
                    ? [...availablePdfGroups]
                    : [],
                )
              }
            />
            Select All
          </label>

          <span className="text-xs text-gray-500">
            {
              selectedPdfGroups.filter(
                (group) =>
                  availablePdfGroups.includes(group),
              ).length
            } of {availablePdfGroups.length} selected
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 py-3 sm:grid-cols-2">
          {availablePdfGroups.map((group) => {
            const checked =
              selectedPdfGroups.includes(group);

            const recommendation =
              pdfRecommendations.find(
                (item) =>
                  Number(item.groupType) === group,
              );

            return (
              <label
                key={group}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors ${
                  checked
                    ? "border-purple-400 bg-purple-50"
                    : "border-gray-200 bg-white"
                }`}
              >
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#5f259f]"
                  checked={checked}
                  disabled={pdfPreparing}
                  onChange={() =>
                    togglePdfRecommendation(group)
                  }
                />

                <span className="text-sm font-semibold text-[#d546ab]">
                  {recommendation?.label ||
                    `Recommended #${group}`}
                </span>
              </label>
            );
          })}
        </div>
      </>
    )}

    <DialogFooter className="gap-2">
      <Button
        variant="outline"
        disabled={pdfPreparing}
        onClick={() => setPdfSelectionOpen(false)}
      >
        Cancel
      </Button>

      <Button
        className="bg-[#8b43d1] hover:bg-[#7c37c1]"
        disabled={
          pdfPreparing ||
          !selectedPdfGroups.some(
            (group) =>
              availablePdfGroups.includes(group),
          )
        }
        onClick={() =>
          void handleSelectedPdfDownload()
        }
      >
        {pdfPreparing ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Preparing PDF...
          </>
        ) : (
          "Download PDF"
        )}
      </Button>
    </DialogFooter>

  </DialogContent>
</Dialog>
    <AlertDialog open={expiredAlertOpen} onOpenChange={setExpiredAlertOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Itinerary dates expired</AlertDialogTitle>
          <AlertDialogDescription>
            The itinerary dates{itineraryDateRange ? ` (${itineraryDateRange})` : ""} have expired. The persisted database details are shown in archived mode, and this quotation cannot be confirmed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => setExpiredAlertOpen(false)}>Close</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
};

export default ItineraryActionButtons;
