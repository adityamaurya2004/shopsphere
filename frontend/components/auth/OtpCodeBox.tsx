"use client";

import React, { useEffect, useState } from "react";
import { Clock, RefreshCw } from "lucide-react";

interface OtpCodeBoxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  resending: boolean;
  onResend: () => void;
  resendLabel?: string;
}

const OTP_DURATION_SECONDS = 300;

export function OtpCodeBox({
  id = "otp-code",
  value,
  onChange,
  resending,
  onResend,
  resendLabel = "Resend New OTP",
}: OtpCodeBoxProps) {
  const [secondsLeft, setSecondsLeft] = useState(OTP_DURATION_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");
  const isExpired = secondsLeft === 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          6-Digit OTP <span className="text-rose-500">*</span>
        </label>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
            isExpired
              ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
              : secondsLeft <= 60
                ? "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                : "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
          }`}
        >
          <Clock className="h-3 w-3" />
          {isExpired ? "OTP expired" : `Valid for ${minutes}:${seconds}`}
        </span>
      </div>

      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        maxLength={6}
        pattern="\d{6}"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        placeholder="000000"
        className="ss-input w-full rounded-2xl px-4 py-3 text-center font-mono text-2xl font-extrabold tracking-[0.5em] outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
      />

      <div className="flex items-center justify-between pt-0.5 text-xs text-slate-500 dark:text-slate-400">
        <span>Resending invalidates any previous OTP.</span>
        <button
          type="button"
          disabled={resending}
          onClick={onResend}
          className="inline-flex items-center gap-1 font-semibold text-indigo-600 transition hover:text-indigo-700 disabled:opacity-50 dark:text-indigo-400 dark:hover:text-indigo-300"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`}
          />
          {resending ? "Sending..." : resendLabel}
        </button>
      </div>
    </div>
  );
}
