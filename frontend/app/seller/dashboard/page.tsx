"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, LifeBuoy, Package, Plus, Store, Truck } from "lucide-react";
import { ProductCatalogTab } from "@/components/seller/ProductCatalogTab";
import { ProductFormModal } from "@/components/seller/ProductFormModal";
import { SellerOrdersTab } from "@/components/seller/SellerOrdersTab";
import { StoreProfileForm } from "@/components/seller/StoreProfileForm";
import { TrackingUpdateModal } from "@/components/seller/TrackingUpdateModal";
import { NoticeBanner } from "@/components/ui/NoticeBanner";
import { TiltCard } from "@/components/ui/TiltCard";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch, formatCurrency, setTabToken } from "@/lib/api";
import type {
  Category,
  Product,
  SellerDashboardResponse,
  SellerOrderItem,
  UserProfile,
} from "@/lib/types";

type SellerTab = "products" | "orders" | "store";

export default function SellerDashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading, idleTimeoutMinutes, setUser } = useAuth();

  const [tab, setTab] = useState<SellerTab>("products");
  const [dashboard, setDashboard] = useState<SellerDashboardResponse | null>(
    null
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [orderItems, setOrderItems] = useState<SellerOrderItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [trackingOrderItem, setTrackingOrderItem] =
    useState<SellerOrderItem | null>(null);

  const [storeName, setStoreName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [savingStore, setSavingStore] = useState(false);

  const applySellerDashboard = useCallback(
    (dashRes: SellerDashboardResponse) => {
      setDashboard(dashRes);
      if (dashRes.categories?.length) {
        setCategories(dashRes.categories);
        setCategoriesLoading(false);
      }
      setProducts(dashRes.products || []);
      setOrderItems(dashRes.order_items || []);
      setStoreName(dashRes.user.store_name || "");
      setPhone(dashRes.user.phone || "");
      setAddress(dashRes.user.address || "");
    },
    []
  );

  const loadCategories = useCallback(async (): Promise<Category[]> => {
    try {
      const { categories: list = [] } = await apiFetch<{
        categories: Category[];
      }>("/api/categories/");
      setCategories(list);
      return list;
    } catch {
      return [];
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { categories: list = [] } = await apiFetch<{
          categories: Category[];
        }>("/api/categories/");
        if (active) setCategories(list);
      } catch {
        return;
      } finally {
        if (active) setCategoriesLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadSellerData = useCallback(async () => {
    try {
      const dashRes = await apiFetch<SellerDashboardResponse>(
        "/api/seller/dashboard/"
      );
      applySellerDashboard(dashRes);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setTabToken(null);
          setUser(null);
          setDashboard(null);
          router.replace("/login?expired=1&next=/seller/dashboard");
          return;
        }
        if (err.status === 403) {
          router.replace("/forbidden?attempted=seller&role=customer");
          return;
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, [router, applySellerDashboard, setUser]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/seller/dashboard");
      return;
    }
    if (user.role !== "seller") {
      router.replace(`/forbidden?attempted=seller&role=${user.role}`);
      return;
    }
    let active = true;
    (async () => {
      try {
        const dashRes = await apiFetch<SellerDashboardResponse>(
          "/api/seller/dashboard/",
          { cache: "no-store" }
        );
        if (active) applySellerDashboard(dashRes);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            router.replace("/login?expired=1&next=/seller/dashboard");
            return;
          }
          if (err.status === 403) {
            router.replace("/forbidden?attempted=seller&role=customer");
            return;
          }
        }
      } finally {
        if (active) setLoadingData(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, user, router, applySellerDashboard, setUser]);

  async function openCreateModal() {
    setEditingProduct(null);
    setShowProductForm(true);
    if (categories.length === 0) {
      await loadCategories();
    }
  }

  async function openEditModal(product: Product) {
    setEditingProduct(product);
    setShowProductForm(true);
    if (categories.length === 0) {
      await loadCategories();
    }
  }

  async function handleDeleteProduct(product: Product) {
    setBanner(null);
    try {
      const { message } = await apiFetch<{ message: string }>(
        `/api/seller/products/${product.id}/`,
        { method: "DELETE" }
      );
      setBanner({ type: "success", text: message });
      await loadSellerData();
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError ? err.message : "Failed to delete product.",
      });
    }
  }

  async function handleOrderStatusChange(itemId: number, itemStatus: string) {
    setBanner(null);
    try {
      await apiFetch(`/api/seller/orders/${itemId}/status/`, {
        method: "PATCH",
        body: JSON.stringify({ item_status: itemStatus }),
      });
      setBanner({
        type: "success",
        text: `Order item status updated to ${itemStatus}.`,
      });
      await loadSellerData();
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Failed to update order status.",
      });
    }
  }

  async function handleSaveStoreProfile(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    setSavingStore(true);
    try {
      const { user: updatedUser } = await apiFetch<{ user: UserProfile }>(
        "/api/auth/me/",
        {
          method: "PATCH",
          body: JSON.stringify({
            store_name: storeName.trim(),
            phone: phone.trim(),
            address: address.trim(),
          }),
        }
      );
      setUser(updatedUser);
      setBanner({ type: "success", text: "Seller store details saved." });
      await loadSellerData();
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Failed to update store profile.",
      });
    } finally {
      setSavingStore(false);
    }
  }

  if (
    authLoading ||
    loadingData ||
    !user ||
    user.role !== "seller" ||
    !dashboard
  ) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">
        Loading Seller Studio...
      </div>
    );
  }

  const statCards = [
    {
      label: "Listed Products",
      value: (
        <>
          {dashboard?.stats.active_products ?? 0}{" "}
          <span className="text-xs font-normal text-slate-400">
            / {dashboard?.stats.total_products ?? 0}
          </span>
        </>
      ),
      accent: "text-slate-900 dark:text-white",
    },
    {
      label: "Low Stock Alerts",
      value: String(dashboard?.stats.low_stock_products ?? 0),
      accent: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "Units Sold",
      value: String(dashboard?.stats.total_units_sold ?? 0),
      accent: "text-slate-900 dark:text-white",
    },
    {
      label: "Total Revenue",
      value: formatCurrency(dashboard?.stats.total_revenue ?? "0.00"),
      accent: "text-emerald-600 dark:text-emerald-400",
    },
  ];

  const tabs: { key: SellerTab; label: string; icon: React.ReactNode }[] = [
    {
      key: "products",
      label: `My Products (${products.length})`,
      icon: <Package className="h-4 w-4" />,
    },
    {
      key: "orders",
      label: `Orders to Fulfill (${orderItems.length})`,
      icon: <Truck className="h-4 w-4" />,
    },
    {
      key: "store",
      label: "Store Profile",
      icon: <Store className="h-4 w-4" />,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="animate-fade-up ss-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <Store className="h-3.5 w-3.5" />
                Seller Studio
              </span>
              <span className="ss-subtle inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <Clock className="h-3 w-3 text-slate-500 dark:text-slate-400" />
                Auto-logout after {idleTimeoutMinutes}m inactivity
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {user.store_name || user.username}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Publish products, configure discounts, manage stock, and fulfill
              customer orders.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/support"
              className="interactive-btn ss-subtle inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LifeBuoy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Seller Support
            </Link>
            <button
              type="button"
              onClick={openCreateModal}
              className="interactive-btn glow-btn-emerald shimmer-overlay inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              List New Product
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {statCards.map(({ label, value, accent }) => (
            <TiltCard
              key={label}
              maxTilt={4}
              scale={1.01}
              className="ss-subtle rounded-2xl p-4 hover:shadow-md"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {label}
              </p>
              <p
                className={`mt-1.5 text-2xl font-extrabold tabular-nums ${accent}`}
              >
                {value}
              </p>
            </TiltCard>
          ))}
        </div>
      </div>

      {banner && (
        <NoticeBanner
          type={banner.type}
          text={banner.text}
          onDismiss={() => setBanner(null)}
          className="mt-6"
        />
      )}

      <div className="mt-7 flex flex-wrap gap-2 border-b border-slate-200/80 dark:border-slate-800">
        {tabs.map(({ key, label, icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all duration-200 ${
              tab === key
                ? "border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {loadingData ? (
        <div className="ss-card mt-8 space-y-4 rounded-3xl p-8">
          <div className="h-6 w-48 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/80" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/80" />
        </div>
      ) : tab === "products" ? (
        <ProductCatalogTab
          products={products}
          onCreateClick={openCreateModal}
          onEditClick={openEditModal}
          onDeleteClick={handleDeleteProduct}
        />
      ) : tab === "orders" ? (
        <SellerOrdersTab
          orderItems={orderItems}
          onQuickStatusChange={handleOrderStatusChange}
          onOpenTracking={setTrackingOrderItem}
        />
      ) : (
        <StoreProfileForm
          storeName={storeName}
          phone={phone}
          address={address}
          saving={savingStore}
          onStoreNameChange={setStoreName}
          onPhoneChange={setPhone}
          onAddressChange={setAddress}
          onSubmit={handleSaveStoreProfile}
        />
      )}

      {showProductForm && (
        <ProductFormModal
          key={editingProduct ? `edit-${editingProduct.id}` : "create"}
          editingProduct={editingProduct}
          categories={categories}
          categoriesLoading={categoriesLoading}
          onReloadCategories={loadCategories}
          onCategoriesUpdated={setCategories}
          onClose={() => setShowProductForm(false)}
          onSaved={async (msg) => {
            setBanner({ type: "success", text: msg });
            await loadSellerData();
          }}
          onErrorBanner={(msg) => setBanner({ type: "error", text: msg })}
        />
      )}

      {trackingOrderItem && (
        <TrackingUpdateModal
          key={trackingOrderItem.id}
          orderItem={trackingOrderItem}
          onClose={() => setTrackingOrderItem(null)}
          onPublished={async (msg) => {
            setBanner({ type: "success", text: msg });
            await loadSellerData();
          }}
        />
      )}
    </div>
  );
}
