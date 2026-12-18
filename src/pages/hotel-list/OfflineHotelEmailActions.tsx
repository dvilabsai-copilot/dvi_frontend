// DVI Hotel Stays policy-free V1
import { useId, useRef, useState, type FormEvent } from "react";
import {  Download,FileText, Loader2, Mail, Send } from "lucide-react";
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
// DVI SCRUM-466 selected hotel recipients and preview notes
type SendMode = "selected" | "all";
type VoucherToSend = OfflineVoucherStay & { version: number; recipientEmails?: string[] };

function uniqueVoucherEmails(emails: string[]): string[] {
  return [...new Map(emails.map(email => [email.trim().toLowerCase(), email.trim()])).values()].filter(Boolean);
}

function savedVoucherFor({ stay, details, savedVersion, hasDraft }: EmailTarget, mode: SendMode): VoucherToSend | undefined {
  const recipientEmails = uniqueVoucherEmails(details.emails);
  if (hasDraft || savedVersion === undefined || !recipientEmails.length) return;
  return { ...offlineVoucherStay(stay), version: savedVersion, ...(mode === "selected" ? { recipientEmails } : {}) };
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
export function OfflineHotelVoucherPreview({ planId, groupType, stay, details, disabled }: {
  planId: number; groupType: number; stay: OfflineBookingStay; details: OfflineBookingDetails; disabled: boolean;
}) {
  const template: OfflineVoucherTemplate = "hotel-voucher";
  const descriptionId = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [downloading, setDownloading] = useState(false);
const [downloadError, setDownloadError] = useState("");

const downloadInFlight = useRef(false);
  const previewRequest = useRef(0);
  const changePreviewOpen = async (open: boolean) => {
    if (!open) {
      previewRequest.current++;
      setPreviewOpen(false);
      return;
    }
    if (disabled) return;
    const request = ++previewRequest.current;
    setPreview(null);
    setPreviewError("");
    setDownloadError("");
    setPreviewOpen(true);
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

  const handleDownloadVoucher = async () => {
    if (!preview || downloadInFlight.current) return;

    downloadInFlight.current = true;
    setDownloading(true);
    setDownloadError("");

    let exportFrame: HTMLIFrameElement | null = null;

    try {
      const [{ default: html2canvas }, { jsPDF }] =
        await Promise.all([
          import("html2canvas"),
          import("jspdf"),
        ]);

      exportFrame = document.createElement("iframe");

      exportFrame.setAttribute(
        "sandbox",
        "allow-same-origin"
      );

      exportFrame.setAttribute("aria-hidden", "true");
      exportFrame.tabIndex = -1;

      Object.assign(exportFrame.style, {
        position: "fixed",
        left: "-12000px",
        top: "0",
        width: "1120px",
        height: "1000px",
        border: "0",
        pointerEvents: "none",
      });

      const frame = exportFrame;

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          reject(new Error("Voucher loading timed out."));
        }, 15000);

        frame.onload = () => {
          window.clearTimeout(timeout);
          resolve();
        };

        frame.onerror = () => {
          window.clearTimeout(timeout);
          reject(new Error("Unable to load voucher."));
        };

        frame.srcdoc = preview.html;
        document.body.appendChild(frame);
      });

      const doc = frame.contentDocument;

      if (!doc?.body) {
        throw new Error("Voucher content is unavailable.");
      }

      await doc.fonts?.ready;

      await Promise.all(
        Array.from(doc.images).map(async (image) => {
          image.loading = "eager";

          try {
            await image.decode();
          } catch {
            throw new Error(
              "Unable to load a voucher image."
            );
          }
        })
      );

      const width = Math.max(
        doc.body.scrollWidth,
        doc.documentElement.scrollWidth
      );

      const height = Math.max(
        doc.body.scrollHeight,
        doc.documentElement.scrollHeight
      );

      frame.style.height = `${height}px`;

      const canvas = await html2canvas(doc.body, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        logging: false,
        width,
        height,
        windowWidth: width,
        windowHeight: height,
        imageTimeout: 15000,
      });

      if (!canvas.width || !canvas.height) {
        throw new Error("Voucher PDF is empty.");
      }

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const margin = 8;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      const contentWidth = pageWidth - margin * 2;
      const contentHeight = pageHeight - margin * 2;

      const pixelsPerPage = Math.floor(
        (contentHeight * canvas.width) / contentWidth
      );

      let offset = 0;
      let pageIndex = 0;

      while (offset < canvas.height) {
        const sliceHeight = Math.min(
          pixelsPerPage,
          canvas.height - offset
        );

        const pageCanvas = document.createElement("canvas");

        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight;

        const context = pageCanvas.getContext("2d");

        if (!context) {
          throw new Error("Unable to generate PDF page.");
        }

        context.drawImage(
          canvas,
          0,
          offset,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight
        );

        if (pageIndex > 0) {
          pdf.addPage();
        }

        const imageHeight =
          (sliceHeight * contentWidth) / canvas.width;

        pdf.addImage(
          pageCanvas.toDataURL("image/png"),
          "PNG",
          margin,
          margin,
          contentWidth,
          imageHeight
        );

        offset += sliceHeight;
        pageIndex++;
      }

      const bookingId =
        preview.subject.match(/#([A-Za-z0-9-]+)/)?.[1] ??
        String(planId);

      const hotelName = stay.hotelName
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

      pdf.save(
        `Hotel-Voucher-${bookingId}-${hotelName}.pdf`
      );

    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : "Unable to download hotel voucher."
      );
    } finally {
      exportFrame?.remove();
      downloadInFlight.current = false;
      setDownloading(false);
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
  <div className="flex flex-wrap items-center justify-between gap-3 pr-8">

    <div className="min-w-0 flex-1">
      <DialogTitle>
        Preview Voucher
      </DialogTitle>

      <DialogDescription className="mt-2">
        {preview?.subject ?? stay.hotelName}
      </DialogDescription>
    </div>

    <Button
      type="button"
      disabled={!preview || downloading}
      onClick={() => void handleDownloadVoucher()}
      className="shrink-0 gap-2 rounded-lg bg-violet-600 px-4 text-white hover:bg-violet-700"
    >
      {downloading ? (
        <Loader2
          className="h-4 w-4 animate-spin"
          aria-hidden="true"
        />
      ) : (
        <Download
          className="h-4 w-4"
          aria-hidden="true"
        />
      )}

      {downloading
        ? "Downloading..."
        : "Download Voucher"}
    </Button>

  </div>

  {downloadError && (
    <p role="alert" className={styles.error}>
      {downloadError}
    </p>
  )}

  {previewError ? (
    <p role="alert" className={styles.error}>
      {previewError}
    </p>
  ) : preview ? (
    <iframe
      title="Hotel voucher email"
      srcDoc={preview.html}
      sandbox=""
    />
  ) : (
    <p role="status">Loading voucher…</p>
  )}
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
          vouchers.push({ ...offlineVoucherStay(stay), version: saved.version, ...(sendMode === "selected" ? { recipientEmails: uniqueVoucherEmails(saved.details.emails) } : {}) });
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
            disabled={saving || sending || !selected.length} title="Send to all saved email addresses of each checked hotel, without automatic CC" onClick={(event) => void send(selected, event.currentTarget, "selected")}>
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
                    {otherEmails.length > 0 && <p className={styles.contactDates}>Also sending to {otherEmails.join(", ")}</p>}
                    {sendMode === "selected" && <p className={styles.contactDates}>All saved hotel email addresses will receive the voucher.</p>}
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
