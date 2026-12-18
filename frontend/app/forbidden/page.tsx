"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ShieldAlert, ShoppingBag, Store } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

function ForbiddenContent() {
  const params = useSearchParams();
  const { user } = useAuth();
  const attempted = params.get("attempted");
  const role = params.get("role") || user?.role;

  const isSellerBlocked = attempted === "customer" || role === "seller";
  const dashboardHref =
    role === "seller"
      ? "/seller/dashboard"
      : role === "customer"
        ? "/customer/dashboard"
        : "/login";

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center">
      <div className="animate-fade-up ss-card w-full rounded-3xl p-8">
        <div className="animate-pop-bounce mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
          <ShieldAlert className="h-9 w-9" />
        </div>
        <span className="mt-5 inline-block rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          403 &middot; Role Isolation Enforced
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Dashboard Access Denied
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {isSellerBlocked
            ? "Seller accounts cannot view or access the Customer Dashboard, shopping cart, or customer orders."
            : "Customer accounts cannot view or access the Seller Dashboard, product management, or seller analytics."}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={dashboardHref}
            className="interactive-btn glow-btn-indigo inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            {role === "seller" ? (
              <>
                <Store className="h-4 w-4" />
                Go to Seller Dashboard
              </>
            ) : role === "customer" ? (
              <>
                <ShoppingBag className="h-4 w-4" />
                Go to Customer Dashboard
              </>
            ) : (
              <>
                Sign In
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Link>
          <Link
            href="/"
            className="interactive-btn ss-subtle inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Back to Marketplace
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ForbiddenPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-xl px-4 py-20 text-center text-sm text-slate-500">
          Checking permissions...
        </div>
      }
    >
      <ForbiddenContent />
    </Suspense>
  );
}
