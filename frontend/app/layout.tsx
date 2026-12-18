import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { Navbar } from "@/components/Navbar";
import { ShopSphereLogo } from "@/components/ShopSphereLogo";
import { VerifiedSessionGuard } from "@/components/auth/VerifiedSessionGuard";
import { PageTransition } from "@/components/ui/PageTransition";

export const metadata: Metadata = {
  title: "ShopSphere | Curated Marketplace for Everyday Style & Tech",
  description:
    "Discover personalized picks, daily deals, verified sellers, and dedicated customer support on ShopSphere.",
  icons: {
    icon: [
      { url: "/shopsphere-icon.png?v=4", type: "image/png", sizes: "192x192" },
      { url: "/shopsphere-logo.svg?v=4", type: "image/svg+xml" },
    ],
    shortcut: ["/shopsphere-icon.png?v=4"],
    apple: [{ url: "/shopsphere-icon.png?v=4", type: "image/png", sizes: "192x192" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen flex flex-col antialiased">
        <ThemeProvider>
          <AuthProvider>
            <Navbar />
            <main className="relative flex-1">
              <VerifiedSessionGuard>
                <PageTransition>{children}</PageTransition>
              </VerifiedSessionGuard>
            </main>
            <footer className="border-t border-slate-200/80 bg-white/80 backdrop-blur-md transition-colors dark:border-slate-800/80 dark:bg-slate-900/75">
              <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6 lg:px-8">
                <div className="flex items-center gap-2.5">
                  <ShopSphereLogo size="sm" showText={true} />
                  <span className="text-slate-400 dark:text-slate-600">&middot;</span>
                  <span>Curated Everyday Marketplace &amp; Buyer Protection</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-5">
                  <Link
                    href="/"
                    className="transition hover:text-slate-900 dark:hover:text-white"
                  >
                    Browse Deals
                  </Link>
                  <Link
                    href="/register?role=seller"
                    className="transition hover:text-slate-900 dark:hover:text-white"
                  >
                    Sell on ShopSphere
                  </Link>
                  <Link
                    href="/support"
                    className="font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    Help &amp; Support
                  </Link>
                </div>
                <p>&copy; 2026 ShopSphere. All rights reserved.</p>
              </div>
            </footer>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
