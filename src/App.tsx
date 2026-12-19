// DVI_VENDOR_OWN_CHART_ROUTE_V4
import VendorOwnAvailabilityPage from './pages/vehicle-availability/VendorOwnAvailabilityPage';
// FILE: src/App.tsx

import { useEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useParams,
  Outlet,
} from "react-router-dom";

import { InspectionDeterrent } from "@/components/security/InspectionDeterrent";
import DynamicMeta from "@/components/DynamicMeta";
import { DviJourneyOverlay } from "@/components/create-itinerary/DviJourneyOverlay";
import { getToken } from "@/lib/api";
import { useAgentSessionMonitor } from "@/hooks/useAgentSessionMonitor";
import {
  canCurrentUserAccessRoute,
  getAuthenticatedRoleId,
  getAuthenticatedUser,
} from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";

import { MainLayout } from "./layouts/MainLayout";
import Dashboard from "./pages/Dashboard";
import { ErrorBoundary } from "@/pages/itinerary-details/components/ErrorBoundary";
import { RoleScopedCreateItinerary } from "./pages/CreateItinerary/RoleScopedCreateItinerary";
import { LatestItinerary } from "./pages/LatestItinerary";
import { ConfirmedItineraries } from "./pages/ConfirmedItineraries";
// DVI_VENDOR_CONFIRMED_DETAIL_V4
import { VendorConfirmedItineraryView } from './pages/vendor/VendorConfirmedItineraryView';
import BookActivitiesPage from "./pages/book-activities/BookActivitiesPage";
import { CancelledItineraries } from "./pages/CancelledItineraries";
import { AccountsManager } from "./pages/accounts/AccountsManager";
import { AccountsOverview } from "./pages/accounts/AccountsOverview";
import { AccountsSearchBooking } from "./pages/accounts/AccountsSearchBooking";
import { AccountsInvoices } from "./pages/accounts/AccountsInvoices";
import { AccountsVendorBills } from "./pages/accounts/AccountsVendorBills";
import { AccountsPayments } from "./pages/accounts/AccountsPayments";
import { AccountsLedgers } from "./pages/accounts/AccountsLedgers";
import AccountsTransporterLedger from "./pages/accounts/AccountsTransporterLedger";
import { AccountsGst } from "./pages/accounts/AccountsGst";
import { AccountsReports } from "./pages/accounts/AccountsReports";
import { AccountsSync } from "./pages/accounts/AccountsSync";
import { AccountsSettings } from "./pages/accounts/AccountsSettings";
import "./App.css";
import NotFound from "./pages/NotFound";
import Restricted from "./pages/Restricted";
import { AccountsLedger } from "./pages/accounts/AccountsLedger";
import Hotels from "./pages/Hotels";
import AxisroomsHotelsPage from "./pages/AxisroomsHotels";
import TboMasterHotels from "./pages/TboMasterHotels";
import TboMasterHotelDetail from "./pages/TboMasterHotelDetail";
import Login from "./pages/Login";
import EmailLogin from "./pages/EmailLogin";
import PartnerRegistration from "./pages/PartnerRegistration";
import PartnerActivation from "./pages/PartnerActivation";
import SupplierVoucherPage from "./pages/SupplierVoucherPage";
import { voucherPreviewPath } from "@/lib/voucher-preview-path";
import HotelForm from "./pages/hotel-form/HotelForm";
import { DailyMomentTracker } from "./pages/daily-moment-tracker/DailyMomentTracker";
import DailyMomentDayView from "./pages/daily-moment-tracker/DailyMomentDayView";
import { fetchDriverAssignmentShareDetails } from "@/services/dailyMomentTracker";
import VendorsPage from "./pages/vendor/VendorsPage";
import VendorFormPage from "./pages/vendor/VendorFormPage";
import DriversPage from "./pages/drivers/DriversPage";
import DriverFormPage from "./pages/drivers/DriverFormPage";
import DriverViewPage from "./pages/drivers/DriverViewPage";
import VehicleAvailabilityPage from "./pages/vehicle-availability/VehicleAvailabilityPage";
import TransportAllocationPage from "./pages/transport-allocation/TransportAllocationPage";
import { ItineraryDetailsRouter } from "./pages/ItineraryDetailsRouter";
import HotspotList from "./pages/hotspot/HotspotList";
import SightseeingTemplates from "./pages/hotspot/SightseeingTemplates";
import DestinationIntelligence from "./pages/hotspot/DestinationIntelligence";
import HotspotForm from "./pages/hotspot/HotspotForm";
import HotspotPreview from "./pages/hotspot/HotspotPreview";
import ParkingChargeBulkImport from "./pages/hotspot/ParkingChargeBulkImport";
import HotspotDistanceCacheList from "./pages/hotspot/HotspotDistanceCacheList";
import HotspotDistanceCacheForm from "./pages/hotspot/HotspotDistanceCacheForm";
import ActivityForm from "./pages/activity/ActivityForm";
import ActivityListPage from "./pages/activity/ActivityListPage";
import GuideListPage from "./pages/guide/GuideListPage";
import GuideFormPage from "./pages/guide/GuideFormPage";
import GuidePreview from "./pages/guide/GuidePreview";
import ActivityPreviewPage from "./pages/activity/ActivityPreviewPage";
import LocationsPage from "./pages/locations/LocationsPage";
import BetweenHotspotsPage from "./pages/locations/BetweenHotspotsPage";
import TollChargePage from "./pages/locations/TollChargePage";
import LocationsPreviewPage from "./pages/locations/LocationsPreviewPage";
import VehicleRouteRestrictionsPage from "./pages/locations/VehicleRouteRestrictionsPage";
import StaffListPage from "./pages/staff/StaffListPage";
import StaffFormPage from "./pages/staff/StaffFormPage";
import OperationPanel from "./pages/OperationPanel";
import StaffPreviewPage from "./pages/staff/StaffPreviewPage";
import AgentListPage from "./pages/agent/AgentListPage";
import AgentFormPage from "./pages/agent/AgentFormPage";
import AgentPreviewPage from "./pages/agent/AgentPreviewPage";
import Profile from "./pages/agent/Profile";
import WalletHistory from "./pages/agent/WalletHistory";
import SubscriptionHistory from "./pages/agent/SubscriptionHistory";
import PaymentSuccess from "./pages/PaymentSuccess";
import DownloadPackages from "./pages/agent/DownloadPackages";
import PdfPreviewPage from "./pages/PdfPreviewPage";
import PublicItineraryPage from "./pages/PublicItineraryPage";
import HotelBlockResponsePage from "./pages/HotelBlockResponsePage";
import HotelVoucherConfirmationPage from "./pages/HotelVoucherConfirmationPage";
import HotelAdminDashboard from "./pages/HotelAdmin/HotelAdminDashboard";
import HotelAdminHotels from "./pages/HotelAdmin/HotelAdminHotels";
import HotelAdminUsers from "./pages/HotelAdmin/HotelAdminUsers";
import HotelAdminPermissions from "./pages/HotelAdmin/HotelAdminPermissions";
import HotelAdminHotelDetails from "./pages/HotelAdmin/HotelAdminHotelDetails";
import HotelAdminRooms from "./pages/HotelAdmin/HotelAdminRooms";
import HotelAdminRates from "./pages/HotelAdmin/HotelAdminRates";
import HotelAdminAvailability from "./pages/HotelAdmin/HotelAdminAvailability";
import HotelAdminBookings from "./pages/HotelAdmin/HotelAdminBookings";
import HotelAdminShell from "./pages/HotelAdmin/HotelAdminShell";
import HotelAdminHotelForm from "./pages/HotelAdmin/HotelAdminHotelForm";
import ImpersonationEntry from "./pages/ImpersonationEntry";

import PricebookExportPage from "./pages/pricebook-export/PricebookExportPage";
import { GlobalSettingsPage } from "./pages/Settings/GlobalSettings";
import { AgentAdvertisementsPage } from "./pages/Settings/AgentAdvertisementsPage";
import { CitiesPage } from "./pages/Settings/cities/Citiespage";
import { HotelCategoryPage } from "./pages/Settings/HotelCategory";
import { HolidaysPage } from "./pages/Settings/Holidays";
import { GstSettingsPage } from "./pages/Settings/GstSettings/GstSettings";
import { InbuiltAmenitiesPage } from "./pages/Settings/InbuiltAmenities/InbuiltAmenities";
import { VehicleTypePage } from "./pages/Settings/VehicleType/VehicleType";
import { LanguagePage } from "./pages/Settings/Language/Language";
import { RolePermissionFormPage } from "./pages/Settings/RolePermission/RolePermissionFormPage";
import { RolePermissionListPage } from "./pages/Settings/RolePermission/RolePermissionListPage";
import { AgentSubscriptionPlanFormPage } from "./pages/Settings/agent-subscription-plan/AgentSubscriptionPlanFormPage";
import { AgentSubscriptionPlanListPage } from "./pages/Settings/agent-subscription-plan/AgentSubscriptionPlanListPage";
import { AgentSubscriptionPlanPreviewPage } from "./pages/Settings/agent-subscription-plan/AgentSubscriptionPlanPreviewPage";

import VendorMyBankPage from "./pages/vendor/VendorMyBankPage";

// ── Deep-link helpers: /hotels/:id/<tab> → /hotels/:id/edit?tab=<tab> ──
const RoomsRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/hotels/${id}/edit?tab=rooms`} replace />;
};
const AmenitiesRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/hotels/${id}/edit?tab=amenities`} replace />;
};
const PriceBookRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/hotels/${id}/edit?tab=pricebook`} replace />;
};
const ReviewsRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/hotels/${id}/edit?tab=reviews`} replace />;
};
const PreviewRedirect = () => {
  const { id } = useParams();
  return <Navigate to={`/hotels/${id}/edit?tab=preview`} replace />;
};

// DVI_VENDOR_WIZARD_LANDING_V1: Only Vendor users see their own existing six-step wizard.
const VendorWizardLanding = () => {
  if (getAuthenticatedRoleId() !== USER_ROLES.VENDOR) return <VendorsPage />;
  const identity = getAuthenticatedUser() as {
    vendorId?: string | number;
    vendor_id?: string | number;
  } | null;
  const vendorId = Number(identity?.vendorId ?? identity?.vendor_id ?? 0);
  if (!Number.isSafeInteger(vendorId) || vendorId <= 0) {
    return (
      <div role="alert" className="m-6 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        Your Vendor login has no valid linked vendor ID. Sign out and log in using the active linked Vendor account. No other vendors will be loaded.
      </div>
    );
  }
  return <VendorFormPage ownVendorId={vendorId} />;
};

/**
 * Auth guard: blocks all protected routes when no token is present.
 */
const RequireAuth = () => {
  const token = getToken();
  const impersonationSession = typeof window !== "undefined" && window.sessionStorage.getItem("dvi.impersonation.active") === "1";
  const location = useLocation();
  useAgentSessionMonitor(token, impersonationSession);

  if (!token && !impersonationSession) {
    return <Navigate to="/login" replace state={{ returnTo: voucherPreviewPath(location.pathname) }} />;
  }

  if ((location.pathname === "/" || location.pathname === "/restricted") &&
      getAuthenticatedRoleId() === USER_ROLES.OPERATION) {
    return <Navigate to="/operation" replace />;
  }

  if (
    !canCurrentUserAccessRoute(location.pathname)
  ) {
    return (
      <Navigate
        to="/restricted"
        replace
        state={{
          from: location.pathname,
        }}
      />
    );
  }

  return <Outlet />;
};

const DriverDailyMomentRedirect = () => {
  const { driverAssignmentId } = useParams<{
    driverAssignmentId: string;
  }>();

  const [planId, setPlanId] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const assignmentId = Number(driverAssignmentId || 0);

    if (!assignmentId) {
      setError("Invalid driver assignment ID.");
      return;
    }

    let cancelled = false;

    fetchDriverAssignmentShareDetails(assignmentId)
      .then((result) => {
        if (cancelled) return;

        const resolvedPlanId = Number(result.itineraryPlanId || 0);

        if (!resolvedPlanId) {
          setError("Itinerary plan was not found.");
          return;
        }

        setPlanId(resolvedPlanId);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || "Unable to load shared trip.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [driverAssignmentId]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!planId) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-sm text-slate-600">
          Loading Daily Moment…
        </div>
      </div>
    );
  }

  return (
    <Navigate
      to={`/daily-moment/public/${planId}?driverAssignmentId=${encodeURIComponent(
        String(driverAssignmentId || ""),
      )}`}
      replace
    />
  );
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />

      <BrowserRouter
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true,
        }}
      >
        <InspectionDeterrent />
        <DynamicMeta />
        <DviJourneyOverlay />

        <ErrorBoundary>
        <Routes>
      {/* Public */}
<Route path="/login" element={<Login />} />
<Route path="/email-login" element={<EmailLogin />} />
<Route path="/partner-registration" element={<PartnerRegistration />} />
<Route path="/partner-activation" element={<PartnerActivation />} />
<Route path="/partner-activation/:token" element={<PartnerActivation />} />
<Route path="/supplier-voucher" element={<SupplierVoucherPage />} />
<Route path="/pdf-preview/invoice/:id" element={<PdfPreviewPage />} />
<Route path="/impersonation/entry" element={<ImpersonationEntry />} />

<Route
  path="/view-itinerary/:token"
  element={<PublicItineraryPage />}
/>

<Route
  path="/hotel/block-response/:token"
  element={<HotelBlockResponsePage />}
/>
<Route path="/hotel/voucher-confirmation/:token" element={<HotelVoucherConfirmationPage />} />

<Route
  path="/daily-moment/driver/:driverAssignmentId"
  element={<DriverDailyMomentRedirect />}
/>
<Route
  path="/daily-moment/public/:id"
  element={<DailyMomentDayView />}
/>

{/* All routes below require auth */}
<Route element={<RequireAuth />}>
  <Route path="/operation" element={<MainLayout><OperationPanel /></MainLayout>} />
  <Route
    path="/restricted"
    element={<Restricted />}
  />


 <Route
          path="/"
          element={
            <ErrorBoundary>
              <MainLayout>
                <Dashboard />
              </MainLayout>
            </ErrorBoundary>
          }
        />

<Route
  path="/vendor-dashboard"
  element={
    <MainLayout>
      <Dashboard />
    </MainLayout>
  }
/>

<Route
  path="/create-itinerary"
              element={
                <MainLayout>
                  <RoleScopedCreateItinerary />
                </MainLayout>
              }
            />
            <Route
              path="/smart-booking"
              element={
                <MainLayout>
                  <RoleScopedCreateItinerary pageMode="smart-booking" />
                </MainLayout>
              }
            />
            <Route
                  path="/download-packages"
                  element={
                    <MainLayout>
                      <DownloadPackages />
                    </MainLayout>
                  }
                />
            <Route
              path="/latest-itinerary"
              element={
                <MainLayout>
                  <LatestItinerary />
                </MainLayout>
              }
            />
            <Route
              path="/confirmed-itinerary"
              element={
                <MainLayout>
                  <ConfirmedItineraries />
                </MainLayout>
              }
            />
            <Route
              path="/book-activities"
              element={
                <MainLayout>
                  <BookActivitiesPage />
                </MainLayout>
              }
            />
            <Route
              path="/confirmed-itinerary/:id"
              element={
                <MainLayout>
                  {getAuthenticatedRoleId(getAuthenticatedUser()) === USER_ROLES.VENDOR ? <VendorConfirmedItineraryView /> : <ItineraryDetailsRouter />}
                </MainLayout>
              }
            />
            <Route
              path="/cancelled-itinerary"
              element={
                <MainLayout>
                  <CancelledItineraries />
                </MainLayout>
              }
            />
            <Route
              path="/itinerary-details/:id"
              element={
                <MainLayout>
                  <ItineraryDetailsRouter />
                </MainLayout>
              }
            />
         <Route path="/pdf-preview/voucher/:id" element={<PdfPreviewPage />} />
<Route path="/pdf-preview/travel-voucher/:id" element={<PdfPreviewPage />} />
<Route path="/pdf-preview/hotel-voucher/:id" element={<PdfPreviewPage />} />
<Route path="/pdf-preview/pluck-card/:id" element={<PdfPreviewPage />} />

            <Route
              path="/accounts-overview"
              element={
                <MainLayout>
                  <AccountsOverview />
                </MainLayout>
              }
            />
            <Route
              path="/accounts-search-booking"
              element={
                <MainLayout>
                  <AccountsSearchBooking />
                </MainLayout>
              }
            />
            <Route
              path="/accounts-invoices"
              element={
                <MainLayout>
                  <AccountsInvoices />
                </MainLayout>
              }
            />
            <Route
              path="/accounts-vendor-bills"
              element={
                <MainLayout>
                  <AccountsVendorBills />
                </MainLayout>
              }
            />
            <Route
              path="/accounts-payments"
              element={
                <MainLayout>
                  <AccountsPayments />
                </MainLayout>
              }
            />
            <Route path="/accounts-transporter-ledger" element={<MainLayout><AccountsTransporterLedger /></MainLayout>} />
            <Route
              path="/accounts-ledgers"
              element={
                <MainLayout>
                  <AccountsLedgers />
                </MainLayout>
              }
            />
            <Route
              path="/accounts-gst"
              element={
                <MainLayout>
                  <AccountsGst />
                </MainLayout>
              }
            />
            <Route path="/accounts-reports" element={<MainLayout><AccountsReports /></MainLayout>} />
            <Route path="/accounts-sync" element={<MainLayout><AccountsSync /></MainLayout>} />
            <Route path="/accounts-settings" element={<MainLayout><AccountsSettings /></MainLayout>} />
            <Route
              path="/accounts-manager"
              element={
                <MainLayout>
                  <AccountsManager />
                </MainLayout>
              }
            />
            <Route
              path="/accounts-ledger"
              element={
                <MainLayout>
                  <AccountsLedger />
                </MainLayout>
              }
            />

            {/* Daily Moment */}
            <Route
              path="/daily-moment-tracker"
              element={
                <MainLayout>
                  <DailyMomentTracker />
                </MainLayout>
              }
            />
            <Route
              path="/daily-moment"
              element={
                <MainLayout>
                  <DailyMomentTracker />
                </MainLayout>
              }
            />
            <Route
              path="/daily-moment/day-view/:planId/:routeId"
              element={
                <MainLayout>
                  <DailyMomentDayView />
                </MainLayout>
              }
            />
            {/* Hotel Administration */}
            <Route
              path="/hotel-admin"
              element={<HotelAdminShell />}
            >
              <Route
                index
                element={
                  <Navigate
                    to="/hotel-admin/dashboard"
                    replace
                  />
                }
              />

              <Route
                path="dashboard"
                element={<HotelAdminDashboard />}
              />

              <Route
                path="hotels"
                element={<HotelAdminHotels />}
              />

              <Route
                path="hotels/new"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id/edit"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id/rooms"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id/amenities"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id/pricebook"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id/reviews"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotels/:id/preview"
                element={<HotelAdminHotelForm />}
              />

              <Route
                path="hotel-details"
                element={<HotelAdminHotelDetails />}
              />

              <Route
                path="rooms"
                element={<HotelAdminRooms />}
              />

              <Route
                path="rates"
                element={<HotelAdminRates />}
              />

              <Route
                path="availability"
                element={<HotelAdminAvailability />}
              />

              <Route
                path="bookings"
                element={<HotelAdminBookings />}
              />

              <Route
                path="users"
                element={<HotelAdminUsers />}
              />

              <Route
                path="permissions"
                element={<HotelAdminPermissions />}
              />
            </Route>


            {/* Hotels */}
            <Route
              path="/hotels"
              element={
                <MainLayout>
                  <Hotels />
                </MainLayout>
              }
            />
            <Route
              path="/hotels/axisrooms"
              element={
                <MainLayout>
                  <AxisroomsHotelsPage />
                </MainLayout>
              }
            />
            <Route path="/hotels/tbo-master" element={<MainLayout><TboMasterHotels /></MainLayout>} />
            <Route path="/hotels/tbo-master/:code" element={<MainLayout><TboMasterHotelDetail /></MainLayout>} />
            <Route
              path="/hotels/new"
              element={
                <MainLayout>
                  <HotelForm />
                </MainLayout>
              }
            />
            <Route
              path="/hotels/:id/edit"
              element={
                <MainLayout>
                  <HotelForm />
                </MainLayout>
              }
            />
            <Route
              path="/hotels/:id"
              element={
                <MainLayout>
                  <HotelForm />
                </MainLayout>
              }
            />
            <Route path="/hotels/:id/rooms" element={<RoomsRedirect />} />
            <Route path="/hotels/:id/amenities" element={<AmenitiesRedirect />} />
            <Route path="/hotels/:id/pricebook" element={<PriceBookRedirect />} />
            <Route path="/hotels/:id/reviews" element={<ReviewsRedirect />} />
            <Route path="/hotels/:id/preview" element={<PreviewRedirect />} />


            {/* Vendor */}
            <Route
              path="/my-bank-details"
              element={
                <MainLayout>
                  <VendorMyBankPage />
                </MainLayout>
              }
            />

            <Route
              path="/vendor"

              element={
                <MainLayout>
                  <VendorWizardLanding />
                </MainLayout>
              }
            />
            <Route
              path="/vendor/new"
              element={
                <MainLayout>
                  <VendorFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/vendor/:id"
              element={
                <MainLayout>
                  <VendorFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/vendor/:id/edit"
              element={
                <MainLayout>
                  <VendorFormPage />
                </MainLayout>
              }
            />

            {/* Drivers */}
            <Route
              path="/drivers"
              element={
                <MainLayout>
                  <DriversPage />
                </MainLayout>
              }
            />
            <Route
              path="/driver"
              element={
                <MainLayout>
                  <DriversPage />
                </MainLayout>
              }
            />
            <Route
              path="/drivers/new"
              element={
                <MainLayout>
                  <DriverFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/driver/new"
              element={
                <MainLayout>
                  <DriverFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/drivers/create"
              element={
                <MainLayout>
                  <DriverFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/driver/create"
              element={
                <MainLayout>
                  <DriverFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/drivers/:id/edit"
              element={
                <MainLayout>
                  <DriverFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/driver/:id/edit"
              element={
                <MainLayout>
                  <DriverFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/drivers/:id"
              element={
                <MainLayout>
                  <DriverViewPage />
                </MainLayout>
              }
            />
            <Route
              path="/driver/:id"
              element={
                <MainLayout>
                  <DriverViewPage />
                </MainLayout>
              }
            />

            {/* Vehicle Availability */}
            <Route
              path="/vehicle-availability"
              element={
                <MainLayout>
                  {getAuthenticatedRoleId() === USER_ROLES.VENDOR ? <VendorOwnAvailabilityPage /> : <VehicleAvailabilityPage />}
                </MainLayout>
              }
            />

            {/* Transport Allocation */}
            <Route
              path="/transport-allocation"
              element={
                <MainLayout>
                  <TransportAllocationPage />
                </MainLayout>
              }
            />

            {/* Hotspots */}
            <Route path="/sightseeing-templates" element={<MainLayout><SightseeingTemplates /></MainLayout>} />
            <Route path="/destination-intelligence" element={<MainLayout><DestinationIntelligence /></MainLayout>} />
            <Route
              path="/hotspots"
              element={
                <MainLayout>
                  <HotspotList />
                </MainLayout>
              }
            />
            <Route
              path="/hotspots/new"
              element={
                <MainLayout>
                  <HotspotForm />
                </MainLayout>
              }
            />
            <Route
              path="/hotspots/:id/edit"
              element={
                <MainLayout>
                  <HotspotForm />
                </MainLayout>
              }
            />
            <Route
              path="/hotspots/:id/preview"
              element={
                <MainLayout>
                  <HotspotPreview />
                </MainLayout>
              }
            />

            {/* Hotspot Distance Cache */}
            <Route
              path="/hotspot-distance-cache"
              element={
                <MainLayout>
                  <HotspotDistanceCacheList />
                </MainLayout>
              }
            />
            <Route
              path="/hotspot-distance-cache/new"
              element={
                <MainLayout>
                  <HotspotDistanceCacheForm />
                </MainLayout>
              }
            />
            <Route
              path="/hotspot-distance-cache/:id/edit"
              element={
                <MainLayout>
                  <HotspotDistanceCacheForm />
                </MainLayout>
              }
            />

            {/* Activities */}
            <Route
              path="/activities"
              element={
                <MainLayout>
                  <ActivityListPage />
                </MainLayout>
              }
            />
            <Route
              path="/activities/new"
              element={
                <MainLayout>
                  <ActivityForm />
                </MainLayout>
              }
            />
            <Route
              path="/activities/:id/edit"
              element={
                <MainLayout>
                  <ActivityForm />
                </MainLayout>
              }
            />
            <Route
              path="/activities/:id/preview"
              element={
                <MainLayout>
                  <ActivityPreviewPage />
                </MainLayout>
              }
            />

            <Route path="/wallet" element={<MainLayout><WalletHistory /></MainLayout>} />
            <Route path="/wallet-history" element={<MainLayout><WalletHistory /></MainLayout>} />
            {/* Staff */}
            <Route
              path="/staff"
              element={
                <MainLayout>
                  <StaffListPage />
                </MainLayout>
              }
            />
            <Route
              path="/staff/new"
              element={
                <MainLayout>
                  <StaffFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/staff/:id/edit"
              element={
                <MainLayout>
                  <StaffFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/staff/:id/preview"
              element={
                <MainLayout>
                  <StaffPreviewPage />
                </MainLayout>
              }
            />

            {/* Agent */}
            <Route
              path="/agent"
              element={
                <MainLayout>
                  <AgentListPage />
                </MainLayout>
              }
            />
            <Route
              path="/agent/:id/preview/"
              element={
                <MainLayout>
                  <AgentPreviewPage />
                </MainLayout>
              }
            />
            <Route
              path="/agent/:id/edit"
              element={
                <MainLayout>
                  <AgentFormPage />
                </MainLayout>
              }
            />
<Route
  path="/travel-expert-settings"
  element={
    <Navigate
      to="/"
      replace
    />
  }
/>

<Route
  path="/profile"
  element={
    <MainLayout>
      <Profile />
    </MainLayout>
  }
/>
            <Route
              path="/wallet-history"
              element={
                <MainLayout>
                  <WalletHistory />
                </MainLayout>
              }
            />
            <Route
              path="/subscription-history"
              element={
                <MainLayout>
                  <SubscriptionHistory />
                </MainLayout>
              }
            />
            <Route
              path="/payments/success"
              element={
                <MainLayout>
                  <PaymentSuccess />
                </MainLayout>
              }
            />

            {/* Guide */}
            <Route
              path="/guide"
              element={
                <MainLayout>
                  <GuideListPage />
                </MainLayout>
              }
            />
            <Route
              path="/guide/new"
              element={
                <MainLayout>
                  <GuideFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/guide/:id/edit"
              element={
                <MainLayout>
                  <GuideFormPage />
                </MainLayout>
              }
            />
            <Route
              path="/guide/:id/preview"
              element={
                <MainLayout>
                  <GuidePreview />
                </MainLayout>
              }
            />

            {/* Parking Charge Bulk Import */}
            <Route
              path="/parking-charge-bulk-import"
              element={
                <MainLayout>
                  <ParkingChargeBulkImport />
                </MainLayout>
              }
            />

            {/* Locations */}
            <Route
              path="/locations"
              element={
                <MainLayout>
                  <LocationsPage />
                </MainLayout>
              }
            />

    <Route
      path="/locations/between-hotspots"
              element={
                <MainLayout>
                  <BetweenHotspotsPage />
                </MainLayout>
              }
    />

    <Route
      path="/locations/vehicle-route-restrictions"
      element={
        <MainLayout>
          <VehicleRouteRestrictionsPage />
        </MainLayout>
      }
    />

    <Route
      path="/locations/cities"
      element={
        <MainLayout>
          <CitiesPage />
        </MainLayout>
      }
    />

            <Route
              path="/toll-charge"
              element={
                <MainLayout>
                  <TollChargePage />
                </MainLayout>
              }
            />

            {/* Locations Preview */}
            <Route
              path="/locations/:id/preview"
              element={
                <MainLayout>
                  <LocationsPreviewPage />
                </MainLayout>
              }
            />

            {/* Pricebook Export */}
            <Route
              path="/pricebook-export"
              element={
                <MainLayout>
                  <PricebookExportPage />
                </MainLayout>
              }
            />

            {/* Settings */}
            <Route path="/settings/advertisements" element={<MainLayout><AgentAdvertisementsPage /></MainLayout>} />
            <Route
              path="/settings/global"
              element={
                <MainLayout>
                  <GlobalSettingsPage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/cities"
              element={
                <MainLayout>
                  <CitiesPage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/hotel-category"
              element={
                <MainLayout>
                  <HotelCategoryPage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/holidays"
              element={
                <MainLayout>
                  <HolidaysPage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/gst"
              element={
                <MainLayout>
                  <GstSettingsPage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/amenities"
              element={
                <MainLayout>
                  <InbuiltAmenitiesPage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/vehicle-type"
              element={
                <MainLayout>
                  <VehicleTypePage />
                </MainLayout>
              }
            />
            <Route
              path="/settings/language"
              element={
                <MainLayout>
                  <LanguagePage />
                </MainLayout>
              }
            />

            {/* Role Permission */}
            <Route
              path="/settings/role-permission"
              element={
                <MainLayout>
                  <RolePermissionListPage />
                </MainLayout>
              }
            />
            <Route
              path="/role-permission/new"
              element={
                <MainLayout>
                  <RolePermissionFormPage />
                </MainLayout>
              }
            />
                        <Route
              path="/role-permission/:id/edit"
              element={
                <MainLayout>
                  <RolePermissionFormPage />
                </MainLayout>
              }
            />

            { /* Agent Subscription Plan */}
            <Route
              path="/settings/subscription-plan"
              element={
                <MainLayout>
                  <AgentSubscriptionPlanListPage />
                </MainLayout>
              }
            />

            <Route
              path="/agent-subscription-plan/new"
              element={
                <MainLayout>
                  <AgentSubscriptionPlanFormPage />
                </MainLayout>
              }
            />

            <Route
              path="/agent-subscription-plan/:id/edit"
              element={
                <MainLayout>
                  <AgentSubscriptionPlanFormPage />
                </MainLayout>
              }
            />

            <Route
              path="/agent-subscription-plan/:id/preview"
              element={
                <MainLayout>
                  <AgentSubscriptionPlanPreviewPage />
                </MainLayout>
              }
            />
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </ErrorBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
