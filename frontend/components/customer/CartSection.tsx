"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Minus, Package, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/api";
import type { CartItem } from "@/lib/types";

interface CartSectionProps {
  cartItems: CartItem[];
  cartSubtotal: string;
  totalSavings: number;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  checkingOut: boolean;
  onShippingNameChange: (value: string) => void;
  onShippingPhoneChange: (value: string) => void;
  onShippingAddressChange: (value: string) => void;
  onUpdateQuantity: (itemId: number, newQty: number) => void;
  onRemoveItem: (itemId: number) => void;
  onCheckout: (e: React.FormEvent) => void;
}

export function CartSection({
  cartItems,
  cartSubtotal,
  totalSavings,
  shippingName,
  shippingPhone,
  shippingAddress,
  checkingOut,
  onShippingNameChange,
  onShippingPhoneChange,
  onShippingAddressChange,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}: CartSectionProps) {
  return (
    <div className="animate-fade-up mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {cartItems.length === 0 ? (
          <div className="ss-card rounded-3xl border-dashed p-12 text-center">
            <ShoppingCart className="mx-auto h-10 w-10 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
              Your cart is empty
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Explore products on the marketplace and add items to checkout.
            </p>
            <Link
              href="/"
              className="interactive-btn glow-btn-indigo mt-4 inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Start Shopping
            </Link>
          </div>
        ) : (
          cartItems.map(
            (
              {
                id,
                title,
                display_image,
                seller_name,
                price,
                original_price,
                discount_percent,
                quantity,
                stock,
                line_total,
              },
              idx
            ) => (
              <div
                key={id}
                style={{ animationDelay: `${Math.min(idx, 6) * 45}ms` }}
                className="animate-fade-up ss-card flex flex-col gap-4 rounded-3xl p-4 hover:border-indigo-300/60 hover:shadow-md dark:hover:border-indigo-500/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-stone-100 dark:bg-slate-800">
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
                        <Package className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Seller: {seller_name}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
                      <span>{formatCurrency(price)} each</span>
                      {discount_percent > 0 && (
                        <>
                          <span className="text-xs font-normal text-slate-400 line-through">
                            {formatCurrency(original_price)}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            {discount_percent}% OFF
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="ss-subtle flex items-center rounded-xl">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(id, quantity - 1)}
                      className="interactive-btn p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={quantity >= stock}
                      onClick={() => onUpdateQuantity(id, quantity + 1)}
                      className="interactive-btn p-2 text-slate-600 hover:text-slate-900 disabled:opacity-40 dark:text-slate-300 dark:hover:text-white"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="text-right tabular-nums">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(line_total)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(id)}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-rose-600 transition hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )
          )
        )}
      </div>

      <div className="glass-panel rounded-3xl p-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Checkout Summary
        </h2>
        <div className="mt-4 space-y-2 border-b border-slate-200/70 pb-4 text-sm tabular-nums dark:border-slate-800">
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Subtotal</span>
            <span>{formatCurrency(cartSubtotal)}</span>
          </div>
          {totalSavings > 0 && (
            <div className="flex justify-between font-medium text-emerald-600 dark:text-emerald-400">
              <span>Discount Savings</span>
              <span>-{formatCurrency(totalSavings)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Shipping</span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              Free
            </span>
          </div>
          <div className="flex justify-between pt-2 text-base font-extrabold text-slate-900 dark:text-white">
            <span>Total</span>
            <span>{formatCurrency(cartSubtotal)}</span>
          </div>
        </div>

        <form onSubmit={onCheckout} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Recipient Name
            </label>
            <input
              type="text"
              required
              value={shippingName}
              onChange={(e) => onShippingNameChange(e.target.value)}
              className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Contact Phone
            </label>
            <input
              type="text"
              required
              value={shippingPhone}
              onChange={(e) => onShippingPhoneChange(e.target.value)}
              placeholder="+91 9876543210"
              className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Delivery Address
            </label>
            <textarea
              required
              rows={3}
              value={shippingAddress}
              onChange={(e) => onShippingAddressChange(e.target.value)}
              placeholder="House/Flat No, Street, City, PIN Code"
              className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
          <button
            type="submit"
            disabled={cartItems.length === 0 || checkingOut}
            className="interactive-btn glow-btn-indigo shimmer-overlay w-full rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-700"
          >
            {checkingOut ? "Processing Order..." : "Place Order"}
          </button>
        </form>
      </div>
    </div>
  );
}
