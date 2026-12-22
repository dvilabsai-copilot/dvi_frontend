// DVI_VENDOR_OWN_CHART_ACCESS_V4
import { getImpersonationBrowserUser, getToken, isImpersonationBrowserSession } from "@/lib/api";
import {
  LEGACY_PERMISSION_ROLES,
  USER_ROLES,
} from "@/constants/systemRoles";
import { isVehicleAgentRole } from "./vehicleAgentPolicy";

export type AuthTokenPayload = {
  sub?: string | number;
  email?: string;
  role?: string | number;
  roleID?: string | number;
  agentId?: string | number;
  staffId?: string | number;
  staff_id?: string | number;
  guideId?: string | number;

  name?: string;
  fullName?: string;

agentName?: string;
companyName?: string;
siteLogo?: string;
agentMobile?: string;

  permissionRoleId?: string | number;
  allowedAccessKeys?: string[];
  configuredAccessKeys?: string[];
};

type AccessMenuEntry = {
  id: string;
  title: string;
  path: string;
};

type AccessMenuItem = AccessMenuEntry & {
  children?: AccessMenuEntry[];
};

type RouteAccessRule = {
  matches: (pathname: string) => boolean;
  accessGroups: string[][];
};

const ACCESS_KEY_ALIASES: Record<string, string> = {
  // The legacy permission catalog calls this page "New Itinerary", while
  // the React route/menu calls it "Create Itinerary".
  newitinerary: "createitinerary",
  smartbooking: "createitinerary",
};

export function normalizeAccessKey(value: unknown): string {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

  return ACCESS_KEY_ALIASES[normalized] ?? normalized;
}

export function parseAuthToken(
  token = getToken(),
): AuthTokenPayload | null {
  if (!token) return null;

  try {
    const payload = token.split(".")[1];

    if (!payload) return null;

    const normalized = payload
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      "=",
    );

    return JSON.parse(atob(padded)) as AuthTokenPayload;
  } catch {
    return null;
  }
}

export function getAuthenticatedUser(): AuthTokenPayload | null {
  if (isImpersonationBrowserSession()) {
    return getImpersonationBrowserUser<AuthTokenPayload>();
  }

  return parseAuthToken();
}

export function getAuthenticatedRoleId(
  user: AuthTokenPayload | null = getAuthenticatedUser(),
): number {
  return Number(user?.roleID ?? user?.role ?? 0) || 0;
}

export function canManuallyCreditWallet(): boolean {
  return !isImpersonationBrowserSession() && getAuthenticatedRoleId() === USER_ROLES.ADMIN;
}

/** Travel Expert UI presentation only. This helper does NOT grant API permissions. */
export function isTravelExpertUIAccount(
  user: AuthTokenPayload | null = getAuthenticatedUser(),
): boolean {
  const role = getAuthenticatedRoleId(user);
  return role === USER_ROLES.TRAVEL_EXPERT ||
    (role === USER_ROLES.STAFF &&
      Number(user?.permissionRoleId ?? 0) === LEGACY_PERMISSION_ROLES.TRAVEL_EXPERT &&
      Number(user?.staffId ?? user?.staff_id ?? 0) > 0);
}

export function canQuickOnboardAgent(
  user: AuthTokenPayload | null = getAuthenticatedUser(),
): boolean {
  const role = getAuthenticatedRoleId(user);
  const permissionRoleId = Number(
    user?.permissionRoleId ?? 0,
  );
  const staffId = Number(
    user?.staffId ?? user?.staff_id ?? 0,
  );

  return (
    role === USER_ROLES.ADMIN ||
    role === USER_ROLES.OPERATION ||
    role === USER_ROLES.TRAVEL_EXPERT ||
    (role === USER_ROLES.STAFF &&
      permissionRoleId ===
        LEGACY_PERMISSION_ROLES.TRAVEL_EXPERT &&
      staffId > 0)
  );
}

function getAllowedKeySet(
  user: AuthTokenPayload | null,
): Set<string> {
  return new Set(
    (user?.allowedAccessKeys ?? [])
      .map(normalizeAccessKey)
      .filter(Boolean),
  );
}

function getConfiguredKeySet(
  user: AuthTokenPayload | null,
): Set<string> {
  return new Set(
    (user?.configuredAccessKeys ?? [])
      .map(normalizeAccessKey)
      .filter(Boolean),
  );
}

function getMenuEntryKeys(
  entry: AccessMenuEntry,
): string[] {
  const lastPathPart =
    entry.path.split("/").filter(Boolean).pop() ?? "";

  return [entry.id, entry.title, lastPathPart]
    .map(normalizeAccessKey)
    .filter(Boolean);
}

function keySetContainsEntry(
  keySet: Set<string>,
  entry: AccessMenuEntry,
): boolean {
  return getMenuEntryKeys(entry).some((key) =>
    keySet.has(key),
  );
}

function isMenuEntryConfigured(
  entry: AccessMenuEntry,
  user: AuthTokenPayload | null,
): boolean {
  return keySetContainsEntry(
    getConfiguredKeySet(user),
    entry,
  );
}

function hasMenuEntryAccess(
  entry: AccessMenuEntry,
  user: AuthTokenPayload | null,
): boolean {
  return keySetContainsEntry(
    getAllowedKeySet(user),
    entry,
  );
}

export function filterMenuItemsForStaff<
  T extends AccessMenuItem,
>(
  items: T[],
  user: AuthTokenPayload | null = getAuthenticatedUser(),
): T[] {
  const role = getAuthenticatedRoleId(user);

  if (isVehicleAgentRole(role)) {
    return items.filter((item) =>
      [
        "dashboard",
        "create-itinerary",
        "smart-booking",
        "latest-itinerary",
        "confirmed-itinerary",
        "staff",
        "wallet",
        "subscription-history",
      ].includes(item.id),
    );
  }

  if (role !== USER_ROLES.STAFF) {
    const knownRole = Object.values(USER_ROLES).includes(role as never);
    return knownRole ? items : [];
  }

  return items.reduce<T[]>((visibleItems, item) => {
    const selfAllowed = hasMenuEntryAccess(item, user);
    const children = item.children ?? [];

    const hasConfiguredChildren = children.some((child) =>
      isMenuEntryConfigured(child, user),
    );

    const visibleChildren = hasConfiguredChildren
      ? children.filter((child) =>
          hasMenuEntryAccess(child, user),
        )
      : selfAllowed
        ? children
        : children.filter((child) =>
            hasMenuEntryAccess(child, user),
          );

    if (
      (item.children && visibleChildren.length === 0) ||
      (!selfAllowed && visibleChildren.length === 0)
    ) {
      return visibleItems;
    }

    visibleItems.push({
      ...item,
      ...(item.children
        ? { children: visibleChildren }
        : {}),
    } as T);

    return visibleItems;
  }, []);
}

const isPath = (
  pathname: string,
  prefix: string,
) =>
  pathname === prefix ||
  pathname.startsWith(`${prefix}/`);

const STAFF_ROUTE_ACCESS_RULES: RouteAccessRule[] = [
  {
    matches: (path) => path === "/",
    accessGroups: [["dashboard", "home"]],
  },
  {
    matches: (path) =>
      isPath(path, "/itinerary-details"),
    accessGroups: [
      [
        "latestitinerary",
        "confirmeditinerary",
        "createitinerary",
      ],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/create-itinerary"),
    accessGroups: [["createitinerary"]],
  },
  {
    matches: (path) =>
      isPath(path, "/smart-booking"),
    accessGroups: [["createitinerary"]],
  },
  {
    matches: (path) =>
      isPath(path, "/download-packages"),
    accessGroups: [["downloadpackages"]],
  },
  {
    matches: (path) =>
      isPath(path, "/latest-itinerary"),
    accessGroups: [["latestitinerary"]],
  },
  {
    matches: (path) =>
      isPath(path, "/confirmed-itinerary") ||
      isPath(path, "/cancelled-itinerary"),
    accessGroups: [
      ["confirmeditinerary", "cancelleditinerary"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/pdf-preview/travel-voucher") ||
      isPath(path, "/pdf-preview/hotel-voucher") ||
      isPath(path, "/pdf-preview/pluck-card"),
    accessGroups: [["confirmeditinerary"]],
  },
  {
    matches: (path) =>
      isPath(path, "/book-activities"),
    accessGroups: [["bookactivities"]],
  },
  {
    matches: (path) =>
      isPath(path, "/accounts-manager") ||
      isPath(path, "/accounts-overview") ||
      isPath(path, "/accounts-search-booking") ||
      isPath(path, "/accounts-invoices") ||
      isPath(path, "/accounts-vendor-bills") ||
      isPath(path, "/accounts-payments") ||
      isPath(path, "/accounts-ledgers") ||
      isPath(path, "/accounts-gst") ||
      isPath(path, "/accounts-reports") ||
      isPath(path, "/accounts-sync") ||
      isPath(path, "/accounts-settings"),
    accessGroups: [
      ["accountsmanager"],
      ["accounts"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/accounts-ledger"),
    accessGroups: [
      ["accountsledger"],
      ["accounts"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/daily-moment") ||
      isPath(path, "/daily-moment-tracker"),
    accessGroups: [
      ["dailymoment", "dailymomenttracker"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/hotels/tbo-master"),
    accessGroups: [["tbo-master-hotels", "tbomasterhotels", "hotels"]],
  },
  {
    matches: (path) =>
      isPath(path, "/hotels/axisrooms"),
    accessGroups: [
      ["axisroomshotels", "axisrooms"],
      ["hotels"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/hotels"),
    accessGroups: [["hotels", "hotel"]],
  },
  {
    matches: (path) =>
      isPath(path, "/vehicle-availability"),
    accessGroups: [
      [
        "vehicleavailability",
        "vehicleavailabilitychart",
      ],
      ["vendormanagement"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/driver") ||
      isPath(path, "/drivers"),
    accessGroups: [
      ["driver", "drivers"],
      ["vendormanagement"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/vendor"),
    accessGroups: [
      ["vendor", "vendors"],
      ["vendormanagement"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/hotspot-distance-cache") ||
      isPath(path, "/hotspots"),
    accessGroups: [
      [
        "hotspotdistancecache",
        "newhotspot",
        "hotspots",
      ],
      ["hotspot"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/parking-charge-bulk-import"),
    accessGroups: [
      ["parkingcharge"],
      ["hotspot"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/activities"),
    accessGroups: [["activity", "activities"]],
  },
  {
    matches: (path) =>
      isPath(path, "/staff"),
    accessGroups: [["staff", "staffmanagement"]],
  },
  {
    matches: (path) =>
      isPath(path, "/agent"),
    accessGroups: [["agent", "agents"]],
  },
  {
    matches: (path) =>
      isPath(path, "/guide"),
    accessGroups: [["guide", "guides"]],
  },
  {
    matches: (path) =>
      isPath(path, "/wallet") ||
      isPath(path, "/wallet-history"),
    accessGroups: [["wallet", "wallethistory"]],
  },
  {
    matches: (path) =>
      isPath(path, "/subscription-history"),
    accessGroups: [["subscriptionhistory"]],
  },
  {
    matches: (path) =>
      isPath(path, "/locations/between-hotspots"),
    accessGroups: [
      ["betweenhotspots"],
      ["locations"],
    ],
  },
  {
    matches: (path) =>
      isPath(
        path,
        "/locations/vehicle-route-restrictions",
      ),
    accessGroups: [
      ["vehiclerouterestrictions"],
      ["locations"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/toll-charge"),
    accessGroups: [
      ["tollcharge"],
      ["locations"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/locations/cities"),
    accessGroups: [
      ["cities", "city"],
      ["locations", "location"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/locations"),
    accessGroups: [["locations", "location"]],
  },
  {
    matches: (path) =>
      isPath(path, "/pricebook-export"),
    accessGroups: [
      ["pricebookexport", "pricebook"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/global"),
    accessGroups: [
      ["globalsettings"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/cities"),
    accessGroups: [
      ["cities", "city"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/hotel-category"),
    accessGroups: [
      ["hotelcategory"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/gst"),
    accessGroups: [
      ["gstsetting", "gstsettings", "gst"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/amenities"),
    accessGroups: [
      [
        "inbuildamenities",
        "inbuiltamenities",
        "amenities",
      ],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/vehicle-type"),
    accessGroups: [
      ["vehicletype"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/language"),
    accessGroups: [
      ["language", "languages"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/role-permission") ||
      isPath(path, "/role-permission"),
    accessGroups: [
      ["rolepermission", "rolepermissions"],
      ["settings"],
    ],
  },
  {
    matches: (path) =>
      isPath(path, "/settings/subscription-plan") ||
      isPath(path, "/agent-subscription-plan"),
    accessGroups: [
      [
        "agentsubscriptionplan",
        "subscriptionplan",
      ],
      ["settings"],
    ],
  },
];

function canAccessByGroups(
  accessGroups: string[][],
  user: AuthTokenPayload | null,
): boolean {
  const configuredKeys = getConfiguredKeySet(user);
  const allowedKeys = getAllowedKeySet(user);

  for (const group of accessGroups) {
    const normalizedGroup =
      group.map(normalizeAccessKey);

    const hasConfiguredKey =
      normalizedGroup.some((key) =>
        configuredKeys.has(key),
      );

    if (hasConfiguredKey) {
      return normalizedGroup.some((key) =>
        allowedKeys.has(key),
      );
    }
  }

  return accessGroups
    .flat()
    .map(normalizeAccessKey)
    .some((key) => allowedKeys.has(key));
}

export function canCurrentUserAccessRoute(
  pathname: string,
  user: AuthTokenPayload | null =
    getAuthenticatedUser(),
): boolean {
  const role = getAuthenticatedRoleId(user);

  if (isVehicleAgentRole(role)) {
    const cleanPath = pathname.split("?")[0].replace(/\/+$/, "") || "/";
    if (cleanPath === "/restricted" || isPath(cleanPath, "/profile")) return true;
    return cleanPath === "/" ||
      isPath(cleanPath, "/create-itinerary") ||
      isPath(cleanPath, "/smart-booking") ||
      isPath(cleanPath, "/latest-itinerary") ||
      isPath(cleanPath, "/confirmed-itinerary") ||
      isPath(cleanPath, "/itinerary-details") ||
      isPath(cleanPath, "/pdf-preview/travel-voucher") ||
      isPath(cleanPath, "/staff") ||
      isPath(cleanPath, "/wallet") ||
      isPath(cleanPath, "/wallet-history") ||
      isPath(cleanPath, "/subscription-history");
  }

 const knownRole = Object.values(USER_ROLES).includes(role as never);
if (!knownRole) return false;

const cleanPath =
  pathname
    .split("?")[0]
    .replace(/\/+$/, "") || "/";

if (role === USER_ROLES.OPERATION) {
  return cleanPath === "/restricted" || cleanPath === "/operation" ||
    isPath(cleanPath, "/create-itinerary") ||
    isPath(cleanPath, "/itinerary-details") ||
    isPath(cleanPath, "/transport-allocation") ||
    isPath(cleanPath, "/hotels") ||
    isPath(cleanPath, "/vendor") ||
    isPath(cleanPath, "/driver") ||
    isPath(cleanPath, "/drivers") ||
    isPath(cleanPath, "/vehicle-availability") ||
    isPath(cleanPath, "/hotspots") ||
    isPath(cleanPath, "/hotspot-distance-cache") ||
    isPath(cleanPath, "/parking-charge-bulk-import") ||
    isPath(cleanPath, "/activities") ||
    isPath(cleanPath, "/locations") ||
    isPath(cleanPath, "/toll-charge") ||
    isPath(cleanPath, "/settings/vehicle-type");
}
if (isPath(cleanPath, "/operation")) return false;

if (isPath(cleanPath, "/settings/advertisements")) {
  return role === USER_ROLES.ADMIN;
}
if (isPath(cleanPath, "/sightseeing-templates") || isPath(cleanPath, "/destination-intelligence")) {
  return role === USER_ROLES.ADMIN && !isImpersonationBrowserSession() &&
    (window.location.hostname === "staging.dvi.travel" || import.meta.env.DEV);
}
if (isPath(cleanPath, "/transport-allocation")) {
  return role === USER_ROLES.ADMIN;
}
if (role === USER_ROLES.HOTEL_ADMIN) {
  return (
    cleanPath === "/restricted" ||
    isPath(cleanPath, "/hotel-admin")
  );
}

if (isPath(cleanPath, "/hotel-admin")) {
  return false;
}

if (role === USER_ROLES.VENDOR) {
  return (
    cleanPath === "/" ||
    cleanPath === "/restricted" ||
    isPath(cleanPath, "/my-bank-details") ||
    isPath(cleanPath, "/vendor-dashboard") ||

    isPath(cleanPath, "/download-packages") ||
    isPath(cleanPath, "/confirmed-itinerary") ||
    isPath(cleanPath, "/itinerary-details") ||
    isPath(cleanPath, "/pdf-preview/travel-voucher") ||
    isPath(cleanPath, "/pdf-preview/hotel-voucher") ||
    isPath(cleanPath, "/pdf-preview/pluck-card") ||
    isPath(cleanPath, "/accounts-ledger") ||
    isPath(cleanPath, "/accounts-overview") ||
    isPath(cleanPath, "/accounts-search-booking") ||
    isPath(cleanPath, "/accounts-invoices") ||
    isPath(cleanPath, "/accounts-vendor-bills") ||
    isPath(cleanPath, "/accounts-payments") ||
    isPath(cleanPath, "/accounts-ledgers") ||
    isPath(cleanPath, "/accounts-gst") ||
    isPath(cleanPath, "/accounts-reports") ||
    isPath(cleanPath, "/accounts-sync") ||
    isPath(cleanPath, "/accounts-settings") ||
    isPath(cleanPath, "/vendor") ||
    isPath(cleanPath, "/driver") ||
    isPath(cleanPath, "/vehicle-availability") ||
    isPath(cleanPath, "/settings/vehicle-type")
  );
}

if (isTravelExpertUIAccount(user) && cleanPath === "/hotspots/new") {
  return true;
}

if (role !== USER_ROLES.STAFF) {
  return true;
}

  if (
    cleanPath === "/restricted" ||
    isPath(cleanPath, "/profile") ||
    isPath(cleanPath, "/payments/success")
  ) {
    return true;
  }

  const rule = STAFF_ROUTE_ACCESS_RULES.find(
    ({ matches }) => matches(cleanPath),
  );

  return rule
    ? canAccessByGroups(rule.accessGroups, user)
    : false;
}
