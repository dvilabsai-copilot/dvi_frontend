import {
  useState,
  useEffect,
  Fragment,
  type FormEvent,
} from "react";
import {
  NavLink,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  Home,
  FileText,
  FilePlus2 as DviCreateIcon,
  BadgeCheck as DviConfirmedIcon,
  Hotel as DviHotelIcon,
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
  Compass,
  CarFront,
  Crown,
  LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { HotelBookingButton } from "@/components/create-itinerary/HotelBookingButton";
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
  canCurrentUserAccessRoute,
  filterMenuItemsForStaff,
  getAuthenticatedRoleId,
  getAuthenticatedUser,
} from "@/services/accessControl";
import { isTravelExpertUIAccount } from "@/services/accessControl";
import {
  LEGACY_B2B_URL,
  LEGACY_SSO_ENABLED,
  openLegacyB2B,
} from "@/services/legacySso";
import { USER_ROLES } from "@/constants/systemRoles";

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
  title: "Smart Bookings",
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
  { id: "hotels", title: "List of Hotels", icon: DviHotelIcon, path: "/hotels" },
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
interface SidebarProps { mobileOpen: boolean; onMobileToggle: () => void; collapsed?: boolean; onCollapsedChange?: (v: boolean) => void; horizontalDesktop?: boolean }

// Keep the two existing modules visible in the horizontal Travel Expert menu.
// Existing permission-filtered items win; a missing item is only actionable
// when the existing route guard permits it. No authorization rules are changed.
type HorizontalMenuItem = MenuItem & { navigationUnavailable?: boolean };
function buildTravelExpertVisibleNavigation(
  original: MenuItem[],
  filtered: MenuItem[],
  isTravelExpertNav: boolean,
  canAccessRoute: (path: string) => boolean,
): HorizontalMenuItem[] {
  if (!isTravelExpertNav) return filtered;
  const visible = [...filtered] as HorizontalMenuItem[];
  for (const id of ["hotspot", "activity"]) {
    if (visible.some(item => item.id === id)) continue;
    const item = original.find(entry => entry.id === id);
    if (!item) continue;
    const children = item.children?.filter(child => canAccessRoute(child.path));
    const permitted = item.hasSubmenu ? Boolean(children?.length) : canAccessRoute(item.path);
    const next = { ...item, ...(item.children ? { children } : {}), navigationUnavailable: !permitted };
    const originalIndex = original.indexOf(item);
    const nextIndex = visible.findIndex(entry => original.findIndex(candidate => candidate.id === entry.id) > originalIndex);
    visible.splice(nextIndex === -1 ? visible.length : nextIndex, 0, next);
  }
  return visible;
}

type DviPreference = "vehicle" | "hotel" | "both";

function TravelExpertPreferenceNav({
  currentPath,
  navigate,
}: {
  currentPath: string;
  navigate: (path: string) => void;
}) {
  const [selected, setSelected] = useState<DviPreference>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("dviPreference");
    return fromUrl === "vehicle" || fromUrl === "hotel" || fromUrl === "both" ? fromUrl : "both";
  });

  useEffect(() => {
    const sync = (event: Event) => {
      const value = (event as CustomEvent<string>).detail;
      if (value === "vehicle" || value === "hotel" || value === "both") {
        setSelected(value);
      }
    };
    window.addEventListener("dvi-travel-expert-preference-state", sync);
    return () => window.removeEventListener("dvi-travel-expert-preference-state", sync);
  }, []);

  const options = [
    { value: "vehicle", label: "Cabs", Icon: Car },
    { value: "hotel", label: "Hotels", Icon: DviHotelIcon },
    { value: "both", label: "Tours & Bookings", Icon: Compass },
  ] as const;

  return (
    <>
      {options.map(({ value, label, Icon }) => {
        const ModeButton = value === "hotel" ? HotelBookingButton : "button";
        return (
          <ModeButton
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={selected === value && currentPath.startsWith("/create-itinerary")}
            onClick={() => {
              setSelected(value);
              if (currentPath.startsWith("/create-itinerary")) {
                navigate(`/create-itinerary?dviPreference=${value}`);
                window.dispatchEvent(new CustomEvent("dvi-travel-expert-preference", { detail: value }));
              } else {
                navigate(`/create-itinerary?dviPreference=${value}`);
              }
            }}
            className={cn(
              "relative flex h-[58px] w-[94px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400",
              selected === value && currentPath.startsWith("/create-itinerary")
                ? "border-fuchsia-300/40 bg-gradient-to-br from-fuchsia-600 to-violet-700 font-semibold text-white shadow-sm"
                : "border-transparent text-[#0b5fc8] hover:border-white/20 hover:bg-white/10"
            )}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/10">
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            </span>
            <span className="w-full min-w-0 whitespace-normal break-words text-center text-[11px] font-semibold leading-[1.18]">{label}</span>
          </ModeButton>
        );
      })}
    </>
  );
}

export const Sidebar = ({ mobileOpen, onMobileToggle, collapsed: collapsedProp, onCollapsedChange, horizontalDesktop = false }: SidebarProps) => {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const currentPath = routeLocation.pathname.toLowerCase();
  const itineraryDetailSource = new URLSearchParams(routeLocation.search).get("dviFrom")?.toLowerCase();
  const isItineraryPageActive = (item: MenuItem) => {
    if (item.id === "latest-itinerary") return currentPath === "/latest-itinerary" ||
      (currentPath.startsWith("/itinerary-details/") && itineraryDetailSource === "latest");
    if (item.id === "confirmed-itinerary") return currentPath === "/confirmed-itinerary" ||
      currentPath.startsWith("/confirmed-itinerary/") ||
      (currentPath.startsWith("/itinerary-details/") && itineraryDetailSource === "confirmed");
    return false;
  };

  const [openParentId, setOpenParentId] = useState<string | null>(null);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const collapsed = collapsedProp !== undefined ? collapsedProp : localCollapsed;
  const setCollapsed = (v: boolean) => { setLocalCollapsed(v); onCollapsedChange?.(v); };
  const [sidebarWalletAmount, setSidebarWalletAmount] =
  useState<number>(0);

const [
  agentBrandingProfile,
  setAgentBrandingProfile,
] =
  useState<AgentBrandingProfile | null>(
    null,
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
  } catch (error: unknown) {
    toast.error(
      (error instanceof Error ? error.message : undefined) ||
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
  } catch (error: unknown) {
    toast.error(
      (error instanceof Error ? error.message : undefined) ||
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
const isTravelExpertNav = isTravelExpertUIAccount(user);


const isStaff =
  role === USER_ROLES.STAFF;

const isVendor =
  role === USER_ROLES.VENDOR;

const isAgent =
  role === USER_ROLES.AGENT;

const isTravelExpert = isTravelExpertNav;

const agentName = String(
  user?.agentName ||
    user?.name ||
    user?.fullName ||
    "",
).trim();

const agentCompanyName = String(
  user?.companyName || "",
).trim();
const profileName = String(
  role === USER_ROLES.VEHICLE_AGENT
    ? "DVI Demo Itinerary Agent"
    : isAgent
      ? agentName ||
        agentCompanyName ||
        "Agent"
      : user?.name ||
        user?.fullName ||
        (
          isTravelExpert
            ? "Travel Expert"
            : isStaff
              ? "Staff"
              : "AdminDvi"
        ),
);

const profileRoleLabel =
  role === USER_ROLES.ADMIN
    ? "Super Admin"
    : isTravelExpert
      ? "Travel Expert"
      : isStaff
        ? "Staff"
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

const sidebarSiteLogo =
  isAgent
    ? resolveAgentLogo(
        liveAgentSiteLogo,
      )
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

const profileInitial =
  profileName.trim().charAt(0).toUpperCase() || "U";

  useEffect(() => {
    const loadSidebarWallet = async () => {
      if (role !== USER_ROLES.AGENT) return;

      try {
        const agentId = getAgentId();

        if (!agentId) return;

        const data = await walletService.getWallet(
          Number(agentId),
        );

        setSidebarWalletAmount(
          data.summary.cashWalletBalance || 0,
        );
      } catch (error) {
        console.error(
          "Failed to load sidebar wallet amount:",
          error,
        );
      }
    };

    loadSidebarWallet();
  }, [role]);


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

    setAgentBrandingProfile(
      profile,
    );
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

if (isVendor) {
  return [
    "dashboard",
    "download-packages",
    "confirmed-itinerary",
    "accounts",
    "vendor-dashboard",
    "my-bank-details",
    "vendor-management",
    "hotspot",
    "locations",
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

const filteredMenuItems =
  filterMenuItemsForStaff(
    vendorScopedMenuItems,
    user,
  );

const horizontalMenuItems = buildTravelExpertVisibleNavigation(
  vendorScopedMenuItems,
  filteredMenuItems,
  isTravelExpertNav,
  (path) => canCurrentUserAccessRoute(path, user),
);

const getMenuItemTitle = (
  item: MenuItem,
) => {
  /* DVI_NON_TE_STAGING_UI_SCOPE_20261027_SIDEBAR: classic menu labels for other roles only. */
  if (!isTravelExpertNav && item.id === "smart-booking") return "Smart Booking";
  if (!isTravelExpertNav && item.id === "hotels") return "Hotels";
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
<div className="flex items-center justify-between px-4 py-4 border-b">
  <div className="flex min-w-0 items-center gap-3">
{isAgent ? (
  sidebarSiteLogo && (
    <img
      src={sidebarSiteLogo}
      alt="Site Logo"
      className="h-8 max-w-[80px] object-contain"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  )
) : (
  sidebarBrandLogo && (
    <img
      src={sidebarBrandLogo}
      alt={sidebarBrandName}
      className="h-8 max-w-[110px] object-contain"
    />
  )
)}
  {!collapsed && (
    <span className="truncate font-semibold text-lg">
      {sidebarBrandName}
    </span>
  )}
</div>

  <button
    onClick={() => setCollapsed(!collapsed)}
    className="w-6 h-6 rounded-full border flex items-center justify-center text-xs hover:bg-gray-100"
  >
    ●
  </button>
</div>

      {/* MENU */}
      <nav data-sidebar-nav className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1 px-2">
          {filteredMenuItems.map((item) => {
            const Icon = (!isTravelExpertNav && item.id === "hotels") ? FileText : item.icon;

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
                          <NavLink to={child.path} className={({ isActive }) => cn("block py-1 pl-3 text-sm rounded hover:text-pink-500", isActive && "text-pink-500 font-semibold")}>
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
                      isActive && (isTravelExpertNav ? "bg-gradient-to-r from-primary to-pink-500 text-[#0b5fc8]" : "bg-gradient-to-r from-primary to-pink-500 text-white"),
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
          className="w-full border-t p-4 text-left hover:bg-gray-50 focus:outline-none"
        >
          <div className="flex items-center gap-3">
            <div className="nav-hero-logo h-14 w-14 rounded-xl bg-white object-contain p-1 shadow-sm">
              {profileInitial}
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {profileName}
              </p>

              <p className="text-xs text-pink-500">
                {profileRoleLabel}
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
    <div className={isTravelExpertNav ? "nav-hero-logo h-14 w-14 rounded-xl bg-white object-contain p-1 shadow-sm" : "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-purple-600 to-pink-500 font-semibold text-white"}>
      {profileInitial}
    </div>
  )}

  <div className="min-w-0">
    <p className="truncate text-sm font-semibold">
      {profileName}
    </p>

    <p className="text-xs text-pink-500">
      {profileRoleLabel}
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
        <SheetContent data-sidebar-shell side="left" className="w-64 p-0 md:hidden">
          <SidebarContent />
        </SheetContent>
      </Sheet>

      {horizontalDesktop && (
        <nav aria-label="DVI navigation" data-dvi-mmt-dark-topbar="true" className="hidden md:block min-w-0 w-full bg-[#142532] text-[#0b5fc8]">
          <div className="min-w-0 w-full px-1">
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto px-1 py-1" style={{ scrollbarWidth: "none" }}>
              <div data-dvi-compact-menu-fix="true" className="mr-1 flex h-[58px] w-[68px] shrink-0 items-center justify-center border-r border-white/20 pr-2" title="DVI Holidays">
                <img src={sidebarSiteLogo || sidebarBrandLogo || DVI_LOGO} alt="DVI Holidays" className="h-[52px] w-[52px] shrink-0 rounded-lg bg-white p-0.5 object-contain shadow-sm" />
              </div>
                            {horizontalMenuItems
  .filter((item) =>
    !(isTravelExpertNav && item.id === "create-itinerary") &&
    (!filteredMenuItems.some((entry) => entry.id === "settings") ||
    ![
      "hotels",
      "tbo-master-hotels",
      "axisrooms-hotels",
      "daily-moment",
      "vendor-management",
      "agent",
    ].includes(item.id))
  )
  .map((item) => {
                const Icon =
                  item.id === "create-itinerary" ? DviCreateIcon :
                  item.id === "smart-booking" ? TicketCheck :
                  item.id === "latest-itinerary" ? History :
                  item.id === "confirmed-itinerary" ? DviConfirmedIcon :
                  item.id === "hotels" ? DviHotelIcon :
                  item.icon;
                const label = getMenuItemTitle(item);
                const itemClass = "relative flex h-[58px] w-[80px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-transparent px-1 py-1 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 active:scale-[0.98]";
                const activeNavClass = "border-fuchsia-300/40 bg-gradient-to-br from-fuchsia-600 to-violet-700 font-semibold text-[#0b5fc8] shadow-sm";
                const idleNavClass = "text-[#0b5fc8]/90 hover:border-white/20 hover:bg-white/10 hover:text-[#0b5fc8]";
                const isMenuActive = Boolean(item.hasSubmenu && (
                  currentPath === item.path.toLowerCase() ||
                  currentPath.startsWith(item.path.toLowerCase() + "/") ||
                  item.children?.some((child) =>
                    currentPath === child.path.toLowerCase() ||
                    currentPath.startsWith(child.path.toLowerCase() + "/")
                  )
                ));
                const content = (
                  <>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/10">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </span>
                    <span className="w-full min-w-0 whitespace-normal break-words text-center text-[11px] font-semibold leading-[1.18]">{label}</span>
                  </>
                );
                if (item.navigationUnavailable) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled
                      aria-disabled="true"
                      aria-label={`${label} — permission required`}
                      title={`${label}: ask your administrator to enable access`}
                      className={cn(itemClass, idleNavClass, "!cursor-not-allowed !opacity-70")}
                    >
                      {content}
                    </button>
                  );
                }
                if (item.id === "dashboard" && isTravelExpertNav) {
                  return (
                    <Fragment key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === "/"}
                        className={({ isActive }) => cn(itemClass, isActive ? activeNavClass : idleNavClass)}
                      >
                        {content}
                      </NavLink>
                      <TravelExpertPreferenceNav currentPath={currentPath} navigate={navigate} />
                    </Fragment>
                  );
                }
                if (item.hasSubmenu && item.children?.length) {
                  return (
                    <DropdownMenu key={item.id}>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className={cn(itemClass, isMenuActive ? activeNavClass : idleNavClass)} aria-label={`Open ${label} menu`}>
                          {content}
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align={item.id === "settings" ? "end" : "start"} side="bottom" sideOffset={8} collisionPadding={12} className={item.id === "settings" ? "z-[3000] w-[255px] max-w-[calc(100vw-24px)] max-h-[65vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl" : "z-[3000] min-w-[200px]"}>
                        {/* DVI_SETTINGS_GROUP_NAV_V1 */}
{item.id === "settings" &&
  filteredMenuItems
    .flatMap((entry) => {
      if (entry.id === "vendor-management") {
        const chart = entry.children?.find(
          (child) => child.path === "/vehicle-availability"
        );
        return chart ? [{
          id: chart.id,
          title: "Vehicle Availability Chart",
          path: chart.path,
          icon: CarFront,
        }] : [];
      }

      return ["hotels", "daily-moment", "agent"].includes(entry.id)
        ? [{
            id: entry.id,
            title: entry.title,
            path: entry.path,
            icon: entry.icon,
          }]
        : [];
    })
    .map((entry) => {
      const MenuIcon = entry.icon;
      return (
        <DropdownMenuItem
          key={`settings-moved-${entry.id}`}
          asChild
          className="h-10 rounded-lg px-3 text-sm"
        >
          <NavLink
            to={entry.path}
            className="flex w-full cursor-pointer items-center gap-3"
          >
            <MenuIcon className="h-4 w-4 shrink-0" />
            <span>{entry.title}</span>
          </NavLink>
        </DropdownMenuItem>
      );
    })}
{item.children.map((child) => (
                          <DropdownMenuItem key={child.id} asChild>
                            <NavLink to={child.path} className="flex w-full cursor-pointer items-center gap-3">
                              {child.id === "subscription-plan" && <Crown className="h-4 w-4 shrink-0" />}
                              <span>{child.title}</span>
                            </NavLink>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  );
                }
                return (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    end={item.path === "/" || item.id === "hotels" || item.id === "axisrooms-hotels"}
                    aria-current={isTravelExpertNav && isItineraryPageActive(item) ? "page" : undefined}
                    className={({ isActive }) => cn(itemClass, isActive || (isTravelExpertNav && isItineraryPageActive(item)) ? activeNavClass : idleNavClass)}
                  >
                    {content}
                  </NavLink>
                );
              })}
            </div>
          </div>
        </nav>
      )}
      <aside
        data-sidebar-shell
        className={horizontalDesktop ? "hidden" : "hidden md:flex fixed left-0 top-0 h-screen bg-white border-r flex-col transition-all duration-300"}
        style={{ width: collapsed ? "5rem" : "16rem" }}
      >
        <SidebarContent />
      </aside>
    </>
  );
};


