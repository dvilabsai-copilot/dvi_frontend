import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import { ItineraryHeader as TravelExpertItineraryHeader } from "./TravelExpertItineraryHeader";
import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  PreviousLegHistory,
  ItineraryLegNavigation,
  type PreviousLegItem,
} from "./PreviousLegHistory";
import { ArrowLeft, Calendar, CreditCard, FileText, Plus, Receipt, Trash2 } from "lucide-react";
import type { ItineraryDetailsResponse, ItineraryPlanRouteOption } from "../itinerary-details.types";
import { isItineraryDateExpired } from "../utils/itineraryDateStatus.utils";
import { TripAdvisor } from "./TripAdvisor";
import { DestinationStay } from "./DestinationStay";

const formatHeaderDate = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) return value;

  const [, year, month, day] = match;

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const monthIndex = Number(month) - 1;

  if (monthIndex < 0 || monthIndex > 11) {
    return value;
  }

  return `${day} ${monthNames[monthIndex]} ${year.slice(-2)}`;
};

const formatHeaderDateRange = (dateRange?: string) => {
  if (!dateRange) return "";

  return dateRange.replace(
    /\d{4}-\d{2}-\d{2}/g,
    (date) => formatHeaderDate(date),
  );
};

const INVOICE_ELIGIBILITY_START_DATE = "2026-08-15";

interface ItineraryHeaderProps {
  embeddedLeg?: boolean;
  improveSightseeingAction?: React.ReactNode;
  hideCurrentSummary?: boolean;
  legNumber?: number;
  summaryStickyRef: React.RefObject<HTMLDivElement>;
  itineraryRouteOptions: ItineraryPlanRouteOption[];
  onPreviousLegsChange?: (legs: PreviousLegItem[]) => void;
  visibleLegIndices: number[] | null;
  onVisibleLegIndicesChange: (indices: number[] | null) => void;
  activeRouteQuoteId: string | null;
  quoteId?: string;
  isSwitchingRouteOption: boolean;
  handleItineraryRouteOptionClick: (routeQuoteId: string) => void | Promise<void>;
  itineraryPreference: number;
  scrollToVehicleList: () => void;
  scrollToHotelList: () => void;
  backToListHref: string;
  itinerary: ItineraryDetailsResponse;
   isAgentLogin: boolean;
handleDownloadPluckCard: () => void | Promise<void>;
handleOpenVoucher: () => void | Promise<void>;
setVoucherModal: (open: boolean) => void;
  setIncidentalModal: (open: boolean) => void;
  modifyItineraryHref: string;
  canEditTripSummary?: boolean;
  handleDownloadInvoice: (type: "tax" | "proforma") => void | Promise<void>;
  hotelReadOnly: boolean;
  overallTripCostWithHotels: string;
}

function StagingItineraryHeader(props: ItineraryHeaderProps) {
 const compactAdmin = getAuthenticatedRoleId() === USER_ROLES.ADMIN;
 const {
  summaryStickyRef,
  itineraryRouteOptions,
  onPreviousLegsChange,
  visibleLegIndices,
  onVisibleLegIndicesChange,
  activeRouteQuoteId, quoteId,
    isSwitchingRouteOption, handleItineraryRouteOptionClick, itineraryPreference,
    scrollToVehicleList, scrollToHotelList, backToListHref,
 itinerary, isAgentLogin, handleDownloadPluckCard, setVoucherModal,handleOpenVoucher,
setIncidentalModal, modifyItineraryHref, handleDownloadInvoice,
overallTripCostWithHotels } = props;

const location = useLocation();
const navigate = useNavigate();

const dateRangeDates =
  itinerary.dateRange?.match(/\d{4}-\d{2}-\d{2}/g) ?? [];

const firstDayDate =
  typeof itinerary.days?.[0]?.date === "string"
    ? itinerary.days[0].date.trim().slice(0, 10)
    : "";

const lastDay =
  itinerary.days?.length
    ? itinerary.days[itinerary.days.length - 1]
    : undefined;

const lastDayDate =
  typeof lastDay?.date === "string"
    ? lastDay.date.trim().slice(0, 10)
    : "";

const itineraryStartDate =
  (/^\d{4}-\d{2}-\d{2}$/.test(firstDayDate)
    ? firstDayDate
    : dateRangeDates[0]) ?? "";

const itineraryEndDate =
  (/^\d{4}-\d{2}-\d{2}$/.test(lastDayDate)
    ? lastDayDate
    : dateRangeDates.length > 1
      ? dateRangeDates[dateRangeDates.length - 1]
      : "") ?? "";

const now = new Date();

const currentDate = `${now.getFullYear()}-${String(
  now.getMonth() + 1
).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

const hasValidItineraryDateRange =
  /^\d{4}-\d{2}-\d{2}$/.test(itineraryStartDate) &&
  /^\d{4}-\d{2}-\d{2}$/.test(itineraryEndDate) &&
  itineraryStartDate <= itineraryEndDate;

const isInvoiceEligible =
  hasValidItineraryDateRange &&
  itineraryStartDate >= INVOICE_ELIGIBILITY_START_DATE;

const shouldShowProformaInvoice =
  isInvoiceEligible &&
  currentDate >= itineraryStartDate &&
  currentDate <= itineraryEndDate;

const shouldShowTaxInvoice =
  isInvoiceEligible &&
  currentDate > itineraryEndDate;

const isExpiredItinerary =
  isItineraryDateExpired(itinerary);

const hasPreviousLeg =
  !props.embeddedLeg && Number(itinerary.continuedFromPlanId || 0) > 0;

const displayJourneyQuoteId =
  String(
    ((!props.embeddedLeg && !hasPreviousLeg) ? itinerary.continuationRootQuoteId : undefined) ||
      itinerary.quoteId ||
      "",
  ).trim();

const [previousLegCount, setPreviousLegCount] =
  useState(0);
const expandedPreviousLegIndices =
  visibleLegIndices === null
    ? Array.from({ length: previousLegCount }, (_, index) => index)
    : visibleLegIndices.filter(
        (index) => index >= 0 && index < previousLegCount
      );
const journeyState = location.state as {
  journeyLatestQuoteId?: string;
} | null;

const currentQuoteId = String(
  quoteId || itinerary.quoteId || ""
).trim();

const previousLegChainId = Number(
  itinerary.continuedFromPlanId || 0
);

useEffect(() => {
  setPreviousLegCount(0);
}, [currentQuoteId, previousLegChainId]);

const journeyLatestQuoteId = String(
  journeyState?.journeyLatestQuoteId || currentQuoteId
).trim();

return (
  <>
    {hasPreviousLeg && <ItineraryLegNavigation count={previousLegCount + 1} visible={visibleLegIndices} onChange={onVisibleLegIndicesChange} />}
    {hasPreviousLeg && (
  <PreviousLegHistory
    key={`${currentQuoteId}-${previousLegChainId}`}
    startPlanId={Number(itinerary.continuedFromPlanId)}
    journeyBackToListHref={backToListHref}
    rootQuoteId={displayJourneyQuoteId}
    selectedLegIndex={0}
    expandedLegIndices={expandedPreviousLegIndices}
    onLegCountChange={setPreviousLegCount}
    onPreviousLegsChange={(legs) => {
      onPreviousLegsChange?.(legs);
    }}
    showDetails={expandedPreviousLegIndices.length > 0}
    readOnly={props.hotelReadOnly}
  />
)}
    <div
      hidden={props.hideCurrentSummary === true}
      ref={summaryStickyRef}
      className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm"
    >
      <Card className="border-none shadow-none bg-white">
          <CardContent className="pt-4 pb-0">
  {itineraryRouteOptions.length > 1 && (
  <div className="mb-2 rounded-lg border border-[#f0d7ff] bg-[#fff7fd] px-3 py-2">
    <div className="max-h-[78px] overflow-y-auto pr-1">
      <div className="flex flex-wrap gap-1.5">
        {itineraryRouteOptions.map((route, index) => {
          const selectedRouteQuoteId =
            activeRouteQuoteId || quoteId || itinerary.quoteId;
          const isActive = route.quoteId === selectedRouteQuoteId;

          return (
            <button
              key={`${route.quoteId}-${index}`}
              type="button"
              disabled={isSwitchingRouteOption}
              onClick={() => handleItineraryRouteOptionClick(route.quoteId || "")}
              className={`min-w-[92px] px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                isActive
                  ? "bg-pink-500 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              } ${isSwitchingRouteOption ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              {route.label || `Route ${index + 1}`}
            </button>
          );
        })}
      </div>
    </div>
  </div>
)}

  {(props.legNumber || (hasPreviousLeg && previousLegCount > 0)) && (
    <div className="mb-1 flex items-center">
      <span className="rounded-md bg-[#fce7f3] px-2 py-0.5 text-xs font-semibold text-[#c12987]">Route {props.legNumber || previousLegCount + 1}</span>
    </div>
  )}
  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2">
              <h1 className="text-xl font-semibold text-[#4a4260] flex flex-wrap items-center gap-1">
                <span>Tour Itinerary Plan</span>
                <span className="text-[#6c6c6c]">(</span>
                {itineraryPreference === 2 && (
                  <>
                    <button
                      type="button"
                      onClick={scrollToVehicleList}
                      className="text-[#6c6c6c] hover:text-[#d546ab] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d546ab]/40 rounded disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:text-[#6c6c6c] disabled:no-underline"
                    title="Go to Transportation"
>
  Transportation
</button>
                    <span className="text-[#6c6c6c]">Only</span>                   
                  </>
                )}
                {itineraryPreference === 1 && (
                  <>
                    <button
                      type="button"
                      onClick={scrollToHotelList}
                      className="text-[#6c6c6c] hover:text-[#d546ab] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d546ab]/40 rounded"
                      title="Go to Hotel List"
                    >
                      Hotel
                    </button>
                    <span className="text-[#6c6c6c]">Only</span>
                  </>
                )}
                {itineraryPreference !== 1 && itineraryPreference !== 2 && (
                  <>
                    <button
  type="button"
  onClick={scrollToVehicleList}
  className="text-[#6c6c6c] hover:text-[#d546ab] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d546ab]/40 rounded disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:text-[#6c6c6c] disabled:no-underline"
  title="Go to Transportation"
>
  Transportation
</button>
                    <span className="text-[#6c6c6c]">+</span>
                    <button
                      type="button"
                      onClick={scrollToHotelList}
                      className="text-[#6c6c6c] hover:text-[#d546ab] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d546ab]/40 rounded"
                      title="Go to Hotel List"
                    >
                      Hotel
                    </button>
                  </>
                )}
                <span className="text-[#6c6c6c]">)</span>
              </h1>
              <div className="flex flex-wrap gap-2">
                {!compactAdmin && !props.embeddedLeg && !isAgentLogin && !itinerary.automaticOptimization?.enabled && <TripAdvisor key={currentQuoteId} quoteId={currentQuoteId} />}
                {!compactAdmin && !props.embeddedLeg && !isAgentLogin && !itinerary.automaticOptimization?.enabled && <DestinationStay key={`stay-${currentQuoteId}`} quoteId={currentQuoteId} />}
                {!props.improveSightseeingAction && ["queued", "running"].includes(itinerary.automaticOptimization?.run?.state ?? "") && (
                  <span role="status" className="text-sm text-muted-foreground">Optimizing sightseeing…</span>
                )}
                {!!itinerary.automaticOptimization?.run?.unresolved?.length && (
                  <div role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <p className="font-medium">The saved schedule still needs review</p>
                    {itinerary.automaticOptimization.run.unresolved.map(({ days, reason }) => (
                      <p key={days.join(",")}>{reason}</p>
                    ))}
                  </div>
                )}
                {props.improveSightseeingAction}
                <a href={backToListHref}>
                  <Button
                    variant="outline"
                    className="border-[#d546ab] text-[#d546ab] hover:bg-[#fdf6ff]"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to List
                  </Button>
                </a>

                {!props.embeddedLeg && itinerary.isConfirmed && (
                  <>
                      {!isAgentLogin && (
  <Button
    variant="outline"
    className="border-[#6f42c1] text-[#6f42c1] hover:bg-[#6f42c1] hover:text-white"
    onClick={() => void handleDownloadPluckCard()}
  >
    <CreditCard className="mr-2 h-4 w-4" />
    Download Pluck Card
  </Button>
)}

                   <Button
  variant="outline"
  className="border-[#28a745] text-[#28a745] hover:bg-[#28a745] hover:text-white"
  onClick={() => void handleOpenVoucher()}
>
 <FileText className="mr-2 h-4 w-4" />
{Number(itineraryPreference) === 1
  ? "Download Hotel Voucher"
  : Number(itineraryPreference) === 2
    ? "Download Transport Voucher"
    : isAgentLogin && Number(itineraryPreference) === 3
      ? "Download Detailed Voucher"
      : "Voucher Details"}
</Button>
                    {!isAgentLogin && (
  <Button
    variant="outline"
    className="border-[#fd7e14] text-[#fd7e14] hover:bg-[#fd7e14] hover:text-white"
    onClick={() => setIncidentalModal(true)}
  >
    <Plus className="mr-2 h-4 w-4" />
    Add Incidental Expenses
  </Button>
)}
                    <Link to={modifyItineraryHref}>
                      <Button
                        variant="outline"
                        className="border-[#dc3545] text-[#dc3545] hover:bg-[#dc3545] hover:text-white"
                      >
                       <Trash2 className="mr-2 h-4 w-4" />
                     Extend Trip
                      </Button>
                    </Link>
     {shouldShowTaxInvoice && (
  <Button
    variant="outline"
    className="border-[#17a2b8] text-[#17a2b8] hover:bg-[#17a2b8] hover:text-white"
    onClick={() => void handleDownloadInvoice("tax")}
  >
    <Receipt className="mr-2 h-4 w-4" />
    Invoice Tax
  </Button>
)}

{shouldShowProformaInvoice && (
  <Button
    variant="outline"
    className="border-[#fd7e14] text-[#fd7e14] hover:bg-[#fd7e14] hover:text-white"
    onClick={() => void handleDownloadInvoice("proforma")}
  >
    <FileText className="mr-2 h-4 w-4" />
    Invoice Proforma
  </Button>
)}
                  </>
                )}
              </div>
            </div>

            {/* Responsive two-row trip summary */}
            <div
              className="-mx-6 -mt-2 rounded-lg bg-[#eaf4ff]"
              aria-label="Trip summary"
            >
              <div className="grid gap-x-6 gap-y-2 px-4 py-3 text-sm text-[#6c6c6c] sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                <span className="shrink-0 text-lg font-bold text-[#d546ab] sm:text-xl">
  {displayJourneyQuoteId}
</span>

                  <span className="hidden h-6 w-px shrink-0 bg-[#e1dfe6] sm:block" aria-hidden="true" />

     <span className="flex min-w-0 items-center gap-2 font-semibold text-[#4a4260]">
  <Calendar className="h-5 w-5 shrink-0 text-[#6c6c6c]" />
  <span>{formatHeaderDateRange(itinerary.dateRange)}</span>
</span>

{(itinerary.nightCount !== undefined || itinerary.dayCount !== undefined) && (
  <span className="shrink-0 font-semibold text-[#4a4260]">
    ({itinerary.nightCount ?? 0} N, {itinerary.dayCount ?? 0} D)
  </span>
)}



</div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:justify-self-end">
                  <span className="flex items-center gap-2">
                    Adults
                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 font-semibold text-[#4a4260]">
                      {itinerary.adults}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    Child
                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 font-semibold text-[#4a4260]">
                      {itinerary.children}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    Infants
                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 font-semibold text-[#4a4260]">
                      {itinerary.infants}
                    </span>
                  </span>
                </div>

           {itineraryPreference !== 2 && (
  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
    {[
      ["Room Count", itinerary.roomCount],
      ["Extra Bed", itinerary.extraBed],
      ["Child with bed", itinerary.childWithBed],
      ["Child without bed", itinerary.childWithoutBed],
    ].map(([label, value]) => (
      <span key={String(label)} className="flex items-center gap-2">
        {label}
        <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 font-semibold text-[#4a4260]">
          {value}
        </span>
      </span>
    ))}
  </div>
)}

          <div className="flex flex-wrap items-center gap-3 md:justify-self-end">
  <span className="shrink-0 whitespace-nowrap text-left text-base font-medium text-[#4a4260] md:text-right">
    Overall Trip Cost :{" "}
    <span data-testid="overall-trip-cost" className="text-xl font-bold text-[#d546ab] sm:text-2xl">
      ₹ {overallTripCostWithHotels}
    </span>
  </span>

 {hasPreviousLeg &&
  journeyLatestQuoteId &&
  journeyLatestQuoteId !== currentQuoteId && (
    <button
      type="button"
      onClick={() =>
        navigate(
          `/itinerary-details/${encodeURIComponent(journeyLatestQuoteId)}`
        )
      }
      className="rounded-lg border border-[#efb7df] bg-white px-3 py-1.5 text-xs font-semibold text-[#c12987] hover:bg-[#fff5fb]"
    >
      Back to Latest Route
    </button>
  )}
</div>
              </div>
            </div>

            {isExpiredItinerary && (
              <div className="mb-3 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800" role="status">
                <span className="mr-2 rounded bg-slate-700 px-2 py-1 text-xs font-bold tracking-wide text-white">ARCHIVED</span>
                This itinerary has expired. Route times may be corrected; other editing and quotation confirmation are disabled.
              </div>
            )}

           </CardContent>
        </Card>
      </div>


    </>
  );
}

/** Keep original itinerary summary for every non-Travel Expert login. */
export function ItineraryHeader(props: ItineraryHeaderProps) {
  return isTravelExpertUIAccount()
    ? <TravelExpertItineraryHeader {...props} />
    : <StagingItineraryHeader {...props} />;
}
