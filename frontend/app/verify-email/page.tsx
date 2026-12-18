"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Mail, MailCheck } from "lucide-react";
import { OtpCodeBox } from "@/components/auth/OtpCodeBox";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch } from "@/lib/api";

function VerifyEmailContent() {
  const router = useRouter();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") || "";

  const [identifier, setIdentifier] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  if (user && user.is_email_verified) {
    const dest =
      user.role === "seller" ? "/seller/dashboard" : "/customer/dashboard";
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="animate-fade-up gradient-border-glow ss-card rounded-3xl p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
            Email Already Verified
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Your ShopSphere account is verified and ready to use.
          </p>
          <Link
            href={dest}
            className="interactive-btn glow-btn-indigo mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            Go to My Dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!identifier.trim()) {
      setError("Please enter your registered email or username.");
      return;
    }
    if (otp.length !== 6) {
      setError("Please enter the 6-digit OTP sent to your email.");
      return;
    }

    setVerifying(true);
    try {
      await apiFetch<{ message: string; role: string }>(
        "/api/auth/verify-email/",
        {
          method: "POST",
          body: JSON.stringify({
            identifier: identifier.trim(),
            otp,
          }),
        }
      );
      setVerified(true);
      setTimeout(() => {
        router.push("/login?verified=1");
      }, 900);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "OTP verification failed. Please request a new OTP."
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    setError(null);
    setInfo(null);
    if (!identifier.trim()) {
      setError("Enter your registered email or username first to resend OTP.");
      return;
    }
    setResending(true);
    try {
      const res = await apiFetch<{ message: string }>(
        "/api/auth/resend-verification/",
        {
          method: "POST",
          body: JSON.stringify({ identifier: identifier.trim() }),
        }
      );
      setOtp("");
      setOtpResetKey((prev) => prev + 1);
      setInfo(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to resend OTP right now."
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="animate-fade-up gradient-border-glow ss-card rounded-3xl p-8">
        {verified ? (
          <div className="text-center">
            <div className="animate-pop-bounce mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
              Email Verified!
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Your ShopSphere account is verified. Redirecting to Sign In...
            </p>
            <Link
              href="/login?verified=1"
              className="interactive-btn glow-btn-indigo mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              Sign in to ShopSphere
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <MailCheck className="h-7 w-7" />
              </div>
              <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
                Verify Email with OTP
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Enter the 6-digit code sent to your inbox. Codes expire after 5
                minutes.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="animate-slide-down mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            {info && (
              <div className="animate-slide-down mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
                {info}
              </div>
            )}

            <form onSubmit={handleVerify} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="verify-identifier"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Registered Email or Username
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="verify-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or username"
                    className="ss-input w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <OtpCodeBox
                key={otpResetKey}
                id="verify-otp-input"
                value={otp}
                onChange={setOtp}
                resending={resending}
                onResend={handleResend}
              />

              <button
                type="submit"
                disabled={verifying}
                className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {verifying ? "Verifying OTP..." : "Verify Email"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
              Already verified?{" "}
              <Link
                href="/login"
                className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
              >
                Back to Sign In
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
          Loading OTP verification...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
