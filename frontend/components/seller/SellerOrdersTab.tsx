"use client";

import React from "react";
import { MapPin, Truck } from "lucide-react";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { formatCurrency } from "@/lib/api";
import type { SellerOrderItem } from "@/lib/types";

export const ITEM_STATUSES = [
  "Pending",
  "Processing",
  "Packed",
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

interface SellerOrdersTabProps {
  orderItems: SellerOrderItem[];
  onQuickStatusChange: (itemId: number, status: string) => void;
  onOpenTracking: (item: SellerOrderItem) => void;
}

export function SellerOrdersTab({
  orderItems,
  onQuickStatusChange,
  onOpenTracking,
}: SellerOrdersTabProps) {
  if (orderItems.length === 0) {
    return (
      <div className="animate-fade-up ss-card mt-6 rounded-3xl border-dashed p-12 text-center">
        <Truck className="mx-auto h-10 w-10 text-slate-400" />
        <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
          No customer orders for your products yet.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      {orderItems.map((item, idx) => {
        const {
          id,
          order_number,
          item_status,
          order_created_at,
          product_title,
          quantity,
          subtotal,
          shipping_name,
          shipping_phone,
          shipping_address,
          courier_name,
          tracking_number,
          current_location,
          estimated_delivery,
        } = item;

        return (
          <RevealOnScroll key={id} delayMs={Math.min(idx, 5) * 45}>
            <div className="ss-card flex flex-col justify-between gap-4 rounded-3xl p-5 hover:border-emerald-300/60 hover:shadow-md dark:hover:border-emerald-500/40 md:flex-row md:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    #{order_number}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    {item_status}
                  </span>
                  <span className="text-xs text-slate-400">
                    {new Date(order_created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {product_title} &times; {quantity} ({formatCurrency(subtotal)})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Ship to: <span className="font-medium">{shipping_name}</span>{" "}
                  &middot; {shipping_phone} &middot; {shipping_address}
                </p>
                {(courier_name ||
                  tracking_number ||
                  current_location ||
                  estimated_delivery) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {courier_name && (
                      <span className="ss-subtle rounded-lg px-2 py-0.5 font-medium">
                        Courier: {courier_name}
                      </span>
                    )}
                    {tracking_number && (
                      <span className="ss-subtle rounded-lg px-2 py-0.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {tracking_number}
                      </span>
                    )}
                    {current_location && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                        <MapPin className="h-3 w-3" />
                        {current_location}
                      </span>
                    )}
                    {estimated_delivery && (
                      <span className="rounded-lg bg-amber-50 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        ETA: {estimated_delivery}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={item_status}
                  onChange={(e) => onQuickStatusChange(id, e.target.value)}
                  aria-label="Quick update status"
                  className="ss-input rounded-xl px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-600"
                >
                  {ITEM_STATUSES.map((st) => (
                    <option key={st} value={st} className="dark:bg-slate-900">
                      {st}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onOpenTracking(item)}
                  className="interactive-btn glow-btn-emerald inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  <Truck className="h-3.5 w-3.5" />
                  Update Tracking
                </button>
              </div>
            </div>
          </RevealOnScroll>
        );
      })}
    </div>
  );
}
