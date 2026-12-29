type OnlineHotelCheckout = { paymentEnabled: boolean; state: string };

/** A funded wallet is not permission to submit a supplier booking. */
export function onlineHotelPaymentBlockReason(
  checkout: OnlineHotelCheckout | null | undefined,
  total: number,
  accepted: boolean,
): string | undefined {
  if (!checkout) return undefined;
  if (checkout.state !== "READY") return "This hotel quotation is not ready for payment. Refresh or contact support.";
  if (checkout.paymentEnabled !== true) return "Supplier payment is disabled in this environment. No charge has been made.";
  if (!Number.isFinite(total) || total <= 0) return "The verified hotel total is unavailable. Refresh the quotation.";
  if (!accepted) return "Review and accept the selected hotel details before confirming.";
  return undefined;
}
