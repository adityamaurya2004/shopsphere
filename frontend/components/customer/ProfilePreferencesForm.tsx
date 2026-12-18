"use client";

import React from "react";
import type { UserGender } from "@/lib/types";

interface ProfilePreferencesFormProps {
  firstName: string;
  lastName: string;
  gender: UserGender;
  phone: string;
  address: string;
  saving: boolean;
  onFirstNameChange: (value: string) => void;
  onLastNameChange: (value: string) => void;
  onGenderChange: (value: UserGender) => void;
  onPhoneChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ProfilePreferencesForm({
  firstName,
  lastName,
  gender,
  phone,
  address,
  saving,
  onFirstNameChange,
  onLastNameChange,
  onGenderChange,
  onPhoneChange,
  onAddressChange,
  onSubmit,
}: ProfilePreferencesFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="animate-fade-up ss-card mt-6 max-w-xl rounded-3xl p-6"
    >
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
        Customer Profile &amp; Preferences
      </h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            First Name
          </label>
          <input
            type="text"
            value={firstName}
            onChange={(e) => onFirstNameChange(e.target.value)}
            className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Last Name
          </label>
          <input
            type="text"
            value={lastName}
            onChange={(e) => onLastNameChange(e.target.value)}
            className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
          />
        </div>
      </div>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Shopping Preference (Personalizes Storefront Picks)
        </label>
        <select
          value={gender}
          onChange={(e) => onGenderChange(e.target.value as UserGender)}
          className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
        >
          <option value="male">Male / Men&apos;s Picks</option>
          <option value="female">Female / Women&apos;s Picks</option>
          <option value="unspecified">All / No Preference</option>
        </select>
      </div>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Phone Number
        </label>
        <input
          type="text"
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
        />
      </div>
      <div className="mt-4">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Default Shipping Address
        </label>
        <textarea
          rows={3}
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          className="ss-input mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
        />
      </div>
      <button
        type="submit"
        disabled={saving}
        className="interactive-btn glow-btn-indigo mt-5 rounded-2xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save Profile"}
      </button>
    </form>
  );
}
