export function confirmedTicketPath(quoteId: string) {
  return `/itinerary-details/${encodeURIComponent(quoteId)}?dviFrom=confirmed`;
}

export function bookingDetailsPath(booking: {
  quoteId: string;
  status: string;
  confirmedPlanId?: number;
}) {
  if (booking.status === "Confirmed") {
    const id = booking.confirmedPlanId;
    if (id && Number.isSafeInteger(id) && id > 0) return `/confirmed-itinerary/${id}`;
    return confirmedTicketPath(booking.quoteId);
  }
  return `/itinerary-details/${encodeURIComponent(booking.quoteId)}`;
}
