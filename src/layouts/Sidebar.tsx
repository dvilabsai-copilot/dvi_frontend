// DVI_VENDOR_OWN_CHART_NAV_V4
import { CalendarDays } from 'lucide-react';
import { useRef,
  useState,
  useEffect,
  type FormEvent,
} from "react";
import {
  NavLink,
  useNavigate,
} from "react-router-dom";
import { Search, X,
  Home,
  FileText,
  CheckCircle,
  TicketCheck,
  Wallet,
  Clock,
  Users,
  ChevronRight,
  History,
  Settings,
  User,
  KeyRound,
  LogOut,
  ExternalLink,
  MapPin,
  Gauge,

  Car,
  LucideIcon,
  UserRound,
  BusFront,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { walletService } from "@/api/walletService";
import {
  api,
  API_BASE_URL,
  clearToken,
} from "@/lib/api";
import {
  filterMenuItemsForStaff,
  getAuthenticatedRoleId,
  getAuthenticatedUser,
} from "@/services/accessControl";
import {
  LEGACY_B2B_URL,
  LEGACY_SSO_ENABLED,
  openLegacyB2B,
} from "@/services/legacySso";
import { USER_ROLES } from "@/constants/systemRoles";
import { getAgentDisplayName, unpackAgentProfile } from "@/services/agentDisplayIdentity";
import { useOperationName } from "@/hooks/useOperationName";
import "./agent-sidebar-reference-v2.css";

// Helper functions
function getAgentId() {
  const user = getAuthenticatedUser();

  return Number(user?.agentId || 0) || 0;
}

function formatCurrency(amount: number) {
  return `₹ ${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const DVI_LOGO =
  "/assets/img/DVi-Logo1-2048x1860.png";

function resolveAgentLogo(
  siteLogo?: string | null,
) {
  const logo = String(
    siteLogo ?? "",
  ).trim();

  if (!logo) {
    return null;
  }

  if (
    /^https?:\/\//i.test(logo) ||
    logo.startsWith("//") ||
    logo.startsWith("data:") ||
    logo.startsWith("blob:")
  ) {
    return logo;
  }

  const apiBase = String(
    API_BASE_URL || "",
  ).replace(/\/+$/, "");

  const fileBase =
    apiBase.replace(
      /\/api\/v1$/i,
      "",
    );

  if (
    logo.startsWith(
      "/uploads/",
    )
  ) {
    return `${fileBase}${logo}`;
  }

  if (
    logo.startsWith(
      "uploads/",
    )
  ) {
    return `${fileBase}/${logo}`;
  }

  if (logo.startsWith("/")) {
    return logo;
  }

  return `${fileBase}/uploads/agent_gallery/${encodeURIComponent(
    logo,
  )}`;
}

// Menu types
type MenuChild = {
  id: string;
  title: string;
  path: string;
};

type AgentBrandingProfile = {
  config?: {
    siteLogo?: string | null;
    invoiceLogo?: string | null;
    companyName?: string | null;
  };
};

// DVI_AGENT_SIDEBAR_NAV_CACHE_PR1055: prevent Agent identity and wallet flashes
// when the route-specific MainLayout remounts. Cache is scoped to the login ID.
const agentSidebarCacheKey = (kind: "brand" | "wallet"): string => {
  if (typeof window === "undefined") return "";
  const identity = getAuthenticatedUser();
  if (getAuthenticatedRoleId(identity) !== USER_ROLES.AGENT) return "";
  const loginId = String(identity?.sub ?? "").trim();
  return loginId ? "dvi.agent.sidebar." + kind + ".v3:" + loginId : "";
};

const readAgentSidebarCachedBrand = (): AgentBrandingProfile | null => {
  const key = agentSidebarCacheKey("brand");
  if (!key) return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw) as AgentBrandingProfile;
    const config = saved?.config;
    if (!(config?.siteLogo || config?.invoiceLogo || config?.companyName)) return null;
    return { config: {
      siteLogo: String(config.siteLogo ?? "").trim(),
      invoiceLogo: String(config.invoiceLogo ?? "").trim(),
      companyName: String(config.companyName ?? "").trim(),
    } };
  } catch {
    return null;
  }
};

const saveAgentSidebarCachedBrand = (profile: AgentBrandingProfile): void => {
  const key = agentSidebarCacheKey("brand");
  const config = profile?.config;
  if (!key || !(config?.siteLogo || config?.invoiceLogo || config?.companyName)) return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify({
      config: {
        siteLogo: String(config.siteLogo ?? "").trim(),
        invoiceLogo: String(config.invoiceLogo ?? "").trim(),
        companyName: String(config.companyName ?? "").trim(),
      },
    }));
  } catch {
    // Storage may be blocked; the live profile still works.
  }
};

type MenuItem = { id: string; title: string; icon: LucideIcon; path: string; hasSubmenu?: boolean; children?: MenuChild[] };

// Menu items
const menuItems: MenuItem[] = [
  { id: "dashboard", title: "Dashboard", icon: Home, path: "/" },
  {
  id: "create-itinerary",
  title: "Create Itinerary",
  icon: FileText,
  path: "/create-itinerary",
  },
{
  id: "smart-booking",
  title: "Smart Booking",
  icon: FileText,
  path: "/smart-booking",
},
{
  id: "latest-itinerary",
  title: "Latest Itinerary",
  icon: FileText,
  path: "/latest-itinerary",
},
  {
    id: "confirmed-itinerary",
    title: "Confirmed Itinerary",
    icon: FileText,
    path: "/confirmed-itinerary",
  },
  {
    id: "transport-allocation",
    title: "Transport Allocation",
    icon: Car,
    path: "/transport-allocation",
  },
  { id: "download-packages", title: "Download Packages", icon: FileText, path: "/download-packages" },
  { id: "book-activities", title: "Book Activities", icon: TicketCheck, path: "/book-activities" },
   {
    id: "accounts",
    title: "Accounts & Finance",
    icon: Wallet,
    path: "/accounts",
    hasSubmenu: true,
    children: [
      { id: "accounts-overview", title: "Overview", path: "/accounts-overview" },
      { id: "accounts-search-booking", title: "Search Booking", path: "/accounts-search-booking" },
      { id: "accounts-invoices", title: "Invoices", path: "/accounts-invoices" },
      { id: "accounts-vendor-bills", title: "Vendor Bills", path: "/accounts-vendor-bills" },
      { id: "accounts-payments", title: "Payments", path: "/accounts-payments" },
      { id: "accounts-ledgers", title: "Ledgers", path: "/accounts-ledgers" },
      { id: "accounts-gst", title: "GST", path: "/accounts-gst" },
      { id: "accounts-reports", title: "Reports", path: "/accounts-reports" },
      { id: "accounts-sync", title: "Tally / Zoho Sync", path: "/accounts-sync" },
      { id: "accounts-settings", title: "Settings", path: "/accounts-settings" },
    ],
  },

  {
    id: "vendor-dashboard",
    title: "Vendor Dashboard",
    icon: Gauge,
    path: "/vendor-dashboard",
  },
  {
    id: "my-bank-details",
    title: "My Bank Details",
    icon: Wallet,
    path: "/my-bank-details",
  },

  { id: "hotels", title: "Hotels", icon: FileText, path: "/hotels" },
  { id: "tbo-master-hotels", title: "VSR Master Hotels", icon: FileText, path: "/hotels/tbo-master" },
  { id: "axisrooms-hotels", title: "AxisRooms Hotels", icon: FileText, path: "/hotels/axisrooms" },
  { id: "daily-moment", title: "Daily Moment Tracker", icon: Clock, path: "/daily-moment" },
  {
  id: "vendor-management",
  title: "Vendor Management",
  icon: Users,
  path: "/vendor-management",
  hasSubmenu: true,
  children: [
    { id: "vendor", title: "Vendor", path: "/vendor" },
    { id: "driver", title: "Driver", path: "/driver" },
    { id: "vehicle-chart", title: "Vehicle Availability Chart", path: "/vehicle-availability" },
    { id: "vendor-vehicle-type", title: "Vehicle Type", path: "/settings/vehicle-type" },
  ],
},
  {
    id: "hotspot",
    title: "Hotspot",
    icon: MapPin,
    path: "/hotspot",
    hasSubmenu: true,
    children: [
      { id: "new-hotspot", title: "New Hotspot", path: "/hotspots" },
      ...(window.location.hostname === "staging.dvi.travel" || import.meta.env.DEV
        ? [{ id: "sightseeing-templates", title: "Reusable Sightseeing Plans", path: "/sightseeing-templates" },
          { id: "destination-intelligence", title: "Destination Intelligence", path: "/destination-intelligence" }] : []),
      { id: "parking-charge", title: "Parking Charge", path: "/parking-charge-bulk-import" },
    ],
  },
  { id: "activity", title: "Activity", icon: FileText, path: "/activities" },
  {
    id: "locations",
    title: "Locations",
    icon: MapPin,
    path: "/locations",
    hasSubmenu: true,
    children: [
      { id: "locations-main", title: "Locations", path: "/locations" },
      { id: "locations-cities", title: "Cities", path: "/locations/cities" },
      { id: "locations-between-hotspots", title: "Between Hotspots", path: "/locations/between-hotspots" },
      { id: "locations-vehicle-route-restrictions", title: "Vehicle Route Restrictions", path: "/locations/vehicle-route-restrictions" },
      { id: "toll-charge", title: "Toll Charge", path: "/toll-charge" },
    ],
  },
  { id: "guide", title: "Guide", icon: Users, path: "/guide" },
  { id: "staff", title: "Staff", icon: Users, path: "/staff" },
  { id: "agent", title: "Agent", icon: Users, path: "/agent" },
  { id: "wallet", title: "Wallet", icon: Wallet, path: "/wallet" },
  { id: "subscription-history", title: "Subscription History", icon: History, path: "/subscription-history" },
  { id: "pricebook", title: "Pricebook Export", icon: FileText, path: "/pricebook-export" },
  {
    id: "settings",
    title: "Settings",
    icon: Settings,
    path: "/settings",
    hasSubmenu: true,
    children: [
      { id: "global-settings", title: "Global Settings", path: "/settings/global" },
      { id: "agent-advertisements", title: "Advertisement", path: "/settings/advertisements" },
      { id: "gst", title: "GST Setting", path: "/settings/gst" },
      { id: "hotel-category", title: "Hotel Category", path: "/settings/hotel-category" },
      { id: "holidays", title: "Holidays", path: "/settings/holidays" },
      { id: "amenities", title: "Inbuild Amenities", path: "/settings/amenities" },
      { id: "vehicle-type", title: "Vehicle Type", path: "/settings/vehicle-type" },
      { id: "cities", title: "Cities", path: "/settings/cities" },
      { id: "language", title: "Language", path: "/settings/language" },
      { id: "role-permission", title: "Role Permission", path: "/settings/role-permission" },
      { id: "subscription-plan", title: "Agent Subscription Plan", path: "/settings/subscription-plan" },
    ],
  },
  {
  id: "agent-profile",
  title: "Agent Profile",
  icon: User,
  path: "/profile",
},
];
// DVI_VENDOR_MENU_SEARCH_V1: searches only the Vendor's visible, permitted navigation.
// Separate component keeps input focus stable when search state changes.
const VendorSidebarSearch = ({
  items,
  mobileOpen,
  onMobileToggle,
}: {
  items: MenuItem[];
  mobileOpen: boolean;
  onMobileToggle: () => void;
}) => {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const term = query.trim().toLowerCase();
  const matches = term
    ? items.flatMap((item) => {
        if (item.hasSubmenu && item.children?.length) {
          return item.children
            .filter((child) => `${item.title} ${child.title}`.toLowerCase().includes(term))
            .map((child) => ({
              key: `${item.id}:${child.id}`,
              title: child.title,
              parent: item.title,
              path: child.path,
              icon: item.icon,
            }));
        }
        return item.title.toLowerCase().includes(term)
          ? [{ key: item.id, title: item.title, parent: "", path: item.path, icon: item.icon }]
          : [];
      })
    : [];
  const closeSearch = () => {
    setExpanded(false);
    setQuery("");
  };
  const openPage = (path: string) => {
    closeSearch();
    navigate(path);
    if (mobileOpen) onMobileToggle();
  };
  return (
    <div data-vendor-menu-search className="border-b border-[#e7e2eb] px-3 py-2">
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Search Vendor menu"
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-[#e1d8ee] bg-[#faf8fd] px-3 text-left text-xs font-semibold text-[#7955a5] hover:bg-[#f5e8ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          Search menu
        </button>
      ) : (
        <div role="search" className="flex h-9 items-center gap-2 rounded-lg border border-violet-300 bg-white px-2 focus-within:ring-2 focus-within:ring-violet-200">
          <Search className="h-4 w-4 shrink-0 text-violet-600" aria-hidden="true" />
          <input
            autoFocus
            type="search"
            aria-label="Search Vendor sidebar pages"
            autoComplete="off"
            placeholder="Search menu..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeSearch();
              if (event.key === "Enter" && matches.length) {
                event.preventDefault();
                openPage(matches[0].path);
              }
            }}
            className="h-7 min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none"
          />
          <button type="button" onClick={closeSearch} aria-label="Close Vendor menu search" className="rounded p-1 text-slate-500 hover:bg-violet-50">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {expanded && term && (
        <div role="region" aria-label="Vendor sidebar search results" className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-[#e7e2eb] bg-white p-1 shadow-sm">
          <p aria-live="polite" className="px-2 py-1 text-[11px] text-slate-500">
            {matches.length ? `${matches.length} matching ${matches.length === 1 ? "page" : "pages"}` : "No matching menu pages"}
          </p>
          {matches.map((match) => {
            const Icon = match.icon;
            return (
              <button
                key={match.key}
                type="button"
                onClick={() => openPage(match.path)}
                className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-[#f7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-xs font-medium text-slate-800">{match.title}</span>
                  {match.parent && <span className="block truncate text-[10px] text-slate-500">{match.parent}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
// DVI_SUPER_ADMIN_MENU_SEARCH_V1: isolated sidebar menu search for Super Admin only.
// Local state stays in this standalone component so typing never remounts the input.
const SuperAdminSidebarSearch = ({
  items,
  mobileOpen,
  onMobileToggle,
}: {
  items: MenuItem[];
  mobileOpen: boolean;
  onMobileToggle: () => void;
}) => {
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const term = query.trim().toLowerCase();

  // Use the already-authorised sidebar menu, including submenu destinations.
  // A submenu heading is not a page: matching it reveals its real child routes.
  const results = term
    ? items.flatMap((item) => {
        if (item.hasSubmenu && item.children?.length) {
          return item.children
            .filter((child) => `${item.title} ${child.title}`.toLowerCase().includes(term))
            .map((child) => ({
              key: `${item.id}:${child.id}`,
              title: child.title,
              parent: item.title,
              path: child.path,
              icon: item.icon,
            }));
        }
        return item.title.toLowerCase().includes(term)
          ? [{ key: item.id, title: item.title, parent: "", path: item.path, icon: item.icon }]
          : [];
      })
    : [];

  const openResult = (path: string) => {
    setQuery("");
    navigate(path);
    if (mobileOpen) onMobileToggle();
  };

  return (
    <div data-super-admin-menu-search className="border-b border-[#e7e2eb] px-3 pb-3 pt-2">
      <div role="search" className="flex h-9 items-center gap-1 rounded-lg border border-[#e1d8ee] bg-[#faf8fd] px-1 shadow-sm focus-within:border-[#b13dcd] focus-within:ring-1 focus-within:ring-[#b13dcd]/30">
        <button
          type="button"
          aria-label="Focus menu search"
          title="Search sidebar pages"
          onClick={() => searchInput.current?.focus()}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#7955a5] hover:bg-[#efe5fa]"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>
        <input
          ref={searchInput}
          type="search"
          autoComplete="off"
          aria-label="Search Super Admin sidebar pages"
          placeholder="Search menu..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery("");
            } else if (event.key === "Enter" && results.length) {
              event.preventDefault();
              openResult(results[0].path);
            }
          }}
          className="h-7 min-w-0 flex-1 bg-transparent px-0 text-xs text-slate-800 outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear menu search"
            title="Clear search"
            onClick={() => { setQuery(""); searchInput.current?.focus(); }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-[#efe5fa]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {term && (
        <div role="region" aria-label="Matching sidebar pages" className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-[#e7e2eb] bg-white p-1 shadow-sm">
          <p aria-live="polite" className="px-2 py-1 text-[11px] text-slate-500">
            {results.length ? `${results.length} matching ${results.length === 1 ? "page" : "pages"}` : "No matching menu pages"}
          </p>
          {results.map((result) => {
            const Icon = result.icon;
            return (
              <button
                key={result.key}
                type="button"
                onClick={() => openResult(result.path)}
                title={`Open ${result.title}`}
                className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-[#f7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#b13dcd]"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#8247b5]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-xs font-medium text-slate-800">{result.title}</span>
                  {result.parent && <span className="block truncate text-[10px] text-slate-500">{result.parent}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface SidebarProps { mobileOpen: boolean; onMobileToggle: () => void; collapsed?: boolean; onCollapsedChange?: (v: boolean) => void }

export const Sidebar = ({ mobileOpen, onMobileToggle, collapsed: collapsedProp, onCollapsedChange }: SidebarProps) => {
  const navigate = useNavigate();

  const [openParentId, setOpenParentId] = useState<string | null>(null);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const collapsed = collapsedProp !== undefined ? collapsedProp : localCollapsed;
  const setCollapsed = (v: boolean) => { setLocalCollapsed(v); onCollapsedChange?.(v); };
  const [sidebarWalletAmount, setSidebarWalletAmount] =
  useState<number>(() => {
    const key = agentSidebarCacheKey("wallet");
    if (!key) return 0;
    try {
      const saved = window.sessionStorage.getItem(key);
      if (saved !== null && saved.trim() && Number.isFinite(Number(saved))) {
        return Number(saved);
      }
    } catch {
      // Storage may be blocked.
    }
    return 0;
  });

const [
  agentBrandingProfile,
  setAgentBrandingProfile,
] =
  useState<AgentBrandingProfile | null>(
    readAgentSidebarCachedBrand,
  );

const [changePasswordOpen, setChangePasswordOpen] =
    useState(false);

  const [currentPassword, setCurrentPassword] =
    useState("");

  const [newPassword, setNewPassword] =
    useState("");

  const [confirmPassword, setConfirmPassword] =
    useState("");

const [changingPassword, setChangingPassword] =
  useState(false);

const [
  passwordMode,
  setPasswordMode,
] = useState<"change" | "set">(
  "change",
);

const [
  checkingPasswordStatus,
  setCheckingPasswordStatus,
] = useState(false);

 const resetPasswordForm = () => {
  setCurrentPassword("");
  setNewPassword("");
  setConfirmPassword("");
};

const openPasswordDialog = async () => {
  try {
    setCheckingPasswordStatus(true);

    const status = await api(
      "/auth/password-status",
      {
        method: "GET",
      },
    );

    setPasswordMode(
      status?.mode === "set"
        ? "set"
        : "change",
    );

    resetPasswordForm();
    setChangePasswordOpen(true);
  } catch (error: any) {
    toast.error(
      error?.message ||
        "Unable to load password status",
    );
  } finally {
    setCheckingPasswordStatus(false);
  }
};

const handleSidebarLogout = () => {
  clearToken();
  navigate("/login");
};

const handleChangePassword = async (
  event: FormEvent<HTMLFormElement>,
) => {
  event.preventDefault();

  if (
    !newPassword ||
    !confirmPassword ||
    (
      passwordMode === "change" &&
      !currentPassword
    )
  ) {
    toast.error(
      passwordMode === "change"
        ? "Please fill all password fields"
        : "Please enter and confirm your new password",
    );

    return;
  }

  if (newPassword.length < 6) {
    toast.error(
      "New password must be at least 6 characters",
    );

    return;
  }

  if (newPassword !== confirmPassword) {
    toast.error(
      "New password and confirm password do not match",
    );

    return;
  }

  if (
    passwordMode === "change" &&
    currentPassword === newPassword
  ) {
    toast.error(
      "New password must be different from current password",
    );

    return;
  }

  try {
    setChangingPassword(true);

    await api("/auth/change-password", {
      method: "POST",
      body: {
        currentPassword:
          passwordMode === "change"
            ? currentPassword
            : undefined,
        newPassword,
        confirmPassword,
      },
    });

    toast.success(
      passwordMode === "set"
        ? "Password set successfully"
        : "Password changed successfully",
    );

    resetPasswordForm();
    setChangePasswordOpen(false);
  } catch (error: any) {
    toast.error(
      error?.message ||
        "Unable to change password",
    );
  } finally {
    setChangingPassword(false);
  }
};
  const toggleParentMenu = (itemId: string, trigger: HTMLButtonElement) => {
    const willOpen = openParentId !== itemId;
    setOpenParentId(willOpen ? itemId : null);

    if (!willOpen) return;

    const sidebarShell = trigger.closest("[data-sidebar-shell]");
    if (!sidebarShell) return;

    // SidebarContent remounts when its parent state changes, so query the live
    // menu after React has rendered the expanded submenu.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const menu = sidebarShell.querySelector<HTMLElement>("[data-sidebar-nav]");
        const menuItem = Array.from(
          sidebarShell.querySelectorAll<HTMLElement>("[data-sidebar-item]"),
        ).find((element) => element.dataset.sidebarItem === itemId);
        if (!menu || !menuItem) return;

        const menuRect = menu.getBoundingClientRect();
        const itemRect = menuItem.getBoundingClientRect();
        const edgePadding = 8;
        let nextScrollTop = menu.scrollTop;

        if (itemRect.bottom > menuRect.bottom - edgePadding) {
          nextScrollTop += itemRect.bottom - menuRect.bottom + edgePadding;
        } else if (itemRect.top < menuRect.top + edgePadding) {
          nextScrollTop -= menuRect.top - itemRect.top + edgePadding;
        }

        if (nextScrollTop !== menu.scrollTop) {
          menu.scrollTo({ top: Math.max(0, nextScrollTop), behavior: "smooth" });
        }
      });
    });
  };

const user = getAuthenticatedUser();
const role = getAuthenticatedRoleId(user);
const isOperation = role === USER_ROLES.OPERATION;
const operationName = useOperationName();
// Accounts-specific identity: all other roles retain the staging presentation.
const isAccountsPanel = role === USER_ROLES.ACCOUNTS;
const accountsLoginName = isAccountsPanel
  ? ([user?.fullName, user?.name]
      .map((value) => String(value ?? "").trim())
      .find(Boolean) ||
    String(user?.email ?? "").split("@")[0].trim() ||
    "Accounts User")
  : "";

const isStaff =
  role === USER_ROLES.STAFF;

const isVendor =
  role === USER_ROLES.VENDOR;

const isAgent =
  role === USER_ROLES.AGENT;

const isTravelExpert =
  role ===
  USER_ROLES.TRAVEL_EXPERT;

const agentName = String(
  user?.agentName ||
    user?.name ||
    user?.fullName ||
    "",
).trim();

const agentCompanyName = String(
  user?.companyName || "",
).trim();

const agentSidebarIdentity = agentBrandingProfile as (AgentBrandingProfile & {
  agent_ID?: number | null;
  agent_name?: string | null;
  agent_lastname?: string | null;
}) | null;
const agentSidebarFullName = getAgentDisplayName(agentBrandingProfile, user);
const agentSidebarBrandText = String(
  agentBrandingProfile?.config?.companyName ||
  user?.companyName ||
  agentSidebarFullName ||
  user?.agentName ||
  user?.name ||
  "Agent"
).trim();
const [agentSidebarLogoError, setAgentSidebarLogoError] = useState<string | null>(null);

// DVI_VENDOR_SIDEBAR_COMPANY_NAME_V1: Vendor role only. Resolve company name from this session's linked vendor ID.
const dviVendorSessionId = Number((user as (typeof user & { vendorId?: number | string; vendor_id?: number | string }))?.vendorId ?? (user as (typeof user & { vendor_id?: number | string }))?.vendor_id ?? 0);
const [dviVendorCompanyName, setDviVendorCompanyName] = useState("");
useEffect(() => {
  let cancelled = false;
  setDviVendorCompanyName("");
  if (!isVendor || !Number.isSafeInteger(dviVendorSessionId) || dviVendorSessionId <= 0) return;
  void api(`/vendors/${dviVendorSessionId}`, { redirectOnForbidden: false })
    .then((result: unknown) => {
      const response = result as { vendor?: { vendor_id?: number | string; vendor_name?: string } };
      const vendor = response?.vendor;
      if (!cancelled && vendor && Number(vendor.vendor_id) === dviVendorSessionId) {
        setDviVendorCompanyName(String(vendor.vendor_name ?? "").trim());
      }
    })
    .catch(() => { if (!cancelled) setDviVendorCompanyName(""); });
  return () => { cancelled = true; };
}, [isVendor, dviVendorSessionId]);
const dviVendorLabel = dviVendorCompanyName ||
  [user?.companyName, user?.name, user?.fullName]
    .map((value) => String(value ?? "").trim())
    .find((value) => value.length > 0 && !value.includes("@")) || "Vendor";

const profileName = (isVendor ? dviVendorLabel : (String(
  /* DVI_VENDOR_LOGIN_PROFILE_NAME_V1: Vendor only, no AdminDvi fallback. */
  isVendor
    ? ([user?.name, user?.fullName, String(user?.email ?? "").split("@")[0]]
        .map((value) => String(value ?? "").trim())
        .find(Boolean) || "Vendor")
    : isAccountsPanel
    ? accountsLoginName
    : isOperation
    ? operationName
    : role === USER_ROLES.VEHICLE_AGENT
    ? "DVI Demo Itinerary Agent"
    : isAgent
      ? agentName ||
        agentCompanyName ||
        "Partner"
      : user?.name ||
        user?.fullName ||
        (
          isTravelExpert
            ? "Travel Expert"
            : isStaff
              ? "Staff"
              : "AdminDvi"
        ),
)));

const profileRoleLabel =
  isAccountsPanel
    ? "Accounts"
    : isOperation
    ? "Operation"
    : role === USER_ROLES.ADMIN
    ? "Super Admin"
    : isStaff
      ? "Staff"
      : isTravelExpert
        ? "Travel Expert"
        : isVendor
          ? "Vendor"
          : role ===
              USER_ROLES.VEHICLE_AGENT
            ? "Itinerary Agent"
            : isAgent
              ? "Agent"
              : "User";

const liveAgentSiteLogo =
  String(
    agentBrandingProfile
      ?.config
      ?.siteLogo ?? "",
  ).trim();

const liveAgentInvoiceLogo =
  String(
    agentBrandingProfile
      ?.config
      ?.invoiceLogo ?? "",
  ).trim();

const liveAgentCompanyName =
  String(
    agentBrandingProfile
      ?.config
      ?.companyName ?? "",
  ).trim();

// The supplied DVI logo is used only for authenticated DVI Holidays agents.
// Every other agent keeps the logo configured in their own profile.
const isOfficialDviHolidaysAgent =
  isAgent && /\bdvi\s*holidays\b/i.test(
    [liveAgentCompanyName, agentCompanyName].filter(Boolean).join(" "),
  );
const officialDviHolidaysLogo = "/assets/agent-brand/dvi-holidays-official-transparent.png";

const sidebarSiteLogo =
  isAgent
    ? isOfficialDviHolidaysAgent
      ? officialDviHolidaysLogo
      : resolveAgentLogo(liveAgentSiteLogo)
    : null;

const sidebarInvoiceLogo =
  isAgent
    ? resolveAgentLogo(
        liveAgentInvoiceLogo,
      )
    : null;

const sidebarBrandLogo =
  !isAgent
    ? DVI_LOGO
    : null;
const sidebarBrandName =
  isAgent
    ? liveAgentCompanyName ||
      agentCompanyName ||
      agentName ||
      "DoView Holidays"
    : "DoView Holidays";

const profileInitial = (isAgent ? agentSidebarFullName : profileName).trim().charAt(0).toUpperCase() || "U";

  useEffect(() => {
    const loadSidebarWallet = async () => {
      if (role !== USER_ROLES.AGENT) return;

      try {
        const agentId = getAgentId() || Number(agentSidebarIdentity?.agent_ID || 0);

        if (!agentId) return;

        const data = await walletService.getWallet(
          Number(agentId),
        );

        const fetchedBalance = Number(data.summary.cashWalletBalance);
        if (Number.isFinite(fetchedBalance)) {
          setSidebarWalletAmount(fetchedBalance);
          const key = agentSidebarCacheKey("wallet");
          if (key) {
            try {
              window.sessionStorage.setItem(key, String(fetchedBalance));
            } catch {
              // Storage may be blocked.
            }
          }
        }
      } catch (error) {
        console.error(
          "Failed to load sidebar wallet amount:",
          error,
        );
      }
    };

    loadSidebarWallet();
  }, [role, agentSidebarIdentity?.agent_ID]);


  useEffect(() => {
  if (!isAgent) {
    setAgentBrandingProfile(
      null,
    );

    return;
  }

  let alive = true;

  const applyProfile = (
    profile:
      AgentBrandingProfile,
  ) => {
    if (!alive) {
      return;
    }

    const loaded = unpackAgentProfile(profile) as AgentBrandingProfile;
    if (loaded?.config?.siteLogo || loaded?.config?.invoiceLogo || loaded?.config?.companyName) {
      setAgentBrandingProfile(loaded);
      saveAgentSidebarCachedBrand(loaded);
    } else {
      // An empty/refetching profile must not overwrite a previously loaded logo.
      setAgentBrandingProfile((current) => current ?? loaded);
    }
  };

  const loadAgentBranding =
    async () => {
      try {
        const profile =
          (await api(
            "/agents/profile",
            {
              cache:
                "no-store",
            },
          )) as
            AgentBrandingProfile;

        applyProfile(
          profile,
        );
      } catch (error) {
        console.error(
          "Failed to load Agent branding:",
          error,
        );
      }
    };

  const handleProfileUpdated =
    (
      event: Event,
    ) => {
      const detail =
        (
          event as CustomEvent<
            AgentBrandingProfile
          >
        ).detail;

      if (detail) {
        applyProfile(
          detail,
        );

        return;
      }

      void loadAgentBranding();
    };

  void loadAgentBranding();

  window.addEventListener(
    "agent-profile-updated",
    handleProfileUpdated,
  );

  return () => {
    alive = false;

    window.removeEventListener(
      "agent-profile-updated",
      handleProfileUpdated,
    );
  };
}, [isAgent]);
  const roleFilteredMenuItems = menuItems.filter(
    (item) => {
  if (isOperation) {
    return ["dashboard", "create-itinerary", "transport-allocation", "hotels", "tbo-master-hotels",
      "axisrooms-hotels", "vendor-management", "hotspot", "activity", "locations", "settings"].includes(item.id);
  }
  if (item.id === "transport-allocation") {
    return role === USER_ROLES.ADMIN;
  }
  if (role === USER_ROLES.VEHICLE_AGENT) {
    return [
      "dashboard",
      "create-itinerary",
      "smart-booking",
      "latest-itinerary",
      "confirmed-itinerary",
      "staff",
      "wallet",
      "subscription-history",
    ].includes(item.id);
  }

if (role === USER_ROLES.AGENT) {
  return [
    "dashboard",
    "create-itinerary",
    "smart-booking",
    "latest-itinerary",
    "confirmed-itinerary",
    "staff",
    "wallet",
    "subscription-history",
    "agent-profile",
  ].includes(item.id);
}

if (isAccountsPanel) {
  // Super Admin navigation for Accounts, excluding Smart Booking,
  // Agent, Locations and Role Permission. No changes to other roles.
  return [
    "dashboard",
    "create-itinerary",
    "latest-itinerary",
    "confirmed-itinerary",
    "accounts",
    "hotels",
    "tbo-master-hotels",
    "axisrooms-hotels",
    "daily-moment",
    "vendor-management",
    "hotspot",
    "activity",
    "guide",
    "staff",
    "pricebook",
    "settings",
  ].includes(item.id);
}

if (isVendor) {
  // DVI_VENDOR_NAV_CLEAN_V1: hide only the five vendor sidebar entries requested.
  return [
    "dashboard",
    "confirmed-itinerary",
    "accounts",
    "vendor-management",
  ].includes(item.id);
}

/*
 * Travel Expert sidebar.
 *
 * Keep this aligned with the existing
 * Travel Expert panel in DVI.
 */
if (isTravelExpert) {
  return [
    "dashboard",
    "create-itinerary",
    "smart-booking",
    "latest-itinerary",
    "confirmed-itinerary",
    "daily-moment",
    "vendor-management",
    "hotspot",
    "activity",
    "agent",
    "settings",
  ].includes(item.id);
}

/*
 * Admin and Staff continue using
 * the existing internal menu set.
 */
if (
  role === USER_ROLES.ADMIN ||
  isStaff
) {
  return [
    "dashboard",
    "create-itinerary",
    "smart-booking",
    "download-packages",
    "latest-itinerary",
    "confirmed-itinerary",
    "book-activities",
    "accounts",
    "hotels",
    "tbo-master-hotels",
    "axisrooms-hotels",
    "daily-moment",
    "vendor-management",
    "hotspot",
    "activity",
    "locations",
    "guide",
    "staff",
    "agent",
    "pricebook",
    "settings",
  ].includes(item.id);
}

return false;
  },
);

const agentScopedMenuItems = isAgent
  ? roleFilteredMenuItems.map((item) => {
      if (item.id === "settings") {
        return {
          ...item,
          children: item.children?.filter((child) =>
            [
              "gst",
              "holidays",
              "cities",
              "language",
              "subscription-plan",
            ].includes(child.id),
          ),
        };
      }

      return item;
    })
  : roleFilteredMenuItems;

const vendorScopedMenuItems = isVendor
  ? agentScopedMenuItems
      .map((item) => {
        if (item.id === "accounts") {
          return {
            ...item,
            children: item.children?.filter(
              (child) => child.id.startsWith("accounts-"),
            ),
          };
        }

        if (item.id === "vendor-management") {
          return {
            ...item,
            children: item.children?.filter(
              (child) =>
                child.id === "vendor" ||
                child.id === "driver",
            ),
          };
        }

        if (item.id === "hotspot") {
          return {
            ...item,
            children: item.children?.filter(
              (child) =>
                child.id === "parking-charge",
            ),
          };
        }

        if (item.id === "locations") {
          return {
            ...item,
            children: item.children?.filter(
              (child) =>
                child.id === "toll-charge",
            ),
          };
        }

        return item;
      })
      .filter(
        (item) =>
          !item.hasSubmenu ||
          (item.children?.length ?? 0) > 0,
      )
  : agentScopedMenuItems;

// DVI_VENDOR_DIRECT_NAV_V1: Only Vendor login gets separate buttons.
const vendorDirectMenuItems: MenuItem[] = isVendor
  ? vendorScopedMenuItems.flatMap((item) =>
      item.id === "vendor-management"
        ? [
            { id: "vendor", title: "Vendor", icon: Users, path: "/vendor" },
            { id: "driver", title: "Driver", icon: Car, path: "/driver" },

            { id: "vendor-vehicle-type", title: "Vehicle Type", icon: Car, path: "/settings/vehicle-type" },
          ]
        : [item],
    )
  : vendorScopedMenuItems;

const accountsScopedMenuItems = isAccountsPanel
  ? vendorScopedMenuItems
      .map((item) => {
        if (item.id === "accounts") {
          return {
            ...item,
            children: [
              { id: "accounts-transporter", title: "Transporter", path: "/accounts-transporter-ledger" },
              { id: "accounts-activity-vendor", title: "Activity Vendor", path: "/vendor" },
              { id: "accounts-hotels", title: "Hotels", path: "/hotels" },
            ],
          };
        }
        if (item.id === "vendor-management") {
          return { ...item, children: item.children?.filter((child) => child.id !== "vendor") };
        }
        if (item.id === "settings") {
          return { ...item, children: item.children?.filter((child) => child.id !== "role-permission") };
        }
        return item;
      })
      .filter((item) => item.id !== "hotels")
  : vendorDirectMenuItems;

const filteredMenuItems =
  filterMenuItemsForStaff(
    accountsScopedMenuItems.map((item) => isOperation && item.id === "dashboard"
      ? { ...item, path: "/operation" }
      : isOperation && item.id === "vendor-management"
      ? { ...item, children: item.children?.filter((child) => child.id !== "vendor-vehicle-type") }
      : isOperation && item.id === "hotspot"
      ? { ...item, children: item.children?.filter((child) => ["new-hotspot", "parking-charge"].includes(child.id)) }
      : isOperation && item.id === "settings"
      ? { ...item, children: item.children?.filter((child) => child.id === "vehicle-type") }
      : item.id === "settings" && role !== USER_ROLES.ADMIN
      ? { ...item, children: item.children?.filter((child) => child.id !== "agent-advertisements") }
      : item),
    user,
  );

const getMenuItemTitle = (
  item: MenuItem,
) => {
  if (
    isAgent &&
    item.id === "settings"
  ) {
    return "Travel Agent Settings";
  }

  return item.title;
};

const SidebarContent = () => (
    <div className="flex flex-col h-full">
{/* HEADER */}
{/* DVI_AGENT_REAL_LOGO_COMPACT_FOOTER_V3 */}
<div className={isAgent ? "dvi-agent-sidebar-header flex items-center justify-between px-4 py-4 border-b" : isAccountsPanel ? "flex items-center justify-between gap-1.5 border-b px-2 py-3" : "flex items-center justify-between px-4 py-4 border-b"}>
  <div className={isAccountsPanel ? "flex min-w-0 flex-1 items-center gap-2" : "flex min-w-0 items-center gap-3"}>
{isAgent ? (
  (sidebarSiteLogo || sidebarInvoiceLogo) && agentSidebarLogoError !== (sidebarSiteLogo || sidebarInvoiceLogo) && (
    <img
      src={sidebarSiteLogo || sidebarInvoiceLogo}
      alt={agentSidebarBrandText}
      className="dvi-agent-sidebar-logo h-auto max-h-[74px] w-full max-w-[188px] object-contain"
      onError={(event) => {
        // Try this agent's invoice logo if its website logo cannot load.
        if (sidebarSiteLogo && sidebarInvoiceLogo &&
            event.currentTarget.getAttribute('src') !== sidebarInvoiceLogo) {
          event.currentTarget.src = sidebarInvoiceLogo;
          return;
        }
        setAgentSidebarLogoError(sidebarSiteLogo || sidebarInvoiceLogo);
      }}
    />
  )
) : (
  sidebarBrandLogo && (
    <img
      src={sidebarBrandLogo}
      alt={isAgent ? agentSidebarBrandText : sidebarBrandName}
      className={isAccountsPanel ? (collapsed ? "h-7 w-7 shrink-0 object-contain" : "h-10 w-10 shrink-0 object-contain") : "h-8 max-w-[110px] object-contain"}
    />
  )
)}
  {!collapsed && (!isAgent || !(sidebarSiteLogo || sidebarInvoiceLogo) || agentSidebarLogoError === (sidebarSiteLogo || sidebarInvoiceLogo)) && (
    <span className={isAccountsPanel ? "min-w-0 truncate whitespace-nowrap text-[17px] font-bold tracking-tight leading-tight" : "truncate font-semibold text-lg"}>
      {sidebarBrandName}
    </span>
  )}
</div>

  <button
    type="button"
    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
    title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
    onClick={() => setCollapsed(!collapsed)}
    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border hover:bg-gray-100"
  >
    <ChevronRight className={collapsed ? "h-4 w-4" : "h-4 w-4 rotate-180"} aria-hidden="true" />
  </button>
</div>

      {/* MENU */}
      {/* Super Admin only: searchable navigation beneath logo */}
      {(role === USER_ROLES.ADMIN || isOperation) && !collapsed && (
        <SuperAdminSidebarSearch
          items={filteredMenuItems}
          mobileOpen={mobileOpen}
          onMobileToggle={onMobileToggle}
        />
      )}
      {isVendor && !collapsed && (
        <VendorSidebarSearch
          items={filteredMenuItems}
          mobileOpen={mobileOpen}
          onMobileToggle={onMobileToggle}
        />
      )}
      <nav data-sidebar-nav className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1 px-2">
          {filteredMenuItems.map((item) => {
            // DVI_VENDOR_MENU_ICONS_V1: Vendor-only icons, others are unchanged.
            const Icon = isVendor && item.title === "Driver" ? UserRound : isVendor && item.title === "Vehicle Type" ? BusFront : item.icon;

            if (item.hasSubmenu && item.children && !collapsed) {
              const isOpen = openParentId === item.id;
              return (
                <li key={item.id} data-sidebar-item={item.id}>
                  <button
                    onClick={(event) => toggleParentMenu(item.id, event.currentTarget)}
                    className="flex items-center w-full gap-3 px-4 py-2 rounded-lg hover:bg-[#f5e8ff]"
                  >
                    <Icon className="h-5 w-5" />
                    <span className="flex-1 text-sm text-left">
  {getMenuItemTitle(item)}
</span>
                    <ChevronRight className={cn("h-4 w-4 transition-transform", isOpen && "rotate-90")} />
                  </button>
                  {isOpen && (
                    <ul className="pl-8 mt-1 space-y-1 border-l border-gray-200">
                      {item.children.map(child => (
                        <li key={child.id}>
                          <NavLink to={child.path} className={({ isActive }) => cn("block py-1 pl-3 text-sm rounded hover:text-pink-500", isActive && "text-pink-500 font-medium")}>
                            {child.title}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            }


  return (
              <li key={item.id}>
                <NavLink
                  to={item.path}
                  end={item.id === "hotels" || item.id === "axisrooms-hotels"}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-[#f5e8ff]",
                      isActive && "bg-gradient-to-r from-primary to-pink-500 text-white",
                    )
                  }
                >
                  <Icon className="h-5 w-5" />
                 {!collapsed && (
  <span className="text-sm">
    {getMenuItemTitle(item)}
  </span>
)}
                </NavLink>
              </li>
            );
          })}

        {/* DVI_VENDOR_OWN_CHART_NAV_V4: Vendor only, separate item after existing buttons. */}
        {isVendor && (
          <li data-sidebar-item="vendor-own-vehicle-availability" className="list-none">
            <NavLink
              to="/vehicle-availability"
              className={({ isActive }) => isActive
                ? "flex w-full items-center gap-3 rounded-lg bg-gradient-to-r from-violet-700 to-pink-500 px-4 py-2 text-sm text-white"
                : "flex w-full items-center gap-3 rounded-lg px-4 py-2 text-sm text-slate-700 hover:bg-[#f5e8ff]"}
            >
              <CalendarDays className="h-5 w-5 shrink-0" />
              {!collapsed && <span>Vehicle Availability Chart</span>}
            </NavLink>
          </li>
        )}
      </ul>
      </nav>

      {/* AGENT WALLET */}
      {role === USER_ROLES.AGENT && !collapsed && (
        <div className="px-4 py-3 border-t">
          <div className="bg-gray-100 rounded-lg p-3 flex items-center gap-3">
            <Wallet className="text-yellow-500" />
            <div>
              <p className="text-sm font-semibold">
                {formatCurrency(sidebarWalletAmount)}
              </p>
              <p className="text-xs text-pink-500">
                Cash Wallet Amount
              </p>
            </div>
          </div>
        </div>
      )}

{/* PROFILE */}
{!collapsed && (
  isAgent ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="dvi-agent-profile-trigger w-full border-t p-4 text-left hover:bg-gray-50 focus:outline-none"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 flex items-center justify-center text-white font-semibold">
              {profileInitial}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {agentSidebarFullName || profileName}
              </p>

              <p className="text-xs text-pink-500">
                {isAgent ? "Partner" : profileRoleLabel}
              </p>
            </div>
          </div>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-56 p-1"
      >
        <DropdownMenuItem
          className="cursor-pointer gap-3 py-3 text-pink-500 focus:text-pink-500"
         disabled={
  checkingPasswordStatus
}
onSelect={() => {
  void openPasswordDialog();
}}
        >
          <KeyRound className="h-5 w-5" />
          <span>Change Password</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          asChild
          className="cursor-pointer gap-3 py-3 text-pink-500 focus:text-pink-500"
        >
          <a
            href={LEGACY_B2B_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={
              LEGACY_SSO_ENABLED
                ? (event) => {
                    event.preventDefault();
                    void openLegacyB2B().catch(() => {
                      toast.error(
                        "Unable to open the legacy B2B site. Please try again.",
                      );
                    });
                  }
                : undefined
            }
          >
            <ExternalLink className="h-5 w-5" />
            <span>Old Site (Legacy)</span>
          </a>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          className="cursor-pointer gap-3 py-3 text-pink-500 focus:text-pink-500"
          onSelect={handleSidebarLogout}
        >
          <LogOut className="h-5 w-5" />
          <span>Log Out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <div className="border-t p-4">
      <div className="flex items-center gap-3">
  {sidebarInvoiceLogo ? (
    <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border bg-white p-1 shadow-sm">
      <img
        src={sidebarInvoiceLogo}
        alt="Invoice Logo"
        className="max-h-full max-w-full object-contain"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
    </div>
  ) : (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-purple-600 to-pink-500 font-semibold text-white">
      {profileInitial}
    </div>
  )}

  <div className={isAccountsPanel ? "min-w-0 flex-1" : "min-w-0"}>
    <p className={isAccountsPanel ? "break-words text-xs font-semibold leading-snug" : "truncate text-sm font-semibold"} title={isAccountsPanel ? profileName : undefined}>
      {profileName}
    </p>

    <p className="text-xs text-pink-500">
      {isAgent ? "Partner" : profileRoleLabel}
    </p>
  </div>
</div>
    </div>
  )
)}
    </div>
  );

  // Keep the dialog element stable across controlled input updates.
  const changePasswordDialog = (
  <Dialog
    open={changePasswordOpen}
    onOpenChange={(open) => {
      setChangePasswordOpen(open);

      if (!open) {
        resetPasswordForm();
      }
    }}
  >
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
       <DialogTitle>
  {passwordMode === "set"
    ? "Set Password"
    : "Change Password"}
</DialogTitle>

<DialogDescription>
  {passwordMode === "set"
    ? "Create a password for your Agent account."
    : "Enter your current password and choose a new password."}
</DialogDescription>
      </DialogHeader>

      <form
        onSubmit={handleChangePassword}
        className="space-y-4"
      >
        {passwordMode === "change" && (
  <div className="space-y-2">
    <Label htmlFor="current-password">
      Current Password
    </Label>

    <Input
      id="current-password"
      type="password"
      autoComplete="current-password"
      value={currentPassword}
      onChange={(event) =>
        setCurrentPassword(
          event.target.value,
        )
      }
      placeholder="Enter your current password"
      required
    />
  </div>
)}

        <div className="space-y-2">
          <Label htmlFor="new-password">
            New Password
          </Label>

          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) =>
              setNewPassword(event.target.value)
            }
            placeholder="Enter your new password"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-password">
            Confirm Password
          </Label>

          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) =>
              setConfirmPassword(event.target.value)
            }
            placeholder="Confirm your new password"
            required
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={changingPassword}
            onClick={() => {
              resetPasswordForm();
              setChangePasswordOpen(false);
            }}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            disabled={changingPassword}
          >
            {changingPassword
              ? "Changing..."
              : "Confirm"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
);

return (
  <>
    {changePasswordDialog}

    <Sheet
      open={mobileOpen}
      onOpenChange={onMobileToggle}
    >
        <SheetContent data-agent-reference={isAgent ? "true" : undefined} data-sidebar-shell data-agent-panel={isAgent ? "true" : undefined} side="left" className="w-64 p-0 md:hidden">
          {role === USER_ROLES.ADMIN ? SidebarContent() : <SidebarContent />}
        </SheetContent>
      </Sheet>

      <aside
        data-sidebar-shell
        data-agent-reference={isAgent ? "true" : undefined} data-agent-panel={isAgent ? "true" : undefined}
        className="hidden md:flex fixed left-0 top-0 h-screen bg-white border-r flex-col transition-all duration-300"
        style={{ width: collapsed ? "5rem" : "16rem" }}
      >
        {role === USER_ROLES.ADMIN ? SidebarContent() : <SidebarContent />}
      </aside>
    </>
  );
};
