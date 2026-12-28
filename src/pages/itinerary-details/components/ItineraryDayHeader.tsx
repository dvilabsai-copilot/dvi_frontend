import { getAuthenticatedRoleId, isTravelExpertUIAccount } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import { ItineraryDayHeader as TravelExpertItineraryDayHeader } from "./TravelExpertItineraryDayHeader";
import React from "react";
import { ArrowRight, Calendar, Clock, Edit, FileText, MapPin, Plus, Route, Trash2, Utensils } from "lucide-react";
import { RebuildRouteAction, SmartAddAction } from "./SmartAddDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TimePickerPopover } from "@/components/itinerary/TimePickerPopover";
import { formatHeaderDate } from "../utils/timeline.utils";
import { getDayOneHotelCheckinDisplay } from "../utils/dayOneHotelCheckinDisplay";
import { FinalDepartureTimeControl } from "./FinalDepartureTimeControl";
import { AutomaticHotspotPreview } from "./AutomaticHotspotPreview";
import { DailyOptimization } from "./DailyOptimization";
import type { ItinerarySegment } from "../itinerary-details.types";
export interface ItineraryDayHeaderProps { context: Record<string, any>; }

const StagingItineraryDayHeader: React.FC<ItineraryDayHeaderProps> = ({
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

  const lastDayNumber = Math.max(
    ...(itinerary?.days ?? []).map((d: any) => Number(d.dayNumber || 0)),
    0,
  );

  const hotelCheckinDisplay = getDayOneHotelCheckinDisplay(day, lastDayNumber);
  const compactAdmin = getAuthenticatedRoleId() === USER_ROLES.ADMIN;
  const firstTravel = (day.segments as ItinerarySegment[] | undefined)?.find(
    (segment) => segment.type === "travel",
  );
  const driveStart = firstTravel?.type === "travel"
    ? firstTravel.timeRange?.match(/^\s*(\d{1,2}:\d{2}(?::\d{2})?\s*[AP]M)\s*(?:-|–|->)/i)?.[1]
    : undefined;
  const normalizeTime = (value: unknown) =>
    String(value ?? "").replace(/\s+/g, "").replace(/^0/, "").toUpperCase();
  const firstDriveTime = driveStart && normalizeTime(driveStart) !== normalizeTime(day.startTime)
    ? driveStart
    : undefined;

  const dayDate = (
<div className={compactAdmin ? "flex shrink-0 flex-nowrap items-center gap-2 whitespace-nowrap text-[#242133]" : "order-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-[#242133] lg:col-start-1 lg:row-start-1"}>
        <div className={compactAdmin ? "flex shrink-0 items-center gap-1.5" : "flex items-center gap-3"}>
          <Calendar className={compactAdmin ? "h-5 w-5 shrink-0 text-[#d546ab]" : "h-6 w-6 shrink-0 text-[#d546ab]"} />
         <h3 className={compactAdmin ? "whitespace-nowrap text-sm font-bold" : "whitespace-nowrap text-base font-bold"}>
  DAY {displayDayNumber}
</h3>
        </div>

        <span className={compactAdmin ? "h-5 w-px shrink-0 bg-[#e1dfe6]" : "hidden h-8 w-px bg-[#e1dfe6] sm:block"} aria-hidden="true" />
        <span className={compactAdmin ? "whitespace-nowrap text-sm font-semibold" : "whitespace-nowrap text-sm font-semibold sm:text-base"}>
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
  );

  const timings = (
<div className={compactAdmin ? "flex min-h-8 min-w-0 max-w-full flex-wrap items-center gap-1 whitespace-nowrap rounded-full border border-[#e5d9f2] bg-white px-2 py-0.5 shadow-sm" : "order-4 flex min-h-8 w-fit flex-wrap items-center gap-3 rounded-full border border-[#e5d9f2] bg-white px-4 shadow-sm lg:col-start-3 lg:row-start-2 lg:justify-self-center"}>
          <Clock className={compactAdmin ? "h-4 w-4 shrink-0 text-[#d546ab]" : "h-5 w-5 shrink-0 text-[#d546ab]"} />
          <Popover open={routeTimeReadOnly || day.dayNumber === lastDayNumber ? false : undefined}>
            <PopoverTrigger asChild>
              <button
                type="button" disabled={routeTimeReadOnly || day.dayNumber === lastDayNumber}
                className={compactAdmin ? "whitespace-nowrap text-xs font-semibold text-[#242133] hover:text-[#d546ab]" : "whitespace-nowrap text-sm font-semibold text-[#242133] hover:text-[#d546ab]"}
              >
                <span className={compactAdmin ? "mr-1 text-[11px] font-medium text-[#625a70]" : "mr-1 text-xs font-medium text-[#625a70]"}>Day Start</span>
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

          <ArrowRight className={compactAdmin ? "h-3 w-3 shrink-0 text-[#d546ab]" : "h-4 w-4 shrink-0 text-[#d546ab]"} />

          <Popover open={routeTimeReadOnly || day.dayNumber === lastDayNumber ? false : undefined}>
            <PopoverTrigger asChild>
           <button
  type="button" disabled={routeTimeReadOnly || day.dayNumber === lastDayNumber}
  title="Edit route end time"
  className={compactAdmin ? "whitespace-nowrap text-xs font-semibold text-[#242133] hover:text-[#d546ab]" : "whitespace-nowrap text-sm font-semibold text-[#242133] hover:text-[#d546ab]"}
>
  <span className={compactAdmin ? "mr-1 text-[11px] font-medium text-[#625a70]" : "mr-1 text-xs font-medium text-[#625a70]"}>Day end</span>{day.endTime}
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


          {compactAdmin && firstDriveTime && (
            <span className="shrink-0 whitespace-nowrap border-l border-[#e5d9f2] pl-1.5 text-[11px] font-medium text-[#625a70]"
              title="First scheduled travel segment">
              First drive: <span className="font-semibold text-[#242133]">{firstDriveTime}</span>
            </span>
          )}

          <FinalDepartureTimeControl
            day={day}
            planId={itinerary.planId || 0}
            isFinalDay={day.dayNumber === lastDayNumber}
            readOnly={routeTimeReadOnly}
            disabled={isRebuilding}
            onSave={handleUpdateRouteTimesDirect}
          />

          {hotelCheckinDisplay && (
            <span
              className={compactAdmin ? "shrink-0 whitespace-nowrap border-l border-[#e5d9f2] pl-1.5 text-[11px] font-medium text-[#625a70]" : "ml-2 whitespace-nowrap border-l border-[#e5d9f2] pl-3 text-xs font-medium text-[#625a70]"}
              title="Scheduled hotel check-in"
            >
              Hotel check-in: {hotelCheckinDisplay.time}
              {hotelCheckinDisplay.nextDay ? " (next day)" : ""}
            </span>
          )}
        </div>
  );

  const actions = (
<div className={compactAdmin ? "ml-auto flex min-w-0 max-w-full flex-wrap items-center gap-1.5 whitespace-nowrap" : "order-5 flex flex-wrap items-center gap-3 lg:col-start-4 lg:row-start-2 lg:justify-self-end"}>
        {!compactAdmin && !readOnly && !itinerary?.automaticOptimization?.enabled && <AutomaticHotspotPreview quoteId={String(itinerary?.quoteId || "")} day={day.dayNumber} />}
        {!compactAdmin && !readOnly && !itinerary?.automaticOptimization?.enabled && <DailyOptimization key={`${itinerary?.quoteId}-${day.dayNumber}`} quoteId={String(itinerary?.quoteId || "")} day={day.dayNumber} />}
        {(!compactAdmin && !canShowGuideActionButton) && (<Button
          size="sm"
          variant="outline"
          onClick={() => void openSourcePreview(day.dayNumber)}
          className={compactAdmin ? "h-8 shrink-0 rounded-xl border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-[#242133] hover:bg-slate-100" : "h-8 rounded-xl border-slate-200 bg-slate-50 px-4 font-semibold text-[#242133] hover:bg-slate-100"}
        >
          <FileText className={compactAdmin ? "mr-1 h-3.5 w-3.5" : "mr-2 h-4 w-4"} />
          Learn
        </Button>)}

        {canShowAddHotspotButton && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={compactAdmin ? "h-8 shrink-0 rounded-xl border-[#d546ab] px-2.5 text-xs font-semibold text-[#d546ab] hover:bg-[#fdf6ff]" : "h-8 rounded-xl border-[#d546ab] px-5 text-sm font-semibold text-[#d546ab] hover:bg-[#fdf6ff]"}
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
            className={compactAdmin ? "h-8 shrink-0 rounded-xl border-[#d546ab] px-2.5 text-xs font-semibold text-[#d546ab] hover:bg-[#fdf6ff]" : "h-8 rounded-xl border-[#d546ab] px-5 text-sm font-semibold text-[#d546ab] hover:bg-[#fdf6ff]"}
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
  );

  const foodPreference = (
shouldShowFoodPreference && (
  <div className={compactAdmin ? "flex min-w-0 max-w-full items-center gap-0.5 whitespace-nowrap text-[10px]" : "order-1 flex shrink-0 items-center gap-2 text-sm lg:col-start-1 lg:row-start-2"}>
    <Utensils className={compactAdmin ? "h-3.5 w-3.5 shrink-0 text-[#d546ab]" : "h-5 w-5 text-[#d546ab]"} />

    <span className="font-semibold text-[#d546ab]">
      Food Preference:
    </span>

    <span className={compactAdmin ? "min-w-0 truncate font-medium" : "font-medium"} title={compactAdmin ? String(guestFoodPreferenceText ?? "") : undefined}>
      {guestFoodPreferenceText}
    </span>
  </div>
)
  );

  const guideLearn = (
(compactAdmin || canShowGuideActionButton) && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void openSourcePreview(day.dayNumber)}
            className={compactAdmin ? "h-8 shrink-0 rounded-xl border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-[#242133] hover:bg-slate-100" : "order-2 h-8 w-fit rounded-xl border-slate-200 bg-slate-50 px-4 font-semibold text-[#242133] hover:bg-slate-100 lg:col-start-2 lg:row-start-2 lg:justify-self-start"}
          >
            <FileText className="mr-2 h-4 w-4" />
                Learn
          </Button>
        )
  );

  const route = (
<div className={compactAdmin ? "flex min-w-0 flex-[1_1_12rem] flex-nowrap items-center justify-center gap-2 whitespace-nowrap text-sm text-[#242133]" : "order-2 flex min-w-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-[#242133] lg:col-start-3 lg:row-start-1 lg:w-full"}>
        <span className={compactAdmin ? "flex min-w-0 items-center gap-1.5 font-semibold" : "flex shrink-0 items-center gap-2 font-semibold"} title={compactAdmin ? String(day.departure ?? "") : undefined}>
          <MapPin className={compactAdmin ? "h-4 w-4 shrink-0 text-[#d546ab]" : "h-5 w-5 text-[#d546ab]"} />
          {compactAdmin ? <span className="truncate">{day.departure}</span> : day.departure}
        </span>

        <ArrowRight className="h-4 w-4 shrink-0 text-[#d546ab]" />

        {day.viaRoutes && day.viaRoutes.length > 0 && (
          <>
            <span
              className={compactAdmin ? "min-w-0 truncate text-[#4a4260]" : "min-w-0 text-[#4a4260]"}
              title={day.viaRoutes.map((v) => v.name).join(", ")}
            >
              {day.viaRoutes.map((v) => v.name).join(", ")}
            </span>
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6c6c6c]" />
          </>
        )}

        {day.viaRoutes && day.viaRoutes.length > 0 && (
          <span className={compactAdmin ? "h-4 w-px shrink-0 bg-[#e1dfe6]" : "hidden h-6 w-px bg-[#e1dfe6] sm:block"} aria-hidden="true" />
        )}
        <span className={compactAdmin ? "min-w-0 truncate font-medium" : "shrink-0 font-medium"} title={compactAdmin ? String(day.arrival ?? "") : undefined}>{day.arrival}</span>
      </div>
  );

  const distance = (
<span className={compactAdmin ? "flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#d546ab] px-3 text-sm font-bold text-white" : "order-2 flex h-8 w-fit items-center gap-2 whitespace-nowrap rounded-xl bg-[#d546ab] px-5 text-sm font-bold text-white lg:col-start-4 lg:row-start-1 lg:justify-self-end"}>
        <Route className="h-4 w-4" />
        {day.timelineDistance ?? intercityDistance}
      </span>
  );

  return (
<div
  id={`${context.anchorPrefix || ""}itinerary-day-${day.dayNumber}`}
  data-day-number={day.dayNumber}
  className={compactAdmin ? "pointer-events-none sticky z-20 mx-0 mb-2 mt-1 rounded-xl border border-[#e5e7eb] bg-[#fff0fc] px-3 py-2 shadow-sm" : "pointer-events-none sticky z-20 mx-0 mb-3 mt-1 rounded-xl border border-[#e5e7eb] bg-[#fff0fc] px-4 py-2 shadow-sm sm:px-5"}
  style={{ top: `${Math.max(summaryStickyHeight + 4, 4)}px` }}
>
  {compactAdmin ? (
    <div className="pointer-events-auto flex min-w-0 flex-col gap-1.5" data-admin-compact-day-header>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" data-admin-day-row="1">
        {dayDate}
        {route}
        {guideLearn}
        {distance}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" data-admin-day-row="2">
        {foodPreference}
        {timings}
        {actions}
      </div>
    </div>
  ) : (
    <div className="pointer-events-auto grid grid-cols-1 gap-2 lg:grid-cols-[auto_auto_minmax(0,1fr)_auto] lg:grid-rows-2 lg:gap-x-4">
      <div className="contents">
        {dayDate}
        <div className="contents">
          {timings}
          {actions}
        </div>
      </div>
      <div className="contents">
        {foodPreference}
        {guideLearn}
        {route}
        {distance}
      </div>
    </div>
  )}
</div>

  );
};

/** Preserve the existing day header for Admin and all other roles. */
export const ItineraryDayHeader: React.FC<ItineraryDayHeaderProps> = (props) =>
  isTravelExpertUIAccount()
    ? <TravelExpertItineraryDayHeader {...props} />
    : <StagingItineraryDayHeader {...props} />;
