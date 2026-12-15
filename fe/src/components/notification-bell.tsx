"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, ShoppingBag, Calendar, Sparkles, X, CheckCheck, Building2 } from "lucide-react";
import { safeFetchJson } from "@/lib/api";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const READ_STORAGE_KEY = "ecohub_read_notification_ids";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "success" | "info" | "warning";
  created_at: string;
  is_read: boolean;
}

export function NotificationBell() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncRole = () => {
      try {
        const stored = localStorage.getItem("user");
        if (!stored) {
          setUserRole(null);
          return;
        }
        const parsed = JSON.parse(stored);
        setUserRole(typeof parsed?.role === "string" ? parsed.role : null);
      } catch {
        setUserRole(null);
      }
    };
    syncRole();
    window.addEventListener("storage", syncRole);
    window.addEventListener("ecohub-auth-changed", syncRole);
    return () => {
      window.removeEventListener("storage", syncRole);
      window.removeEventListener("ecohub-auth-changed", syncRole);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = sessionStorage.getItem(READ_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setReadIds(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistReadIds = (ids: string[]) => {
    setReadIds(ids);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(READ_STORAGE_KEY, JSON.stringify(ids));
      } catch {
        // ignore storage errors
      }
    }
  };

  const fetchNotifications = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return;

    try {
      setLoading(true);
      setLoadError("");
      const res = await fetch(`${API}/api/analytics/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeFetchJson(res);
      if (!res.ok || !data.success || !data.data) {
        setLoadError(data.message || "Notifikasi gagal dimuat.");
        return;
      }
      setNotifications(data.data.notifications || []);
      setUnreadCount(data.data.unread_count || 0);
    } catch (error) {
      console.error("Fetch notifications error:", error);
      setLoadError("Koneksi gagal. Coba muat ulang notifikasi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialFetch = window.setTimeout(() => {
      void fetchNotifications();
    }, 0);
    const interval = setInterval(fetchNotifications, 30000); // Auto-refresh every 30s
    return () => {
      window.clearTimeout(initialFetch);
      clearInterval(interval);
    };
  }, [fetchNotifications]);

  const handleOpen = () => {
    setIsOpen(!isOpen);
  };

  const effectiveUnreadCount = notifications.length > 0
    ? notifications.filter((item) => !item.is_read && !readIds.includes(item.id)).length
    : unreadCount;

  const markAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...notifications.map((n) => n.id)]));
    persistReadIds(allIds);
  };

  const isAdminUser = userRole === "ADMIN_RW" || userRole === "SUPER_ADMIN";
  const hasOrderNotifications = notifications.some(
    (item) => item.id.startsWith("ord-") || item.title.includes("Marketplace") || item.title.includes("Pesanan")
  );

  const handleNotificationClick = (item: NotificationItem) => {
    if (!readIds.includes(item.id)) {
      persistReadIds([...readIds, item.id]);
    }
    setIsOpen(false);
    if (item.id.startsWith("b2b-admin-")) {
      if (typeof window !== "undefined" && window.location.pathname === "/admin") {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", "b2b");
        window.history.replaceState({}, "", url.toString());
      }
      window.dispatchEvent(new CustomEvent("ecohub-admin-tab-change", { detail: { tab: "b2b" } }));
      router.push("/admin?tab=b2b");
    } else if (item.id.startsWith("b2b-")) {
      window.dispatchEvent(new CustomEvent("ecohub-b2b-tab-change", { detail: { tab: "invoices" } }));
      router.push("/b2b?tab=invoices");
    } else if (item.id.startsWith("ord-") || item.title.includes("Marketplace") || item.title.includes("Pesanan")) {
      if (isAdminUser) {
        if (typeof window !== "undefined" && window.location.pathname === "/admin") {
          const url = new URL(window.location.href);
          url.searchParams.set("tab", "orders");
          window.history.replaceState({}, "", url.toString());
        }
        window.dispatchEvent(
          new CustomEvent("ecohub-admin-tab-change", { detail: { tab: "orders", refresh: true } })
        );
        router.push("/admin?tab=orders");
      } else {
        router.push("/dashboard/history?tab=orders");
      }
    } else if (item.id.startsWith("ev-") || item.title.includes("Event")) {
      if (isAdminUser) {
        router.push("/admin");
      } else {
        router.push("/events");
      }
    } else if (isAdminUser) {
      if (typeof window !== "undefined" && window.location.pathname === "/admin") {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", "riwayat");
        window.history.replaceState({}, "", url.toString());
      }
      window.dispatchEvent(new CustomEvent("ecohub-admin-tab-change", { detail: { tab: "riwayat" } }));
      router.push("/admin?tab=riwayat");
    } else {
      router.push("/dashboard/history");
    }
  };

  return (
    <div className="relative">
      {/* Bell Trigger */}
      <button
        onClick={handleOpen}
        className="relative p-2 text-foreground dark:text-foreground hover:text-primary dark:hover:text-primary bg-card  hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full border border-slate-200/60 dark:border-slate-800/60 shadow-sm transition-all"
        aria-label={`Pusat Notifikasi${effectiveUnreadCount ? `, ${effectiveUnreadCount} perlu ditindaklanjuti` : ""}`}
        aria-expanded={isOpen}
        aria-controls="notification-popover"
      >
        <Bell className="h-5 w-5" />
        {effectiveUnreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-5 w-5 bg-red-500 text-white font-bold text-[10px] rounded-full flex items-center justify-center border-2 border-white dark:border-slate-950 animate-pulse">
            {effectiveUnreadCount > 9 ? "9+" : effectiveUnreadCount}
          </span>
        )}
      </button>

      {/* Backdrop for mobile tap-outside & desktop click-outside */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/25 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Popover Dropdown — full-width inset card on mobile, anchored right on sm+ */}
      {isOpen && (
        <div id="notification-popover" className="fixed inset-x-3 top-[4.5rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 w-auto sm:w-96 max-h-[calc(100dvh-7.5rem)] sm:max-h-[26rem] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl z-[100] overflow-hidden text-left animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Header */}
          <div className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              <h3 className="font-heading font-bold text-sm text-foreground truncate">Notifikasi & Tugas</h3>
            </div>
            <div className="flex items-center gap-1.5">
              {effectiveUnreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-primary hover:bg-primary/10 transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Tandai dibaca
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 -mr-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors"
                aria-label="Tutup notifikasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-slate-800/60">
            {loadError ? (
              <div className="p-6 text-center">
                <p className="text-xs text-rose-600 dark:text-rose-400">{loadError}</p>
                <button type="button" onClick={fetchNotifications} className="mt-3 text-xs font-bold text-primary hover:underline">
                  Coba Lagi
                </button>
              </div>
            ) : loading && notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">Memuat notifikasi...</div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">Belum ada notifikasi baru</div>
            ) : (
              notifications.map((item) => {
                const isItemRead = item.is_read || readIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`w-full text-left p-3.5 flex gap-3 items-start transition-colors cursor-pointer ${
                      !isItemRead ? "bg-primary/5 dark:bg-primary/10 hover:bg-primary/10" : "hover:bg-slate-50 dark:hover:bg-slate-800/30"
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0 mt-0.5">
                      {item.id.startsWith("b2b-") ? (
                        <Building2 className="h-4 w-4 text-sky-500" />
                      ) : item.title.includes("Setoran") ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : item.title.includes("Marketplace") ? (
                        <ShoppingBag className="h-4 w-4 text-sky-500" />
                      ) : (
                        <Calendar className="h-4 w-4 text-amber-500" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs text-foreground leading-snug break-words">{item.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed break-words">{item.message}</p>
                      <span className="text-[10px] text-muted-foreground mt-1.5 block font-medium">
                        {new Date(item.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })} · Klik untuk lihat detail
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <Link
            href={
              userRole === "B2B_BUYER"
                ? "/b2b?tab=invoices"
                : isAdminUser
                ? hasOrderNotifications
                  ? "/admin?tab=orders"
                  : "/admin?tab=b2b"
                : "/dashboard/history"
            }
            onClick={() => {
              setIsOpen(false);
              if (userRole === "B2B_BUYER") {
                window.dispatchEvent(new CustomEvent("ecohub-b2b-tab-change", { detail: { tab: "invoices" } }));
              } else if (isAdminUser) {
                const targetTab = hasOrderNotifications ? "orders" : "b2b";
                if (typeof window !== "undefined" && window.location.pathname === "/admin") {
                  const url = new URL(window.location.href);
                  url.searchParams.set("tab", targetTab);
                  window.history.replaceState({}, "", url.toString());
                }
                window.dispatchEvent(
                  new CustomEvent("ecohub-admin-tab-change", {
                    detail: { tab: targetTab, refresh: targetTab === "orders" },
                  })
                );
              }
            }}
            className="block p-3 text-center text-xs font-bold text-primary bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 hover:bg-primary/5 transition-colors shrink-0"
          >
            {userRole === "B2B_BUYER"
              ? "Lihat semua order & invoice B2B →"
              : isAdminUser
              ? hasOrderNotifications
                ? "Buka Konfirmasi Pesanan Warga →"
                : "Buka Panel Admin RW →"
              : "Lihat semua riwayat & status klaim →"}
          </Link>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;

