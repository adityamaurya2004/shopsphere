"use client";

import React from "react";
import Image from "next/image";
import { Check, Flame, Package, ShoppingCart } from "lucide-react";
import { TiltCard } from "@/components/ui/TiltCard";
import { formatCurrency } from "@/lib/api";
import type { Product } from "@/lib/types";

interface ProductCardProps {
  product: Product;
  index?: number;
  compact?: boolean;
  isGuest: boolean;
  addingId: number | null;
  recentlyAddedId: number | null;
  onInspect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export function ProductCard({
  product,
  index = 0,
  compact = false,
  isGuest,
  addingId,
  recentlyAddedId,
  onInspect,
  onAddToCart,
}: ProductCardProps) {
  const {
    id,
    title,
    description,
    display_image,
    discount_percent,
    price,
    effective_price,
    category_name,
    target_gender,
    stock,
    seller_name,
  } = product;

  const isAdding = addingId === id;
  const justAdded = recentlyAddedId === id;
  const savings = Number(price) - Number(effective_price);
  const audienceLabel =
    target_gender === "male"
      ? "Men"
      : target_gender === "female"
        ? "Women"
        : "Unisex";

  const delayStyle = {
    animationDelay: `${Math.min(index, 9) * 45}ms`,
  };

  if (compact) {
    return (
      <TiltCard
        maxTilt={4.5}
        scale={1.015}
        style={delayStyle}
        className="animate-fade-up ss-card group flex flex-col overflow-hidden rounded-3xl hover:border-indigo-300/70 hover:shadow-xl dark:hover:border-indigo-500/40"
      >
        <button
          type="button"
          onClick={() => onInspect(product)}
          className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 text-left dark:bg-slate-800"
        >
          {display_image ? (
            <Image
              src={display_image}
              alt={title}
              fill
              unoptimized
              className="object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-slate-400">
              <Package className="h-10 w-10" />
            </div>
          )}
          {discount_percent > 0 && (
            <span className="shimmer-overlay absolute left-3 top-3 rounded-full bg-gradient-to-r from-rose-600 to-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
              {discount_percent}% OFF
            </span>
          )}
        </button>

        <div className="flex flex-1 flex-col p-4">
          <button
            type="button"
            onClick={() => onInspect(product)}
            className="line-clamp-1 text-left text-sm font-bold text-slate-900 transition hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
          >
            {title}
          </button>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-base font-bold text-slate-900 dark:text-white">
              {formatCurrency(effective_price)}
            </span>
            {discount_percent > 0 && (
              <span className="text-xs text-slate-400 line-through">
                {formatCurrency(price)}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={stock === 0 || isAdding}
            onClick={() => onAddToCart(product)}
            className={`interactive-btn glow-btn-indigo mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white disabled:bg-slate-300 dark:disabled:bg-slate-700 ${
              justAdded
                ? "animate-pop-bounce bg-emerald-600"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Added
              </>
            ) : (
              <>
                <ShoppingCart className="h-3.5 w-3.5" />
                Add to Cart
              </>
            )}
          </button>
        </div>
      </TiltCard>
    );
  }

  return (
    <TiltCard
      maxTilt={5}
      scale={1.015}
      style={delayStyle}
      className="animate-fade-up ss-card group flex flex-col overflow-hidden rounded-3xl hover:border-indigo-300/70 hover:shadow-xl dark:hover:border-indigo-500/40"
    >
      <button
        type="button"
        onClick={() => onInspect(product)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 text-left dark:bg-slate-800"
      >
        {display_image ? (
          <Image
            src={display_image}
            alt={title}
            fill
            unoptimized
            className="object-cover transition duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200 text-slate-400 dark:from-slate-800 dark:to-slate-900">
            <Package className="h-12 w-12 transition duration-300 group-hover:scale-110" />
          </div>
        )}

        <div className="absolute left-3.5 top-3.5 flex flex-wrap gap-1.5">
          {discount_percent > 0 && (
            <span className="shimmer-overlay inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-600 to-amber-500 px-3 py-1 text-[11px] font-bold text-white shadow">
              <Flame className="h-3 w-3" />
              {discount_percent}% OFF
            </span>
          )}
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-md dark:bg-slate-900/85 dark:text-slate-100">
            {category_name}
          </span>
        </div>

        <span className="absolute right-3.5 top-3.5 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-md">
          {audienceLabel}
        </span>

        {stock === 0 && (
          <span className="absolute bottom-3.5 right-3.5 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow">
            Out of Stock
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col p-5">
        <button
          type="button"
          onClick={() => onInspect(product)}
          className="text-left text-base font-bold leading-snug text-slate-900 transition hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
        >
          {title}
        </button>
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          Sold by {seller_name || "Verified Seller"}
        </p>
        <p className="mt-2.5 line-clamp-2 flex-1 text-sm text-slate-600 dark:text-slate-300">
          {description}
        </p>

        <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="tabular-nums">
            <div className="flex items-baseline gap-2">
              <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(effective_price)}
              </p>
              {discount_percent > 0 && (
                <span className="text-xs text-slate-400 line-through">
                  {formatCurrency(price)}
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold">
              {discount_percent > 0 && savings > 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400">
                  Save {formatCurrency(savings)}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  {stock > 0 ? `${stock} in stock` : "Currently unavailable"}
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={stock === 0 || isAdding}
            onClick={() => onAddToCart(product)}
            className={`interactive-btn glow-btn-indigo inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700 ${
              justAdded
                ? "animate-pop-bounce bg-emerald-600"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Added
              </>
            ) : (
              <>
                <ShoppingCart className="h-3.5 w-3.5" />
                {isAdding
                  ? "Adding..."
                  : isGuest
                    ? "Sign in to Buy"
                    : "Add to Cart"}
              </>
            )}
          </button>
        </div>
      </div>
    </TiltCard>
  );
}
