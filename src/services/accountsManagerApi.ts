import { api, API_BASE_URL, getToken } from "@/lib/api";

const ACCOUNTS_BASE_PATH = "/accounts-manager";
const AGENTS_BASE_PATH = "/agents";

export type AccountsStatus = "all" | "paid" | "due";
export type AccountsComponentType =
  | "all"
  | "hotel"
  | "vehicle"
  | "guide"
  | "hotspot"
  | "activity";

export interface AccountsFilters {
  quoteId?: string;
  agent?: string; // backend expects agent name substring
  status?: AccountsStatus;
  componentType?: AccountsComponentType;
  fromDate?: string; // "DD/MM/YYYY"
  toDate?: string; // "DD/MM/YYYY"
  search?: string;
}

export interface AccountsRow {
  id: number;
  headerId: number;
  quoteId: string;
  hotelName: string;
  amount: number;
  payout: number;
  payable: number;
  status: "paid" | "due";
  componentType: AccountsComponentType;
  agent: string;
  startDate: string; // "DD/MM/YYYY"
  endDate: string; // "DD/MM/YYYY"
  routeDate?: string;

vehicleId?: number;
vehicleTypeId?: number;
vendorId?: number;
vendorBranchId?: number;

vendorName?: string | null;
vendorBranchName?: string | null;
vehicleTypeName?: string | null;
vehicleName?: string | null;

headerTotalBilled?: number | string | null;
headerTotalReceived?: number | string | null;
headerTotalReceivable?: number | string | null;
headerTotalPayout?: number | string | null;

receivableFromAgentAmount?: number | string | null;
agentReceivable?: number | string | null;
receivableFromAgentName?: string | null;
  inhandAmount?: number | string | null;
  marginAmount?: number | string | null;
  taxAmount?: number | string | null;
  transactionDate?: string | null;
  date?: string | null;
  guestName?: string | null;
  guest?: string | null;
  roomCount?: number | string | null;
  arrivalStart?: string | null;
  arrivalStartDate?: string | null;
  destinationEnd?: string | null;
  destinationEndDate?: string | null;
}

export interface AccountsSummary {
  totalPayable: number;
  totalPaid: number;
  totalBalance: number;
  rowCount: number;
}

export interface QuoteOption {
  quoteId: string;
}

export interface AgentOption {
  id: number;
  name: string;
  agentPersonName?: string | null;
  companyName?: string | null;
  email?: string | null;
  mobile?: string | null;
  roleID?: number | null;
}

export interface PaymentModeOption {
  id: number;
  label: string;
}

export interface PayPayload {
  componentType: Exclude<AccountsComponentType, "all">;
  accountsItineraryDetailsId: number;
  componentDetailId: number;
  routeDate?: string;
  amount: number;
  modeOfPaymentId?: number;
  utrNumber?: string;
  processedBy?: string;
  paymentScreenshot?: File;
}

export interface PayPayload {
  componentType:
    Exclude<
      AccountsComponentType,
      "all"
    >;

  accountsItineraryDetailsId:
    number;

  componentDetailId:
    number;

  routeDate?: string;

  amount: number;

  modeOfPaymentId?: number;

  utrNumber?: string;

  processedBy?: string;

  paymentScreenshot?: File;
}


export interface BulkPayItemPayload {
  componentType:
    Exclude<
      AccountsComponentType,
      "all"
    >;

  accountsItineraryDetailsId:
    number;

  componentDetailId:
    number;

  routeDate?: string;

  amount: number;
}


export interface BulkPayPayload {
  payments:
    BulkPayItemPayload[];

  modeOfPaymentId?: number;

  utrNumber?: string;

  processedBy?: string;

  paymentScreenshot?: File;
}

export interface BulkPayItemPayload {
  componentType: Exclude<
    AccountsComponentType,
    "all"
  >;

  accountsItineraryDetailsId: number;
  componentDetailId: number;

  routeDate?: string;

  amount: number;
}

export interface BulkPayPayload {
  payments: BulkPayItemPayload[];

  modeOfPaymentId?: number;
  utrNumber?: string;
  processedBy?: string;

  paymentScreenshot?: File;
}

// Helpers
function buildQuery(params: Record<string, any>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (
      value !== undefined &&
      value !== null &&
      value !== "" &&
      !(Array.isArray(value) && value.length === 0)
    ) {
      searchParams.append(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

// 1) Main list
export async function fetchAccountsList(
  filters: AccountsFilters,
): Promise<AccountsRow[]> {
  const qs = buildQuery(filters);
  return api(`${ACCOUNTS_BASE_PATH}${qs}`, {
    method: "GET",
    auth: true,
    redirectOnForbidden: false,
  });
}

// 1.1) Export Excel
export async function exportAccountsManagerExcel(
  filters: AccountsFilters,
): Promise<void> {
  const qs = buildQuery(filters);
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}/accounts-export/manager/excel${qs}`, {
    method: "GET",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  const contentType = response.headers.get("content-type") || "";
  if (
    !response.ok ||
    !contentType.includes("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  ) {
    throw new Error("Failed to export excel");
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `accounts_manager_${new Date().getTime()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

// 2) Summary
// 2) Summary
export async function fetchAccountsSummary(
  filters: AccountsFilters,
): Promise<AccountsSummary> {
  const qs = buildQuery(filters);
  return api(`${ACCOUNTS_BASE_PATH}/summary${qs}`, {
    method: "GET",
    auth: true,
    redirectOnForbidden: false,
  });
}

// 2.1) Booking invoice data for Accounts Overview
export async function fetchAccountsInvoiceData(
  itineraryPlanId: number,
): Promise<any> {
  return api(`/itineraries/${itineraryPlanId}/invoice-data`, {
    method: "GET",
    auth: true,
    redirectOnForbidden: false,
  });
}

// 3) Quote autocomplete
export async function searchQuotes(
  phrase: string,
): Promise<QuoteOption[]> {
  const qs = phrase ? `?q=${encodeURIComponent(phrase)}` : "";
  return api(`${ACCOUNTS_BASE_PATH}/quotes${qs}`, {
    method: "GET",
    auth: true,
    redirectOnForbidden: false,
  });
}

// 4) Agent dropdown (uses full agent list so city/location label is available)
export async function fetchAgents(
  travelExpertId?: number,
): Promise<AgentOption[]> {
  const qs = buildQuery({
    page: 0,
    limit: 1000,
  });

  const response = await api(`${AGENTS_BASE_PATH}/full${qs}`, {
    method: "GET",
    auth: true,
  });

  const rows = Array.isArray(response)
    ? response
    : Array.isArray((response as any)?.data)
      ? (response as any).data
      : [];

  return rows
    .filter((agent: any) => {
      if (!travelExpertId) return true;
      return Number(agent.travel_expert_id || 0) === Number(travelExpertId);
    })
    .map((agent: any) => {
      const agentName = String(agent.agent_name || agent.name || "")
        .replace(/\s+/g, " ")
        .trim();

      const cityName = String(agent.city_label || agent.city || agent.location || "")
        .replace(/\s+/g, " ")
        .trim();

      const displayName =
        cityName && !agentName.toLowerCase().includes(cityName.toLowerCase())
          ? `${agentName} - ${cityName}`
          : agentName;
return {
  id: Number(agent.agent_ID || agent.id || agent.agent_id),
  name: displayName || "Agent",

  agentPersonName:
    String(agent.agent_person_name ?? "")
      .replace(/\s+/g, " ")
      .trim() || null,

  companyName:
    String(agent.company_name ?? "")
      .replace(/\s+/g, " ")
      .trim() || null,

  email:
    String(agent.agent_email_id || agent.email || "")
      .replace(/\s+/g, " ")
      .trim() || null,
  mobile:
    String(
      agent.agent_primary_mobile_number ||
        agent.mobile ||
        agent.phone ||
        "",
    )
      .replace(/\s+/g, " ")
      .trim() || null,

  roleID:
    Number(
      agent.roleID ??
        agent.role_id ??
        agent.user?.roleID ??
        0,
    ) || null,
};
    })
    .filter((agent) => Number.isFinite(agent.id) && agent.id > 0);
}

// 5) Payment modes
export async function fetchPaymentModes(): Promise<PaymentModeOption[]> {
  return api(`${ACCOUNTS_BASE_PATH}/payment-modes`, {
    method: "GET",
    auth: true,
  });
}

// 6) Pay Now
export async function postPayment(payload: PayPayload): Promise<void> {
  const hasFile = payload.paymentScreenshot instanceof File;

  if (hasFile) {
    const formData = new FormData();
    formData.append("componentType", payload.componentType);
    formData.append(
      "accountsItineraryDetailsId",
      String(payload.accountsItineraryDetailsId),
    );
    formData.append("componentDetailId", String(payload.componentDetailId));
    formData.append("amount", String(payload.amount));
    if (payload.routeDate) formData.append("routeDate", payload.routeDate);
    if (payload.modeOfPaymentId != null) {
      formData.append("modeOfPaymentId", String(payload.modeOfPaymentId));
    }
    if (payload.utrNumber) formData.append("utrNumber", payload.utrNumber);
    if (payload.processedBy) formData.append("processedBy", payload.processedBy);
    if (payload.paymentScreenshot) {
      formData.append("paymentScreenshot", payload.paymentScreenshot);
    }

    await api(`${ACCOUNTS_BASE_PATH}/pay`, {
      method: "POST",
      auth: true,
      body: formData,
    });
    return;
  }

  await api(`${ACCOUNTS_BASE_PATH}/pay`, {
    method: "POST",
    auth: true,
    body: payload,
  });
}


export async function postBulkPayment(
  payload: BulkPayPayload,
): Promise<void> {
  const hasFile =
    payload.paymentScreenshot instanceof File;

  if (hasFile) {
    const formData =
      new FormData();

    formData.append(
      "payments",
      JSON.stringify(
        payload.payments,
      ),
    );

    if (
      payload.modeOfPaymentId != null
    ) {
      formData.append(
        "modeOfPaymentId",
        String(
          payload.modeOfPaymentId,
        ),
      );
    }

    if (payload.utrNumber) {
      formData.append(
        "utrNumber",
        payload.utrNumber,
      );
    }

    if (payload.processedBy) {
      formData.append(
        "processedBy",
        payload.processedBy,
      );
    }

    if (
      payload.paymentScreenshot
    ) {
      formData.append(
        "paymentScreenshot",
        payload.paymentScreenshot,
      );
    }

    await api(
      `${ACCOUNTS_BASE_PATH}/pay-bulk`,
      {
        method: "POST",
        auth: true,
        body: formData,
      },
    );

    return;
  }

  await api(
    `${ACCOUNTS_BASE_PATH}/pay-bulk`,
    {
      method: "POST",
      auth: true,

      body: {
        payments:
          payload.payments,

        modeOfPaymentId:
          payload.modeOfPaymentId,

        utrNumber:
          payload.utrNumber,

        processedBy:
          payload.processedBy,
      },
    },
  );
}