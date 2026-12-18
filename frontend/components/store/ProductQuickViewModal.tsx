"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import { Package, ShoppingCart, X } from "lucide-react";
import { formatCurrency } from "@/lib/api";
import type { Product } from "@/lib/types";

interface ProductQuickViewModalProps {
  product: Product | null;
  isGuest: boolean;
  addingId: number | null;
  onClose: () => void;
  onAddToCart: (product: Product) => void;
}

export function ProductQuickViewModal({
  product,
  isGuest,
  addingId,
  onClose,
  onAddToCart,
}: ProductQuickViewModalProps) {
  useEffect(() => {
    if (!product) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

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
    seller_name,
    stock,
  } = product;

  const audienceText =
    target_gender === "male"
      ? "Men's Collection"
      : target_gender === "female"
        ? "Women's Collection"
        : "Unisex";

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="animate-scale-in glass-modal relative w-full max-w-2xl overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product modal"
          className="interactive-btn absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-slate-600 shadow hover:bg-white hover:text-slate-900 dark:bg-slate-800/90 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="relative h-64 bg-stone-100 dark:bg-slate-800 md:h-full">
            {display_image ? (
              <Image
                src={display_image}
                alt={title}
                fill
                unoptimized
                className="object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-400">
                <Package className="h-16 w-16" />
              </div>
            )}
            {discount_percent > 0 && (
              <span className="shimmer-overlay absolute left-3 top-3 rounded-full bg-gradient-to-r from-rose-600 to-amber-500 px-3 py-1 text-xs font-bold text-white shadow">
                {discount_percent}% OFF
              </span>
            )}
          </div>

          <div className="flex flex-col justify-between p-6">
            <div>
              <div className="flex flex-wrap gap-2">
                <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                  {category_name}
                </span>
                <span className="inline-block rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {audienceText}
                </span>
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Seller: {seller_name}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {description}
              </p>
            </div>

            <div className="mt-6 border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <div className="flex items-baseline justify-between tabular-nums">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    {formatCurrency(effective_price)}
                  </span>
                  {discount_percent > 0 && (
                    <span className="text-sm text-slate-400 line-through">
                      {formatCurrency(price)}
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {stock} left
                </span>
              </div>
              <button
                type="button"
                disabled={stock === 0 || addingId === id}
                onClick={() => {
                  onAddToCart(product);
                  onClose();
                }}
                className="interactive-btn glow-btn-indigo shimmer-overlay mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
              >
                <ShoppingCart className="h-4 w-4" />
                {stock === 0
                  ? "Out of Stock"
                  : isGuest
                    ? "Sign in to Add to Cart"
                    : "Add to Cart"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
