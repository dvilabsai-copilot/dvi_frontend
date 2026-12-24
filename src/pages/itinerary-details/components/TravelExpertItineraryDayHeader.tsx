// DVI_TE_INTERNATIONAL_UI_V2
import React from "react";
import { useLocation } from "react-router-dom";
import { LatestItineraryViaRouteButton } from "./LatestItineraryViaRouteButton";
import { shouldDisableEarlyMorningViaRoutes } from "@/pages/CreateItinerary/helpers/transportEarlyArrival";
import { parseDisplayTimeToHms } from "../utils/timeline.utils";
import { ArrowRight, Calendar, Clock, Edit, FileText, MapPin, Plus, Route, Trash2, Utensils } from "lucide-react";
import { RebuildRouteAction, SmartAddAction } from "./SmartAddDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TimePickerPopover } from "@/components/itinerary/TimePickerPopover";
import { formatHeaderDate } from "../utils/timeline.utils";
import { getDayOneHotelCheckinDisplay } from "../utils/dayOneHotelCheckinDisplay";
import { FinalDepartureTimeControl } from "./FinalDepartureTimeControl";

export interface ItineraryDayHeaderProps { context: Record<string, any>; }

export const ItineraryDayHeader: React.FC<ItineraryDayHeaderProps> = ({
  context,
}) => {
  const {
    day,
    itinerary,
    dayDisplayOffset = 0,
    summaryStickyHeight,
    routeNeedsRebuild,
    dayHasManualOverride,
    dayHasSmartAddManual,
    isRebuilding,
    handleRebuildRoute,
    handleUpdateRouteTimesDirect,
    canShowGuideActionButton,
    openSourcePreview,
    canShowAddHotspotButton,
    openAddHotspotModal,
    addHotspotCta,
    addHotspotLocationName,
    readOnly,
    routeTimeReadOnly = readOnly,
    isWholeItineraryGuideMode,
    handleWholeItineraryGuideClick,
    handleAddGuideClick,
    currentGuideAssignment,
    guestFoodPreferenceText,
    intercityDistance,
    openGuideModal,
    setDeleteGuideModal,
  } = context;

  const displayDayNumber = Number(day.dayNumber) + Number(dayDisplayOffset);
  const itineraryPreference = Number(
    itinerary?.itineraryPreference ??
    itinerary?.itinerary_preference ??
    0
  );

  const shouldShowFoodPreference =
    itineraryPreference === 1 ||
    itineraryPreference === 3;

  // DVI_TE_COMPACT_FOOD_BADGE_20261106: short visual label, no data changes.
  const foodPreferenceValue = String(guestFoodPreferenceText ?? "").trim();
  const compactFoodPreferenceLabel = /^vegetarian$/i.test(foodPreferenceValue)
    ? "Veg"
    : /^non[-\s]?vegetarian$/i.test(foodPreferenceValue)
      ? "Non-Veg"
      : foodPreferenceValue;

  const lastDayNumber = Math.max(
    ...(itinerary?.days ?? []).map((d: any) => Number(d.dayNumber || 0)),
    0,
  );
  const hotelCheckinDisplay = getDayOneHotelCheckinDisplay(day, lastDayNumber);
  const location = useLocation();
  const premiumLatest = location.pathname.toLowerCase().startsWith("/itinerary-details/") &&
    (new URLSearchParams(location.search).get("dviFrom") ?? "latest") === "latest" && !itinerary?.isConfirmed;
  const canEditViaRoutes =
    location.pathname.toLowerCase().startsWith("/itinerary-details/") &&
    (new URLSearchParams(location.search).get("dviFrom") ?? "latest") === "latest" &&
    !readOnly && !isRebuilding &&
    itinerary?.isConfirmed !== true &&
    Number(itinerary?.confirmed_itinerary_plan_ID || 0) === 0 &&
    [2, 3].includes(itineraryPreference) &&
    Number(itinerary?.planId) > 0 && Number(day.id) > 0 &&
    Boolean(day.departure && day.arrival) &&
    !shouldDisableEarlyMorningViaRoutes({
      day: Number(day.dayNumber),
      startTime: parseDisplayTimeToHms(String(day.startTime || "")),
      source: String(day.departure || ""),
      next: String(day.arrival || ""),
    });

  return (
<div data-dvi-premium-day={premiumLatest ? "true" : undefined} data-dvi-premium-plan={premiumLatest ? String(itinerary.planId) : undefined} data-dvi-premium-route-id={premiumLatest ? String(day.id) : undefined}
  id={`${context.anchorPrefix || ""}itinerary-day-${day.dayNumber}`}
  data-day-number={day.dayNumber}
  className="pointer-events-none sticky z-20 mx-0 mb-3 mt-1 max-w-full rounded-xl border border-[#e5e7eb] bg-[#fff0fc] px-4 py-2 shadow-sm sm:pl-5 sm:pr-2 xl:w-full"
  style={{ top: `${Math.max(summaryStickyHeight + 4, 4)}px` }}
>
  <div className="pointer-events-auto grid w-full min-w-0 grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_auto] xl:w-full xl:max-w-full xl:grid-cols-[max-content_minmax(0,1fr)_max-content_max-content_max-content] xl:items-center xl:gap-x-2 dvi-premium-day-grid">
    {/* Row 1: day/date and centered route; row 2 actions are placed below via grid */}
    <div className="contents">
      <div className="order-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-[#242133] xl:col-start-1 xl:row-start-1 xl:flex-nowrap xl:gap-x-2 dvi-day-meta">
        <div className="flex items-center gap-3 dvi-day-label">
          <Calendar className="h-6 w-6 shrink-0 text-[#d546ab]" />
        <h3 className="whitespace-nowrap text-base font-bold">
  DAY {displayDayNumber}
</h3>
        </div>

        <span className="hidden h-8 w-px bg-[#e1dfe6] sm:block" aria-hidden="true" />
        <span className="whitespace-nowrap text-sm font-semibold sm:text-base xl:text-sm">
          {formatHeaderDate(day.date)}
        </span>
        <RebuildRouteAction
          workflow={context.smartAdd}
          route={Number(day.id)}
          day={displayDayNumber}
          readOnly={!!readOnly}
          rebuilding={!!isRebuilding}
          hasSmartAddVisits={!!dayHasSmartAddManual}
          rebuild={routeNeedsRebuild === day.id || day.needsRebuild === true || dayHasManualOverride
            ? () => handleRebuildRoute(itinerary.planId, day.id) : undefined}
        />
      </div>

      <div className="contents">
        <div className="order-3 flex min-h-8 w-fit flex-wrap items-center gap-1.5 rounded-full border border-[#e5d9f2] bg-white px-2 shadow-sm xl:col-start-3 xl:row-start-1 xl:justify-self-center dvi-day-times">
          <Clock className="h-5 w-5 shrink-0 text-[#d546ab]" />
          <Popover open={routeTimeReadOnly || day.dayNumber === lastDayNumber ? false : undefined}>
            <PopoverTrigger asChild>
              <button
                type="button" disabled={routeTimeReadOnly || day.dayNumber === lastDayNumber}
                className="whitespace-nowrap text-sm font-semibold text-[#242133] hover:text-[#d546ab]"
              >
                <span className="mr-1 text-xs font-medium text-[#625a70]">Day Start</span>
                {day.startTime}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <TimePickerPopover
                value={day.startTime}
                label="Day Start Time"
                onSave={async (newTime) => {
                  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
                  await handleUpdateRouteTimesDirect(
                    itinerary.planId || 0,
                    day.id,
                    day.dayNumber,
                    newTime,
                    day.endTime,
                    "ROUTE_START"
                  );
                }}
              />
            </PopoverContent>
          </Popover>

          <ArrowRight className="h-4 w-4 shrink-0 text-[#d546ab]" />

          <Popover open={routeTimeReadOnly || day.dayNumber === lastDayNumber ? false : undefined}>
            <PopoverTrigger asChild>
              <button
                type="button" disabled={routeTimeReadOnly || day.dayNumber === lastDayNumber}
                className="whitespace-nowrap text-sm font-semibold text-[#242133] hover:text-[#d546ab]"
              >
                <span className="mr-1 text-xs font-medium text-[#625a70]">Day end</span>{day.endTime}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <TimePickerPopover
                value={day.endTime}
                label={day.dayNumber === lastDayNumber ? "Day End Time" : "End Time"}
                onSave={async (newTime) => {
                  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
                  await handleUpdateRouteTimesDirect(
                    itinerary.planId || 0,
                    day.id,
                    day.dayNumber,
                    day.startTime,
                    newTime,
                    "ROUTE_END"
                  );
                }}
              />
            </PopoverContent>
             </Popover>


          <FinalDepartureTimeControl
            day={day}
            planId={itinerary.planId || 0}
            isFinalDay={day.dayNumber === lastDayNumber}
            readOnly={routeTimeReadOnly}
            disabled={isRebuilding}
            onSave={handleUpdateRouteTimesDirect}
          />

        </div>

        <div className="order-4 flex shrink-0 flex-wrap items-center gap-2 xl:col-start-4 xl:row-start-1 xl:justify-self-end xl:flex-nowrap xl:gap-1.5 dvi-day-actions">
        {!canShowGuideActionButton && (<Button
          size="sm"
          variant="outline"
          onClick={() => void openSourcePreview(day.dayNumber)}
          className="h-8 rounded-xl border-slate-200 bg-slate-50 px-2.5 font-semibold text-[#242133] hover:bg-slate-100"
        >
          <FileText className="mr-2 h-4 w-4" />
          Learn
        </Button>)}

        {canShowAddHotspotButton && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-xl border-[#d546ab] px-3 text-sm font-semibold text-[#d546ab] hover:bg-[#fdf6ff]"
            onClick={() =>
              openAddHotspotModal(
                itinerary.planId || 0,
                day.id,
                addHotspotCta?.locationId || 0,
                addHotspotLocationName,
                addHotspotCta?.anchorType === "after_travel" &&
                  Number.isInteger(Number(addHotspotCta.anchorIndex))
                  ? {
                      anchorType: "after_travel",
                      anchorIndex: Number(addHotspotCta.anchorIndex),
                      anchorFrom: addHotspotCta?.anchorFrom,
                      anchorTo: addHotspotCta?.anchorTo,
                      anchorTimeRange: addHotspotCta?.anchorTimeRange,
                    }
                  : null
              )
            }
          >
            Add Hotspot
          </Button>
        )}

        {!readOnly && canShowAddHotspotButton && context.smartAdd && (
          <SmartAddAction workflow={context.smartAdd} route={Number(day.id)} day={displayDayNumber} disabled={!!isRebuilding} />
        )}

        {!readOnly && canShowGuideActionButton && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-xl border-[#d546ab] px-3 text-sm font-semibold text-[#d546ab] hover:bg-[#fdf6ff]"
            onClick={() => {
              if (isWholeItineraryGuideMode) {
                handleWholeItineraryGuideClick();
                return;
              }

              handleAddGuideClick(day);
            }}
          >
            {currentGuideAssignment ? <Edit className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}
            {currentGuideAssignment ? "Edit Guide" : "Add Guide"}
          </Button>
        )}

        </div>
      </div>
    </div>

    <div className="contents">


        {canShowGuideActionButton && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void openSourcePreview(day.dayNumber)}
            className="order-6 h-8 w-fit rounded-xl border-slate-200 bg-slate-50 px-4 font-semibold text-[#242133] hover:bg-slate-100 xl:col-start-2 xl:row-start-2 xl:justify-self-start dvi-day-learn"
          >
            <FileText className="mr-2 h-4 w-4" />
                Learn
          </Button>
        )}

                <div className={`dvi-day-route order-2 flex min-w-0 flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-[#242133] xl:col-start-2 xl:row-start-1 xl:w-full xl:justify-start ${canEditViaRoutes ? "xl:flex-wrap" : "xl:flex-nowrap xl:overflow-hidden xl:whitespace-nowrap"}`}>
        <span className="flex min-w-0 items-center gap-1.5 font-semibold" title={String(day.departure ?? "")}>
          <MapPin className="h-5 w-5 shrink-0 text-[#d546ab]" />
          <span className="min-w-0 truncate">{day.departure}</span>
        </span>

        <ArrowRight className="h-4 w-4 shrink-0 text-[#d546ab]" />

        {premiumLatest ? (
          canEditViaRoutes ? (
            <><div className={day.viaRoutes?.length ? "dvi-premium-via-chip" : "inline-flex min-w-0 max-w-full"}>
              {day.viaRoutes?.length > 0 && <span title={day.viaRoutes.map((v: {name:string}) => v.name).join(", ")}>{day.viaRoutes.map((v: {name:string}) => v.name).join(" → ")}</span>}
              <LatestItineraryViaRouteButton key={`${itinerary.planId}:${day.id}`} planId={Number(itinerary.planId)} day={day} />
            </div><ArrowRight className="h-4 w-4 shrink-0 text-[#d546ab]" /></>
          ) : day.viaRoutes?.length > 0 ? (
            <><span className="min-w-0 font-medium text-[#4a4260]" title={day.viaRoutes.map((v: {name:string}) => v.name).join(", ")}>{day.viaRoutes.map((v: {name:string}) => v.name).join(" → ")}</span><ArrowRight className="h-4 w-4 shrink-0 text-[#d546ab]" /></>
          ) : null
        ) : (<>{day.viaRoutes && day.viaRoutes.length > 0 && (
          <>
            <span
              className="min-w-0 truncate text-[#4a4260]"
              title={day.viaRoutes.map((v) => v.name).join(", ")}
            >
              {day.viaRoutes.map((v) => v.name).join(", ")}
            </span>
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6c6c6c]" />
          </>
        )}

        {!canEditViaRoutes && day.viaRoutes && day.viaRoutes.length > 0 && (
          <span className="hidden h-6 w-px bg-[#e1dfe6] sm:block" aria-hidden="true" />
        )}
        {canEditViaRoutes && (
          <>
            <LatestItineraryViaRouteButton
              key={`${itinerary.planId}:${day.id}`}
              planId={Number(itinerary.planId)}
              day={day}
            />
            <ArrowRight className="h-4 w-4 shrink-0 text-[#d546ab]" />
          </>
        )}
        </>)}
        <span className="min-w-0 max-w-[125px] truncate font-medium" title={String(day.arrival ?? "")}>{day.arrival}</span>
      </div>

      <div className="order-5 flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap xl:col-start-5 xl:row-start-1 xl:justify-self-end dvi-day-metrics">
        <span className="flex h-8 items-center gap-2 rounded-xl bg-[#d546ab] px-2.5 text-sm font-bold text-white">
          <Route className="h-4 w-4 shrink-0" />
          {day.timelineDistance ?? intercityDistance}
        </span>
        {shouldShowFoodPreference && Boolean(compactFoodPreferenceLabel) && (
          <span
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#f3a6d7] bg-[#fff0fc] px-2.5 text-xs font-bold text-[#d546ab]"
            title={`Food Preference: ${foodPreferenceValue}`}
          >
            <Utensils className="h-4 w-4 shrink-0" />
            {compactFoodPreferenceLabel}
          </span>
        )}
      </div>
      {hotelCheckinDisplay && (
        <span
          className="order-7 flex items-center whitespace-nowrap text-xs font-medium text-[#625a70] xl:col-start-3 xl:row-start-2 xl:justify-self-start dvi-day-checkin"
          title="Scheduled hotel check-in"
        >
          Hotel check-in: {hotelCheckinDisplay.time}
          {hotelCheckinDisplay.nextDay ? " (next day)" : ""}
        </span>
      )}
    </div>
  </div>
</div>

  );
};
