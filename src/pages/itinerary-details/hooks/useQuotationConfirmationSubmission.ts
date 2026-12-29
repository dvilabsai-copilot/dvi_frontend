import { canUseBookingWallet } from "@/services/bookingWallet";
import { useState, type Dispatch, type SetStateAction } from "react";
import { ApiError } from "@/lib/api";
import { ItineraryService } from "@/services/itinerary";
import { toast } from "sonner";
import type { ItineraryDetailsResponse } from "../itinerary-details.types";
import type { AdditionalPassenger, GuestDetails } from "./useQuotationState";
import type { ValidatedQuotationPassengers } from "./useQuotationPassengerValidation";
import { buildQuotationConfirmationPayload } from "../utils/quotationConfirmation.utils";
import { buildQuotationHotelBookings } from "../utils/quotationHotelBookings.utils";
import { buildQuotationHotelRouteContext } from "../utils/quotationHotelRouteContext.utils";
import { getTboMultiBatchValidationError } from "../utils/tboMultiBatchGuard.utils";
import { resolveQuotationBookingOccupancy } from "../utils/quotationBookingOccupancy.utils";
import { getSafeErrorMessage } from "../utils/quotationConfirmationDetails.utils";
import { toMoneyNumber } from "../utils/clipboardFormatting.utils";
import { isManualApprovalHotel } from "../utils/domain.utils";
import type { OfflineHotelPaymentConfirmation } from "../utils/offlineHotelPaymentConfirmation.types";

type UnknownRecord = Record<string, unknown>;
type PreparedHotels = {
  autoSelectedHotels: Record<number, UnknownRecord>;
  groupTypeValue: number;
};
type BookingGuardResult = {
  clientIp?: string;
} | null;
export type VsrConfirmationReview = {
  message: string;
  rates: { routeId: number; hotelName: string; previousAmount: number; newAmount: number; roomCount?: number }[];
  approvalToken?: string;
};
type ConfirmationResponse = {
  message?: unknown;
  confirmed_itinerary_plan_ID?: unknown;
  confirmedHotelDetails?: unknown;
  hotelDetails?: unknown;
  providerHoldFinalization?: { voucherResults?: Array<{ status?: string }> };
};

export function useQuotationConfirmationSubmission({
  itinerary,
  guestDetails,
  confirmDefaultNationality,
  additionalAdults,
  additionalChildren,
  additionalInfants,
  confirmOccupanciesTemplate,
  requiresHotelBookingFlow,
  canConfirmQuotation,
  requiresDetailedPassengerFlow,
  hasAcceptedUpdatedPrice,
  shouldEnableWalletTopUpOnConfirm,
  agentInfo,
  confirmRequiredAmount,
  externalStayEntries,
  validateQuotationPassengers,
  prepareQuotationHotelSelections,
  validateQuotationBookingGuards,
  completeQuotationConfirmation,
  refreshConfirmWalletBalance,
  prepareWalletTopUpPanel,
  resetConfirmWalletTopUpPanel,
  setFormErrors,
  setIsConfirmingQuotation,
  setLoadingHotels,
  setIsPrebooking,
  isSupplierBookableHotel,
  inferHotelProvider,
  manualHotelHoldWorkflow,
  holdRequests,
}: {
  itinerary: ItineraryDetailsResponse | null;
  guestDetails: GuestDetails;
  confirmDefaultNationality: string;
  additionalAdults: AdditionalPassenger[];
  additionalChildren: AdditionalPassenger[];
  additionalInfants: AdditionalPassenger[];
  confirmOccupanciesTemplate: Array<{ adults: number; children: number; childrenAges: number[] }> | null;
  requiresHotelBookingFlow: boolean;
  canConfirmQuotation: boolean;
  requiresDetailedPassengerFlow: boolean;
  hasAcceptedUpdatedPrice: boolean;
  shouldEnableWalletTopUpOnConfirm: boolean;
  agentInfo: { agent_id?: number; planId: number } | null;
  confirmRequiredAmount: number;
  externalStayEntries: readonly UnknownRecord[];
  validateQuotationPassengers: () => ValidatedQuotationPassengers | null;
  prepareQuotationHotelSelections: () => PreparedHotels | null;
  validateQuotationBookingGuards: (hotelBookings: readonly UnknownRecord[]) => Promise<BookingGuardResult>;
  completeQuotationConfirmation: (response: ConfirmationResponse) => Promise<void>;
  refreshConfirmWalletBalance: (agentId: number) => Promise<number>;
  prepareWalletTopUpPanel: (walletBalance: number, requiredAmount?: number) => void;
  resetConfirmWalletTopUpPanel: () => void;
  setFormErrors: Dispatch<SetStateAction<Record<string, string>>>;
  setIsConfirmingQuotation: Dispatch<SetStateAction<boolean>>;
  setLoadingHotels: Dispatch<SetStateAction<boolean>>;
  setIsPrebooking: Dispatch<SetStateAction<boolean>>;
  isSupplierBookableHotel: (hotel: UnknownRecord) => boolean;
  inferHotelProvider: (hotel: UnknownRecord) => string;
  manualHotelHoldWorkflow: boolean;
  holdRequests: readonly UnknownRecord[];
}) {
  const [vsrConfirmationReview, setVsrConfirmationReview] = useState<VsrConfirmationReview | null>(null);
  const handleConfirmQuotation = async (options: {
    skipWalletCheck?: boolean;
    offlineHotelPaymentConfirmations?: OfflineHotelPaymentConfirmation[];
    vsrBatchFareApprovalToken?: string;
  } = {}) => {
    if (!itinerary?.planId) {
      toast.error("Missing itinerary plan information");
      return;
    }

    if (!agentInfo?.agent_id || agentInfo.planId !== Number(itinerary.planId) ||
        !canUseBookingWallet(agentInfo.agent_id)) {
      toast.error("Cannot verify the itinerary wallet. Reopen Confirm Quotation and try again.");
      return;
    }

    if (itinerary.onlineHotelCheckout && (!itinerary.onlineHotelCheckout.paymentEnabled || !hasAcceptedUpdatedPrice || !Number.isFinite(confirmRequiredAmount) || confirmRequiredAmount <= 0)) {
      toast.error("Review the selected hotel details and verify payment eligibility before confirming.");
      return;
    }
    if (!canConfirmQuotation) {
      toast.error("A vehicle with valid rates must be selected before confirmation.");
      return;
    }
    setVsrConfirmationReview(null);

    const validatedPassengers = validateQuotationPassengers();
    if (!validatedPassengers) return;
    const {
      normalizedAdditionalAdults,
      normalizedAdditionalChildren,
      normalizedAdditionalInfants,
      passengers,
    } = validatedPassengers;

    setFormErrors({});

    if (
      shouldEnableWalletTopUpOnConfirm &&
      !options.skipWalletCheck &&
      !options.vsrBatchFareApprovalToken &&
      agentInfo?.agent_id &&
      confirmRequiredAmount > 0
    ) {
      try {
        const latestWalletBalance = await refreshConfirmWalletBalance(agentInfo.agent_id);
        if (latestWalletBalance < confirmRequiredAmount) {
          prepareWalletTopUpPanel(latestWalletBalance);
          toast.error(
            `Insufficient wallet balance to confirm booking. Please add at least ${toMoneyNumber(
              confirmRequiredAmount - latestWalletBalance,
            ).toFixed(2)} and continue.`,
          );
          return;
        }
        resetConfirmWalletTopUpPanel();
      } catch {
        toast.error("Failed to refresh wallet balance. Please try again.");
        return;
      }
    }

    setIsConfirmingQuotation(true);
    try {
      const preparedHotels = prepareQuotationHotelSelections();
      if (!preparedHotels) return;
      const { autoSelectedHotels, groupTypeValue } = preparedHotels;
      const { occupancies: occupanciesForBooking } = resolveQuotationBookingOccupancy({
        requiresHotelBookingFlow,
        requiresDetailedPassengerFlow,
        confirmOccupanciesTemplate,
        normalizedAdditionalChildren,
        roomCount: Number(itinerary.roomCount || 1),
        adults: Number(itinerary.adults || 1),
        children: Number(itinerary.children || 0),
      });

      const bookingGuestNationality = (guestDetails.nationality || confirmDefaultNationality || "IN")
        .trim()
        .toUpperCase();
      const hotelBookings = buildQuotationHotelBookings({
        autoSelectedHotels,
        requiresHotelBookingFlow,
        isSupplierBookableHotel,
        inferHotelProvider,
        occupancies: occupanciesForBooking,
        roomCount: Number(itinerary.roomCount || 1),
        guestNationality: bookingGuestNationality,
        passengers: passengers as readonly UnknownRecord[],
        toMoneyNumber,
      });

      // Confirming a single 8-room TBO rate would produce an unsupported
      // supplier request. Require independent, complete 6+2 batch identities.
      if (Number(itinerary.roomCount || 1) > 6) {
        const hasTboSelection = Object.values(autoSelectedHotels).some((row) =>
          ['tbo', 'vsr'].includes(String(row.provider || '').trim().toLowerCase()),
        );
        const batchError = getTboMultiBatchValidationError(
          hotelBookings as unknown as Record<string, unknown>[],
          Number(itinerary.roomCount),
        );
        if (hasTboSelection && (batchError || !hotelBookings.some((row) =>
          ['tbo', 'vsr'].includes(String(row.provider || '').trim().toLowerCase())
        ))) {
          toast.error(batchError || 'VSR 6+2 booking rows are missing. Refresh the supplier batches before confirming.');
          return;
        }
      }

      const coveredRouteIds = new Set(hotelBookings.flatMap((booking) =>
        Array.isArray(booking.routeIds) && booking.routeIds.length > 0
          ? booking.routeIds.map(Number)
          : [Number(booking.routeId)],
      ));
      const hasMultiBatchStay = hotelBookings.some((booking) => "batchIndex" in booking);
      const allVsrHotels = hotelBookings.length > 0
        && Object.keys(autoSelectedHotels).every((routeId) => coveredRouteIds.has(Number(routeId)))
        && hotelBookings.every((booking) =>
          (booking.provider === "tbo" || booking.provider === "vsr") && !isManualApprovalHotel(booking),
        );
      let confirmationHolds = holdRequests;
      if (manualHotelHoldWorkflow && allVsrHotels && holdRequests.length === 0) {
        let latestHolds: unknown;
        try {
          latestHolds = await ItineraryService.getHotelBlockRequests(itinerary.planId, groupTypeValue);
        } catch {
          // The dialog can display an empty list if its hold lookup failed.
        }
        if (!Array.isArray(latestHolds)) {
          toast.error("Hotel holds could not be verified. Please try again.");
          return;
        }
        confirmationHolds = latestHolds;
      }
      const blockingHolds = hasMultiBatchStay
        ? confirmationHolds.filter((request) =>
            !["CANCELLED", "SUPERSEDED", "EXPIRED", "HOLD_EXPIRED", "UNAVAILABLE"].includes(
              String(request.status || "").trim().toUpperCase(),
            ),
          )
        : confirmationHolds;
      const useDirectVsrConfirmation = allVsrHotels && blockingHolds.length === 0;
      const hasCurrentHotelHold = confirmationHolds.some((request) => {
        const status = String(request.status || "").trim().toUpperCase();
        const cutoffAt = request.cutoffAt || request.cutoff_at || request.holdUntil;
        return ["BLOCKED", "CONFIRMED", "HOLD", "HOLD_PARTIAL"].includes(status)
          && Boolean(cutoffAt)
          && new Date(String(cutoffAt)).getTime() > Date.now()
          && !request.paidConfirmedAt
          && !request.paid_confirmed_at;
      });
      let policyAllowsNewHold = true;
      if (manualHotelHoldWorkflow && !useDirectVsrConfirmation && !hasCurrentHotelHold && hotelBookings.length > 0) {
        const decisions = await Promise.all(hotelBookings.map(async (booking) => {
          const checkIn = String(booking.checkInDate || booking.check_in || "").slice(0, 10);
          if (!checkIn) return false;
          try {
            const response = await ItineraryService.getHotelHoldPolicy(checkIn);
            return (response as UnknownRecord)?.allowed === true;
          } catch {
            return false;
          }
        }));
        policyAllowsNewHold = decisions.every(Boolean);
      }
      // A stay inside the no-hold window uses the established direct payment /
      // supplier confirmation path. Existing active holds remain payable even
      // if today's policy would no longer allow creating a new hold.
      const useManualHotelHoldWorkflow = manualHotelHoldWorkflow
        && !useDirectVsrConfirmation
        && (hasCurrentHotelHold || policyAllowsNewHold || (hasMultiBatchStay && blockingHolds.length > 0));

      const bookingGuardResult = useManualHotelHoldWorkflow
        ? { clientIp: undefined }
        : await validateQuotationBookingGuards(hotelBookings);
      if (!bookingGuardResult) return;

      const primaryGuest = {
        salutation: guestDetails.salutation,
        name: guestDetails.name,
        phone: guestDetails.contactNo,
        email: guestDetails.emailId,
      };
      const routeContext = buildQuotationHotelRouteContext({
        requiresHotelBookingFlow,
        hotelBookings: hotelBookings as readonly UnknownRecord[],
        prebookHotelEntries: [],
        externalStayEntries,
      });

      const confirmPayload = buildQuotationConfirmationPayload({
        planId: itinerary.planId,
        agentId: agentInfo.agent_id,
        guestDetails,
        additionalAdults: normalizedAdditionalAdults,
        additionalChildren: normalizedAdditionalChildren,
        additionalInfants: normalizedAdditionalInfants,
        requiresDetailedPassengerFlow,
        priceConfirmationType: requiresHotelBookingFlow && hasAcceptedUpdatedPrice ? "new" : "old",
        primaryGuest,
        endUserIp: bookingGuardResult.clientIp,
        vsrBatchFareApprovalToken: options.vsrBatchFareApprovalToken,
        requiresHotelBookingFlow,
        selectedGroupType: String(groupTypeValue),
        offlineHotelPaymentConfirmations: options.offlineHotelPaymentConfirmations,
        hotelBookings: routeContext.hotelBookingsWithPrebookContext,
        selectedHotelRouteIds: routeContext.selectedHotelRouteIds,
        externalStayRouteIds: routeContext.externalStayRouteIds,
      });

      const confirmResponse = useManualHotelHoldWorkflow
        ? await ItineraryService.confirmManualQuotation({
            ...(confirmPayload as unknown as Record<string, unknown>),
            hotel_bookings: [],
            tbo_hotels: [],
          })
        : await ItineraryService.confirmQuotation(
            confirmPayload as Parameters<typeof ItineraryService.confirmQuotation>[0],
          );
      await completeQuotationConfirmation(confirmResponse as ConfirmationResponse);
    } catch (error) {
      setLoadingHotels(false);
      const payload = error instanceof ApiError ? error.payload as {
        code?: string;
        hotelName?: string;
        reviews?: VsrConfirmationReview["rates"];
        approvalToken?: string;
        required?: number;
        available?: number;
      } | null : null;
      if (payload?.code === "VSR_WALLET_INSUFFICIENT" && shouldEnableWalletTopUpOnConfirm &&
          typeof payload.required === "number" && typeof payload.available === "number") {
        prepareWalletTopUpPanel(payload.available, payload.required);
        toast.error(getSafeErrorMessage(error, "Insufficient wallet balance"));
        return;
      }
      if (payload?.code === "VSR_RATE_CHANGED" || payload?.code === "VSR_HOTEL_UNAVAILABLE" || payload?.code === "VSR_RATE_UNVERIFIED") {
        const message = getSafeErrorMessage(error, "The VSR rate could not be verified.");
        setVsrConfirmationReview({
          message: payload.hotelName ? `${payload.hotelName}. ${message}` : message,
          rates: Array.isArray(payload.reviews) ? payload.reviews : [],
          ...(payload.code === "VSR_RATE_CHANGED" && typeof payload.approvalToken === "string"
            ? { approvalToken: payload.approvalToken }
            : {}),
        });
        return;
      }
      console.error("Failed to confirm quotation", error);
      toast.error(getSafeErrorMessage(error, "Failed to confirm quotation"));
    } finally {
      setIsConfirmingQuotation(false);
      setIsPrebooking(false);
    }
  };

  return { handleConfirmQuotation, vsrConfirmationReview, clearVsrConfirmationReview: () => setVsrConfirmationReview(null) };
}
