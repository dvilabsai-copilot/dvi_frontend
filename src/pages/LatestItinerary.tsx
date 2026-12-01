// REPLACE-WHOLE-FILE: src/pages/LatestItinerary.tsx
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Download,
  Edit,
} from "lucide-react";
import { toast } from "sonner";

import { SharedDatePicker } from "@/components/SharedDatePicker";
import { TableDownloadButton } from "@/components/TableDownloadButton";
import {
  collectPagedRows,
  downloadTableExcel,
} from "@/utils/tableExcel";

import { ItineraryService, type LatestItineraryListRow } from "@/services/itinerary";
import { getToken } from "@/lib/api";

import { USER_ROLES } from "@/constants/systemRoles";

// ------------------------------------------------------------------
// small local util (no date-fns)
// ------------------------------------------------------------------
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

function parseJwt(token: string) {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "=",
    );

    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------
// COMPONENT
// ------------------------------------------------------------------
export const LatestItinerary = () => {
  const token = getToken();
  const loggedInUser = token ? parseJwt(token) : null;

  const role = Number(loggedInUser?.roleID ?? loggedInUser?.role ?? 0);
  const staffId = Number(loggedInUser?.staffId ?? 0);

  const isAgent = role === 4;
  const isVehicleAgent = role === USER_ROLES.VEHICLE_AGENT;
  const isAccounts = role === 6;

  const isTravelExpert =
    (role === 3 || role === 8 || staffId > 0) &&
    !isAgent &&
    !isAccounts;

  const canDownloadExcel =
  role === 1 || // Admin
  isAgent ||
  isTravelExpert ||
  isAccounts;
  // table state
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);

  // ui state
  const [entriesPerPage, setEntriesPerPage] = useState("10");
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");

  // dropdown options (fetched from API)
  const [origins, setOrigins] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<string[]>([]);
  const [agents, setAgents] = useState<{ id: number; name: string; staff_name?: string }[]>([]);
  const [staffs, setStaffs] = useState<string[]>([]);

  // date objects for calendar
  const [startDateObj, setStartDateObj] = useState<Date | undefined>(
    undefined,
  );
  const [endDateObj, setEndDateObj] = useState<Date | undefined>(
    undefined,
  );

  // filters -> to be sent to API
  const [filters, setFilters] = useState({
    origin: "",
    destination: "",
    agentId: "",
    staffId: "",
    startDate: "",
    endDate: "",
  });

    // sort (UI only for now; backend always sorts by latest plan ID desc)
  const [sortConfig, setSortConfig] = useState<{
    field:
      | "sno"
      | "quoteId"
      | "arrival"
      | "departure"
      | "createdBy"
      | "startDate"
      | "endDate"
      | "createdOn";
    dir: "asc" | "desc";
  }>({
    field: "sno",
    dir: "asc",
  });

const [downloadInProgressId, setDownloadInProgressId] =
  useState<number | null>(null);

const [tableExporting, setTableExporting] =
  useState(false);
  // Fetch filter options on mount
  useEffect(() => {
    const fetchFilterData = async () => {
      if (isVehicleAgent) return;
      try {
        const [agentsData, locationsData] = await Promise.all([
          ItineraryService.getLatestAgents(),
          ItineraryService.getLatestLocations(),
        ]);

        setAgents(agentsData);
        
        // Extract unique locations for both origin and destination
        const locationValues = locationsData.map((loc: { value: string }) => loc.value);
        setOrigins(locationValues);
        setDestinations(locationValues);
        
        // Extract staff names
        const staffNames = agentsData
          .filter((agent: { staff_name?: string }) => agent.staff_name)
          .map((agent: { staff_name: string }) => agent.staff_name);
        setStaffs(staffNames);
      } catch (error) {
        console.error('Failed to fetch filter data', error);
      }
    };

    fetchFilterData();
  }, [isVehicleAgent]);

  // fetch whenever deps change
  useEffect(() => {
    const load = async () => {
      const pageSize = Number(entriesPerPage);

      const res: any = await ItineraryService.getLatest({
        page: currentPage,
        pageSize,
        search: searchQuery,
        startDate: filters.startDate || undefined,
        endDate: filters.endDate || undefined,
        sourceLocation: filters.origin || undefined,
        destinationLocation: filters.destination || undefined,
        agentId: filters.agentId ? Number(filters.agentId) : undefined,
        staffId: filters.staffId ? Number(filters.staffId) : undefined,
      });

      // API shape from service:
      // {
      //   draw,
      //   recordsTotal,
      //   recordsFiltered,
      //   data: [
      //     {
      //       counter,
      //       modify,
      //       itinerary_quote_ID,
      //       itinerary_booking_ID,
      //       arrival_location,
      //       departure_location,
      //       itinerary_preference,
      //       no_of_days_and_nights, // "N& D"
      //       no_of_person,          // HTML span
      //       trip_start_date_and_time,
      //       trip_end_date_and_time,
      //       total_adult,
      //       total_children,
      //       total_infants,
      //       username,
      //       createdon,
      //     }
      //   ]
      // }

      const totalRecords = res?.recordsFiltered ?? res?.recordsTotal ?? 0;
      setTotal(totalRecords);

      const getTypeLabel = (preference: number) => {
        switch (preference) {
          case 1:
            return "Hotel";
          case 2:
            return "Vehicle";
          case 3:
            return "Vehicle+Hotel";
          default:
            return "Unknown";
        }
      };

      const visibleRows = isVehicleAgent
        ? (res?.data ?? []).filter((r: any) => Number(r.itinerary_preference ?? 0) === 2)
        : (res?.data ?? []);

      const mapped =
        visibleRows.map((r: any) => {
   const quoteId =
  r.itinerary_quote_ID || r.itinerary_booking_ID || "";

const detailsQuoteId =
  r.latest_continuation_quote_ID || quoteId;

const displayQuoteId =
  r.continuation_root_quote_ID || quoteId;

          const preference = Number(r.itinerary_preference ?? 0) || 0;
          const typeLabel = getTypeLabel(preference);

          const ndStr = String(r.no_of_days_and_nights ?? "0&0");
          const [nightsStr] = ndStr.split("&");
          const nights = Number(nightsStr) || 0;

          const adults = Number(r.total_adult ?? 0) || 0;
          const children = Number(r.total_children ?? 0) || 0;
          const infants = Number(r.total_infants ?? 0) || 0;

      return {
  id: Number(r.modify ?? 0) || 0,
  quoteId,
  displayQuoteId,
  detailsQuoteId,
  arrival: r.arrival_location ?? "",
            departure: r.departure_location ?? "",
            createdBy: r.username ?? "",
            startDate: r.trip_start_date_and_time ?? "",
            endDate: r.trip_end_date_and_time ?? "",
            createdOn: r.createdon ?? "",
            type: typeLabel,
            nights,
            adults,
            children,
            infants,
          };
        }) ?? [];

      setRows(mapped);
    };

    load();
  }, [
    currentPage,
    entriesPerPage,
    searchQuery,
    sortConfig, // kept for future server-side sort if needed
    filters.origin,
    filters.destination,
    filters.agentId,
    filters.staffId,
    filters.startDate,
    filters.endDate,
    isVehicleAgent,
  ]);

  const totalPages =
    total === 0 ? 1 : Math.ceil(total / Number(entriesPerPage));

  const handleChangePage = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const MAX = 5;
    if (totalPages <= MAX + 1) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      for (let i = 1; i <= MAX; i++) pages.push(i);
      pages.push("...");
      pages.push(totalPages);
    }
    return pages;
  };

  const toggleSort = (
    field:
      | "sno"
      | "quoteId"
      | "arrival"
      | "departure"
      | "createdBy"
      | "startDate"
      | "endDate"
      | "createdOn",
  ) => {
    setSortConfig((prev) => {
      if (prev.field === field) {
        const nextDir = prev.dir === "asc" ? "desc" : "asc";
        return { field, dir: nextDir };
      }
      return { field, dir: "asc" };
    });
    // For now backend sort is fixed (latest first); this is just UI state.
    setCurrentPage(1);
  };

  const renderSortIcon = (field: typeof sortConfig.field) => {
    const active = sortConfig.field === field;
    const up = sortConfig.dir === "asc";
    return (
      <span
        className={`inline-block ml-1 text-[10px] ${
          active ? "text-[#d546ab]" : "text-[#c1b6d4]"
        }`}
      >
        {up ? "▲" : "▼"}
      </span>
    );
  };

  const startItem =
    total === 0 ? 0 : (currentPage - 1) * Number(entriesPerPage) + 1;
  const endItem = Math.min(currentPage * Number(entriesPerPage), total);

    const handleClearFilters = () => {
    setFilters({
      origin: "",
      destination: "",
      agentId: "",
      staffId: "",
      startDate: "",
      endDate: "",
    });
    setStartDateObj(undefined);
    setEndDateObj(undefined);
    setCurrentPage(1);
  };

    const handleDownloadExcel = async (itinerary: any) => {
    const planId = Number(
      itinerary?.id || 0,
    );

    if (!planId) {
      alert(
        "Unable to download Excel. Invalid itinerary ID.",
      );
      return;
    }

    try {
      setDownloadInProgressId(planId);

      await ItineraryService.downloadAuthenticatedFile(
        `itineraries/export/${planId}${role === 1 || isTravelExpert || isAccounts ? "?layout=option2" : ""}`,
        `ITINERARY-${
          itinerary?.quoteId || planId
        }.xlsx`,
      );
    } catch (error: any) {
      console.error(
        "Failed to download itinerary Excel",
        error,
      );

      alert(
        error?.message ||
          "Unable to download Excel. Please try again.",
      );
    } finally {
      setDownloadInProgressId(null);
    }
  };

  const handleDownloadTable = async () => {
    try {
      setTableExporting(true);

      const exportRows =
  await collectPagedRows<LatestItineraryListRow>(
    async (
      page: number,
      exportPageSize: number,
    ) => {
            const response: any =
              await ItineraryService.getLatest({
                page,
                pageSize: exportPageSize,
                search:
                  searchQuery || undefined,
                startDate:
                  filters.startDate ||
                  undefined,
                endDate:
                  filters.endDate ||
                  undefined,
                sourceLocation:
                  filters.origin ||
                  undefined,
                destinationLocation:
                  filters.destination ||
                  undefined,
                agentId:
                  filters.agentId
                    ? Number(
                        filters.agentId,
                      )
                    : undefined,
                staffId:
                  filters.staffId
                    ? Number(
                        filters.staffId,
                      )
                    : undefined,
              });

            return {
              rows:
                response?.data ?? [],
              total: Number(
                response?.recordsFiltered ??
                  response?.recordsTotal ??
                  0,
              ),
            };
          },
        );

      await downloadTableExcel({
        fileName:
          `latest-itineraries-${
            new Date()
              .toISOString()
              .slice(0, 10)
          }.xlsx`,
        sheetName:
          "Latest Itineraries",
        rows: exportRows,
        columns: [
          {
            header: "S.NO",
            value: (_row, index) =>
              index + 1,
            width: 8,
          },
          {
            header: "QUOTE ID",
            value: (row) =>
              row.itinerary_quote_ID ||
              row.itinerary_booking_ID ||
              "",
            width: 18,
          },
          {
            header: "SOURCE",
            value: (row) =>
              row.arrival_location ||
              "",
            width: 30,
          },
          {
            header: "DESTINATION",
            value: (row) =>
              row.departure_location ||
              "",
            width: 30,
          },
          {
            header: "CREATED BY",
            value: (row) =>
              row.username || "",
            width: 20,
          },
          {
            header: "START DATE",
            value: (row) =>
              row.trip_start_date_and_time ||
              "",
            width: 22,
          },
          {
            header: "END DATE",
            value: (row) =>
              row.trip_end_date_and_time ||
              "",
            width: 22,
          },
          {
            header: "CREATED ON",
            value: (row) =>
              row.createdon || "",
            width: 22,
          },
          {
            header: "ADULTS",
            value: (row) =>
              Number(
                row.total_adult || 0,
              ),
            width: 10,
          },
          {
            header: "CHILDREN",
            value: (row) =>
              Number(
                row.total_children || 0,
              ),
            width: 10,
          },
          {
            header: "INFANTS",
            value: (row) =>
              Number(
                row.total_infants || 0,
              ),
            width: 10,
          },
        ],
      });

      toast.success(
        `Downloaded ${exportRows.length} itinerary records`,
      );
    } catch (error) {
      console.error(
        "Failed to export latest itinerary table",
        error,
      );

      toast.error(
        "Unable to download itinerary records",
      );
    } finally {
      setTableExporting(false);
    }
  };

  return (
    <div className="w-full max-w-full space-y-6">
      {/* FILTER CARD */}
      <Card className="border-none shadow-none bg-white">
        <CardContent className="pt-6">
          <h2 className="text-base font-semibold mb-4 text-[#4a4260]">
            FILTER
          </h2>
          {/* 6 fields like PHP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {/* Start Date (calendar) */}
            <div className="space-y-2">
              <Label className="text-sm text-[#4a4260]">
                Start Date
              </Label>
              <SharedDatePicker
                label="Start Date"
                value={filters.startDate}
                placeholder="DD/MM/YYYY"
                triggerClassName="h-9 w-full"
                parseValue={parseDDMMYYYY}
                formatValue={formatToDDMMYYYY}
                onChange={(value) => {
                  setStartDateObj(parseDDMMYYYY(value));
                  setFilters((p) => ({ ...p, startDate: value, endDate: p.endDate && p.endDate < value ? "" : p.endDate }));
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* End Date (calendar) */}
            <div className="space-y-2">
              <Label className="text-sm text-[#4a4260]">
                End Date
              </Label>
              <SharedDatePicker
                label="End Date"
                value={filters.endDate}
                placeholder="DD/MM/YYYY"
                minDate={parseDDMMYYYY(filters.startDate)}
                defaultMonth={parseDDMMYYYY(filters.startDate)}
                triggerClassName="h-9 w-full"
                parseValue={parseDDMMYYYY}
                formatValue={formatToDDMMYYYY}
                onChange={(value) => {
                  setEndDateObj(parseDDMMYYYY(value));
                  setFilters((p) => ({ ...p, endDate: value }));
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Origin */}
            <div className="space-y-2">
              <Label className="text-sm text-[#4a4260]">Origin</Label>
              <Select
                value={filters.origin}
                onValueChange={(v) => {
                  setFilters((p) => ({ ...p, origin: v }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Choose Location" />
                </SelectTrigger>
                <SelectContent>
                  {origins.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Destination */}
            <div className="space-y-2">
              <Label className="text-sm text-[#4a4260]">
                Destination
              </Label>
              <Select
                value={filters.destination}
                onValueChange={(v) => {
                  setFilters((p) => ({ ...p, destination: v }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Choose Location" />
                </SelectTrigger>
                <SelectContent>
                  {destinations.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Agent Name */}
            <div className="space-y-2">
              <Label className="text-sm text-[#4a4260]">
                Agent Name
              </Label>
              <Select
                value={filters.agentId}
                onValueChange={(v) => {
                  setFilters((p) => ({ ...p, agentId: v }));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9">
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

            {/* Agent Staff + Clear */}
            <div className="space-y-2 flex flex-col gap-2">
              <div>
                <Label className="text-sm text-[#4a4260]">
                  Agent Staff
                </Label>
                <Select
                  value={filters.staffId}
                  onValueChange={(v) => {
                    setFilters((p) => ({ ...p, staffId: v }));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Choose the Agent Staff" />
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
              <Button
                onClick={handleClearFilters}
                className="bg-[#c6c6c6] hover:bg-[#b3b3b3] text-white h-8"
              >
                Clear
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* LIST CARD */}
      <Card className="border-none shadow-none bg-white">
        <CardContent className="pt-6 pb-4">
          {/* header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
            <h2 className="text-base md:text-lg font-semibold text-[#4a4260]">
              List of Itinerary{" "}
              <span className="text-[#828282] text-sm">
                (Total Itinerary Count : {total})
              </span>
            </h2>
            <Link to="/create-itinerary">
              <Button className="bg-gradient-to-r from-[#ae3bd0] to-[#f057b8] hover:from-[#9b31bd] hover:to-[#e048a7]">
                + Add Itinerary
              </Button>
            </Link>
          </div>

          {/* show entries + search */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-3">
            <div className="flex items-center gap-2 text-sm">
              <span>Show</span>
              <Select
                value={entriesPerPage}
                onValueChange={(v) => {
                  setEntriesPerPage(v);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="w-20 h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
              <span>entries</span>
            </div>

           <div className="flex flex-wrap items-center gap-2">
  <Label htmlFor="search" className="text-sm">
    Search:
  </Label>

  <Input
    id="search"
    value={searchQuery}
    onChange={(e) => {
      setSearchQuery(e.target.value);
      setCurrentPage(1);
    }}
    className="h-9 w-52"
  />

  {(isAgent ||
  role === USER_ROLES.ADMIN) && (
  <TableDownloadButton
    onClick={handleDownloadTable}
    loading={tableExporting}
    disabled={total === 0}
  />
)}
</div>
          </div>

          {/* table */}
          <div className="border rounded-md">
            <Table className="w-full">
              <TableHeader>
                <TableRow className="bg-[#fbf7ff]">
                  <TableHead
                    onClick={() => toggleSort("sno")}
                    className="w-16 text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    S.No {renderSortIcon("sno")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("quoteId")}
                    className="px-2 text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    Quote ID {renderSortIcon("quoteId")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("arrival")}
                    className="text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    Arrival {renderSortIcon("arrival")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("departure")}
                    className="text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    Departure {renderSortIcon("departure")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("createdBy")}
                    className="text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    Created By {renderSortIcon("createdBy")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("startDate")}
                    className="text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    Start Date {renderSortIcon("startDate")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("endDate")}
                    className="text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    End Date {renderSortIcon("endDate")}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("createdOn")}
                    className="text-xs font-medium text-[#4a4260] cursor-pointer select-none"
                  >
                    Created On {renderSortIcon("createdOn")}
                  </TableHead>
                  <TableHead className="text-xs font-medium text-[#4a4260]">
                    Nights &amp; Days
                  </TableHead>
                  <TableHead className="text-xs font-medium text-[#4a4260]">
                    No of Person
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((itinerary, idx) => (
                  <TableRow
                    key={itinerary.id ?? idx}
                    className="hover:bg-[#fdf6ff]"
                  >
                    <TableCell className="text-sm">
                      {(currentPage - 1) * Number(entriesPerPage) +
                        idx +
                        1}
                    </TableCell>
                    <TableCell className="px-2 py-2">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        {/* Type badge */}
                        <span
                          className={`inline-flex h-5 min-w-[18px] shrink-0 items-center justify-center rounded px-1 text-[10px] font-bold text-white ${
                            itinerary.type === "Hotel"
                              ? "bg-[#3b82f6]"
                              : itinerary.type === "Vehicle"
                                ? "bg-[#8b43d1]"
                                : "bg-[#d946ef]"
                          }`}
                        >
                          {itinerary.type === "Hotel"
                            ? "H"
                            : itinerary.type === "Vehicle"
                              ? "V"
                              : "B"}
                        </span>
                        {/* Quote ID */}
    <Link to={`/itinerary-details/${itinerary.detailsQuoteId}?dviFrom=latest`}>
  <span className="font-semibold text-[#3b2f55] hover:text-[#d546ab] cursor-pointer text-sm">
    {itinerary.displayQuoteId}
  </span>
</Link>
                        {/* Actions — always visible */}
                        <Link
                          to={`/create-itinerary?id=${itinerary.id}`}
                          title="Edit Itinerary"
                        >
                          <div className="h-6 w-6 rounded bg-[#4CAF50] flex items-center justify-center text-white hover:bg-[#45a049]">
                            <Edit className="h-3.5 w-3.5" />
                          </div>
                        </Link>
                       {canDownloadExcel && (
  <button
    title="Download Excel"
    onClick={() => handleDownloadExcel(itinerary)}
    disabled={downloadInProgressId === itinerary.id}
    className="h-6 w-6 rounded flex items-center justify-center text-[#555] hover:text-[#d546ab] hover:bg-[#f3e8ff] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
  >
    <Download className="h-3.5 w-3.5" />
  </button>
)}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm break-words whitespace-normal">
                      {itinerary.arrival}
                    </TableCell>
                    <TableCell className="text-sm break-words whitespace-normal">
                      {itinerary.departure}
                    </TableCell>
                    <TableCell className="text-sm">
                      {itinerary.createdBy}
                    </TableCell>
                    <TableCell className="text-sm">
                      {itinerary.startDate}
                    </TableCell>
                    <TableCell className="text-sm">
                      {itinerary.endDate}
                    </TableCell>
                    <TableCell className="text-sm">
                      {itinerary.createdOn}
                    </TableCell>
                    <TableCell className="text-sm">
                      {itinerary.nights}N / {itinerary.nights + 1}D
                    </TableCell>
                    <TableCell className="text-sm">
                      <div>Adult - {itinerary.adults}</div>
                      <div>Children - {itinerary.children}</div>
                      <div>Infants - {itinerary.infants}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* bottom */}
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mt-4">
            <p className="text-sm text-[#4a4260]">
              Showing{" "}
              <span className="font-semibold">{startItem}</span> to{" "}
              <span className="font-semibold">{endItem}</span> of{" "}
              <span className="font-semibold">{total}</span> entries
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  handleChangePage(currentPage - 1)
                }
                disabled={currentPage === 1}
                className="h-8 px-3"
              >
                Previous
              </Button>
              {getPageNumbers().map((p, i) =>
                typeof p === "number" ? (
                  <Button
                    key={i}
                    variant={
                      p === currentPage ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => handleChangePage(p)}
                    className={
                      p === currentPage
                        ? "bg-[#8b43d1] hover:bg-[#7c37c1] text-white h-8 px-3"
                        : "h-8 px-3"
                    }
                  >
                    {p}
                  </Button>
                ) : (
                  <span
                    key={i}
                    className="px-2 text-sm text-[#6c6c6c]"
                  >
                    ...
                  </span>
                ),
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  handleChangePage(currentPage + 1)
                }
                disabled={currentPage === totalPages}
                className="h-8 px-3"
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
