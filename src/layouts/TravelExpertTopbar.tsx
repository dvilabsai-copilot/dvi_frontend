import {
  useEffect,
  useState,
} from "react";

import { Button } from "@/components/ui/button";
import {
  api,
  clearToken,
  getToken,
} from "@/lib/api";

import {
  ChevronRight,
  ExternalLink,
  Menu,
  UserCog,
  UserRound,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { getAuthenticatedRoleId, getAuthenticatedUser, isTravelExpertUIAccount } from "@/services/accessControl";
import {
  LEGACY_B2B_URL,
  LEGACY_SSO_ENABLED,
  openLegacyB2B,
} from "@/services/legacySso";
import { USER_ROLES } from "@/constants/systemRoles";
import { toast } from "sonner";

type AgentTravelExpertProfile = {
  travel_expert_id?: number | null;
  travel_expert_label?: string | null;
  travel_expert_mobile?: string | null;
};

interface TopbarProps {
  onMobileMenuToggle: () => void;
  movePageTitleBelowNav?: boolean;
  compactHorizontalHeader?: boolean;
  compactOnScroll?: boolean;
}
export const getDviPageTitle = (path: string, isAgent: boolean) => {
    if (path.includes("/transport-allocation")) return "Transport Allocation";
    if (path.includes("/smart-booking")) return "Smart Booking";
    if (path.includes("/create-itinerary")) return "Create Itinerary";
    if (path.includes("/latest-itinerary")) return "Latest Itinerary";
    if (path.includes("/confirmed-itinerary")) return "Confirmed Itinerary";
  if (path.includes("/subscription-history")) return "Subscription History";
if (path.includes("/profile")) return "Profile";
    if (path.includes("/accounts-manager")) return "Accounts Manager";
    if (path.includes("/accounts-ledger") || path.includes("/accounts-ledgers")) return "Accounts & Finance Ledger";
    if (path.includes("/accounts")) return "Accounts";
    if (path.includes("/daily-moment")) return "Daily Moment Tracker";
    if (path.includes("/vendor")) return "Vendor";
    if (path.includes("/drivers")) return "Drivers";
    if (path.includes("/vehicles")) return "Vehicles";
    if (path.includes("/guide")) return "Guide";
    if (path.includes("/activities")) return "Activity";
    if (path.includes("/activity")) return "Activity";
    if (path.includes("/hotspots")) return "Hotspot";
    if (path.includes("/hotspot")) return "Hotspot";
    if (path.includes("/hotels")) return "Hotels";
    if (path.includes("/locations")) return "Locations";
    if (path.includes("/staff")) return "Staff";
    if (path.includes("/agent")) return "Agent";
    if (path.includes("/wallet-history")) return "Wallet History";
   if (path.includes("/subscription-history")) return "Subscription History";
if (path.includes("/travel-expert-settings")) return "My Travel Expert";
if (path.includes("/profile")) return "Profile";

if (path.includes("/settings")) {
  return isAgent
    ? "Travel Agent Settings"
    : "Settings";
}
    if (path.includes("/download-packages")) return "Download Packages";
    return "Dashboard";
  };

export const Topbar = ({ onMobileMenuToggle, movePageTitleBelowNav = false, compactHorizontalHeader = false, compactOnScroll = false }: TopbarProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const authed = !!getToken();

const path = location.pathname.toLowerCase();
const isDownloadPackagesPage = path.includes("/download-packages");
const stableItineraryHeader = compactHorizontalHeader && isTravelExpertUIAccount();

const role = getAuthenticatedRoleId();
const isAgent = role === USER_ROLES.AGENT;

// TE_HEADER_LOGIN_NAME: display only the authenticated Travel Expert account.
const loggedInTravelExpert = getAuthenticatedUser();
const showLoggedInTravelExpert =
  authed &&
  compactHorizontalHeader &&
  !isDownloadPackagesPage &&
  isTravelExpertUIAccount(loggedInTravelExpert);
const loggedInTravelExpertName =
  [loggedInTravelExpert?.name, loggedInTravelExpert?.fullName]
    .map((value) => String(value ?? "").trim())
    .find(Boolean) || "Travel Expert";

const [
  travelExpertProfile,
  setTravelExpertProfile,
] = useState<AgentTravelExpertProfile | null>(
  null,
);

const pageTitle = getDviPageTitle(path, isAgent);

useEffect(() => {
  if (!isAgent) {
    setTravelExpertProfile(null);
    return;
  }

  let alive = true;

  const loadTravelExpert = async () => {
    try {
      const profile =
        (await api(
          "/agents/profile",
          {
            cache: "no-store",
          },
        )) as AgentTravelExpertProfile;

      if (alive) {
        setTravelExpertProfile(
          profile,
        );
      }
    } catch (error) {
      console.error(
        "Failed to load Travel Expert details:",
        error,
      );

      if (alive) {
        setTravelExpertProfile(
          null,
        );
      }
    }
  };

  void loadTravelExpert();

  return () => {
    alive = false;
  };
}, [isAgent]);

const travelExpertName =
  String(
    travelExpertProfile
      ?.travel_expert_label ??
      "",
  ).trim();

const travelExpertMobile =
  String(
    travelExpertProfile
      ?.travel_expert_mobile ??
      "",
  ).trim();

const hasTravelExpert =
  Number(
    travelExpertProfile
      ?.travel_expert_id ??
      0,
  ) > 0 ||
  Boolean(
    travelExpertName ||
      travelExpertMobile,
  );

return (
  <div className={compactHorizontalHeader ? "bg-[#142532] text-white" : "border-b border-border bg-white/10 backdrop-blur-md"}>
    {isAgent && !isDownloadPackagesPage && (
      <div className="flex justify-center overflow-hidden bg-[#fff9fd]">
        <div className="w-full bg-[#6878d5] px-4 py-2 text-white sm:w-auto sm:min-w-[560px] sm:-skew-x-12">
          <div className="flex items-center justify-center gap-2 text-center text-sm font-semibold sm:skew-x-12 sm:text-base">
            <UserCog className="h-5 w-5 shrink-0" />

            {hasTravelExpert ? (
              <span>
                Travel Expert -{" "}
                {travelExpertName ||
                  "Not Entered"}
                {travelExpertMobile
                  ? ` - ${travelExpertMobile}`
                  : ""}
              </span>
            ) : (
              <span>
                Travel Expert - Not Assigned
              </span>
            )}
          </div>
        </div>
      </div>
    )}

    <div className={compactHorizontalHeader ? "flex items-center justify-between py-2" : "flex items-center justify-between py-4 sm:py-6"}>
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={onMobileMenuToggle}
          >
            <Menu className="h-6 w-6" />
          </Button>

          {!isDownloadPackagesPage && !movePageTitleBelowNav && (
            <h4 className="text-xl font-bold text-foreground sm:text-2xl">
              {pageTitle}
            </h4>
          )}
        </div>

        <div className="flex items-center gap-3" data-dvi-stable-header-actions={stableItineraryHeader ? "true" : undefined}>
          {/* Logged-in account name: Travel Expert header (expanded and compact) only. */}
          {showLoggedInTravelExpert && (
            <div
              data-dvi-travel-expert-name="true"
              title={`Travel Expert - ${loggedInTravelExpertName}`}
              className={`hidden min-w-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-bold shadow-sm backdrop-blur-md xl:inline-flex ${
                compactOnScroll
                  ? "max-w-[230px] border-pink-300/80 bg-pink-100/85 text-slate-800"
                  : "max-w-[270px] border-pink-200/70 bg-pink-200/35 text-white"
              }`}
            >
              <UserRound className={`h-4 w-4 shrink-0 ${compactOnScroll ? "text-pink-600" : "text-white"}`} aria-hidden="true" />
              <span className="min-w-0 truncate whitespace-nowrap">
                <span className="font-bold">Travel Expert - </span>
                {loggedInTravelExpertName}
              </span>
            </div>
          )}
          {/* DVI_NON_TE_STAGING_UI_SCOPE_20261027_TOPBAR: extra site button only for Travel Expert. */}
          {authed && role === USER_ROLES.TRAVEL_EXPERT && !isDownloadPackagesPage && (
  <a
    data-dvi-official-site="true"
    href="https://www.dvi.co.in/"
    target="_blank"
    rel="noopener noreferrer"
    className="hidden items-center gap-2 whitespace-nowrap rounded-lg border border-white/50 bg-slate-900/60 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-900/80 sm:inline-flex"
  >
    <ExternalLink className="h-4 w-4" />
    DVI Website
  </a>
)}
{authed && !isDownloadPackagesPage && (
            <a
              data-dvi-te-side-action="legacy"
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
              className={compactHorizontalHeader ? "hidden items-center gap-2 whitespace-nowrap rounded-lg border border-white/50 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-900/80 sm:inline-flex" : "hidden items-center gap-1 text-sm font-medium text-primary hover:underline sm:inline-flex"}
            >
              <ExternalLink className="h-4 w-4" />
              <span data-dvi-te-vertical-label="legacy">Old Site (B2B)</span>
            </a>
          )}

          <nav aria-label="breadcrumb" className="hidden sm:block">

            <ol className="flex items-center gap-2 text-sm">
  <li>
   <button
  type="button"
  onClick={() => navigate("/")}
  className={compactHorizontalHeader ? "flex items-center gap-1 text-xs font-semibold text-white/85 hover:text-white" : "flex items-center gap-2 font-medium text-primary hover:underline"}
>
  Dashboard
  <ChevronRight className={compactHorizontalHeader ? "h-4 w-4 text-white/50" : "h-4 w-4 text-muted-foreground"} />
</button>
  </li>
</ol>

          </nav>

          {!isDownloadPackagesPage &&
            (authed ? (
              <Button
                data-dvi-te-side-action="logout"
                variant="outline"
                size="sm"
                className={compactHorizontalHeader ? "!border-blue-600 !bg-blue-600 !text-white hover:!bg-blue-700" : "!border-blue-600 !bg-blue-600 !text-white hover:!bg-blue-700"}
                onClick={() => {
                  clearToken();
                  navigate("/login");
                }}
              >
                <span data-dvi-te-vertical-label="logout">Logout</span>
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => navigate("/login")}
              >
                Login
              </Button>
            ))}
        </div>
      </div>

     {!isDownloadPackagesPage && (
  <div className="px-4 pb-3 sm:hidden">
    <nav aria-label="breadcrumb">
      <ol className="flex items-center gap-2 text-sm">
        <li>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="font-medium text-primary hover:underline"
          >
            Dashboard 
          </button>
        </li>
      </ol>
    </nav>
  </div>
)}

    </div>
  );
};
