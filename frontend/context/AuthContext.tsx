"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ApiError,
  apiFetch,
  getTabToken,
  notifyTabClosingSync,
  revokeBackSession,
  setTabToken,
} from "@/lib/api";
import type { SessionPolicy, UserProfile } from "@/lib/types";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  cartCount: number;
  idleTimeoutMinutes: number;
  refreshUser: () => Promise<UserProfile | null>;
  refreshCartCount: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setSessionPolicy: (policy?: SessionPolicy) => void;
  logout: (expired?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_IDLE_MINUTES = 30;
const DEFAULT_HEARTBEAT_SECONDS = 15;
const LAST_ACTIVITY_STORAGE_KEY = "shopsphere_last_activity";

interface NavDestinationLike {
  url?: string;
  index?: number;
}

interface NavigateEventLike extends Event {
  navigationType?: "push" | "replace" | "reload" | "traverse";
  destination?: NavDestinationLike;
}

interface NavigationApiLike extends EventTarget {
  currentEntry?: { url?: string; index?: number } | null;
}

function isProtectedPath(path: string): boolean {
  return path.startsWith("/customer") || path.startsWith("/seller");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [cartCount, setCartCount] = useState(0);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] =
    useState(DEFAULT_IDLE_MINUTES);
  const [heartbeatSeconds, setHeartbeatSeconds] = useState(
    DEFAULT_HEARTBEAT_SECONDS
  );

  const lastActivityRef = useRef<number>(0);
  const lastHeartbeatRef = useRef<number>(0);
  const userRef = useRef<UserProfile | null>(null);
  const currentPathRef = useRef<string>(pathname);
  const revokingBackRef = useRef<boolean>(false);
  const checkedInitialNavRef = useRef<boolean>(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    currentPathRef.current = pathname;
  }, [pathname]);

  const revokeForBackNavigation = useCallback(
    async (redirectToLogin = true) => {
      if (revokingBackRef.current) return;
      revokingBackRef.current = true;
      const capturedTabToken = getTabToken();
      setTabToken(null);
      userRef.current = null;
      setUser(null);
      setCartCount(0);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      }
      try {
        await revokeBackSession(capturedTabToken);
      } finally {
        revokingBackRef.current = false;
        if (redirectToLogin && typeof window !== "undefined") {
          const currentLoc = window.location.pathname;
          const hasRevoked = window.location.search.includes("revoked=1");
          if (currentLoc !== "/login" || !hasRevoked) {
            router.replace("/login?revoked=1");
          }
          router.refresh();
        }
      }
    },
    [router]
  );

  const applySessionPolicy = useCallback((policy?: SessionPolicy) => {
    if (policy?.idle_timeout_minutes && policy.idle_timeout_minutes > 0) {
      setIdleTimeoutMinutes(policy.idle_timeout_minutes);
    }
    if (
      policy?.tab_heartbeat_interval_seconds &&
      policy.tab_heartbeat_interval_seconds >= 5
    ) {
      setHeartbeatSeconds(policy.tab_heartbeat_interval_seconds);
    }
  }, []);

  const refreshCartCount = useCallback(async () => {
    try {
      const data = await apiFetch<{ total_quantity: number }>(
        "/api/customer/cart/"
      );
      setCartCount(data.total_quantity || 0);
    } catch {
      setCartCount(0);
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const data = await apiFetch<{
        user: UserProfile;
        session_policy?: SessionPolicy;
      }>("/api/auth/me/", { cache: "no-store" });
      setUser(data.user);
      applySessionPolicy(data.session_policy);
      lastActivityRef.current = Date.now();
      if (data.user.role === "customer" && data.user.is_email_verified) {
        void refreshCartCount();
      } else {
        setCartCount(0);
      }
      return data.user;
    } catch {
      setUser(null);
      setCartCount(0);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applySessionPolicy, refreshCartCount]);

  const logout = useCallback(
    async (expired = false) => {
      try {
        await apiFetch("/api/auth/logout/", { method: "POST" }, false);
      } catch {
        setUser(null);
      } finally {
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
        }
        setTabToken(null);
        setUser(null);
        setCartCount(0);
        router.replace(expired ? "/login?expired=1" : "/login");
        router.refresh();
      }
    },
    [router]
  );

  useEffect(() => {
    const verifyHistoryNavigation = () => {
      void (async () => {
        const path = window.location.pathname;
        if (!getTabToken()) {
          setUser(null);
          setCartCount(0);
          if (isProtectedPath(path)) {
            window.location.replace(`/login?next=${encodeURIComponent(path)}`);
          }
          return;
        }
        try {
          const session = await apiFetch<{
            authenticated: boolean;
            user: UserProfile | null;
          }>("/api/auth/session/", { cache: "no-store" }, false);
          if (!session.authenticated || !session.user) {
            setTabToken(null);
            setUser(null);
            setCartCount(0);
            if (isProtectedPath(path)) {
              window.location.replace(`/login?next=${encodeURIComponent(path)}`);
            }
          }
        } catch {
          setTabToken(null);
          setUser(null);
          setCartCount(0);
          if (isProtectedPath(path)) {
            window.location.replace(`/login?next=${encodeURIComponent(path)}`);
          }
        }
      })();
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      const path = window.location.pathname;
      if (isProtectedPath(path) && (userRef.current || getTabToken())) {
        void revokeForBackNavigation(true);
        return;
      }
      verifyHistoryNavigation();
    };

    const navApi = (window as unknown as { navigation?: NavigationApiLike })
      .navigation;

    const handleNavigate = (event: Event) => {
      const navEvent = event as NavigateEventLike;
      if (navEvent.navigationType !== "traverse") return;
      const fromEntry = navApi?.currentEntry;
      let fromPath = currentPathRef.current;
      if (fromEntry?.url) {
        try {
          fromPath = new URL(fromEntry.url).pathname;
        } catch {
          fromPath = currentPathRef.current;
        }
      }
      let destPath = window.location.pathname;
      if (navEvent.destination?.url) {
        try {
          destPath = new URL(navEvent.destination.url).pathname;
        } catch {
          destPath = window.location.pathname;
        }
      }
      const fromIdx = fromEntry?.index;
      const destIdx = navEvent.destination?.index;
      const wentBackward =
        typeof fromIdx === "number" && typeof destIdx === "number"
          ? destIdx < fromIdx
          : !isProtectedPath(destPath);

      if (
        isProtectedPath(fromPath) &&
        wentBackward &&
        (userRef.current || getTabToken())
      ) {
        void revokeForBackNavigation(true);
      }
    };

    const handlePopState = () => {
      const fromPath = currentPathRef.current;
      const destPath = window.location.pathname;
      if (
        !navApi &&
        isProtectedPath(fromPath) &&
        !isProtectedPath(destPath) &&
        (userRef.current || getTabToken())
      ) {
        void revokeForBackNavigation(true);
        return;
      }
      if (isProtectedPath(destPath)) {
        verifyHistoryNavigation();
      }
    };

    if (navApi) {
      navApi.addEventListener("navigate", handleNavigate);
    }
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("popstate", handlePopState);
    return () => {
      if (navApi) {
        navApi.removeEventListener("navigate", handleNavigate);
      }
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [revokeForBackNavigation]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!checkedInitialNavRef.current) {
          checkedInitialNavRef.current = true;
          const navEntry = performance.getEntriesByType("navigation")[0] as
            | PerformanceNavigationTiming
            | undefined;
          if (
            navEntry?.type === "back_forward" &&
            isProtectedPath(window.location.pathname)
          ) {
            await revokeForBackNavigation(true);
            return;
          }
        }
        if (!getTabToken()) {
          setUser(null);
          setCartCount(0);
          return;
        }
        let session = await apiFetch<{
          authenticated: boolean;
          user: UserProfile | null;
          session_policy?: SessionPolicy;
          can_refresh?: boolean;
        }>("/api/auth/session/", { cache: "no-store" }, false);

        if (!session.authenticated && session.can_refresh) {
          try {
            const refreshedUser = await apiFetch<{
              user: UserProfile;
              session_policy?: SessionPolicy;
            }>("/api/auth/me/");
            session = {
              authenticated: true,
              user: refreshedUser.user,
              session_policy: refreshedUser.session_policy,
            };
          } catch {
            session = { authenticated: false, user: null };
          }
        }

        if (!active) return;
        if (!session.authenticated || !session.user) {
          setTabToken(null);
          setUser(null);
          setCartCount(0);
          return;
        }

        setUser(session.user);
        applySessionPolicy(session.session_policy);
        const now = Date.now();
        lastActivityRef.current = now;
        if (typeof window !== "undefined") {
          window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
        }
        if (
          session.user.role === "customer" &&
          session.user.is_email_verified
        ) {
          const cart = await apiFetch<{ total_quantity: number }>(
            "/api/customer/cart/"
          ).catch(() => ({ total_quantity: 0 }));
          if (active) setCartCount(cart.total_quantity || 0);
        } else {
          setCartCount(0);
        }
      } catch {
        if (!active) return;
        setUser(null);
        setCartCount(0);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applySessionPolicy, revokeForBackNavigation]);

  useEffect(() => {
    if (!user) return;

    const timeoutMs = idleTimeoutMinutes * 60 * 1000;
    const markActive = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
      }
    };

    const stored =
      typeof window !== "undefined"
        ? Number(window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY) || "0")
        : 0;
    lastActivityRef.current = stored || Date.now();

    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    for (const evt of events) {
      window.addEventListener(evt, markActive, { passive: true });
    }

    const interval = window.setInterval(() => {
      const latest = Math.max(
        lastActivityRef.current,
        Number(window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY) || "0")
      );
      if (latest > 0 && Date.now() - latest >= timeoutMs) {
        void logout(true);
      }
    }, 15_000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, markActive);
      }
      window.clearInterval(interval);
    };
  }, [user, idleTimeoutMinutes, logout]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const sendHeartbeat = async (force = false) => {
      if (!active || !getTabToken()) return;
      const now = Date.now();
      if (!force && now - lastHeartbeatRef.current < 2_000) return;
      lastHeartbeatRef.current = now;
      try {
        await apiFetch(
          "/api/auth/tab/heartbeat/",
          { method: "POST", body: "{}" },
          false
        );
      } catch (err) {
        if (
          active &&
          err instanceof ApiError &&
          (err.status === 401 || err.status === 403)
        ) {
          void logout(true);
        }
      }
    };

    void sendHeartbeat(true);

    const heartbeatTimer = window.setInterval(() => {
      void sendHeartbeat(false);
    }, heartbeatSeconds * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void sendHeartbeat(false);
      }
    };

    const handleOnline = () => {
      void sendHeartbeat(false);
    };

    const handlePageHide = () => {
      notifyTabClosingSync();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      active = false;
      window.clearInterval(heartbeatTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [user, heartbeatSeconds, logout]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        cartCount,
        idleTimeoutMinutes,
        refreshUser,
        refreshCartCount,
        setUser,
        setSessionPolicy: applySessionPolicy,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
