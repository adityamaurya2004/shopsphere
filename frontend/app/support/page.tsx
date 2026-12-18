"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  LifeBuoy,
  Mail,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
  Store,
} from "lucide-react";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { useAuth } from "@/context/AuthContext";
import { ApiError, apiFetch } from "@/lib/api";
import type { SupportTicket } from "@/lib/types";

const FAQS = [
  {
    q: "How do I track my order status?",
    a: "Sign in to your Customer account and open My Dashboard > My Orders. You can view live fulfillment updates (Confirmed, Processing, Shipped, Delivered) for every item.",
  },
  {
    q: "How do I verify my email or reset a forgotten password?",
    a: "Right after registration (or when prompted after signing in), request a 6-digit OTP sent to your email and enter it within 5 minutes. If you forgot your password, click 'Forgot password?' on Sign In to receive a 6-digit reset OTP.",
  },
  {
    q: "How do personalized products and discounts work?",
    a: "Discounted offers always appear at the top of the marketplace. Customer accounts also see picks tailored to their selected profile preference and frequent searches.",
  },
  {
    q: "How can I start selling products on ShopSphere?",
    a: "Create an account using the 'Register as a Seller' option, verify your email, and open Seller Studio to publish products with photos, stock levels, and optional discounts.",
  },
];

const TICKET_CATEGORIES = [
  "Order & Delivery",
  "Returns & Refunds",
  "Account & Login",
  "Product Inquiry",
  "Seller Support",
  "Other",
];

export default function SupportPage() {
  const { user } = useAuth();

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contactEmail, setContactEmail] = useState("");
  const [category, setCategory] = useState(TICKET_CATEGORIES[0]);
  const [orderNumber, setOrderNumber] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ tickets: SupportTicket[] }>(
          "/api/support/tickets/"
        );
        if (active) setTickets(res.tickets || []);
      } catch {
        if (active) setTickets([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; ticket: SupportTicket }>(
        "/api/support/tickets/",
        {
          method: "POST",
          body: JSON.stringify({
            contact_email: (contactEmail || user?.email || "").trim(),
            category,
            order_number: orderNumber.trim(),
            subject: subject.trim(),
            message: message.trim(),
          }),
        }
      );
      setFeedback({ type: "success", text: res.message });
      setSubject("");
      setOrderNumber("");
      setMessage("");
      if (user) {
        setTickets((prev) => [res.ticket, ...prev]);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Could not submit your support request. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="animate-fade-up animate-gradient-surface relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 px-6 py-10 text-white shadow-xl sm:px-10">
        <div className="animate-float-slow pointer-events-none -right-12 -top-16 absolute h-52 w-52 rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-300/30 bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200 backdrop-blur-md">
            <LifeBuoy className="h-3.5 w-3.5" />
            24/7 ShopSphere Care Center
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            How can we help you today?
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Browse quick answers for orders, returns, and seller tools, or raise
            a support ticket directly with our team.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-md">
              <Package className="h-5 w-5 text-amber-300" />
              <div>
                <p className="text-xs font-semibold">Order Assistance</p>
                <p className="text-[11px] text-slate-300">
                  Shipping &amp; tracking help
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-md">
              <RefreshCw className="h-5 w-5 text-emerald-300" />
              <div>
                <p className="text-xs font-semibold">Hassle-Free Returns</p>
                <p className="text-[11px] text-slate-300">
                  Fast replacement &amp; refunds
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-md">
              <Store className="h-5 w-5 text-indigo-300" />
              <div>
                <p className="text-xs font-semibold">Seller Support</p>
                <p className="text-[11px] text-slate-300">
                  Storefront &amp; catalog setup
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-5">
        <RevealOnScroll className="space-y-6 lg:col-span-2">
          <div className="ss-card rounded-3xl p-6">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800">
              {FAQS.map((item, idx) => (
                <div key={item.q} className="py-3.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFaq((prev) => (prev === idx ? null : idx))
                    }
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition ${
                        openFaq === idx
                          ? "rotate-180 text-indigo-600 dark:text-indigo-400"
                          : ""
                      }`}
                    />
                  </button>
                  {openFaq === idx && (
                    <p className="animate-slide-down mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.a}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="ss-subtle mt-5 rounded-2xl p-4 text-xs text-slate-600 dark:text-slate-300">
              <p className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Buyer &amp; Seller Protection
              </p>
              <p className="mt-1 leading-relaxed">
                Every order placed on ShopSphere is backed by verified seller
                accountability and responsive dispute support.
              </p>
            </div>
          </div>
        </RevealOnScroll>

        <RevealOnScroll delayMs={80} className="space-y-6 lg:col-span-3">
          <div className="ss-card rounded-3xl p-6">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Submit a Support Request
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Our care specialists respond within a few hours.
            </p>

            {feedback && (
              <div
                className={`animate-slide-down mt-4 flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            <form onSubmit={handleSubmitTicket} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Contact Email
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required={!user}
                      value={contactEmail || user?.email || ""}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="ss-input w-full rounded-xl py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Topic / Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="ss-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    {TICKET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} className="dark:bg-slate-900">
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Subject <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of your issue"
                    className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Order Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="e.g. SS-1A2B3C4D5E"
                    className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  How can we help? <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share details so we can resolve your request quickly..."
                  className="ss-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="interactive-btn glow-btn-indigo shimmer-overlay inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Submitting..." : "Send Support Request"}
              </button>
            </form>
          </div>

          {user ? (
            <div className="ss-card rounded-3xl p-6">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                My Support Tickets ({tickets.length})
              </h3>
              {tickets.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  You have not submitted any support tickets yet.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {tickets.map((t) => (
                    <div key={t.id} className="ss-subtle rounded-2xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400">
                          {t.ticket_number} &middot; {t.category}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          {t.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                        {t.subject}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {t.message}
                      </p>
                      <p className="mt-2 text-[11px] text-slate-400">
                        Submitted on {new Date(t.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="ss-card rounded-2xl px-5 py-4 text-xs text-slate-600 dark:text-slate-300">
              Already have an account?{" "}
              <Link
                href="/login?next=/support"
                className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
              >
                Sign in
              </Link>{" "}
              to track your past support requests.
            </div>
          )}
        </RevealOnScroll>
      </div>
    </div>
  );
}
