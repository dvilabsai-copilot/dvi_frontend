import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";

/** Only prepares a hotel-only quotation. Booking, guests, wallet, and
 * confirmation are handled by the existing Book Total Package screen. */
export function OnlineHotelBookingReview({ stays, agentId, ready }: {
  stays: Record<string, unknown>[];
  agentId?: number | null;
  ready: boolean;
}) {
  const navigate = useNavigate();
  const requestId = useRef<string | null>(null);
  const active = useRef(false);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const prepare = async () => {
    if (!ready || pending.current) return;
    if (!Number.isSafeInteger(agentId) || Number(agentId) <= 0) {
      setError("Select a booking agent before continuing.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      requestId.current ??= crypto.randomUUID();
      const result = await api("itineraries/online-hotel-checkout/prepare", {
        method: "POST",
        body: { agentId: Number(agentId), draftId: requestId.current, stays },
        redirectOnForbidden: false,
      });
      if (typeof result?.quoteId !== "string" || !result.quoteId.trim() ||
          !Number.isSafeInteger(result.planId) || result.planId <= 0 ||
          result.currency !== "INR" || !Number.isFinite(result.total) || result.total <= 0) {
        throw new Error("The server did not return a verified hotel quotation.");
      }
      // Itinerary details reads server-side eligibility. Opening the shared
      // modal does not place a booking or debit the wallet.
      if (active.current) navigate("/itinerary-details/" + encodeURIComponent(result.quoteId) + "?openHotelConfirmation=1");
    } catch (e) {
      if (active.current) setError(e instanceof Error ? e.message : "Unable to prepare this hotel quotation.");
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  };

  return <div className="flex flex-col items-end gap-2">
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button type="button" disabled={!ready || busy} onClick={() => void prepare()}
      className="rounded-full bg-[#5c24e5] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#4c1cc2] disabled:cursor-not-allowed disabled:opacity-50">
      {busy ? "Preparing hotel quotation…" : "Continue to Hotel Booking →"}
    </button>
  </div>;
}
