import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BedDouble, CalendarDays, ChevronDown, Info, Layers, Loader2, MapPin, Pencil, Phone, Plus, Search, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import * as RoomTotalTooltip from "@radix-ui/react-tooltip";
import type { ItineraryHotelDetailsResponse, ItineraryHotelRow, ItineraryHotelSelectionRouteState } from "../itinerary-details/itinerary-details.types";
import { LEAD_GUEST_SALUTATIONS } from "../itinerary-details/hooks/useQuotationState";
import { formatDisplayDate } from "./hotelList.utils";
import { OfflineHotelEmailActions, OfflineHotelVoucherPreview } from "./OfflineHotelEmailActions";
import {
  getOfflineBookingStays, getPersistedOfflineBookingStays, offlineBookingContactRequirements, offlineBookingKey, offlineBookingStatusLabels, offlineHotelBookingApi, offlineRoomMealPlan,
  retainExistingBookingRanges,
  type ItineraryLeadGuest, type OfflineBookingDetails, type OfflineBookingRoom, type OfflineBookingStatus,
  type OfflineBookingStay, type OfflineBookingOccupancy, type OfflineHotelBookingDefaults, type SavedOfflineBooking,
} from "./offlineHotelBooking";
import styles from "./OfflineHotelBookingDialog.module.css";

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

// DVI SCRUM-466 mandatory cancellation policy
function validCancellationPolicy(details: Pick<OfflineBookingDetails, 'status' | 'cancellationPolicies'>): boolean {
  if (details.status !== 'cancelled') return true;
  return Array.isArray(details.cancellationPolicies) && details.cancellationPolicies.length > 0 && details.cancellationPolicies.every(policy => {
    if (!policy || typeof policy.beforeDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(policy.beforeDate)) return false;
    const day = new Date(policy.beforeDate + 'T00:00:00Z');
    return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === policy.beforeDate &&
      Number.isFinite(policy.percentage) && policy.percentage >= 0 && policy.percentage <= 100 &&
      Math.abs(policy.percentage * 100 - Math.round(policy.percentage * 100)) < 1e-7;
  });
}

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

type BookingDrafts = Record<string, { details: OfflineBookingDetails; version: number }>;
const emptyDrafts: BookingDrafts = {};
const emptyLeadGuest: ItineraryLeadGuest = { salutation: "", name: "" };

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

type StayContactSlots = { confirmed: ReactNode; email: ReactNode; status: ReactNode };

// DVI Hotel Stays editable contact fields on every row V1
function StayContactEditor({ details, savedDetails, active, onChange, render }: {
  details: OfflineBookingDetails;
  savedDetails?: OfflineBookingDetails;
  active: boolean;
  onChange: (next: OfflineBookingDetails) => void;
  render: (contacts: StayContactSlots) => ReactNode;
}) {
  const inactiveFormId = useId();
  // Inactive controls have no form owner, so their incomplete values cannot
  // block saving a different stay. The active controls retain native validation.
  const formOwner = active ? undefined : inactiveFormId + "-inactive-contact";
  const change = (patch: Partial<OfflineBookingDetails>) => onChange({ ...details, ...patch });
  const emails = details.emails.length ? details.emails : [""];
  const requiredContact = offlineBookingContactRequirements(details.status, savedDetails);
  // DVI Hotel Stays manual sections and email dropdown V6
  const [editPhone, setEditPhone] = useState(false);
  const [emailMenuOpen, setEmailMenuOpen] = useState(false);
  const emailMenuId = useId();
  const emailMenuButton = useRef<HTMLButtonElement>(null);
  const closeEmailMenu = () => {
    setEmailMenuOpen(false);
    emailMenuButton.current?.focus();
  };
  const missingRequiredPhone = requiredContact.phone && !details.phone.trim();
  const phoneVisible = editPhone || missingRequiredPhone;

  return render({
            confirmed: (<Field label="Confirmed by">
              <Input form={formOwner} value={details.confirmedBy} required={requiredContact.name} maxLength={250}
                onChange={(event) => change({ confirmedBy: event.target.value })} />
            </Field>),
            email: (<div className={styles.emailList}>
              <div className={`${styles.inputAction} ${styles.inlineEmailRow} ${styles.primaryEmailRow}`}>
                <Field label="Email ID">
                  <Input form={formOwner} type="email" value={emails[0]} required={requiredContact.email} maxLength={254}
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
                    onClick={() => { change({ emails: [...emails, ""] }); setEmailMenuOpen(true); }}>
                    <Plus aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className={styles.phoneToggle}
                    aria-label="Edit hotel contact" title="Edit mobile number" aria-expanded={phoneVisible}
                    disabled={missingRequiredPhone} onClick={() => setEditPhone(open => !open)}>
                    <Phone aria-hidden="true" />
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
              {phoneVisible && <Field label="Mobile number">
                <Input form={formOwner} type="tel" value={details.phone} required={requiredContact.phone} maxLength={32}
                  placeholder="Mobile number" onChange={(event) => { setEditPhone(true); change({ phone: event.target.value }); }} />
              </Field>}
            </div>),
            status: (<Field label="Status">
              <select form={formOwner} className={styles.select} aria-label="Status" data-status={details.status} value={details.status}
                onChange={(event) => change({ status: event.target.value as OfflineBookingStatus })}>
                {statuses.map((status) => <option key={status} value={status}>{offlineBookingStatusLabels[status]}</option>)}
              </select>
            </Field>),
          });
}

// DVI Hotel Stays approved expandable table V3
function StayCancellationEditor({ details, active, onChange }: {
  details: OfflineBookingDetails;
  active: boolean;
  onChange: (next: OfflineBookingDetails) => void;
}) {
  const inactiveFormId = useId();
  const formOwner = active ? undefined : inactiveFormId + "-inactive-policy";
  const change = (patch: Partial<OfflineBookingDetails>) => onChange({ ...details, ...patch });
  return (
          <section aria-label="Cancellation policy" className={styles.expandedPolicy}>
            <h4><ShieldCheck aria-hidden="true" /> Cancellation Policy {details.status === "cancelled" && <span className="text-red-600 text-xs">(Required)</span>}</h4>
            {details.cancellationPolicies.length > 0 ? (
              <div className={styles.gridTable}>
                <div className={`${styles.policyRow} ${styles.tableHeading}`} aria-hidden="true">
                  <span>Before date</span><span>Cancellation %</span>
                </div>
                {details.cancellationPolicies.map((policy, index) => (
                  <div className={styles.policyRow} key={index} role="group" aria-label={`Cancellation policy ${index + 1}`}>
                    <Field label="Before date">
                      <Input form={formOwner} type="date" value={policy.beforeDate} required onChange={(event) => change({
                        cancellationPolicies: details.cancellationPolicies.map((item, i) =>
                          i === index ? { ...item, beforeDate: event.target.value } : item),
                      })} />
                    </Field>
                    <Field label="Cancellation %">
                      <Input form={formOwner} type="number" min={0} max={100} step={0.01} required
                        value={Number.isNaN(policy.percentage) ? "" : policy.percentage}
                        onChange={(event) => change({
                          cancellationPolicies: details.cancellationPolicies.map((item, i) =>
                            i === index ? { ...item, percentage: event.target.valueAsNumber } : item),
                        })} />
                    </Field>
                    <RemoveButton label={`Remove cancellation policy ${index + 1}`}
                      onClick={() => change({ cancellationPolicies: details.cancellationPolicies.filter((_, i) => i !== index) })} />
                  </div>
                ))}
              </div>
            ) : null}
            {/* DVI SCRUM-466 cancellation notes and voucher PDF */}
            <Field label="Cancellation policy notes">
              <textarea form={formOwner} aria-label="Cancellation policy notes" maxLength={2000} rows={3}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-y"
                placeholder="Enter the hotel's cancellation terms or additional conditions"
                value={details.cancellationNotes ?? ""}
                onChange={event => change({ cancellationNotes: event.target.value })} />
            </Field>
            <div className={styles.policyActionRow}>
              {details.cancellationPolicies.length === 0 && <p><Info aria-hidden="true" /> {details.status === "cancelled" ? "Cancellation policy is required for a Cancelled hotel." : "No cancellation policy entered."}</p>}
            <Button type="button" variant="secondary" size="sm" className={styles.add}
              disabled={details.cancellationPolicies.length >= 100}
              onClick={() => change({ cancellationPolicies: [...details.cancellationPolicies, { beforeDate: "", percentage: 0 }] })}>
              <Pencil aria-hidden="true" /> Add Cancellation Policy
            </Button>
            </div>
          </section>
  );
}

function BookingEditor({
  planId, groupType, stay, details, onChange, onSave, saving, sending, saveDisabled, saveError, needsSave, readyToSubmit, renderStayTable,
}: {
  planId: number;
  groupType: number;
  stay: OfflineBookingStay;
  details: OfflineBookingDetails;
  onChange: (next: OfflineBookingDetails) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
  sending: boolean;
  saveDisabled: boolean;
  saveError: string;
  needsSave: boolean;
  readyToSubmit: boolean;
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
    <form className={styles.editor} onSubmit={onSave} aria-label={`Booking details for ${stay.hotelName}`}>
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

      <div className={styles.footer}>
        {saveError && <p role="alert" className={styles.error}>{saveError}</p>}
        <Button type="submit" formNoValidate={!needsSave} disabled={saving || saveDisabled} className={`${styles.save} ml-auto`}>
          {saving ? <><Loader2 aria-hidden="true" className="motion-safe:animate-spin" /> Saving…</> : readyToSubmit ? "Submit" : "Save"}
        </Button>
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
  const [expandedPanels, setExpandedPanels] = useState<Record<string, { contact?: boolean; policy?: boolean; rooms?: boolean }>>({});
  const setPanel = (key: string, panel: "contact" | "policy" | "rooms", open: boolean) =>
    setExpandedPanels(previous => ({ ...previous, [key]: { ...previous[key], [panel]: open } }));
  const [sendTarget, setSendTarget] = useState<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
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
    if (!groupType || !openedStays?.length) return;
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
  }, [planId, groupType, openedStays, leadGuestLoadAttempt]);

  const leadGuestDirty = leadGuest.name.trim() !== savedLeadGuest.name || leadGuest.salutation !== savedLeadGuest.salutation;
  const leadGuestInputDisabled = loadingLeadGuest || saving || sending || Boolean(leadGuestLoadError);
  const leadGuestDisabled = leadGuestInputDisabled || savingLeadGuest;
  const salutationOptions = [...new Set<string>([...LEAD_GUEST_SALUTATIONS, savedLeadGuest.salutation].filter(Boolean))];
  const leadGuestValid = Boolean(leadGuest.name.trim() && leadGuest.salutation);

  // Keep the existing itinerary-level API and validation. Only save changed, valid data.
  useEffect(() => {
    if (!planId || !groupType || !openedStays?.length || leadGuestDisabled ||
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
        setLeadGuest(current => current.name === submitted.name && current.salutation === submitted.salutation
          ? saved : current);
      } catch (error) {
        setLeadGuestSaveError(error instanceof Error ? error.message : "Unable to save the lead guest.");
      } finally {
        setSavingLeadGuest(false);
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [planId, groupType, openedStays, leadGuest, leadGuestDisabled, leadGuestDirty, leadGuestValid, leadGuestSaveError]);

  const stays = useMemo(() => openedStays && bookings
    ? retainExistingBookingRanges(openedStays, Object.values(bookings))
    : openedStays, [openedStays, bookings]);
  const activeIndex = Math.max(0, stays?.findIndex(stay => offlineBookingKey(stay) === requestedKey) ?? -1);
  const activeStay = stays?.[activeIndex];
  const activeKey = activeStay ? offlineBookingKey(activeStay) : "";
  const needsSave = (stay: OfflineBookingStay) => {
    const key = offlineBookingKey(stay);
    return !bookings?.[key] || Boolean(drafts[key]);
  };
  const activeNeedsSave = Boolean(activeStay && needsSave(activeStay));
  const readyToSubmit = Boolean(stays?.length && bookings && !stays.some(needsSave));

  const savedDetailsFor = (stay: OfflineBookingStay, key: string) => bookings?.[key]?.details ?? {
    ...stay.defaults,
    confirmedBy: defaults.confirmedBy,
    ...defaults.contacts[stay.hotelKey],
  };
  const activeSavedDetails = activeStay && savedDetailsFor(activeStay, activeKey);
  const activeDetails = drafts[activeKey]?.details ?? activeSavedDetails;
  const statusFor = (stay: OfflineBookingStay) => bookings?.[offlineBookingKey(stay)]?.details.status ?? stay.defaults.status;
  const emailTargets = stays?.map((stay) => {
    const key = offlineBookingKey(stay);
    const details = drafts[key]?.details ?? savedDetailsFor(stay, key);
    return {
      stay,
      details,
      requiresPhone: offlineBookingContactRequirements(details.status, bookings?.[key]?.details).phone,
      savedVersion: bookings?.[key]?.version,
      hasDraft: Boolean(drafts[key]),
    };
  }) ?? [];
  const emailSelected = emailTargets.filter(({ stay }) => checkedStayKeys.has(offlineBookingKey(stay)));

  const changeOpen = (open: boolean) => {
    if (saving || sending || savingLeadGuest || bookingWriteInFlight.current) return;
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
    setLoadingLeadGuest(Boolean(groupType && next.length));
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
          setLoadingLeadGuest(latest.length > 0);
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
    setSaveError("");
    if (focusEditor || window.matchMedia?.("(max-width: 767px)").matches) {
      requestAnimationFrame(() => {
        if (openRooms) editorHeading.current?.focus();
        else activeStayButton.current?.focus();
      });
    }
  };

  const editBooking = (stay: OfflineBookingStay, details: OfflineBookingDetails) => {
    const key = offlineBookingKey(stay);
    if (details.status === "cancelled" && (!validCancellationPolicy(details) || (drafts[key]?.details.status ?? savedDetailsFor(stay, key).status) !== "cancelled")) setPanel(key, "policy", true);
    setDrafts((previous) => ({
      ...previous,
      [key]: { details, version: previous[key]?.version ?? bookings?.[key]?.version ?? 0 },
    }));
    setSaveError("");
  };

  const persistBooking = async (group: number, stay: OfflineBookingStay, details: OfflineBookingDetails, version: number) => {
    if (!validCancellationPolicy(details)) {
      setPanel(offlineBookingKey(stay), "policy", true);
      throw new Error("Add at least one valid cancellation policy before saving a Cancelled hotel.");
    }
    if (bookingWriteInFlight.current) throw new Error("A booking save is already in progress.");
    bookingWriteInFlight.current = true;
    try {
      const { routeId, hotelKey, checkIn, checkOut } = stay;
      const saved = await offlineHotelBookingApi.save(planId, group, {
        routeId, hotelKey, checkIn, checkOut, version,
        details: { ...details, emails: details.emails.map((email) => email.trim()).filter(Boolean) },
      });
      setBookings((previous) => ({ ...previous, [offlineBookingKey(saved)]: saved }));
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

  // Debounce completed price-only changes and persist through the existing versioned booking API.
  // Re-schedule on renders so the callback never uses an outdated active draft or stay.
  useEffect(() => {
    const draft = drafts[activeKey];
    if (!groupType || groupChanging || !bookings || !activeStay || !activeSavedDetails || !draft ||
        saving || sending || savingLeadGuest || loadingLeadGuest || leadGuestDirty || saveError ||
        bookingWriteInFlight.current || !validCancellationPolicy(draft.details) ||
        !hasOnlySupplementPriceEdits(activeSavedDetails, draft.details)) return;
    const timeout = window.setTimeout(() => {
      if (bookingWriteInFlight.current) return;
      setSaving(true);
      setSaveError("");
      void (async () => {
        try {
          const saved = await persistBooking(groupType, activeStay, draft.details, draft.version);
          setDrafts(previous => {
            if (previous[activeKey] !== draft) {
              // Preserve any newer draft and advance only the version of this exact booking.
              const newer = previous[activeKey];
              return newer ? { ...previous, [activeKey]: { ...newer, version: saved.version } } : previous;
            }
            const next = { ...previous };
            delete next[activeKey];
            return next;
          });
          toast.success("Bed prices saved automatically.");
        } catch (error) {
          setSaveError(error instanceof Error ? error.message : "Unable to save bed prices. Use Save to retry.");
        } finally {
          setSaving(false);
        }
      })();
    }, 900);
    return () => window.clearTimeout(timeout);
  });

  const openNextUnsavedStay = () => {
    const nextStay = stays?.slice(activeIndex + 1).find(needsSave) ?? stays?.slice(0, activeIndex).find(needsSave);
    if (!nextStay) return;
    if (!visibleStays.includes(nextStay)) {
      setSearch("");
      setStatusFilter("all");
    }
    openStay(nextStay, true, false);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!groupType || !activeStay || !activeDetails || !bookings || saving || sending || savingLeadGuest || leadGuestDirty || activeHiddenBySearch || bookingWriteInFlight.current) return;
    if (readyToSubmit) {
      changeOpen(false);
      return;
    }
    if (!activeNeedsSave) {
      openNextUnsavedStay();
      return;
    }
    if (!validCancellationPolicy(activeDetails)) {
      setPanel(activeKey, "policy", true);
      setSaveError("Add at least one valid cancellation policy before saving a Cancelled hotel.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      await persistBooking(groupType, activeStay, activeDetails, drafts[activeKey]?.version ?? bookings[activeKey]?.version ?? 0);
      setDrafts((previous) => {
        const updated = { ...previous };
        delete updated[activeKey];
        return updated;
      });
      openNextUnsavedStay();
      toast.success("Booking details saved.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Unable to save this booking.");
    } finally {
      setSaving(false);
    }
  };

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
  const savePreviewNotes = async (stay: OfflineBookingStay, notes: string) => {
    const key = offlineBookingKey(stay);
    if (!groupType || !bookings || saving || sending || savingLeadGuest || leadGuestDirty || bookingWriteInFlight.current)
      throw new Error("Another operation is in progress.");
    if (drafts[key]) throw new Error("Save the pending booking changes before saving cancellation notes.");
    const current = bookings[key];
    if (!current) throw new Error("Save this hotel booking first, then reopen Preview Voucher.");
    setSaving(true);
    try {
      const saved = await persistBooking(groupType, stay, { ...current.details, cancellationNotes: notes }, current.version);
      return saved.details;
    } finally { setSaving(false); }
  };

  const renderStayTable = (roomEditor: ReactNode) => (
    <section className={styles.staySection} aria-label="Hotel stays in this recommendation">
      <div className={styles.stayTableScroll}>
        <table className={styles.stayTable} aria-label="Hotel stays">
          <colgroup><col className={styles.expandCol}/><col className={styles.dateCol}/><col className={styles.dateCol}/><col className={styles.locationCol}/><col className={styles.nameCol}/><col className={styles.contactCol}/><col className={styles.cancellationCol}/><col className={styles.statusCol}/><col className={styles.checkCol}/><col className={styles.voucherCol}/></colgroup>
          <thead><tr>
            <th scope="col"><span className="sr-only">Expand hotel details</span></th>
            <th scope="col"><span><CalendarDays aria-hidden="true" /> Check In</span></th>
            <th scope="col"><span><CalendarDays aria-hidden="true" /> Check Out</span></th>
            <th scope="col"><span><MapPin aria-hidden="true" /> Location</span></th>
            <th scope="col"><span><BedDouble aria-hidden="true" /> Hotel Name</span></th>
            <th scope="col"><span><UserRound aria-hidden="true" /> Hotel Contact</span></th>
            <th scope="col"><span><ShieldCheck aria-hidden="true" /> Cancellation</span></th>
            <th scope="col"><span><Layers aria-hidden="true" /> Status</span></th>
            <th scope="col" className={styles.checkCell}>
              {/* DVI SCRUM-466 secure voucher PDF rendering recovery: the row checkbox is sufficient for a single stay. */}
              {(stays?.length ?? 0) > 1 ? <input type="checkbox" className={styles.stayCheckbox}
              aria-label="Select all hotels for email" checked={Boolean(stays?.length && emailSelected.length === stays.length)}
              ref={node => { if (node) node.indeterminate = emailSelected.length > 0 && emailSelected.length < (stays?.length ?? 0); }}
              disabled={sending || !stays?.length}
              onChange={() => setCheckedStayKeys(emailSelected.length === stays?.length ? new Set() : new Set((stays ?? []).map(offlineBookingKey)))} /> : <span className="sr-only">Select hotel for email</span>}
            </th>
            <th scope="col" className={styles.checkCell}>Voucher</th>
          </tr></thead>
          {visibleStays.map(stay => {
            const key = offlineBookingKey(stay);
            const selected = key === activeKey;
            const rowDetails = drafts[key]?.details ?? savedDetailsFor(stay, key);
            const contactOpen = expandedPanels[key]?.contact ?? false;
            const policyOpen = expandedPanels[key]?.policy ?? false;
            const roomsOpen = selected && (expandedPanels[key]?.rooms ?? false);
            const toggleRow = () => {
              if (saving || sending) return;
              if (roomsOpen) setPanel(key, "rooms", false);
              else openStay(stay, !selected);
            };
            // Reveal invalid hidden controls before focusing them; keep native validation intact.
            const revealInvalid = (panel: "contact" | "policy" | "rooms", open: boolean, event: FormEvent<HTMLDivElement>) => {
              if (open || !selected) return;
              event.preventDefault();
              const target = event.target;
              setPanel(key, panel, true);
              if (target instanceof HTMLElement) requestAnimationFrame(() => target.focus());
            };
            // DVI Hotel Stays inline contact icons V1 — show dates only.
            const shortDate = (value: string) => formatDisplayDate(value).replace(/\b(20)(\d{2})\b$/, "$2");
            return <StayContactEditor key={key} details={rowDetails} savedDetails={bookings?.[key]?.details}
              active={selected} onChange={details => editBooking(stay, details)} render={contacts => (
              <tbody data-active={selected}>
              <tr data-active={selected} onClick={event => {
                // Contact/status/voucher/checkbox controls keep their own independent actions.
                if (!(event.target instanceof Element) || event.target.closest('button, input, select, textarea, label, a, [role="button"], [role="combobox"]')) return;
                toggleRow();
              }}>
              <td className={styles.checkCell}><Button type="button" variant="outline" size="icon" className={styles.expandStayButton}
                aria-label={roomsOpen ? "Collapse hotel details" : "Expand hotel details"}
                aria-expanded={roomsOpen} disabled={saving || sending} onClick={toggleRow}>
                <ChevronDown aria-hidden="true" />
              </Button></td>
              <td><strong>{shortDate(stay.checkIn)}</strong></td>
              <td><strong>{shortDate(stay.checkOut)}</strong></td>
              <td>{stay.destination || "—"}</td>
              <td><button type="button" className={styles.tableHotelButton} aria-current={selected ? "true" : undefined}
                aria-label={[stay.hotelName, formatRange(stay), stay.destination, stay.providerLabel, offlineBookingStatusLabels[statusFor(stay)], drafts[key] ? "Unsaved" : selected ? "Open" : "Edit"].filter(Boolean).join(" ")}
                ref={selected ? activeStayButton : undefined} disabled={saving || sending} onClick={() => openStay(stay)}>
               <strong>{stay.hotelName}</strong>
              </button></td>
              <td><Button type="button" variant="outline" size="sm" className={styles.rowDisclosure}
                aria-expanded={contactOpen} onClick={() => setPanel(key, "contact", !contactOpen)}>
                Hotel Contact <ChevronDown aria-hidden="true" />
              </Button></td>
              <td><Button type="button" variant="outline" size="sm" className={styles.rowDisclosure}
                aria-expanded={policyOpen} onClick={() => setPanel(key, "policy", !policyOpen)}>
                Cancellation <ChevronDown aria-hidden="true" />
              </Button></td>
              <td>{contacts.status}</td>
              <td className={styles.checkCell}>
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
              <td className={styles.checkCell}>
                <OfflineHotelVoucherPreview planId={planId} groupType={groupType!} stay={stay}
                  details={{ ...savedDetailsFor(stay, key), rooms: rowDetails.rooms }} onSaveNotes={(notes) => savePreviewNotes(stay, notes)} notesDisabled={!bookings?.[key] || Boolean(drafts[key])} disabled={saving || sending || savingLeadGuest || leadGuestDirty} />
              </td>
              </tr>
              <tr className={styles.expandedStayRow} hidden={!contactOpen && !policyOpen}>
                <td colSpan={10}>
                  <div className={styles.expandedStayPanels}>
                    <div className={styles.expandedContact} hidden={!contactOpen} onInvalidCapture={event => revealInvalid("contact", contactOpen, event)}>
                      <h4><UserRound aria-hidden="true" /> Hotel Contact</h4>
                      <div className={styles.expandedContactFields}>{contacts.confirmed}{contacts.email}</div>
                    </div>
                    <div className={styles.expandedCancellation} hidden={!policyOpen} onInvalidCapture={event => revealInvalid("policy", policyOpen, event)}>
                      <StayCancellationEditor details={rowDetails} active={selected} onChange={details => editBooking(stay, details)} />
                    </div>
                  </div>
                </td>
              </tr>
              <tr className={styles.expandedStayRow} hidden={!roomsOpen}>
                <td colSpan={10} className={styles.compactRoomCell}>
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
          active onChange={details => editBooking(activeStay, details)} render={contacts => (
            <div className={styles.tableContactExtra} data-active-contact-fallback="true">
              <div className={styles.contacts}>{contacts.confirmed}{contacts.email}{contacts.status}</div>
              <StayCancellationEditor details={activeDetails} active onChange={details => editBooking(activeStay, details)} />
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
          hideClose={saving || sending || savingLeadGuest}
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
            </div>
            <DialogDescription className="sr-only">{groupLabel || `Recommended #${groupType}`} · {stays.length} {stays.length === 1 ? "stay" : "stays"}</DialogDescription>

            {groupType && stays.length > 0 && (
              <form className={`${styles.leadGuest} ${styles.compactLeadGuest}`} aria-label="Itinerary lead guest"
                onSubmit={event => event.preventDefault()}>
                <Field label="Salutation">
                  <select className={styles.select} required value={leadGuest.salutation} disabled={leadGuestInputDisabled}
                    onChange={event => {
                      const salutation = event.target.value;
                      setLeadGuest(current => ({ ...current, salutation }));
                      setLeadGuestSaveError("");
                    }}>
                    <option value="">Select</option>
                    {salutationOptions.map(title => <option key={title} value={title}>{title}</option>)}
                  </select>
                </Field>
                <div className={styles.compactGuestName}>
                  <Field label="Lead Guest Name">
                    <Input required maxLength={250} autoComplete="off" value={leadGuest.name} disabled={leadGuestInputDisabled}
                      onChange={event => {
                        const name = event.target.value;
                        setLeadGuest(current => ({ ...current, name }));
                        setLeadGuestSaveError("");
                      }} />
                  </Field>
                  {!leadGuestLoadError && !leadGuestSaveError && (loadingLeadGuest || savingLeadGuest || leadGuestDirty || savedLeadGuest.name) && (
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
                  aria-description={activeHiddenBySearch ? "Select a matching hotel or clear search to save the current hotel." : undefined}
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
              selected={emailSelected} all={emailTargets} saving={saving || savingLeadGuest || leadGuestDirty} sending={sending}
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
                  onSave={save} saving={saving} sending={sending} saveDisabled={sending || savingLeadGuest || leadGuestDirty || activeHiddenBySearch} saveError={saveError}
                  needsSave={activeNeedsSave} readyToSubmit={readyToSubmit}
                  renderStayTable={renderStayTable}
                />
              )}
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}
