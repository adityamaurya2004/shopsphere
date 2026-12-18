"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Flame, LifeBuoy, Package, Sparkles, Truck } from "lucide-react";
import { FilterToolbar } from "@/components/store/FilterToolbar";
import { HeroShowcase } from "@/components/store/HeroShowcase";
import { ProductCard } from "@/components/store/ProductCard";
import { ProductQuickViewModal } from "@/components/store/ProductQuickViewModal";
import { NoticeBanner } from "@/components/ui/NoticeBanner";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch } from "@/lib/api";
import type { Category, Product, SearchHistoryEntry } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const { user, refreshCartCount } = useAuth();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState("recommended");

  const [frequentSearches, setFrequentSearches] = useState<
    SearchHistoryEntry[]
  >([]);
  const [searchPicks, setSearchPicks] = useState<Product[]>([]);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [recentlyAddedId, setRecentlyAddedId] = useState<number | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isFirstFetchRef = useRef(true);

  const loadSearchHistory = useCallback(async () => {
    if (!user || user.role !== "customer") {
      setFrequentSearches([]);
      setSearchPicks([]);
      return;
    }
    try {
      const { frequent_searches = [], recommended_products = [] } =
        await apiFetch<{
          frequent_searches: SearchHistoryEntry[];
          recommended_products: Product[];
        }>("/api/customer/search-history/");
      setFrequentSearches(frequent_searches);
      setSearchPicks(recommended_products);
    } catch {
      setFrequentSearches([]);
      setSearchPicks([]);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { categories: items = [] } = await apiFetch<{
          categories: Category[];
        }>("/api/categories/");
        if (active) setCategories(items);
      } catch {
        if (active) setCategories([]);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || user.role !== "customer") return;
    let active = true;
    (async () => {
      try {
        const { frequent_searches = [], recommended_products = [] } =
          await apiFetch<{
            frequent_searches: SearchHistoryEntry[];
            recommended_products: Product[];
          }>("/api/customer/search-history/");
        if (!active) return;
        setFrequentSearches(frequent_searches);
        setSearchPicks(recommended_products);
      } catch {
        if (!active) return;
        setFrequentSearches([]);
        setSearchPicks([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    const delayMs = isFirstFetchRef.current ? 0 : 160;
    isFirstFetchRef.current = false;

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
        if (selectedCategory) params.set("category", selectedCategory);
        if (genderFilter) params.set("gender", genderFilter);
        if (discountedOnly) params.set("discounted_only", "true");
        if (inStockOnly) params.set("in_stock", "true");
        if (sort) params.set("sort", sort);

        const query = params.toString();
        const { products: items = [] } = await apiFetch<{
          products: Product[];
        }>(`/api/products/${query ? `?${query}` : ""}`);
        if (active) setProducts(items);
      } catch {
        if (active) setProducts([]);
      } finally {
        if (active) setLoading(false);
      }
    }, delayMs);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    appliedSearch,
    selectedCategory,
    genderFilter,
    discountedOnly,
    inStockOnly,
    sort,
    user?.id,
    user?.gender,
  ]);

  async function recordAndApplySearch(queryText: string) {
    const cleaned = queryText.trim();
    setSearchInput(cleaned);
    setAppliedSearch(cleaned);
    if (user?.role === "customer" && cleaned.length >= 2) {
      try {
        await apiFetch("/api/customer/search-history/", {
          method: "POST",
          body: JSON.stringify({ query: cleaned }),
        });
        await loadSearchHistory();
      } catch {
        return;
      }
    }
  }

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    await recordAndApplySearch(searchInput);
  }

  async function handleDeleteSearchChip(id: number) {
    try {
      await apiFetch(`/api/customer/search-history/${id}/`, {
        method: "DELETE",
      });
      await loadSearchHistory();
    } catch {
      return;
    }
  }

  async function handleAddToCart(product: Product) {
    setBanner(null);

    if (!user) {
      router.push("/login?next=/");
      return;
    }

    if (user.role === "seller") {
      setBanner({
        type: "error",
        text: "Seller accounts cannot purchase items. Please sign in with a customer account to shop.",
      });
      return;
    }

    setAddingId(product.id);
    try {
      await apiFetch("/api/customer/cart/add/", {
        method: "POST",
        body: JSON.stringify({ product_id: product.id, quantity: 1 }),
      });
      await refreshCartCount();
      setRecentlyAddedId(product.id);
      setTimeout(() => {
        setRecentlyAddedId((prev) => (prev === product.id ? null : prev));
      }, 1800);
      setBanner({
        type: "success",
        text: `Added "${product.title}" to your cart.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError ? err.message : "Failed to add item to cart.",
      });
    } finally {
      setAddingId(null);
    }
  }

  const spotlightDeal =
    products.find((p) => p.discount_percent > 0) || products[0] || null;

  const showPersonalizedPicks =
    user?.role === "customer" &&
    searchPicks.length > 0 &&
    !appliedSearch &&
    !selectedCategory &&
    !discountedOnly;

  const sectionHeading =
    user?.role === "customer" && user.gender === "female" && !genderFilter
      ? "Top Deals & Women's Collection"
      : user?.role === "customer" && user.gender === "male" && !genderFilter
        ? "Top Deals & Men's Collection"
        : "Top Deals & Marketplace";

  return (
    <div className="pb-16">
      <div className="animate-gradient-surface border-b border-indigo-900/10 bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 px-4 py-2 text-center text-xs font-medium text-white">
        <span className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Flame className="h-3.5 w-3.5 animate-pulse text-amber-300" />
            Top Discounts Always Featured First
          </span>
          <span className="hidden opacity-50 sm:inline">|</span>
          <span className="inline-flex items-center gap-1">
            <Truck className="h-3.5 w-3.5" />
            Free Express Shipping
          </span>
          <span className="hidden opacity-50 sm:inline">|</span>
          <Link
            href="/support"
            className="underline decoration-white/50 underline-offset-2 transition hover:text-amber-200"
          >
            24/7 Care Support
          </Link>
        </span>
      </div>

      <div className="mx-auto max-w-7xl px-4 pt-7 sm:px-6 lg:px-8">
        <HeroShowcase
          user={user}
          spotlightDeal={spotlightDeal}
          discountedOnly={discountedOnly}
          onToggleDeals={() => setDiscountedOnly((prev) => !prev)}
          onSelectProduct={setSelectedProduct}
          onAddToCart={handleAddToCart}
        />

        {banner && (
          <NoticeBanner
            type={banner.type}
            text={banner.text}
            actionHref={
              banner.type === "success" && user?.role === "customer"
                ? "/customer/dashboard"
                : undefined
            }
            actionLabel="View Cart & Checkout"
            onDismiss={() => setBanner(null)}
            className="mt-6"
          />
        )}

        <FilterToolbar
          user={user}
          categories={categories}
          searchInput={searchInput}
          selectedCategory={selectedCategory}
          genderFilter={genderFilter}
          discountedOnly={discountedOnly}
          inStockOnly={inStockOnly}
          sort={sort}
          frequentSearches={frequentSearches}
          onSearchInputChange={(val) => {
            setSearchInput(val);
            setAppliedSearch(val);
          }}
          onSearchSubmit={handleSearchSubmit}
          onApplySearchQuery={recordAndApplySearch}
          onDeleteSearchChip={handleDeleteSearchChip}
          onCategoryChange={setSelectedCategory}
          onGenderChange={setGenderFilter}
          onToggleDiscounted={() => setDiscountedOnly((prev) => !prev)}
          onToggleInStock={setInStockOnly}
          onSortChange={setSort}
        />

        {showPersonalizedPicks && (
          <RevealOnScroll className="mt-10">
            <section>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                    <Sparkles className="h-4 w-4 animate-pulse" />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Picked From Your Frequent Searches
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Matched to items you look for most often, with deals
                      ranked first
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {searchPicks.slice(0, 4).map((product, index) => (
                  <ProductCard
                    key={`pick-${product.id}`}
                    product={product}
                    index={index}
                    compact
                    isGuest={!user}
                    addingId={addingId}
                    recentlyAddedId={recentlyAddedId}
                    onInspect={setSelectedProduct}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>
            </section>
          </RevealOnScroll>
        )}

        <RevealOnScroll className="mt-10" delayMs={60}>
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  {sectionHeading}
                  <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
                    ({products.length} items)
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Highest discounts are prioritized at the top
                </p>
              </div>

              <Link
                href="/support"
                className="interactive-btn ss-card inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300/70 dark:text-slate-200"
              >
                <LifeBuoy className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Need help choosing or ordering?
              </Link>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="ss-card h-96 animate-pulse rounded-3xl p-4"
                  >
                    <div className="h-52 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
                    <div className="mt-4 h-4 w-2/3 rounded bg-slate-200/70 dark:bg-slate-800" />
                    <div className="mt-2 h-4 w-1/3 rounded bg-slate-200/70 dark:bg-slate-800" />
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="animate-fade-up ss-card rounded-3xl border-dashed px-6 py-16 text-center">
                <Package className="mx-auto h-10 w-10 text-slate-400" />
                <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                  No matching products found
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Try clearing your filters or switch to &ldquo;Everything&rdquo;
                  to browse all items.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    index={index}
                    isGuest={!user}
                    addingId={addingId}
                    recentlyAddedId={recentlyAddedId}
                    onInspect={setSelectedProduct}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>
            )}
          </section>
        </RevealOnScroll>
      </div>

      <ProductQuickViewModal
        product={selectedProduct}
        isGuest={!user}
        addingId={addingId}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />
    </div>
  );
}
