import { useId, useRef, useState, type FormEvent } from "react";
import { FileText, Loader2, Mail, Send } from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDisplayDate } from "./hotelList.utils";
import {
  offlineBookingKey, offlineHotelBookingApi, offlineVoucherStay,
  type OfflineBookingDetails, type OfflineBookingStay, type OfflineVoucherStay, type OfflineVoucherTemplate,
  type SavedOfflineBooking,
} from "./offlineHotelBooking";
import styles from "./OfflineHotelBookingDialog.module.css";

type EmailTarget = {
  stay: OfflineBookingStay;
  details: OfflineBookingDetails;
  requiresPhone: boolean;
  savedVersion: number | undefined;
  hasDraft: boolean;
};

type VoucherContact = { email: string; phone: string };
// DVI SCRUM-466 selected primary recipient and preview notes
type SendMode = "selected" | "all";
type VoucherToSend = OfflineVoucherStay & { version: number; recipientEmail?: string };

function savedVoucherFor({ stay, details, savedVersion, hasDraft }: EmailTarget, mode: SendMode): VoucherToSend | undefined {
  const recipientEmail = details.emails[0]?.trim();
  if (hasDraft || savedVersion === undefined || !(mode === "selected" ? recipientEmail : details.emails.some(email => email.trim()))) return;
  return { ...offlineVoucherStay(stay), version: savedVersion, ...(mode === "selected" ? { recipientEmail } : {}) };
}

type EmailActionsProps = {
  planId: number;
  groupType: number;
  selected: EmailTarget[];
  all: EmailTarget[];
  saving: boolean;
  sending: boolean;
  sendTarget: HTMLElement | null;
  onSendingChange: (sending: boolean) => void;
  onSaveVoucherBooking: (stay: OfflineBookingStay, details: OfflineBookingDetails, version: number) => Promise<SavedOfflineBooking>;
  onReviewBooking: (stay: OfflineBookingStay) => void;
};

// DVI Hotel Stays approved expandable table V3: use the same saved-details preview API for the clicked stay.
export function OfflineHotelVoucherPreview({ planId, groupType, stay, details, disabled, onSaveNotes, notesDisabled }: {
  planId: number; groupType: number; stay: OfflineBookingStay; details: OfflineBookingDetails; disabled: boolean;
  onSaveNotes: (notes: string) => Promise<OfflineBookingDetails>; notesDisabled: boolean;
}) {
  const template: OfflineVoucherTemplate = "hotel-voucher";
  const descriptionId = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState("");
  const previewRequest = useRef(0);
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState("");
  const [editingNotes, setEditingNotes] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [noteMessage, setNoteMessage] = useState("");
  const notesWrite = useRef(false);
  const saveNotes = async () => {
    if (notesWrite.current || notesDisabled || disabled || notes === savedNotes) return;
    notesWrite.current = true;
    setSavingNotes(true);
    setNoteError("");
    setNoteMessage("");
    try {
      const saved = await onSaveNotes(notes);
      const value = saved.cancellationNotes ?? "";
      setSavedNotes(value);
      setNotes(value);
      setNoteMessage("Cancellation policy saved.");
      const request = ++previewRequest.current;
      try {
        const voucher = await offlineHotelBookingApi.previewVoucher(
          planId, groupType, template, offlineVoucherStay(stay), { ...saved, emails: [] },
        );
        if (request === previewRequest.current) { setPreview(voucher); setPreviewError(""); }
      } catch {
        setNoteError("Policy saved, but preview could not refresh. Close and reopen Preview Voucher.");
      }
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : "Unable to save cancellation policy.");
    } finally { notesWrite.current = false; setSavingNotes(false); }
  };
  const changePreviewOpen = async (open: boolean) => {
    if (!open) {
      if (notesWrite.current) return;
      if (notes !== savedNotes && !window.confirm("Discard unsaved cancellation policy text?")) return;
      previewRequest.current++;
      setPreviewOpen(false);
      return;
    }
    if (disabled) return;
    const request = ++previewRequest.current;
    setPreview(null);
    setPreviewError("");
    setPreviewOpen(true);
    const value = details.cancellationNotes ?? "";
    setNotes(value); setSavedNotes(value); setEditingNotes(false); setNoteError(""); setNoteMessage("");
    try {
      const voucher = await offlineHotelBookingApi.previewVoucher(
        planId, groupType, template, offlineVoucherStay(stay), { ...details, emails: [] },
      );
      if (request === previewRequest.current) setPreview(voucher);
    } catch (error) {
      if (request === previewRequest.current) {
        setPreviewError(error instanceof Error ? error.message : "Unable to preview the voucher.");
      }
    }
  };

  return (
        <Dialog open={previewOpen} onOpenChange={(open) => void changePreviewOpen(open)}>
          <DialogTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className={styles.rowVoucher}
              aria-label="Preview Voucher" title={`Preview voucher for ${stay.hotelName}`} aria-describedby={descriptionId} disabled={disabled}>
              <FileText aria-hidden="true" />
              <span id={descriptionId} className="sr-only">{stay.hotelName}</span>
            </Button>
          </DialogTrigger>
          <DialogContent className={styles.voucherPreview}>
            <DialogTitle>Preview Voucher</DialogTitle>
            <DialogDescription>{preview?.subject ?? stay.hotelName}</DialogDescription>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingNotes(open => !open)}
                disabled={savingNotes} aria-expanded={editingNotes}>Edit Cancellation Policy</Button>
              {noteMessage && <span role="status" className="text-sm text-green-700">{noteMessage}</span>}
            </div>
            {editingNotes && <div className="rounded-md border border-violet-200 bg-violet-50/40 p-2">
              <label className="block text-sm font-semibold" htmlFor={descriptionId + "-notes"}>Cancellation policy text</label>
              <textarea id={descriptionId + "-notes"} maxLength={2000} rows={3} value={notes}
                disabled={notesDisabled || savingNotes || disabled} onChange={event => setNotes(event.target.value)}
                className="mt-1 w-full rounded-md border bg-white p-2 text-sm resize-y"
                placeholder="Enter hotel cancellation terms" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{notesDisabled ? "Save pending hotel booking details first." : notes.length + "/2000"}</span>
                <Button type="button" size="sm" disabled={notesDisabled || savingNotes || disabled || notes === savedNotes}
                  onClick={() => void saveNotes()}>{savingNotes ? "Saving policy…" : "Save Cancellation Policy"}</Button>
              </div>
            </div>}
            {noteError && <p role="alert" className={styles.error}>{noteError}</p>}
            {previewError ? <p role="alert" className={styles.error}>{previewError}</p>
              : preview ? <iframe title="Hotel voucher email" srcDoc={preview.html} sandbox="" style={editingNotes ? { height: "min(42dvh, 480px)" } : undefined} />
                : <p role="status">Loading voucher…</p>}
          </DialogContent>
        </Dialog>
  );
}

export function OfflineHotelEmailActions({
  planId, groupType, selected, all, saving, sending, sendTarget, onSendingChange, onSaveVoucherBooking, onReviewBooking,
}: EmailActionsProps) {
  const template: OfflineVoucherTemplate = "hotel-voucher";
  const [feedback, setFeedback] = useState<{ summary: string; issues: string[] }>();
  const [contactKeys, setContactKeys] = useState<Set<string>>();
  const [contactEdits, setContactEdits] = useState<Record<string, VoucherContact>>({});
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});
  const sendButton = useRef<HTMLButtonElement | null>(null);
  const [sendMode, setSendMode] = useState<SendMode>("selected");
  const sendInFlight = useRef(false);
  const contactTargets = all.filter(({ stay }) => contactKeys?.has(offlineBookingKey(stay)));
  const contactsToSave = contactTargets.filter((target) => !savedVoucherFor(target, sendMode));
  const draftTargets = contactsToSave.filter(({ hasDraft }) => hasDraft);
  const firstDraft = draftTargets[0]?.stay;

  const contactFor = ({ stay, details }: EmailTarget): VoucherContact => contactEdits[offlineBookingKey(stay)] ?? {
    email: details.emails.find((email) => email.trim()) ?? "",
    phone: details.phone,
  };

  const deliver = async (stays: VoucherToSend[]) => {
    try {
      const { results } = await offlineHotelBookingApi.sendVouchers(planId, groupType, template, stays);
      const stayByKey = new Map(stays.map((stay) => [offlineBookingKey(stay), stay]));
      const sent = results.filter((result) => result.status === "sent").length;
      const demo = results.filter((result) => result.status === "demo").length;
      const issues = results.flatMap((result) => {
        if (!result.message && (result.status === "sent" || result.status === "demo")) return [];
        const stay = stayByKey.get(result.key);
        return [`${stay ? `${stay.hotelName} (${stay.checkIn})` : "Hotel stay"}: ${result.message || "Some recipients were rejected."}`];
      });
      setFeedback({
        summary: [
          sent ? `${sent} ${sent === 1 ? "voucher" : "vouchers"} sent.` : "",
          demo ? `${demo} sent to the demo inbox.` : "",
          issues.length ? `${issues.length} ${issues.length === 1 ? "stay needs" : "stays need"} attention.` : "",
        ].filter(Boolean).join(" "),
        issues,
      });
    } catch (error) {
      // DVI SCRUM-466 bounded voucher delivery: a network failure can occur after SMTP accepted the message.
      const message = error instanceof Error ? error.message : "Unable to send vouchers.";
      setFeedback({ summary: "", issues: [message.includes("before retrying") ? message : message + " Check the recipient inbox and backend logs before retrying."] });
    }
  };

  const send = async (targets: EmailTarget[], button: HTMLButtonElement, mode: SendMode) => {
    if (saving || sending || sendInFlight.current || !targets.length) return;
    setSendMode(mode);
    setFeedback(undefined);
    const vouchers = targets.flatMap((target) => {
      const saved = savedVoucherFor(target, mode);
      return saved ? [saved] : [];
    });
    if (vouchers.length !== targets.length) {
      sendButton.current = button;
      setContactEdits({});
      setContactErrors({});
      setContactKeys(new Set(targets.map(({ stay }) => offlineBookingKey(stay))));
      return;
    }
    sendInFlight.current = true;
    onSendingChange(true);
    try {
      await deliver(vouchers);
    } finally {
      sendInFlight.current = false;
      onSendingChange(false);
    }
  };

  const saveAndSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || sending || sendInFlight.current || !contactTargets.length || firstDraft) return;
    sendInFlight.current = true;
    onSendingChange(true);
    setContactErrors({});
    const vouchers: VoucherToSend[] = [];
    const errors: Record<string, string> = {};
    try {
      for (const target of contactTargets) {
        const existing = savedVoucherFor(target, sendMode);
        if (existing) {
          vouchers.push(existing);
          continue;
        }
        const { stay, details, savedVersion } = target;
        const { email, phone } = contactFor(target);
        try {
          const saved = await onSaveVoucherBooking(stay, {
            ...details,
            emails: [email.trim(), ...details.emails.filter((address) => address.trim()).slice(1)],
            phone: phone.trim(),
          }, savedVersion ?? 0);
          vouchers.push({ ...offlineVoucherStay(stay), version: saved.version, ...(sendMode === "selected" ? { recipientEmail: email.trim() } : {}) });
        } catch (error) {
          errors[offlineBookingKey(stay)] = error instanceof Error ? error.message : "Unable to save this booking.";
        }
      }
      if (Object.keys(errors).length) {
        setContactErrors(errors);
        return;
      }
      await deliver(vouchers);
      setContactKeys(undefined);
    } finally {
      sendInFlight.current = false;
      onSendingChange(false);
    }
  };

  return (
    <>
      {sendTarget && createPortal(
        <div className={styles.hotelSendActions} role="group" aria-label="Send hotel vouchers">
          <Button type="button" variant="outline" size="sm" className={styles.emailOutline}
            disabled={saving || sending || !selected.length} title="Send only to the primary email of each checked hotel, without automatic CC" onClick={(event) => void send(selected, event.currentTarget, "selected")}>
            {sending && sendMode === "selected" ? <Loader2 className="motion-safe:animate-spin" aria-hidden="true" /> : <Mail aria-hidden="true" />} {sending && sendMode === "selected" ? "Sending selected…" : `Send to Selected (${selected.length})`}
          </Button>
          <Button type="button" size="sm" className={styles.save}
            disabled={saving || sending || !all.length} onClick={(event) => void send(all, event.currentTarget, "all")}>
            {sending && sendMode === "all" ? <Loader2 className="motion-safe:animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
            {sending && sendMode === "all" ? "Sending all…" : "Send to All Hotels"}
          </Button>
        </div>, sendTarget)}
      {feedback && <div className={styles.emailFeedback} role={feedback.issues.length ? "alert" : "status"}>
        {feedback.summary && <p>{feedback.summary}</p>}
        {feedback.issues.length > 0 && <ul>{feedback.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>}
      </div>}
      <Dialog open={contactKeys !== undefined} onOpenChange={(open) => { if (!open && !sending) setContactKeys(undefined); }}>
        <DialogContent className={styles.voucherValidation} overlayClassName="bg-slate-950/45" hideClose
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            sendButton.current?.focus();
          }}>
          <form className={styles.contactForm} onSubmit={(event) => void saveAndSend(event)}>
            <DialogTitle>{firstDraft ? "Unsaved booking changes" : "Hotel contacts for vouchers"}</DialogTitle>
            <DialogDescription>
              {firstDraft
                ? "Use Save Booking for the stays below, then use Send to Selected or Send to All Hotels again."
                : "Check each email address. We’ll save these stays and send vouchers to the selected hotels."}
            </DialogDescription>
            <ul className={styles.validationStays} aria-label="Stays to save">
              {(firstDraft ? draftTargets : contactsToSave).map((target) => {
                const { stay, details, requiresPhone } = target;
                const key = offlineBookingKey(stay);
                const dates = `${formatDisplayDate(stay.checkIn)} – ${formatDisplayDate(stay.checkOut)}`;
                if (firstDraft) {
                  return <li key={key}><strong>{stay.hotelName}</strong><p className={styles.contactDates}>{dates}</p></li>;
                }
                const contact = contactFor(target);
                const otherEmails = details.emails.filter((email) => email.trim()).slice(1);
                return <li key={key}>
                  <fieldset disabled={sending}>
                    <legend>{stay.hotelName}</legend>
                    <p className={styles.contactDates}>{dates}</p>
                    <div className={styles.contactFields}>
                      <label className={styles.field}>
                        <span>Hotel email</span>
                        <Input type="email" required maxLength={254} value={contact.email}
                          onChange={(event) => setContactEdits({ ...contactEdits, [key]: { ...contact, email: event.target.value } })} />
                      </label>
                      <label className={styles.field}>
                        <span>Mobile number{requiresPhone ? "" : " (optional)"}</span>
                        <Input type="tel" required={requiresPhone} maxLength={32} value={contact.phone}
                          onChange={(event) => setContactEdits({ ...contactEdits, [key]: { ...contact, phone: event.target.value } })} />
                      </label>
                    </div>
                    {sendMode === "all" && otherEmails.length > 0 && <p className={styles.contactDates}>Also sending to {otherEmails.join(", ")}</p>}
                    {sendMode === "selected" && <p className={styles.contactDates}>Only this primary email will receive the voucher.</p>}
                    {contactErrors[key] && <p role="alert" className={styles.error}>{contactErrors[key]}</p>}
                  </fieldset>
                </li>;
              })}
            </ul>
            <div className={styles.contactFooter}>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={sending}>Back to hotel stays</Button>
              </DialogClose>
              {firstDraft ? (
                <Button type="button" className={styles.save} onClick={() => {
                  sendButton.current = null;
                  onReviewBooking(firstDraft);
                  setContactKeys(undefined);
                }}>Open booking to save</Button>
              ) : (
                <Button type="submit" className={styles.save} disabled={saving || sending}>
                  {sending ? "Saving and sending…" : "Save bookings and send vouchers"}
                </Button>
              )}
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
