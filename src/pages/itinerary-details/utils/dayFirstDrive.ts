import type { ItineraryDay } from "../itinerary-details.types";
import { parseDisplayMinutes } from "./timeline.utils";

const displayTime = /^(?:0?[1-9]|1[0-2]):[0-5]\d [AP]M$/;

export function getLaterFirstDrive({ startTime, segments }: Pick<ItineraryDay, "startTime" | "segments">) {
  const travel = segments.find(segment => segment.type === "travel");
  const firstDrive = travel?.timeRange.split(" - ")[0]?.trim();
  if (!firstDrive || !displayTime.test(firstDrive) || !displayTime.test(startTime)) return null;
  const start = parseDisplayMinutes(startTime);
  const departure = parseDisplayMinutes(firstDrive);
  return start !== null && departure !== null && departure > start ? firstDrive : null;
}
