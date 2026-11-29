import { ApiError } from "@/lib/api";

export const UNCONFIRMED_ITINERARY_SAVE =
  "Your draft may already be saved. Check Latest Itinerary for this trip before retrying.";

export function getItinerarySaveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && [502, 503, 504].includes(error.status) && error.payload === null) {
    return UNCONFIRMED_ITINERARY_SAVE;
  }
  if (error instanceof Error && error.message.trim()) return error.message;
  return "There was an error while saving the itinerary.";
}
