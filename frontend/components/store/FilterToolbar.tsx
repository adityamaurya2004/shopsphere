"use client";

import React from "react";
import { History, Search, SlidersHorizontal, Tag, X } from "lucide-react";
import type { Category, SearchHistoryEntry, UserProfile } from "@/lib/types";

interface FilterToolbarProps {
  user: UserProfile | null;
  categories: Category[];
  searchInput: string;
  selectedCategory: string;
  genderFilter: string;
  discountedOnly: boolean;
  inStockOnly: boolean;
  sort: string;
  frequentSearches: SearchHistoryEntry[];
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onApplySearchQuery: (query: string) => void;
  onDeleteSearchChip: (id: number) => void;
  onCategoryChange: (slug: string) => void;
  onGenderChange: (gender: string) => void;
  onToggleDiscounted: () => void;
  onToggleInStock: (checked: boolean) => void;
  onSortChange: (value: string) => void;
}

export function FilterToolbar({
  user,
  categories,
  searchInput,
  selectedCategory,
  genderFilter,
  discountedOnly,
  inStockOnly,
  sort,
  frequentSearches,
  onSearchInputChange,
  onSearchSubmit,
  onApplySearchQuery,
  onDeleteSearchChip,
  onCategoryChange,
  onGenderChange,
  onToggleDiscounted,
  onToggleInStock,
  onSortChange,
}: FilterToolbarProps) {
  const audienceOptions = [
    { value: "", label: user?.role === "customer" ? "For You" : "All" },
    { value: "male", label: "Men" },
    { value: "female", label: "Women" },
    { value: "unisex", label: "Unisex" },
    { value: "all", label: "Everything" },
  ].filter((opt) => !(user?.role !== "customer" && opt.value === "all"));

  return (
    <section
      style={{ animationDelay: "90ms" }}
      className="animate-fade-up glass-panel mt-7 rounded-3xl p-5"
    >
      <form
        onSubmit={onSearchSubmit}
        className="flex flex-col gap-3 lg:flex-row lg:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            placeholder="Search for jackets, handbags, watches, headphones..."
            className="ss-input w-full rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            className="interactive-btn glow-btn-indigo inline-flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </button>

          <button
            type="button"
            onClick={onToggleDiscounted}
            className={`interactive-btn inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-3 text-xs font-semibold ${
              discountedOnly
                ? "border-amber-500 bg-amber-50 text-amber-800 shadow-sm dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-300"
                : "border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Tag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Deals Only
          </button>

          <label className="interactive-btn inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-3.5 py-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => onToggleInStock(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            In Stock
          </label>

          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white/80 px-3.5 py-2.5 transition focus-within:border-indigo-400 dark:border-slate-700/80 dark:bg-slate-800/70">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={sort}
              onChange={(e) => onSortChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none dark:text-slate-200"
            >
              <option value="recommended" className="dark:bg-slate-900">
                Discounts &amp; Picks First
              </option>
              <option value="newest" className="dark:bg-slate-900">
                Newest Arrivals
              </option>
              <option value="price_asc" className="dark:bg-slate-900">
                Price: Low to High
              </option>
              <option value="price_desc" className="dark:bg-slate-900">
                Price: High to Low
              </option>
              <option value="title" className="dark:bg-slate-900">
                Title: A - Z
              </option>
            </select>
          </div>
        </div>
      </form>

      {user?.role === "customer" && frequentSearches.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-3.5 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            Your Frequent Searches:
          </span>
          {frequentSearches.map((entry) => (
            <div
              key={entry.id}
              className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50/80 text-xs font-medium text-indigo-800 transition hover:-translate-y-0.5 hover:bg-indigo-100/80 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
            >
              <button
                type="button"
                onClick={() => onApplySearchQuery(entry.query)}
                className="px-3 py-1 hover:text-indigo-950 dark:hover:text-white"
              >
                {entry.query}
              </button>
              <button
                type="button"
                aria-label={`Remove ${entry.query}`}
                onClick={() => onDeleteSearchChip(entry.id)}
                className="pr-2 text-indigo-400 transition hover:text-rose-600 dark:hover:text-rose-400"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4 dark:border-slate-800">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onCategoryChange("")}
            className={`interactive-btn rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              selectedCategory === ""
                ? "bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900"
                : "bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onCategoryChange(cat.slug)}
              className={`interactive-btn rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                selectedCategory === cat.slug
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-full bg-slate-100/90 p-1 dark:bg-slate-800/90">
          {audienceOptions.map(({ value, label }) => (
            <button
              key={label}
              type="button"
              onClick={() => onGenderChange(value)}
              className={`interactive-btn rounded-full px-3 py-1 text-xs font-semibold ${
                genderFilter === value
                  ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
