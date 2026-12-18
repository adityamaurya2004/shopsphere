"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Flame,
  LifeBuoy,
  Package,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
} from "lucide-react";
import { TiltCard } from "@/components/ui/TiltCard";
import { formatCurrency } from "@/lib/api";
import type { Product, UserProfile } from "@/lib/types";

interface HeroShowcaseProps {
  user: UserProfile | null;
  spotlightDeal: Product | null;
  discountedOnly: boolean;
  onToggleDeals: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export function HeroShowcase({
  user,
  spotlightDeal,
  discountedOnly,
  onToggleDeals,
  onSelectProduct,
  onAddToCart,
}: HeroShowcaseProps) {
  const isFemale = user?.role === "customer" && user.gender === "female";
  const isMale = user?.role === "customer" && user.gender === "male";
  const displayName = user?.first_name || user?.username;

  const headline = isFemale
    ? `Curated for You, ${displayName}`
    : isMale
      ? `Top Men's Picks, ${displayName}`
      : user?.role === "customer"
        ? `Welcome Back, ${displayName}`
        : "Everyday Luxury, Tech & Unbeatable Deals";

  const badgeLabel = isFemale
    ? "Tailored Women's Collection & Flash Deals"
    : isMale
      ? "Tailored Men's Collection & Flash Deals"
      : "Handpicked Deals from Verified Sellers";

  return (
    <section className="animate-fade-up animate-gradient-surface relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-6 text-white shadow-2xl sm:p-10 lg:p-12">
      <div className="animate-float-slow pointer-events-none absolute -left-20 -top-24 h-80 w-80 rounded-full bg-indigo-500/25 blur-3xl" />
      <div className="animate-float-reverse pointer-events-none absolute -bottom-24 right-10 h-72 w-72 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="pointer-events-none absolute right-1/3 top-1/2 h-44 w-44 rounded-full bg-sky-400/10 blur-2xl" />

      <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-amber-200 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
            <span>{badgeLabel}</span>
          </div>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl lg:leading-[1.1]">
            {headline}
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Shop fresh seasonal releases, save up to 40% on verified offers, and
            explore items tailored to your style and frequent searches.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            {!user ? (
              <>
                <Link
                  href="/register?role=customer"
                  className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-lg hover:bg-indigo-50"
                >
                  <ShoppingBag className="h-4 w-4 text-indigo-600" />
                  Shop as Customer
                </Link>
                <Link
                  href="/register?role=seller"
                  className="interactive-btn glow-btn-emerald inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-400"
                >
                  <Store className="h-4 w-4" />
                  Start Selling
                </Link>
                <Link
                  href="/support"
                  className="interactive-btn inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md hover:bg-white/20"
                >
                  <LifeBuoy className="h-4 w-4" />
                  Help &amp; Support
                </Link>
              </>
            ) : user.role === "seller" ? (
              <>
                <Link
                  href="/seller/dashboard"
                  className="interactive-btn glow-btn-emerald shimmer-overlay inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-400"
                >
                  <Store className="h-4 w-4" />
                  Open Seller Studio
                </Link>
                <Link
                  href="/support"
                  className="interactive-btn inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md hover:bg-white/20"
                >
                  <LifeBuoy className="h-4 w-4" />
                  Seller Support
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/customer/dashboard"
                  className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-lg hover:bg-indigo-50"
                >
                  <ShoppingCart className="h-4 w-4 text-indigo-600" />
                  My Orders &amp; Cart
                </Link>
                <button
                  type="button"
                  onClick={onToggleDeals}
                  className="interactive-btn inline-flex items-center gap-2 rounded-2xl border border-amber-300/40 bg-amber-400/20 px-4 py-3 text-sm font-semibold text-amber-100 backdrop-blur-md hover:bg-amber-400/30"
                >
                  <Tag className="h-4 w-4" />
                  {discountedOnly ? "Showing Deals Only" : "Explore All Deals"}
                </button>
                <Link
                  href="/support"
                  className="interactive-btn inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md hover:bg-white/20"
                >
                  <LifeBuoy className="h-4 w-4" />
                  Help &amp; Support
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          {spotlightDeal ? (
            <TiltCard
              maxTilt={5}
              scale={1.015}
              className="gradient-border-glow overflow-hidden rounded-3xl border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-xl"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 animate-pulse" />
                  Top Deal Spotlight
                </span>
                {spotlightDeal.discount_percent > 0 && (
                  <span className="shimmer-overlay rounded-full bg-gradient-to-r from-rose-500 to-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
                    {spotlightDeal.discount_percent}% OFF
                  </span>
                )}
              </div>

              <div className="mt-3.5 flex gap-4">
                <button
                  type="button"
                  onClick={() => onSelectProduct(spotlightDeal)}
                  className="group relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-slate-800/80 ring-1 ring-white/15"
                >
                  {spotlightDeal.display_image ? (
                    <Image
                      src={spotlightDeal.display_image}
                      alt={spotlightDeal.title}
                      fill
                      unoptimized
                      className="object-cover transition duration-500 group-hover:scale-110"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-400">
                      <Package className="h-8 w-8" />
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <p className="text-[11px] font-medium text-indigo-200">
                      {spotlightDeal.category_name}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(spotlightDeal)}
                      className="line-clamp-2 text-left text-sm font-bold text-white transition hover:text-amber-200"
                    >
                      {spotlightDeal.title}
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="text-lg font-extrabold text-white">
                        {formatCurrency(spotlightDeal.effective_price)}
                      </span>
                      {spotlightDeal.discount_percent > 0 && (
                        <span className="text-xs text-slate-400 line-through">
                          {formatCurrency(spotlightDeal.price)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(spotlightDeal)}
                      className="interactive-btn rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-slate-900 shadow hover:bg-amber-100"
                    >
                      {!user ? "Sign in" : "Quick Add"}
                    </button>
                  </div>
                </div>
              </div>
            </TiltCard>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p className="text-xs text-indigo-200">Offers</p>
                <p className="mt-1 text-xl font-bold text-amber-300">
                  Up to 40%
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p className="text-xs text-indigo-200">Support</p>
                <p className="mt-1 text-xl font-bold text-white">24/7</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
