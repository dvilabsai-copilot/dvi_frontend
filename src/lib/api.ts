
/// <reference types="vite/client" />
import { replaceStaahBrandForDisplay } from "@/utils/hotelProviderDisplay";

/**
 * Reads Vite environment variable correctly and safely.
 * Make sure .env (at project root) contains:
 * VITE_API_DVI_BASE_URL=https://dvi.travel
 */
const RAW_FROM_ENV = (import.meta.env.VITE_API_DVI_BASE_URL ?? "").trim();

const IS_LOCAL_BROWSER =
  typeof window !== "undefined" &&
  /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);

function isLocalApiBase(base: string) {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?/i.test(base);
}

export const RAW_API_BASE =
  RAW_FROM_ENV && (IS_LOCAL_BROWSER || !isLocalApiBase(RAW_FROM_ENV))
    ? RAW_FROM_ENV
    : "";

/** Normalize base URL (append /api/v1 if missing). */
function normalizeBase(base: string) {
  base = base.replace(/\/+$/, ""); // remove trailing slash
  if (!/\/api\/v1$/i.test(base)) base = `${base}/api/v1`;
  return base;
}

const NORMAL_API_BASE_URL = RAW_API_BASE ? normalizeBase(RAW_API_BASE) : "/api/v1";

const IMPERSONATION_MARKER = "dvi.impersonation.active";
const IMPERSONATION_USER_KEY = "dvi.impersonation.user";
export const IMPERSONATION_ORIGIN = String(import.meta.env.VITE_IMPERSONATION_ORIGIN ?? "").trim().replace(/\/$/, "");
export const IMPERSONATION_ADMIN_ORIGIN = String(import.meta.env.VITE_ADMIN_ORIGIN ?? "").trim().replace(/\/$/, "");
export const IMPERSONATION_API_BASE_URL = String(import.meta.env.VITE_IMPERSONATION_API_BASE_URL ?? "").trim()
  ? normalizeBase(String(import.meta.env.VITE_IMPERSONATION_API_BASE_URL).trim())
  : "";

// Login can change the session without reloading the page.
export let API_BASE_URL = isImpersonationBrowserSession() && IMPERSONATION_API_BASE_URL
  ? IMPERSONATION_API_BASE_URL
  : NORMAL_API_BASE_URL;

export function isImpersonationBrowserSession() {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(IMPERSONATION_MARKER) === "1";
}

export function isImpersonationConfigured() {
  return Boolean(IMPERSONATION_ORIGIN && IMPERSONATION_ADMIN_ORIGIN && IMPERSONATION_API_BASE_URL);
}

export function setImpersonationBrowserState(user: unknown) {
  window.sessionStorage.setItem(IMPERSONATION_MARKER, "1");
  window.sessionStorage.setItem(IMPERSONATION_USER_KEY, JSON.stringify(user));
  API_BASE_URL = IMPERSONATION_API_BASE_URL || NORMAL_API_BASE_URL;
}

export function getImpersonationBrowserUser<T = any>(): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(IMPERSONATION_USER_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearImpersonationBrowserState() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(IMPERSONATION_MARKER);
  window.sessionStorage.removeItem(IMPERSONATION_USER_KEY);
  API_BASE_URL = NORMAL_API_BASE_URL;
}

/** Resolve backend-served upload paths without accidentally nesting them under /api/v1. */
export function resolveUploadUrl(value: string | null | undefined): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!raw.startsWith('/uploads/')) return raw;
  const fileBase = API_BASE_URL.replace(/\/api\/v1$/i, '').replace(/\/+$/, '');
  if (!fileBase) return raw;
  return `${fileBase}${raw}`;
}

type ApiOptions = {
  method?: string;
  auth?: boolean; // default true
  redirectOnForbidden?: boolean; // default true for legacy route redirects
  headers?: Record<string, string>;
  body?: Record<string, unknown> | string | FormData | Blob | ArrayBuffer | null | undefined | object; // if object, will JSON.stringify (except FormData/Blob/ArrayBuffer)
  cache?: RequestCache; // fetch cache option for cache-busting
  signal?: AbortSignal;
};

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload: unknown = null) {
    super(replaceStaahBrandForDisplay(message));
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

/** Token helpers */
export function getToken() {
  return localStorage.getItem("accessToken") || "";
}
export function setToken(token: string) {
  localStorage.setItem("accessToken", token);
}
export function clearToken() {
  localStorage.removeItem("accessToken");
}

function isOperationSession(): boolean {
  try {
    const encoded = getToken().split(".")[1];
    if (!encoded) return false;
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return Number(payload?.roleID ?? payload?.role) === -11;
  } catch {
    return false;
  }
}

/** Build full URL. If an absolute URL is passed, use it as-is. */
function buildUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${p}`;
}

/** Universal API function */
export async function api(path: string, opts: ApiOptions = {} ) {
  const {
    method = "GET",
    auth = true,
    headers = {},
    body,
    cache,
    signal,
    redirectOnForbidden = true,
  } = opts;
//console.debug("[api]", method, buildUrl(path));
  const isFormLike =
    (typeof FormData !== "undefined" && body instanceof FormData) ||
    (typeof Blob !== "undefined" && body instanceof Blob) ||
    (typeof ArrayBuffer !== "undefined" && body instanceof ArrayBuffer);

  const h: Record<string, string> = {
    ...(!isFormLike && body ? { "Content-Type": "application/json" } : {}),
    ...headers,
  };

  const requestIsImpersonation = isImpersonationBrowserSession();
  const requestToken = auth && !requestIsImpersonation ? getToken() : "";
  if (requestToken) h["Authorization"] = `Bearer ${requestToken}`;

  const url = buildUrl(path);
  let finalBody: BodyInit | null = null;
  if (body) {
    if (isFormLike) {
      finalBody = body as BodyInit;
    } else if (typeof body === "object") {
      finalBody = JSON.stringify(body);
    } else {
      finalBody = body as BodyInit;
    }
  }
  const res = await fetch(url, {
    method,
    headers: h,
    body: finalBody,
    ...(signal && { signal }),
    ...(isImpersonationBrowserSession() ? { credentials: "include" as RequestCredentials } : {}),
    ...(cache && { cache }), // Add cache option if provided
  });

  //console.debug(`[api] response ${res.status} ${res.statusText} for ${method} ${url}`);

  if (!res.ok) {
    // Only protected requests represent an expired session. Public login and
    // OTP requests must stay on their screen so they can show the API error.
    if (res.status === 401 && auth) {
      if (requestIsImpersonation && isImpersonationBrowserSession()) {
        clearImpersonationBrowserState();
        window.location.replace('/login');
      } else if (!requestIsImpersonation && !isImpersonationBrowserSession() && getToken() === requestToken) {
        clearToken();
        window.location.replace('/login');
      }
      throw new ApiError('Session expired. Please login again.', res.status);
    }

    const text = await res.text().catch(() => "");
    let message = text;
    let parsedBody: any = null;
    let payload: unknown = null;
    try {
      const parsed = JSON.parse(text);
      parsedBody = parsed;
      payload = parsed;
      const apiMessage = parsed?.message;
      const redirectTo =
  parsed && typeof parsed === "object" && typeof parsed.redirectTo === "string"
    ? parsed.redirectTo
    : "";

const conflictMessages = Array.isArray(parsed?.details?.conflicts)
        ? parsed.details.conflicts
            .map((conflict: unknown) => {
              const message = conflict && typeof conflict === 'object' && 'message' in conflict
                ? conflict.message
                : '';
              return String(message || '').trim();
            })
            .filter(Boolean)
            .join('\n')
        : '';
      message = conflictMessages || (Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage || text);
    } catch {
      // Keep the raw response when it is not JSON.
    }
    const redirectTo =
      parsedBody &&
      typeof parsedBody === "object" &&
      typeof parsedBody.redirectTo === "string" &&
      parsedBody.redirectTo.startsWith("/")
        ? parsedBody.redirectTo
        : "";
    if (res.status === 403 && auth && redirectOnForbidden && redirectTo && typeof window !== "undefined" && !isOperationSession()) {
      window.location.assign(redirectTo);
    }

    throw new ApiError(
      message || `API ${method} ${url} failed: ${res.status} ${res.statusText}`,
      res.status,
      payload,
    );
  }

  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json();
  return res.text();
}
