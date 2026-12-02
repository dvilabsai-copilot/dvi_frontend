import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { ImpersonationBanner } from "@/components/auth/ImpersonationBanner";
import { isTravelExpertUIAccount, getAuthenticatedRoleId } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";
// DVI HOTSPOT ADD HEADER V10: MainLayout creates a portal slot only for Admin/Accounts on /hotspots/new
import { MainLayout as TravelExpertMainLayout } from "./TravelExpertMainLayout";

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout = ({ children }: MainLayoutProps) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // kept for future use, currently driven by Sidebar internally via callback
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const dviHotspotRole = getAuthenticatedRoleId();
  const dviHotspotAddHeader = /^\/hotspots\/new\/?$/.test(location.pathname.toLowerCase()) &&
    (dviHotspotRole === USER_ROLES.ADMIN || dviHotspotRole === USER_ROLES.ACCOUNTS);

  const isDownloadPackagesPage =
    location.pathname.toLowerCase().includes("/download-packages");

  const shell =
    "mx-auto w-full max-w-[1920px] 2xl:max-w-[2048px] px-4 lg:px-6";

  const contentShell = isDownloadPackagesPage ? "w-full" : "w-full px-4 lg:px-6";

  if (isTravelExpertUIAccount()) return <TravelExpertMainLayout>{children}</TravelExpertMainLayout>;

  return (
    <>
      <ImpersonationBanner />
    <div className="flex min-h-screen w-full bg-background" style={{ overflowX: "clip" }}>
      {/* Reserve sidebar space only on desktop; mobile uses overlay sheet. */}
      <div
        className="hidden md:block transition-all duration-300 shrink-0"
        style={{ width: sidebarCollapsed ? "5rem" : "16rem" }}
      />

      <Sidebar
        mobileOpen={mobileMenuOpen}
        onMobileToggle={() => setMobileMenuOpen(!mobileMenuOpen)}
        collapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col min-h-screen">
        <div className={shell}>
          {dviHotspotAddHeader ? (
            <div className="flex min-w-0 items-center gap-3 border-b border-border py-3">
              <button type="button" className="rounded-md border px-3 py-2 text-sm md:hidden" onClick={() => setMobileMenuOpen(true)}>Menu</button>
              <div id="dvi-hotspot-add-header-slot" className="min-w-0 flex-1" />
            </div>
          ) : (
            <Topbar onMobileMenuToggle={() => setMobileMenuOpen(!mobileMenuOpen)} />
          )}
        </div>

        <main className="relative flex-1 min-h-0 w-full">
          <div className={contentShell}>{children}</div>
        </main>

        {!isDownloadPackagesPage && (
          <footer className="border-t border-border bg-white py-4">
            <div className={shell}>
              <div className="flex items-center justify-center text-sm text-muted-foreground">
                DVI Holidays @ {new Date().getFullYear()}
              </div>
            </div>
          </footer>
        )}
      </div>
    </div>
    </>
  );
};
