// FILE: src/pages/agent/AgentListPage.tsx

import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Pencil, Download, Copy as CopyIcon, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { AgentAPI } from "@/services/agentService";
import type { AgentListRow } from "@/types/agent";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
import { LoginAsUserButton } from "@/components/auth/LoginAsUserButton";

import {
  getAuthenticatedRole,
} from "@/lib/itinerary-cost-visibility";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Show '--' for empty/blank values in table cells */
const show = (
  v?: string | null,
) => {
  const s =
    (v ?? "")
      .toString()
      .trim();

  return s.length
    ? s
    : "--";
};

/*
 * Roles available from:
 *
 * Admin → Agent → Change Role
 *
 * Admin is intentionally excluded.
 * Agent itself is excluded because the
 * account is already an Agent.
 */
const AGENT_ROLE_OPTIONS = [
  {
    id: 2,
    label: "Vendor",
  },
  {
    id: 3,
    label: "Staff",
  },
  {
    id: 4,
    label: "Agent",
  },
  {
    id: 5,
    label: "Guide",
  },
  {
    id: 6,
    label: "Accounts",
  },
  {
    id: 8,
    label: "Travel Expert",
  },
  {
    id: 9,
    label: "Vehicle Agent",
  },
  {
    id: 10,
    label: "Hotel Admin",
  },
] as const;


const getRoleLabel = (
  roleId: number,
) =>
  AGENT_ROLE_OPTIONS.find(
    (role) =>
      role.id === roleId,
  )?.label ??
  `Role ${roleId}`;

export default function AgentListPage() {
  const navigate =
  useNavigate();

/*
 * Convert option is shown only to Admin.
 */
const isAdmin =
  getAuthenticatedRole() ===
  1;

const showWallet = getAuthenticatedRoleId() === USER_ROLES.ADMIN && !isImpersonationBrowserSession();
const [rows, setRows] =
  useState<AgentListRow[]>([]);

const [filtered, setFiltered] =
  useState<AgentListRow[]>([]);

/*
 * Agent currently selected for
 * conversion confirmation.
 */
const [
  convertCandidate,
  setConvertCandidate,
] =
  useState<AgentListRow | null>(
    null,
  );

/*
 * Role selected by Admin in the
 * Change Role popup.
 */
const [
  selectedRoleId,
  setSelectedRoleId,
] =
  useState<string>("");

/*
 * Protects against repeated
 * Change Role clicks.
 */
const [
  convertingId,
  setConvertingId,
] =
  useState<number | null>(
    null,
  );

const [search, setSearch] =
  useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);

  // export/copy button states
  const [copying, setCopying] = useState(false);
  const [downloadingCSV, setDownloadingCSV] = useState(false);
  const [downloadingXLS, setDownloadingXLS] = useState(false);

  // account-login state (id -> boolean) and updating flag
  const [loginEnabled, setLoginEnabled] = useState<Partial<Record<number, boolean>>>({});
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);

      // 1) Get table rows (uses AgentAPI.list which prefers /agents/full)
      const data = await (showWallet ? AgentAPI.listWithWallet() : AgentAPI.list());
      setRows(data);
      setFiltered(data);

      const map: Partial<Record<number, boolean>> = {};
      for (const row of data) {
        if (typeof row.loginEnabled === "boolean") map[row.id] = row.loginEnabled;
      }
      setLoginEnabled(map);
    } catch (err: any) {
      if (showWallet) {
        setRows(previous => previous.map(row => ({ ...row, walletBalance: null })));
        setFiltered(previous => previous.map(row => ({ ...row, walletBalance: null })));
      }
      toast.error(err?.message || "Failed to load agents");
    } finally {
      setLoading(false);
    }
  }, [showWallet]);

  useEffect(() => {
    void load();
  }, [load]);

  // in-memory search
  useEffect(() => {
    const q = search.toLowerCase().trim();
    if (!q) {
      setFiltered(rows);
      setCurrentPage(1);
      return;
    }
    setFiltered(
      rows.filter((r) => {
        const hay = [
          r.name,
          r.email,
          r.city,
          r.state,
          r.nationality,
          r.mobileNumber,
          r.travelExpert,
          r.subscriptionType,
          (loginEnabled[r.id] === true ? "login enabled on true yes" : loginEnabled[r.id] === false ? "login disabled off false no" : "login status unavailable"),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      }),
    );
    setCurrentPage(1);
  }, [search, rows, loginEnabled]);

  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

  // export & copy helpers
  const columns = [
    "S.NO",
    "ACTION",
    "AGENT NAME",
    "AGENT EMAIL",
    "MOBILE NUMBER",
    "TRAVEL EXPERT",
    "CITY",
    "STATE",
    "NATIONALITY",
    "SUBSCRIPTION TITLE",
    "ACCOUNT LOGIN",
  ] as const;

  const buildFlatRows = (src: AgentListRow[]) =>
    src.map((r, idx) => [
      String(idx + 1),
      "", // action column is UI-only
      show(r.name),
      show(r.email),
      show(r.mobileNumber),
      show(r.travelExpert),
      show(r.city),
      show(r.state),
      show(r.nationality),
      show(r.subscriptionType),
      loginEnabled[r.id] === true ? "ON" : loginEnabled[r.id] === false ? "OFF" : "UNKNOWN",
    ]);

  const toCSV = (data: string[][]) => {
    const escapeCell = (v: string) => {
      const s = (v ?? "").replace(/\r?\n/g, " ").replace(/"/g, '""');
      return /[",\n]/.test(s) ? `"${s}"` : s;
    };
    const header = columns.map((c) => escapeCell(String(c))).join(",");
    const body = data.map((row) => row.map(escapeCell).join(",")).join("\n");
    return [header, body].join("\n");
  };

  const downloadBlob = (content: string, filename: string, mime = "text/csv;charset=utf-8;") => {
    const blob = new Blob([content], { type: mime });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    URL.revokeObjectURL(link.href);
    document.body.removeChild(link);
  };

  const handleCopy = async () => {
    try {
      setCopying(true);
      const flat = buildFlatRows(filtered);
      const tsv = [columns.join("\t"), ...flat.map((r) => r.join("\t"))].join("\n");
      await navigator.clipboard.writeText(tsv);
      toast.success("Copied to clipboard");
    } catch (e: any) {
      toast.error(e?.message || "Copy failed");
    } finally {
      setCopying(false);
    }
  };

  const handleDownloadCSV = async () => {
    try {
      setDownloadingCSV(true);
      const flat = buildFlatRows(filtered);
      const csv = toCSV(flat);
      downloadBlob(csv, "agents.csv");
      toast.success("CSV downloaded");
    } catch (e: any) {
      toast.error(e?.message || "CSV export failed");
    } finally {
      setDownloadingCSV(false);
    }
  };

  // Simple .xls (HTML table)
  const handleDownloadExcel = async () => {
    try {
      setDownloadingXLS(true);
      const flat = buildFlatRows(filtered);
      const tableRows = flat
        .map((row) => `<tr>${row.map((c) => `<td>${String(c ?? "").replace(/&/g, "&amp;")}</td>`).join("")}</tr>`)
        .join("");
      const html =
        `<table><thead><tr>${columns.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${tableRows}</tbody></table>`;
      downloadBlob(html, "agents.xls", "application/vnd.ms-excel");
      toast.success("Excel downloaded");
    } catch (e: any) {
      toast.error(e?.message || "Excel export failed");
    } finally {
      setDownloadingXLS(false);
    }
  };

  // Show ON/OFF only after the server confirms the persisted result.
  const toggleLogin = async (agentId: number) => {
    const current = loginEnabled[agentId];
    if (!isAdmin || updatingId !== null || typeof current !== "boolean") return;
    const next = !current;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    setUpdatingId(agentId);
    try {
      const response = await api(`/agents/${agentId}/login`, {
        method: "PUT", body: { enable: next }, signal: controller.signal,
      });
      if (response?.agent_ID !== agentId || response?.login_enabled !== next) {
        throw new Error("Unable to verify the saved login status.");
      }
      setLoginEnabled(m => ({ ...m, [agentId]: response.login_enabled }));
      toast.success(`Account login ${next ? "enabled" : "disabled"}`);
    } catch (e: any) {
      // A failed/timed-out response may still have committed on the server.
      // Do not display the previous state as if it were confirmed.
      setLoginEnabled(m => ({ ...m, [agentId]: undefined }));
      toast.error(controller.signal.aborted ? "Request timed out. Refresh to verify login status." : e?.message || "Unable to verify login status.");
    } finally {
      window.clearTimeout(timeout);
      setUpdatingId(null);
    }
  };
const handleChangeRole =
  async () => {
    if (
      !convertCandidate ||
      convertingId !== null
    ) {
      return;
    }

    const targetRoleId =
      Number(
        selectedRoleId,
      );

    const validRole =
      AGENT_ROLE_OPTIONS.some(
        (role) =>
          role.id ===
          targetRoleId,
      );

    if (!validRole) {
      toast.error(
        "Please select a role.",
      );

      return;
    }

    try {
      setConvertingId(
        convertCandidate.id,
      );

      const response =
        (await AgentAPI.changeRole(
          convertCandidate.id,
          targetRoleId,
        )) as {
          message?: string;
          roleID?: number;
          roleName?: string;
          requiresReLogin?: boolean;
        };

      const roleName =
        response?.roleName ||
        getRoleLabel(
          targetRoleId,
        );

      toast.success(
        response?.message ||
          `Agent successfully changed to ${roleName}. The user must log out and log in again to activate the new role.`,
      );

      /*
       * Update local table data so
       * Change Role disappears immediately.
       *
       * The Agent business/history row itself
       * remains in dvi_agent.
       */
      setRows(
        (current) =>
          current.map(
            (row) =>
              row.id ===
              convertCandidate.id
                ? {
                    ...row,

                    roleId:
                      targetRoleId,
                  }
                : row,
          ),
      );

      setFiltered(
        (current) =>
          current.map(
            (row) =>
              row.id ===
              convertCandidate.id
                ? {
                    ...row,

                    roleId:
                      targetRoleId,
                  }
                : row,
          ),
      );

      setConvertCandidate(
        null,
      );

      setSelectedRoleId(
        "",
      );
    } catch (error: any) {
      toast.error(
        error?.message ||
          "Unable to change Agent role",
      );
    } finally {
      setConvertingId(
        null,
      );
    }
  };

// render
return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-primary">Agent</h1>
        <div className="text-sm text-muted-foreground">Dashboard &gt; Agent</div>
      </div>

      <div className="bg-white rounded-lg border shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">List of Agent</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="border-primary text-primary">
              <Download className="mr-2 h-4 w-4" /> Download Voucher
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm">Show</span>
            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
              <SelectTrigger className="w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-sm">entries</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm">Search:</span>
            <Input className="w-48" value={search} onChange={(e) => setSearch(e.target.value)} />
            <button
              disabled={copying}
              onClick={handleCopy}
              className="inline-flex items-center rounded-md px-3 py-1.5 text-sm border border-violet-300 text-violet-700 hover:bg-violet-50 disabled:opacity-60"
              title="Copy visible data as TSV"
            >
              <CopyIcon className="mr-1.5 h-4 w-4" />
              {copying ? "Copying…" : "Copy"}
            </button>
            <button
              disabled={downloadingXLS}
              onClick={handleDownloadExcel}
              className="inline-flex items-center rounded-md px-3 py-1.5 text-sm border border-emerald-400 text-emerald-600 hover:bg-emerald-50 disabled:opacity-60"
              title="Download Excel (.xls)"
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              {downloadingXLS ? "Preparing…" : "Excel"}
            </button>
            <button
              disabled={downloadingCSV}
              onClick={handleDownloadCSV}
              className="inline-flex items-center rounded-md px-3 py-1.5 text-sm border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-60"
              title="Download CSV"
            >
              <FileText className="mr-1.5 h-4 w-4" />
              {downloadingCSV ? "Preparing…" : "CSV"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>S.NO</TableHead>
                <TableHead>ACTION</TableHead>
                <TableHead>AGENT NAME</TableHead>
                <TableHead>AGENT EMAIL</TableHead>
                <TableHead>MOBILE NUMBER</TableHead>
                <TableHead>TRAVEL EXPERT</TableHead>
                <TableHead>CITY</TableHead>
                <TableHead>STATE</TableHead>
                <TableHead>NATIONALITY</TableHead>
                <TableHead>SUBSCRIPTION TITLE</TableHead>
                {showWallet && <TableHead className="text-right whitespace-nowrap">Wallet Bal.</TableHead>}
                <TableHead>ACCOUNT LOGIN</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={showWallet ? 12 : 11}>Loading…</TableCell>
                </TableRow>
              ) : paginated.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showWallet ? 12 : 11}>No agents found</TableCell>
                </TableRow>
              ) : (
                paginated.map((r, idx) => {
                  const isOn = loginEnabled[r.id] === true;
                  const statusKnown = typeof loginEnabled[r.id] === "boolean";
                  const disabled = !isAdmin || !statusKnown || updatingId !== null || convertingId !== null;
                  return (
                    <TableRow key={r.id}>
                      <TableCell>{(currentPage - 1) * pageSize + idx + 1}</TableCell>
<TableCell>
  <div className="flex items-center gap-1">
    <Button
      size="sm"
      variant="ghost"
      className="h-8 w-8 p-0"
      onClick={() =>
        navigate(
          `/agent/${r.id}/preview`,
        )
      }
      title="Preview"
    >
      <Eye className="h-4 w-4 text-gray-500" />
    </Button>

    <Button
      size="sm"
      variant="ghost"
      className="h-8 w-8 p-0"
      onClick={() =>
        navigate(
          `/agent/${r.id}/edit`,
        )
      }
      title="Edit"
    >
      <Pencil className="h-4 w-4 text-gray-500" />
    </Button>

    <LoginAsUserButton entityType="agent" entityId={r.id} displayName={r.name} roleLabel="Agent" />

{isAdmin && (
  <Button
    size="sm"
    variant="outline"
    className="ml-1 whitespace-nowrap"
    disabled={
      convertingId ===
      r.id
    }
    onClick={() => {
      /*
       * Always begin with no
       * pre-selected role.
       */
      setSelectedRoleId(
        "",
      );

      setConvertCandidate(
        r,
      );
    }}
  >
    Change Role
  </Button>
)}
  </div>
</TableCell>
                      <TableCell className="font-medium">{show(r.name)}</TableCell>
                      <TableCell>{show(r.email)}</TableCell>
                      <TableCell>{show(r.mobileNumber)}</TableCell>
                      <TableCell>{show(r.travelExpert)}</TableCell>
                      <TableCell>{show(r.city)}</TableCell>
                      <TableCell>{show(r.state)}</TableCell>
                      <TableCell>{show(r.nationality)}</TableCell>
                      <TableCell>{show(r.subscriptionType)}</TableCell>

                      {showWallet && (
                        <TableCell className="text-right whitespace-nowrap font-semibold tabular-nums" data-agent-wallet-id={r.id}>
                          {typeof r.walletBalance === "number" && Number.isFinite(r.walletBalance)
                            ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(r.walletBalance)
                            : "—"}
                        </TableCell>
                      )}

                      {/* Toggle */}
                      <TableCell>
                        {!statusKnown ? (
                          <button type="button" className="text-xs text-muted-foreground underline" disabled={updatingId !== null} onClick={() => void load()}>
                            Status unavailable — refresh
                          </button>
                        ) : (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleLogin(r.id)}
                          title={isOn ? "Click to disable login" : "Click to enable login"}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                            isOn ? "bg-violet-500" : "bg-gray-300"
                          } ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                          aria-pressed={isOn}
                          aria-label="Toggle account login"
                          aria-busy={updatingId === r.id}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                              isOn ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                        )}
                        {updatingId === r.id && <span className="ml-2 text-xs text-muted-foreground">Saving…</span>}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between">
          <div className="text-sm text-muted-foreground">
            {filtered.length > 0
              ? `Showing ${(currentPage - 1) * pageSize + 1} to ${Math.min(
                  currentPage * pageSize,
                  filtered.length,
                )} of ${filtered.length} entries`
              : "No entries"}
          </div>
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
            >
              Previous
            </Button>
            {[1, 2, 3, 4, 5]
              .filter((p) => p <= totalPages)
              .map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={currentPage === p ? "default" : "outline"}
                  className={currentPage === p ? "bg-violet-500" : ""}
                  onClick={() => setCurrentPage(p)}
                >
                  {p}
                </Button>
              ))}
            {totalPages > 5 && <span className="px-2">…</span>}
            {totalPages > 5 && (
              <Button size="sm" variant="outline" onClick={() => setCurrentPage(totalPages)}>
                {totalPages}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
               </div>
      </div>

      <AlertDialog
        open={Boolean(
          convertCandidate,
        )}
        onOpenChange={(
          open,
        ) => {
          /*
           * Do not allow the dialog to
           * disappear while the request
           * is still running.
           */
          if (
            !open &&
            convertingId ===
              null
          ) {
            setConvertCandidate(
              null,
            );

            setSelectedRoleId(
              "",
            );
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Change Agent Role
            </AlertDialogTitle>

            <AlertDialogDescription>
              Select the new role for
              this Agent account.
              Existing login
              credentials and Agent
              history will be
              preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {convertCandidate && (
            <div className="space-y-4">
              <div className="rounded-md border p-4 text-sm space-y-2">
                <div>
                  <span className="font-medium">
                    Agent:
                  </span>{" "}
                  {show(
                    convertCandidate.name,
                  )}
                </div>

                <div>
                  <span className="font-medium">
                    Email:
                  </span>{" "}
                  {show(
                    convertCandidate.email,
                  )}
                </div>

                <div>
                  <span className="font-medium">
                    Mobile:
                  </span>{" "}
                  {show(
                    convertCandidate.mobileNumber,
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">
                  New Role
                </label>

                <Select
                  value={
                    selectedRoleId
                  }
                  onValueChange={
                    setSelectedRoleId
                  }
                  disabled={
                    convertingId !==
                    null
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>

                 <SelectContent>
  {AGENT_ROLE_OPTIONS
    .filter(
      (role) =>
        role.id !==
        Number(
          convertCandidate?.roleId,
        ),
    )
    .map(
      (role) => (
        <SelectItem
          key={
            role.id
          }
          value={String(
            role.id,
          )}
        >
          {
            role.label
          }
        </SelectItem>
      ),
    )}
</SelectContent>
                </Select>
              </div>

             {selectedRoleId && (
  <div className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
    The account will
    change from{" "}
    <span className="font-medium text-foreground">
      {getRoleLabel(
        Number(
          convertCandidate?.roleId ??
            4,
        ),
      )}
    </span>{" "}
    to{" "}
    <span className="font-medium text-foreground">
      {getRoleLabel(
        Number(
          selectedRoleId,
        ),
      )}
    </span>
    .
  </div>
)}

              <p className="text-sm text-muted-foreground">
                The same email,
                password and User ID
                will be preserved.
                The user must log out
                and log in again after
                the role change.
              </p>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={
                convertingId !==
                null
              }
            >
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              disabled={
                convertingId !==
                  null ||
                !selectedRoleId
              }
              onClick={(
                event,
              ) => {
                /*
                 * Prevent AlertDialog from
                 * closing automatically
                 * while the async request
                 * is running.
                 */
                event.preventDefault();

                void handleChangeRole();
              }}
            >
              {convertingId !==
              null
                ? "Changing..."
                : "Change Role"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
