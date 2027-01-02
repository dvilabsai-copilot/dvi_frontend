// DVI Hotel Stays policy-free V1
import { Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BedDouble, CalendarDays, ChevronDown, Info, Layers, Loader2, MapPin, Plus, Search, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import * as RoomTotalTooltip from "@radix-ui/react-tooltip";
import type { ItineraryHotelDetailsResponse, ItineraryHotelRow, ItineraryHotelSelectionRouteState } from "../itinerary-details/itinerary-details.types";
import { LEAD_GUEST_SALUTATIONS } from "../itinerary-details/hooks/useQuotationState";
import { formatDisplayDate } from "./hotelList.utils";
import { OfflineHotelEmailActions, OfflineHotelVoucherPreview } from "./OfflineHotelEmailActions";
import { AllVoucherMenu } from "./AllVoucherMenu";
import {
  getOfflineBookingStays, getPersistedOfflineBookingStays, offlineBookingContactRequirements, offlineBookingKey, offlineBookingStatusLabels, offlineHotelBookingApi, offlineRoomMealPlan,
  retainExistingBookingRanges,
  type ItineraryLeadGuest, type OfflineBookingDetails, type OfflineBookingRoom, type OfflineBookingStatus,
  type OfflineBookingStay, type OfflineBookingOccupancy, type OfflineHotelBookingDefaults, type SavedOfflineBooking,
} from "./offlineHotelBooking";
import styles from "./OfflineHotelBookingDialog.module.css";
import { OfflineBookingPanelContext } from "./OfflineBookingPanelContext";

type BookingDialogProps = {
  bottomTriggerContainer?: HTMLSpanElement | null;
  planId: number;
  groupType: number | null;
  groupLabel?: string;
  rows: ItineraryHotelRow[];
  loadFreshHotelDetails?: () => Promise<ItineraryHotelDetailsResponse>;
  savedRoutes?: ItineraryHotelSelectionRouteState[];
  destinations?: Record<number, string>;
  roomCount: number;
  occupancy?: OfflineBookingOccupancy;
  groupChanging: boolean;
};

// DVI SCRUM-466 manual supplement price persistence: auto-save only valid bed-price edits, never implicitly save status/contact/room-layout changes.
export function hasOnlySupplementPriceEdits(saved: OfflineBookingDetails, edited: OfflineBookingDetails): boolean {
  if (saved.rooms.length !== edited.rooms.length || !edited.rooms.length) return false;
  const validRate = (value: number) => Number.isFinite(value) && value >= 0 &&
    Number.isSafeInteger(Math.round(value * 100)) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7;
  if (!edited.rooms.every(room => validRate(room.extraBedRate) && validRate(room.childWithoutBedRate))) return false;
  const withoutRates = (details: OfflineBookingDetails) => ({ ...details, rooms: details.rooms.map(room => {
    const { extraBedRate, childWithoutBedRate, ...rest } = room;
    return rest;
  }) });
  if (JSON.stringify(withoutRates(saved)) !== JSON.stringify(withoutRates(edited))) return false;
  return edited.rooms.some((room, i) => room.extraBedRate !== saved.rooms[i].extraBedRate ||
    room.childWithoutBedRate !== saved.rooms[i].childWithoutBedRate);
}

// Validate all rows, including collapsed/inactive stays, before automatic persistence.
export function validateOfflineBookingDraft(stay: OfflineBookingStay, details: OfflineBookingDetails, previous?: OfflineBookingDetails): string {
  const required = hotelStayContactRequirements(details.status, previous);
  const emails = details.emails.map(value => value.trim()).filter(Boolean);
  if (required.name && !details.confirmedBy.trim()) return "Enter the hotel contact name.";
  if (required.phone && !details.phone.trim()) return "Enter the hotel contact mobile number.";
  if (required.email && !emails.length) return "Enter the hotel contact email.";
  if (details.confirmedBy.length > 250 || details.phone.length > 32 || details.emails.length > 20 ||
      emails.some(value => value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) return "Enter valid hotel contact details.";
  if (!details.rooms.length || details.rooms.length > 100) return "Enter at least one valid room category.";
  for (const room of details.rooms) {
    if (!room.category.trim()) return "Select a room category.";
    if (room.nightDate && (room.nightDate < stay.checkIn || room.nightDate >= stay.checkOut)) return "Check the room night dates.";
    if (!Number.isSafeInteger(room.quantity) || room.quantity < 1 ||
        ![room.extraBeds, room.childrenWithoutBed].every(value => Number.isSafeInteger(value) && value >= 0)) return "Enter valid room quantities.";
    if (![room.rate, room.extraBedRate, room.childWithoutBedRate].every(value => Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 100)) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7)) return "Enter valid room rates (up to two decimals).";
  }
  return "";
}

type BookingDrafts = Record<string, { details: OfflineBookingDetails; version: number }>;
const emptyDrafts: BookingDrafts = {};
const emptyLeadGuest: ItineraryLeadGuest = { salutation: "", name: "", contactNo: "" };

const statuses = Object.keys(offlineBookingStatusLabels) as OfflineBookingStatus[];
const formatRoomRate = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const roomFields = [
  { key: "quantity", label: "Room qty", step: 1, min: 1 },
  { key: "rate", label: "Rate per night", step: 0.01, currency: true },
  { key: "extraBeds", label: "Extra bed qty", step: 1 },
  { key: "extraBedRate", label: "Extra bed price", step: 0.01, currency: true },
  { key: "childrenWithoutBed", label: "Child no bed qty", step: 1 },
  { key: "childWithoutBedRate", label: "Child no bed price", step: 0.01, currency: true },
] as const;

const emptyRoom: OfflineBookingRoom = {
  category: "", quantity: 1, rate: 0, extraBeds: 0, extraBedRate: 0,
  childrenWithoutBed: 0, childWithoutBedRate: 0,
};

function roomCategoryRows(rooms: OfflineBookingRoom[]): number[][] {
  const rows: number[][] = [];
  const datedByCategory = new Map<string, number[][]>();
  rooms.forEach((room, index) => {
    if (!room.nightDate) {
      rows.push([index]);
      return;
    }
    const categoryRows = datedByCategory.get(room.category) ?? [];
    const matching = categoryRows.find(row => row.every(i => rooms[i].nightDate !== room.nightDate));
    if (matching) {
      matching.push(index);
      return;
    }
    const row = [index];
    rows.push(row);
    categoryRows.push(row);
    datedByCategory.set(room.category, categoryRows);
  });
  return rows;
}

// DVI SCRUM-466 room nights and totals: display-only, never rewrite nightly rates.
export function calculateOfflineRoomRowTotal(rooms: readonly OfflineBookingRoom[], checkIn: string, checkOut: string) {
  const day = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const time = Date.parse(value + "T00:00:00Z");
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
  };
  const start = day(checkIn), end = day(checkOut);
  const stayNights = (end - start) / 86400000;
  const invalid = (nights: number | null) => ({ nights, total: null, breakdown: "Total unavailable: check stay dates, quantities and rates." });
  if (!Number.isSafeInteger(stayNights) || stayNights < 1 || !rooms.length) return invalid(null);
  const dated = rooms.some(room => Boolean(room.nightDate));
  if (dated && rooms.some(room => !room.nightDate || !(day(room.nightDate) >= start && day(room.nightDate) < end))) return invalid(null);
  const nights = dated ? new Set(rooms.map(room => room.nightDate)).size : stayNights;
  // roomCategoryRows groups at most one record per date, or a single undated record.
  if ((dated && nights !== rooms.length) || (!dated && rooms.length !== 1)) return invalid(null);
  const groups = new Map<string, { nights: number; qty: number; rate: number; beds: number; bedRate: number; children: number; childRate: number }>();
  let totalPaise = 0;
  for (const room of rooms) {
    const qty = room.quantity, beds = room.extraBeds, children = room.childrenWithoutBed;
    const rate = Math.round(room.rate * 100), bedRate = Math.round(room.extraBedRate * 100), childRate = Math.round(room.childWithoutBedRate * 100);
    if (![qty, beds, children].every(v => Number.isSafeInteger(v) && v >= 0) || qty < 1 ||
        ![room.rate, room.extraBedRate, room.childWithoutBedRate].every(v => Number.isFinite(v) && v >= 0) ||
        ![rate, bedRate, childRate].every(Number.isSafeInteger)) return invalid(nights);
    const count = dated ? 1 : stayNights;
    const amount = count * (qty * rate + beds * bedRate + children * childRate);
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(totalPaise + amount)) return invalid(nights);
    totalPaise += amount;
    const key = JSON.stringify([qty, rate, beds, bedRate, children, childRate]);
    const existing = groups.get(key);
    if (existing) existing.nights += count;
    else groups.set(key, { nights: count, qty, rate, beds, bedRate, children, childRate });
  }
  const money = (paise: number) => formatRoomRate.format(paise / 100);
  const lines = Array.from(groups.values()).flatMap(g => {
    const prefix = g.nights + (g.nights === 1 ? " night × " : " nights × ");
    return [
      "Rooms: " + prefix + g.qty + " × " + money(g.rate) + " = " + money(g.nights * g.qty * g.rate),
      ...(g.beds ? ["Extra beds: " + prefix + g.beds + " × " + money(g.bedRate) + " = " + money(g.nights * g.beds * g.bedRate)] : []),
      ...(g.children ? ["Child no bed: " + prefix + g.children + " × " + money(g.childRate) + " = " + money(g.nights * g.children * g.childRate)] : []),
    ];
  });
  return { nights, total: totalPaise / 100, breakdown: [...lines, "Total: " + money(totalPaise)].join("\n") };
}

const formatRange = (stay: OfflineBookingStay) =>
  `${formatDisplayDate(stay.checkIn)} – ${formatDisplayDate(stay.checkOut)}`;

// Only collapse dates when the month AND year match; keep both endpoints otherwise.
export function formatCompactStayRange(checkIn: string, checkOut: string): string {
  const start = /^(\d{2}) (\S+) (\d{4})$/.exec(formatDisplayDate(checkIn));
  const end = /^(\d{2}) (\S+) (\d{4})$/.exec(formatDisplayDate(checkOut));
  if (!start || !end) return `${formatDisplayDate(checkIn)} – ${formatDisplayDate(checkOut)}`;
  const [, startDay, startMonth, startYear] = start;
  const [, endDay, endMonth, endYear] = end;
  const endLabel = `${endMonth}-${endYear.slice(-2)}`;
  if (startYear === endYear && startMonth === endMonth) return `${startDay}-${endDay} ${endLabel}`;
  return `${startDay} ${startMonth}-${startYear.slice(-2)} – ${endDay} ${endLabel}`;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={styles.field}><span>{label}</span>{children}</label>;
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" className={styles.remove} aria-label={label} onClick={onClick}>
      <Trash2 aria-hidden="true" />
    </Button>
  );
}

type StayContactSlots = { confirmed: ReactNode; email: ReactNode; phone: ReactNode; status: ReactNode };

// DVI Hotel Stays editable contact fields on every row V1
function StayContactEditor({ details, savedDetails, active, onChange, onEmailEditingChange, render }: {
  details: OfflineBookingDetails;
  savedDetails?: OfflineBookingDetails;
  active: boolean;
  onChange: (next: OfflineBookingDetails) => void;
  onEmailEditingChange: (id: string, editing: boolean) => void;
  render: (contacts: StayContactSlots) => ReactNode;
}) {
  const inactiveFormId = useId();
  // Inactive controls have no form owner, so their incomplete values cannot
  // block saving a different stay. The active controls retain native validation.
  const formOwner = active ? undefined : inactiveFormId + "-inactive-contact";
  const change = (patch: Partial<OfflineBookingDetails>) => onChange({ ...details, ...patch });
  const emails = details.emails.length ? details.emails : [""];
  const requiredContact = hotelStayContactRequirements(details.status, savedDetails);
  // DVI Hotel Stays manual sections and email dropdown V6
  const [emailMenuOpen, setEmailMenuOpen] = useState(false);
  const emailMenuId = useId();
  const [emailInputFocused, setEmailInputFocused] = useState(false);
  const emailEditing = emailMenuOpen || emailInputFocused;
  useEffect(() => {
    onEmailEditingChange(emailMenuId, emailEditing);
    return () => onEmailEditingChange(emailMenuId, false);
  }, [emailMenuId, emailEditing, onEmailEditingChange]);
  const emailMenuButton = useRef<HTMLButtonElement>(null);
  // DVI compact email outside dismissal
  const emailAreaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!emailMenuOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !emailAreaRef.current?.contains(event.target)) {
        setEmailMenuOpen(false);
        setEmailInputFocused(false);
      }
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [emailMenuOpen]);
  const closeEmailMenu = () => {
    setEmailMenuOpen(false);
    emailMenuButton.current?.focus();
  };

  return render({
            confirmed: (<Field label="Confirmed by">
              <Input form={formOwner} value={details.confirmedBy} placeholder="Name" required={requiredContact.name} maxLength={250}
                onChange={(event) => change({ confirmedBy: event.target.value })} />
            </Field>),
            email: (<div ref={emailAreaRef} className={styles.emailList}
              onClick={event => event.stopPropagation()}
              onFocusCapture={event => { if (event.target instanceof HTMLInputElement) setEmailInputFocused(true); }}
              onBlurCapture={event => { if (event.target instanceof HTMLInputElement) setEmailInputFocused(false); }}>
              <div className={`${styles.inputAction} ${styles.inlineEmailRow} ${styles.primaryEmailRow}`}>
                <Field label="Email ID">
                  <Input form={formOwner} type="email" value={emails[0]} placeholder="Email ID" required={requiredContact.email} maxLength={254}
                    onChange={event => change({ emails: emails.map((item, i) => i === 0 ? event.target.value : item) })} />
                </Field>
                <div className={styles.inlineContactTools}>
                  <Button type="button" variant="outline" size="sm" ref={emailMenuButton} className={styles.emailMenuToggle}
                    aria-label={`Manage email addresses (${emails.filter(email => email.trim()).length})`}
                    title="Manage email addresses" aria-expanded={emailMenuOpen} aria-controls={emailMenuId}
                    onClick={() => setEmailMenuOpen(open => !open)}>
                    <span>{emails.filter(email => email.trim()).length}</span><ChevronDown aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className={styles.emailAddIcon}
                    aria-label="Add Email ID" title="Add Email ID" disabled={emails.length >= 20}
                    onClick={() => { if (!emailMenuOpen && emails.length === 1) change({ emails: [...emails, ""] }); setEmailMenuOpen(!emailMenuOpen); }}>
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <div id={emailMenuId} className={styles.emailDropdown} hidden={!emailMenuOpen}
                role="group" aria-label="Additional email addresses"
                onKeyDown={event => {
                  if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeEmailMenu(); }
                }}
                onInvalidCapture={event => {
                  // Hidden fields must still participate in active-stay native validation.
                  if (!emailMenuOpen && active) {
                    event.preventDefault();
                    const target = event.target;
                    setEmailMenuOpen(true);
                    if (target instanceof HTMLElement) requestAnimationFrame(() => target.focus());
                  }
                }}>
                <div className={styles.emailDropdownHeader}>
                  <strong>Email addresses</strong>
                  <Button type="button" variant="ghost" size="sm" className={styles.emailDropdownDone} onClick={closeEmailMenu}>Done</Button>
                </div>
                <div className={styles.emailDropdownPrimary}>
                  <span>Primary email</span>
                  <RemoveButton label="Remove email 1" onClick={() => change({ emails: emails.length > 1 ? emails.slice(1) : [""] })} />
                </div>
                <div className={styles.emailDropdownList}>
                  {emails.length === 1 && <p className={styles.emailDropdownEmpty}>No additional email addresses.</p>}
                  {emails.slice(1).map((email, offset) => {
                    const index = offset + 1;
                    return <div className={styles.emailDropdownEntry} key={index}>
                      <Field label={`Email ID ${index + 1}`}>
                        <Input form={formOwner} type="email" value={email} maxLength={254}
                          onChange={event => change({ emails: emails.map((item, i) => i === index ? event.target.value : item) })} />
                      </Field>
                      <RemoveButton label={`Remove email ${index + 1}`}
                        onClick={() => change({ emails: emails.filter((_, i) => i !== index) })} />
                    </div>;
                  })}
                </div>
                <Button type="button" variant="ghost" size="sm" className={styles.emailDropdownAdd}
                  disabled={emails.length >= 20} onClick={() => change({ emails: [...emails, ""] })}>
                  <Plus aria-hidden="true" /> Add another email
                </Button>
              </div>
            </div>),
            phone: (<Field label="Mobile number">
              <Input form={formOwner} type="tel" value={details.phone} required={requiredContact.phone} maxLength={32}
                placeholder="Mobile no." onChange={event => change({ phone: event.target.value })} />
            </Field>),
            status: (<Field label="Status">
              <select form={formOwner} className={styles.select} aria-label="Status" data-status={details.status} value={details.status}
                onChange={(event) => change({ status: event.target.value as OfflineBookingStatus })}>
                {statuses.map((status) => <option key={status} value={status}>{offlineBookingStatusLabels[status]}</option>)}
              </select>
            </Field>),
          });
}

// Keep contact inputs inside their original form and hotel cell. The native
// top layer escapes the scrolling table without moving or duplicating fields.
function StayContactDropdown({ open, onOpenChange, onInvalid, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvalid: (event: FormEvent<HTMLDivElement>) => void;
  children: ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const changeRef = useRef(onOpenChange);
  changeRef.current = onOpenChange;

  useLayoutEffect(() => {
    const button = trigger.current;
    const content = panel.current;
    if (!button || !content || !open) return;
    const native = typeof content.showPopover === "function";
    if (native) {
      content.setAttribute("popover", "manual");
      content.showPopover();
    }
    const position = () => {
      const rect = button.getBoundingClientRect();
      const width = Math.min(420, Math.max(0, window.innerWidth - 24));
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const flip = below < Math.min(content.scrollHeight + 8, 260) && above > below;
      content.style.width = `${width}px`;
      content.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`;
      content.style.maxHeight = `${Math.max(0, (flip ? above : below) - 8)}px`;
      content.style.top = flip ? "auto" : `${rect.bottom + 8}px`;
      content.style.bottom = flip ? `${window.innerHeight - rect.top + 8}px` : "auto";
    };
    position();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !button.contains(event.target) && !content.contains(event.target)) {
        changeRef.current(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Let the nested email editor consume Escape first, without closing Hotel Stays.
      const email = content.querySelector<HTMLElement>('[role="group"][aria-label="Additional email addresses"]:not([hidden])');
      event.preventDefault();
      event.stopPropagation();
      if (email) {
        email.querySelector<HTMLButtonElement>('button[class*="emailDropdownDone"]')?.click();
        return;
      }
      changeRef.current(false);
      button.focus();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      if (native) {
        if (content.matches(":popover-open")) content.hidePopover();
        content.removeAttribute("popover");
      }
    };
  }, [open]);

  return <div className={styles.contactDropdownAnchor}>
    <Button ref={trigger} type="button" variant="outline" size="sm" className={styles.rowDisclosure}
      aria-expanded={open} aria-controls={id} onClick={() => onOpenChange(!open)}>
      Hotel Contact <ChevronDown aria-hidden="true" />
    </Button>
    <div ref={panel} id={id} role="group" aria-label="Hotel contact details"
      className={styles.contactDropdownPanel} hidden={!open} onInvalidCapture={onInvalid}
      onClick={event => event.stopPropagation()}>
      <h4><UserRound aria-hidden="true" /> Hotel Contact</h4>
      <div className={styles.expandedContactFields}>{children}</div>
    </div>
  </div>;
}

function BookingEditor({
  planId, groupType, stay, details, onChange, saving, sending, renderStayTable,
}: {
  planId: number;
  groupType: number;
  stay: OfflineBookingStay;
  details: OfflineBookingDetails;
  onChange: (next: OfflineBookingDetails) => void;
  saving: boolean;
  sending: boolean;
  renderStayTable: (roomEditor: ReactNode) => ReactNode;
}) {
  const roomRateId = useId();
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    offlineHotelBookingApi.roomCategories(planId, groupType, stay, controller.signal)
      .then(categories => {
        if (!controller.signal.aborted) setAvailableCategories(categories);
      })
      .catch(() => {
        // The saved room categories remain selectable if inventory is unavailable.
      });
    return () => controller.abort();
  }, [planId, groupType, stay]);

  const change = (patch: Partial<OfflineBookingDetails>) => onChange({ ...details, ...patch });
  const changeRoom = (indices: number[], patch: Partial<OfflineBookingRoom>) =>
    change({ rooms: details.rooms.map((room, i) => indices.includes(i) ? { ...room, ...patch } : room) });
  const categoryOptions = Array.from(new Set([
    ...availableCategories,
    ...stay.defaults.rooms.map(room => room.category),
    ...details.rooms.map(room => room.category),
  ].filter(Boolean)));
  const categoryRows = roomCategoryRows(details.rooms);
  const roomEditor = (
          <section aria-label="Room category details" className={styles.section}>
            {details.rooms.length > 0 ? (
              <div className={styles.gridTable}>
                <div className={`${styles.roomRow} ${styles.tableHeading}`} aria-hidden="true">
                  <span>Room category</span>
                  <span>Meal plan</span>
                  <span>Room qty</span>
                  <span>No. of nights</span>
                  {roomFields.slice(1).map(({ key, label }) => <span key={key}>{label}</span>)}
                  <span>Actions</span>
                  <span>Total</span>
                </div>
                {categoryRows.map((indices, index) => {
                  const calculation = calculateOfflineRoomRowTotal(indices.map(i => details.rooms[i]), stay.checkIn, stay.checkOut);
                  return <div className={styles.roomRow} key={index} role="group" aria-label={`Room category ${index + 1}`}>
                    <Field label="Room category">
                      <select className={styles.select} aria-label="Room category" required
                        value={details.rooms[indices[0]].category}
                        onChange={event => changeRoom(indices, { category: event.target.value })}>
                        <option value="" disabled>Select room category</option>
                        {categoryOptions.map(category => <option key={category} value={category}>{category}</option>)}
                      </select>
                    </Field>
                    {/* DVI SCRUM-466 meal plan and calculation equals */}
                    <span className={styles.roomMealPlan} role="group" aria-label="Meal plan">
                      {offlineRoomMealPlan(stay, indices.map(i => details.rooms[i]))}
                    </span>
                    {roomFields.map(field => {
                      const key = field.key;
                      const value = details.rooms[indices[0]][key];
                      const amounts = indices.map(i => details.rooms[i][key]);
                      const varies = amounts.some(amount => !Object.is(amount, value));
                      let rateSummary: string | undefined;
                      if (key === "rate" && varies) {
                        const lowestPaise = Math.round(Math.min(...amounts) * 100);
                        const highestPaise = Math.round(Math.max(...amounts) * 100);
                        rateSummary = formatRoomRate.format(lowestPaise / 100);
                        if (highestPaise - lowestPaise > 1) {
                          rateSummary += ` – ${formatRoomRate.format(highestPaise / 100)}`;
                        }
                      }
                      const formattedSingleRate = key === "rate" && !varies && Number.isFinite(value)
                        ? formatRoomRate.format(value) : undefined;
                      const inputClass = rateSummary || formattedSingleRate ? styles.rangedRate : "currency" in field ? styles.moneyInput : "";
                      const summaryId = rateSummary ? `${roomRateId}-${index}` : undefined;
                      return (
                        <Fragment key={key}>
                        <Field label={field.label}>
                          <span className={`${styles.roomInput} ${inputClass}`} data-formatted-rate={formattedSingleRate ? "true" : undefined}>
                            {"currency" in field && !rateSummary && !formattedSingleRate && <span aria-hidden="true">₹</span>}
                            <Input
                              aria-label={field.label}
                              aria-describedby={summaryId}
                              type="number"
                              min={"min" in field ? field.min : 0}
                              step={field.step}
                              required={!varies}
                              value={varies || Number.isNaN(value) ? "" : value}
                              placeholder={varies && !rateSummary ? "Varies" : undefined}
                              onChange={event => changeRoom(indices, { [key]: event.target.valueAsNumber })}
                            />
                            {rateSummary && <span id={summaryId} className={styles.roomRateRange}>{rateSummary}</span>}
                            {formattedSingleRate && <span aria-hidden="true" className={styles.roomRateRange}>{formattedSingleRate}</span>}
                          </span>
                        </Field>
                        {key === "quantity" && <span className={styles.roomNightCount} role="group" aria-label="No. of nights" title="Calculated from the room stay dates">{calculation.nights ?? "—"}</span>}
                        </Fragment>
                      );
                    })}
                    <RemoveButton label={`Remove room category ${index + 1}`}
                      onClick={() => change({ rooms: details.rooms.filter((_, i) => !indices.includes(i)) })} />
                    {/* DVI SCRUM-466 centered room fields and calculation card */}
                    {/* DVI SCRUM-466 room total hover card */}
                    <RoomTotalTooltip.Provider delayDuration={120}>
                    <RoomTotalTooltip.Root>
                      <RoomTotalTooltip.Trigger asChild>
                        <button type="button" className={styles.roomRowTotal} aria-label={`Total for room category ${index + 1}`}>
                          <strong>{calculation.total === null ? "—" : formatRoomRate.format(calculation.total)}</strong>
                          <Info aria-hidden="true" />
                        </button>
                      </RoomTotalTooltip.Trigger>
                      <RoomTotalTooltip.Portal>
                      <RoomTotalTooltip.Content align="end" side="bottom" sideOffset={8} collisionPadding={12}
                        className={styles.roomTotalPopover} aria-label="Price calculation" data-testid="room-price-calculation">
                        <div className={styles.roomTotalCardHeader}>
                          <span className={styles.roomTotalCardIcon}><Info aria-hidden="true" /></span>
                          <div><h4>Price calculation</h4><p>{calculation.nights ?? "—"} {calculation.nights === 1 ? "night" : "nights"}</p></div>
                        </div>
                        {calculation.total === null ? <p className={styles.roomTotalInvalid}>{calculation.breakdown}</p> : <>
                          <div className={styles.roomTotalLines}>
                            {calculation.breakdown.split("\n").filter(line => !line.startsWith("Total:")).map((line, lineIndex) => {
                              const colon = line.indexOf(": ");
                              const equals = line.lastIndexOf(" = ");
                              return <div className={styles.roomTotalLine} key={lineIndex}>
                                <div><span className={styles.roomTotalLabel}>{line.slice(0, colon)}</span><p>{line.slice(colon + 2, equals)}</p></div>
                                <span className={styles.roomTotalEquals} aria-hidden="true">=</span>
                                <strong>{line.slice(equals + 3)}</strong>
                              </div>;
                            })}
                          </div>
                          <div className={styles.roomTotalGrand}><span>Total price</span><span className={styles.roomTotalEquals} aria-hidden="true">=</span><strong>{formatRoomRate.format(calculation.total)}</strong></div>
                        </>}
                      </RoomTotalTooltip.Content>
                      </RoomTotalTooltip.Portal>
                    </RoomTotalTooltip.Root>
                    </RoomTotalTooltip.Provider>
                  </div>;
                })}
              </div>
            ) : <p className={styles.empty}>No room categories entered.</p>}
            <Button type="button" variant="secondary" size="sm" className={styles.add}
              disabled={details.rooms.length >= 100} onClick={() => change({ rooms: [...details.rooms, { ...emptyRoom }] })}>
              <Plus aria-hidden="true" /> Add Room Category
            </Button>
          </section>
  );

  return (
    <form className={styles.editor} onSubmit={event => event.preventDefault()} aria-label={`Booking details for ${stay.hotelName}`}>
      <div className={styles.editorScroll}>
        {details.hotelResponse && <section className="px-4 pt-3 text-sm text-slate-700" aria-label="Hotel voucher response">
          <h4 className="font-semibold">Hotel voucher response</h4>
          <p>{offlineBookingStatusLabels[details.hotelResponse.status]} · {details.hotelResponse.verifiedBy}</p>
          {details.hotelResponse.reservationNumber && <p>Reservation {details.hotelResponse.reservationNumber}</p>}
          <p>{details.hotelResponse.email} · {details.hotelResponse.phone}</p>
          {details.hotelResponse.remarks && <p className="whitespace-pre-wrap break-words">{details.hotelResponse.remarks}</p>}
        </section>}
        <fieldset disabled={saving || sending} className={styles.fields}>
          {renderStayTable(roomEditor)}



        </fieldset>
      </div>

    </form>
  );
}

export function OfflineHotelBookingDialog(props: BookingDialogProps) {
  const [draftsByGroup, setDraftsByGroup] = useState<Record<number, BookingDrafts>>({});
  const groupKey = props.groupType ?? 0;
  return <GroupBookingDialog {...props} key={groupKey} drafts={draftsByGroup[groupKey] ?? emptyDrafts}
    setDrafts={(update) => setDraftsByGroup((previous) => ({
      ...previous,
      [groupKey]: update(previous[groupKey] ?? emptyDrafts),
    }))}
  />;
}

function GroupBookingDialog({
  planId, groupType, groupLabel, rows, loadFreshHotelDetails, savedRoutes, destinations, roomCount, occupancy, groupChanging, drafts, setDrafts,
  bottomTriggerContainer,
}: BookingDialogProps & { drafts: BookingDrafts; setDrafts: (update: (previous: BookingDrafts) => BookingDrafts) => void }) {
  const panel = useContext(OfflineBookingPanelContext);
  const integrated = Boolean(panel && panel.planId === planId && panel.groupType === groupType);
  const [paymentHost, setPaymentHost] = useState<HTMLDivElement | null>(null);
  const [bookingRevision, setBookingRevision] = useState(0);
  const [openedStays, setOpenedStays] = useState<OfflineBookingStay[] | null>(null);
  const bookingWriteInFlight = useRef(false);
  // DVI SCRUM-466 fresh offline booking stays: never enable booking controls with an incomplete create-page snapshot.
  const openingRequest = useRef<AbortController | null>(null);
  const [freshLoading, setFreshLoading] = useState(false);
  const [freshError, setFreshError] = useState('');
  useEffect(() => () => openingRequest.current?.abort(), [planId, groupType]);
  const [bookings, setBookings] = useState<Record<string, SavedOfflineBooking> | null>(null);
  const [defaults, setDefaults] = useState<OfflineHotelBookingDefaults>({ contacts: {}, confirmedBy: "" });
  const [requestedKey, setActiveKey] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [mobileDetail, setMobileDetail] = useState(false);
  const [expandedPanels, setExpandedPanels] = useState<Record<string, { rooms?: boolean }>>({});
  const setPanel = (key: string, panel: "rooms", open: boolean) =>
    setExpandedPanels(previous => ({ ...previous, [key]: { ...previous[key], [panel]: open } }));
  const [sendTarget, setSendTarget] = useState<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [emailEditors, setEmailEditors] = useState<Set<string>>(() => new Set());
  const onEmailEditingChange = useCallback((id: string, editing: boolean) => {
    setEmailEditors(previous => {
      if (previous.has(id) === editing) return previous;
      const next = new Set(previous);
      if (editing) next.add(id); else next.delete(id);
      return next;
    });
  }, []);
  const [sending, setSending] = useState(false);
  const [leadGuest, setLeadGuest] = useState(emptyLeadGuest);
  const [savedLeadGuest, setSavedLeadGuest] = useState(emptyLeadGuest);
  const [loadingLeadGuest, setLoadingLeadGuest] = useState(false);
  const [savingLeadGuest, setSavingLeadGuest] = useState(false);
  const [leadGuestLoadError, setLeadGuestLoadError] = useState("");
  const [leadGuestSaveError, setLeadGuestSaveError] = useState("");
  const [leadGuestLoadAttempt, setLeadGuestLoadAttempt] = useState(0);
  const [checkedStayKeys, setCheckedStayKeys] = useState<Set<string>>(() => new Set());
  const [saveError, setSaveError] = useState("");
  const dialogTitle = useRef<HTMLHeadingElement>(null);
  const bottomTriggerRef = useRef<HTMLButtonElement>(null);
  const openedFromBottom = useRef(false);
  const activeStayButton = useRef<HTMLButtonElement>(null);
  const editorHeading = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!groupType || !openedStays?.length) return;
    const controller = new AbortController();
    Promise.all([
      offlineHotelBookingApi.list(planId, groupType, controller.signal),
      offlineHotelBookingApi.defaults(planId, groupType, [...new Set(openedStays.map((stay) => stay.hotelKey))], controller.signal),
    ])
      .then(([saved, bookingDefaults]) => {
        if (!controller.signal.aborted) {
          setDefaults(bookingDefaults);
          setBookings(Object.fromEntries(saved.map((entry) => [offlineBookingKey(entry), entry])));
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Unable to load saved bookings.");
      });
    return () => controller.abort();
  }, [planId, groupType, openedStays, loadAttempt]);

  useEffect(() => {
    if (integrated || !groupType || !openedStays?.length) return;
    const controller = new AbortController();
    offlineHotelBookingApi.leadGuest(planId, controller.signal)
      .then((guest) => {
        if (controller.signal.aborted) return;
        setSavedLeadGuest(guest);
        setLeadGuest(guest);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLeadGuestLoadError(error instanceof Error ? error.message : "Unable to load the lead guest.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLeadGuest(false);
      });
    return () => controller.abort();
  }, [planId, groupType, openedStays, leadGuestLoadAttempt, integrated]);

  const leadGuestDirty = !integrated && (leadGuest.name.trim() !== savedLeadGuest.name || leadGuest.salutation !== savedLeadGuest.salutation || (leadGuest.contactNo ?? "").trim() !== (savedLeadGuest.contactNo ?? ""));
  const leadGuestInputDisabled = loadingLeadGuest || saving || sending || Boolean(leadGuestLoadError) || (integrated && (!panel?.ready || Boolean(panel?.busy)));
  const leadGuestDisabled = leadGuestInputDisabled || savingLeadGuest;
  const salutationOptions = [...new Set<string>([...LEAD_GUEST_SALUTATIONS, integrated ? (panel?.leadGuest.salutation ?? "") : savedLeadGuest.salutation].filter(Boolean))];
  const leadGuestValid = Boolean(leadGuest.name.trim() && leadGuest.salutation);
  const voucherGuest = integrated ? panel?.leadGuest : leadGuest;
  const voucherGuestValid = Boolean(voucherGuest?.salutation?.trim() && voucherGuest?.name?.trim() && voucherGuest?.contactNo?.trim());

  // Keep the existing itinerary-level API and validation. Only save changed, valid data.
  useEffect(() => {
    if (integrated || !planId || !groupType || !openedStays?.length || leadGuestDisabled ||
        !leadGuestDirty || !leadGuestValid || leadGuestSaveError) return;

    const submitted = { ...leadGuest };
    const timer = window.setTimeout(async () => {
      setSavingLeadGuest(true);
      setLeadGuestSaveError("");
      try {
        const saved = await offlineHotelBookingApi.saveLeadGuest(planId, {
          ...submitted, name: submitted.name.trim(),
        });
        setSavedLeadGuest(saved);
        // Do not overwrite a newer edit made while this request was running.
        setLeadGuest(current => current.name === submitted.name && current.salutation === submitted.salutation && current.contactNo === submitted.contactNo
          ? saved : current);
      } catch (error) {
        setLeadGuestSaveError(error instanceof Error ? error.message : "Unable to save the lead guest.");
      } finally {
        setSavingLeadGuest(false);
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [planId, groupType, openedStays, leadGuest, leadGuestDisabled, leadGuestDirty, leadGuestValid, leadGuestSaveError, integrated]);

  const stays = useMemo(() => openedStays && bookings
    ? retainExistingBookingRanges(openedStays, Object.values(bookings))
    : openedStays, [openedStays, bookings]);
  const activeIndex = Math.max(0, stays?.findIndex(stay => offlineBookingKey(stay) === requestedKey) ?? -1);
  const activeStay = stays?.[activeIndex];
  const activeKey = activeStay ? offlineBookingKey(activeStay) : "";
  const savedDetailsFor = (stay: OfflineBookingStay, key: string) => bookings?.[key]?.details ?? {
    ...stay.defaults,
    confirmedBy: defaults.confirmedBy,
    ...defaults.contacts[stay.hotelKey],
  };
  const activeSavedDetails = activeStay && savedDetailsFor(activeStay, activeKey);
  const activeDetails = drafts[activeKey]?.details ?? activeSavedDetails;
  const pendingDrafts = (stays ?? []).flatMap(stay => {
    const key = offlineBookingKey(stay);
    const draft = drafts[key];
    return draft ? [{ stay, key, draft, error: validateOfflineBookingDraft(stay, draft.details, bookings?.[key]?.details) }] : [];
  });
  const orphanDraft = Object.keys(drafts).some(key => !pendingDrafts.some(entry => entry.key === key));
  const draftValidation = orphanDraft ? "The saved hotel selection has changed. Reopen and review the hotel stays." : pendingDrafts.find(entry => entry.error) ? pendingDrafts.filter(entry => entry.error).map(entry => entry.stay.hotelName + ": " + entry.error).join(" · ") : "";
  const pendingBooking = Boolean(Object.keys(drafts).length || saving || sending || savingLeadGuest || leadGuestDirty || saveError || !bookings || freshLoading || freshError || loadError || groupChanging);
  const packageBusy = integrated && Boolean(panel?.busy);
  const packageBlocked = integrated && Boolean(panel?.guestPending);
  const registerPanel = panel?.register;
  const unregisterPanel = panel?.unregister;
  const updatePanel = panel?.update;
  useEffect(() => {
    if (!integrated || !paymentHost || !groupType || !registerPanel || !unregisterPanel) return;
    registerPanel(paymentHost, planId, groupType);
    return () => unregisterPanel(paymentHost);
  }, [integrated, paymentHost, planId, groupType, registerPanel, unregisterPanel]);
  useEffect(() => {
    if (integrated && paymentHost) updatePanel?.(paymentHost, pendingBooking, bookingRevision);
  }, [integrated, paymentHost, pendingBooking, bookingRevision, updatePanel]);
  useEffect(() => {
    if (integrated && paymentHost && panel?.closedHost === paymentHost) setOpenedStays(null);
  }, [integrated, paymentHost, panel?.closedHost]);
  const statusFor = (stay: OfflineBookingStay) => bookings?.[offlineBookingKey(stay)]?.details.status ?? stay.defaults.status;
  const emailTargets = stays?.map((stay) => {
    const key = offlineBookingKey(stay);
    const details = drafts[key]?.details ?? savedDetailsFor(stay, key);
    return {
      stay,
      details,
      requiresPhone: hotelStayContactRequirements(details.status, bookings?.[key]?.details).phone,
      savedVersion: bookings?.[key]?.version,
      hasDraft: Boolean(drafts[key]),
    };
  }) ?? [];
  const emailSelected = emailTargets.filter(({ stay }) => checkedStayKeys.has(offlineBookingKey(stay)));

  const changeOpen = (open: boolean) => {
    if (saving || sending || savingLeadGuest || bookingWriteInFlight.current || packageBusy || packageBlocked) return;
    if (!open) {
      if (Object.keys(drafts).length || leadGuestDirty) {
        if (!window.confirm(leadGuestDirty ? "Discard unsaved Hotel Stays changes?" : "Discard unsaved booking changes?")) return;
        setDrafts(() => emptyDrafts);
      }
      openingRequest.current?.abort();
      openingRequest.current = null;
      setFreshLoading(false);
      setFreshError('');
      setOpenedStays(null);
      return;
    }

    if (openingRequest.current && !openingRequest.current.signal.aborted) return;
    let next: OfflineBookingStay[] = [];
    let initialError = "";
    if (!loadFreshHotelDetails) {
      try { next = getOfflineBookingStays(rows, roomCount, savedRoutes, destinations, occupancy); }
      catch (error) { initialError = error instanceof Error ? error.message : "Unable to load hotel room supplements."; }
    }
    setFreshError(initialError);
    setFreshLoading(Boolean(loadFreshHotelDetails));
    setOpenedStays(next);
    setSavedLeadGuest(emptyLeadGuest);
    setLeadGuest(emptyLeadGuest);
    setLoadingLeadGuest(!integrated && Boolean(groupType && next.length));
    setLeadGuestLoadError("");
    setLeadGuestSaveError("");
    setBookings(null);
    setDefaults({ contacts: {}, confirmedBy: "" });
    setCheckedStayKeys(new Set());
    setExpandedPanels({});
    setActiveKey(next.length ? offlineBookingKey(next[0]) : "");
    setSearch("");
    setStatusFilter("all");
    setMobileDetail(false);
    setLoadError("");
    setSaveError("");
    if (loadFreshHotelDetails) {
      const request = new AbortController();
      openingRequest.current = request;
      void (async () => {
        try {
          const fresh = await loadFreshHotelDetails();
          if (request.signal.aborted) return;
          if (fresh.planId != null && Number(fresh.planId) !== planId) throw new Error('Hotel details belong to another itinerary.');
          if (!groupType) throw new Error('No recommendation selected.');
          const latest = getPersistedOfflineBookingStays(fresh, groupType, roomCount, destinations, occupancy);
          setOpenedStays(latest);
          setActiveKey(latest.length ? offlineBookingKey(latest[0]) : '');
          setLoadingLeadGuest(!integrated && latest.length > 0);
        } catch (error) {
          if (!request.signal.aborted) setFreshError(error instanceof Error ? error.message : 'Unable to load the latest saved hotel stays.');
        } finally {
          if (!request.signal.aborted) {
            openingRequest.current = null;
            setFreshLoading(false);
          }
        }
      })();
    }
  };

  // DVI: explicit hotel selection opens its room editor directly; save advancement stays collapsed.
  const openStay = (stay: OfflineBookingStay, focusEditor = false, openRooms = true) => {
    const key = offlineBookingKey(stay);
    setActiveKey(key);
    setExpandedPanels(previous => ({ ...previous, [key]: { ...previous[key], rooms: openRooms } }));
    setMobileDetail(true);
    if (focusEditor || window.matchMedia?.("(max-width: 767px)").matches) {
      requestAnimationFrame(() => {
        if (openRooms) editorHeading.current?.focus();
        else activeStayButton.current?.focus();
      });
    }
  };

  const editBooking = (stay: OfflineBookingStay, details: OfflineBookingDetails) => {
    const key = offlineBookingKey(stay);
    setDrafts((previous) => ({
      ...previous,
      [key]: { details, version: previous[key]?.version ?? bookings?.[key]?.version ?? 0 },
    }));
  };

  const persistBooking = async (group: number, stay: OfflineBookingStay, details: OfflineBookingDetails, version: number) => {
    if (bookingWriteInFlight.current || packageBusy) throw new Error("A booking operation is already in progress.");
    bookingWriteInFlight.current = true;
    try {
      const { routeId, hotelKey, checkIn, checkOut } = stay;
      const saved = await offlineHotelBookingApi.save(planId, group, {
        routeId, hotelKey, checkIn, checkOut, version,
        details: { ...details, emails: details.emails.map((email) => email.trim()).filter(Boolean) },
      });
      setBookings((previous) => ({ ...previous, [offlineBookingKey(saved)]: saved }));
      setBookingRevision(previous => previous + 1);
      return saved;
    } finally {
      bookingWriteInFlight.current = false;
    }
  };

  // A refresh must not silently discard a pending price edit or a failed save.
  useEffect(() => {
    if (!Object.keys(drafts).length) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [drafts]);

  // Only explicit edits are persisted automatically; opening the dialog does not create bookings.
  // All stays share one versioned write queue. Preserve newer drafts and never auto-retry an uncertain write.
  const nextDraft = pendingDrafts.find(entry => !entry.error);
  useEffect(() => {
    if (!groupType || !bookings || !nextDraft || emailEditors.size > 0 || orphanDraft || groupChanging || saving || sending ||
        savingLeadGuest || loadingLeadGuest || leadGuestDirty || saveError || packageBusy || bookingWriteInFlight.current) return;
    const { stay, key, draft } = nextDraft;
    const timeout = window.setTimeout(() => {
      if (bookingWriteInFlight.current) return;
      setSaving(true);
      void (async () => {
        try {
          const saved = await persistBooking(groupType, stay, draft.details, draft.version);
          setDrafts(previous => {
            const current = previous[key];
            if (!current) return previous;
            if (current !== draft) return { ...previous, [key]: { ...current, version: saved.version } };
            const updated = { ...previous };
            delete updated[key];
            return updated;
          });
        } catch (error) {
          setSaveError(error instanceof Error ? error.message : "Unable to auto-save hotel details. Review and retry.");
        } finally { setSaving(false); }
      })();
    }, 700);
    return () => window.clearTimeout(timeout);
  });

  const searchTerm = search.trim().toLowerCase();
  const visibleStays = stays?.filter((stay) =>
    (statusFilter === "all" || statusFor(stay) === statusFilter) &&
    [stay.hotelName, stay.destination, stay.providerLabel, formatRange(stay)]
      .some((value) => String(value || "").toLowerCase().includes(searchTerm)),
  ) ?? [];

  // DVI SCRUM-466 stable hotel search: keep the current draft while filtering, without showing an unrelated editor.
  const activeHiddenBySearch = Boolean(searchTerm && activeStay &&
    !visibleStays.some(stay => offlineBookingKey(stay) === activeKey));

  // Every visible stay has independent controlled contact fields.
  // DVI SCRUM-466 selected primary recipient and preview notes
  const renderStayTable = (roomEditor: ReactNode) => (
    <section className={styles.staySection} aria-label="Hotel stays in this recommendation">
      <div className={styles.stayTableScroll}>
        <table className={styles.stayTable} role="table" aria-label="Hotel stays">
          <colgroup><col className={styles.expandCol}/><col className={styles.dateCol}/><col className={styles.locationCol}/><col className={styles.nameCol}/><col className={styles.contactCol}/><col className={styles.emailCol}/><col className={styles.mobileCol}/><col className={styles.statusCol}/><col className={styles.checkCol}/><col className={styles.voucherCol}/></colgroup>
          <thead role="rowgroup"><tr role="row">
            <th role="columnheader" scope="col"><span className="sr-only">Expand hotel details</span></th>
            <th role="columnheader" scope="col"><span><CalendarDays aria-hidden="true" /> Check IN/OUT</span></th>
            <th role="columnheader" scope="col"><span><MapPin aria-hidden="true" /> Location</span></th>
            <th role="columnheader" scope="col"><span><BedDouble aria-hidden="true" /> Hotel Name</span></th>
            <th role="columnheader" scope="col"><span><UserRound aria-hidden="true" /> Confirmed By</span></th>
            <th role="columnheader" scope="col">Email ID</th>
            <th role="columnheader" scope="col">Mobile No.</th>
            <th role="columnheader" scope="col"><span><Layers aria-hidden="true" /> Status</span></th>
            <th role="columnheader" scope="col" className={styles.checkCell}>
              {/* DVI SCRUM-466 secure voucher PDF rendering recovery: the row checkbox is sufficient for a single stay. */}
              {(stays?.length ?? 0) > 1 ? <input type="checkbox" className={styles.stayCheckbox}
              aria-label="Select all hotels for email" checked={Boolean(stays?.length && emailSelected.length === stays.length)}
              ref={node => { if (node) node.indeterminate = emailSelected.length > 0 && emailSelected.length < (stays?.length ?? 0); }}
              disabled={sending || !stays?.length}
              onChange={() => setCheckedStayKeys(emailSelected.length === stays?.length ? new Set() : new Set((stays ?? []).map(offlineBookingKey)))} /> : <span className="sr-only">Select hotel for email</span>}
            </th>
            <th role="columnheader" scope="col" className={styles.checkCell}>Voucher</th>
          </tr></thead>
          {visibleStays.map(stay => {
            const key = offlineBookingKey(stay);
            const selected = key === activeKey;
            const rowDetails = drafts[key]?.details ?? savedDetailsFor(stay, key);
            const roomsOpen = selected && (expandedPanels[key]?.rooms ?? true);
            const toggleRow = () => {
              if (saving || sending) return;
              if (roomsOpen) setPanel(key, "rooms", false);
              else openStay(stay, !selected);
            };
            // Reveal invalid hidden controls before focusing them; keep native validation intact.
            const revealInvalid = (panel: "rooms", open: boolean, event: FormEvent<HTMLDivElement>) => {
              if (open || !selected) return;
              event.preventDefault();
              const target = event.target;
              setPanel(key, panel, true);
              if (target instanceof HTMLElement) requestAnimationFrame(() => target.focus());
            };
            return <StayContactEditor key={key} details={rowDetails} savedDetails={bookings?.[key]?.details}
              active={selected} onEmailEditingChange={onEmailEditingChange} onChange={details => editBooking(stay, details)} render={contacts => (
              <tbody role="rowgroup" data-active={selected}>
              <tr role="row" data-active={selected} onClick={event => {
                // Contact/status/voucher/checkbox controls keep their own independent actions.
                if (!(event.target instanceof Element) || event.target.closest('button, input, select, textarea, label, a, [role="button"], [role="combobox"]')) return;
                toggleRow();
              }}>
              <td role="cell" className={styles.checkCell}><Button type="button" variant="outline" size="icon" className={styles.expandStayButton}
                aria-label={roomsOpen ? "Collapse hotel details" : "Expand hotel details"}
                aria-expanded={roomsOpen} disabled={saving || sending} onClick={toggleRow}>
                <ChevronDown aria-hidden="true" />
              </Button></td>
              <td role="cell" data-label="Check IN/OUT"><strong title={formatRange(stay)}>{formatCompactStayRange(stay.checkIn, stay.checkOut)}</strong></td>
              <td role="cell" data-label="Location">{stay.destination || "—"}</td>
              <td role="cell" data-label="Hotel Name"><button type="button" className={styles.tableHotelButton} aria-current={selected ? "true" : undefined}
                aria-label={[stay.hotelName, formatRange(stay), stay.destination, stay.providerLabel, offlineBookingStatusLabels[statusFor(stay)], drafts[key] ? "Unsaved" : selected ? "Open" : "Edit"].filter(Boolean).join(" ")}
                ref={selected ? activeStayButton : undefined} disabled={saving || sending} onClick={() => openStay(stay)}>
               <strong>{stay.hotelName}</strong>
              </button></td>
              <td role="cell" data-label="Confirmed By">{contacts.confirmed}</td>
              <td role="cell" data-label="Email ID">{contacts.email}</td>
              <td role="cell" data-label="Mobile No.">{contacts.phone}</td>
              <td role="cell" data-label="Status">{contacts.status}</td>
              <td role="cell" className={styles.checkCell} data-label="Select">
<input type="checkbox" className={styles.stayCheckbox}
                        aria-label={`Select ${stay.hotelName} for email, ${formatRange(stay)}`}
                        checked={checkedStayKeys.has(key)}
                        disabled={sending}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setCheckedStayKeys((previous) => {
                            const next = new Set(previous);
                            if (checked) next.add(key);
                            else next.delete(key);
                            return next;
                          });
                        }}
                      />
              </td>
              <td role="cell" className={styles.checkCell} data-label="Voucher">
                <OfflineHotelVoucherPreview planId={planId} groupType={groupType!} stay={stay}
                  details={{ ...savedDetailsFor(stay, key), rooms: rowDetails.rooms }} disabled={saving || sending || savingLeadGuest || leadGuestDirty} />
              </td>
              </tr>
              <tr role="row" className={styles.expandedStayRow} hidden={!roomsOpen}>
                <td role="cell" colSpan={10} className={styles.compactRoomCell}>
                  {selected && <div className={styles.expandedRoomEditor} tabIndex={-1} ref={editorHeading} hidden={!roomsOpen}
                    onInvalidCapture={event => revealInvalid("rooms", roomsOpen, event)}>
                    {roomEditor}
                  </div>}
                </td>
              </tr>
              </tbody>
            )} />;
          })}
        </table>
        {!visibleStays.length && <p className={styles.empty}>No stays match your filters.</p>}
      </div>
      {activeStay && activeDetails && !activeHiddenBySearch && !visibleStays.some(stay => offlineBookingKey(stay) === activeKey) && (
        <StayContactEditor key={activeKey} details={activeDetails} savedDetails={bookings?.[activeKey]?.details}
          active onEmailEditingChange={onEmailEditingChange} onChange={details => editBooking(activeStay, details)} render={contacts => (
            <div className={styles.tableContactExtra} data-active-contact-fallback="true">
              <div className={styles.contacts}>{contacts.confirmed}{contacts.email}{contacts.phone}{contacts.status}</div>
              <div tabIndex={-1} ref={editorHeading} className={styles.expandedRoomEditor}>
                {roomEditor}
              </div>
            </div>
          )} />
      )}
    </section>
  );

  return (
    <Dialog open={stays !== null} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="border-violet-200 text-xs font-semibold text-violet-800 hover:bg-violet-50 hover:text-violet-900"
          disabled={!planId || !groupType || groupChanging}>
          Offline Booking
        </Button>
      </DialogTrigger>
      {bottomTriggerContainer && createPortal(
        <Button ref={bottomTriggerRef} type="button" size="sm" variant="outline"
          className="border-violet-200 text-xs font-semibold text-violet-800 hover:bg-violet-50 hover:text-violet-900"
          disabled={!planId || !groupType || groupChanging}
          aria-haspopup="dialog" aria-expanded={stays !== null}
          onClick={() => {
            if (!planId || !groupType || groupChanging || stays !== null) return;
            openedFromBottom.current = true;
            changeOpen(true);
          }}>
          Offline Booking
        </Button>,
        bottomTriggerContainer,
      )}
      {stays && (
        <DialogContent
          className={styles.dialog}
          overlayClassName="bg-slate-950/45"
          hideClose={saving || sending || savingLeadGuest || packageBusy || packageBlocked}
          onInteractOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            if (!openedFromBottom.current) return;
            openedFromBottom.current = false;
            if (bottomTriggerRef.current?.isConnected && !bottomTriggerRef.current.disabled) {
              event.preventDefault();
              bottomTriggerRef.current.focus();
            }
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            dialogTitle.current?.focus();
          }}
        >
          <header className={`${styles.header} ${styles.compactHeader}`}>
            <div className={styles.approvedTitle}>
              <span className={styles.hotelIcon}><BedDouble aria-hidden="true" /></span>
              <DialogTitle tabIndex={-1} ref={dialogTitle}>Hotel Stays</DialogTitle>
              <span className={styles.approvedCount} aria-label={`${stays.length} hotel stays`}>{stays.length}</span>
<div className={styles.headerVoucher}>{groupType != null && stays.length > 0 && (
                <AllVoucherMenu
                  planId={planId} groupType={groupType}
                  guestDetailsValid={voucherGuestValid}
                  disabled={loadingLeadGuest || Boolean(leadGuestLoadError || leadGuestSaveError || saveError) || freshLoading || Boolean(freshError || loadError) || !bookings || saving || sending || savingLeadGuest || leadGuestDirty || packageBusy || packageBlocked || Boolean(Object.keys(drafts).length) || (integrated && (!panel?.ready || Boolean(panel?.guestError) || panel?.guestPending))}
                />
              )}</div>
            </div>
            <DialogDescription className="sr-only">{groupLabel || `Recommended #${groupType}`} · {stays.length} {stays.length === 1 ? "stay" : "stays"}</DialogDescription>

            {groupType && stays.length > 0 && (
              <form className={`${styles.leadGuest} ${styles.compactLeadGuest}`} aria-label="Itinerary lead guest"
                onSubmit={event => event.preventDefault()}>
                <Field label="Salutation">
                  <select className={styles.select} required value={integrated ? panel?.leadGuest.salutation ?? "" : leadGuest.salutation} disabled={leadGuestInputDisabled}
                    onChange={event => {
                      const salutation = event.target.value;
                      if (integrated) { panel?.setLeadGuest({ salutation }); return; }
                      setLeadGuest(current => ({ ...current, salutation }));
                      setLeadGuestSaveError("");
                    }}>
                    <option value="">Select</option>
                    {salutationOptions.map(title => <option key={title} value={title}>{title}</option>)}
                  </select>
                </Field>
                <div className={styles.compactGuestName}>
                  <Field label="Lead Guest Name">
                    <Input required maxLength={250} autoComplete="off" value={integrated ? panel?.leadGuest.name ?? "" : leadGuest.name} disabled={leadGuestInputDisabled}
                      onChange={event => {
                        const name = event.target.value;
                        if (integrated) { panel?.setLeadGuest({ name }); return; }
                        setLeadGuest(current => ({ ...current, name }));
                        setLeadGuestSaveError("");
                      }} />
                  </Field>
                  {!integrated && !leadGuestLoadError && !leadGuestSaveError && (loadingLeadGuest || savingLeadGuest || leadGuestDirty || savedLeadGuest.name) && (
                    <span
  className="sr-only"
  role="status"
  data-saved={
    !loadingLeadGuest &&
    !savingLeadGuest &&
    !leadGuestDirty &&
    Boolean(savedLeadGuest.name)
  }
  title={
    !leadGuestValid && leadGuestDirty
      ? "Enter a salutation and guest name to save."
      : undefined
  }
>
                      {loadingLeadGuest ? "Loading…" : savingLeadGuest ? "Saving…" : leadGuestDirty
                        ? leadGuestValid ? "Pending…" : "Incomplete" : "✓ Saved"}
                    </span>
                  )}
                </div>
                <Field label="Guest Mobile No.">
                  <Input type="tel" autoComplete="tel" maxLength={30} value={integrated ? panel?.leadGuest.contactNo ?? "" : leadGuest.contactNo ?? ""} disabled={leadGuestInputDisabled}
                    onChange={event => {
                      const contactNo = event.target.value;
                      if (integrated) { panel?.setLeadGuest({ contactNo }); return; }
                      setLeadGuest(current => ({ ...current, contactNo }));
                      setLeadGuestSaveError("");
                    }} />
                </Field>
                {(leadGuestLoadError || leadGuestSaveError || (leadGuestDirty && !leadGuestValid)) && (
                  <div className={styles.compactGuestRecovery}>
                    {(leadGuestLoadError || leadGuestSaveError) && <p className={styles.error} role="alert">{leadGuestLoadError || leadGuestSaveError}</p>}
                    {leadGuestLoadError && <Button type="button" variant="outline" size="sm" onClick={() => {
                      setLeadGuestLoadError("");
                      setLoadingLeadGuest(true);
                      setLeadGuestLoadAttempt(attempt => attempt + 1);
                    }}>Retry</Button>}
                    {leadGuestSaveError && <Button type="button" variant="outline" size="sm"
                      disabled={leadGuestDisabled || !leadGuestDirty || !leadGuestValid}
                      onClick={() => setLeadGuestSaveError("")}>Retry</Button>}
                    {leadGuestDirty && <Button type="button" variant="ghost" size="sm" disabled={savingLeadGuest || saving || sending}
                      onClick={() => { setLeadGuest(savedLeadGuest); setLeadGuestSaveError(""); }}>Discard</Button>}
                  </div>
                )}
              </form>
            )}

            {stays.length > 0 && <div className={`${styles.filters} ${styles.compactFilters}`}>
              <div className={styles.search}>
                <Search aria-hidden="true" />
                <Input type="search" aria-label="Search hotel" placeholder="Search Hotel" value={search}
                  aria-description={activeHiddenBySearch ? "Clear search to review the current hotel details." : undefined}
                  onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); } }}
                  onChange={(event) => setSearch(event.target.value)} />
              </div>
              <select className={styles.select} aria-label="Filter by status" value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="all">All Statuses</option>
                {statuses.map((status) => <option key={status} value={status}>{offlineBookingStatusLabels[status]}</option>)}
              </select>
              <div className={styles.hotelSendSlot} ref={setSendTarget} />
            </div>}
          </header>

          {groupType && bookings && stays.length > 0 && (
            <OfflineHotelEmailActions
              planId={planId} groupType={groupType}
              selected={emailSelected} all={emailTargets} saving={saving || savingLeadGuest || leadGuestDirty || packageBusy || packageBlocked || (integrated && (!panel?.ready || Boolean(panel?.guestError))) || Boolean(Object.keys(drafts).length)} sending={sending}
              sendTarget={sendTarget}
              onSendingChange={setSending}
              onSaveVoucherBooking={(stay, details, version) => persistBooking(groupType, stay, details, version)}
              onReviewBooking={(stay) => {
                setSearch("");
                setStatusFilter("all");
                openStay(stay, true);
              }}
            />
          )}

          {freshLoading ? (
            <p className={styles.notice} role="status"><Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading latest saved hotel stays…</p>
          ) : freshError ? (
            <div className={styles.notice}>
              <p role="alert" className={styles.error}>{freshError}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => changeOpen(true)}>Retry</Button>
            </div>
          ) : stays.length === 0 ? (
            <p className={styles.notice}>There are no hotel stays in this recommendation.</p>
          ) : loadError ? (
            <div className={styles.notice}>
              <p role="alert" className={styles.error}>{loadError}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => {
                setLoadError("");
                setLoadAttempt((attempt) => attempt + 1);
              }}>Retry</Button>
            </div>
          ) : !bookings ? (
            <p className={styles.notice} role="status"><Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading hotel stays…</p>
          ) : (
            <div className={`${styles.workspace} ${styles.fullWidthWorkspace}`} data-detail={mobileDetail}>
              {groupType && activeStay && activeDetails && (
                <BookingEditor
                  key={activeKey} planId={planId} groupType={groupType} stay={activeStay}
                  details={activeDetails}
                  onChange={(details) => editBooking(activeStay, details)}
                  saving={saving || packageBusy} sending={sending}
                  renderStayTable={renderStayTable}
                />
              )}
              <div className={styles.autoSaveStatus} aria-live="polite">
                {saveError ? <><p role="alert" className={styles.error}>{saveError}</p><Button type="button" variant="outline" size="sm" disabled={saving || packageBusy} onClick={() => setSaveError("")}>Retry</Button></> :
                  saving ? <span>Saving hotel details…</span> : draftValidation ? <span className={styles.error}>{draftValidation}</span> :
                  Object.keys(drafts).length ? <span>Pending changes…</span> : <span className="text-emerald-700">All hotel changes saved</span>}
              </div>
              {integrated && <div className={styles.paymentHost}>
                {panel?.guestError && <div role="alert" className={styles.autoSaveStatus}><span className={styles.error}>{panel.guestError}</span><Button type="button" size="sm" variant="outline" onClick={panel.retryGuestSave}>Retry guest save</Button></div>}
                {panel?.guestPending && <p role="status" className={styles.autoSaveStatus}>Saving guest details…</p>}
                {panel?.error && <p role="alert" className={styles.error}>{panel.error} Close and reopen Hotel Stays to retry.</p>}
                {!panel?.ready && !panel?.error && <p role="status">Preparing booking and wallet details…</p>}
                <div ref={setPaymentHost} />
              </div>}
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}


function hotelStayContactRequirements(
  ...args: Parameters<typeof offlineBookingContactRequirements>
) {
  const required = offlineBookingContactRequirements(...args);
  return args[0] === "confirmed"
    ? { ...required, phone: false }
    : required;
}
