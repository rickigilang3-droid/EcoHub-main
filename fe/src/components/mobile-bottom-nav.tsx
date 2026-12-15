"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  ShoppingBag,
  Users,
  History,
  QrCode,
  Building2,
  MapPin,
  FileText,
  TreePine,
  Activity,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";

interface NavigationUser {
  role: string;
  name?: string;
  qr_code_id?: string;
}

function subscribeToAuthChanges(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("ecohub-auth-changed", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("ecohub-auth-changed", onChange);
  };
}

function getStoredUser() {
  return localStorage.getItem("user");
}

function parseNavigationUser(storedUser: string | null): NavigationUser | null {
  if (!storedUser) return null;

  try {
    const parsed: unknown = JSON.parse(storedUser);
    if (typeof parsed !== "object" || parsed === null || !("role" in parsed) || typeof parsed.role !== "string") {
      return null;
    }

    return {
      role: parsed.role,
      name: "name" in parsed && typeof parsed.name === "string" ? parsed.name : undefined,
      qr_code_id: "qr_code_id" in parsed && typeof parsed.qr_code_id === "string" ? parsed.qr_code_id : undefined,
    };
  } catch {
    return null;
  }
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const storedUser = useSyncExternalStore(subscribeToAuthChanges, getStoredUser, () => null);
  const user = useMemo(() => parseNavigationUser(storedUser), [storedUser]);
  const [showQrModal, setShowQrModal] = useState(false);
  const [activeB2bTab, setActiveB2bTab] = useState<"overview" | "map" | "invoices" | "esg">("overview");
  const [activeAdminTab, setActiveAdminTab] = useState<
    "overview" | "input" | "warga" | "riwayat" | "b2b" | "produk" | "orders" | "laporan"
  >("overview");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const validAdminTabs = ["overview", "input", "warga", "riwayat", "b2b", "produk", "orders", "laporan"] as const;
    const syncTabFromUrl = () => {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "overview" || tabParam === "map" || tabParam === "invoices" || tabParam === "esg") {
        setActiveB2bTab(tabParam);
      } else {
        setActiveB2bTab("overview");
      }
      if (tabParam && (validAdminTabs as readonly string[]).includes(tabParam)) {
        setActiveAdminTab(tabParam as (typeof validAdminTabs)[number]);
      } else {
        setActiveAdminTab("overview");
      }
    };
    const handleCustomB2bTabChange = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: string }>).detail;
      const tab = detail?.tab;
      if (tab === "overview" || tab === "map" || tab === "invoices" || tab === "esg") {
        setActiveB2bTab(tab);
      }
    };
    const handleCustomAdminTabChange = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: string }>).detail;
      const tab = detail?.tab;
      if (tab && (validAdminTabs as readonly string[]).includes(tab)) {
        setActiveAdminTab(tab as (typeof validAdminTabs)[number]);
      }
    };
    syncTabFromUrl();
    window.addEventListener("popstate", syncTabFromUrl);
    window.addEventListener("ecohub-b2b-tab-change", handleCustomB2bTabChange);
    window.addEventListener("ecohub-admin-tab-change", handleCustomAdminTabChange);
    return () => {
      window.removeEventListener("popstate", syncTabFromUrl);
      window.removeEventListener("ecohub-b2b-tab-change", handleCustomB2bTabChange);
      window.removeEventListener("ecohub-admin-tab-change", handleCustomAdminTabChange);
    };
  }, [pathname]);

  // Hide bottom nav on auth pages and welcome page
  const hiddenRoutes = ["/login", "/register", "/verify-otp", "/forgot-password", "/reset-password", "/welcome"];
  if (hiddenRoutes.some((r) => pathname.startsWith(r))) {
    return null;
  }

  const isAdmin = user?.role === "ADMIN_RW" || user?.role === "SUPER_ADMIN";
  const isB2B = user?.role === "B2B_BUYER";
  const homeHref = !user ? "/" : isAdmin ? "/admin" : isB2B ? "/b2b" : "/dashboard";

  if (isB2B) {
    const b2bItems: Array<{
      id: "overview" | "map" | "invoices" | "esg";
      label: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { id: "overview", label: "Stok & Order", href: "/b2b?tab=overview", icon: Building2 },
      { id: "map", label: "Peta Pos", href: "/b2b?tab=map", icon: MapPin },
      { id: "invoices", label: "Invoice", href: "/b2b?tab=invoices", icon: FileText },
      { id: "esg", label: "Dampak ESG", href: "/b2b?tab=esg", icon: TreePine },
    ];

    return (
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-[70] bg-card/95 backdrop-blur-xl border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 items-center gap-1 max-w-md mx-auto">
          {b2bItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith("/b2b") && activeB2bTab === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  setActiveB2bTab(item.id);
                  if (pathname === "/b2b" && typeof window !== "undefined") {
                    e.preventDefault();
                    const url = new URL(window.location.href);
                    url.searchParams.set("tab", item.id);
                    window.history.replaceState({}, "", url.toString());
                  }
                  window.dispatchEvent(new CustomEvent("ecohub-b2b-tab-change", { detail: { tab: item.id } }));
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors ${
                  isActive
                    ? "bg-sky-500/12 text-sky-600 dark:text-sky-400 font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5 leading-tight">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  if (isAdmin) {
    const switchAdminTab = (
      e: React.MouseEvent<HTMLAnchorElement>,
      tabId: "overview" | "input" | "warga" | "orders" | "laporan"
    ) => {
      setActiveAdminTab(tabId);
      if (pathname === "/admin" && typeof window !== "undefined") {
        e.preventDefault();
        const url = new URL(window.location.href);
        url.searchParams.set("tab", tabId);
        window.history.replaceState({}, "", url.toString());
      }
      window.dispatchEvent(new CustomEvent("ecohub-admin-tab-change", { detail: { tab: tabId } }));
    };

    return (
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-[70] bg-card/95 backdrop-blur-xl border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          {/* 1. Overview */}
          <Link
            href="/admin?tab=overview"
            onClick={(e) => switchAdminTab(e, "overview")}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/admin") && activeAdminTab === "overview"
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Activity className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-tight">Overview</span>
          </Link>

          {/* 2. Warga */}
          <Link
            href="/admin?tab=warga"
            onClick={(e) => switchAdminTab(e, "warga")}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/admin") && activeAdminTab === "warga"
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-tight">Warga</span>
          </Link>

          {/* 3. Center Floating Action: Input Sampah / Scan QR */}
          <div className="flex justify-center -mt-5">
            <Link
              href="/admin?tab=input"
              onClick={(e) => switchAdminTab(e, "input")}
              aria-label="Input Sampah / Scan QR"
              className={`w-13 h-13 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30 flex flex-col items-center justify-center border-4 border-background active:scale-95 transition-transform ${
                pathname.startsWith("/admin") && activeAdminTab === "input" ? "ring-2 ring-emerald-400/60" : ""
              }`}
            >
              <QrCode className="w-6 h-6" />
            </Link>
          </div>

          {/* 4. Pesanan Marketplace */}
          <Link
            href="/admin?tab=orders"
            onClick={(e) => switchAdminTab(e, "orders")}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/admin") && activeAdminTab === "orders"
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-tight">Pesanan</span>
          </Link>

          {/* 5. Laporan & Kas */}
          <Link
            href="/admin?tab=laporan"
            onClick={(e) => switchAdminTab(e, "laporan")}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/admin") && activeAdminTab === "laporan"
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 leading-tight">Laporan</span>
          </Link>
        </div>
      </nav>
    );
  }

  return (
    <>
      {/* Bottom Navigation Bar (Mobile Only) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-[70] bg-card/95 backdrop-blur-xl border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          {/* 1. Home / Dashboard */}
          <Link
            href={homeHref}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname === homeHref
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Dashboard</span>
          </Link>

          {/* 2. Marketplace */}
          <Link
            href="/marketplace"
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/marketplace")
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Belanja</span>
          </Link>

          {/* 3. Center Floating Action: QR Saya */}
          <div className="flex justify-center -mt-5">
            {user?.qr_code_id ? (
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="w-13 h-13 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30 flex flex-col items-center justify-center border-4 border-background active:scale-95 transition-transform"
                aria-label="Tampilkan QR Saya"
              >
                <QrCode className="w-6 h-6" />
              </button>
            ) : (
              <Link
                href="/login"
                className="w-13 h-13 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30 flex flex-col items-center justify-center border-4 border-background"
              >
                <QrCode className="w-6 h-6" />
              </Link>
            )}
          </div>

          {/* 4. Volunteer Events */}
          <Link
            href="/events"
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/events")
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Volunteer</span>
          </Link>

          {/* 5. Riwayat */}
          <Link
            href="/dashboard/history"
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
              pathname.startsWith("/dashboard/history")
                ? "text-primary font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Riwayat</span>
          </Link>
        </div>
      </nav>

      {/* Quick Citizen QR Modal from Bottom Nav */}
      {showQrModal && user?.qr_code_id && (
        <div
          className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-card text-card-foreground border border-border rounded-3xl max-w-xs w-full p-6 text-center space-y-4 shadow-2xl relative animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
                QR Drop-off Warga
              </span>
              <h3 className="font-heading font-bold text-lg text-foreground mt-2">
                {user.name || "Warga"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Tunjukkan QR ini ke Admin Pos RW
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 inline-block shadow-sm">
              <QRCodeSVG
                value={user.qr_code_id}
                size={180}
                fgColor="#059669"
                level="H"
              />
            </div>

            <Button
              variant="outline"
              onClick={() => setShowQrModal(false)}
              className="w-full rounded-xl font-bold"
            >
              Tutup
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export default MobileBottomNav;
