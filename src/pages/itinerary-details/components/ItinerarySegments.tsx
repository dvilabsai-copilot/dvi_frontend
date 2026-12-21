// DVI_TE_INTERNATIONAL_UI_V2
import { useLocation as useDviPremiumLocation } from "react-router-dom";
import React from "react";
import { HouseboatJourneyNotice } from "./HouseboatJourneyNotice";
import { AdmissionPendingNotice } from "./AdmissionPendingNotice";
import { AlertTriangle, Bell, Building2, Car, Clock, Coffee, Edit, MapPin, Plus, Ticket, Timer, Trash2, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { isVsrHotel } from "@/pages/hotel-list/hotelList.utils";
import { resolveHotelBoundTravelDestination } from "../utils/hotelTravelLabel.utils";
import { isTravelExpertUIAccount } from "@/services/accessControl";
import { replaceStaahBrandForDisplay } from "@/utils/hotelProviderDisplay";

export interface ItinerarySegmentsProps { context: Record<string, any>; }

// Presentation only: preserve meaningful backend text and the scheduled start slot.
function getPremiumStartMessage(title: unknown, firstDay: boolean): string {
  const original = String(title ?? "");
  const normalized = original.trim();
  if (/^start\s+(?:your?|the)\s+day[.!]?$/i.test(normalized)) {
    return "Start your day and get ready for the journey ahead.";
  }
  if (normalized && !/^start\s+(?:your?|the)\s+journey[.!]?$/i.test(normalized)) return original;
  return firstDay
    ? "Your wonderful journey begins with a warm welcome from our friendly and professional chauffeur at your designated pickup point. Set off on a comfortable and memorable journey towards your destination, enjoying the scenic beauty and exciting experiences planned along the way."
    : "Continue your journey with the experiences planned for today.";
}

// Presentation only: a zero-length start slot is a single time, not a repeated range.
function formatPremiumStartTime(value: string): string {
  const match = value.match(/^(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*[-–—]\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)$/i);
  if (!match) return value;
  const normalizeTime = (time: string) => time.replace(/\s+/g, "").toUpperCase().replace(/^0(?=\d:)/, "");
  return normalizeTime(match[1]) === normalizeTime(match[2]) ? match[1] : value;
}

// Individual hotspot cover; retain original gallery/video controls outside this component.
function RestoredHotspotPhoto({ sources, name }: { sources: string[]; name: string }) {
  const [index, setIndex] = React.useState(0);
  const source = sources[index];
  return (
    <div className="dvi-restored-hotspot-photo">
      {source ? (
        <img key={source} src={source} alt={name} loading="lazy" onError={() => setIndex((value) => value + 1)} />
      ) : (
        <span className="dvi-restored-hotspot-placeholder">Photo unavailable</span>
      )}
    </div>
  );
}

const hotelBelongsToRoute = (hotel: any, routeId: number): boolean => {
  const normalizedRouteId = Number(routeId);
  if (!Number.isFinite(normalizedRouteId) || normalizedRouteId <= 0) return false;

  const directRouteId = Number(hotel?.itineraryRouteId || hotel?.routeId || 0);
  if (directRouteId === normalizedRouteId) return true;

  return Array.isArray(hotel?.routeIds) && hotel.routeIds.some(
    (candidateRouteId: unknown) => Number(candidateRouteId) === normalizedRouteId
  );
};

const resolveCurrentHotelName = ({
  day,
  selectedHotelBookings,
  hotelDetails,
  hotelsForDisplay,
  selectedHotelMetaByRoute,
  fallbackHotelName,
}: {
  day: any;
  selectedHotelBookings: Record<number, any>;
  hotelDetails: any;
  hotelsForDisplay: any[];
  selectedHotelMetaByRoute: Map<number, any>;
  fallbackHotelName?: unknown;
}): string => {
  const routeId = Number(day?.id || 0);
  const selectedBookingForDay = selectedHotelBookings?.[routeId] || null;
  const routeHotels = hotelDetails?.hotels?.filter((hotel: any) => hotelBelongsToRoute(hotel, routeId)) || [];
  const normalizedSelectedHotelName = String(selectedBookingForDay?.hotelName || '').trim().toLowerCase();
  const normalizedSelectedHotelCode = String(selectedBookingForDay?.hotelCode || selectedBookingForDay?.hotelId || '').trim().toLowerCase();
  const normalizedSelectedProvider = String(selectedBookingForDay?.provider || '').trim().toLowerCase();
  const normalizedSelectedBookingCode = String(selectedBookingForDay?.bookingCode || selectedBookingForDay?.searchReference || '').trim();
  const normalizedSelectedRoomType = String(
    selectedBookingForDay?.roomType ||
    selectedBookingForDay?.roomTypeName ||
    selectedBookingForDay?.room_type_title ||
    '',
  ).trim().toLowerCase();
  const normalizedSelectedMealPlan = String(selectedBookingForDay?.mealPlan || '').trim().toLowerCase();
  const preferredHotelForDay = routeHotels.find((hotel: any) =>
    Number(selectedBookingForDay?.hotelId || 0) > 0 &&
    Number(hotel.hotelId || hotel.canonicalHotelId || 0) === Number(selectedBookingForDay?.hotelId || 0) &&
    (!normalizedSelectedRoomType || String(hotel.roomType || '').trim().toLowerCase() === normalizedSelectedRoomType) &&
    (!normalizedSelectedMealPlan || String(hotel.mealPlan || '').trim().toLowerCase() === normalizedSelectedMealPlan),
  ) || routeHotels.find((hotel: any) =>
    normalizedSelectedHotelCode &&
    String(hotel.hotelCode || hotel.hotelId || '').trim().toLowerCase() === normalizedSelectedHotelCode &&
    (!normalizedSelectedProvider || String(hotel.provider || '').trim().toLowerCase() === normalizedSelectedProvider) &&
    (!normalizedSelectedRoomType || String(hotel.roomType || '').trim().toLowerCase() === normalizedSelectedRoomType) &&
    (!normalizedSelectedMealPlan || String(hotel.mealPlan || '').trim().toLowerCase() === normalizedSelectedMealPlan),
  ) || routeHotels.find((hotel: any) =>
    normalizedSelectedBookingCode &&
    (String(hotel.bookingCode || '').trim() === normalizedSelectedBookingCode ||
      String(hotel.searchReference || '').trim() === normalizedSelectedBookingCode),
  ) || routeHotels.find((hotel: any) =>
    normalizedSelectedHotelName &&
    String(hotel.hotelName || '').trim().toLowerCase() === normalizedSelectedHotelName &&
    (!normalizedSelectedRoomType || String(hotel.roomType || '').trim().toLowerCase() === normalizedSelectedRoomType),
  ) || routeHotels.find((hotel: any) =>
    hotel.isSelected === true || Number(hotel.selectionId || hotel.selection?.selectionId || 0) > 0,
  ) || routeHotels.find((hotel: any) => Number(hotel.itineraryPlanHotelDetailsId || 0) > 0) || routeHotels[0] || null;
  const displayHotelForDay = preferredHotelForDay || (Array.isArray(hotelsForDisplay)
    ? hotelsForDisplay.find((hotel: any) => hotelBelongsToRoute(hotel, routeId))
    : null);
  const hotelMeta = selectedHotelMetaByRoute.get(routeId);

  return String(
    selectedBookingForDay?.hotelName ||
    preferredHotelForDay?.hotelName ||
    displayHotelForDay?.hotelName ||
    hotelMeta?.hotelName ||
    fallbackHotelName ||
    'Hotel',
  ).trim();
};

export const ItinerarySegments: React.FC<ItinerarySegmentsProps> = ({ context }) => {
  const { day, dayFlowGuideAssignment, itinerary, destinationHotelDisplayName, selectedHotelMetaByRoute, selectedHotelBookings, hotelDetails, hotelsForDisplay, hotelReadOnly, openDeleteHotspotModal, openAddActivityModal, openGalleryModal, openVideoModal, openDeleteActivityModal, toImgSrc, isAttractionCoveredByGuide, requestHotelListChange, setRoomSelectionModal, toast, extractTravelFromToFromText, extractTravelToFromText } = context;

    // Display only the timeline returned by the backend.
  // Shopping / leisure eligibility and timing are handled by the
  // backend itinerary timeline engine so the frontend does not create
  // an additional shopping slot that can conflict with those rules.
  const displaySegments = [
    ...(Array.isArray(day.segments) ? day.segments : []),
  ];
  const isTravelExpertLayout = isTravelExpertUIAccount();
  const premiumLocation = useDviPremiumLocation();
  const premiumLatest = isTravelExpertLayout && !itinerary?.isConfirmed &&
    premiumLocation.pathname.toLowerCase().startsWith("/itinerary-details/") &&
    (new URLSearchParams(premiumLocation.search).get("dviFrom") ?? "latest") === "latest";

  const hasSightseeing = displaySegments.some(
    (segment) => segment.type === "attraction",
  );

  const hasAutomaticSightseeing = displaySegments.some(
    (segment) =>
      segment.type === "attraction" &&
      segment.planOwnWay !== true &&
      segment.isManual !== true &&
      segment.smartAddManual !== true,
  );

  const hasHotelCheckin = displaySegments.some(
    (segment) => segment.type === "checkin",
  );

  const showHillStationJourneyMessage =
    day.hillStationLongJourney === true &&
    day.preferHouseboats !== true &&
    !hasAutomaticSightseeing;

  return (
                <div className="space-y-0" data-dvi-premium-timeline={premiumLatest ? "true" : undefined}>
                {displaySegments.map((segment, idx) => {
  const startTitle = premiumLatest && segment.type === "start"
    ? getPremiumStartMessage(segment.title, Number(day.dayNumber) === 1)
    : segment.title;
  const guideAssignmentForSegment =
    segment.type === "attraction" &&
    isAttractionCoveredByGuide(segment, dayFlowGuideAssignment)
      ? dayFlowGuideAssignment
      : null;
  const upcomingSegments = displaySegments.slice(idx + 1);
  const leisureContextText = upcomingSegments.some(
    (upcomingSegment: { type?: string; to?: string }) => upcomingSegment?.type === "checkin",
  )
    ? "before returning to the hotel"
    : upcomingSegments.some((upcomingSegment: { type?: string; to?: string }) => {
        if (upcomingSegment?.type !== "travel") return false;
        const destination = String(upcomingSegment?.to || "").toLowerCase();
        return /airport|railway|station|terminal|bus stand|bus station/.test(destination);
      })
      ? "before departure"
      : "before the next scheduled movement";

  return (
  <div key={idx} data-dvi-timeline-row={premiumLatest && ["start", "travel", "break", "attraction", "checkin", "return"].includes(segment.type) ? "true" : undefined} data-dvi-segment-type={premiumLatest ? segment.type : undefined} data-dvi-lunch={premiumLatest && segment.type === "break" && segment.location === "Lunch Break" ? "true" : undefined} data-dvi-timeline-last={premiumLatest && idx === displaySegments.length - 1 ? "true" : undefined}>
                      {/* Connector dots — only between real segments, never around hotspot CTAs */}
                      {idx > 0 &&
                        segment.type !== 'hotspot' &&
                        displaySegments[idx - 1]?.type !== 'hotspot' && (
                          <div className="flex justify-start ml-5 my-0.5 dvi-timeline-connector">
                            <div className="flex flex-col items-center gap-[2px]">
                              <span className="block w-[3px] h-[3px] rounded-full bg-[#c0c0c0]"></span>
                              <span className="block w-[3px] h-[3px] rounded-full bg-[#c0c0c0]"></span>
                              <span className="block w-[3px] h-[3px] rounded-full bg-[#c0c0c0]"></span>
                            </div>
                          </div>
                        )}
                      {premiumLatest && ["start", "travel", "break", "attraction", "checkin", "return"].includes(segment.type) && (() => {
        const rawTime = String(segment.timeRange || segment.visitTime || segment.time || segment.startTime || "");
        const timeLabel = rawTime.match(/\b\d{1,2}:\d{2}(?:\s*[AP]M)?\b/i)?.[0] || "";
        const TimelineIcon = segment.type === "travel" || segment.type === "start" ? Car : segment.type === "checkin" ? Building2 : segment.type === "break" ? (segment.location === "Lunch Break" ? Utensils : Clock) : segment.type === "attraction" ? MapPin : Clock;
        return <div className="dvi-timeline-rail" aria-hidden="true">{timeLabel && <span>{timeLabel}</span>}<span className="dvi-timeline-dot"><TimelineIcon /></span></div>;
      })()}
      <div className="mx-4 dvi-timeline-content">
                        {segment.type === "start" && (
                          isTravelExpertLayout ? (
                            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1 text-sm text-[#6c6c6c]">
                              <div className="flex min-w-0 items-center gap-2">
                                <Car className="h-4 w-4 shrink-0" />
                                <span className={premiumLatest ? "min-w-0 whitespace-normal break-words font-medium text-[#4a4260]" : "min-w-0 truncate font-medium text-[#4a4260]"} title={String(startTitle ?? "")}>{startTitle}</span>
                              </div>
                              {(!premiumLatest || !segment.timeRange || formatPremiumStartTime(String(segment.timeRange)) === String(segment.timeRange)) && (
                                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs sm:text-sm">
                                  <Clock className="h-3 w-3 shrink-0" />
                                  {segment.timeRange}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 py-1 text-sm text-[#6c6c6c]">
                              <Car className="h-4 w-4 shrink-0" />
                              <span className="font-medium text-[#4a4260]">{segment.title}</span>
                              <Clock className="h-3 w-3 ml-1" />
                              <span>{segment.timeRange}</span>
                            </div>
                          )
                        )}



                        {segment.type === "travel" && (() => {
                      const textLabels = extractTravelFromToFromText((segment as any)?.text);

const travelFromLabel = String(
  segment.from || textLabels.from || "Route Start"
).trim();

const travelToRawLabel = String(
  segment.to ||
  textLabels.to ||
  extractTravelToFromText((segment as any)?.text) ||
  "Next Stop"
).trim();

const isTransportOnly =
  Number(
    itinerary?.itineraryPreference ??
    itinerary?.itinerary_preference ??
    0
  ) === 2;

const overnightLocation = String(
  itinerary?.transport_overnight_location_name ??
  itinerary?.transportOvernightLocationName ??
  ""
).trim();

const firstDayId = Array.isArray(itinerary?.days)
  ? itinerary.days[0]?.id
  : undefined;

const isFirstDay =
  firstDayId != null &&
  String(day.id) === String(firstDayId);

const destinationCity = String(day.arrival || "").trim();

const nextSegment = displaySegments[idx + 1];

const isFinalTravelToHotel =
  /^hotel$/i.test(travelToRawLabel) &&
  nextSegment?.type === "checkin";

const matchesExistingCityDestination =
  Boolean(overnightLocation && destinationCity) &&
  overnightLocation.toLowerCase() === destinationCity.toLowerCase();

const showTransportOvernightCity =
  isTransportOnly &&
  isFirstDay &&
  isFinalTravelToHotel &&
  matchesExistingCityDestination;

// Travel Expert transport-only trips must show the destination location,
// not the generic backend "Hotel" label immediately before check-in.
// Other roles retain the existing display rules.
const showTravelExpertTransportDestination =
  isTravelExpertLayout &&
  isTransportOnly &&
  isFinalTravelToHotel &&
  Boolean(destinationCity) &&
  !/^hotel$/i.test(destinationCity);

const travelToLabel = (showTravelExpertTransportDestination || showTransportOvernightCity)
  ? destinationCity
  : resolveHotelBoundTravelDestination({
      rawDestination: travelToRawLabel,
      nextSegment,
      currentHotelName: nextSegment?.type === "checkin"
        ? resolveCurrentHotelName({
            day,
            selectedHotelBookings,
            hotelDetails,
            hotelsForDisplay,
            selectedHotelMetaByRoute,
            fallbackHotelName: nextSegment?.hotelName,
          })
        : null,
      destinationHotelDisplayName,
    });
                          const travelDistanceLabel = segment.distance;
                          const showTravelDistance = Boolean(
                            String(travelDistanceLabel || '').trim()
                            && String(travelDistanceLabel || '').trim() !== '--'
                          );

                          return (
                            <div className="flex flex-col gap-1">
                              <div className={`flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg px-3 py-2 text-sm ${segment.isConflict ? 'bg-red-50 border border-red-400' : 'bg-[#e8f9fd]'}`}>
                                <Car className="h-4 w-4 text-[#4ba3c3] shrink-0" />
                                <span className="text-[#4a4260] min-w-0 flex-1">
                                  <span className="font-medium">Travelling from </span>
                                  <span className="text-[#d546ab] font-medium">{replaceStaahBrandForDisplay(travelFromLabel)}</span>
                                  <span className="font-medium"> to </span>
                                  <span className="text-[#d546ab] font-medium">{replaceStaahBrandForDisplay(travelToLabel)}</span>
                                </span>
                                <span className="flex items-center gap-1 text-xs text-[#6c6c6c] shrink-0 flex-wrap sm:justify-end gap-x-3">
                                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{segment.timeRange}</span>
                                  {showTravelDistance && (
                                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{travelDistanceLabel}</span>
                                  )}
                                  <span className="flex items-center gap-1">⏱ {segment.duration}</span>
                                  {segment.note && <span className="text-[#aaa]">({segment.note})</span>}
                                </span>
                                {segment.isConflict && (
                                  <span title={segment.conflictReason ?? ''}><AlertTriangle className="h-4 w-4 text-red-500 shrink-0" /></span>
                                )}
                              </div>
                              {segment.departureText && (
                                <p className="ml-9 text-xs leading-relaxed text-[#6c6c6c]">
                                  {segment.departureText}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        {segment.type === "attraction" && (
                          <>
                            <div className={`bg-white rounded-lg px-3 py-2 border ${segment.isConflict ? 'border-red-500 bg-red-50 shadow-md' : 'border-[#e5d9f2]'}`}>
                              {segment.isConflict && (
                                <div className="flex items-center gap-2 bg-red-600 text-white px-3 py-1 rounded-md text-xs font-bold mb-2 animate-pulse">
                                  <AlertTriangle className="h-4 w-4" />
                                  <span>
                                    {/forced manual insertion after user confirmation/i.test(segment.conflictReason || '')
                                      ? 'Manual override confirmed: This stop is included, but timing may shift.'
                                      : `Schedule note: ${segment.conflictReason || 'Timing may shift.'}`}
                                  </span>
                                </div>
                              )}
                              <div className="flex flex-col sm:flex-row gap-3">
                                <div className={isTravelExpertLayout ? "flex min-w-0 flex-1 flex-col" : "flex-1 min-w-0"}>
                                  <div className="flex items-start justify-between">
                                    <h4 className={isTravelExpertLayout ? "font-semibold text-[#4a4260] mb-0" : "font-semibold text-[#4a4260] mb-2"}>
                                      {segment.name}
                                    </h4>
                                    <button
                                      className="text-red-500 hover:text-red-700 p-1"
                                      title="Delete Hotspot"
                                      onClick={() =>
                                        openDeleteHotspotModal(
                                          itinerary.planId || 0,
                                          day.id,
                                          segment.routeHotspotId || 0,
                                          segment.hotspotId || segment.locationId || 0,
                                          segment.name,
                                          segment.isManual === true,
                                        )
                                      }
                                    >
                                      <Trash2 className="h-5 w-5" />
                                    </button>
                                  </div>
                                  {premiumLatest && typeof segment.description === "string" && segment.description.trim() && (
                                    <p className="dvi-restored-hotspot-description text-xs text-[#4b5563]">
                                      {segment.description.trim()}
                                    </p>
                                  )}
                                  {!isTravelExpertLayout && (
                                    <p className="text-sm text-[#6c6c6c] mb-2 line-clamp-2">
                                      {segment.description ?? ""}
                                    </p>
                                  )}
                                  {typeof segment.disclaimer === "string" && segment.disclaimer.trim() && (
                                    <p className="mb-2 whitespace-pre-line break-words text-sm font-medium text-red-600">
                                      Points to be Noted : {segment.disclaimer.trim()}
                                    </p>
                                  )}

{guideAssignmentForSegment && (
  <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
    <span className="rounded-full bg-emerald-600 px-2 py-1 font-semibold text-white">
      Guide Assigned
    </span>

    <span>
      Language:{" "}
      <span className="font-semibold">
        {guideAssignmentForSegment.guideLanguageLabels.join(", ") || "NA"}
      </span>
    </span>

    <span>
      Duration:{" "}
      <span className="font-semibold">
        {segment.duration || "As per itinerary"}
      </span>
    </span>

    <span>
      Service Timing:{" "}
      <span className="font-semibold">
        {segment.visitTime || guideAssignmentForSegment.guideSlotLabels.join(", ") || "As per itinerary"}
      </span>
    </span>
  </div>
)}

<div className={isTravelExpertLayout ? "mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6c6c6c]" : "flex flex-wrap gap-3 text-xs text-[#6c6c6c]"}>
                                    <span className="flex items-center font-bold text-[#d546ab] bg-[#fdf6ff] px-2 py-1 rounded border border-[#f3e8ff]">
                                      <Clock className="h-3 w-3 mr-1" />
                                      {segment.visitTime}
                                    </span>
                                    {segment.amount && segment.amount > 0 && (
                                      <span className="flex items-center">
                                        <Ticket className="h-3 w-3 mr-1" />
                                        ₹{segment.amount.toFixed(0)}
                                      </span>
                                    )}
                                    {segment.duration && (
                                      <span className="flex items-center">
                                        <Clock className="h-3 w-3 mr-1" />
                                        {segment.duration}
                                      </span>
                                    )}
                                    {segment.timings && (
                                      <span className="flex items-center">
                                        <Timer className="h-3 w-3 mr-1" />
                                        {segment.timings}
                                      </span>
                                    )}
                                    {segment.hasAvailableActivities && (
                                      <button
                                        className="text-[#d546ab] hover:underline flex items-center font-medium"
                                        onClick={() =>
                                          openAddActivityModal(
                                            itinerary.planId || 0,
                                            day.id,
                                            segment.routeHotspotId || 0,
                                            segment.hotspotId || 0,
                                            segment.name
                                          )
                                        }
                                      >
                                        <Plus className="h-3 w-3 mr-1" />
                                        Add Activity
                                      </button>
                                    )}
                                  </div>
                                </div>
                                {/* Thumbnail with overlaid gallery/video icons — matches PHP layout */}
                                <div className="relative flex-shrink-0 flex justify-end">
                                  {premiumLatest ? (() => {
                                    const rawImages: unknown[] = [segment.image, ...(Array.isArray(segment.galleryImages) ? segment.galleryImages : [])];
                                    const sources = Array.from(new Set<string>(rawImages
                                      .filter((image): image is string => typeof image === "string" && Boolean(image.trim()))
                                      .map((image): string | undefined => toImgSrc(image.trim()))
                                      .filter((image): image is string => typeof image === "string" && Boolean(image.trim()))));
                                    return <RestoredHotspotPhoto key={JSON.stringify([segment.name, sources])} sources={sources} name={segment.name} />;
                                  })() : (
                                  <img
                                    src={
                                      toImgSrc(segment.image) ||
                                      "https://placehold.co/185x115/e9d5f7/4a4260?text=Spot"
                                    }
                                    alt={segment.name}
                                    className={isTravelExpertLayout ? "rounded-lg object-cover shadow-sm w-[120px] h-[76px] sm:w-[140px] sm:h-[82px]" : "rounded-lg object-cover shadow-sm w-[140px] h-[100px] sm:w-[185px] sm:h-[115px]"}
                                  />
                                  )}
                                  {/* Icons overlaid top-right of thumbnail */}
                                  <div className="absolute top-1 right-1 flex flex-col gap-1">
                                    <button
                                      title="Click to View the Images"
                                      className="bg-white/80 hover:bg-white rounded-full p-1 shadow"
                                      onClick={() =>
                                        openGalleryModal(
                                          segment.galleryImages && segment.galleryImages.length > 0
                                            ? segment.galleryImages
                                            : segment.image ? [segment.image] : [],
                                          segment.name
                                        )
                                      }
                                    >
                                      🖼️
                                    </button>
                                    {segment.videoUrl && (
                                      <button
                                        title="Click to View the Video"
                                        className="bg-white/80 hover:bg-white rounded-full p-1 shadow"
                                        onClick={() =>
                                          openVideoModal(segment.videoUrl || "", segment.name)
                                        }
                                      >
                                        ▶️
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                          {/* Keep manual hotspot state visible after reload; reserve timing warning for conflicts. */}
                            {segment.admissionPending === true && <AdmissionPendingNotice />}
                            {(segment.planOwnWay || segment.isManual || segment.smartAddManual) && (
                              <div className="flex items-center gap-3 mb-3">
                                <div className="bg-red-500 rounded-full p-2">
                                  <Bell className="h-4 w-4 text-white" />
                                </div>
                                <div className="bg-red-500 text-white px-4 py-2 rounded-lg flex-1">
                                  <p className="text-sm font-medium m-0">
                                    {segment.isConflict === true
                                      ? "Manual override: This stop is included in your plan. Exact timing may shift from the optimized route. This stop is visiting again as requested."
                                      : "Manually added: This stop is included in your plan."}
                                  </p>
                                </div>
                              </div>
                            )}

                            {/* Activities List */}
                            {segment.activities && segment.activities.length > 0 && (
                              <div className="ml-0 sm:ml-8 mt-2 border-t border-[#e5d9f2] pt-4">
                                <h5 className="font-semibold text-[#4a4260] mb-3">Activity</h5>
                                <div className="space-y-3">
                                  {segment.activities.map((activity) => (
                                    <div
                                      key={activity.id}
                                      className="border-l-2 border-dashed border-[#d546ab] pl-4"
                                    >
                                      <div className="bg-white rounded-lg p-4 shadow-sm border border-[#e5d9f2]">
                                        <div className="flex flex-col sm:flex-row gap-4">
                                          <div className="flex-1">
                                            <div className="flex items-start justify-between">
                                              <h6 className="font-semibold text-[#4a4260] mb-2">
                                                {activity.title}
                                              </h6>
                                              <button
                                                className="text-red-500 hover:text-red-700 p-1"
                                                title="Delete Activity"
                                                aria-label={`Delete activity ${activity.title}`}
                                                onClick={() =>
                                                  openDeleteActivityModal(
                                                    itinerary.planId || 0,
                                                    day.id,
                                                    activity.id,
                                                    activity.title
                                                  )
                                                }
                                              >
                                                <Trash2 className="h-4 w-4" />
                                              </button>
                                            </div>
                                            <p className="text-sm text-[#6c6c6c] mb-3">
                                              {activity.description ?? ""}
                                            </p>
                                            <div className="flex flex-wrap gap-4 text-xs text-[#6c6c6c]">
                                              {activity.startTime && activity.endTime && (
                                                <span className="flex items-center font-semibold text-[#d546ab]">
                                                  <Clock className="h-3 w-3 mr-1" />
                                                  {activity.startTime} – {activity.endTime}
                                                </span>
                                              )}
                                              {activity.amount > 0 && (
                                                <span className="flex items-center">
                                                  <Ticket className="h-3 w-3 mr-1" />
                                                  ₹ {activity.amount.toFixed(2)}
                                                </span>
                                              )}
                                              {activity.duration && (
                                                <span className="flex items-center">
                                                  <Clock className="h-3 w-3 mr-1" />
                                                  {activity.duration}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                          {/* Activity thumbnail with overlaid gallery icon */}
                                          <div className="relative flex-shrink-0">
                                            <img
                                              src={
                                                toImgSrc(activity.image) ||
                                                "https://placehold.co/140x100/e9d5f7/4a4260?text=Activity"
                                              }
                                              alt={activity.title}
                                              className="rounded-lg object-cover w-[120px] h-[86px] sm:w-[140px] sm:h-[100px]"
                                            />
                                            <div className="absolute top-1 right-1 flex flex-col gap-1">
                                              <button
                                                title="Click to View the Images"
                                                className="bg-white/80 hover:bg-white rounded-full p-1 shadow"
                                                onClick={() =>
                                                  openGalleryModal(
                                                    activity.galleryImages && activity.galleryImages.length > 0
                                                      ? activity.galleryImages
                                                      : activity.image ? [activity.image] : [],
                                                    activity.title
                                                  )
                                                }
                                              >
                                                🖼️
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        {segment.type === "break" && (
                          <div className="bg-[#fff3cd] rounded-lg p-3 mb-3 border border-[#ffc107]">
                            <div className="flex items-center gap-3">
                              {segment.location === "Lunch Break" ? (
                                premiumLatest ? <Utensils className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" /> : <Coffee className="h-5 w-5 shrink-0 text-[#856404]" />
                              ) : (
                                <Clock className="h-5 w-5 text-[#856404]" />
                              )}
                              <div className="flex-1">
                                <p className="text-sm text-[#4a4260]">
                                  {segment.location === "Lunch Break" ? (
                                    <>
                                      <span className="font-semibold text-[#856404]">Lunch Break</span>{" "}
                                      <span className="font-medium">— Time reserved for lunch and relaxation</span>
                                    </>
                                  ) : segment.location === "Leisure / Shopping Time" ? (
                                    <>
                                      <span className="font-semibold text-[#d546ab]">
                                        Leisure / Shopping Time
                                      </span>{" "}
                                      <span className="font-medium">
                                        — free time for shopping, refreshments, or leisure {leisureContextText}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="font-medium">
                                        {String(segment.location || "").startsWith("Visit to ")
                                          ? `${segment.location} for rest and refreshment`
                                          : "Expect a waiting time of approximately"}
                                      </span>{" "}
                                      {String(segment.location || "").startsWith("Visit to ") ? (
                                        <span className="text-[#d546ab] font-semibold">({segment.duration})</span>
                                      ) : (
                                        <>
                                          <span className="text-[#d546ab] font-semibold">{segment.duration}</span>{" "}
                                          <span className="font-medium">at this location</span>{" "}
                                          <span className="text-[#d546ab] font-semibold">({segment.location})</span>
                                        </>
                                      )}
                                    </>
                                  )}
                                </p>
                                <div className="flex flex-wrap gap-4 mt-2 text-xs text-[#6c6c6c]">
                                  <span>
                                    <Clock className="inline h-3 w-3 mr-1" />
                                    {segment.timeRange}
                                  </span>
                                  <span>⏱ {segment.duration}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                       {segment.type === "checkin" && (() => {
  const isTransportOnly =
    Number(
      itinerary?.itineraryPreference ??
      itinerary?.itinerary_preference ??
      0
    ) === 2;

  const overnightLocation = String(
    itinerary?.transport_overnight_location_name ??
    itinerary?.transportOvernightLocationName ??
    ""
  ).trim();

  const firstDayId = Array.isArray(itinerary?.days)
    ? itinerary.days[0]?.id
    : undefined;

  const isFirstDay =
    firstDayId != null &&
    String(day.id) === String(firstDayId);

  if (isTransportOnly && isFirstDay && overnightLocation) {
    return (
      <div className="bg-[#e8f9fd] rounded-lg p-3 mb-3 border border-[#4ba3c3]">
        <div className="flex items-center gap-3">
          <MapPin className="h-6 w-6 shrink-0 text-[#4ba3c3]" />

          <div>
            <p className="text-sm font-semibold text-[#4a4260]">
              Overnight location: {overnightLocation}
            </p>

            {segment.time && (
              <p className="text-xs text-[#6c6c6c] mt-1">
                <Clock className="inline h-3 w-3 mr-1" />
                {segment.time}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const selectedBookingForDay = selectedHotelBookings?.[Number(day.id)] || null;
                          const routeHotels = hotelDetails?.hotels?.filter(h =>
                            hotelBelongsToRoute(h, Number(day.id))
                          ) || [];
                          const normalizedSelectedHotelName = String(selectedBookingForDay?.hotelName || "").trim().toLowerCase();
                          const normalizedSelectedHotelCode = String(selectedBookingForDay?.hotelCode || selectedBookingForDay?.hotelId || "").trim().toLowerCase();
                          const normalizedSelectedProvider = String(selectedBookingForDay?.provider || "").trim().toLowerCase();
                          const normalizedSelectedBookingCode = String(selectedBookingForDay?.bookingCode || selectedBookingForDay?.searchReference || "").trim();
                                       const normalizedSelectedRoomType = String(
                                         selectedBookingForDay?.roomType ||
                                         selectedBookingForDay?.roomTypeName ||
                                         selectedBookingForDay?.room_type_title ||
                                         ""
                                       ).trim().toLowerCase();
                          const normalizedSelectedMealPlan = String(selectedBookingForDay?.mealPlan || "").trim().toLowerCase();
                          const preferredHotelForDay = routeHotels.find(h =>
                            Number(selectedBookingForDay?.hotelId || 0) > 0 &&
                            Number(h.hotelId || h.canonicalHotelId || 0) === Number(selectedBookingForDay?.hotelId || 0) &&
                            (!normalizedSelectedRoomType || String(h.roomType || "").trim().toLowerCase() === normalizedSelectedRoomType) &&
                            (!normalizedSelectedMealPlan || String(h.mealPlan || "").trim().toLowerCase() === normalizedSelectedMealPlan)
                          ) || routeHotels.find(h =>
                            normalizedSelectedHotelCode &&
                            String(h.hotelCode || h.hotelId || "").trim().toLowerCase() === normalizedSelectedHotelCode &&
                            (!normalizedSelectedProvider || String(h.provider || "").trim().toLowerCase() === normalizedSelectedProvider) &&
                            (!normalizedSelectedRoomType || String(h.roomType || "").trim().toLowerCase() === normalizedSelectedRoomType) &&
                            (!normalizedSelectedMealPlan || String(h.mealPlan || "").trim().toLowerCase() === normalizedSelectedMealPlan)
                          ) || routeHotels.find(h =>
                            normalizedSelectedBookingCode &&
                            (String(h.bookingCode || "").trim() === normalizedSelectedBookingCode ||
                              String(h.searchReference || "").trim() === normalizedSelectedBookingCode)
                          ) || routeHotels.find(h =>
                            normalizedSelectedHotelName &&
                            String(h.hotelName || "").trim().toLowerCase() === normalizedSelectedHotelName &&
                            (!normalizedSelectedRoomType || String(h.roomType || "").trim().toLowerCase() === normalizedSelectedRoomType)
                          ) || routeHotels.find(h =>
                            h.isSelected === true ||
                            Number(h.selectionId || h.selection?.selectionId || 0) > 0
                          ) || routeHotels.find(h =>
                            Number(h.itineraryPlanHotelDetailsId || 0) > 0
                          ) || routeHotels[0] || null;
                          const displayHotelForDay = preferredHotelForDay || (Array.isArray(hotelsForDisplay)
                            ? hotelsForDisplay.find((h: any) => hotelBelongsToRoute(h, Number(day.id)))
                            : null);
                          const hotelMeta = selectedHotelMetaByRoute.get(day.id);
                          const actualHotelName =
                            String(selectedBookingForDay?.hotelName || "").trim() ||
                            String(preferredHotelForDay?.hotelName || "").trim() ||
                            String(displayHotelForDay?.hotelName || "").trim() ||
                            hotelMeta?.hotelName ||
                            segment.hotelName ||
                            "Hotel";
                          const normalizedActualHotelName = String(actualHotelName || "").trim().toLowerCase();
                          const hotelForDay = preferredHotelForDay || routeHotels.find(h =>
                            Number(displayHotelForDay?.itineraryPlanHotelDetailsId || 0) > 0 &&
                            Number(h.itineraryPlanHotelDetailsId || 0) === Number(displayHotelForDay?.itineraryPlanHotelDetailsId || 0)
                          ) || routeHotels.find(h =>
                            String(h.hotelName || "").trim().toLowerCase() === normalizedActualHotelName
                          ) || routeHotels.find(h =>
                            h.isSelected === true ||
                            Number(h.selectionId || h.selection?.selectionId || 0) > 0 ||
                            Number(h.itineraryPlanHotelDetailsId || 0) > 0
                          ) || routeHotels[0];
                          const hotelAddress = hotelForDay?.hotelAddress || segment.hotelAddress;

                          return (
                            <div className="bg-[#e8f9fd] rounded-lg p-3 mb-3 border border-[#4ba3c3]">
                              <div className="flex items-center gap-3">
                                <Building2 className="h-6 w-6 text-[#4ba3c3]" />
                                <div
                                  className={`flex-1 rounded-lg p-2 -m-2 transition-colors ${premiumLatest ? "dvi-compact-hotel-details min-w-0" : ""} ${hotelReadOnly ? '' : 'cursor-pointer hover:bg-white/50'}`}
                                  onClick={() => {
                                    if (hotelReadOnly) return;
                                    requestHotelListChange?.(
                                      Number(day.id || 0),
                                      String(day.date || '').slice(0, 10),
                                    );
                                  }}
                                >
                                  <p className="text-sm font-semibold text-[#4a4260] mb-1 dvi-compact-hotel-name">
                                    Check-in to {replaceStaahBrandForDisplay(actualHotelName)}
                                  </p>
                                  {hotelAddress && (
                                    <p className="text-xs text-[#6c6c6c] mb-2 dvi-compact-hotel-address">
                                      {hotelAddress}
                                    </p>
                                  )}
                                  {segment.time && (
                                    <p className="text-xs text-[#6c6c6c] dvi-compact-hotel-time">
                                      <Clock className="inline h-3 w-3 mr-1" />
                                      {segment.time}
                                    </p>
                                  )}
                                  {!hotelReadOnly && (
                                    <p className="text-xs text-[#d546ab] mt-2 dvi-compact-hotel-change">
                                      Click to change hotel
                                    </p>
                                  )}
                                </div>

                                {/* Room Category Selection Button */}
                                {!hotelReadOnly && !isVsrHotel(hotelForDay || displayHotelForDay || hotelMeta || {}) && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full bg-[#d546ab]/10 hover:bg-[#d546ab]/20 text-[#d546ab] shrink-0"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      // For confirmed itineraries, only show hotels that are actually confirmed (itineraryPlanHotelDetailsId > 0)
                                      const displayHotelForDay = Array.isArray(hotelsForDisplay)
                                        ? hotelsForDisplay.find((h: any) => hotelBelongsToRoute(h, Number(day.id)))
                                        : null;
                                      const selectedBookingForDay = selectedHotelBookings?.[Number(day.id)] || null;
                                      const confirmedHotels = hotelDetails?.hotels?.filter(h =>
                                        itinerary?.isConfirmed ? h.itineraryPlanHotelDetailsId > 0 : true
                                      ) || [];
                                      const routeHotels = confirmedHotels.filter(h =>
                                        hotelBelongsToRoute(h, Number(day.id || 0))
                                      );
                                      const normalizedActualHotelName = String(actualHotelName || "").trim().toLowerCase();
                                      const normalizedSelectedHotelName = String(selectedBookingForDay?.hotelName || "").trim().toLowerCase();
                                      const normalizedSelectedHotelCode = String(selectedBookingForDay?.hotelCode || selectedBookingForDay?.hotelId || "").trim().toLowerCase();
                                      const normalizedSelectedProvider = String(selectedBookingForDay?.provider || "").trim().toLowerCase();
                                      const normalizedSelectedBookingCode = String(selectedBookingForDay?.bookingCode || selectedBookingForDay?.searchReference || "").trim();
                                      const normalizedSelectedRoomType = String(selectedBookingForDay?.roomType || "").trim().toLowerCase();
                                      const normalizedDisplayHotelName = String(displayHotelForDay?.hotelName || "").trim().toLowerCase();
                                      const normalizedDisplayHotelCode = String(displayHotelForDay?.hotelCode || displayHotelForDay?.hotelId || "").trim().toLowerCase();
                                      const normalizedDisplayProvider = String(displayHotelForDay?.provider || "").trim().toLowerCase();
                                      // Pencil editing must remain route-scoped. The active hotel list can
                                      // contain another route's recommendation (for example Jays Inn),
                                      // but it must never replace this route's persisted hotel (Pine Tree).
                                      const hotelForDay = routeHotels.find(h =>
                                        Number(selectedBookingForDay?.hotelId || 0) > 0 &&
                                        Number(h.hotelId || 0) === Number(selectedBookingForDay?.hotelId || 0)
                                      ) || routeHotels.find(h =>
                                        normalizedSelectedHotelCode &&
                                        String(h.hotelCode || h.hotelId || "").trim().toLowerCase() === normalizedSelectedHotelCode &&
                                        (!normalizedSelectedProvider || String(h.provider || "").trim().toLowerCase() === normalizedSelectedProvider)
                                      ) || routeHotels.find(h =>
                                        normalizedSelectedBookingCode &&
                                        (String(h.bookingCode || "").trim() === normalizedSelectedBookingCode ||
                                          String(h.searchReference || "").trim() === normalizedSelectedBookingCode)
                                      ) || routeHotels.find(h =>
                                        normalizedSelectedHotelName &&
                                        String(h.hotelName || "").trim().toLowerCase() === normalizedSelectedHotelName &&
                                        (!normalizedSelectedRoomType || String(h.roomType || "").trim().toLowerCase() === normalizedSelectedRoomType)
                                      ) || routeHotels.find(h =>
                                        normalizedDisplayHotelCode &&
                                        String(h.hotelCode || h.hotelId || "").trim().toLowerCase() === normalizedDisplayHotelCode &&
                                        (!normalizedDisplayProvider || String(h.provider || "").trim().toLowerCase() === normalizedDisplayProvider)
                                      ) || routeHotels.find(h =>
                                        normalizedDisplayHotelName &&
                                        String(h.hotelName || "").trim().toLowerCase() === normalizedDisplayHotelName
                                      ) || routeHotels.find(h =>
                                        Number(displayHotelForDay?.itineraryPlanHotelDetailsId || 0) > 0 &&
                                        Number(h.itineraryPlanHotelDetailsId || 0) === Number(displayHotelForDay?.itineraryPlanHotelDetailsId || 0)
                                      ) || routeHotels.find(h =>
                                        String(h.hotelName || "").trim().toLowerCase() === normalizedActualHotelName
                                      ) || routeHotels.find(h =>
                                        h.isSelected === true ||
                                        Number(h.selectionId || h.selection?.selectionId || 0) > 0 ||
                                        Number(h.itineraryPlanHotelDetailsId || 0) > 0
                                      ) || routeHotels.find(h =>
                                        Number(displayHotelForDay?.itineraryRouteId || displayHotelForDay?.routeId || 0) === Number(day.id || 0) &&
                                        ((normalizedDisplayHotelCode && String(h.hotelCode || h.hotelId || "").trim().toLowerCase() === normalizedDisplayHotelCode) ||
                                          (normalizedDisplayHotelName && String(h.hotelName || "").trim().toLowerCase() === normalizedDisplayHotelName))
                                      ) || routeHotels[0];

                                       if (hotelForDay) {
                                         const selectedRoomTypeFromHotelRows = routeHotels.find((hotel: any) => {
                                           const sameCode = normalizedSelectedHotelCode &&
                                             String(hotel.hotelCode || hotel.hotelId || '').trim().toLowerCase() === normalizedSelectedHotelCode;
                                           const sameName = normalizedSelectedHotelName &&
                                             String(hotel.hotelName || '').trim().toLowerCase() === normalizedSelectedHotelName;
                                           return (sameCode || sameName) && String(
                                             hotel.roomType || hotel.roomTypeName || hotel.room_type_title || hotel.room_type || ''
                                           ).trim();
                                         });
                                         setRoomSelectionModal({
                                          open: true,
                                          itinerary_plan_hotel_details_ID: hotelForDay.itineraryPlanHotelDetailsId || 0,
                                          itinerary_plan_id: itinerary.planId || 0,
                                          itinerary_route_id: Number(hotelForDay.itineraryRouteId || day.id || 0),
                                           hotel_id: Number(selectedBookingForDay?.hotelId || hotelForDay.hotelId || 0),
                                           group_type: hotelForDay.groupType,
                                           hotel_name: String(selectedBookingForDay?.hotelName || hotelForDay.hotelName || segment.hotelName || ''),
                                           hotel_code: String(selectedBookingForDay?.hotelCode || hotelForDay.hotelCode || '').trim() || undefined,
                                           provider: String(selectedBookingForDay?.provider || hotelForDay.provider || '').trim() || undefined,
                                           selected_room_type_title: String(
                                             selectedBookingForDay?.roomType ||
                                             selectedBookingForDay?.roomTypeName ||
                                             selectedBookingForDay?.room_type_title ||
                                             hotelForDay.roomType ||
                                             hotelForDay.roomTypeName ||
                                             hotelForDay.room_type_title ||
                                             hotelForDay.room_type ||
                                             hotelForDay.selectedRoomType ||
                                             selectedRoomTypeFromHotelRows?.roomType ||
                                             selectedRoomTypeFromHotelRows?.roomTypeName ||
                                             selectedRoomTypeFromHotelRows?.room_type_title ||
                                             selectedRoomTypeFromHotelRows?.room_type ||
                                             ''
                                           ).trim() || undefined,
                                        });
                                      } else {
                                        toast.error('Hotel information not available');
                                      }
                                    }}
                                    title="Select room categories"
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {segment.type === "return" && (
                          <div className="flex items-center gap-3 text-sm text-[#6c6c6c]">
                            <Car className="h-5 w-5" />
                            <div>
                              <p className="font-medium text-[#4a4260]">
                                {segment.title || "Return to Origin and Relax"}
                              </p>
                              <p>
                                <Clock className="inline h-3 w-3 mr-1" />
                                {segment.time}
                                {segment.note && (
                                  <span className="ml-2">🔘 {segment.note}</span>
                                )}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>{/* end timeline row wrapper */}
                                     </div>
                  );
                })}

                <HouseboatJourneyNotice
                  preferHouseboats={day.preferHouseboats}
                  hasSightseeing={hasSightseeing}
                />

                {showHillStationJourneyMessage && (
                  <div className="mt-3 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                    <Coffee className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-amber-800">
                        Relax & Recharge — Long Journey Day
                      </p>

                      <p className="mt-1 text-sm leading-relaxed text-amber-700">
                        {hasSightseeing
                          ? "Today's journey involves an extended drive through hill-station roads. Your selected sightseeing experiences are included while keeping guest comfort, driver rest and safe travel in mind."
                          : "As today's journey involves an extended drive through hill-station roads, sightseeing is not scheduled to ensure guest comfort, allow time for driver rest and promote a safe travel experience."}

                        {hasHotelCheckin &&
                          " Enjoy a relaxing evening at your hotel."}
                      </p>
                    </div>
                  </div>
                )}

                </div>
  );
};
