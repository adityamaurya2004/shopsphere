"use client";

import React, { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  LogOut,
  Mail,
  Send,
  ShieldAlert,
} from "lucide-react";
import { OtpCodeBox } from "@/components/auth/OtpCodeBox";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch, setTabToken } from "@/lib/api";

export function VerifiedSessionGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, refreshUser, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [verifiedNow, setVerifiedNow] = useState(false);

  const isGuardedWhileLoading =
    loading &&
    (pathname.startsWith("/customer") ||
      pathname.startsWith("/seller") ||
      pathname.startsWith("/support") ||
      pathname === "/verify-email");

  if (isGuardedWhileLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <div className="glass-panel mx-auto w-full rounded-3xl p-8">
          <div className="mx-auto h-12 w-12 animate-pulse rounded-2xl bg-indigo-500/20" />
          <div className="mx-auto mt-4 h-4 w-48 animate-pulse rounded bg-slate-300/60 dark:bg-slate-700" />
          <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
            Checking account verification...
          </p>
        </div>
      </div>
    );
  }

  if (!user || user.is_email_verified) {
    return <>{children}</>;
  }

  const lockedEmail = user.email;

  async function handleSendOtp() {
    setError(null);
    setInfo(null);
    setSendingOtp(true);
    try {
      const res = await apiFetch<{ message: string }>(
        "/api/auth/resend-verification/",
        {
          method: "POST",
          body: JSON.stringify({ identifier: lockedEmail }),
        }
      );
      setOtp("");
      setOtpSent(true);
      setOtpResetKey((prev) => prev + 1);
      setInfo(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to send OTP right now. Please try again."
      );
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (otp.length !== 6) {
      setError("Please enter the 6-digit OTP sent to your email.");
      return;
    }

    setVerifyingOtp(true);
    try {
      const verifyRes = await apiFetch<{
        message: string;
        tab_token?: string;
      }>("/api/auth/verify-email/", {
        method: "POST",
        body: JSON.stringify({
          identifier: lockedEmail,
          otp,
        }),
      });
      if (verifyRes.tab_token) {
        setTabToken(verifyRes.tab_token);
      }
      setVerifiedNow(true);
      const updatedUser = await refreshUser();
      if (
        pathname === "/verify-email" ||
        pathname === "/login" ||
        pathname === "/register"
      ) {
        const dest =
          updatedUser?.role === "seller"
            ? "/seller/dashboard"
            : "/customer/dashboard";
        router.replace(dest);
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Invalid or expired OTP. Request a new OTP and try again."
      );
    } finally {
      setVerifyingOtp(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="animate-fade-up gradient-border-glow ss-card rounded-3xl p-8">
        {verifiedNow ? (
          <div className="text-center">
            <div className="animate-pop-bounce mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
              Email Verified!
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Unlocking your ShopSphere workspace...
            </p>
          </div>
        ) : (
          <>
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Please verify your email ID
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Complete email OTP verification below before accessing your
                ShopSphere account.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="animate-slide-down mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            {info && (
              <div className="animate-slide-down mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
                {info}
              </div>
            )}

            <div className="mt-6 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="locked-verification-email"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Registered Email ID
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                </div>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="locked-verification-email"
                    type="email"
                    value={lockedEmail}
                    readOnly
                    aria-readonly="true"
                    className="w-full cursor-not-allowed select-none rounded-xl border border-slate-200 bg-slate-100 py-2.5 pl-10 pr-4 text-sm font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                  />
                </div>
              </div>

              {!otpSent ? (
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={handleSendOtp}
                  className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {sendingOtp ? "Sending OTP..." : "Send OTP"}
                </button>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <OtpCodeBox
                    key={otpResetKey}
                    id="session-gate-otp"
                    value={otp}
                    onChange={setOtp}
                    resending={sendingOtp}
                    onResend={handleSendOtp}
                  />
                  <button
                    type="submit"
                    disabled={verifyingOtp}
                    className="interactive-btn glow-btn-indigo inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {verifyingOtp ? "Verifying OTP..." : "Verify Email ID"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
              <button
                type="button"
                onClick={() => void logout(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out and switch account
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
