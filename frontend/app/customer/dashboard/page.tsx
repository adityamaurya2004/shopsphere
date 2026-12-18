"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  LifeBuoy,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserCheck,
} from "lucide-react";
import { CartSection } from "@/components/customer/CartSection";
import { OrdersTrackingList } from "@/components/customer/OrderTrackingCard";
import { ProfilePreferencesForm } from "@/components/customer/ProfilePreferencesForm";
import { NoticeBanner } from "@/components/ui/NoticeBanner";
import { TiltCard } from "@/components/ui/TiltCard";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch, formatCurrency, setTabToken } from "@/lib/api";
import type {
  CartItem,
  CustomerDashboardResponse,
  OrderCustomer,
  UserGender,
  UserProfile,
} from "@/lib/types";

type CustomerTab = "cart" | "orders" | "profile";

export default function CustomerDashboardPage() {
  const router = useRouter();
  const {
    user,
    loading: authLoading,
    idleTimeoutMinutes,
    setUser,
    refreshCartCount,
  } = useAuth();

  const [tab, setTab] = useState<CustomerTab>("cart");
  const [dashboard, setDashboard] = useState<CustomerDashboardResponse | null>(
    null
  );
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartSubtotal, setCartSubtotal] = useState("0.00");
  const [orders, setOrders] = useState<OrderCustomer[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [shippingName, setShippingName] = useState("");
  const [shippingPhone, setShippingPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);

  const [profileFirstName, setProfileFirstName] = useState("");
  const [profileLastName, setProfileLastName] = useState("");
  const [profileGender, setProfileGender] = useState<UserGender>("unspecified");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const applyCustomerPayload = useCallback(
    (dashRes: CustomerDashboardResponse) => {
      setDashboard(dashRes);
      setCartItems(dashRes.cart_items || []);
      setCartSubtotal(dashRes.cart_subtotal || "0.00");
      setOrders(dashRes.orders || dashRes.recent_orders || []);

      const {
        first_name,
        last_name,
        username,
        phone,
        address,
        gender,
      } = dashRes.user;

      setShippingName([first_name, last_name].filter(Boolean).join(" ") || username);
      setShippingPhone(phone || "");
      setShippingAddress(address || "");
      setProfileFirstName(first_name || "");
      setProfileLastName(last_name || "");
      setProfileGender(gender || "unspecified");
      setProfilePhone(phone || "");
      setProfileAddress(address || "");
    },
    []
  );

  const loadCustomerData = useCallback(async () => {
    try {
      const dashRes = await apiFetch<CustomerDashboardResponse>(
        "/api/customer/dashboard/"
      );
      applyCustomerPayload(dashRes);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setTabToken(null);
          setUser(null);
          setDashboard(null);
          router.replace("/login?expired=1&next=/customer/dashboard");
          return;
        }
        if (err.status === 403) {
          router.replace("/forbidden?attempted=customer&role=seller");
          return;
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, [router, applyCustomerPayload, setUser]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/customer/dashboard");
      return;
    }
    if (user.role !== "customer") {
      router.replace(`/forbidden?attempted=customer&role=${user.role}`);
      return;
    }
    let active = true;
    (async () => {
      try {
        const dashRes = await apiFetch<CustomerDashboardResponse>(
          "/api/customer/dashboard/",
          { cache: "no-store" }
        );
        if (active) applyCustomerPayload(dashRes);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError) {
          if (err.status === 401) {
            router.replace("/login?expired=1&next=/customer/dashboard");
            return;
          }
          if (err.status === 403) {
            router.replace("/forbidden?attempted=customer&role=seller");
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
  }, [authLoading, user, router, applyCustomerPayload, setUser]);

  async function handleUpdateCartQuantity(itemId: number, newQty: number) {
    setStatusMessage(null);
    try {
      await apiFetch(`/api/customer/cart/${itemId}/`, {
        method: "PATCH",
        body: JSON.stringify({ quantity: newQty }),
      });
      await Promise.all([loadCustomerData(), refreshCartCount()]);
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not update cart.",
      });
    }
  }

  async function handleRemoveCartItem(itemId: number) {
    setStatusMessage(null);
    try {
      await apiFetch(`/api/customer/cart/${itemId}/`, { method: "DELETE" });
      await Promise.all([loadCustomerData(), refreshCartCount()]);
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not remove item.",
      });
    }
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setCheckingOut(true);
    try {
      const { order } = await apiFetch<{ message: string; order: OrderCustomer }>(
        "/api/customer/orders/checkout/",
        {
          method: "POST",
          body: JSON.stringify({
            shipping_name: shippingName.trim(),
            shipping_phone: shippingPhone.trim(),
            shipping_address: shippingAddress.trim(),
          }),
        }
      );
      setStatusMessage({
        type: "success",
        text: `Order ${order.order_number} placed successfully!`,
      });
      await Promise.all([loadCustomerData(), refreshCartCount()]);
      setTab("orders");
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Checkout failed.",
      });
    } finally {
      setCheckingOut(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setSavingProfile(true);
    try {
      const { user: updatedUser } = await apiFetch<{ user: UserProfile }>(
        "/api/auth/me/",
        {
          method: "PATCH",
          body: JSON.stringify({
            first_name: profileFirstName.trim(),
            last_name: profileLastName.trim(),
            gender: profileGender,
            phone: profilePhone.trim(),
            address: profileAddress.trim(),
          }),
        }
      );
      setUser(updatedUser);
      setStatusMessage({
        type: "success",
        text: "Profile & shopping preferences updated.",
      });
      await loadCustomerData();
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Failed to save profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  const totalSavings = cartItems.reduce((acc, item) => {
    const orig = Number(item.original_price || item.price);
    const eff = Number(item.price);
    return acc + Math.max(0, orig - eff) * item.quantity;
  }, 0);

  if (
    authLoading ||
    loadingData ||
    !user ||
    user.role !== "customer" ||
    !dashboard
  ) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">
        Loading your shopping hub...
      </div>
    );
  }

  const statCards = [
    {
      label: "Cart Items",
      value: String(dashboard?.stats.cart_items_count ?? 0),
      accent: "text-slate-900 dark:text-white",
    },
    {
      label: "Total Orders",
      value: String(dashboard?.stats.total_orders ?? 0),
      accent: "text-slate-900 dark:text-white",
    },
    {
      label: "Active / Pending",
      value: String(dashboard?.stats.pending_orders ?? 0),
      accent: "text-indigo-600 dark:text-indigo-400",
    },
    {
      label: "Total Spent",
      value: formatCurrency(dashboard?.stats.total_spent ?? "0.00"),
      accent: "text-emerald-600 dark:text-emerald-400",
    },
  ];

  const tabs: { key: CustomerTab; label: string; icon: React.ReactNode }[] = [
    {
      key: "cart",
      label: `Cart & Checkout (${cartItems.length})`,
      icon: <ShoppingCart className="h-4 w-4" />,
    },
    {
      key: "orders",
      label: `My Orders (${orders.length})`,
      icon: <Truck className="h-4 w-4" />,
    },
    {
      key: "profile",
      label: "Profile & Preferences",
      icon: <UserCheck className="h-4 w-4" />,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="animate-fade-up ss-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                <UserCheck className="h-3.5 w-3.5" />
                My Shopping Hub
              </span>
              <span className="ss-subtle inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <Clock className="h-3 w-3 text-slate-500 dark:text-slate-400" />
                Auto-logout after {idleTimeoutMinutes}m inactivity
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Welcome back, {user.first_name || user.username}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Manage your shopping cart, place orders, and track deliveries.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/support"
              className="interactive-btn ss-subtle inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LifeBuoy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Help &amp; Support
            </Link>
            <Link
              href="/"
              className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <ShoppingBag className="h-4 w-4" />
              Browse Products
            </Link>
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

      {statusMessage && (
        <NoticeBanner
          type={statusMessage.type}
          text={statusMessage.text}
          onDismiss={() => setStatusMessage(null)}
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
                ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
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
      ) : tab === "cart" ? (
        <CartSection
          cartItems={cartItems}
          cartSubtotal={cartSubtotal}
          totalSavings={totalSavings}
          shippingName={shippingName}
          shippingPhone={shippingPhone}
          shippingAddress={shippingAddress}
          checkingOut={checkingOut}
          onShippingNameChange={setShippingName}
          onShippingPhoneChange={setShippingPhone}
          onShippingAddressChange={setShippingAddress}
          onUpdateQuantity={handleUpdateCartQuantity}
          onRemoveItem={handleRemoveCartItem}
          onCheckout={handleCheckout}
        />
      ) : tab === "orders" ? (
        <OrdersTrackingList orders={orders} />
      ) : (
        <ProfilePreferencesForm
          firstName={profileFirstName}
          lastName={profileLastName}
          gender={profileGender}
          phone={profilePhone}
          address={profileAddress}
          saving={savingProfile}
          onFirstNameChange={setProfileFirstName}
          onLastNameChange={setProfileLastName}
          onGenderChange={setProfileGender}
          onPhoneChange={setProfilePhone}
          onAddressChange={setProfileAddress}
          onSubmit={handleSaveProfile}
        />
      )}
    </div>
  );
}
