"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShopSphereLogo } from "@/components/ShopSphereLogo";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  LifeBuoy,
  Lock,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch, setTabToken } from "@/lib/api";
import type { SessionPolicy, UserProfile } from "@/lib/types";

interface LoginChallenge {
  challenge_token: string;
  left: number;
  operator: string;
  right: number;
  expires_seconds: number;
}

function getSafeRedirectPath(
  nextParam: string | null,
  role: UserProfile["role"]
): string {
  const defaultDest =
    role === "seller" ? "/seller/dashboard" : "/customer/dashboard";
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return defaultDest;
  }
  if (nextParam.startsWith("/seller") && role !== "seller") return defaultDest;
  if (nextParam.startsWith("/customer") && role !== "customer")
    return defaultDest;
  return nextParam;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, setUser, setSessionPolicy, refreshCartCount, logout } =
    useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(true);
  const [challengeAnswer, setChallengeAnswer] = useState("");
  const [botTrap, setBotTrap] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChallenge = useCallback(async () => {
    try {
      const data = await apiFetch<LoginChallenge>(
        "/api/auth/login-challenge/",
        { cache: "no-store" },
        false
      );
      setChallenge(data);
      setChallengeAnswer("");
    } catch {
      setChallenge(null);
    } finally {
      setLoadingChallenge(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiFetch<LoginChallenge>(
          "/api/auth/login-challenge/",
          { cache: "no-store" },
          false
        );
        if (!active) return;
        setChallenge(data);
        setChallengeAnswer("");
      } catch {
        if (!active) return;
        setChallenge(null);
      } finally {
        if (active) setLoadingChallenge(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const nextParam = searchParams.get("next");
  const isVerifiedBanner = searchParams.get("verified") === "1";
  const isResetBanner = searchParams.get("reset") === "1";
  const isExpiredBanner = searchParams.get("expired") === "1";
  const isRevokedBanner = searchParams.get("revoked") === "1";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError("Please enter your username/email and password.");
      return;
    }
    if (!challenge?.challenge_token || !challengeAnswer.trim()) {
      setError("Please complete the human verification check.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        user: UserProfile;
        tab_token?: string;
        session_policy?: SessionPolicy;
      }>("/api/auth/login/", {
        method: "POST",
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          challenge_token: challenge.challenge_token,
          challenge_answer: challengeAnswer.trim(),
          bot_trap: botTrap,
        }),
      });
      setTabToken(res.tab_token || null);
      setUser(res.user);
      setSessionPolicy(res.session_policy);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          "shopsphere_last_activity",
          String(Date.now())
        );
      }
      if (!res.user.is_email_verified) {
        router.push("/verify-email");
        router.refresh();
        return;
      }
      if (res.user.role === "customer") {
        void refreshCartCount();
      }
      const dest = getSafeRedirectPath(nextParam, res.user.role);
      router.push(dest);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to connect to the server. Please try again shortly.");
      }
      setLoadingChallenge(true);
      void loadChallenge();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="animate-fade-up ss-card grid overflow-hidden rounded-3xl shadow-xl lg:grid-cols-5">
        <div className="animate-gradient-surface relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-10 text-white lg:col-span-2 lg:flex">
          <div className="animate-float-slow pointer-events-none -right-12 -top-12 absolute h-44 w-44 rounded-full bg-indigo-500/25 blur-2xl" />
          <div className="relative z-10">
            <ShopSphereLogo size="lg" inverted className="mb-6" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-amber-300 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              Welcome to ShopSphere
            </span>
            <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight">
              Your curated marketplace awaits.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Sign in once to unlock tailored deals, saved search picks, order
              tracking, or your Seller Studio.
            </p>
          </div>

          <div className="space-y-4 text-xs text-slate-200">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-md">
              <Flame className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <p className="font-semibold text-white">Daily Top Discounts</p>
                <p className="mt-0.5 text-slate-300">
                  Best markdowns always ranked first for fast discovery.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-7 sm:p-10 lg:col-span-3">
          {user && (
            <div className="mb-6 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-100">
              <p className="font-semibold">
                Signed in as {user.first_name || user.username} ({user.role})
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={
                    user.role === "seller"
                      ? "/seller/dashboard"
                      : "/customer/dashboard"
                  }
                  className="glow-btn-indigo inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {user.role === "seller" ? (
                    <Store className="h-3.5 w-3.5" />
                  ) : (
                    <ShoppingBag className="h-3.5 w-3.5" />
                  )}
                  Open My Dashboard
                </Link>
                <button
                  type="button"
                  onClick={() => void logout(false)}
                  className="ss-card rounded-xl px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-slate-800"
                >
                  Switch Account
                </button>
              </div>
            </div>
          )}

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Sign in to your account
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              One sign-in for both Customer &amp; Seller accounts
            </p>
          </div>

          {isRevokedBanner && (
            <div className="mt-5 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Your previous dashboard session was closed when navigating back.
                Please sign in again to continue.
              </span>
            </div>
          )}

          {isExpiredBanner && (
            <div className="mt-5 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Your session expired due to inactivity. Please sign in again to
                continue.
              </span>
            </div>
          )}

          {(isVerifiedBanner || isResetBanner) && (
            <div className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isVerifiedBanner
                  ? "Email verified successfully! Sign in below to access your dashboard."
                  : "Password reset successful! Sign in with your new password."}
              </span>
            </div>
          )}

          {nextParam && !isExpiredBanner && !isRevokedBanner && (
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              Please sign in to access{" "}
              <span className="font-semibold">{nextParam}</span>.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="animate-slide-down mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <p>{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="identifier"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Username or Email
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or username"
                  className="ss-input w-full rounded-2xl py-3 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="ss-input w-full rounded-2xl py-3 pl-10 pr-10 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="pointer-events-none fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden opacity-0"
            >
              <label htmlFor="contact_website">Website</label>
              <input
                id="contact_website"
                name="contact_website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={botTrap}
                onChange={(e) => setBotTrap(e.target.value)}
              />
            </div>

            <div className="ss-subtle rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-human-check"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Human Security Check
                </label>
                <button
                  type="button"
                  disabled={loadingChallenge}
                  onClick={() => {
                    setLoadingChallenge(true);
                    void loadChallenge();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 disabled:opacity-50 dark:text-indigo-400"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingChallenge ? "animate-spin" : ""}`}
                  />
                  New check
                </button>
              </div>

              <div className="mt-2.5 flex items-center gap-3">
                {challenge ? (
                  <div
                    aria-live="polite"
                    className="ss-card flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-base font-extrabold tracking-wide text-slate-900 tabular-nums dark:text-white"
                  >
                    <span>{challenge.left}</span>
                    <span className="text-indigo-600 dark:text-indigo-400">
                      {challenge.operator}
                    </span>
                    <span>{challenge.right}</span>
                    <span className="text-slate-400">=</span>
                    <span className="text-sm font-semibold text-slate-400">?</span>
                  </div>
                ) : (
                  <div className="ss-card flex-1 rounded-xl px-3.5 py-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Loading security check...
                  </div>
                )}

                <input
                  id="login-human-check"
                  name="challenge_answer"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  required
                  maxLength={4}
                  value={challengeAnswer}
                  onChange={(e) =>
                    setChallengeAnswer(
                      e.target.value.replace(/\D/g, "").slice(0, 4)
                    )
                  }
                  placeholder="Ans"
                  className="ss-input w-24 rounded-xl px-3 py-2.5 text-center text-sm font-bold outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !challenge}
              className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="ss-subtle mt-6 flex items-center justify-between rounded-2xl px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Verified buyers &amp; sellers
            </span>
            <Link
              href="/support"
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              Need help?
            </Link>
          </div>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-300">
            New to ShopSphere?{" "}
            <Link
              href="/register"
              className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              Register as Customer or Seller
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-14 text-center text-sm text-slate-500">
          Loading sign in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
