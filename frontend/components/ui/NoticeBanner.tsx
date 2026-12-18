"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

interface NoticeBannerProps {
  type: "success" | "error";
  text: string;
  actionHref?: string;
  actionLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export function NoticeBanner({
  type,
  text,
  actionHref,
  actionLabel,
  onDismiss,
  className = "",
}: NoticeBannerProps) {
  const isSuccess = type === "success";

  return (
    <div
      role="status"
      className={`animate-slide-down flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-md shadow-sm ${
        isSuccess
          ? "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-200"
          : "border-rose-200 bg-rose-50/90 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-200"
      } ${className}`}
    >
      <div className="flex items-center gap-2 font-medium">
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
        )}
        <span>{text}</span>
      </div>
      {(actionHref || onDismiss) && (
        <div className="flex items-center gap-3">
          {actionHref && actionLabel && (
            <Link
              href={actionHref}
              className="interactive-btn glow-btn-emerald rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              {actionLabel}
            </Link>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-500 transition hover:bg-black/5 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
