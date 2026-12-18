"use client";

import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  MapPin,
  Truck,
  XCircle,
} from "lucide-react";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { formatCurrency } from "@/lib/api";
import type { OrderCustomer, OrderItemCustomer } from "@/lib/types";

const TRACKING_STEPS = [
  { key: "ordered", label: "Ordered" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

function getTrackingStepIndex(status: string): number {
  switch (status) {
    case "Pending":
      return 0;
    case "Processing":
    case "Packed":
      return 1;
    case "Shipped":
      return 2;
    case "Out for Delivery":
      return 3;
    case "Delivered":
      return 4;
    default:
      return 0;
  }
}

function TrackedOrderItem({ item }: { item: OrderItemCustomer }) {
  const [expanded, setExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const isCancelled = item.item_status === "Cancelled";
  const currentStepIdx = getTrackingStepIndex(item.item_status);

  function copyTracking() {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      item.tracking_number
    ) {
      void navigator.clipboard.writeText(item.tracking_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <div className="ss-subtle rounded-2xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
        <div>
          <p className="font-bold text-slate-900 dark:text-white">
            {item.product_title} &times; {item.quantity}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Seller: {item.seller_name}
          </p>
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              isCancelled
                ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                : item.item_status === "Delivered"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                  : "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300"
            }`}
          >
            {item.item_status}
          </span>
          <span className="font-bold text-slate-900 dark:text-white">
            {formatCurrency(item.subtotal)}
          </span>
        </div>
      </div>

      {isCancelled ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>This item was cancelled.</span>
        </div>
      ) : (
        <div className="mt-4">
          <div className="relative flex items-center justify-between">
            <div className="absolute left-4 right-4 top-3.5 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div
              className="absolute left-4 top-3.5 h-1 rounded-full bg-emerald-500 transition-all duration-700 ease-out"
              style={{
                width: `calc(${(currentStepIdx / (TRACKING_STEPS.length - 1)) * 100}% - 16px)`,
              }}
            />
            {TRACKING_STEPS.map((step, idx) => {
              const completed = idx <= currentStepIdx;
              const isCurrent = idx === currentStepIdx;
              return (
                <div
                  key={step.key}
                  className="relative z-10 flex flex-col items-center text-center"
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-300 ${
                      completed
                        ? "border-emerald-500 bg-emerald-500 text-white shadow-sm"
                        : "border-slate-300 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-900"
                    } ${
                      isCurrent && item.item_status !== "Delivered"
                        ? "animate-pulse ring-4 ring-emerald-500/25"
                        : ""
                    }`}
                  >
                    {completed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                  </span>
                  <span
                    className={`mt-1.5 text-[10px] font-semibold sm:text-[11px] ${
                      completed
                        ? "text-slate-900 dark:text-white"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="ss-card mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
          <span>
            Courier:{" "}
            <strong className="text-slate-900 dark:text-white">
              {item.courier_name || "Assigning Courier"}
            </strong>
          </span>
          {item.tracking_number && (
            <span className="inline-flex items-center gap-1.5">
              Tracking ID:{" "}
              <strong className="font-mono text-slate-900 dark:text-white">
                {item.tracking_number}
              </strong>
              <button
                type="button"
                onClick={copyTracking}
                className="interactive-btn rounded p-0.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/20"
                title="Copy tracking ID"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 animate-pop-bounce text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </span>
          )}
          {item.current_location && (
            <span className="inline-flex items-center gap-1 font-medium text-indigo-700 dark:text-indigo-400">
              <MapPin className="h-3.5 w-3.5" />
              {item.current_location}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {item.estimated_delivery &&
            item.item_status !== "Delivered" &&
            !isCancelled && (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Est. Delivery:{" "}
                {new Date(item.estimated_delivery).toLocaleDateString()}
              </span>
            )}
          {item.tracking_events?.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {expanded ? "Hide Updates" : "Track Details"}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {expanded && item.tracking_events?.length > 0 && (
        <div className="animate-slide-down ss-card mt-3 rounded-xl px-4 py-3">
          <ol className="relative ml-2 space-y-3 border-l-2 border-emerald-200 pl-4 dark:border-emerald-500/30">
            {[...item.tracking_events].reverse().map((evt, idx) => (
              <li key={evt.id} className="relative">
                <span
                  className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${
                    idx === 0
                      ? "animate-pulse bg-emerald-500 ring-4 ring-emerald-500/20"
                      : "bg-emerald-300 dark:bg-emerald-700"
                  }`}
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {evt.title}
                    {evt.location && (
                      <span className="ml-1.5 font-medium text-indigo-700 dark:text-indigo-400">
                        &middot; {evt.location}
                      </span>
                    )}
                  </p>
                  <span className="text-[11px] text-slate-400">
                    {new Date(evt.created_at).toLocaleString()}
                  </span>
                </div>
                {evt.note && (
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {evt.note}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function OrdersTrackingList({ orders }: { orders: OrderCustomer[] }) {
  if (orders.length === 0) {
    return (
      <div className="animate-fade-up ss-card mt-6 rounded-3xl border-dashed p-12 text-center">
        <Truck className="mx-auto h-10 w-10 text-slate-400" />
        <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
          You have not placed any orders yet.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      {orders.map(
        (
          {
            id,
            order_number,
            created_at,
            shipping_name,
            shipping_phone,
            status,
            total_amount,
            items,
          },
          idx
        ) => (
          <RevealOnScroll key={id} delayMs={Math.min(idx, 5) * 50}>
            <div className="ss-card rounded-3xl p-5 hover:shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Order #{order_number}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Placed on {new Date(created_at).toLocaleString()} &middot;
                    Ship to {shipping_name} ({shipping_phone})
                  </p>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    {status}
                  </span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">
                    {formatCurrency(total_amount)}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-5">
                {items.map((item) => (
                  <TrackedOrderItem key={item.id} item={item} />
                ))}
              </div>
            </div>
          </RevealOnScroll>
        )
      )}
    </div>
  );
}
