"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
} from "lucide-react";
import { OtpCodeBox } from "@/components/auth/OtpCodeBox";
import { TiltCard } from "@/components/ui/TiltCard";
import { ApiError, apiFetch } from "@/lib/api";
import type { UserGender, UserProfile, UserRole } from "@/lib/types";

function RegisterForm({ initialRole }: { initialRole: UserRole }) {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>(initialRole);
  const [gender, setGender] = useState<UserGender>("unspecified");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [storeName, setStoreName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usernameWarning, setUsernameWarning] = useState<string | null>(null);
  const [usernameAvailable, setUsernameAvailable] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [emailWarning, setEmailWarning] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed || trimmed.length < 3 || !/^[a-zA-Z0-9_.-]{3,30}$/.test(trimmed)) {
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const res = await apiFetch<{
          available: boolean;
          valid: boolean;
          message: string;
        }>(
          `/api/auth/check-username/?username=${encodeURIComponent(trimmed)}`,
          {},
          false
        );
        if (!active) return;
        if (res.valid && !res.available) {
          setUsernameWarning(res.message);
          setUsernameAvailable(false);
        } else if (res.valid && res.available) {
          setUsernameWarning(null);
          setUsernameAvailable(true);
        }
      } catch {
        if (!active) return;
      } finally {
        if (active) setCheckingUsername(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username]);

  const [registeredUser, setRegisteredUser] = useState<UserProfile | null>(null);
  const [otp, setOtp] = useState("");
  const [otpResetKey, setOtpResetKey] = useState(0);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpVerified, setOtpVerified] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setUsernameWarning(null);
    setEmailWarning(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (role === "seller" && !storeName.trim()) {
      setError("Please enter a Store Name for your seller account.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        message: string;
        requires_email_verification: boolean;
        user: UserProfile;
      }>("/api/auth/register/", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(),
          email: email.trim(),
          password,
          confirm_password: confirmPassword,
          role,
          gender: role === "customer" ? gender : "unspecified",
          store_name: role === "seller" ? storeName.trim() : "",
          first_name: firstName.trim(),
          last_name: lastName.trim(),
        }),
      });
      setRegisteredUser(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, unknown> | undefined;
        const usernameErrors = details?.username;
        const emailErrors = details?.email;
        const usernameMsg =
          Array.isArray(usernameErrors) && usernameErrors[0]
            ? String(usernameErrors[0])
            : typeof usernameErrors === "string"
              ? usernameErrors
              : null;
        const emailMsg =
          Array.isArray(emailErrors) && emailErrors[0]
            ? String(emailErrors[0])
            : typeof emailErrors === "string"
              ? emailErrors
              : null;

        if (usernameMsg) {
          setUsernameWarning(usernameMsg);
          setUsernameAvailable(false);
        }
        if (emailMsg) {
          setEmailWarning(emailMsg);
        }
        setError(usernameMsg || emailMsg || err.message);
      } else {
        setError("Registration failed. Please check your connection and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (!registeredUser) return;
    setResending(true);
    setResendMessage(null);
    setOtpError(null);
    try {
      const res = await apiFetch<{ message: string }>(
        "/api/auth/resend-verification/",
        {
          method: "POST",
          body: JSON.stringify({ identifier: registeredUser.email }),
        }
      );
      setOtp("");
      setOtpResetKey((prev) => prev + 1);
      setResendMessage(res.message);
    } catch (err) {
      setOtpError(
        err instanceof ApiError
          ? err.message
          : "Unable to resend OTP right now."
      );
    } finally {
      setResending(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!registeredUser) return;
    setOtpError(null);
    setResendMessage(null);

    if (otp.length !== 6) {
      setOtpError("Please enter the 6-digit OTP sent to your email.");
      return;
    }

    setVerifyingOtp(true);
    try {
      await apiFetch<{ message: string; role: string }>(
        "/api/auth/verify-email/",
        {
          method: "POST",
          body: JSON.stringify({
            identifier: registeredUser.email,
            otp,
          }),
        }
      );
      setOtpVerified(true);
      setTimeout(() => {
        router.push("/login?verified=1");
      }, 900);
    } catch (err) {
      setOtpError(
        err instanceof ApiError
          ? err.message
          : "Invalid or expired OTP. Please request a new OTP."
      );
    } finally {
      setVerifyingOtp(false);
    }
  }

  if (registeredUser) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="animate-fade-up gradient-border-glow ss-card rounded-3xl p-8">
          {otpVerified ? (
            <div className="text-center">
              <div className="animate-pop-bounce mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
                Account Verified!
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Your email has been verified. Redirecting to Sign In...
              </p>
              <Link
                href="/login?verified=1"
                className="interactive-btn glow-btn-indigo mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                Go to Sign In
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                  <MailCheck className="h-7 w-7" />
                </div>
                <span className="mt-4 inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold uppercase text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                  {registeredUser.role} account created
                </span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Verify your email with OTP
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  We sent a 6-digit OTP to{" "}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {registeredUser.email}
                  </span>
                  . Enter it below within 5 minutes to activate your account.
                </p>
              </div>

              {otpError && (
                <div
                  role="alert"
                  className="animate-slide-down mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  {otpError}
                </div>
              )}

              {resendMessage && (
                <div className="animate-slide-down mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {resendMessage}
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <OtpCodeBox
                  key={otpResetKey}
                  id="register-verify-otp"
                  value={otp}
                  onChange={setOtp}
                  resending={resending}
                  onResend={handleResendVerification}
                />

                <button
                  type="submit"
                  disabled={verifyingOtp}
                  className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {verifyingOtp ? "Verifying OTP..." : "Verify & Activate Account"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                <Link
                  href={`/verify-email?email=${encodeURIComponent(registeredUser.email)}`}
                  className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  Verify later from Sign In
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="animate-fade-up ss-card rounded-3xl p-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Create your ShopSphere account
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Choose whether you want to register as a Customer or as a Seller
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TiltCard maxTilt={4} scale={1.015} className="rounded-2xl">
            <button
              type="button"
              onClick={() => setRole("customer")}
              className={`interactive-btn relative flex h-full w-full flex-col items-start rounded-2xl border-2 p-4 text-left ${
                role === "customer"
                  ? "border-indigo-600 bg-indigo-50/70 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/15"
                  : "ss-subtle hover:border-slate-300 dark:hover:border-slate-600"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    role === "customer"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  <ShoppingBag className="h-5 w-5" />
                </span>
                {role === "customer" && (
                  <CheckCircle2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
              <span className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                Register as a Customer
              </span>
              <span className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Shop curated items, manage your cart, and track orders securely.
              </span>
            </button>
          </TiltCard>

          <TiltCard maxTilt={4} scale={1.015} className="rounded-2xl">
            <button
              type="button"
              onClick={() => setRole("seller")}
              className={`interactive-btn relative flex h-full w-full flex-col items-start rounded-2xl border-2 p-4 text-left ${
                role === "seller"
                  ? "border-emerald-600 bg-emerald-50/70 shadow-sm dark:border-emerald-400 dark:bg-emerald-500/15"
                  : "ss-subtle hover:border-slate-300 dark:hover:border-slate-600"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    role === "seller"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  <Store className="h-5 w-5" />
                </span>
                {role === "seller" && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <span className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                Register as a Seller
              </span>
              <span className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                List products effortlessly, manage stock, and fulfill orders.
              </span>
            </button>
          </TiltCard>
        </div>

        {error && (
          <div
            role="alert"
            className={`animate-slide-down mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
              emailWarning || usernameWarning
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
            }`}
          >
            <span className="flex items-center gap-2">
              {(emailWarning || usernameWarning) && (
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <span>{error}</span>
            </span>
            {emailWarning && (
              <Link
                href="/login"
                className="text-xs font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
              >
                Sign in instead
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="firstName"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                First Name
              </label>
              <input
                id="firstName"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Aarav"
                className="ss-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label
                htmlFor="lastName"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Last Name
              </label>
              <input
                id="lastName"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Sharma"
                className="ss-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {role === "customer" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Shopping Preference (Gender)
              </label>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Used to personalize your storefront picks and deals
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[
                  { value: "male" as const, label: "Male" },
                  { value: "female" as const, label: "Female" },
                  { value: "unspecified" as const, label: "Other / All" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setGender(opt.value)}
                    className={`interactive-btn rounded-xl border px-3 py-2 text-xs font-semibold ${
                      gender === opt.value
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "ss-subtle text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {role === "seller" && (
            <div>
              <label
                htmlFor="storeName"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Store / Brand Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600 dark:text-emerald-400" />
                <input
                  id="storeName"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Urban Craft Studio"
                  className="ss-input w-full rounded-xl border-emerald-300 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="username"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Username <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <User
                  className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                    usernameWarning
                      ? "text-amber-600 dark:text-amber-400"
                      : usernameAvailable
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-400"
                  }`}
                />
                <input
                  id="username"
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setUsernameWarning(null);
                    setUsernameAvailable(false);
                  }}
                  placeholder="username_123"
                  aria-invalid={Boolean(usernameWarning)}
                  className={`ss-input w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none ${
                    usernameWarning
                      ? "border-amber-500 bg-amber-50/40 focus:border-amber-600 focus:ring-2 focus:ring-amber-500/20 dark:bg-amber-500/10"
                      : usernameAvailable
                        ? "border-emerald-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                        : "focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  }`}
                />
              </div>
              {checkingUsername && (
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Checking username availability...
                </p>
              )}
              {usernameWarning && (
                <p className="animate-slide-down mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{usernameWarning}</span>
                </p>
              )}
              {!usernameWarning && !checkingUsername && usernameAvailable && (
                <p className="animate-slide-down mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Username is available</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                    emailWarning
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-slate-400"
                  }`}
                />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailWarning) setEmailWarning(null);
                  }}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(emailWarning)}
                  className={`ss-input w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none ${
                    emailWarning
                      ? "border-amber-500 bg-amber-50/40 focus:border-amber-600 focus:ring-2 focus:ring-amber-500/20 dark:bg-amber-500/10"
                      : "focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  }`}
                />
              </div>
              {emailWarning && (
                <p className="animate-slide-down mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{emailWarning}</span>
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="ss-input w-full rounded-xl py-2.5 pl-10 pr-10 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Confirm Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="ss-input w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`interactive-btn shimmer-overlay inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-60 ${
              role === "seller"
                ? "glow-btn-emerald bg-emerald-600 hover:bg-emerald-700"
                : "glow-btn-indigo bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {submitting
              ? "Sending verification email..."
              : role === "seller"
                ? "Create Seller Account"
                : "Create Customer Account"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="ss-subtle mt-6 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            Protected account creation &middot; Email verification required
          </span>
        </div>

        <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-300">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}

function RegisterPageWrapper() {
  const searchParams = useSearchParams();
  const initialRole: UserRole =
    searchParams.get("role") === "seller" ? "seller" : "customer";
  return <RegisterForm key={initialRole} initialRole={initialRole} />;
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl px-4 py-12 text-center text-sm text-slate-500">
          Loading registration form...
        </div>
      }
    >
      <RegisterPageWrapper />
    </Suspense>
  );
}
