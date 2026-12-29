import { paymentService } from "@/services/paymentService";
import { useRazorpayCheckout } from "@/hooks/useRazorpayCheckout";
import { isImpersonationBrowserSession as isWalletImpersonation } from "@/lib/api";
import { onlineHotelPaymentBlockReason } from "../utils/onlineHotelPaymentGate";
import { getSavedTboMultiBatchStay } from "../utils/tboMultiBatchBookingSelection.utils";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, UserRound, WalletCards, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasOfflineConfirmation, offlineHotelBookingApi, type OfflineStayIdentity } from "@/pages/hotel-list/offlineHotelBooking";
import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId, getAuthenticatedUser, isTravelExpertUIAccount } from "@/services/accessControl";
import { QuotationConfirmationDialogShell } from "../QuotationConfirmationDialogShell";
import { QuotationConfirmationOverview } from "./QuotationConfirmationOverview";
import { QuotationHotelReviewSections } from "./QuotationHotelReviewSections";
import { QuotationPassengerForm } from "../QuotationPassengerForm";
import { useQuotationPassengerValidation } from "../hooks/useQuotationPassengerValidation";
import { QuotationTravelDetailsForm } from "../QuotationTravelDetailsForm";
import { QuotationDialogFooter } from "../QuotationDialogFooter";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applyContinuousVsrRefundability, getHotelHoldEligibility, resolveHotelDetailsIdsFromRows, resolveHotelHoldCheckInDate } from "../utils/hotelHoldEligibility.utils";
import { hasStaleHotelHoldForSelection } from "../utils/hotelHoldStatus.utils";
import { ItineraryService } from "@/services/itinerary";
import { HotelierContactDialog } from "./HotelierContactDialog";
import type { OfflineHotelPaymentConfirmation } from "../utils/offlineHotelPaymentConfirmation.types";
import type { HoldPriceChange, ReviewHoldPrices } from "../utils/tboHoldPriceApproval";
import type { VsrConfirmationReview } from "../hooks/useQuotationConfirmationSubmission";
import { HotelAvailabilityReviewDialog } from "@/pages/hotel-list/HotelAvailabilityReviewDialog";

type HotelHoldPolicyDecision = {
  allowed: boolean;
  verified: boolean;
};

const getProfileRoleLabel = (role: number): string => {
  if (role === USER_ROLES.ADMIN) return "Super Admin";
  if (role === USER_ROLES.AGENT) return "Agent";
  if (role === USER_ROLES.STAFF) return "Staff";
  if (role === USER_ROLES.VENDOR) return "Vendor";
  if (role === USER_ROLES.TRAVEL_EXPERT) return "Travel Expert";
  if (role === USER_ROLES.VEHICLE_AGENT) return "Itinerary Agent";
  if (role === USER_ROLES.HOTEL_ADMIN) return "Hotel Admin";
  return "User";
};

const getProfileInitials = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  return (words[0]?.slice(0, 2) || "U").toUpperCase();
};

type QuotationConfirmationDialogProps = {
  onlineHotelCheckout?: { paymentEnabled: boolean; holdEnabled: boolean; state: string } | null;
  inlineHost?: HTMLElement;
  inlineBlocked?: boolean;
  inlineBookingRevision?: number;
  onInlineBusyChange?: (busy: boolean) => void;
  offlineBookingScope?: { planId: number; groupType: number };
  open: ComponentProps<typeof QuotationConfirmationDialogShell>["open"];
  onOpenChange: ComponentProps<typeof QuotationConfirmationDialogShell>["onOpenChange"];
  overview: ComponentProps<typeof QuotationConfirmationOverview>;
  hotelReview: ComponentProps<typeof QuotationHotelReviewSections>;
  passenger: ComponentProps<typeof QuotationPassengerForm>;
  travel: ComponentProps<typeof QuotationTravelDetailsForm>;
  footer: ComponentProps<typeof QuotationDialogFooter>;
  onHoldHotels: (options?: { acknowledgePaymentRequired?: boolean; excludedHotelDetailsIds?: readonly number[]; reviewHoldPrices?: ReviewHoldPrices }) => Promise<boolean>;
  onSaveGuestDetails: () => Promise<boolean>;
  requestHotelListChange: (routeId: number, routeDate: string) => void;
  isPrebooking: boolean;
  vsrConfirmationReview?: VsrConfirmationReview | null;
  clearVsrConfirmationReview?: () => void;
  onReviewVsrRates?: () => void;
  onApproveVsrFare?: (approvalToken: string) => void;
};

/**
 * Renders the single-page Stitch package-booking layout.
 *
 * Guest details and confirmation stay mounted together; hotel review/hold
 * content is mounted only for itineraries that actually require hotel booking.
 */
export function QuotationConfirmationDialog({
  open,
  onlineHotelCheckout,
  onOpenChange,
  overview,
hotelReview,
passenger,
travel,
footer,
onHoldHotels,
  requestHotelListChange,
  isPrebooking,
  vsrConfirmationReview,
  clearVsrConfirmationReview,
  onReviewVsrRates,
  onApproveVsrFare,
  offlineBookingScope, inlineHost, inlineBlocked = false, inlineBookingRevision = 0, onInlineBusyChange,
}: QuotationConfirmationDialogProps) {
  const onlineHoldBlocked = Boolean(onlineHotelCheckout && !onlineHotelCheckout.holdEnabled);
  const onlinePaymentReason = onlineHotelPaymentBlockReason(onlineHotelCheckout, overview.confirmRequiredAmount, hotelReview.hasAcceptedUpdatedPrice);
  const onlinePaymentBlocked = Boolean(onlinePaymentReason);
  const fareApprovalToken = vsrConfirmationReview?.approvalToken;
  const [isHoldingHotels, setIsHoldingHotels] = useState(false);
  const [holdPriceChanges, setHoldPriceChanges] = useState<HoldPriceChange[]>([]);
  const holdPriceDecision = useRef<((approved: boolean) => void) | null>(null);
  const holdActionInFlight = useRef(false);
  const bookingOpen = useRef(open);
  bookingOpen.current = open;
  const [holdPolicyMessage, setHoldPolicyMessage] = useState<string | null>(null);
  const [nonHoldableVsrHotels, setNonHoldableVsrHotels] = useState<string[]>([]);
  const [allHotelsHeld, setAllHotelsHeld] = useState(false);
  const [isCheckingHoldPolicy, setIsCheckingHoldPolicy] = useState(false);
  const [holdPolicyBlocked, setHoldPolicyBlocked] = useState(false);
  const [holdPolicyDecisions, setHoldPolicyDecisions] = useState<HotelHoldPolicyDecision[]>([]);
  const [isMissingPrimaryGuestPopupOpen, setIsMissingPrimaryGuestPopupOpen] = useState(false);
  // DVI offline V4: use the original lead guest header; prompt only for missing required information.
  const [inlineGuestCorrectionOpen, setInlineGuestCorrectionOpen] = useState(false);
  const validateInlinePassengers = useQuotationPassengerValidation({
    guestDetails: passenger.guestDetails,
    additionalAdults: passenger.additionalAdults,
    additionalChildren: passenger.additionalChildren,
    additionalInfants: passenger.additionalInfants,
    requiresDetailedPassengerFlow: passenger.requiresDetailedPassengerFlow,
    expectedAdults: Math.max((passenger.staticGuestCounts?.adults ?? passenger.additionalAdults.length + 1) - 1, 0),
    expectedChildren: passenger.staticGuestCounts?.children ?? passenger.additionalChildren.length,
    expectedInfants: passenger.staticGuestCounts?.infants ?? passenger.additionalInfants.length,
    setFormErrors: passenger.setFormErrors,
  });
  useEffect(() => { if (!open || !inlineHost) setInlineGuestCorrectionOpen(false); }, [open, inlineHost]);
  const focusInlineLead = () => {
    const dialog = inlineHost?.closest('[role="dialog"]');
    const header = dialog?.querySelector('form[aria-label="Itinerary lead guest"]');
    const field = header?.querySelector<HTMLInputElement | HTMLSelectElement>(
      (!passenger.guestDetails.salutation.trim() || Boolean(passenger.formErrors["primary-salutation"])) ? 'select' : 'input');
    window.requestAnimationFrame(() => field?.focus());
  };
  const ensureInlineLead = () => {
    if (passenger.guestDetails.name.trim() && passenger.guestDetails.salutation.trim()) {
      passenger.setFormErrors(previous => {
        if (!previous["primary-name"] && !previous["primary-salutation"]) return previous;
        const next = { ...previous }; delete next["primary-name"]; delete next["primary-salutation"]; return next;
      });
      return true;
    }
    passenger.setFormErrors({ ...(!passenger.guestDetails.name.trim() ? { "primary-name": "Enter the lead guest name in the Hotel Stays header." } : {}), ...(!passenger.guestDetails.salutation.trim() ? { "primary-salutation": "Select a salutation in the Hotel Stays header." } : {}) });
    focusInlineLead();
    return false;
  };
  const [offlinePaymentDialogOpen, setOfflinePaymentDialogOpen] = useState(false);
  const [offlinePaymentIndex, setOfflinePaymentIndex] = useState(0);
  const [offlinePaymentContactName, setOfflinePaymentContactName] = useState("");
  const [offlinePaymentContactPhone, setOfflinePaymentContactPhone] = useState("");
  const [offlinePaymentConfirmed, setOfflinePaymentConfirmed] = useState(false);
  const [offlinePaymentError, setOfflinePaymentError] = useState<string | null>(null);
  const [offlinePaymentQueue, setOfflinePaymentQueue] = useState<Array<Record<string, unknown>>>([]);
  const [offlinePaymentConfirmations, setOfflinePaymentConfirmations] = useState<OfflineHotelPaymentConfirmation[]>([]);
  const hasHotelBookingFlow = hotelReview.requiresHotelBookingFlow;
  useEffect(() => {
    if (!inlineHost) return;
    onInlineBusyChange?.(isHoldingHotels || offlinePaymentDialogOpen || holdPriceChanges.length > 0 ||
      Boolean(holdPolicyMessage) || nonHoldableVsrHotels.length > 0 || Boolean(vsrConfirmationReview));
    return () => onInlineBusyChange?.(false);
  }, [inlineHost, onInlineBusyChange, isHoldingHotels, offlinePaymentDialogOpen, holdPriceChanges.length, holdPolicyMessage, nonHoldableVsrHotels.length, vsrConfirmationReview]);
  const [offlineConfirmations, setOfflineConfirmations] = useState<{
    key: string; stays: OfflineStayIdentity[]; failed?: boolean;
  }>();
  const { planId: offlinePlanId = 0, groupType: offlineGroupType = 0 } = offlineBookingScope ?? {};
  const offlineKey = hasHotelBookingFlow && offlinePlanId > 0 && offlineGroupType > 0 ? `${offlinePlanId}:${offlineGroupType}:${inlineBookingRevision}` : "";
  useEffect(() => {
    if (!open || !offlineKey) {
      setOfflineConfirmations(undefined);
      return;
    }
    const controller = new AbortController();
    void offlineHotelBookingApi.confirmedStays(offlinePlanId, offlineGroupType, controller.signal).then(
      (stays) => { if (!controller.signal.aborted) setOfflineConfirmations({ key: offlineKey, stays }); },
      () => { if (!controller.signal.aborted) setOfflineConfirmations({ key: offlineKey, stays: [], failed: true }); },
    );
    return () => controller.abort();
  }, [open, offlineKey, offlinePlanId, offlineGroupType]);
  const savedConfirmations = offlineConfirmations?.key === offlineKey ? offlineConfirmations.stays : [];
  const offlineLookupFailed = offlineConfirmations?.key === offlineKey && offlineConfirmations.failed === true;
  const holdStatusReady = !offlineKey || (offlineConfirmations?.key === offlineKey && !offlineLookupFailed);
  const confirmedOfflineIds = new Set((hotelReview.hotelRows || []).flatMap((row) =>
    Number(row.groupType) === offlineGroupType &&
    hasOfflineConfirmation(row, String(row.date || row.itineraryRouteDate || row.checkInDate || ""), savedConfirmations)
      ? resolveHotelDetailsIdsFromRows(row)
      : [],
  ));
  const settleHoldPriceReview = useCallback((approved: boolean) => {
    const decide = holdPriceDecision.current;
    holdPriceDecision.current = null;
    decide?.(approved);
    setHoldPriceChanges([]);
  }, []);
  useEffect(() => {
    if (!open) settleHoldPriceReview(false);
    return () => {
      holdPriceDecision.current?.(false);
      holdPriceDecision.current = null;
    };
  }, [open, settleHoldPriceReview]);
  const reviewHoldPrices: ReviewHoldPrices = (changes) => {
    if (holdPriceDecision.current || !bookingOpen.current) return Promise.resolve(false);
    return new Promise((resolve) => {
      holdPriceDecision.current = resolve;
      setHoldPriceChanges(changes);
    });
  };
  const refreshHoldRequests = hotelReview.refreshHoldRequests;
  useEffect(() => {
    if (!open || !hasHotelBookingFlow || !refreshHoldRequests) return;
    void refreshHoldRequests().catch(() => undefined);
    const timer = window.setInterval(() => {
      void refreshHoldRequests?.().catch(() => undefined);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [hasHotelBookingFlow, open, refreshHoldRequests]);
  const walletAmount = overview.walletBalanceAmount ?? overview.parseWalletAmount(overview.walletBalance);
  const packageAmount = Number(overview.confirmRequiredAmount || 0);
  const balanceAfterBooking = walletAmount - packageAmount;

  const walletShortfall = Math.max(
    0,
    Math.round((packageAmount - walletAmount) * 100) / 100,
  );

  const [walletRechargeBusy, setWalletRechargeBusy] = useState(false);
  const [walletRechargeError, setWalletRechargeError] = useState("");
  const { openCheckout: openWalletCheckout } = useRazorpayCheckout();

  const rechargeAgentId = Number(overview.agentInfo?.agent_id || 0);

  const showOnlineRecharge = Boolean(
    onlineHotelCheckout && walletShortfall > 0
  );

  const handleOnlineWalletRecharge = async () => {
    if (
      !showOnlineRecharge ||
      walletRechargeBusy ||
      isWalletImpersonation() ||
      !Number.isSafeInteger(offlinePlanId) ||
      offlinePlanId <= 0 ||
      rechargeAgentId <= 0
    ) return;

    setWalletRechargeBusy(true);
    setWalletRechargeError("");

    try {
      const latestBalance = await overview.refreshConfirmWalletBalance(
        rechargeAgentId
      );

      const requiredAmount = Math.max(
        0,
        Math.round((packageAmount - Number(latestBalance)) * 100) / 100
      );

      if (!Number.isFinite(requiredAmount)) {
        throw new Error("Unable to verify the current wallet balance.");
      }

      if (requiredAmount <= 0) {
        setWalletRechargeBusy(false);
        return;
      }

      const order = await paymentService.createWalletTopupOrder(
        requiredAmount,
        rechargeAgentId,
        offlinePlanId
      );

      await openWalletCheckout({
        key: order.key,
        amount: order.amount,
        currency: order.currency,
        orderId: order.orderId,
        name: "DVI Holidays",
        description: "Hotel Booking Wallet Recharge",
        onSuccess: async (response) => {
          try {
            await paymentService.confirmWalletTopup(response);
            await overview.refreshConfirmWalletBalance(rechargeAgentId);
          } catch {
            setWalletRechargeError(
              "Payment verification or wallet refresh failed. Refresh your wallet before attempting another payment."
            );
          } finally {
            setWalletRechargeBusy(false);
          }
        },
        onFailure: () => {
          setWalletRechargeError(
            "Payment could not be verified. Refresh your wallet before retrying."
          );
          setWalletRechargeBusy(false);
        },
        onDismiss: () => {
          setWalletRechargeBusy(false);
        },
      });
    } catch (error) {
      setWalletRechargeError(
        error instanceof Error
          ? error.message
          : "Unable to start wallet recharge."
      );
      setWalletRechargeBusy(false);
    }
  };
  const authenticatedUser = getAuthenticatedUser();
  const authenticatedRole = getAuthenticatedRoleId(authenticatedUser);
  const moveActionsToHotelHeader = !onlineHotelCheckout && !inlineHost && hasHotelBookingFlow && isTravelExpertUIAccount(authenticatedUser);
  const quotationAgentName = String(overview.agentInfo?.agent_name || "").trim();
  const quotationAgentDisplayName = String(overview.agentInfo?.agent_display_name || "").trim();
  const profileName = String(
    quotationAgentName ||
      quotationAgentDisplayName ||
      authenticatedUser?.agentName ||
      authenticatedUser?.name ||
      authenticatedUser?.fullName ||
      authenticatedUser?.email ||
      "User",
  ).trim();
  const profileCompany = String(
    (quotationAgentDisplayName && quotationAgentDisplayName !== profileName
      ? quotationAgentDisplayName
      : authenticatedUser?.companyName || getProfileRoleLabel(authenticatedRole)),
  ).trim();
  const profileInitials = getProfileInitials(profileName);

  const reviewRouteOrder = hotelReview.itineraryDays
    .slice()
    .sort((left, right) => Number(left.dayNumber) - Number(right.dayNumber))
    .map((day) => Number(day.id || day.routeId || 0))
    .filter((routeId) => routeId > 0);
  const selectedReviewHotels = applyContinuousVsrRefundability(
    [...hotelReview.prebookHotelEntries, ...hotelReview.nonTboSelectedHotelEntries],
    reviewRouteOrder,
  );
  const hasSplitVsrStay = selectedReviewHotels.some((hotel) => getSavedTboMultiBatchStay(hotel as unknown as Record<string, unknown>));
  const hotelsToReviewForHold = selectedReviewHotels.filter((hotel) =>
    !resolveHotelDetailsIdsFromRows(hotel, hotelReview.hotelRows || []).some((id) => confirmedOfflineIds.has(id)),
  );
  const allStaysConfirmedOffline = selectedReviewHotels.length > 0 && hotelsToReviewForHold.length === 0;
  const selectedHotelDetailsIds = Array.from(new Set(selectedReviewHotels.flatMap((hotel) => (
    resolveHotelDetailsIdsFromRows(hotel, hotelReview.hotelRows || [])
  ))));
  const selectedHotelHoldIdentities = selectedReviewHotels.map((hotel) => ({
    hotelName: String(hotel.hotelName || ""),
    hotelDetailsIds: resolveHotelDetailsIdsFromRows(hotel, hotelReview.hotelRows || []),
  }));
  const staleHotelHoldBlocksConfirmation = hasHotelBookingFlow && !hasSplitVsrStay && hasStaleHotelHoldForSelection(
    selectedHotelDetailsIds,
    (hotelReview.holdRequests || []) as Record<string, unknown>[],
    Date.now(),
    selectedHotelHoldIdentities,
  );
  const activeOfflinePaymentHolds = (hotelReview.holdRequests || []).filter((rawRequest) => {
    const request = rawRequest as Record<string, unknown>;
    const provider = String(request.provider || "").trim().toUpperCase();
    const channel = String(request.confirmationChannel || request.confirmation_channel || "").trim().toUpperCase();
    const status = String(request.status || "").trim().toUpperCase();
    const paidAt = request.paidConfirmedAt || request.paid_confirmed_at;
    const cutoffAt = request.cutoffAt || request.cutoff_at;
    const rawSelectionIds = request.selectionIds || request.selection_ids;
    const selectionIds = Array.isArray(rawSelectionIds) ? rawSelectionIds.map(Number) : [];
    return provider === "OFFLINE"
      && channel === "OFFLINE_HOLD"
      && ["BLOCKED", "CONFIRMED"].includes(status)
      && !paidAt
      && Boolean(cutoffAt && new Date(String(cutoffAt)).getTime() > Date.now())
      && selectionIds.some((id) => selectedHotelDetailsIds.includes(id));
  });

  const showOfflinePaymentDialog = () => {
    if (onlinePaymentBlocked || (onlineHotelCheckout && (!hotelReview.hasAcceptedUpdatedPrice || walletShortfall > 0 || walletRechargeBusy))) return;
    if (inlineHost && (inlineBlocked || !holdStatusReady || overview.isOpeningConfirmQuotation || !hotelReview.hasAcceptedUpdatedPrice)) return;
    if (inlineHost && !ensureInlineLead()) return;
    if (inlineHost && !validateInlinePassengers()) { setInlineGuestCorrectionOpen(true); return; }
    if (!activeOfflinePaymentHolds.length) {
      void footer.handleConfirmQuotation();
      return;
    }
    if (!String(passenger.guestDetails.name || "").trim()) {
      passenger.setFormErrors((previous) => ({
        ...previous,
        "primary-name": "Primary guest name is required before confirming hotels.",
      }));
      setIsMissingPrimaryGuestPopupOpen(true);
      return;
    }
    setOfflinePaymentQueue(activeOfflinePaymentHolds);
    setOfflinePaymentConfirmations([]);
    setOfflinePaymentIndex(0);
    const firstContact = (activeOfflinePaymentHolds[0].hotelierContact || {}) as Record<string, unknown>;
    setOfflinePaymentContactName(String(firstContact.name || ""));
    setOfflinePaymentContactPhone(String(firstContact.phone || ""));
    setOfflinePaymentConfirmed(false);
    setOfflinePaymentError(null);
    setOfflinePaymentDialogOpen(true);
  };

  const confirmOfflinePayment = () => {
    if (inlineHost && (inlineBlocked || !holdStatusReady)) return;
    const current = offlinePaymentQueue[offlinePaymentIndex];
    if (!isTravelExpertUIAccount(authenticatedUser)) {
      setOfflinePaymentError("Only a Travel Expert can confirm direct payment to an offline hotel.");
      return;
    }
    if (!offlinePaymentContactName.trim() || !offlinePaymentContactPhone.trim()) {
      setOfflinePaymentError("Enter the hotelier contact name and phone number.");
      return;
    }
    if (!offlinePaymentConfirmed) {
      setOfflinePaymentError("Confirm that the Travel Expert contacted the hotelier and made the payment.");
      return;
    }
    const confirmation: OfflineHotelPaymentConfirmation = {
      requestId: Number(current?.id || 0),
      confirmed: true,
      hotelierName: offlinePaymentContactName.trim(),
      hotelierPhone: offlinePaymentContactPhone.trim(),
    };
    const confirmations = [...offlinePaymentConfirmations, confirmation];
    const nextIndex = offlinePaymentIndex + 1;
    if (nextIndex < offlinePaymentQueue.length) {
      setOfflinePaymentIndex(nextIndex);
      const nextContact = (offlinePaymentQueue[nextIndex].hotelierContact || {}) as Record<string, unknown>;
      setOfflinePaymentContactName(String(nextContact.name || ""));
      setOfflinePaymentContactPhone(String(nextContact.phone || ""));
      setOfflinePaymentConfirmed(false);
      setOfflinePaymentError(null);
      setOfflinePaymentConfirmations(confirmations);
      return;
    }
    setOfflinePaymentDialogOpen(false);
    void footer.handleConfirmQuotation({ offlineHotelPaymentConfirmations: confirmations });
  };

  const confirmationFooter = {
    ...footer,
    handleConfirmQuotation: showOfflinePaymentDialog,
    canConfirmQuotation: footer.canConfirmQuotation && !(onlineHotelCheckout && (walletShortfall > 0 || walletRechargeBusy)) && !onlinePaymentBlocked && (!onlineHotelCheckout || hotelReview.hasAcceptedUpdatedPrice) && !staleHotelHoldBlocksConfirmation && (!inlineHost || (!inlineBlocked && holdStatusReady && !overview.isOpeningConfirmQuotation && !isHoldingHotels && hotelReview.hasAcceptedUpdatedPrice)),
    confirmDisabledReason: onlinePaymentReason ?? (staleHotelHoldBlocksConfirmation
      ? "This hotel hold expired or was cancelled. Refresh the hotel selection or place a new hold before confirming."
      : inlineHost && inlineBlocked ? "Wait for hotel and guest details to finish saving." : footer.confirmDisabledReason),
  };
  const nonHoldableVsrNames = Array.from(new Set(
    hotelsToReviewForHold
      .map((entry) => ({ entry, eligibility: getHotelHoldEligibility(entry) }))
      .filter(({ eligibility }) => eligibility.provider === "tbo" && !eligibility.holdable)
      .filter(({ eligibility }) => eligibility.reason !== "VSR_HOTEL_UNAVAILABLE")
      .map(({ entry }) => String(entry.hotelName || "VSR hotel").trim())
      .filter(Boolean),
  ));
  const hasHoldableHotel = hotelsToReviewForHold.some((entry) => getHotelHoldEligibility(entry).holdable);
  const holdCheckInDates = Array.from(new Set(hotelsToReviewForHold
    .map((entry) => resolveHotelHoldCheckInDate(entry))
    .filter(Boolean))).sort();
  const holdCheckInDateKey = holdCheckInDates.join("|");

  useEffect(() => {
    if (!open || !hasHotelBookingFlow) return;
    let cancelled = false;
    const dates = holdCheckInDateKey.split("|").filter(Boolean);
    if (dates.length === 0) {
      setHoldPolicyDecisions([{ allowed: false, verified: false }]);
      setHoldPolicyBlocked(true);
      setIsCheckingHoldPolicy(false);
      return;
    }
    setHoldPolicyDecisions([]);
    setIsCheckingHoldPolicy(true);
    void Promise.all(dates.map(async (checkIn): Promise<HotelHoldPolicyDecision> => {
      try {
        const value = await ItineraryService.getHotelHoldPolicy(checkIn);
        const result = value && typeof value === "object" && "data" in value
          ? (value as Record<string, unknown>).data
          : value;
        const policy = result && typeof result === "object" ? result as Record<string, unknown> : {};
        return {
          allowed: policy.allowed === true,
          verified: Object.keys(policy).length > 0,
        };
      } catch {
        return { allowed: false, verified: false };
      }
    })).then((decisions) => {
      if (cancelled) return;
      setHoldPolicyDecisions(decisions);
      // Bulk hold remains available when at least one stay can be held. The
      // backend evaluates and reports each continuous stay independently.
      setHoldPolicyBlocked(decisions.length > 0 && decisions.every((decision) => !decision.allowed));
      setIsCheckingHoldPolicy(false);
    });
    return () => { cancelled = true; };
  }, [open, hasHotelBookingFlow, holdCheckInDateKey]);

  const handleHoldHotels = async (acknowledgePaymentRequired = false) => {
    if (onlineHoldBlocked || holdActionInFlight.current || !holdStatusReady || (inlineHost && inlineBlocked)) return;
    if (inlineHost && !ensureInlineLead()) return;
    holdActionInFlight.current = true;
    setIsHoldingHotels(true);
    try {
      await onHoldHotels({ acknowledgePaymentRequired, excludedHotelDetailsIds: [...confirmedOfflineIds], reviewHoldPrices });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || "");
      if (/HOTEL_HOLD_PAYMENT_REQUIRED/i.test(message)) {
        setNonHoldableVsrHotels(nonHoldableVsrNames);
        return;
      }
      if (/HOTEL_HOLD_NOT_ALLOWED/i.test(message)) {
        setHoldPolicyMessage(message.replace(/^HOTEL_HOLD_NOT_ALLOWED:\s*/i, ""));
      }
    } finally {
      holdActionInFlight.current = false;
      setIsHoldingHotels(false);
    }
  };

  const handleHoldHotel: NonNullable<QuotationConfirmationDialogProps["hotelReview"]["onHoldHotel"]> = async (selectionIds, hotelierContact) => {
    if (onlineHoldBlocked || holdActionInFlight.current || !holdStatusReady || (inlineHost && inlineBlocked) || selectionIds.some((id) => confirmedOfflineIds.has(id))) return false;
    holdActionInFlight.current = true;
    try {
      return await hotelReview.onHoldHotel?.(selectionIds, hotelierContact, reviewHoldPrices);
    } finally {
      holdActionInFlight.current = false;
    }
  };
  const validatePrimaryGuestBeforeOfflineHold = () => {
    if (inlineHost) return ensureInlineLead();
    if (!String(passenger.guestDetails.name || "").trim()) {
      passenger.setFormErrors((previous) => ({
        ...previous,
        "primary-name": "Primary guest name is required before holding hotels.",
      }));
      setIsMissingPrimaryGuestPopupOpen(true);
      return false;
    }
    passenger.setFormErrors((previous) => {
      if (!previous["primary-name"]) return previous;
      const next = { ...previous };
      delete next["primary-name"];
      return next;
    });
    return true;
  };
  const holdPolicyCouldNotBeVerified = holdPolicyBlocked
    && holdPolicyDecisions.some((decision) => !decision.verified);

  // Travel Experts have the package actions in the hotel header.
  const travelExpertHeaderActions = moveActionsToHotelHeader ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {!allStaysConfirmedOffline && <Button
        type="button"
        className="bg-[#ff9900] font-bold text-white hover:bg-[#e68a00]"
        onClick={() => void handleHoldHotels()}
        disabled={onlineHoldBlocked || overview.isOpeningConfirmQuotation || isPrebooking || isHoldingHotels || allHotelsHeld || isCheckingHoldPolicy || holdPolicyBlocked || !holdStatusReady || (Boolean(inlineHost) && inlineBlocked)}
        title={onlineHoldBlocked ? "Supplier holds are disabled or the quotation is not ready." : allHotelsHeld ? "All hotel stays are held or confirmed." : holdPolicyBlocked ? "A temporary hotel hold is not available; immediate payment is required." : undefined}
      >
        {overview.isOpeningConfirmQuotation ? "Preparing Package..." : isCheckingHoldPolicy ? "Checking Hold..." : isPrebooking || isHoldingHotels ? "Holding Hotels..." : holdPolicyBlocked ? "Hold Unavailable" : "Hold Hotels"}
      </Button>}
      <QuotationDialogFooter {...confirmationFooter} showCancel={false} stitchStyle />
    </div>
  ) : null;

  const bookingDetails = (<>
        {!inlineHost && <section className="space-y-4 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-sm sm:p-5" aria-labelledby="booking-guest-details-title">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3eeff] text-[#5c24e5]"><UserRound className="h-6 w-6" /></div>
              <div>
                <h2 id="booking-guest-details-title" className="text-sm font-bold text-[#1e1b4b]">Enter Guest Details</h2>
                <p className="mt-0.5 text-xs text-slate-400">Complete guest information before confirming your booking.</p>
              </div>
            </div>
          </div>
<QuotationPassengerForm
  {...passenger}
  compact
  roomCount={overview.confirmRoomCount}
  showRoomCount={hasHotelBookingFlow}
/>

<p className="text-right text-[11px] text-slate-500">
  Guest details save automatically when valid.
</p>

</section>}

<section
  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
  aria-labelledby="booking-travel-details-title"
>
  <div>
    <h2
      id="booking-travel-details-title"
      className="text-sm font-bold text-[#1e1b4b]"
    >
      Arrival &amp; Departure Details
    </h2>

    <p className="mt-1 text-xs text-slate-500">
      Optional flight or train information for the voucher.
    </p>
  </div>

  <QuotationTravelDetailsForm
    {...travel}
    disabled={
      overview.isOpeningConfirmQuotation ||
      footer.isConfirmingQuotation
    }
  />
</section>

{hasHotelBookingFlow && <fieldset disabled={Boolean(inlineHost) && inlineBlocked} className="min-w-0 space-y-4">
          <div id="hotel-review-details" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            {offlineLookupFailed && <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800" role="alert">Could not check offline confirmations. Reopen the popup to retry.</p>}
            {holdPolicyBlocked && !allHotelsHeld && holdStatusReady && <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800" role="status">{onlineHotelCheckout && onlinePaymentBlocked ? "Hold not available for this stay. Direct payment requires an eligible quotation." : holdPolicyCouldNotBeVerified ? "Hold eligibility could not be verified. Refresh the itinerary and try again; immediate payment remains available." : "Hold not available for this stay. Immediate payment is required."}</p>}
            <QuotationHotelReviewSections
              {...hotelReview}
              onHoldHotel={!onlineHoldBlocked && hotelReview.onHoldHotel && holdStatusReady ? handleHoldHotel : undefined}
              offlineConfirmedStays={savedConfirmations}
              offlineConfirmedHotelDetailsIds={confirmedOfflineIds}
              onBeforeHoldOfflineHotel={validatePrimaryGuestBeforeOfflineHold}
              holdPolicyBlocked={holdPolicyBlocked}
              headerActions={travelExpertHeaderActions}
              onBulkHoldAvailabilityChange={setAllHotelsHeld}
              onChangeHotel={onlineHotelCheckout ? undefined : (routeId, routeDate) => {
                onOpenChange(false);
                window.setTimeout(() => requestHotelListChange(routeId, routeDate), 0);
              }}
              preferVerifiedHotelDisplay={Boolean(onlineHotelCheckout)}
              hideReviewCheckbox={Boolean(inlineHost)}
              compact
            />
          </div>
        </fieldset>}


  </>);
  const [inlineDetailsOpen, setInlineDetailsOpen] = useState(false);
  useEffect(() => { if (!open) setInlineDetailsOpen(false); }, [open]);

  const content = (
    <>
      <div className="space-y-4">
        {!inlineHost && <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-[#0f1b4d] sm:text-2xl">Book Total Package</h1>
            <p className="mt-1 text-xs text-slate-500">{hasHotelBookingFlow ? "Review the selected hotels and confirm your booking." : "Review the guest details and confirm your booking."}</p>
          </div>
          <div className="flex items-center gap-3 self-end text-left">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7c3aed] text-xs font-bold text-white">{profileInitials}</span>
            <span className="leading-tight">
              <span className="block max-w-56 truncate text-xs font-bold text-slate-900" title={profileName}>{profileName}</span>
              <span className="block max-w-56 truncate text-[10px] text-slate-500" title={profileCompany}>{profileCompany}</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close booking modal"
              title="Close"
              className="ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#5c24e5] focus:ring-offset-2"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>}

        {!inlineHost && bookingDetails}
        {inlineHost && !inlineGuestCorrectionOpen && ((!passenger.guestDetails.name.trim() && passenger.formErrors["primary-name"]) || (!passenger.guestDetails.salutation.trim() && passenger.formErrors["primary-salutation"])) && <p role="alert" className="text-xs text-red-700">{!passenger.guestDetails.name.trim() ? passenger.formErrors["primary-name"] : passenger.formErrors["primary-salutation"]}</p>}
        {inlineHost && hasHotelBookingFlow && <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          <input type="checkbox" className="mt-0.5" checked={hotelReview.hasAcceptedUpdatedPrice} disabled={inlineBlocked || footer.isConfirmingQuotation || isHoldingHotels} onChange={event => hotelReview.setHasAcceptedUpdatedPrice(event.target.checked)} />
          <span>I have reviewed the selected hotel details before final booking confirmation.</span>
        </label>}
        <section className="space-y-4 pt-1" aria-labelledby="booking-confirm-pay-title">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-purpose="wallet-summary">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3eeff] text-[#5c24e5]"><WalletCards className="h-6 w-6" /></div>
                <div><h3 className="text-xs font-bold text-[#1e1b4b]">Wallet Summary</h3><p className="text-[11px] text-slate-400">Your wallet will be debited for the package amount upon confirmation.</p></div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-4 rounded-lg bg-[#faf8ff] p-3 text-right md:bg-transparent md:p-0">
                <div><span className="block text-[10px] font-medium text-slate-400">Current Wallet Balance</span><strong className="text-sm font-extrabold text-[#5c24e5]">{overview.formatCurrency(walletAmount)}</strong></div>
                <span className="hidden h-7 w-px bg-slate-200 md:block" aria-hidden="true" />
                <div><span className="block text-[10px] font-medium text-slate-400">Package Amount</span><strong className="text-sm font-extrabold text-[#5c24e5]">{overview.formatCurrency(packageAmount)}</strong></div>
                <span className="hidden h-7 w-px bg-slate-200 md:block" aria-hidden="true" />
                <div><span className="block text-[10px] font-medium text-slate-400">Balance After Booking</span><strong className={`text-sm font-extrabold ${balanceAfterBooking < 0 ? "text-red-600" : "text-[#5c24e5]"}`}>{overview.formatCurrency(balanceAfterBooking)}</strong></div>
              </div>
            </div>
          </div>
          {showOnlineRecharge && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3">
              <h3 className="text-sm font-bold text-red-700">
                Insufficient Wallet Balance
              </h3>

              <div className="flex flex-wrap items-end gap-3">
                <label className="flex-1 min-w-[180px] text-xs font-semibold text-slate-700">
                  Required Recharge Amount
                  <input
                    type="number"
                    readOnly
                    value={walletShortfall.toFixed(2)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>

                <Button
                  type="button"
                  className="bg-[#d546ab] text-white hover:bg-[#be3f97]"
                  disabled={
                    walletRechargeBusy ||
                    isWalletImpersonation() ||
                    offlinePlanId <= 0 ||
                    rechargeAgentId <= 0
                  }
                  onClick={() => void handleOnlineWalletRecharge()}
                >
                  {walletRechargeBusy
                    ? "Processing Recharge..."
                    : "Add Wallet Balance via Razorpay"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={walletRechargeBusy}
                  onClick={() => {
                    void overview.refreshConfirmWalletBalance(rechargeAgentId)
                      .catch(() => setWalletRechargeError("Unable to refresh wallet."));
                  }}
                >
                  Refresh Wallet
                </Button>
              </div>

              <p className="text-xs text-slate-600">
                Recharge your wallet to continue booking.
                Your balance will refresh after verified payment.
              </p>
            </div>
          )}

          {onlineHotelCheckout && walletRechargeError && (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-xs text-red-700">
              {walletRechargeError}
            </p>
          )}

          {onlinePaymentReason && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{onlinePaymentReason}</p>}
          <details open={onlineHotelCheckout ? overview.isWalletInsufficientForConfirm : inlineHost ? inlineDetailsOpen : undefined} onToggle={inlineHost ? event => setInlineDetailsOpen(event.currentTarget.open) : undefined} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <summary className="cursor-pointer text-xs font-semibold text-[#4a4260]">
  {hasHotelBookingFlow
    ? "View payment requirements and rooming preview"
    : "View payment requirements"}
</summary>
            <div className="mt-3 border-t border-slate-100 pt-4">
              {inlineHost && <div className="mb-4 space-y-4">{bookingDetails}</div>}
              <fieldset disabled={Boolean(inlineHost) && inlineBlocked} className="min-w-0"><QuotationConfirmationOverview {...overview} /></fieldset>
            </div>
          </details>
          {!moveActionsToHotelHeader && (
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-end">
              {hasHotelBookingFlow && !allStaysConfirmedOffline && <Button
                type="button"
                className="bg-[#ff9900] font-bold text-white hover:bg-[#e68a00]"
                onClick={() => void handleHoldHotels()}
                disabled={onlineHoldBlocked || overview.isOpeningConfirmQuotation || isPrebooking || isHoldingHotels || allHotelsHeld || isCheckingHoldPolicy || holdPolicyBlocked || !holdStatusReady || (Boolean(inlineHost) && inlineBlocked)}
                title={onlineHoldBlocked ? "Supplier holds are disabled or the quotation is not ready." : allHotelsHeld ? "All hotel stays are held or confirmed." : holdPolicyBlocked ? "A temporary hotel hold is not available; immediate payment is required." : undefined}
              >
                {overview.isOpeningConfirmQuotation ? "Preparing Package..." : isCheckingHoldPolicy ? "Checking Hold..." : isPrebooking || isHoldingHotels ? "Holding Hotels..." : holdPolicyBlocked ? "Hold Unavailable" : "Hold Hotels"}
              </Button>}
              <QuotationDialogFooter {...confirmationFooter} showCancel={false} stitchStyle />
            </div>
          )}
        </section>
      </div>
      {inlineHost && <Dialog open={inlineGuestCorrectionOpen} onOpenChange={setInlineGuestCorrectionOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Required booking information</DialogTitle>
            <DialogDescription>Only missing or invalid information is shown. Your lead guest name and salutation stay in the Hotel Stays header. No payment is made here.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {Object.entries(passenger.formErrors).map(([key, message]) => <p key={key} role="alert" className="text-xs text-red-700">{message}</p>)}
            {(passenger.formErrors["primary-name"] || passenger.formErrors["primary-salutation"]) && <p className="text-xs">Close this window and correct the existing lead guest fields at the top.</p>}
            {passenger.formErrors["primary-contactNo"] && <label className="block text-xs font-medium">Mobile Number *<input type="tel" autoComplete="tel" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={passenger.guestDetails.contactNo} onChange={event => passenger.setGuestDetails(previous => ({ ...previous, contactNo: event.target.value }))} /></label>}
            {passenger.formErrors["primary-emailId"] && <label className="block text-xs font-medium">Email ID (optional)<input type="email" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={passenger.guestDetails.emailId} onChange={event => passenger.setGuestDetails(previous => ({ ...previous, emailId: event.target.value }))} /></label>}
            {passenger.formErrors["primary-age"] && <label className="block text-xs font-medium">Age (optional)<input type="number" min={1} max={120} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={passenger.guestDetails.age} onChange={event => passenger.setGuestDetails(previous => ({ ...previous, age: event.target.value }))} /></label>}
            {passenger.formErrors["primary-nationality"] && <p className="text-xs">Nationality is taken from the itinerary. Correct it in the itinerary before retrying.</p>}
            {passenger.requiresDetailedPassengerFlow && ([
              { kind: "adult" as const, list: passenger.additionalAdults, set: passenger.setAdditionalAdults, expected: Math.max((passenger.staticGuestCounts?.adults ?? passenger.additionalAdults.length + 1) - 1, 0) },
              { kind: "child" as const, list: passenger.additionalChildren, set: passenger.setAdditionalChildren, expected: passenger.staticGuestCounts?.children ?? passenger.additionalChildren.length },
              { kind: "infant" as const, list: passenger.additionalInfants, set: passenger.setAdditionalInfants, expected: passenger.staticGuestCounts?.infants ?? passenger.additionalInfants.length },
            ]).map(({kind, list, set, expected}) => {
              const errors = Object.keys(passenger.formErrors);
              if (!errors.some(key => key === "count-" + kind || key.startsWith(kind + "-"))) return null;
              return <div key={kind} className="space-y-2 rounded-md border p-2">
                {list.map((item, index) => {
                  // The validator filters incomplete optional adults; show their existing rows only when adult validation fails.
                  if (kind !== "adult" && !errors.some(key => key === "count-" + kind || key.startsWith(kind + "-" + index + "-"))) return null;
                  const update = (patch: Partial<typeof item>) => set(previous => previous.map((entry, i) => i === index ? { ...entry, ...patch } : entry));
                  return <div key={index} className="grid grid-cols-2 gap-2">
                    <label className="text-xs">{kind} {index + (kind === "adult" ? 2 : 1)} title<select className="mt-1 w-full rounded border p-1" value={item.title} onChange={event => update({title: event.target.value})}><option value="">Select</option>{["Mr", "Ms", "Mrs"].map(title => <option key={title}>{title}</option>)}</select></label>
                    <label className="text-xs">Name<input className="mt-1 w-full rounded border p-1" value={item.name} onChange={event => update({name: event.target.value})} /></label>
                    {kind === "adult" && <label className="text-xs">Age<input type="number" min={12} max={120} className="mt-1 w-full rounded border p-1" value={item.age} onChange={event => update({age: event.target.value})} /></label>}
                    {kind === "adult" && errors.some(key => key.endsWith("-panNo")) && <label className="text-xs">PAN (optional)<input className="mt-1 w-full rounded border p-1" value={item.panNo ?? ""} onChange={event => update({panNo: event.target.value.toUpperCase()})} /></label>}
                  </div>;
                })}
                {kind !== "adult" && list.length < expected && <Button type="button" size="sm" variant="outline" onClick={() => set(previous => [...previous, passenger.defaultPassenger("Ms")])}>Add missing {kind} details</Button>}
                <p className="text-xs text-slate-500">Passenger counts, nationality and child/infant ages must match the itinerary. Correct the itinerary if those values are invalid.</p>
              </div>;
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setInlineGuestCorrectionOpen(false); if (passenger.formErrors["primary-name"] || passenger.formErrors["primary-salutation"]) focusInlineLead(); }}>Close</Button>
            <Button type="button" onClick={() => { if (validateInlinePassengers()) setInlineGuestCorrectionOpen(false); }}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      <HotelAvailabilityReviewDialog
        open={holdPriceChanges.length > 0}
        dismissible
        onOpenChange={(nextOpen) => { if (!nextOpen) settleHoldPriceReview(false); }}
        description="VSR returned updated prices for these stays. Approve them to place the holds."
        actions={<>
          <Button type="button" variant="outline" onClick={() => settleHoldPriceReview(false)}>Keep saved prices</Button>
          <Button type="button" onClick={() => settleHoldPriceReview(true)}>Approve and Hold</Button>
        </>}
      >
          <ul className="max-h-80 space-y-3 overflow-y-auto">
            {holdPriceChanges.map((change) => {
              const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: change.currency });
              return (
                <li key={change.selectionIds.join(",")} className="rounded-lg border p-3">
                  <p className="mb-2 font-medium">{change.hotelName}</p>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt>Previous supplier rate</dt><dd>{money.format(change.previousAmount)}</dd>
                    <dt>Latest supplier rate</dt><dd className="font-semibold">{money.format(change.newAmount)}</dd>
                  </dl>
                </li>
              );
            })}
          </ul>
      </HotelAvailabilityReviewDialog>
      <HotelAvailabilityReviewDialog
        open={open && Boolean(vsrConfirmationReview)}
        onOpenChange={(nextOpen) => { if (!nextOpen) clearVsrConfirmationReview?.(); }}
        description={vsrConfirmationReview?.message ?? ""}
        actions={<>
          <Button type="button" variant="outline" onClick={clearVsrConfirmationReview}>Close</Button>
          {fareApprovalToken && onApproveVsrFare ? (
            <Button type="button" disabled={footer.isConfirmingQuotation}
              onClick={() => onApproveVsrFare(fareApprovalToken)}>
              Approve fares &amp; confirm
            </Button>
          ) : (
            <Button type="button" onClick={onReviewVsrRates}>Check Availability</Button>
          )}
        </>}
      >
        {Boolean(vsrConfirmationReview?.rates.length) && (
          <ul className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {vsrConfirmationReview?.rates.map((rate, index) => (
              <li key={rate.routeId + "-" + index} className="rounded-lg border border-[#ddd6fe] bg-[#faf9ff] p-3 text-sm">
                <p className="font-semibold text-[#4a4260]">{rate.hotelName}{rate.roomCount ? ' · ' + rate.roomCount + ' rooms' : ''}</p>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <div className="rounded border bg-white p-2">{rate.roomCount ? "Previous hotel total" : "Previous supplier rate"} <span className="block">{overview.formatCurrency(rate.previousAmount)}</span></div>
                  <div className="rounded border bg-white p-2">{rate.roomCount ? "Revised hotel total" : "Latest supplier rate"} <span className="block font-semibold">{overview.formatCurrency(rate.newAmount)}</span></div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </HotelAvailabilityReviewDialog>
      <Dialog open={Boolean(holdPolicyMessage)} onOpenChange={(nextOpen) => { if (!nextOpen) setHoldPolicyMessage(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 sm:mx-0">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <DialogTitle>Hotel hold is not available</DialogTitle>
            <DialogDescription>
              {holdPolicyMessage || "Hotel blocking is not allowed for this stay."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => setHoldPolicyMessage(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={isMissingPrimaryGuestPopupOpen}
        onOpenChange={(nextOpen) => {
          setIsMissingPrimaryGuestPopupOpen(nextOpen);
          if (!nextOpen) {
            window.requestAnimationFrame(() => {
              const primaryGuestNameInput = document.getElementById("primary-guest-name") as HTMLInputElement | null;
              primaryGuestNameInput?.scrollIntoView({ behavior: "smooth", block: "center" });
              primaryGuestNameInput?.focus();
            });
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 sm:mx-0">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <DialogTitle>Hotel hold request</DialogTitle>
            <DialogDescription>Primary guest name is required before holding hotels.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => setIsMissingPrimaryGuestPopupOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <HotelierContactDialog
        open={offlinePaymentDialogOpen}
        title="Confirm offline hotel payment"
        description={isTravelExpertUIAccount(authenticatedUser)
          ? `Confirm that you contacted the hotelier for ${String(offlinePaymentQueue[offlinePaymentIndex]?.hotelName || "this offline hotel")} and paid the hotel directly.`
          : "Only a Travel Expert can confirm that payment was made directly to the offline hotelier. Please contact your assigned Travel Expert."}
        hotelName={String(offlinePaymentQueue[offlinePaymentIndex]?.hotelName || "")}
        contactName={offlinePaymentContactName}
        onContactNameChange={(value) => { setOfflinePaymentContactName(value); setOfflinePaymentError(null); }}
        contactPhone={offlinePaymentContactPhone}
        onContactPhoneChange={(value) => { setOfflinePaymentContactPhone(value); setOfflinePaymentError(null); }}
        showContactFields={isTravelExpertUIAccount(authenticatedUser)}
        extraContent={offlinePaymentQueue.length > 1 ? (
          <p className="text-xs text-slate-500">Offline hotel {offlinePaymentIndex + 1} of {offlinePaymentQueue.length}</p>
        ) : null}
        confirmed={offlinePaymentConfirmed}
        onConfirmedChange={(value) => { setOfflinePaymentConfirmed(value); setOfflinePaymentError(null); }}
        confirmationText={isTravelExpertUIAccount(authenticatedUser)
          ? "I confirm the Travel Expert contacted this hotelier and made the payment directly to the hotel."
          : undefined}
        error={offlinePaymentError}
        isSubmitting={footer.isConfirmingQuotation}
        cancelLabel="Cancel"
        confirmLabel={isTravelExpertUIAccount(authenticatedUser)
          ? offlinePaymentIndex + 1 < offlinePaymentQueue.length ? "Confirm & Continue" : "Confirm & Pay"
          : undefined}
        submittingLabel="Submitting…"
        confirmClassName="bg-[#059669] text-white hover:bg-[#047857]"
        onClose={() => setOfflinePaymentDialogOpen(false)}
        onConfirm={isTravelExpertUIAccount(authenticatedUser) ? confirmOfflinePayment : undefined}
      />
      <Dialog open={nonHoldableVsrHotels.length > 0} onOpenChange={(nextOpen) => { if (!nextOpen) setNonHoldableVsrHotels([]); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 sm:mx-0">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <DialogTitle>Payment confirmation required</DialogTitle>
            <DialogDescription>
              The following VSR hotel rate is not holdable because it is non-refundable. Confirm payment later to book it. The other holdable hotels can still be held now.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {nonHoldableVsrHotels.map((name) => <div key={name}>• {name}</div>)}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setNonHoldableVsrHotels([])}>Cancel</Button>
            <Button
              type="button"
              disabled={!hasHoldableHotel || isHoldingHotels}
              onClick={() => {
                setNonHoldableVsrHotels([]);
                void handleHoldHotels(true);
              }}
              className="bg-[#5c24e5] text-white hover:bg-[#4d1ecc]"
            >
              {isHoldingHotels ? "Holding..." : "Confirm & Hold Remaining"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
  if (inlineHost) return open ? createPortal(content, inlineHost) : null;
  return <QuotationConfirmationDialogShell open={open} onOpenChange={onOpenChange}
    description={hasHotelBookingFlow ? "Review the selected hotels and confirm your booking." : "Review the guest details and confirm your booking."}>
    {content}
  </QuotationConfirmationDialogShell>;
}

export default QuotationConfirmationDialog;
