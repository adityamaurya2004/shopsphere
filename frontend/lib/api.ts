const TAB_TOKEN_STORAGE_KEY = "shopsphere_tab_token";

export function getTabToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(TAB_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setTabToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage.setItem(TAB_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TAB_TOKEN_STORAGE_KEY);
    }
  } catch {
    return;
  }
}

export function notifyTabClosingSync(): void {
  if (typeof window === "undefined") return;
  const tabToken = getTabToken();
  if (!tabToken) return;
  const csrfToken = getCookieValue("csrftoken");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Tab-Token": tabToken,
  };
  if (csrfToken) {
    headers["X-CSRFToken"] = csrfToken;
  }
  try {
    void fetch("/api/auth/tab/closing/", {
      method: "POST",
      keepalive: true,
      credentials: "include",
      headers,
      body: "{}",
    }).catch(() => undefined);
  } catch {
    return;
  }
}

export function revokeBackSession(
  tabTokenOverride?: string | null
): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const tabToken = tabTokenOverride ?? getTabToken();
  const csrfToken = getCookieValue("csrftoken");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (tabToken) {
    headers["X-Tab-Token"] = tabToken;
  }
  if (csrfToken) {
    headers["X-CSRFToken"] = csrfToken;
  }
  try {
    return fetch("/api/auth/revoke-back/", {
      method: "POST",
      keepalive: true,
      credentials: "include",
      headers,
      body: JSON.stringify({ reason: "browser_back" }),
    })
      .then((res) => res.ok)
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = getCookieValue("csrftoken");
  if (existing) return existing;

  const res = await fetch("/api/auth/csrf/", {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as { csrfToken?: string } | null;
  return data?.csrfToken || getCookieValue("csrftoken");
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const record = payload as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  if (Array.isArray(record.detail) && record.detail[0]) {
    return String(record.detail[0]);
  }
  if (Array.isArray(record.non_field_errors) && record.non_field_errors[0]) {
    return String(record.non_field_errors[0]);
  }
  for (const [field, value] of Object.entries(record)) {
    if (Array.isArray(value) && value.length > 0) {
      return `${field.replace(/_/g, " ")}: ${String(value[0])}`;
    }
    if (typeof value === "string") {
      return `${field.replace(/_/g, " ")}: ${value}`;
    }
  }
  return fallback;
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const SKIP_REFRESH_PATHS = new Set([
  "/api/auth/login/",
  "/api/auth/register/",
  "/api/auth/verify-email/",
  "/api/auth/resend-verification/",
  "/api/auth/forgot-password/",
  "/api/auth/reset-password/",
  "/api/auth/refresh/",
  "/api/auth/logout/",
  "/api/auth/revoke-back/",
]);

let inFlightRefresh: Promise<boolean> | null = null;

async function refreshSessionOnce(): Promise<boolean> {
  const tabToken = getTabToken();
  if (!tabToken) return false;
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const csrfToken = await ensureCsrfToken();
        const refreshHeaders = new Headers();
        if (csrfToken) refreshHeaders.set("X-CSRFToken", csrfToken);
        refreshHeaders.set("X-Tab-Token", tabToken);

        const refreshRes = await fetch("/api/auth/refresh/", {
          method: "POST",
          headers: refreshHeaders,
          credentials: "include",
        });
        if (refreshRes.status === 401) {
          setTabToken(null);
        }
        return refreshRes.ok;
      } catch {
        return false;
      } finally {
        inFlightRefresh = null;
      }
    })();
  }
  return inFlightRefresh;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});

  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const tabToken = getTabToken();
  if (tabToken && !headers.has("X-Tab-Token")) {
    headers.set("X-Tab-Token", tabToken);
  }

  if (UNSAFE_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set("X-CSRFToken", csrfToken);
    }
  }

  const response = await fetch(path, {
    cache: options.cache ?? "no-store",
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (
    response.status === 401 &&
    retryOnUnauthorized &&
    !SKIP_REFRESH_PATHS.has(path)
  ) {
    const refreshed = await refreshSessionOnce();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(payload, `Request failed (${response.status})`),
      response.status,
      payload
    );
  }
  return payload as T;
}

export function formatCurrency(value: string | number): string {
  const numeric = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(numeric)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(numeric);
}
