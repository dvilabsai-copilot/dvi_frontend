import { useEffect } from "react";
import { QuotationWalletTopUpActions } from "../itinerary-details/QuotationWalletTopUpActions";
import { AgentAPI } from "@/services/agentService";
import { ItineraryService } from "@/services/itinerary";
import { canManuallyCreditWallet } from "@/services/accessControl";
import { useRef } from "react";
import { useState } from "react";
import { api } from "@/lib/api";
import { Building2, CheckCircle2, PlaneLanding, PlaneTakeoff, UserRound, X } from "lucide-react";
import { QuotationConfirmationDialogShell } from "../itinerary-details/QuotationConfirmationDialogShell";

export type OnlineHotelReviewStay = {
  id: string;
  city: string;
  checkIn: string;
  checkOut: string;
  roomCount: number;
  occupancy?: { adults: number; children: number; infants: number };
  hotelName: string;
  provider: string;
  roomType: string;
  requestedMeal: string;
  supplierMeal: string;
  rate: string;
  checkout?: Record<string, unknown>;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stays: OnlineHotelReviewStay[];
  total: number | null;
  agentId?: number | null;
};

const field = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-violet-600 focus:ring-1 focus:ring-violet-600";
const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const label = "block text-sm font-medium text-slate-700";

type VerifiedCheckout = { quoteId: string; total: number; currency: string; paymentEnabled: boolean; wallet?: { balance: number } };
export function OnlineHotelBookingReview({ open, onOpenChange, stays, total, agentId }: Props) {
  const [guest, setGuest] = useState({
    title: "Mr", name: "", age: "", mobile: "", email: "", nationality: "IN", requests: "",
    arrival: "", departure: "",
  });
  const [verified, setVerified] = useState<VerifiedCheckout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key: keyof typeof guest, value: string) => {
    setGuest(previous => ({ ...previous, [key]: value }));
    setVerified(null); setError("");
  };
  const formatMoney = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(value);
  const amount = total === null ? null : formatMoney(total);
  const prepare = async () => {
    if (busy) return;
    if (!Number.isSafeInteger(agentId) || Number(agentId) <= 0) { setError("Select a booking agent before verifying the hotel price."); return; }
    setBusy(true); setError(""); setVerified(null);
    try {
      const result = await api("itineraries/online-hotel-checkout/prepare", { method: "POST", body: { agentId: Number(agentId), guest, stays: stays.map(s => s.checkout) }, redirectOnForbidden: false });
      if (!result?.quoteId || result.currency !== "INR" || !Number.isFinite(result.total) || result.total <= 0) throw new Error("The server did not return a verified hotel total.");
      setVerified(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to verify this hotel. Please review the search."); }
    finally { setBusy(false); }
  };

  return (
    <QuotationConfirmationDialogShell open={open} onOpenChange={onOpenChange}
      title="Online Hotel Booking" description="Review the selected hotels and enter guest details. No booking or payment has been made.">
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); void prepare(); }}>
        <header className="flex items-start justify-between gap-4 pb-2">
          <div>
            <h1 className="text-2xl font-extrabold text-[#171c45] sm:text-3xl">Online Hotel Booking</h1>
            <p className="mt-1 text-sm text-slate-600">Review your selected hotels and enter the guest information.</p>
          </div>
          <button type="button" aria-label="Close hotel booking review" onClick={() => onOpenChange(false)}
            className="rounded-xl border border-violet-300 bg-white p-2.5 text-slate-600 hover:bg-violet-50">
            <X className="h-5 w-5" />
          </button>
        </header>

        <fieldset disabled={busy || !!verified} className="space-y-4">
        <section className={card} aria-label="Guest details">
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-xl bg-violet-50 p-3 text-violet-700"><UserRound className="h-6 w-6" /></span>
            <div><h2 className="font-bold text-[#171c45]">Enter Guest Details</h2><p className="text-sm text-slate-500">Lead guest information for the selected stays.</p></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.6fr)_repeat(4,minmax(0,1fr))]">
            <div>
              <label className={label} htmlFor="online-hotel-lead-name">Primary Guest Name (Lead Guest) *</label>
              <div className="flex gap-2">
                <select aria-label="Guest title" className={field + " max-w-24"} value={guest.title} onChange={e => update("title", e.target.value)}>
                  {["Mr", "Mrs", "Ms", "Miss", "Dr"].map(title => <option key={title}>{title}</option>)}
                </select>
                <input className={field} id="online-hotel-lead-name" required value={guest.name} onChange={e => update("name", e.target.value)} placeholder="Enter the Name" autoComplete="name" />
              </div>
            </div>
            <label className={label}>Age (Optional)<input type="number" min="1" max="120" className={field} value={guest.age} onChange={e => update("age", e.target.value)} placeholder="Enter Age" /></label>
            <label className={label}>Mobile Number *<input type="tel" required className={field} value={guest.mobile} onChange={e => update("mobile", e.target.value)} placeholder="Enter Contact No" autoComplete="tel" /></label>
            <label className={label}>Email ID (Optional)<input type="email" className={field} value={guest.email} onChange={e => update("email", e.target.value)} placeholder="Enter Email ID" autoComplete="email" /></label>
            <label className={label}>Nationality *<input required pattern="[A-Za-z]{2}" maxLength={2} className={field} value={guest.nationality} onChange={e => update("nationality", e.target.value.toUpperCase())} placeholder="Country code" /></label>
          </div>
          {guest.nationality !== "IN" && <p className="mt-2 text-xs text-amber-800">Search rates used Indian nationality. Refresh supplier rates for the actual nationality before booking.</p>}
          <label className={label + " mt-4"}>Special requests (Optional)<input className={field} value={guest.requests} onChange={e => update("requests", e.target.value)} placeholder="Meal preferences, special requests, etc." /></label>
          {stays.map((stay, index) => {
            const occupancy = stay.occupancy;
            return <div key={stay.id} className="mt-4 rounded-xl border border-violet-100 bg-violet-50/50 p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                <strong className="text-sm text-[#171c45]">Stay {index + 1} · {stay.city}</strong>
                {occupancy && <><span>Adults {occupancy.adults}</span><span>Children {occupancy.children}</span><span>Infants {occupancy.infants}</span></>}
                <span>Rooms {stay.roomCount}</span>
              </div>
            </div>;
          })}
          <p className="mt-3 text-sm text-slate-500">Additional passenger names are entered in the secure confirmation page.</p>
        </section>

        <section className={card} aria-label="Arrival and departure details">
          <h2 className="font-bold text-[#171c45]">Arrival &amp; Departure Details</h2>
          <p className="mb-4 text-sm text-slate-500">Optional flight or train information.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <label className={label}><span className="flex items-center gap-2"><PlaneLanding className="h-4 w-4 text-violet-700" /> Arrival Details</span>
              <textarea rows={2} className={field + " h-auto py-2"} value={guest.arrival} onChange={e => update("arrival", e.target.value)} placeholder="Flight or train name, number, date and time..." />
            </label>
            <label className={label}><span className="flex items-center gap-2"><PlaneTakeoff className="h-4 w-4 text-violet-700" /> Departure Details</span>
              <textarea rows={2} className={field + " h-auto py-2"} value={guest.departure} onChange={e => update("departure", e.target.value)} placeholder="Flight or train name, number, date and time..." />
            </label>
          </div>
        </section>

        </fieldset>
        <section className={card} aria-label="Selected hotel stays">
          <h2 className="mb-4 flex items-center gap-2 font-bold text-[#171c45]"><Building2 className="h-5 w-5 text-violet-700" /> Selected Hotel Stays</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-violet-50 text-slate-700"><tr>{["Hotel / Location", "Check-in", "Check-out", "Rooms & meal plan", "Quoted rate"].map(heading => <th key={heading} className="whitespace-nowrap p-3">{heading}</th>)}</tr></thead>
              <tbody>{stays.map(stay => <tr key={stay.id} className="border-b border-slate-100 align-top">
                <td className="p-3"><strong>{stay.hotelName}</strong><div className="text-xs text-slate-500">{stay.city} · {stay.provider}</div></td>
                <td className="whitespace-nowrap p-3">{stay.checkIn}</td><td className="whitespace-nowrap p-3">{stay.checkOut}</td>
                <td className="p-3">{stay.roomType} · {stay.roomCount} {stay.roomCount === 1 ? "room" : "rooms"}<div className="text-xs text-slate-600">Requested: {stay.requestedMeal || "Not specified"} · Supplier: {stay.supplierMeal || "Not confirmed"}</div></td>
                <td className="whitespace-nowrap p-3 font-semibold">{stay.rate}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-right">
            <p className="text-sm text-slate-600">{verified ? "Verified hotel payable total" : "Combined hotel stay estimate"}</p>
            <strong className="text-lg text-[#171c45]">{verified ? formatMoney(verified.total) : amount ?? "Verify supplier rate to calculate total"}</strong>
          </div>
          <p className="mt-3 text-xs text-slate-500">Supplier availability, final taxes, cancellation terms and payment amount must be verified before booking.</p>
        </section>

        {verified && Number(agentId) > 0 &&
          typeof verified.wallet?.balance === "number" && (
          <OnlineHotelWalletSummary
            key={`${agentId}-${verified.quoteId}`}
            agentId={Number(agentId)}
            quoteId={verified.quoteId}
            total={verified.total}
            initialBalance={verified.wallet.balance}
          />
        )}
<footer className={card + " flex flex-wrap items-center justify-between gap-3"}>
          <div className="flex-1">
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {verified && <p role="status" className="flex items-center gap-2 text-sm font-medium text-green-700"><CheckCircle2 className="h-4 w-4" /> Guest details saved · Verified quote {verified.quoteId}</p>}
            {verified && typeof verified.wallet?.balance === "number" && <p className="text-sm text-slate-600">Wallet balance: {formatMoney(verified.wallet.balance)}{verified.wallet.balance < verified.total ? " · Recharge required in confirmation" : ""}</p>}
            {verified && !verified.paymentEnabled && <p className="text-sm text-amber-800">Supplier payment is disabled in this environment. No charge has been made.</p>}
            {!verified && <p className="text-sm text-slate-600">Verify the selected supplier rate to calculate the final payable amount. No payment is taken here.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Back to Hotels</button>
            <button type="submit" disabled={busy || !!verified} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">{busy ? "Verifying supplier rate…" : "Verify Price & Save Guest"}</button>
            <button type="button" disabled={!verified?.paymentEnabled || busy} onClick={() => { if (verified?.paymentEnabled) window.location.assign("/itinerary-details/" + encodeURIComponent(verified.quoteId)); }} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Confirm &amp; Pay</button>

          </div>
        </footer>
      </form>
    </QuotationConfirmationDialogShell>
  );
}

function OnlineHotelWalletSummary({
  agentId, quoteId, total, initialBalance,
}: {
  agentId: number;
  quoteId: string;
  total: number;
  initialBalance: number;
}) {
  const [balance, setBalance] = useState(initialBalance);
  const [amount, setAmount] = useState(
    initialBalance < total
      ? String(Math.ceil(total - initialBalance)) : ""
  );
  const [remark, setRemark] = useState(
    `Cash wallet top-up for quotation ${quoteId}`
  );
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);

  const formatMoney = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);

  const shortfall = Math.max(total - balance, 0);

  useEffect(() => {
    setAmount(shortfall > 0 ? String(Number(shortfall.toFixed(2))) : "");
    setRemark(`Cash wallet top-up before confirming quotation ${quoteId}`);
  }, [shortfall, quoteId]);

  const readBalance = async () => {
    const response = await ItineraryService.checkWalletBalance(agentId);
    const data = response as unknown as Record<string, unknown>;
    const raw = data.balance ?? data.wallet_balance ?? data.walletBalance;

    if (raw == null || raw === "" || !Number.isFinite(Number(raw))) {
      throw new Error("Invalid wallet balance response.");
    }

    setBalance(Number(raw));
  };

  const refreshWallet = async () => {
    if (lock.current) return;
    lock.current = true;
    setSubmitting(true);
    try {
      await readBalance();
      setMessage("Wallet balance refreshed.");
    } catch {
      setMessage("Unable to refresh wallet balance.");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  const addCashWallet = async () => {
    if (lock.current || uncertain || !canManuallyCreditWallet()) return;

    const cash = Number(Number(amount).toFixed(2));

    if (!Number.isFinite(cash) || cash <= 0 || !remark.trim()) {
      setMessage("Enter a valid cash amount and remark.");
      return;
    }

    if (!window.confirm(`Add ${formatMoney(cash)} to the selected partner wallet?`)) return;

    lock.current = true;
    setSubmitting(true);

    try {
      await AgentAPI.addCashWallet(agentId, cash, remark.trim());
      setAmount("");
      setMessage("Cash wallet amount added.");
      try {
        await readBalance();
      } catch {
        setMessage("Cash added. Refresh Wallet to update the balance.");
      }
    } catch {
      setUncertain(true);
      setMessage("Credit outcome uncertain. Check the wallet ledger before retrying.");
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <h3 className="font-bold text-[#171c45]">Wallet Summary</h3>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Current Wallet Balance</p>
          <strong className="text-violet-700">{formatMoney(balance)}</strong>
        </div>
        <div>
          <p className="text-xs text-slate-500">Hotel Amount</p>
          <strong className="text-violet-700">{formatMoney(total)}</strong>
        </div>
        <div>
          <p className="text-xs text-slate-500">Balance After Booking</p>
          <strong className={shortfall > 0 ? "text-red-600" : "text-green-700"}>
            {formatMoney(balance - total)}
          </strong>
        </div>
      </div>

      <details open className="rounded-xl border border-slate-200 p-4">
        <summary className="cursor-pointer font-medium text-sm">
          View payment requirements and wallet recharge
        </summary>

        <div className="mt-4 space-y-3">
          <p className="text-sm">Quotation No: {quoteId}</p>

          {shortfall > 0 && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-700">
              <strong>Agent wallet balance is insufficient</strong>
              <p>Shortfall: {formatMoney(shortfall)}</p>
            </div>
          )}

          <QuotationWalletTopUpActions
            amount={amount}
            setAmount={setAmount}
            remark={remark}
            setRemark={setRemark}
            submitting={submitting}
            agentId={agentId}
            onSubmit={addCashWallet}
            onRefresh={refreshWallet}
          />

          {message && <p role="status" className="text-sm">{message}</p>}
        </div>
      </details>
    </section>
  );
}
