import { useId, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Globe2, Mail, MessageCircle, Plus, Smartphone, Trash2 } from "lucide-react";
import { LEAD_GUEST_SALUTATIONS, type AdditionalPassenger, type GuestDetails } from "./hooks/useQuotationState";

type PassengerLabel = "adult" | "child" | "infant";
type PassengerField = "title" | "name" | "age" | "nationality";
const ALLOWED_TITLES = ["Mr", "Ms", "Mrs"] as const;

type QuotationPassengerFormProps = {
  guestDetails: GuestDetails;
  setGuestDetails: Dispatch<SetStateAction<GuestDetails>>;
  formErrors: Record<string, string>;
  setFormErrors: Dispatch<SetStateAction<Record<string, string>>>;
  requiresDetailedPassengerFlow: boolean;
  additionalAdults: AdditionalPassenger[];
  setAdditionalAdults: Dispatch<SetStateAction<AdditionalPassenger[]>>;
  additionalChildren: AdditionalPassenger[];
  setAdditionalChildren: Dispatch<SetStateAction<AdditionalPassenger[]>>;
  additionalInfants: AdditionalPassenger[];
  setAdditionalInfants: Dispatch<SetStateAction<AdditionalPassenger[]>>;
  defaultPassenger: (title: string) => AdditionalPassenger;
  getPassengerFieldError: (label: PassengerLabel, index: number, field: PassengerField) => string | undefined;
  roomCount?: number;
showRoomCount?: boolean;
  staticGuestCounts?: {
    adults: number;
    children: number;
    infants: number;
  };
  compact?: boolean;
  compactAction?: ReactNode;
};

export function QuotationPassengerForm({
  guestDetails,
  setGuestDetails,
  formErrors,
  setFormErrors,
  requiresDetailedPassengerFlow,
  additionalAdults,
  setAdditionalAdults,
  additionalChildren,
  setAdditionalChildren,
  additionalInfants,
  setAdditionalInfants,
  defaultPassenger,
  getPassengerFieldError,
  roomCount = 1,
showRoomCount = true,
staticGuestCounts,
  compact = false,
  compactAction,
}: QuotationPassengerFormProps) {
  const primaryAgeInputId = useId();
  const salutationOptions = [...new Set<string>([...LEAD_GUEST_SALUTATIONS, guestDetails.salutation].filter(Boolean))];

  if (compact) {
    const clearError = (key: string) => setFormErrors((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    const guestCounts = staticGuestCounts || {
      adults: additionalAdults.length + 1,
      children: additionalChildren.length,
      infants: additionalInfants.length,
    };

    return (
      <div className="space-y-4" data-purpose="guest-details-form">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-[minmax(11rem,1.7fr)_repeat(4,minmax(0,1fr))]">
          <div>
            <label htmlFor="primary-guest-name" className="mb-1 block text-[11px] font-semibold text-slate-700">Primary Guest Name (Lead Guest) <span className="text-red-500" aria-hidden="true">*</span></label>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-[#5c24e5]">
              <select aria-label="Salutation" className="mr-2 max-w-20 shrink-0 border-0 bg-white p-0 text-xs font-medium text-slate-800"
                value={guestDetails.salutation} onChange={(event) => setGuestDetails({ ...guestDetails, salutation: event.target.value })}>
                {!guestDetails.salutation && <option value="">Title</option>}
                {salutationOptions.map((title) => <option key={title} value={title}>{title}</option>)}
              </select>
              <input id="primary-guest-name" type="text" aria-required="true" className="min-w-0 w-full border-0 p-0 text-xs font-medium text-slate-800 outline-none focus:ring-0" placeholder="Enter the Name" value={guestDetails.name} onChange={(event) => { setGuestDetails({ ...guestDetails, name: event.target.value }); clearError("primary-name"); }} />
            </div>
            {formErrors["primary-name"] && <p className="mt-1 text-[11px] text-red-600">{formErrors["primary-name"]}</p>}
          </div>
          <div>
            <label htmlFor={primaryAgeInputId} className="mb-1 block text-[11px] font-semibold text-slate-700">Age <span className="text-slate-400">(Optional)</span></label>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-[#5c24e5]">
              <input id={primaryAgeInputId} type="number" min="1" className="w-full border-0 p-0 text-xs font-medium text-slate-800 outline-none focus:ring-0" placeholder="Enter the Age" value={guestDetails.age} onChange={(event) => { setGuestDetails({ ...guestDetails, age: event.target.value }); clearError("primary-age"); }} />
            </div>
            {formErrors["primary-age"] && <p className="mt-1 text-[11px] text-red-600">{formErrors["primary-age"]}</p>}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">Mobile Number <span className="text-red-500">*</span></label>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-[#5c24e5]">
              <Smartphone className="mr-2 h-4 w-4 shrink-0 text-[#5c24e5]" />
              <input type="text" className="w-full border-0 p-0 text-xs font-medium text-slate-800 outline-none focus:ring-0" placeholder="Enter the Contact No" value={guestDetails.contactNo} onChange={(event) => { setGuestDetails({ ...guestDetails, contactNo: event.target.value }); clearError("primary-contactNo"); }} />
            </div>
            {formErrors["primary-contactNo"] && <p className="mt-1 text-[11px] text-red-600">{formErrors["primary-contactNo"]}</p>}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
  Email ID <span className="text-slate-400">(Optional)</span>
</label>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-[#5c24e5]">
              <Mail className="mr-2 h-4 w-4 shrink-0 text-[#5c24e5]" />
              <input type="email" className="w-full border-0 p-0 text-xs font-medium text-slate-800 outline-none focus:ring-0" placeholder="Enter the Email ID" value={guestDetails.emailId} onChange={(event) => { setGuestDetails({ ...guestDetails, emailId: event.target.value }); clearError("primary-emailId"); }} />
            </div>
            {formErrors["primary-emailId"] && <p className="mt-1 text-[11px] text-red-600">{formErrors["primary-emailId"]}</p>}
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">Nationality <span className="text-red-500">*</span></label>
            <div className="flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
              <Globe2 className="mr-2 h-4 w-4 shrink-0 text-[#5c24e5]" />
              <input type="text" className="w-full cursor-not-allowed border-0 bg-transparent p-0 text-xs font-medium text-slate-800 outline-none focus:ring-0" value={guestDetails.nationality} readOnly title="Nationality is locked from itinerary search" />
            </div>
            {formErrors["primary-nationality"] && <p className="mt-1 text-[11px] text-red-600">{formErrors["primary-nationality"]}</p>}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-purple-100 bg-[#faf8ff] p-2.5">
            <span className="mr-1 text-[10px] font-semibold text-slate-500">Guest Count</span>
            <span className="rounded-md border border-purple-100 bg-white px-2 py-1 text-[10px] text-slate-600">Adults <strong>{guestCounts.adults}</strong></span>
            {!staticGuestCounts && <Button type="button" variant="outline" size="sm" onClick={() => setAdditionalAdults([...additionalAdults, defaultPassenger("Mr")])} className="h-7 px-2 text-[10px] text-[#5c24e5]">+ Adult</Button>}
            <span className="rounded-md border border-purple-100 bg-white px-2 py-1 text-[10px] text-slate-600">Children <strong>{guestCounts.children}</strong></span>
            {!staticGuestCounts && <Button type="button" variant="outline" size="sm" onClick={() => setAdditionalChildren([...additionalChildren, defaultPassenger("Ms")])} className="h-7 px-2 text-[10px] text-[#5c24e5]">+ Child</Button>}
            <span className="rounded-md border border-purple-100 bg-white px-2 py-1 text-[10px] text-slate-600">Infants <strong>{guestCounts.infants}</strong></span>
            {!staticGuestCounts && <Button type="button" variant="outline" size="sm" onClick={() => setAdditionalInfants([...additionalInfants, defaultPassenger("Ms")])} className="h-7 px-2 text-[10px] text-[#5c24e5]">+ Infant</Button>}
            {showRoomCount && (
  <span className="rounded-md border border-purple-100 bg-white px-2 py-1 text-[10px] text-slate-600">
    Rooms <strong>{roomCount}</strong>
  </span>
)}
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <label htmlFor="quotation-remarks" className="sr-only">Remarks</label>
            <div className="flex w-full items-center rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-[#5c24e5]">
              <MessageCircle className="mr-2 h-4 w-4 shrink-0 text-[#5c24e5]" />
              <input id="quotation-remarks" type="text" className="w-full border-0 p-0 text-xs outline-none focus:ring-0" placeholder="Any special requests, meal preferences, etc." />
            </div>
          </div>
          {compactAction}
        </div>

        {requiresDetailedPassengerFlow && (
          <div className="space-y-3">
            {additionalAdults.map((adult, index) => (
              <div key={`compact-adult-${index}`} className="grid grid-cols-1 gap-2 rounded-lg border border-purple-100 bg-[#faf8ff] p-3 md:grid-cols-[100px_1fr_100px_100px_auto]">
                <label className="text-[10px] text-slate-500">Adult {index + 2} title<select className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={adult.title} onChange={(event) => { const next = [...additionalAdults]; next[index].title = event.target.value; setAdditionalAdults(next); }} >{ALLOWED_TITLES.map((title) => <option key={title} value={title}>{title}</option>)}</select></label>
                <label className="text-[10px] text-slate-500">Name<input className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={adult.name} onChange={(event) => { const next = [...additionalAdults]; next[index].name = event.target.value; setAdditionalAdults(next); }} /></label>
                <label className="text-[10px] text-slate-500">Age<input className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={adult.age} onChange={(event) => { const next = [...additionalAdults]; next[index].age = event.target.value; setAdditionalAdults(next); }} /></label>
                <label className="text-[10px] text-slate-500">Nationality<input className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs" value={adult.nationality} readOnly /></label>
                {!staticGuestCounts && <Button type="button" variant="ghost" size="sm" onClick={() => setAdditionalAdults(additionalAdults.filter((_, itemIndex) => itemIndex !== index))} className="self-end text-red-500">Remove</Button>}
              </div>
            ))}
            {additionalChildren.map((child, index) => (
              <div key={`compact-child-${index}`} className="grid grid-cols-1 gap-2 rounded-lg border border-purple-100 bg-[#faf8ff] p-3 md:grid-cols-[100px_1fr_100px_100px_auto]">
                <label className="text-[10px] text-slate-500">Child {index + 1} title<select className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={child.title} onChange={(event) => { const next = [...additionalChildren]; next[index].title = event.target.value; setAdditionalChildren(next); }} >{ALLOWED_TITLES.map((title) => <option key={title} value={title}>{title}</option>)}</select></label>
                <label className="text-[10px] text-slate-500">Name<input className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={child.name} onChange={(event) => { const next = [...additionalChildren]; next[index].name = event.target.value; setAdditionalChildren(next); }} /></label>
                <label className="text-[10px] text-slate-500">Age (default 5)<input className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs" value={String(child.age ?? '').trim() || "5"} readOnly /></label>
                <label className="text-[10px] text-slate-500">Nationality<input className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs" value={child.nationality} readOnly /></label>
                {!staticGuestCounts && <Button type="button" variant="ghost" size="sm" onClick={() => setAdditionalChildren(additionalChildren.filter((_, itemIndex) => itemIndex !== index))} className="self-end text-red-500">Remove</Button>}
              </div>
            ))}
            {additionalInfants.map((infant, index) => (
              <div key={`compact-infant-${index}`} className="grid grid-cols-1 gap-2 rounded-lg border border-purple-100 bg-[#faf8ff] p-3 md:grid-cols-[100px_1fr_100px_100px_auto]">
                <label className="text-[10px] text-slate-500">Infant {index + 1} title<select className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={infant.title} onChange={(event) => { const next = [...additionalInfants]; next[index].title = event.target.value; setAdditionalInfants(next); }} >{ALLOWED_TITLES.map((title) => <option key={title} value={title}>{title}</option>)}</select></label>
                <label className="text-[10px] text-slate-500">Name<input className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" value={infant.name} onChange={(event) => { const next = [...additionalInfants]; next[index].name = event.target.value; setAdditionalInfants(next); }} /></label>
                <label className="text-[10px] text-slate-500">Age<input className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs" value={infant.age} readOnly /></label>
                <label className="text-[10px] text-slate-500">Nationality<input className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs" value={infant.nationality} readOnly /></label>
                {!staticGuestCounts && <Button type="button" variant="ghost" size="sm" onClick={() => setAdditionalInfants(additionalInfants.filter((_, itemIndex) => itemIndex !== index))} className="self-end text-red-500">Remove</Button>}
              </div>
            ))}
          </div>
        )}

        {!compact && <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-[#4a4260]">Additional guest details</summary>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-[11px] text-slate-500">Salutation<select className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs" value={guestDetails.salutation} onChange={(event) => setGuestDetails({ ...guestDetails, salutation: event.target.value })}>{ALLOWED_TITLES.map((title) => <option key={title} value={title}>{title}</option>)}</select></label>
            <label className="text-[11px] text-slate-500">Age <span className="text-slate-400">(Optional)</span><input aria-required="true" className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs" value={guestDetails.age} onChange={(event) => { setGuestDetails({ ...guestDetails, age: event.target.value }); clearError("primary-age"); }} /></label>
            <label className="text-[11px] text-slate-500">Alternative Contact<input className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs" value={guestDetails.alternativeContactNo} onChange={(event) => setGuestDetails({ ...guestDetails, alternativeContactNo: event.target.value })} /></label>
            <label className="text-[11px] text-slate-500">PAN<input className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs" value={guestDetails.panNo} onChange={(event) => setGuestDetails({ ...guestDetails, panNo: event.target.value.toUpperCase() })} /></label>
            <label className="text-[11px] text-slate-500">Passport<input className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs" value={guestDetails.passportNo} onChange={(event) => setGuestDetails({ ...guestDetails, passportNo: event.target.value.toUpperCase() })} /></label>
          </div>
          {formErrors["primary-age"] && <p className="mt-2 text-[11px] text-red-600">{formErrors["primary-age"]}</p>}
        </details>}
      </div>
    );
  }

  return (
<div className="space-y-3">
  <h3 className="font-semibold text-[#4a4260]">Primary Guest Details - Adult 1</h3>

  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
    <div className="sm:col-span-1">
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        Salutation
      </label>
      <select
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        value={guestDetails.salutation}
        onChange={(e) => setGuestDetails({ ...guestDetails, salutation: e.target.value })}
      >
        {salutationOptions.map((title) => <option key={title} value={title}>{title}</option>)}
      </select>
    </div>

    <div className="sm:col-span-2">
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        Name <span className="text-red-500">*</span>
      </label>
      <input
        type="text"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        placeholder="Enter the Name"
        value={guestDetails.name}
        onChange={(e) => {
          setGuestDetails({ ...guestDetails, name: e.target.value });
          setFormErrors((prev) => {
            const next = { ...prev };
            delete next['primary-name'];
            return next;
          });
        }}
      />
      {formErrors['primary-name'] && <p className="text-[11px] text-red-600 mt-1">{formErrors['primary-name']}</p>}
    </div>

    <div className="sm:col-span-1">
      <label htmlFor={primaryAgeInputId} className="text-sm font-medium text-[#4a4260] mb-1 block">
       Age <span className="text-slate-400">(Optional)</span>
      </label>
      <input
        id={primaryAgeInputId}
        type="text"
        aria-required="true"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        placeholder="Enter the Age"
        value={guestDetails.age}
        onChange={(e) => {           setGuestDetails({ ...guestDetails, age: e.target.value });           setFormErrors((prev) => {             const next = { ...prev };             delete next['primary-age'];             return next;           });         }}
      />
      {formErrors['primary-age'] && <p className="text-[11px] text-red-600 mt-1">{formErrors['primary-age']}</p>}
    </div>
  </div>

  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <div>
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        Primary Contact No. <span className="text-red-500">*</span>
      </label>
      <input
        type="text"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        placeholder="Enter the Contact No"
        value={guestDetails.contactNo}
        onChange={(e) => {
          setGuestDetails({ ...guestDetails, contactNo: e.target.value });
          setFormErrors((prev) => {
            const next = { ...prev };
            delete next['primary-contactNo'];
            return next;
          });
        }}
      />
      {formErrors['primary-contactNo'] && <p className="text-[11px] text-red-600 mt-1">{formErrors['primary-contactNo']}</p>}
    </div>

    <div>
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        Alternative Contact No.
      </label>
      <input
        type="text"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        placeholder="Enter the Alternative Contact No"
        value={guestDetails.alternativeContactNo}
        onChange={(e) => setGuestDetails({ ...guestDetails, alternativeContactNo: e.target.value })}
      />
    </div>
  </div>

  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
    <div>
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        Nationality <span className="text-red-500">*</span>
        <span className="ml-1 text-[10px] text-[#8b43d1] font-normal">(locked from search)</span>
      </label>
      <input
        type="text"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg bg-[#f9f7fc] text-[#4a4260] cursor-not-allowed"
        placeholder="IN"
        value={guestDetails.nationality}
        readOnly
        title="Nationality is locked from itinerary search and cannot be changed at booking time"
      />
      {formErrors['primary-nationality'] && <p className="text-[11px] text-red-600 mt-1">{formErrors['primary-nationality']}</p>}
    </div>
    <div>
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        PAN (Optional)
      </label>
      <input
        type="text"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        placeholder="ABCDE1234F"
        value={guestDetails.panNo}
        onChange={(e) => setGuestDetails({ ...guestDetails, panNo: e.target.value.toUpperCase() })}
      />
    </div>
    <div>
      <label className="text-sm font-medium text-[#4a4260] mb-1 block">
        Passport No (Optional)
      </label>
      <input
        type="text"
        className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
        placeholder="Passport number"
        value={guestDetails.passportNo}
        onChange={(e) => setGuestDetails({ ...guestDetails, passportNo: e.target.value.toUpperCase() })}
      />
    </div>
  </div>

  <div>
    <label className="text-sm font-medium text-[#4a4260] mb-1 block">
      Email ID (Optional)
    </label>
    <input
      type="email"
      className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
      placeholder="Enter the Email ID"
      value={guestDetails.emailId}
      onChange={(e) => {
        setGuestDetails({ ...guestDetails, emailId: e.target.value });
        setFormErrors((prev) => {
          const next = { ...prev };
          delete next['primary-emailId'];
          return next;
        });
      }}
    />
    {formErrors['primary-emailId'] && <p className="text-[11px] text-red-600 mt-1">{formErrors['primary-emailId']}</p>}
  </div>

  {requiresDetailedPassengerFlow && (
    <>
  {/* Additional Adults */}
  <div className="space-y-3 pt-2">
    <div className="flex items-center justify-between">
      <h4 className="text-sm font-semibold text-[#4a4260]">Additional Adults</h4>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setAdditionalAdults([...additionalAdults, defaultPassenger('Mr')])}
        className="h-8 px-2 text-xs border-[#e5d9f2] text-[#8b43d1] hover:bg-[#f8f4ff]"
      >
        <Plus className="w-3 h-3 mr-1" /> Add Adult
      </Button>
    </div>
    {formErrors['count-adult'] && <p className="text-[11px] text-red-600">{formErrors['count-adult']}</p>}
    {additionalAdults.map((adult, index) => (
      <div key={index} className="space-y-2 rounded-lg border border-[#f0e6fb] p-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Title</label>
            <select
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
              value={adult.title}
              onChange={(e) => {
                const next = [...additionalAdults];
                next[index].title = e.target.value;
                setAdditionalAdults(next);
              }}
            >
              {ALLOWED_TITLES.map((title) => (
                <option key={title} value={title}>{title}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Adult {index + 2} Name (Optional)</label>
            <input
              type="text"
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
              placeholder="Name"
              value={adult.name}
              onChange={(e) => {
                const next = [...additionalAdults];
                next[index].name = e.target.value;
                setAdditionalAdults(next);
              }}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Age (Optional)</label>
            <input
              type="text"
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
              placeholder="Age"
              value={adult.age}
              onChange={(e) => {
                const next = [...additionalAdults];
                next[index].age = e.target.value;
                setAdditionalAdults(next);
              }}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Nationality</label>
            <input
              type="text"
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg bg-[#f9f7fc] text-[#4a4260] cursor-not-allowed"
              placeholder="IN"
              value={adult.nationality}
              readOnly
              title="Nationality is locked from itinerary search"
            />
          </div>
          <div className="sm:col-span-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAdditionalAdults(additionalAdults.filter((_, i) => i !== index))}
              className="h-9 w-full text-red-500 hover:text-red-700 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
            placeholder="PAN (Optional)"
            value={adult.panNo}
            onChange={(e) => {
              const next = [...additionalAdults];
              next[index].panNo = e.target.value.toUpperCase();
              setAdditionalAdults(next);
            }}
          />
          <input
            type="text"
            className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
            placeholder="Passport No (Optional)"
            value={adult.passportNo}
            onChange={(e) => {
              const next = [...additionalAdults];
              next[index].passportNo = e.target.value.toUpperCase();
              setAdditionalAdults(next);
            }}
          />
        </div>
        {(getPassengerFieldError('adult', index, 'title') ||
          getPassengerFieldError('adult', index, 'name') ||
          getPassengerFieldError('adult', index, 'age') ||
          getPassengerFieldError('adult', index, 'nationality')) && (
          <p className="text-[11px] text-red-600">
            {getPassengerFieldError('adult', index, 'title') ||
              getPassengerFieldError('adult', index, 'name') ||
              getPassengerFieldError('adult', index, 'age') ||
              getPassengerFieldError('adult', index, 'nationality')}
          </p>
        )}
      </div>
    ))}
  </div>

  {/* Additional Children */}
  <div className="space-y-3 pt-2">
    <div className="flex items-center justify-between">
      <h4 className="text-sm font-semibold text-[#4a4260]">Children (5-12 years)</h4>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setAdditionalChildren([...additionalChildren, defaultPassenger('Ms')])}
        className="h-8 px-2 text-xs border-[#e5d9f2] text-[#8b43d1] hover:bg-[#f8f4ff]"
      >
        <Plus className="w-3 h-3 mr-1" /> Add Child
      </Button>
    </div>
    {formErrors['count-child'] && <p className="text-[11px] text-red-600">{formErrors['count-child']}</p>}
    {additionalChildren.map((child, index) => (
      <div key={index} className="space-y-2 rounded-lg border border-[#f0e6fb] p-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Title</label>
            <select
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
              value={child.title}
              onChange={(e) => {
                const next = [...additionalChildren];
                next[index].title = e.target.value;
                setAdditionalChildren(next);
              }}
            >
              {ALLOWED_TITLES.map((title) => (
                <option key={title} value={title}>{title}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Child {index + 1} Name</label>
            <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg" placeholder="Name" value={child.name} onChange={(e) => { const next = [...additionalChildren]; next[index].name = e.target.value; setAdditionalChildren(next); }} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Age</label>
            <input
              type="text"
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg bg-[#f9f7fc] text-[#6c6c6c]"
              placeholder="Age (default 5)"
              value={String(child.age ?? '').trim() || "5"}
              readOnly
              title="A saved child age is used when available; otherwise age 5 is sent for search and booking"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Nationality</label>
            <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg bg-[#f9f7fc] text-[#4a4260] cursor-not-allowed" placeholder="IN" value={child.nationality} readOnly title="Nationality is locked from itinerary search" />
          </div>
          <div className="sm:col-span-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdditionalChildren(additionalChildren.filter((_, i) => i !== index))} className="h-9 w-full text-red-500 hover:text-red-700 hover:bg-red-50">
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg" placeholder="PAN (Optional)" value={child.panNo} onChange={(e) => { const next = [...additionalChildren]; next[index].panNo = e.target.value.toUpperCase(); setAdditionalChildren(next); }} />
          <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg" placeholder="Passport No (Optional)" value={child.passportNo} onChange={(e) => { const next = [...additionalChildren]; next[index].passportNo = e.target.value.toUpperCase(); setAdditionalChildren(next); }} />
        </div>
        {(getPassengerFieldError('child', index, 'title') ||
          getPassengerFieldError('child', index, 'name') ||
          getPassengerFieldError('child', index, 'age') ||
          getPassengerFieldError('child', index, 'nationality')) && (
          <p className="text-[11px] text-red-600">
            {getPassengerFieldError('child', index, 'title') ||
              getPassengerFieldError('child', index, 'name') ||
              getPassengerFieldError('child', index, 'age') ||
              getPassengerFieldError('child', index, 'nationality')}
          </p>
        )}
      </div>
    ))}
  </div>

  {/* Additional Infants */}
  <div className="space-y-3 pt-2">
    <div className="flex items-center justify-between">
      <h4 className="text-sm font-semibold text-[#4a4260]">Infants (Below 5 years)</h4>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setAdditionalInfants([...additionalInfants, defaultPassenger('Ms')])}
        className="h-8 px-2 text-xs border-[#e5d9f2] text-[#8b43d1] hover:bg-[#f8f4ff]"
      >
        <Plus className="w-3 h-3 mr-1" /> Add Infant
      </Button>
    </div>
    {formErrors['count-infant'] && <p className="text-[11px] text-red-600">{formErrors['count-infant']}</p>}
    {additionalInfants.map((infant, index) => (
      <div key={index} className="space-y-2 rounded-lg border border-[#f0e6fb] p-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Title</label>
            <select
              className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg"
              value={infant.title}
              onChange={(e) => {
                const next = [...additionalInfants];
                next[index].title = e.target.value;
                setAdditionalInfants(next);
              }}
            >
              {ALLOWED_TITLES.map((title) => (
                <option key={title} value={title}>{title}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-5">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Infant {index + 1} Name</label>
            <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg" placeholder="Name" value={infant.name} onChange={(e) => { const next = [...additionalInfants]; next[index].name = e.target.value; setAdditionalInfants(next); }} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Age</label>
            <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg bg-[#f9f7fc] text-[#6c6c6c]" placeholder="Age" value={infant.age} readOnly title="Infant age is locked from itinerary/search and cannot be changed at booking time" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-[#4a4260] mb-1 block">Nationality</label>
            <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg bg-[#f9f7fc] text-[#4a4260] cursor-not-allowed" placeholder="IN" value={infant.nationality} readOnly title="Nationality is locked from itinerary search" />
          </div>
          <div className="sm:col-span-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdditionalInfants(additionalInfants.filter((_, i) => i !== index))} className="h-9 w-full text-red-500 hover:text-red-700 hover:bg-red-50">
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg" placeholder="PAN (Optional)" value={infant.panNo} onChange={(e) => { const next = [...additionalInfants]; next[index].panNo = e.target.value.toUpperCase(); setAdditionalInfants(next); }} />
          <input type="text" className="w-full px-2 py-1.5 text-sm border border-[#e5d9f2] rounded-lg" placeholder="Passport No (Optional)" value={infant.passportNo} onChange={(e) => { const next = [...additionalInfants]; next[index].passportNo = e.target.value.toUpperCase(); setAdditionalInfants(next); }} />
        </div>
        {(getPassengerFieldError('infant', index, 'title') ||
          getPassengerFieldError('infant', index, 'name') ||
          getPassengerFieldError('infant', index, 'age') ||
          getPassengerFieldError('infant', index, 'nationality')) && (
          <p className="text-[11px] text-red-600">
            {getPassengerFieldError('infant', index, 'title') ||
              getPassengerFieldError('infant', index, 'name') ||
              getPassengerFieldError('infant', index, 'age') ||
              getPassengerFieldError('infant', index, 'nationality')}
          </p>
        )}
      </div>
    ))}
  </div>
    </>
  )}
</div>

  );
}
