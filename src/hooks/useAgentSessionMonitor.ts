import { useEffect } from "react";
import { api, getToken } from "@/lib/api";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { USER_ROLES } from "@/constants/systemRoles";

// Only Agent dashboards poll. Never overlap requests or log users out on network errors.
export function useAgentSessionMonitor(token: string, impersonationSession: boolean) {
  const role = getAuthenticatedRoleId();
  useEffect(() => {
    if ((!token && !impersonationSession) || (role !== USER_ROLES.AGENT && role !== USER_ROLES.VEHICLE_AGENT)) return;
    let stopped = false;
    let inFlight: AbortController | null = null;
    let timer: number | undefined;
    const check = async () => {
      if (stopped || inFlight || document.visibilityState === "hidden") return;
      if (!impersonationSession && getToken() !== token) {
        if (!getToken()) window.location.replace("/login");
        return;
      }
      const controller = new AbortController();
      inFlight = controller;
      timer = window.setTimeout(() => controller.abort(), 8000);
      try {
        await api("/auth/session-status", { cache: "no-store", signal: controller.signal });
      } catch {
        // The shared api() handles authoritative 401. A timeout or 5xx is not a logout.
      } finally {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
        inFlight = null;
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (!impersonationSession && (event.key === "accessToken" || event.key === null) && !getToken()) {
        window.location.replace("/login");
      }
    };
    void check();
    const interval = window.setInterval(() => void check(), 10000);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      stopped = true;
      inFlight?.abort();
      if (timer !== undefined) window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, [token, impersonationSession, role]);
}
