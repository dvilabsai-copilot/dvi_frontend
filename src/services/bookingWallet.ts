import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedUser, type AuthTokenPayload } from "./accessControl";

// Staff and converted Travel Experts may have an old agentId. The API checks plan access.
export function canUseBookingWallet(owner: number, user: AuthTokenPayload | null = getAuthenticatedUser()) {
  if (!Number.isSafeInteger(owner) || owner <= 0 || !user) return false;
  switch (Number(user.roleID ?? user.role)) {
    case USER_ROLES.AGENT:
    case USER_ROLES.VEHICLE_AGENT:
      return Number(user.agentId) === owner;
    case USER_ROLES.ADMIN:
    case USER_ROLES.ACCOUNTS:
    case USER_ROLES.STAFF:
    case USER_ROLES.TRAVEL_EXPERT:
      return true;
    default:
      return false;
  }
}

export function resolveBookingOwner(planOwner: unknown, formOwner: unknown) {
  const owner = Number(planOwner ?? formOwner);
  if (formOwner != null && Number(formOwner) !== owner) return null;
  return canUseBookingWallet(owner) ? owner : null;
}
