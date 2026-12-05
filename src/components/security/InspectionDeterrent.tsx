import { useEffect } from "react";
import { getToken, isImpersonationBrowserSession } from "@/lib/api";
import { getAuthenticatedRoleId, parseAuthToken } from "@/services/accessControl";
import {
  canUseInspectionShortcuts,
  installInspectionDeterrent,
  isInspectionDeterrentEnabled,
} from "./inspectionPolicy";

function canInspectNow(): boolean {
  try {
    if (isImpersonationBrowserSession()) return false;
    const token = getToken();
    const user = parseAuthToken(token) as (NonNullable<ReturnType<typeof parseAuthToken>> & { exp?: unknown }) | null;
    return canUseInspectionShortcuts(
      getAuthenticatedRoleId(user), Boolean(token), false, user?.exp,
    );
  } catch {
    // Storage unavailable or malformed token: retain the UI deterrent.
    return false;
  }
}

export function InspectionDeterrent() {
  useEffect(() => {
    if (!isInspectionDeterrentEnabled(
      window.location.hostname,
      import.meta.env.PROD,
      import.meta.env.VITE_DVI_INSPECTION_DETERRENT === "true",
    )) return;
    // Read the current identity on every attempt, including after logout,
    // same-tab role changes, token expiry and cross-tab storage changes.
    return installInspectionDeterrent(window, canInspectNow);
  }, []);
  return null;
}
