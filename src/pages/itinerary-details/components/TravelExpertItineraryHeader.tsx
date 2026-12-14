// DVI_TE_INTERNATIONAL_UI_V2
import { useEffect as useDviPremiumEffect } from "react";
import { useLocation as useDviPremiumLocation } from "react-router-dom";
import { Map as PremiumMap, CarFront as PremiumCar, Hotel as PremiumHotel, Wallet as PremiumWallet, BedDouble as PremiumBed, CalendarDays as PremiumCalendar } from "lucide-react";
import "./travelExpertPremiumItinerary.css";
import { shouldShowTravelExpertInlineHeader } from "./travelExpertInlineHeaderPolicy";
import React, { useState } from "react";
import { Link } from "react-router-dom";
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

export function ItineraryHeader(props: ItineraryHeaderProps) {
  const premiumLocation = useDviPremiumLocation();
  const premiumLatest = premiumLocation.pathname.toLowerCase().startsWith("/itinerary-details/") &&
    (new URLSearchParams(premiumLocation.search).get("dviFrom") ?? "latest") === "latest" &&
    !props.itinerary.isConfirmed;
  const [premiumViewportWidth, setPremiumViewportWidth] = useState(
    typeof window === "undefined" ? 0 : window.innerWidth,
  );
  const inlineHeaderControls = shouldShowTravelExpertInlineHeader({
    isLatest: premiumLatest,
    // The inline desktop presentation is stable, not driven by scroll position.
    compact: true,
    viewportWidth: premiumViewportWidth,
    embeddedLeg: props.embeddedLeg,
    hideCurrentSummary: props.hideCurrentSummary,
  });

  useDviPremiumEffect(() => {
    const update = () => setPremiumViewportWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);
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
hotelReadOnly, overallTripCostWithHotels } = props;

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

// Keep summary edits on the existing validated itinerary modification flow.
const editSummaryField = (
  section: "rooms" | "dates",
  label: string,
  content: React.ReactNode,
) => {
  if (!props.canEditTripSummary || !premiumLatest || isExpiredItinerary ||
      props.embeddedLeg || props.hideCurrentSummary || !itinerary.planId ||
      !modifyItineraryHref || modifyItineraryHref === "#") return content;

  const separator = modifyItineraryHref.includes("?") ? "&" : "?";
  return (
    <Link
      to={`${modifyItineraryHref}${separator}dviEditSection=${section}`}
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-1 rounded-sm underline decoration-dotted underline-offset-2 hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500"
    >
      {content}
    </Link>
  );
};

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

  // DVI_TE_ACTIVE_DAY_V1 — section positions, not the sticky day-header positions.
  const [activeDayId, setActiveDayId] = useState<string | null>(null);
  useDviPremiumEffect(() => {
    if (!premiumLatest || props.embeddedLeg || props.hideCurrentSummary || hasPreviousLeg) return;
    const summary = summaryStickyRef.current;
    const main = summary?.closest(".dvi-mmt-main");
    if (!summary || !main) return;
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const boundary = Math.max(0, summary.getBoundingClientRect().bottom) + 16;
      const ids = new Set((itinerary.days ?? []).map(day => String(day.id)));
      const sections = Array.from(main.querySelectorAll<HTMLElement>('[data-dvi-premium-day="true"]'))
        .filter(header => header.dataset.dviPremiumPlan === String(itinerary.planId) &&
          ids.has(String(header.dataset.dviPremiumRouteId)))
        .map(header => ({ id: String(header.dataset.dviPremiumRouteId),
          rect: (header.closest("section") || header).getBoundingClientRect() }))
        .filter(item => item.rect.height > 0)
        .sort((a, b) => a.rect.top - b.rect.top);
      if (!sections.length) { setActiveDayId(null); return; }
      let current = sections[0].id;
      for (const section of sections) {
        if (section.rect.top <= boundary) current = section.id;
        else break;
      }
      // A short final day may be visible before its top can reach the sticky summary.
      const last = sections[sections.length - 1];
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2 &&
          last.rect.top < window.innerHeight && last.rect.bottom > boundary) current = last.id;
      setActiveDayId(previous => previous === current ? previous : current);
    };
    const schedule = () => {
      if (frame === null) frame = window.requestAnimationFrame(measure);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(summary);
    observer?.observe(main);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [premiumLatest, props.embeddedLeg, props.hideCurrentSummary, hasPreviousLeg,
    itinerary.days, itinerary.planId, summaryStickyRef]);
  const selectedDayId = itinerary.days?.some(day => String(day.id) === activeDayId)
    ? activeDayId : String(itinerary.days?.[0]?.id ?? "");

return (
  <>
    {hasPreviousLeg && (
      <div data-dvi-te-legs-right-v4="true" className="flex w-full justify-end px-4 pb-2 pt-1 sm:px-6">
        <ItineraryLegNavigation
          count={previousLegCount + 1}
          visible={visibleLegIndices}
          onChange={onVisibleLegIndicesChange}
        />
      </div>
    )}
    {hasPreviousLeg && (
  <PreviousLegHistory
    key={`${itinerary.quoteId}-${itinerary.continuedFromPlanId}`}
    startPlanId={Number(itinerary.continuedFromPlanId)}
    journeyBackToListHref={backToListHref}
    rootQuoteId={displayJourneyQuoteId}
    selectedLegIndex={0}
    expandedLegIndices={expandedPreviousLegIndices}
    onLegCountChange={setPreviousLegCount}
    onPreviousLegsChange={onPreviousLegsChange}
    showDetails={expandedPreviousLegIndices.length > 0}
    readOnly={hotelReadOnly}
  />
)}
    <div data-dvi-premium-summary={premiumLatest ? "true" : undefined} data-dvi-compact={inlineHeaderControls ? "true" : undefined}
      hidden={props.hideCurrentSummary === true}
      ref={summaryStickyRef}
      className="sticky top-0 md:top-[76px] z-40 bg-white/95 backdrop-blur-sm"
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
  <div data-dvi-te-confirmed-head-row="true" className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2">
              <h1 className="text-xl font-semibold text-[#4a4260] flex flex-wrap items-center gap-1">
{premiumLatest ? <><span className="dvi-premium-title-icon"><PremiumMap className="h-5 w-5" aria-hidden="true" /></span><span className={inlineHeaderControls ? "sr-only" : undefined}>Tour Itinerary Plan</span><span className="dvi-premium-inclusions">{itineraryPreference === 2 && (
                  <>
                    <button
                      type="button"
                      onClick={scrollToVehicleList}
                      className="text-[#6c6c6c] hover:text-[#d546ab] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d546ab]/40 rounded disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:text-[#6c6c6c] disabled:no-underline"
                    title="Go to Transportation"
><PremiumCar aria-hidden="true" /> Transportation</button>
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
                    ><PremiumHotel aria-hidden="true" /> Hotel</button>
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
><PremiumCar aria-hidden="true" /> Transportation</button>
                    <span className="text-[#6c6c6c]">+</span>
                    <button
                      type="button"
                      onClick={scrollToHotelList}
                      className="text-[#6c6c6c] hover:text-[#d546ab] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d546ab]/40 rounded"
                      title="Go to Hotel List"
                    ><PremiumHotel aria-hidden="true" /> Hotel</button>
                  </>
                )}</span></> : <>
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
              </>}
</h1>
              {inlineHeaderControls && (
                <div
                  data-dvi-te-inline-tools="true"
                  role="group"
                  aria-label="Booking ID and trip cost"
                  className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-2"
                >
                  <span data-dvi-te-inline-quote="true" aria-label="Booking ID">
                    {displayJourneyQuoteId}
                  </span>
                  <span
                    data-dvi-te-inline-cost="true"
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-pink-200 bg-pink-50 px-2.5 py-1.5 text-xs font-semibold text-[#824263]"
                  >
                    <PremiumWallet aria-hidden="true" className="h-4 w-4" />
                    Overall Trip Cost:
                    <strong data-testid="overall-trip-cost" className="text-sm font-extrabold tabular-nums text-[#ba2578]">
                      ₹ {overallTripCostWithHotels}
                    </strong>
                  </span>
                </div>
              )}
              <div data-dvi-te-confirmed-actions="true" className="flex flex-wrap gap-2">
                {props.improveSightseeingAction}
                {inlineHeaderControls && (
                  <div className="dvi-stable-trip-date" aria-label="Trip dates">
                    <PremiumCalendar aria-hidden="true" />
                    <span>{editSummaryField("dates", "Edit trip dates", <>
                      {formatHeaderDateRange(itinerary.dateRange)}
                      {(itinerary.nightCount !== undefined || itinerary.dayCount !== undefined) && (
                        <> ({itinerary.nightCount ?? 0} N, {itinerary.dayCount ?? 0} D)</>
                      )}
                    </>)}</span>
                  </div>
                )}
                <a href={backToListHref}>
                  <Button
                    variant="outline"
                    className="h-8 px-3 text-xs font-semibold border-[#d546ab] text-[#d546ab] hover:bg-[#fdf6ff]"
                  >
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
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
            {premiumLatest ? (<div className="dvi-premium-cards" aria-label="Trip summary" style={itineraryPreference === 2 ? ({ "--dvi-summary-columns": 2 } as React.CSSProperties) : undefined}>
      <section className="dvi-premium-card dvi-premium-trip"><div className="dvi-premium-label"><PremiumCalendar aria-hidden="true" /> Trip overview</div><div className="dvi-premium-trip-values">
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



</div></section>
      <section className="dvi-premium-card dvi-premium-price"><div className="dvi-premium-label"><PremiumWallet aria-hidden="true" /> Overall trip cost</div><div className="dvi-premium-cost-value"><div className="flex min-w-0 flex-wrap items-center gap-3 xl:justify-self-center">
  <span className="shrink-0 whitespace-nowrap text-left text-base font-medium text-[#4a4260] xl:text-center">
    Overall Trip Cost :{" "}
    <span data-testid={inlineHeaderControls ? undefined : "overall-trip-cost"} className="text-xl font-bold text-[#d546ab] sm:text-2xl">
      ₹ {overallTripCostWithHotels}
    </span>
  </span>


</div></div><div className="dvi-premium-guests"><div className="flex flex-wrap items-center gap-x-3 gap-y-2 xl:justify-self-end">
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
                </div></div></section>
      {itineraryPreference !== 2 && <section className="dvi-premium-card dvi-premium-rooms"><div className="dvi-premium-label"><PremiumBed aria-hidden="true" /> Rooms &amp; beds</div><div className="dvi-premium-rooms-values">{itineraryPreference !== 2 && (
  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 xl:col-span-3">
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
)}</div></section>}
    </div>) : (<div
              className="-mx-6 -mt-2 rounded-lg bg-[#eaf4ff]"
              aria-label="Trip summary"
            >
              <div className="grid gap-x-6 gap-y-2 px-4 py-3 text-sm text-[#6c6c6c] sm:px-6 xl:grid-cols-[minmax(0,1fr)_auto_auto] xl:items-center xl:gap-x-4">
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

          <div className="flex min-w-0 flex-wrap items-center gap-3 xl:justify-self-center">
  <span className="shrink-0 whitespace-nowrap text-left text-base font-medium text-[#4a4260] xl:text-center">
    Overall Trip Cost :{" "}
    <span data-testid="overall-trip-cost" className="text-xl font-bold text-[#d546ab] sm:text-2xl">
      ₹ {overallTripCostWithHotels}
    </span>
  </span>


</div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 xl:justify-self-end">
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
  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 xl:col-span-3">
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


              </div>
            </div>)}
    {premiumLatest && !props.embeddedLeg && !props.hideCurrentSummary && (
    <div className="dvi-v8-jump-row">

    {premiumLatest && !props.embeddedLeg && !props.hideCurrentSummary && !hasPreviousLeg && (itinerary.days?.length ?? 0) > 1 && (
      <nav className="dvi-premium-day-nav" aria-label="Jump to itinerary day">
        <span>Jump to day</span>
        <div className="dvi-premium-day-nav-items">
          {itinerary.days.map((routeDay) => (
            <button key={routeDay.id} type="button"
              aria-current={selectedDayId === String(routeDay.id) ? "step" : undefined}
              onClick={() => {
              const target = Array.from(document.querySelectorAll<HTMLElement>("[data-dvi-premium-day=true]")).find((element) =>
                element.dataset.dviPremiumPlan === String(itinerary.planId) && element.dataset.dviPremiumRouteId === String(routeDay.id));
              if (!target) return;
              setActiveDayId(String(routeDay.id));
              const section = target.closest("section") || target;
              const stableRoot = target.closest('[data-dvi-stable-itinerary="true"]');
              const hero = stableRoot?.querySelector<HTMLElement>(".dvi-mmt-hero");
              const summary = props.summaryStickyRef.current;
              const summaryStyle = summary ? window.getComputedStyle(summary) : undefined;
              // Reserve the pinned summary's full height even before it reaches the top.
              const offset = stableRoot
                ? (summary && summaryStyle?.position === "sticky"
                    ? summary.getBoundingClientRect().height + (Number.parseFloat(summaryStyle.top) || 0)
                    : hero && window.getComputedStyle(hero).position === "sticky"
                      ? hero.getBoundingClientRect().height : 0)
                : summary?.getBoundingClientRect().bottom ?? 0;
              const top = section.getBoundingClientRect().top + window.scrollY - Math.max(0, offset) - 10;
              window.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            }} aria-label={"Jump to Day " + routeDay.dayNumber}>Day {routeDay.dayNumber}</button>
          ))}
        </div>
      </nav>
    )}
    {inlineHeaderControls && itineraryPreference !== 2 && (
      <div className="dvi-v8-room-inline" aria-label="Rooms and beds summary">
        {[
          ["Room Count", itinerary.roomCount],
          ["Extra Bed", itinerary.extraBed],
          ["Child with bed", itinerary.childWithBed],
          ["Child without bed", itinerary.childWithoutBed],
        ].map(([label, value]) => (
          <span className="dvi-v8-room-chip" key={String(label)}>
            {editSummaryField("rooms", `Edit ${label}: ${value}`, <>
              <span className="dvi-v8-room-label">{label}</span>
              <strong className="dvi-v8-room-value">{value}</strong>
            </>)}
          </span>
        ))}
      </div>
    )}
    {inlineHeaderControls && (
      <div className="dvi-stable-trip-meta" aria-label="Guest counts">
        <span>{editSummaryField("rooms", `Edit adults: ${itinerary.adults}`, <>Adults <strong>{itinerary.adults}</strong></>)}</span>
        <span>{editSummaryField("rooms", `Edit children: ${itinerary.children}`, <>Child <strong>{itinerary.children}</strong></>)}</span>
        <span>{editSummaryField("rooms", `Edit infants: ${itinerary.infants}`, <>Infants <strong>{itinerary.infants}</strong></>)}</span>
      </div>
    )}
    </div>
    )}

            {isExpiredItinerary && (
              <div className="mb-3 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800" role="status">
                <span className="mr-2 rounded bg-slate-700 px-2 py-1 text-xs font-bold tracking-wide text-white">ARCHIVED</span>
                This itinerary has expired. Persisted database details are shown for reference; editing and quotation confirmation are disabled.
              </div>
            )}

           </CardContent>
        </Card>
      </div>

    </>
  );
}
