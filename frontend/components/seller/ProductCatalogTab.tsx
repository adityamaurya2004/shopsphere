"use client";

import React from "react";
import Image from "next/image";
import { Edit3, Package, Plus, Trash2 } from "lucide-react";
import { TiltCard } from "@/components/ui/TiltCard";
import { formatCurrency } from "@/lib/api";
import type { Product } from "@/lib/types";

interface ProductCatalogTabProps {
  products: Product[];
  onCreateClick: () => void;
  onEditClick: (product: Product) => void;
  onDeleteClick: (product: Product) => void;
}

export function ProductCatalogTab({
  products,
  onCreateClick,
  onEditClick,
  onDeleteClick,
}: ProductCatalogTabProps) {
  if (products.length === 0) {
    return (
      <div className="animate-fade-up ss-card mt-6 rounded-3xl border-dashed p-12 text-center">
        <Package className="mx-auto h-10 w-10 text-slate-400" />
        <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
          No products listed yet
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Click &ldquo;List New Product&rdquo; to publish your first item on
          ShopSphere.
        </p>
        <button
          type="button"
          onClick={onCreateClick}
          className="interactive-btn glow-btn-emerald mt-4 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add First Product
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {products.map((product, idx) => {
        const {
          id,
          title,
          description,
          display_image,
          discount_percent,
          is_active,
          category_name,
          target_gender,
          effective_price,
          price,
          stock,
        } = product;

        return (
          <TiltCard
            key={id}
            maxTilt={4.5}
            scale={1.012}
            style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }}
            className="animate-fade-up ss-card group flex flex-col overflow-hidden rounded-3xl hover:border-emerald-300/70 hover:shadow-xl dark:hover:border-emerald-500/40"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-stone-100 dark:bg-slate-800">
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
                <span className="shimmer-overlay absolute left-3 top-3 rounded-full bg-gradient-to-r from-rose-600 to-amber-500 px-2.5 py-1 text-[11px] font-bold text-white shadow">
                  {discount_percent}% OFF
                </span>
              )}
              <span
                className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md ${
                  is_active
                    ? "bg-emerald-600/95 text-white"
                    : "bg-slate-700/95 text-white"
                }`}
              >
                {is_active ? "Active" : "Hidden"}
              </span>
            </div>

            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {category_name}
                </span>
                <span className="ss-subtle rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                  {target_gender}
                </span>
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="mt-1 line-clamp-2 flex-1 text-xs text-slate-600 dark:text-slate-300">
                {description}
              </p>

              <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 dark:border-slate-800">
                <div className="tabular-nums">
                  <div className="flex items-baseline gap-1.5">
                    <p className="text-base font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(effective_price)}
                    </p>
                    {discount_percent > 0 && (
                      <span className="text-xs text-slate-400 line-through">
                        {formatCurrency(price)}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs font-medium ${
                      stock <= 5
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    Stock: {stock}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEditClick(product)}
                    className="interactive-btn ss-subtle inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClick(product)}
                    aria-label={`Delete ${title}`}
                    className="interactive-btn inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </TiltCard>
        );
      })}
    </div>
  );
}
