"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LifeBuoy,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ShoppingCart,
  Store,
  Sun,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { ShopSphereLogo } from "@/components/ShopSphereLogo";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export function Navbar() {
  const { user, loading, cartCount, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isUnverifiedSession = Boolean(user && !user.is_email_verified);
  const closeMobile = () => setMobileOpen(false);

  const navLinkClass = (active: boolean, variant: "indigo" | "emerald" | "amber" = "indigo") => {
    if (!active) {
      return "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white";
    }
    if (variant === "emerald") {
      return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300";
    }
    if (variant === "amber") {
      return "bg-amber-50 text-amber-800 ring-1 ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300";
    }
    return "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500/20 dark:bg-indigo-500/15 dark:text-indigo-300";
  };

  return (
    <header className="glass-nav sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            onClick={closeMobile}
            className="group flex items-center gap-2.5 text-lg font-bold tracking-tight"
          >
            <ShopSphereLogo
              size="md"
              className="transition-transform duration-300 group-hover:scale-105"
            />
          </Link>

          {!isUnverifiedSession && (
            <nav
              aria-label="Primary Navigation"
              className="hidden items-center gap-1.5 md:flex"
            >
              <Link
                href="/"
                className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200 ${navLinkClass(
                  pathname === "/"
                )}`}
              >
                Shop
              </Link>
              {user?.role === "customer" && (
                <Link
                  href="/customer/dashboard"
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200 ${navLinkClass(
                    pathname.startsWith("/customer")
                  )}`}
                >
                  <ShoppingCart className="h-4 w-4" />
                  My Dashboard
                  {cartCount > 0 && (
                    <span
                      key={cartCount}
                      className="animate-pop-bounce ml-1 rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white shadow-sm"
                    >
                      {cartCount}
                    </span>
                  )}
                </Link>
              )}
              {user?.role === "seller" && (
                <Link
                  href="/seller/dashboard"
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200 ${navLinkClass(
                    pathname.startsWith("/seller"),
                    "emerald"
                  )}`}
                >
                  <Store className="h-4 w-4" />
                  Seller Studio
                </Link>
              )}
              <Link
                href="/support"
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200 ${navLinkClass(
                  pathname.startsWith("/support"),
                  "amber"
                )}`}
              >
                <LifeBuoy className="h-4 w-4" />
                Help &amp; Support
              </Link>
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="interactive-btn inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <Sun className="hidden h-4 w-4 text-amber-400 dark:block" />
            <Moon className="h-4 w-4 dark:hidden" />
          </button>

          {loading ? (
            <div className="h-9 w-32 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
          ) : user ? (
            <div className="flex items-center gap-2">
              {!isUnverifiedSession ? (
                <Link
                  href={
                    user.role === "seller"
                      ? "/seller/dashboard"
                      : "/customer/dashboard"
                  }
                  onClick={closeMobile}
                  className="hidden items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800 sm:flex"
                >
                  {user.role === "seller" ? (
                    <Store className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <UserCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                  <span className="max-w-[130px] truncate">
                    {user.role === "seller" && user.store_name
                      ? user.store_name
                      : user.first_name || user.username}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      user.role === "seller"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300"
                    }`}
                  >
                    {user.role}
                  </span>
                </Link>
              ) : (
                <span className="rounded-xl border border-amber-300/70 bg-amber-50/90 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                  Verify Email Required
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  closeMobile();
                  void logout(false);
                }}
                className="interactive-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/70 px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href="/login"
                className="interactive-btn inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/70 px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
              <Link
                href="/register"
                className="interactive-btn glow-btn-indigo inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                <UserPlus className="h-4 w-4" />
                Register
              </Link>
            </div>
          )}

          {!isUnverifiedSession && (
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="interactive-btn inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-700 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {!isUnverifiedSession && mobileOpen && (
        <div className="animate-slide-down border-t border-slate-200/70 px-4 pb-4 pt-3 dark:border-slate-800 md:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-1.5">
            <Link
              href="/"
              onClick={closeMobile}
              className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${navLinkClass(
                pathname === "/"
              )}`}
            >
              Shop Marketplace
            </Link>
            {user?.role === "customer" && (
              <Link
                href="/customer/dashboard"
                onClick={closeMobile}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${navLinkClass(
                  pathname.startsWith("/customer")
                )}`}
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4" />
                  My Dashboard
                </span>
                {cartCount > 0 && (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
            )}
            {user?.role === "seller" && (
              <Link
                href="/seller/dashboard"
                onClick={closeMobile}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${navLinkClass(
                  pathname.startsWith("/seller"),
                  "emerald"
                )}`}
              >
                <Store className="h-4 w-4" />
                Seller Studio
              </Link>
            )}
            <Link
              href="/support"
              onClick={closeMobile}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${navLinkClass(
                pathname.startsWith("/support"),
                "amber"
              )}`}
            >
              <LifeBuoy className="h-4 w-4" />
              Help &amp; Support
            </Link>

            {!user && !loading && (
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800 sm:hidden">
                <Link
                  href="/login"
                  onClick={closeMobile}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={closeMobile}
                  className="glow-btn-indigo inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white"
                >
                  <UserPlus className="h-4 w-4" />
                  Register
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
