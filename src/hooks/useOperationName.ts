import { useEffect, useState } from "react";
import { USER_ROLES } from "@/constants/systemRoles";
import { api } from "@/lib/api";
import { getAuthenticatedRoleId, getAuthenticatedUser } from "@/services/accessControl";

type StaffProfile = {
  staffId?: number | string;
  staffName?: string;
  roleId?: number | string;
};

const displayName = (value: unknown) => {
  const name = String(value ?? "").trim();
  return /^(operation|admindvi)$/i.test(name) ? "" : name;
};

const pendingProfiles = new Map<string, Promise<StaffProfile>>();

function loadOperationProfile(staffId: number): Promise<StaffProfile> {
  const key = `${localStorage.getItem("accessToken") ?? ""}:${staffId}`;
  const pending = pendingProfiles.get(key);
  if (pending) return pending;

  const request: Promise<StaffProfile> = api(`/staff/${staffId}`, {
    redirectOnForbidden: false,
  });

  pendingProfiles.set(key, request);

  const cleanup = () => {
    if (pendingProfiles.get(key) === request) {
      pendingProfiles.delete(key);
    }
  };

  void request.then(cleanup, cleanup);
  return request;
}

export function useOperationName(): string {
  const user = getAuthenticatedUser();
  const isOperation = getAuthenticatedRoleId(user) === USER_ROLES.OPERATION;
  const staffId = Number(user?.staffId ?? user?.staff_id ?? 0);
  const fallback =
    displayName(user?.fullName) ||
    displayName(user?.name) ||
    String(user?.email ?? "").split("@")[0].trim() ||
    "Operation staff";
  const [name, setName] = useState(fallback);

  useEffect(() => {
    setName(fallback);
    if (!isOperation || !Number.isSafeInteger(staffId) || staffId <= 0) return;

    let active = true;
    void loadOperationProfile(staffId)
      .then((result: StaffProfile) => {
        if (
          active &&
          Number(result?.staffId) === staffId &&
          Number(result?.roleId) === USER_ROLES.OPERATION
        ) {
          setName(displayName(result.staffName) || fallback);
        }
      })
      .catch(() => {
        // Keep the token or email name if the staff profile cannot be loaded.
      });

    return () => { active = false; };
  }, [fallback, isOperation, staffId]);

  return name;
}
