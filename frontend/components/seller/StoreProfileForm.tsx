"use client";

import React from "react";

interface StoreProfileFormProps {
  storeName: string;
  phone: string;
  address: string;
  saving: boolean;
  onStoreNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function StoreProfileForm({
  storeName,
  phone,
  address,
  saving,
  onStoreNameChange,
  onPhoneChange,
  onAddressChange,
  onSubmit,
}: StoreProfileFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="animate-fade-up ss-card mt-6 max-w-xl rounded-3xl p-6"
    >
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
        Seller Store Information
      </h2>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Store / Brand Name
        </label>
        <input
          type="text"
          required
          value={storeName}
          onChange={(e) => onStoreNameChange(e.target.value)}
          className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
        />
      </div>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Business Phone
        </label>
        <input
          type="text"
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
        />
      </div>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Warehouse / Return Address
        </label>
        <textarea
          rows={3}
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
        />
      </div>
      <button
        type="submit"
        disabled={saving}
        className="interactive-btn glow-btn-emerald mt-5 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Update Store Profile"}
      </button>
    </form>
  );
}
