import React, { useCallback, useState, useEffect, useRef } from 'react';
import { confirmedTicketPath } from './confirmedNavigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  XCircle,
  FileText,
  Loader2,
} from 'lucide-react';
import { SharedDatePicker } from '@/components/SharedDatePicker';
import { TableDownloadButton } from '@/components/TableDownloadButton';
import {
  collectPagedRows,
  downloadTableExcel,
} from '@/utils/tableExcel';
import { ItineraryService } from '@/services/itinerary';
import { toast } from 'sonner';
import { CancelItineraryModal } from '@/components/modals/CancelItineraryModal';
import { getAuthenticatedRoleId, getAuthenticatedUser, isTravelExpertUIAccount } from '@/services/accessControl';
import { USER_ROLES } from '@/constants/systemRoles';
import { isImpersonationBrowserSession } from '@/lib/api';
import { canViewHotelInvoice as canViewInvoice, hasConfirmedHotelInvoice } from './confirmed-itineraries/hotelInvoiceAccess';
import { VendorConfirmedActions } from '@/pages/vendor/VendorConfirmedActions';
import { VendorBookingStatusBadge } from '@/pages/vendor/VendorBookingStatusBadge';

import { ItineraryTypeBadge } from
  "@/components/ItineraryTypeBadge";

import { createCombinedVoucherPdf, type VoucherBrand } from
  "@/services/combinedVoucherPdf";

// Utility function to format dates
function formatToDDMMYYYY(date: Date | undefined) {
  if (!date) return "";
  const d = date.getDate().toString().padStart(2, "0");
  const m = (date.getMonth() + 1).toString().padStart(2, "0");
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

function parseDDMMYYYY(value: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return undefined;
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return date.getFullYear() === Number(match[3]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[1]) ? date : undefined;
}

interface ConfirmedItinerary {
  itinerary_plan_ID: number;
  confirmed_itinerary_plan_ID?: number | null;
  booking_quote_id: string;
  agent_name: string;
  primary_customer_name: string;
  primary_contact_no: string;
  arrival_location: string;
  departure_location: string;
  arrival_date: string;
  departure_date: string;
  nights: number;
  days: number;
  created_on: string;
  created_by: number;
  itinerary_preference?: number;
}

interface Agent {
  id: number;
  name: string;
  staff_name?: string;
}

interface Location {
  value: string;
  label: string;
}

type VoucherWorkspaceAvailability = {
  summary?: {
    existingVehicleVoucherCount?: number;
  };
};
const DOCUMENT_ACTION_CLASS =
  'h-8 w-8 rounded-md border border-[#d546ab] bg-white p-0 font-bold text-[#d546ab] shadow-none hover:border-[#c03d9f] hover:bg-[#fff0fa] hover:text-[#c03d9f] disabled:opacity-50';

export const ConfirmedItineraries: React.FC = () => {
 const role = getAuthenticatedRoleId(getAuthenticatedUser());
  const canViewHotelInvoice = canViewInvoice(role, isImpersonationBrowserSession());
  const canViewBookingInvoice = canViewHotelInvoice;

const isAgent =
  role === USER_ROLES.AGENT;

const isVehicleAgent =
  role === USER_ROLES.VEHICLE_AGENT;

const isVendor =
  role === USER_ROLES.VENDOR;

// DVI_VENDOR_CONFIRMED_WORKSPACE_V3
const [vendorManageBooking, setVendorManageBooking] = useState<ConfirmedItinerary | null>(null);
// DVI_VENDOR_LIST_PERSISTED_STATUS_V10
// DVI_VENDOR_CONFIRMED_DOCUMENT_BUNDLE_V11
const [vendorStatusRefresh, setVendorStatusRefresh] = useState<Record<number, number>>({});

const [itineraries, setItineraries] =
  useState<ConfirmedItinerary[]>([]);

const [loading, setLoading] =
  useState(true);

const [tableExporting, setTableExporting] =
  useState(false);
  const [totalRecords, setTotalRecords] = useState(0);
  const [filteredRecords, setFilteredRecords] = useState(0);

  // Filter dropdown data
  const [agents, setAgents] = useState<Agent[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);

  // Date objects for calendar
  const [startDateObj, setStartDateObj] = useState<Date | undefined>(undefined);
  const [endDateObj, setEndDateObj] = useState<Date | undefined>(undefined);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filter state
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    origin: '',
    destination: '',
    agentId: '',
    staffId: '',
  });

  // Cancellation state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedItinerary, setSelectedItinerary] = useState<ConfirmedItinerary | null>(null);

  /*
    Direct document download state.

    Only one confirmed-itinerary document download is allowed
    at a time so repeated clicks cannot start duplicate PDF
    requests.
  */
const [
    documentDownloadKey,
    setDocumentDownloadKey,
  ] = useState<string | null>(null);

const voucherBusyRef = useRef(false);
  const bookingInvoiceBusyRef = useRef(false);
const hotelInvoiceBusyRef = useRef(false);

  /*
    Mirrors VoucherDetailsModal:
    T is visible only when an actual vehicle voucher exists.
  */
  const [
    transportVoucherAvailability,
    setTransportVoucherAvailability,
  ] = useState<Record<number, boolean>>({});

  const fetchItineraries = useCallback(async () => {
    setLoading(true);
    try {
      const start = (currentPage - 1) * pageSize;

      const response = await ItineraryService.getConfirmedItineraries({
        draw: currentPage,
        start,
        length: pageSize,
        start_date: filters.startDate,
        end_date: filters.endDate,
        source_location: filters.origin,
        destination_location: filters.destination,
        agent_id: filters.agentId ? Number(filters.agentId) : undefined,
        staff_id: filters.staffId ? Number(filters.staffId) : undefined,
        search: debouncedSearch || undefined,
      });

      const visibleData = isVehicleAgent
        ? response.data.filter((item: ConfirmedItinerary) => Number(item.itinerary_preference) === 2)
        : response.data;
      setItineraries(visibleData);
      setTotalRecords(response.recordsTotal);
      setFilteredRecords(response.recordsFiltered);
    } catch (error: unknown) {
      console.error('Failed to fetch confirmed itineraries', error);
      toast.error(error instanceof Error ? error.message : 'Failed to load confirmed itineraries');
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, filters, debouncedSearch, isVehicleAgent]);

  const fetchFilterData = async () => {
    if (isVehicleAgent) return;
    try {
      const [agentsData, locationsData] = await Promise.all([
        ItineraryService.getConfirmedAgents(),
        ItineraryService.getConfirmedLocations(),
      ]);

      setAgents(agentsData);
      setLocations(locationsData);
    } catch (error: unknown) {
      console.error('Failed to fetch filter data', error);
      toast.error('Failed to load filter options');
    }
  };

  useEffect(() => {
    fetchFilterData();
  }, [isVehicleAgent]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchItineraries(), 0);

    return () => window.clearTimeout(timer);
  }, [fetchItineraries]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    let cancelled = false;

    /*
      VoucherDetailsModal shows its blue
      "Download Transport Voucher" button when:

      shouldShowVehicles === true
      AND
      existingVehicleVoucherCount > 0

      Mirror that same rule here.
    */
    const rowsToCheck = itineraries.filter(
      (itinerary) => {
        const planId = Number(
          itinerary.itinerary_plan_ID || 0,
        );

        if (!planId) {
          return false;
        }

        const preference = Number(
          itinerary.itinerary_preference || 0,
        );

        /*
          Transportation Only already has the direct
          Download Transport Voucher action.

          We only need Voucher Details availability
          lookup for Hotel + Vehicle.
        */
        if (preference !== 3) {
          return false;
        }

        return (
          transportVoucherAvailability[
            planId
          ] === undefined
        );
      },
    );

    if (rowsToCheck.length === 0) {
      return () => {
        cancelled = true;
      };
    }

    const checkTransportVouchers =
      async () => {
        const results =
          await Promise.all(
            rowsToCheck.map(
              async (itinerary) => {
                const planId = Number(
                  itinerary.itinerary_plan_ID,
                );

                try {
                  const data =
                    (await ItineraryService
                      .getVoucherDetails(
                        planId,
                      )) as VoucherWorkspaceAvailability;

                  const hasTransportVoucher =
                    Number(
                      data?.summary
                        ?.existingVehicleVoucherCount ||
                        0,
                    ) > 0;

                  return [
                    planId,
                    hasTransportVoucher,
                  ] as const;
                } catch (error) {
                  console.warn(
                    "Unable to check Transport Voucher availability",
                    {
                      planId,
                      error,
                    },
                  );

                  /*
                    Fail closed:
                    never show T when availability
                    could not be confirmed.
                  */
                  return [
                    planId,
                    false,
                  ] as const;
                }
              },
            ),
          );

        if (cancelled) {
          return;
        }

        setTransportVoucherAvailability(
          (previous) => {
            const next = {
              ...previous,
            };

            for (
              const [
                planId,
                available,
              ] of results
            ) {
              next[planId] =
                available;
            }

            return next;
          },
        );
      };

    void checkTransportVouchers();

    return () => {
      cancelled = true;
    };
  }, [itineraries]);

  const handleFilterChange = (field: keyof typeof filters, value: string) => {
    setFilters((previous) => ({ ...previous, [field]: value }));
    setCurrentPage(1);
  };

  const handleSearch = () => {
    setCurrentPage(1); // Reset to first page
  };

  const handleClear = () => {
    setFilters({
      startDate: '',
      endDate: '',
      origin: '',
      destination: '',
      agentId: '',
      staffId: '',
    });
    setSearchTerm('');
    setDebouncedSearch('');
    setStartDateObj(undefined);
    setEndDateObj(undefined);
    setCurrentPage(1);
  };

  const canDownloadTransportVoucher = (
    itinerary: ConfirmedItinerary,
  ) => {
    const preference =
      Number(
        itinerary.itinerary_preference ||
          0,
      );

    return (
      preference === 2 ||
      preference === 3
    );

  };

  const ensurePluckCardAvailable = async (
    itinerary: ConfirmedItinerary,
    planId: number,
  ) => {
    const confirmedId = Number(
      itinerary.confirmed_itinerary_plan_ID || 0,
    );

    /*
      Confirmed itinerary has a dedicated Pluck Card
      read endpoint. Validate printable data before
      requesting the PDF.
    */
    if (confirmedId > 0) {
      try {
        await ItineraryService
          .getPluckCardDataByConfirmedId(
            confirmedId,
          );

        return true;
      } catch (confirmedError) {
        console.warn(
          "Confirmed Pluck Card data check failed; trying plan data",
          confirmedError,
        );
      }
    }

    try {
      await ItineraryService
        .getPluckCardData(
          planId,
        );

      return true;
    } catch (error) {
      console.error(
        "Pluck Card is not available for this itinerary",
        error,
      );

      return false;
    }
  };

  const handleDirectDocumentDownload = async (
    itinerary: ConfirmedItinerary,
    type: "pluck" | "transport",
  ) => {
    const planId = Number(
      itinerary.itinerary_plan_ID || 0,
    );

    if (!planId) {
      toast.error(
        "Itinerary plan is not available for download",
      );
      return;
    }

    if (
      type === "transport" &&
      !canDownloadTransportVoucher(
        itinerary,
      )
    ) {
      toast.error(
        "Transport Voucher is not available for this itinerary",
      );
      return;
    }

    if (documentDownloadKey) {
      return;
    }

    const downloadKey =
      `${type}:${planId}`;

    setDocumentDownloadKey(
      downloadKey,
    );

    try {
      /*
        P = Pluck Card
      */
      if (type === "pluck") {
        const available =
          await ensurePluckCardAvailable(
            itinerary,
            planId,
          );

        if (!available) {
          toast.error(
            "Pluck Card is not available for this itinerary yet",
          );
          return;
        }

        await ItineraryService
          .downloadPluckCardPdf(
            planId,
          );

        toast.success(
          "Pluck Card downloaded",
        );

        return;
      }

      /*
        T = Download Transport Voucher.

        Match the existing itinerary-details action:
        Transportation Only (preference 2) downloads
        the Transport Voucher directly.
      */
      await ItineraryService
        .downloadVehicleVoucherPdf(
          planId,
        );

      toast.success(
        "Transport Voucher downloaded",
      );
    } catch (error: unknown) {
      console.error(
        type === "pluck"
          ? "Pluck Card download failed"
          : "Transport Voucher download failed",
        error,
      );

      toast.error(
        type === "pluck"
          ? "Unable to download Pluck Card. Please try again."
          : "Unable to download Transport Voucher. Please try again.",
      );
    } finally {
      setDocumentDownloadKey(
        null,
      );
    }
  };

  const handleDviTransportVoucherDownload = async (
    itinerary: ConfirmedItinerary,
  ) => {
    const planId = Number(
      itinerary.itinerary_plan_ID || 0,
    );

    if (!planId) {
      toast.error(
        "Itinerary plan is not available for download",
      );
      return;
    }

    if (
      !canDownloadTransportVoucher(
        itinerary,
      )
    ) {
      toast.error(
        "Transport Voucher is not available for this itinerary",
      );
      return;
    }

    if (documentDownloadKey) {
      return;
    }

    setDocumentDownloadKey(
      `dvi-transport:${planId}`,
    );

    try {
      await ItineraryService.downloadAuthenticatedFile(
        `itineraries/${planId}/dvi-vehicle-voucher-pdf`,
        `dvi-transport-voucher-${planId}.pdf`,
      );

      toast.success(
        "DVI Transport Voucher downloaded",
      );
    } catch (error: unknown) {
      console.error(
        "DVI Transport Voucher download failed",
        error,
      );

      toast.error(
        "Unable to download DVI Transport Voucher. Please try again.",
      );
    } finally {
      setDocumentDownloadKey(null);
    }
  };

  const handleHotelInvoiceDownload = async (itinerary: ConfirmedItinerary) => {
    const confirmedId = Number(itinerary.confirmed_itinerary_plan_ID);
    if (!canViewHotelInvoice || !hasConfirmedHotelInvoice(itinerary) ||
        documentDownloadKey || hotelInvoiceBusyRef.current) return;
    hotelInvoiceBusyRef.current = true;
    setDocumentDownloadKey(`hotel-invoice:${confirmedId}`);
    try {
      await ItineraryService.downloadAuthenticatedFile(
        `itineraries/confirmed/${confirmedId}/hotel-profit-invoice.pdf`,
        `itinerary-invoice-${confirmedId}.pdf`,
      );
      toast.success('Invoice downloaded successfully');
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Unable to download invoice.');
    } finally {
      hotelInvoiceBusyRef.current = false;
      setDocumentDownloadKey(null);
    }
  };

const handleBookingInvoiceDownload = async (itinerary: ConfirmedItinerary) => {
    const id = Number(itinerary.confirmed_itinerary_plan_ID);
    if (!canViewBookingInvoice || documentDownloadKey || bookingInvoiceBusyRef.current) return;
    if (!Number.isSafeInteger(id) || id <= 0) { toast.error('Confirmed booking ID unavailable'); return; }
    bookingInvoiceBusyRef.current = true;
    setDocumentDownloadKey(`booking-invoice:${id}`);
    try {
      await ItineraryService.downloadAuthenticatedFile(`itineraries/confirmed/${id}/booking-invoices/ALL.pdf`, `booking-invoices-${id}.pdf`);
      toast.success('Booking invoice PDF downloaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to download booking invoice');
    } finally {
      bookingInvoiceBusyRef.current = false;
      setDocumentDownloadKey(null);
    }
  };

  const handleCombinedVoucher = async (
  itinerary: ConfirmedItinerary,
  branding: VoucherBrand,
) => {
  if (voucherBusyRef.current || isVendor) return;

  const planId = Number(itinerary.itinerary_plan_ID);
  const preference = Number(itinerary.itinerary_preference);

  if (!Number.isSafeInteger(planId) || planId <= 0) {
    toast.error("Invalid itinerary ID.");
    return;
  }
  if (![1, 2, 3].includes(preference)) {
    toast.error("Itinerary type is unavailable.");
    return;
  }

  voucherBusyRef.current = true;
  setDocumentDownloadKey(`combined:${planId}`);
  let objectUrl: string | undefined;

  try {
    objectUrl = await createCombinedVoucherPdf(planId, preference, branding);
    const quote = String(itinerary.booking_quote_id || planId)
      .replace(/[^a-zA-Z0-9_-]+/g, "-");
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `${branding}-voucher-${quote}.pdf`;
    document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
    }

    const downloadedUrl = objectUrl;
    window.setTimeout(() => URL.revokeObjectURL(downloadedUrl), 30000);
    objectUrl = undefined;
    toast.success("Voucher downloaded successfully.");
  } catch (error) {
    console.error("Combined voucher generation failed", error);
    toast.error(error instanceof Error ? error.message : "Unable to download voucher.");
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    voucherBusyRef.current = false;
    setDocumentDownloadKey(null);
  }
};

const formatDate = (dateString: string) => {
  if (!dateString) return 'N/A';

  const date = new Date(dateString);

  return date.toLocaleDateString(
    'en-IN',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    },
  );
};

const handleDownloadTable = async () => {
  try {
    setTableExporting(true);

const exportRows =
  await collectPagedRows<ConfirmedItinerary>(
    async (
      page: number,
      exportPageSize: number,
    ) => {
          const response =
            await ItineraryService
              .getConfirmedItineraries({
                draw: page,
                start:
                  (page - 1) *
                  exportPageSize,
                length:
                  exportPageSize,
                start_date:
                  filters.startDate,
                end_date:
                  filters.endDate,
                source_location:
                  filters.origin,
                destination_location:
                  filters.destination,
                agent_id:
                  filters.agentId
                    ? Number(
                        filters.agentId,
                      )
                    : undefined,
                staff_id:
                  filters.staffId
                    ? Number(
                        filters.staffId,
                      )
                    : undefined,
                search:
                  debouncedSearch ||
                  undefined,
              });

          return {
            rows:
              response.data ?? [],
            total: Number(
              response.recordsFiltered ??
                response.recordsTotal ??
                0,
            ),
          };
        },
      );

    await downloadTableExcel({
      fileName:
        `confirmed-itineraries-${
          new Date()
            .toISOString()
            .slice(0, 10)
        }.xlsx`,
      sheetName:
        'Confirmed Itineraries',
      rows: exportRows,
      columns: [
        {
          header: 'S.NO',
          value: (_row, index) =>
            index + 1,
          width: 8,
        },
        {
          header:
            'BOOKING/QUOTE ID',
          value: (row) =>
            row.booking_quote_id,
          width: 20,
        },
        {
          header: 'ARRIVAL',
          value: (row) =>
            row.arrival_location,
          width: 30,
        },
        {
          header: 'DEPARTURE',
          value: (row) =>
            row.departure_location,
          width: 30,
        },
        {
          header: 'NIGHTS',
          value: (row) =>
            row.nights,
          width: 10,
        },
        {
          header: 'DAYS',
          value: (row) =>
            row.days,
          width: 10,
        },
        {
          header: 'START DATE',
          value: (row) =>
            formatDate(
              row.arrival_date,
            ),
          width: 18,
        },
        {
          header: 'END DATE',
          value: (row) =>
            formatDate(
              row.departure_date,
            ),
          width: 18,
        },
        {
          header:
            'PRIMARY CUSTOMER',
          value: (row) =>
            row.primary_customer_name,
          width: 24,
        },
        {
          header:
            'PRIMARY CONTACT',
          value: (row) =>
            row.primary_contact_no,
          width: 18,
        },
        {
          header: 'CREATED ON',
          value: (row) =>
            formatDate(
              row.created_on,
            ),
          width: 18,
        },
      ],
    });

    toast.success(
      `Downloaded ${exportRows.length} confirmed itinerary records`,
    );
  } catch (error) {
    console.error(
      'Confirmed itinerary export failed',
      error,
    );

    toast.error(
      'Unable to download confirmed itinerary records',
    );
  } finally {
    setTableExporting(false);
  }
};

const totalPages =
  Math.ceil(
    filteredRecords /
      pageSize,
  );

  return (
    <div className="w-full max-w-full space-y-6 pb-8">
      {/* Header */}
      {/* DVI_TE_CONFIRMED_HIDE_HEADING_V1 */}
      {/* DVI_VENDOR_CONFIRMED_HIDE_PAGE_HEADER_V1 */}
      {!isVendor && !isTravelExpertUIAccount() && (
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-[#4a4260]">Confirmed Itineraries</h1>
      </div>
      )}

      {/* Filter Card */}
      <Card className="border-none shadow-sm">
        <CardContent className="pt-6">
          <h2 className="text-lg font-semibold text-[#4a4260] mb-4">FILTER</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div>
              <Label className="text-sm font-medium text-[#6c6c6c] mb-1 block">Start Date</Label>
              <SharedDatePicker
                label="Start Date"
                value={filters.startDate}
                placeholder="DD/MM/YYYY"
                triggerClassName="h-10 w-full"
                parseValue={parseDDMMYYYY}
                formatValue={formatToDDMMYYYY}
                onChange={(value) => {
                  setStartDateObj(parseDDMMYYYY(value));
                  setFilters((p) => ({ ...p, startDate: value, endDate: p.endDate && p.endDate < value ? "" : p.endDate }));
                  setCurrentPage(1);
                }}
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-[#6c6c6c] mb-1 block">End Date</Label>
              <SharedDatePicker
                label="End Date"
                value={filters.endDate}
                placeholder="DD/MM/YYYY"
                minDate={parseDDMMYYYY(filters.startDate)}
                defaultMonth={parseDDMMYYYY(filters.startDate)}
                triggerClassName="h-10 w-full"
                parseValue={parseDDMMYYYY}
                formatValue={formatToDDMMYYYY}
                onChange={(value) => {
                  setEndDateObj(parseDDMMYYYY(value));
                  setFilters((p) => ({ ...p, endDate: value }));
                  setCurrentPage(1);
                }}
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-[#6c6c6c] mb-1 block">Origin</Label>
              <Select
                value={filters.origin}
                onValueChange={(value) => handleFilterChange('origin', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose Location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((location) => (
                    <SelectItem key={location.value} value={location.value}>
                      {location.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-medium text-[#6c6c6c] mb-1 block">Destination</Label>
              <Select
                value={filters.destination}
                onValueChange={(value) => handleFilterChange('destination', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose Location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((location) => (
                    <SelectItem key={location.value} value={location.value}>
                      {location.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-medium text-[#6c6c6c] mb-1 block">Agent Name</Label>
              <Select
                value={filters.agentId}
                onValueChange={(value) => handleFilterChange('agentId', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Agent" />
                </SelectTrigger>
                <SelectContent>
                  {agents.map((agent) => (
                    <SelectItem key={agent.id} value={agent.id.toString()}>
                      {agent.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-medium text-[#6c6c6c] mb-1 block">Agent Staff</Label>
              <Select
                value={filters.staffId}
                onValueChange={(value) => handleFilterChange('staffId', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Staff" />
                </SelectTrigger>
                <SelectContent>
                  {agents
                    .filter((agent) => agent.staff_name)
                    .map((agent) => (
                      <SelectItem key={agent.id} value={agent.id.toString()}>
                        {agent.staff_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={handleSearch}
              className="bg-[#d546ab] hover:bg-[#c03d9f] text-white"
            >
              Search
            </Button>
            <Button
              onClick={handleClear}
              variant="outline"
              className="border-[#6c6c6c] text-[#6c6c6c] hover:bg-gray-50"
            >
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Data Table Card */}
      <Card className="border-none shadow-sm">
        <CardContent className="pt-6">
          <h2 className="text-lg font-semibold text-[#4a4260] mb-4">List of Confirmed Itineraries</h2>

          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-[#6c6c6c]">Show</span>
              <Select
                value={pageSize.toString()}
                onValueChange={(value) => {
                  setPageSize(Number(value));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-sm text-[#6c6c6c]">entries</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
  <span className="text-sm text-[#6c6c6c]">
    Search:
  </span>

  <Input
    type="text"
    className="w-48"
    placeholder="Search..."
    value={searchTerm}
    onChange={(event) =>
      setSearchTerm(
        event.target.value,
      )
    }
    aria-label="Search confirmed itineraries"
  />

 {(isAgent ||
  role === USER_ROLES.ADMIN) && (
  <TableDownloadButton
    onClick={handleDownloadTable}
    loading={tableExporting}
    disabled={
      filteredRecords === 0
    }
  />
)}
</div>
          </div>

          {loading ? (
            <div className="text-center py-8">
              <p className="text-sm text-[#6c6c6c]">Loading...</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                     <TableHead>S.NO</TableHead>
                      <TableHead>BOOKING/QUOTE ID</TableHead>
                      {!isVendor && <TableHead>ACTION</TableHead>}
                      {canViewHotelInvoice && <TableHead>PNL</TableHead>}
                      {canViewBookingInvoice && <TableHead>BOOKING INVOICE</TableHead>}
                      <TableHead>CREATED BY</TableHead>
                      <TableHead>CREATED ON</TableHead>
                      <TableHead>ARRIVAL</TableHead>
                      <TableHead>DEPARTURE</TableHead>
                      <TableHead>NIGHTS & DAYS</TableHead>
                      <TableHead>START DATE</TableHead>
                      <TableHead>END DATE</TableHead>
                      <TableHead>PRIMARY CUSTOMER</TableHead>
                      {/* DVI_VENDOR_STICKY_ACTION_V4 */}
                      {isVendor && <TableHead className="sticky right-0 z-10 min-w-[112px] bg-white text-right">ACTIONS</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itineraries.length === 0 ? (
                      <TableRow>
                        <TableCell
  colSpan={(canViewHotelInvoice ? 12 : 11) + (canViewBookingInvoice ? 1 : 0)}
  className="text-center py-8"
>
  <p className="text-sm text-[#6c6c6c]">
    No confirmed itineraries found
  </p>
</TableCell>
                      </TableRow>
                    ) : (
                      itineraries.map((itinerary, index) => (
                        <TableRow key={itinerary.itinerary_plan_ID}>
                          <TableCell>{(currentPage - 1) * pageSize + index + 1}</TableCell>
                          <TableCell className="font-medium text-[#d546ab]">
                            {isVendor && Number(itinerary.confirmed_itinerary_plan_ID || 0) > 0 ? (
                              <a
                                href={`/confirmed-itinerary/${itinerary.confirmed_itinerary_plan_ID}`}
                                target="_blank" rel="noopener noreferrer"
                                className="font-semibold underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
                                title="Open full confirmed itinerary in a new tab">
                                {itinerary.booking_quote_id}
                              </a>
                                                     ) : !isVendor ? (
                              <a
                                href={confirmedTicketPath(itinerary.booking_quote_id || String(itinerary.itinerary_plan_ID))}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold cursor-pointer underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
                                title="View Itinerary"
                              >
                                {itinerary.booking_quote_id}
                              </a>
                            ) : itinerary.booking_quote_id}

                            <div className="mt-1 leading-none">
                              <ItineraryTypeBadge
                                preference={
                                  itinerary.itinerary_preference
                                }
                              />
                            </div>
                          </TableCell>
{!isVendor && (
  <TableCell>
    <div className="flex items-center gap-1">

      {/* Branded voucher downloads */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={`${DOCUMENT_ACTION_CLASS} w-auto gap-1 px-1.5`}
            title="Download Voucher"
            aria-label={`Download voucher for ${itinerary.booking_quote_id}`}
            disabled={
              documentDownloadKey !== null ||
              ![1, 2, 3].includes(Number(itinerary.itinerary_preference))
            }
            onClick={(event) => event.stopPropagation()}
          >
            {documentDownloadKey === `combined:${itinerary.itinerary_plan_ID}` ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => void handleCombinedVoucher(itinerary, "agent")}>
            Download Agent Voucher
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void handleCombinedVoucher(itinerary, "dvi")}>
            Download DVI Voucher
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Cancel Itinerary */}
      {!isVehicleAgent && (
        <Button
          size="sm"
          variant="ghost"
          className="h-8 w-8 p-0"
          title="Cancel Itinerary"
          onClick={() => {
            setSelectedItinerary(itinerary);
            setCancelModalOpen(true);
          }}
        >
          <XCircle className="h-4 w-4 text-red-500" />
        </Button>
      )}

    </div>
  </TableCell>
)}
                          {canViewHotelInvoice && (
                            <TableCell>
                              {hasConfirmedHotelInvoice(itinerary) ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className={`${DOCUMENT_ACTION_CLASS} w-auto gap-1.5 px-2 whitespace-nowrap`}
                                  disabled={documentDownloadKey !== null}
                                  aria-label={`Download invoice for ${itinerary.booking_quote_id}`}
                                  onClick={() => void handleHotelInvoiceDownload(itinerary)}
                                >
                                  {documentDownloadKey === `hotel-invoice:${itinerary.confirmed_itinerary_plan_ID}` ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <FileText className="h-4 w-4" />
                                  )}
                                  PNL PDF
                                </Button>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          )}
                          {canViewBookingInvoice && (
                            <TableCell>
                              <Button type="button" size="sm" variant="outline" className={`${DOCUMENT_ACTION_CLASS} w-auto gap-1.5 px-2 whitespace-nowrap`} disabled={documentDownloadKey !== null} onClick={() => void handleBookingInvoiceDownload(itinerary)}>
                                {documentDownloadKey === `booking-invoice:${Number(itinerary.confirmed_itinerary_plan_ID)}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Invoice PDF
                              </Button>
                            </TableCell>
                          )}
                          <TableCell>{itinerary.agent_name}</TableCell>
                          <TableCell>{formatDate(itinerary.created_on)}</TableCell>
                          <TableCell>{itinerary.arrival_location || 'N/A'}</TableCell>
                          <TableCell>{itinerary.departure_location || 'N/A'}</TableCell>
                          <TableCell>
                            {itinerary.nights}N / {itinerary.days}D
                          </TableCell>
                          <TableCell>{formatDate(itinerary.arrival_date)}</TableCell>
                          <TableCell>{formatDate(itinerary.departure_date)}</TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{itinerary.primary_customer_name}</div>
                              <div className="text-sm text-[#6c6c6c]">{itinerary.primary_contact_no}</div>
                            </div>
                          </TableCell>
                          {isVendor && (
                            <TableCell className="sticky right-0 z-10 min-w-[112px] bg-white text-right">
                            <div className="flex flex-col items-end gap-2">
<Button type="button" size="sm" variant="outline"
                                className="whitespace-nowrap border-violet-200 font-semibold text-violet-700 hover:bg-violet-50"
                                aria-label={`Show Details for Vendor booking ${itinerary.booking_quote_id}`}
                                onClick={() => setVendorManageBooking(itinerary)}>Show Details</Button>
                              <VendorBookingStatusBadge planId={itinerary.itinerary_plan_ID} refreshVersion={vendorStatusRefresh[itinerary.itinerary_plan_ID] ?? 0} />
                            </div>
                          </TableCell>
                          )}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex justify-between items-center mt-4">
                <div className="text-sm text-[#6c6c6c]">
                  Showing {(currentPage - 1) * pageSize + 1} to{' '}
                  {Math.min(currentPage * pageSize, filteredRecords)} of {filteredRecords} entries
                  {filteredRecords !== totalRecords && ` (filtered from ${totalRecords} total entries)`}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>

                  <div className="flex gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }

                      return (
                        <Button
                          key={i}
                          size="sm"
                          variant={currentPage === pageNum ? 'default' : 'outline'}
                          className={
                            currentPage === pageNum
                              ? 'bg-[#d546ab] hover:bg-[#c03d9f] text-white'
                              : ''
                          }
                          onClick={() => setCurrentPage(pageNum)}
                        >
                          {pageNum}
                        </Button>
                      );
                    })}
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      {/* Cancellation Dialog */}
      {isVendor && <VendorConfirmedActions
        open={vendorManageBooking !== null}
        onOpenChange={(value) => { if (!value) setVendorManageBooking(null); }}
        planId={vendorManageBooking?.itinerary_plan_ID ?? null}
        confirmedPlanId={vendorManageBooking?.confirmed_itinerary_plan_ID ?? null}
        bookingId={vendorManageBooking?.booking_quote_id ?? ''}
        onStatusSaved={(savedPlanId) => setVendorStatusRefresh(current => ({ ...current, [savedPlanId]: (current[savedPlanId] ?? 0) + 1 }))}
      />}
      <CancelItineraryModal
        open={cancelModalOpen}
        onOpenChange={setCancelModalOpen}
        itineraryPlanId={selectedItinerary?.itinerary_plan_ID ?? null}
        onSuccess={fetchItineraries}
      />
    </div>
  );
};
