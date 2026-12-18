"use client";

import React, { useEffect, useState } from "react";
import { Truck, X } from "lucide-react";
import { ITEM_STATUSES } from "@/components/seller/SellerOrdersTab";
import { ApiError, apiFetch } from "@/lib/api";
import type { SellerOrderItem } from "@/lib/types";

const COURIER_PRESETS = [
  "ShopSphere Express",
  "Delhivery",
  "BlueDart",
  "Ecom Express",
  "Shadowfax",
];

interface TrackingUpdateModalProps {
  orderItem: SellerOrderItem;
  onClose: () => void;
  onPublished: (message: string) => Promise<void>;
}

export function TrackingUpdateModal({
  orderItem,
  onClose,
  onPublished,
}: TrackingUpdateModalProps) {
  const [status, setStatus] = useState(orderItem.item_status);
  const [courier, setCourier] = useState(
    orderItem.courier_name || "ShopSphere Express"
  );
  const [trackingNumber, setTrackingNumber] = useState(
    orderItem.tracking_number || ""
  );
  const [location, setLocation] = useState(orderItem.current_location || "");
  const [eta, setEta] = useState(orderItem.estimated_delivery || "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      await apiFetch(`/api/seller/orders/${orderItem.id}/status/`, {
        method: "PATCH",
        body: JSON.stringify({
          item_status: status,
          courier_name: courier.trim(),
          tracking_number: trackingNumber.trim(),
          current_location: location.trim(),
          estimated_delivery: eta || null,
          tracking_note: note.trim(),
        }),
      });
      await onPublished(
        `Delivery tracking updated to ${status} for #${orderItem.order_number}.`
      );
      onClose();
    } catch (err) {
      setModalError(
        err instanceof ApiError
          ? err.message
          : "Failed to update delivery tracking."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="animate-scale-in glass-modal max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200/70 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Update Delivery Tracking
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              #{orderItem.order_number} &middot; {orderItem.product_title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="interactive-btn rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {modalError && (
            <div
              role="alert"
              className="animate-slide-down rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {modalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Delivery Stage <span className="text-rose-500">*</span>
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="ss-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm font-semibold outline-none focus:border-emerald-600"
            >
              {ITEM_STATUSES.map((st) => (
                <option key={st} value={st} className="dark:bg-slate-900">
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Courier Partner
            </label>
            <input
              type="text"
              value={courier}
              onChange={(e) => setCourier(e.target.value)}
              placeholder="e.g. Delhivery, BlueDart"
              className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {COURIER_PRESETS.map((cp) => (
                <button
                  key={cp}
                  type="button"
                  onClick={() => setCourier(cp)}
                  className={`interactive-btn rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    courier === cp
                      ? "bg-emerald-600 text-white"
                      : "ss-subtle text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {cp}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tracking / AWB ID
              </label>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Auto-generated if blank"
                className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Estimated Delivery Date
              </label>
              <input
                type="date"
                value={eta}
                onChange={(e) => setEta(e.target.value)}
                className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Current Hub / City Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Arrived at Bengaluru Mother Hub"
              className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Customer Update Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Dispatched from seller hub, arriving soon"
              className="ss-input mt-1 w-full rounded-xl px-3.5 py-2 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          {orderItem.tracking_events?.length > 0 && (
            <div className="ss-subtle rounded-2xl p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Previous Tracking History
              </p>
              <div className="mt-2 space-y-2">
                {orderItem.tracking_events.map((evt) => (
                  <div
                    key={evt.id}
                    className="text-xs text-slate-600 dark:text-slate-300"
                  >
                    <span className="font-semibold text-slate-800 dark:text-white">
                      {evt.title}
                    </span>
                    {evt.location ? ` · ${evt.location}` : ""} &middot;{" "}
                    <span className="text-slate-400">
                      {new Date(evt.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="interactive-btn ss-subtle rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="interactive-btn glow-btn-emerald inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              <Truck className="h-4 w-4" />
              {saving ? "Saving..." : "Publish Tracking Update"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
