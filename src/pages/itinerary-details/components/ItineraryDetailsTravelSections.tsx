import { isTravelExpertUIAccount } from "@/services/accessControl";
import { useCallback, useState } from "react";
import type { ComponentProps } from "react";
import { IncidentalExpensesHistorySection } from "../../IncidentalExpensesHistorySection";
import { HotelListLoadingState } from "./HotelListLoadingState";
import { ItineraryActionButtons } from "./ItineraryActionButtons";
import { ItineraryDaysSection } from "./ItineraryDaysSection";
import { ItineraryHeader } from "./ItineraryHeader";
import { QuoteRevisionHistory } from "./QuoteRevisionHistory";
import { ItineraryHotelListSection } from "./ItineraryHotelListSection";
import { ItineraryOverallCost } from "./ItineraryOverallCost";
import { AdminItineraryOverallCost } from "./AdminItineraryOverallCost";
import { PackageIncludesCard } from "./PackageIncludesCard";
import { SpecialInstructionsSection } from "./SpecialInstructionsSection";
import { VehicleSection } from "./VehicleSection";
import { TransportEarlyArrivalPreferenceDialog } from "./TransportEarlyArrivalPreferenceDialog";

type Props = {
  isConfirmedPresentation: boolean;
  isAdminLogin: boolean;
  isAgentLogin: boolean;
  hideHeader?: boolean;
  hideActions?: boolean;
  hideCurrentLegContent?: boolean;
  header: ComponentProps<typeof ItineraryHeader>;
  daysContext: ComponentProps<typeof ItineraryDaysSection>["context"];
  specialInstructionsText: string;
  earlyArrivalPreferenceMessage: string;
  transportEarlyArrivalDialog: Omit<ComponentProps<typeof TransportEarlyArrivalPreferenceDialog>, "onConfirm" | "onOpenChange"> & {
    onOpenChange: ComponentProps<typeof TransportEarlyArrivalPreferenceDialog>["onOpenChange"];
    onConfirm: ComponentProps<typeof TransportEarlyArrivalPreferenceDialog>["onConfirm"];
  };
  hotelListRef: ComponentProps<typeof HotelListLoadingState>["hotelListRef"];
  summaryStickyHeight: number;
  shouldShowHotels: boolean;
  loadingHotels: boolean;
  hotelDetailsPresent: boolean;
  hotelList: ComponentProps<typeof ItineraryHotelListSection>;
  shouldShowVehicles: boolean;
  hasVehicles: boolean;
vehicleSection: ComponentProps<typeof VehicleSection>;
incidentalHistory: { planId: number; refreshToken: number } | null;
packageIncludes: ComponentProps<typeof PackageIncludesCard>["packageIncludes"];
cost: Omit<ComponentProps<typeof ItineraryOverallCost>, "itinerary"> & {
  itinerary:
    ComponentProps<typeof ItineraryOverallCost>["itinerary"] &
    ComponentProps<typeof AdminItineraryOverallCost>["itinerary"] & {
      agentFinalSellingPrice?: number | null;
    };

  adminFinancialTotals: ComponentProps<
    typeof AdminItineraryOverallCost
  >["financialTotals"];
  vehicleSelectionPreview?: ComponentProps<
    typeof AdminItineraryOverallCost
  >["vehicleSelectionPreview"];
};
actions: ComponentProps<typeof ItineraryActionButtons>;
};

export function ItineraryDetailsTravelSections({
  isConfirmedPresentation,
  isAdminLogin,
  isAgentLogin,
  hideHeader = false,
  hideActions = false,
  hideCurrentLegContent = false,
  header,
  daysContext,
  specialInstructionsText,
  earlyArrivalPreferenceMessage,
  transportEarlyArrivalDialog,
  hotelListRef,
  summaryStickyHeight,
  shouldShowHotels,
  loadingHotels,
  hotelDetailsPresent,
  hotelList,
  shouldShowVehicles,
  hasVehicles,
  vehicleSection,
  incidentalHistory,
  packageIncludes,
  cost,
  actions,
}: Props) {
  const [offlineBookingSlot, setOfflineBookingSlot] = useState<HTMLSpanElement | null>(null);
  const showBottomOfflineBooking =
    isTravelExpertUIAccount() &&
    !hideActions && !hideCurrentLegContent && !isConfirmedPresentation &&
    shouldShowHotels && hotelDetailsPresent && !hotelList.readOnly &&
    !hotelList.isExpiredItinerary && !actions.readOnly &&
    !actions.isConfirmedItinerary && !actions.isExpiredItinerary;

  const [liveFinalSellingPrice, setLiveFinalSellingPrice] =
    useState<number | null>(null);

const handleFinalSellingPriceChange = useCallback(
  (value: number) => {
    if (isTravelExpertUIAccount()) return;

    setLiveFinalSellingPrice(value);
    cost.onFinalSellingPriceChange?.(value);
  },
  [cost.onFinalSellingPriceChange],
);
  return (
    <>
{!hideHeader && (
  <ItineraryHeader
    {...header}
    overallTripCostWithHotels={
       !header.itinerary.quoteRevision?.historical &&
       !isAdminLogin &&
      !isTravelExpertUIAccount() &&
      liveFinalSellingPrice !== null
        ? liveFinalSellingPrice.toFixed(2)
        : header.overallTripCostWithHotels
    }
  />
)}
{!hideHeader && !hideCurrentLegContent && header.itinerary.quoteRevision && (
  <QuoteRevisionHistory quoteId={header.itinerary.quoteId} revision={header.itinerary.quoteRevision} />
)}

{!hideCurrentLegContent && (
  <>
      {earlyArrivalPreferenceMessage && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span className="font-semibold">Early-arrival preference: </span>
          {earlyArrivalPreferenceMessage}
        </div>
      )}
      <TransportEarlyArrivalPreferenceDialog {...transportEarlyArrivalDialog} />
      <ItineraryDaysSection context={daysContext} />
      <SpecialInstructionsSection text={specialInstructionsText} />
      {/* Keep the last valid list mounted while availability is revalidated.
          HotelList already shows the validating state, so replacing it with
          an empty/loading block would make the hotel section disappear while
          its totals remain visible elsewhere on the page. */}
      {shouldShowHotels && loadingHotels && !hotelDetailsPresent && <HotelListLoadingState hotelListRef={hotelListRef} summaryStickyHeight={summaryStickyHeight} anchorPrefix={hotelList.anchorPrefix} />}
  {shouldShowHotels && hotelDetailsPresent && (
  <ItineraryHotelListSection
    {...hotelList}
    bottomOfflineBookingTriggerContainer={showBottomOfflineBooking ? offlineBookingSlot : null}
  />
)}

{shouldShowVehicles && hasVehicles && (
  <VehicleSection {...vehicleSection} />
)}

{isConfirmedPresentation && incidentalHistory && (
  <div className="mt-6">
    <IncidentalExpensesHistorySection
      itineraryPlanId={incidentalHistory.planId}
      refreshToken={incidentalHistory.refreshToken}
    />
  </div>
)}

{isAdminLogin ? (
  <div
    className={
      isTravelExpertUIAccount()
        ? "grid grid-cols-1 gap-4"
        : "grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch"
    }
  >
<div className="min-w-0">
  <PackageIncludesCard
    packageIncludes={packageIncludes}
    itinerary={header.itinerary}
      itineraryPreference={header.itineraryPreference}
  />
</div>

 {!isTravelExpertUIAccount() && (
  <div className="min-w-0">
    <AdminItineraryOverallCost
      itinerary={cost.itinerary}
      canViewCostBreakdown={cost.canViewCostBreakdown}
      financialTotals={cost.adminFinancialTotals}
      vehicleSelectionPreview={cost.vehicleSelectionPreview}
    />
  </div>
)}
  </div>
) : (
  <>
{!isTravelExpertUIAccount() && (
<ItineraryOverallCost
  itinerary={cost.itinerary}
  canViewCostBreakdown={cost.canViewCostBreakdown}
  financialTotals={cost.financialTotals}
  vehicles={vehicleSection.vehicles}
  vehicleSelections={vehicleSection.vehicleSelections || []}
  vehicleCostSelection={vehicleSection.vehicleCostSelection}
  liveGuideCost={cost.liveGuideCost}
  liveActivityCost={cost.liveActivityCost}
  showHotelCost={shouldShowHotels}
  showVehicleCost={shouldShowVehicles}
  includePersistedAdditionalMargin={
    isAgentLogin &&
    [1, 3].includes(Number(header.itineraryPreference))
  }
  onFinalSellingPriceChange={handleFinalSellingPriceChange}
/>
)}
   <PackageIncludesCard
  packageIncludes={packageIncludes}
  itinerary={header.itinerary}
      itineraryPreference={header.itineraryPreference}
/>
  </>
)}

{!hideActions && (
  <ItineraryActionButtons
    {...actions}
    offlineBookingSlotRef={showBottomOfflineBooking ? setOfflineBookingSlot : undefined}
  />
)}
  </>
)}
    </>
  );
}
