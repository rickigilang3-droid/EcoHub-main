"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { QRCodeSVG } from "qrcode.react";
import {
  Leaf,
  LogOut,
  History,
  Award,
  Package,
  TrendingUp,
  ChevronRight,
  Recycle,
  Trophy,
  Target,
  Crown,
  FileText,
  Users,
  Building2,
  TreePine,
  Wind,
  Droplets,
  Fuel,
  Activity,
  MapPin,
  BarChart3,
  QrCode,
  AlertTriangle,
  Navigation,
  ArrowUpRight,
  Copy,
  CheckCircle2,
  Clock,
  Sparkles,
  ShoppingBag,
  X,
  LayoutDashboard,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProgressRing } from "@/components/ui/progress-ring";
import { BadgeCard } from "@/components/ui/badge-card";
import { ImpactCertificate } from "@/components/impact-certificate";
import { NotificationBell } from "@/components/notification-bell";
import { AnimatedCounter } from "@/components/ui/animated-counter";
import {
  EcoAreaChart,
  EcoDonutChart,
  type CategoryBreakdownItem,
  type MonthlyTrendItem,
} from "@/components/ui/eco-charts";
import { safeFetchJson } from "@/lib/api";
import { ACTIVE_RW, LOCK_ACTIVE_RW, getRwStation } from "@/lib/rw-stations";
import { useToast } from "@/components/ui/toast-provider";
import { useGSAP } from "@gsap/react";

const EcoGisMap = dynamic(() => import("@/components/eco-gis-map"), { ssr: false });

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const PRIORITY_CATEGORIES = ["Minyak Jelantah", "Elektronik (e-Waste)", "Plastik PET"];

type DashboardTab = "overview" | "pos" | "guide" | "analytics";

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  rw?: string;
  eco_points: number;
  qr_code_id: string;
  _count?: { transactions_as_citizen: number };
}

interface Transaction {
  id: string;
  weight_kg: number;
  points_awarded: number;
  created_at: string;
  notes?: string;
  status?: string;
  waste_category: { name: string; point_per_kg?: number };
  admin: { name: string } | null;
}

interface CitizenOrder {
  id: string;
  quantity: number;
  points_used: number;
  redeem_full: boolean;
  order_type: string;
  voucher_code?: string | null;
  final_price_idr: number;
  status: string;
  created_at: string;
  product?: {
    id: string;
    name: string;
    image_url?: string | null;
    price_idr?: number;
  } | null;
}

interface MonthlyStats {
  monthly_points: number;
  monthly_weight_kg: number;
  monthly_transactions: number;
  rank: number | null;
  total_participants: number;
  target_points: number;
  streak_weeks?: number;
  streak_target_weeks?: number;
  streak_bonus_points?: number;
  priority_categories?: string[];
  priority_bonus_pct?: number;
}

const REWARD_MILESTONES = [
  { name: "Voucher E-Wallet Rp10.000", points: 100 },
  { name: "Beras Organik 1 kg", points: 18000 },
  { name: "Dompet Koin Kain Perca Etnik", points: 20000 },
  { name: "Notebook Kertas Daur Ulang", points: 25000 },
  { name: "Pot Kaca Terarium Botol Bekas", points: 30000 },
  { name: "Pupuk Kompos Organik 5kg", points: 35000 },
  { name: "Tas Belanja Daur Ulang", points: 45000 },
];

interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

interface LeaderboardEntry {
  rank: number;
  user: { id: string; name: string; eco_points: number };
  monthly_points: number;
}

interface CommunityAnalytics {
  impact_equivalents?: {
    trees_saved?: number;
    carbon_saved_kg?: number;
    plastic_saved_kg?: number;
    biofuel_liters?: number;
  };
  total_weight_kg: number;
  total_citizens: number;
  monthly_trend?: MonthlyTrendItem[];
  category_breakdown?: CategoryBreakdownItem[];
}

function resolveProductImageUrl(url?: string | null) {
  if (!url) {
    return "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=800&q=80";
  }
  if (url.startsWith("http") || url.startsWith("data:") || url.startsWith("/images/")) {
    return url;
  }
  return `${API}${url.startsWith("/") ? url : `/${url}`}`;
}

function getOrderClaimBadge(order: CitizenOrder) {
  const isVoucher = order.order_type === "VOUCHER" || Boolean(order.voucher_code);
  if (order.status === "CANCELLED") {
    return { label: "Dibatalkan", cls: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20" };
  }
  if (isVoucher && order.status === "COMPLETED") {
    return { label: "Kode Voucher Aktif", cls: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20" };
  }
  if (order.status === "PENDING") {
    return { label: "Menunggu Verifikasi / Bayar", cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" };
  }
  if (order.status === "PAID") {
    return { label: "Siap Diambil / Dikemas RW", cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20" };
  }
  if (order.status === "PACKING" || order.status === "PACKAGED") {
    return { label: "Sedang Dikemas Admin RW", cls: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" };
  }
  if (order.status === "SHIPPED") {
    return { label: "Sedang Dikirim", cls: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20" };
  }
  return { label: "Selesai", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" };
}

function isPriorityWaste(categoryName?: string) {
  if (!categoryName) return false;
  const lower = categoryName.toLowerCase();
  return PRIORITY_CATEGORIES.some((p) => lower.includes(p.toLowerCase()) || p.toLowerCase().includes(lower));
}

export default function DashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recentOrders, setRecentOrders] = useState<CitizenOrder[]>([]);
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [analytics, setAnalytics] = useState<CommunityAnalytics | null>(null);
  const [rwStockKg, setRwStockKg] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dashboardTab, setDashboardTab] = useState<DashboardTab>("overview");
  const [activityTab, setActivityTab] = useState<"WASTE" | "ORDERS">("WASTE");
  const [showCert, setShowCert] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fetchInProgress = useRef(false);

  const switchTab = (tab: DashboardTab) => {
    setDashboardTab(tab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useGSAP(() => {
    if (!loading && user) {
      // Static crisp layout without opacity-0 entrance risk
    }
  }, { scope: containerRef, dependencies: [loading, user] });

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }

    const fetchData = async () => {
      if (fetchInProgress.current) return;
      fetchInProgress.current = true;
      const requestErrors: string[] = [];

      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [userRes, txRes, ordersRes, statsRes, badgesRes] = await Promise.all([
          fetch(`${API}/api/users/me`, { headers }),
          fetch(`${API}/api/transactions/my?limit=5`, { headers }).catch((error) => {
            console.error("Fetch transactions error:", error);
            return null;
          }),
          fetch(`${API}/api/orders/my?limit=5`, { headers }).catch((error) => {
            console.error("Fetch orders error:", error);
            return null;
          }),
          fetch(`${API}/api/leaderboard/monthly-stats`, { headers }).catch((error) => {
            console.error("Fetch monthly stats error:", error);
            return null;
          }),
          fetch(`${API}/api/leaderboard/badges`, { headers }).catch((error) => {
            console.error("Fetch badges error:", error);
            return null;
          }),
        ]);

        const userData = await safeFetchJson(userRes);
        if (userRes.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          window.dispatchEvent(new Event("ecohub-auth-changed"));
          router.replace("/login");
          return;
        }
        if (!userRes.ok || !userData.success) {
          throw new Error(userData.message || "Gagal memuat data akun.");
        }
        if (userData.data?.role === "ADMIN_RW" || userData.data?.role === "SUPER_ADMIN") {
          router.replace("/admin");
          return;
        }
        if (userData.data?.role === "B2B_BUYER") {
          router.replace("/b2b");
          return;
        }

        const normalizedUser = LOCK_ACTIVE_RW
          ? { ...userData.data, rw: ACTIVE_RW }
          : userData.data;
        setUser(normalizedUser);
        localStorage.setItem("user", JSON.stringify(normalizedUser));

        const rwCode = LOCK_ACTIVE_RW ? ACTIVE_RW : (userData.data?.rw || ACTIVE_RW);
        const rwQuery = `?rw=${encodeURIComponent(rwCode)}`;

        const [lbRes, analyticsRes, stockRes] = await Promise.all([
          fetch(`${API}/api/leaderboard${rwQuery}`).catch((error) => {
            console.error("Fetch leaderboard error:", error);
            return null;
          }),
          fetch(`${API}/api/analytics/community${rwQuery}`).catch((error) => {
            console.error("Fetch analytics error:", error);
            return null;
          }),
          fetch(`${API}/api/b2b/waste-stock${rwQuery}`).catch((error) => {
            console.error("Fetch stock error:", error);
            return null;
          }),
        ]);

        if (txRes?.ok) {
          const txData = await safeFetchJson(txRes);
          if (txData.success) setTransactions(txData.data.transactions || []);
          else requestErrors.push(txData.message || "Data transaksi sementara tidak tersedia.");
        } else {
          requestErrors.push("Data transaksi sementara tidak tersedia.");
        }

        if (ordersRes?.ok) {
          const ordData = await safeFetchJson(ordersRes);
          if (ordData.success) setRecentOrders(ordData.data.orders || []);
        }

        if (statsRes?.ok) {
          const sd = await safeFetchJson(statsRes);
          if (sd.success) setMonthlyStats(sd.data);
          else requestErrors.push(sd.message || "Statistik sementara tidak tersedia.");
        } else {
          requestErrors.push("Statistik sementara tidak tersedia.");
        }

        if (badgesRes?.ok) {
          const bd = await safeFetchJson(badgesRes);
          if (bd.success) setBadges(bd.data || []);
          else requestErrors.push(bd.message || "Badge sementara tidak tersedia.");
        } else {
          requestErrors.push("Badge sementara tidak tersedia.");
        }

        if (lbRes?.ok) {
          const ld = await safeFetchJson(lbRes);
          if (ld.success) setLeaderboard((ld.data.leaderboard || []).slice(0, 5));
          else requestErrors.push(ld.message || "Leaderboard sementara tidak tersedia.");
        } else {
          requestErrors.push("Leaderboard sementara tidak tersedia.");
        }

        if (analyticsRes?.ok) {
          const ad = await safeFetchJson(analyticsRes);
          if (ad.success) setAnalytics(ad.data);
          else requestErrors.push(ad.message || "Analitik sementara tidak tersedia.");
        } else {
          requestErrors.push("Analitik sementara tidak tersedia.");
        }

        if (stockRes?.ok) {
          const stData = await safeFetchJson(stockRes);
          if (stData.success && typeof stData.data?.summary?.total_weight_kg === "number") {
            setRwStockKg(stData.data.summary.total_weight_kg);
          }
        }

        setLoadError(requestErrors.length ? requestErrors.join(" ") : null);
      } catch (err) {
        console.error("Dashboard refresh error:", err);
        setLoadError("Koneksi ke server sedang terganggu. Sesi Anda tetap tersimpan.");
      } finally {
        fetchInProgress.current = false;
        setLoading(false);
      }
    };

    fetchData();

    const dashboardInterval = setInterval(() => {
      fetchData();
    }, 60000);

    return () => clearInterval(dashboardInterval);
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("ecohub-auth-changed"));
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground font-medium animate-pulse">Memuat dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div role="alert" className="max-w-md rounded-xl border border-amber-300 bg-amber-50 p-6 text-center text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <p>{loadError || "Data akun belum dapat dimuat."}</p>
          <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>
            Coba lagi
          </Button>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN_RW";
  const rwStation = getRwStation(LOCK_ACTIVE_RW ? ACTIVE_RW : user.rw);
  const progressPercent = monthlyStats ? Math.min((monthlyStats.monthly_points / monthlyStats.target_points) * 100, 100) : 0;

  const nextMilestone = REWARD_MILESTONES.find((m) => user.eco_points < m.points);
  const activeMilestone = nextMilestone || REWARD_MILESTONES[REWARD_MILESTONES.length - 1];
  const milestoneRemaining = Math.max(0, activeMilestone.points - user.eco_points);
  const milestonePct = Math.min(100, Math.round((user.eco_points / activeMilestone.points) * 100));
  const streakWeeks = monthlyStats?.streak_weeks ?? 0;
  const streakTarget = monthlyStats?.streak_target_weeks ?? 4;
  const streakBonusPts = monthlyStats?.streak_bonus_points ?? 50;

  const currentWarehouseKg = rwStockKg ?? rwStation.current_stock_kg;
  const warehousePct = Math.min(100, Math.round((currentWarehouseKg / rwStation.capacity_kg) * 100));
  const isWarehouseNearFull = warehousePct >= 85;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-24 md:pb-12" ref={containerRef}>
      {/* Sticky Header */}
      <header className="sticky top-0 z-50 px-4 sm:px-6 lg:px-10 h-20 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-card">
        <button
          type="button"
          onClick={() => switchTab("overview")}
          className="flex items-center gap-3 text-left cursor-pointer"
        >
          <div className="p-2 bg-primary/10 rounded-xl">
            <Leaf className="h-6 w-6 text-primary" />
          </div>
          <span className="text-xl sm:text-2xl font-heading font-extrabold tracking-tight">
            Eco<span className="text-primary">Hub</span>
          </span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          <Button
            type="button"
            variant={dashboardTab === "pos" ? "default" : "ghost"}
            onClick={() => switchTab("pos")}
            className="hidden lg:inline-flex h-10 gap-1.5 font-bold px-3.5 text-sm"
          >
            <MapPin className="h-4 w-4" />
            Peta Pos
          </Button>
          <Button
            type="button"
            variant={dashboardTab === "guide" ? "default" : "ghost"}
            onClick={() => switchTab("guide")}
            className="hidden lg:inline-flex h-10 gap-1.5 font-bold px-3.5 text-sm"
          >
            <Recycle className="h-4 w-4" />
            Cara Setor
          </Button>
          <Button
            type="button"
            variant={dashboardTab === "analytics" ? "default" : "ghost"}
            onClick={() => switchTab("analytics")}
            className="hidden lg:inline-flex h-10 gap-1.5 font-bold px-3.5 text-sm"
          >
            <BarChart3 className="h-4 w-4" />
            Statistik
          </Button>
          <ThemeToggle />
          <NotificationBell />
          <Link href="/marketplace">
            <Button variant="outline" className="h-10 gap-2 font-bold px-3.5 sm:px-5 text-sm">
              <Package className="h-4 w-4 sm:h-5 sm:w-5" />
              <span className="hidden sm:inline">Marketplace</span>
            </Button>
          </Link>
          {!isAdmin && (
            <Link href="/events" className="hidden sm:block">
              <Button variant="outline" className="h-10 gap-2 font-bold px-4 text-sm">
                <Users className="h-4 w-4" />
                <span className="hidden md:inline">Volunteer</span>
              </Button>
            </Link>
          )}
          {isAdmin && (
            <Link href="/admin">
              <Button variant="outline" className="h-10 gap-2 font-bold px-4 text-sm">
                <Recycle className="h-4 w-4" />
                <span className="hidden sm:inline">Admin Panel</span>
              </Button>
            </Link>
          )}
          <Button variant="ghost" onClick={handleLogout} className="h-10 gap-1.5 text-muted-foreground hover:text-foreground font-bold px-3 text-sm">
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Log Out</span>
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-[1400px]">
        {loadError && (
          <div role="status" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            {loadError}
          </div>
        )}

        {/* Greeting Banner + Quick Setor CTA */}
        <div className="dashboard-header mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-heading font-black text-foreground">
              Halo, {user.name.split(" ")[0]}
            </h1>
            <p className="text-muted-foreground mt-1 font-medium">
              Dashboard Warga {rwStation.rw} · {rwStation.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => switchTab("pos")}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-primary/10 border border-primary/20 text-xs font-bold text-primary hover:bg-primary/15 transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{rwStation.rw}</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-foreground truncate max-w-[220px] sm:max-w-none">{rwStation.address}</span>
            </button>
            <Button
              onClick={() => setShowQrModal(true)}
              className="rounded-2xl font-bold gap-2 h-10 px-4 shadow-md shadow-primary/20"
            >
              <QrCode className="w-4 h-4" />
              Setor Sampah / Tunjukkan QR
            </Button>
          </div>
        </div>

        {/* Smooth In-Page Tab Bar (No Page Navigation Needed) */}
        <div className="flex bg-muted/80 backdrop-blur-md rounded-2xl p-1.5 mb-8 border border-border shadow-inner overflow-x-auto gap-1">
          <button
            type="button"
            onClick={() => switchTab("overview")}
            className={`flex-none sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashboardTab === "overview"
                ? "bg-card text-primary shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground hover:bg-card/50"
            }`}
          >
            <LayoutDashboard className="h-4 w-4" /> Ringkasan
          </button>
          <button
            type="button"
            onClick={() => switchTab("pos")}
            className={`flex-none sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashboardTab === "pos"
                ? "bg-card text-primary shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground hover:bg-card/50"
            }`}
          >
            <MapPin className="h-4 w-4" /> Peta Pos RW {ACTIVE_RW}
            {isWarehouseNearFull && (
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Kapasitas gudang hampir penuh" />
            )}
          </button>
          <button
            type="button"
            onClick={() => switchTab("guide")}
            className={`flex-none sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashboardTab === "guide"
                ? "bg-card text-primary shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground hover:bg-card/50"
            }`}
          >
            <Recycle className="h-4 w-4" /> Cara Setor
          </button>
          <button
            type="button"
            onClick={() => switchTab("analytics")}
            className={`flex-none sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashboardTab === "analytics"
                ? "bg-card text-primary shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground hover:bg-card/50"
            }`}
          >
            <BarChart3 className="h-4 w-4" /> Statistik RW {ACTIVE_RW}
          </button>
        </div>

        {/* ========================================== */}
        {/* TAB 1: RINGKASAN UTAMA */}
        {/* ========================================== */}
        {dashboardTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-200">
            {/* Left Column: Citizen QR Card + Monthly Target + Compact Pos Summary */}
            <div className="lg:col-span-1 flex flex-col gap-6">
              {/* Profile & Quick QR */}
              <div className="dashboard-card bg-card rounded-[32px] shadow-sm border border-border p-7 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                  <Leaf className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h2 className="font-heading font-bold text-lg">{user.name}</h2>
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1.5">
                    <span className="inline-block px-2.5 py-0.5 bg-primary/10 text-primary text-xs font-bold rounded-full">
                      Warga
                    </span>
                    <span className="inline-block px-2.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-full border border-emerald-500/20">
                      {rwStation.rw} · {rwStation.areaLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="bg-white p-3 rounded-xl shadow-sm border border-slate-200 hover:border-primary/50 hover:shadow-md transition-all group cursor-pointer"
                  aria-label="Perbesar QR Code Setor Sampah"
                >
                  <QRCodeSVG value={user.qr_code_id} size={148} fgColor="#059669" level="H" includeMargin={false} />
                </button>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Tunjukkan QR Code ini ke Admin {rwStation.rw} saat menyetorkan sampah (klik QR untuk perbesar)
                </p>
              </div>

              {/* Monthly Target Ring */}
              {monthlyStats && (
                <div className="dashboard-card bg-card rounded-[32px] shadow-sm border border-border p-6 flex flex-col items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Target className="h-5 w-5 text-primary" />
                    <h3 className="font-heading font-bold text-foreground">Target Bulan Ini</h3>
                  </div>
                  <ProgressRing progress={progressPercent} size={140} strokeWidth={10}>
                    <p className="text-3xl font-black text-primary">{monthlyStats.monthly_points}</p>
                    <p className="text-xs text-muted-foreground">/ {monthlyStats.target_points} poin</p>
                  </ProgressRing>
                  <div className="grid grid-cols-2 gap-4 w-full text-center">
                    <div>
                      <p className="text-lg font-bold text-foreground">{monthlyStats.monthly_weight_kg} kg</p>
                      <p className="text-xs text-muted-foreground">Berat Bulan Ini</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-foreground">{monthlyStats.monthly_transactions}</p>
                      <p className="text-xs text-muted-foreground">Transaksi Bulan Ini</p>
                    </div>
                  </div>
                  {monthlyStats.rank && (
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2 flex items-center gap-2">
                      <Crown className="h-4 w-4 text-amber-500" />
                      <span className="text-sm font-bold text-foreground">
                        Peringkat #{monthlyStats.rank}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        dari {monthlyStats.total_participants} warga
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Compact active Pos Bank Sampah summary card */}
              <div className={`dashboard-card rounded-[28px] border p-5 shadow-sm space-y-4 ${
                isWarehouseNearFull ? "bg-amber-500/5 border-amber-500/35" : "bg-card border-border"
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                      Pos Bank Sampah {rwStation.rw}
                    </span>
                    <h3 className="font-heading font-bold text-base text-foreground mt-0.5">
                      {rwStation.name}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                      {rwStation.schedule}
                    </p>
                  </div>
                  {isWarehouseNearFull && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 shrink-0">
                      <AlertTriangle className="w-3 h-3" /> Hampir Penuh
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-muted-foreground">Kapasitas Gudang</span>
                    <span className={`font-black ${isWarehouseNearFull ? "text-rose-600 dark:text-rose-400" : "text-primary"}`}>
                      {currentWarehouseKg} / {rwStation.capacity_kg} kg ({warehousePct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isWarehouseNearFull
                          ? "bg-gradient-to-r from-amber-500 to-rose-500"
                          : "bg-primary"
                      }`}
                      style={{ width: `${warehousePct}%` }}
                    />
                  </div>
                  {isWarehouseNearFull && (
                    <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      Prioritas Pickup B2B aktif agar kapasitas setor tetap tersedia.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => switchTab("pos")}
                    className="flex-1 rounded-xl font-bold text-xs gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Peta &amp; Detail Pos
                  </Button>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${rwStation.lat},${rwStation.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs gap-1">
                      <Navigation className="w-3.5 h-3.5 text-sky-500" />
                      Rute
                      <ArrowUpRight className="w-3 h-3" />
                    </Button>
                  </a>
                </div>
              </div>
            </div>

            {/* Right Column: Focused Progress, Habits, Leaderboard, Impact Summary & Dual Activity */}
            <div className="lg:col-span-2 flex flex-col gap-6">
              {/* Key Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="dashboard-card bg-primary text-primary-foreground border-transparent rounded-[24px] p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-primary-foreground/90" />
                      <span className="text-sm font-semibold text-primary-foreground/90">Saldo Poin Aktif</span>
                    </div>
                    <Link href="/marketplace" className="text-xs font-bold underline underline-offset-2 text-primary-foreground/90 hover:text-white">
                      Tukar →
                    </Link>
                  </div>
                  <p className="text-4xl font-black">{user.eco_points.toLocaleString("id-ID")} <span className="text-lg font-bold">pts</span></p>
                  <p className="text-xs text-primary-foreground/85 mt-1.5">
                    Siap ditukar di Marketplace (1 pt = Rp100) · berkurang saat dipakai belanja/tukar
                  </p>
                </div>
                <div className="dashboard-card bg-card rounded-[24px] p-6 border border-border shadow-sm">
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingUp className="h-5 w-5 text-primary" />
                    <span className="text-sm font-semibold text-muted-foreground">Total Setoran</span>
                  </div>
                  <p className="text-4xl font-black text-foreground">
                    {user._count?.transactions_as_citizen ?? 0}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">Transaksi setor sampah tervalidasi</p>
                </div>
              </div>

              {/* Retention & Habit Loop */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="dashboard-card bg-card rounded-[24px] p-5 border border-border shadow-sm flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                        Target Hadiah Berikutnya
                      </span>
                      <p className="text-sm font-bold text-foreground mt-1">
                        {milestoneRemaining > 0
                          ? `Kurang ${milestoneRemaining.toLocaleString("id-ID")} pts lagi untuk menukar ${activeMilestone.name}`
                          : `Poin cukup untuk menukar semua milestone hingga ${activeMilestone.name}!`}
                      </p>
                    </div>
                    <span className="text-xs font-black text-primary bg-primary/10 px-2.5 py-1 rounded-full shrink-0">
                      {milestonePct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                      style={{ width: `${milestonePct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{user.eco_points.toLocaleString("id-ID")} / {activeMilestone.points.toLocaleString("id-ID")} pts</span>
                    <Link href="/marketplace" className="font-bold text-primary hover:underline">
                      Tukar di Marketplace →
                    </Link>
                  </div>
                </div>

                <div className="dashboard-card bg-card rounded-[24px] p-5 border border-border shadow-sm flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Bonus Konsistensi &amp; Sampah Prioritas
                      </span>
                      <p className="text-sm font-bold text-foreground mt-1">
                        Setor rutin {streakTarget} minggu beruntun → Bonus +{streakBonusPts} pts
                      </p>
                    </div>
                    <span className="text-xs font-black text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full shrink-0">
                      {Math.min(streakWeeks, streakTarget)}/{streakTarget} mgg
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {Array.from({ length: streakTarget }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-2 rounded-full ${
                          idx < streakWeeks
                            ? "bg-amber-500"
                            : "bg-slate-200 dark:bg-slate-800"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Sampah prioritas (+{monthlyStats?.priority_bonus_pct ?? 20}% poin):{" "}
                    <strong className="text-foreground">
                      {(monthlyStats?.priority_categories || PRIORITY_CATEGORIES).join(", ")}
                    </strong>
                  </p>
                </div>
              </div>

              {/* 4 In-Page Action Shortcuts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <Button
                  variant="outline"
                  onClick={() => setShowQrModal(true)}
                  className="dashboard-card h-auto py-4 flex flex-col gap-2 rounded-[20px] bg-card text-foreground border border-border hover:bg-muted shadow-sm"
                >
                  <QrCode className="h-6 w-6 text-primary" />
                  <span className="font-semibold text-xs sm:text-sm">QR Setor Saya</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => switchTab("guide")}
                  className="dashboard-card w-full h-auto py-4 flex flex-col gap-2 rounded-[20px] bg-card text-foreground border border-border hover:bg-muted shadow-sm"
                >
                  <Recycle className="h-6 w-6 text-emerald-500" />
                  <span className="font-semibold text-xs sm:text-sm">Cara Setor Sampah</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => switchTab("pos")}
                  className="dashboard-card w-full h-auto py-4 flex flex-col gap-2 rounded-[20px] bg-card text-foreground border border-border hover:bg-muted shadow-sm"
                >
                  <MapPin className="h-6 w-6 text-sky-500" />
                  <span className="font-semibold text-xs sm:text-sm">Peta Pos RW {ACTIVE_RW}</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowCert(true)}
                  className="dashboard-card h-auto py-4 flex flex-col gap-2 rounded-[20px] bg-card text-foreground border border-border hover:bg-muted shadow-sm"
                >
                  <FileText className="h-6 w-6 text-amber-500" />
                  <span className="font-semibold text-xs sm:text-sm">Sertifikat Impact</span>
                </Button>
              </div>

              {/* Badges */}
              {badges.length > 0 && (
                <div className="dashboard-card bg-card rounded-[24px] border border-border shadow-sm p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-amber-500" />
                      <h3 className="font-heading font-bold text-foreground">Badge Saya</h3>
                    </div>
                    <span className="text-xs text-muted-foreground font-medium">
                      {badges.filter((b) => b.unlocked).length}/{badges.length} diraih
                    </span>
                  </div>
                  <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                    {badges.map((badge) => (
                      <BadgeCard key={badge.id} {...badge} compact />
                    ))}
                  </div>
                </div>
              )}

              {/* Leaderboard with Clear Distinction vs. Active Balance */}
              {leaderboard.length > 0 && (
                <div className="dashboard-card bg-card rounded-[24px] border border-border shadow-sm overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-border">
                    <div>
                      <div className="flex items-center gap-2">
                        <Crown className="h-5 w-5 text-amber-500" />
                        <h3 className="font-heading font-bold text-foreground">Leaderboard {rwStation.rw} Bulan Ini</h3>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Peringkat dihitung dari <strong>total poin setoran terkumpul</strong> bulan ini (sebelum dipakai tukar).
                      </p>
                    </div>
                    <Link href="/dashboard/leaderboard">
                      <Button variant="ghost" size="sm" className="gap-1 text-primary hover:text-primary font-semibold text-xs">
                        Lihat semua <ChevronRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leaderboard.map((entry) => {
                      const isMe = entry.user.id === user.id;
                      const medalColors = ["text-yellow-500", "text-foreground", "text-amber-600"];
                      return (
                        <div
                          key={entry.rank}
                          className={`flex items-center gap-4 px-6 py-3.5 transition-colors ${
                            isMe ? "bg-primary/5" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          }`}
                        >
                          <span className={`w-6 text-center text-sm font-black ${medalColors[entry.rank - 1] || "text-muted-foreground"}`}>
                            #{entry.rank}
                          </span>
                          <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                            <span className="text-xs font-bold text-primary">
                              {entry.user.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`font-semibold text-sm truncate ${isMe ? "text-primary" : "text-foreground"}`}>
                              {entry.user.name} {isMe && "(Kamu)"}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-primary shrink-0">
                            {entry.monthly_points.toLocaleString("id-ID")} pts{" "}
                            <span className="hidden sm:inline text-[11px] font-normal text-muted-foreground">terkumpul</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact environmental impact summary for the active RW */}
              {analytics && (
                <div className="dashboard-card bg-white dark:bg-slate-900 text-foreground rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-primary" />
                      <h3 className="font-heading font-bold text-lg text-foreground">Dampak Lingkungan ({rwStation.rw})</h3>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => switchTab("analytics")}
                      className="gap-1 text-primary hover:text-primary font-bold text-xs"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      Grafik 6 Bulan &amp; Komposisi <ChevronRight className="h-3 w-3" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-center mb-5">
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-xl p-4 flex flex-col items-center">
                      <TreePine className="h-5 w-5 text-emerald-500 mb-2 opacity-80" />
                      <p className="text-2xl font-black text-foreground">
                        <AnimatedCounter value={analytics.impact_equivalents?.trees_saved || 0} decimals={1} />
                      </p>
                      <p className="text-[11px] text-muted-foreground font-medium mt-1">Pohon Diselamatkan</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-xl p-4 flex flex-col items-center">
                      <Wind className="h-5 w-5 text-sky-500 mb-2 opacity-80" />
                      <p className="text-2xl font-black text-foreground">
                        <AnimatedCounter value={analytics.impact_equivalents?.carbon_saved_kg || 0} decimals={1} suffix=" kg" />
                      </p>
                      <p className="text-[11px] text-muted-foreground font-medium mt-1">Karbon (CO₂) Dicegah</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-xl p-4 flex flex-col items-center">
                      <Droplets className="h-5 w-5 text-blue-500 mb-2 opacity-80" />
                      <p className="text-2xl font-black text-foreground">
                        <AnimatedCounter value={analytics.impact_equivalents?.plastic_saved_kg || 0} decimals={1} suffix=" kg" />
                      </p>
                      <p className="text-[11px] text-muted-foreground font-medium mt-1">Plastik Murni Dihemat</p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-xl p-4 flex flex-col items-center">
                      <Fuel className="h-5 w-5 text-amber-500 mb-2 opacity-80" />
                      <p className="text-2xl font-black text-foreground">
                        <AnimatedCounter value={analytics.impact_equivalents?.biofuel_liters || 0} decimals={1} suffix=" L" />
                      </p>
                      <p className="text-[11px] text-muted-foreground font-medium mt-1">Potensi Biofuel</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground border-t border-slate-100 dark:border-slate-800 pt-4">
                    <span>Total Daur Ulang {rwStation.rw}: <strong className="text-foreground"><AnimatedCounter value={analytics.total_weight_kg} decimals={1} suffix=" kg" /></strong></span>
                    <span className="inline-flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-emerald-500" />
                      Partisipan: <strong className="text-primary"><AnimatedCounter value={analytics.total_citizens} decimals={0} suffix=" warga" /></strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Dual Activity Card: Riwayat Setoran Sampah (clickable details) & Penukaran / Pesanan */}
              <div className="dashboard-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <History className="h-5 w-5 text-primary" />
                    <h3 className="font-heading font-bold text-foreground">Aktivitas Terbaru</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-xl bg-muted p-1 border border-border">
                      <button
                        type="button"
                        onClick={() => setActivityTab("WASTE")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          activityTab === "WASTE"
                            ? "bg-card text-primary shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Setoran Sampah
                      </button>
                      {!isAdmin && (
                        <button
                          type="button"
                          onClick={() => setActivityTab("ORDERS")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                            activityTab === "ORDERS"
                              ? "bg-card text-primary shadow-xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Penukaran &amp; Pesanan ({recentOrders.length})
                        </button>
                      )}
                    </div>
                    <Link href={!isAdmin && activityTab === "ORDERS" ? "/dashboard/history?tab=orders" : "/dashboard/history"}>
                      <Button variant="ghost" size="sm" className="gap-1 text-primary hover:text-primary font-semibold text-xs">
                        Lihat semua <ChevronRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  </div>
                </div>

                {activityTab === "WASTE" ? (
                  transactions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                      <Package className="h-12 w-12 text-foreground mb-3" />
                      <p className="font-semibold text-muted-foreground">Belum ada transaksi setoran</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Setorkan sampah ke Pos {rwStation.rw} untuk mulai mengumpulkan poin.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {transactions.map((tx) => {
                        const priority = isPriorityWaste(tx.waste_category?.name);
                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="w-full text-left flex items-center justify-between px-6 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center shrink-0">
                                <Recycle className="h-4 w-4 text-primary" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-semibold text-sm text-foreground">{tx.waste_category.name}</p>
                                  {priority && (
                                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                      <Sparkles className="w-2.5 h-2.5" /> Prioritas +20%
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {tx.weight_kg} kg · {new Date(tx.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })} · Klik untuk rincian
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0 ml-3">
                              <p className="text-sm font-bold text-primary">+{tx.points_awarded.toLocaleString("id-ID")}</p>
                              <p className="text-xs text-muted-foreground">poin</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : recentOrders.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                    <ShoppingBag className="h-12 w-12 text-muted-foreground mb-3 opacity-70" />
                    <p className="font-semibold text-muted-foreground">Belum ada penukaran atau pesanan</p>
                    <p className="text-sm text-muted-foreground mt-1 mb-4">
                      Tukarkan Eco-Points Anda atau belanja produk ramah lingkungan di Marketplace.
                    </p>
                    <Link href="/marketplace">
                      <Button size="sm" className="rounded-xl font-bold">Buka Eco Marketplace</Button>
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentOrders.map((order) => {
                      const badge = getOrderClaimBadge(order);
                      return (
                        <Link
                          key={order.id}
                          href="/dashboard/history?tab=orders"
                          className="flex items-center justify-between gap-3 px-6 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={resolveProductImageUrl(order.product?.image_url)}
                              alt={order.product?.name || "Produk EcoHub"}
                              className="w-11 h-11 rounded-xl object-cover shrink-0 border border-border bg-slate-100 dark:bg-slate-800"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=800&q=80";
                              }}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-foreground truncate">
                                {order.product?.name || "Produk EcoHub"} (×{order.quantity})
                              </p>
                              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                                  {badge.label}
                                </span>
                                {order.voucher_code && order.status === "COMPLETED" && (
                                  <span className="font-mono text-[10px] font-bold text-blue-700 dark:text-blue-300">
                                    {order.voucher_code}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            {order.points_used > 0 && (
                              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                -{order.points_used.toLocaleString("id-ID")} pts
                              </p>
                            )}
                            <p className="text-xs font-semibold text-foreground">
                              {order.final_price_idr > 0 ? `Rp ${order.final_price_idr.toLocaleString("id-ID")}` : "Lunas Poin"}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 2: MAP AND ACTIVE RW WAREHOUSE CAPACITY */}
        {/* ========================================== */}
        {dashboardTab === "pos" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {isWarehouseNearFull && (
              <div
                role="status"
                className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                      Kapasitas Gudang {rwStation.rw} Hampir Penuh ({currentWarehouseKg} / {rwStation.capacity_kg} kg · {warehousePct}%)
                    </p>
                    <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                      Prioritas Pickup B2B sedang aktif agar ruang penyimpanan {rwStation.name} tetap siap menampung setoran warga.
                    </p>
                  </div>
                </div>
                <Link href="/b2b" className="shrink-0">
                  <Button size="sm" className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold gap-1.5">
                    <Building2 className="h-4 w-4" /> Info Pickup B2B
                  </Button>
                </Link>
              </div>
            )}

            <EcoGisMap userRw={rwStation.rwCode} userRole={user.role} />
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 3: PANDUAN SETOR MANUAL */}
        {/* ========================================== */}
        {dashboardTab === "guide" && (
          <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-200">
            <section className="rounded-2xl border border-border bg-card p-5 sm:p-7">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-primary/10 p-2 text-primary">
                  <Recycle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-heading text-lg font-bold text-foreground">Panduan Setor Sampah</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pemindai AI sementara dinonaktifkan. Setoran tetap bisa dilakukan langsung di Pos RW {rwStation.rw}.
                  </p>
                </div>
              </div>
              <ol className="mt-5 space-y-3 text-sm text-foreground">
                <li><strong>1.</strong> Pilah sampah berdasarkan jenis material dan pastikan sampah siap ditimbang.</li>
                <li><strong>2.</strong> Bawa sampah ke Pos RW sesuai jadwal layanan.</li>
                <li><strong>3.</strong> Petugas memilih kategori, menimbang berat, lalu memvalidasi setoran.</li>
                <li><strong>4.</strong> Eco-Points masuk ke akun setelah setoran divalidasi.</li>
              </ol>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => switchTab("pos")}
                className="mt-5 rounded-xl text-xs font-bold"
              >
                Lihat Jadwal Pos
              </Button>
            </section>
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 4: STATISTIK MENDALAM & GRAFIK 6 BULAN (IN-PAGE) */}
        {/* ========================================== */}
        {dashboardTab === "analytics" && analytics && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="font-heading font-bold text-lg text-foreground">
                    Statistik &amp; Dampak Lingkungan ({rwStation.rw})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Total daur ulang: <strong>{analytics.total_weight_kg} kg</strong> dari <strong>{analytics.total_citizens} warga</strong> terdaftar
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  <Activity className="h-3.5 w-3.5" /> Metrik Real-time
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-border rounded-xl p-4 flex flex-col items-center">
                  <TreePine className="h-5 w-5 text-emerald-500 mb-2" />
                  <p className="text-2xl font-black text-foreground">
                    <AnimatedCounter value={analytics.impact_equivalents?.trees_saved || 0} decimals={1} />
                  </p>
                  <p className="text-[11px] text-muted-foreground font-medium mt-1">Pohon Diselamatkan</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-border rounded-xl p-4 flex flex-col items-center">
                  <Wind className="h-5 w-5 text-sky-500 mb-2" />
                  <p className="text-2xl font-black text-foreground">
                    <AnimatedCounter value={analytics.impact_equivalents?.carbon_saved_kg || 0} decimals={1} suffix=" kg" />
                  </p>
                  <p className="text-[11px] text-muted-foreground font-medium mt-1">Karbon (CO₂) Dicegah</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-border rounded-xl p-4 flex flex-col items-center">
                  <Droplets className="h-5 w-5 text-blue-500 mb-2" />
                  <p className="text-2xl font-black text-foreground">
                    <AnimatedCounter value={analytics.impact_equivalents?.plastic_saved_kg || 0} decimals={1} suffix=" kg" />
                  </p>
                  <p className="text-[11px] text-muted-foreground font-medium mt-1">Plastik Murni Dihemat</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-border rounded-xl p-4 flex flex-col items-center">
                  <Fuel className="h-5 w-5 text-amber-500 mb-2" />
                  <p className="text-2xl font-black text-foreground">
                    <AnimatedCounter value={analytics.impact_equivalents?.biofuel_liters || 0} decimals={1} suffix=" L" />
                  </p>
                  <p className="text-[11px] text-muted-foreground font-medium mt-1">Potensi Biofuel</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <EcoAreaChart data={analytics.monthly_trend} />
              <EcoDonutChart categories={analytics.category_breakdown} />
            </div>
          </div>
        )}
      </main>

      {/* Quick QR modal for the active Pos */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-card text-card-foreground rounded-3xl border border-border shadow-2xl w-full max-w-sm p-6 text-center space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Tutup modal QR"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-500/20">
              <QrCode className="w-3.5 h-3.5" /> QR Setor Sampah Warga {rwStation.rw}
            </div>
            <div>
              <h2 className="font-heading font-bold text-lg">{user.name}</h2>
              <p className="text-xs text-muted-foreground">{rwStation.name} · {rwStation.schedule}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 inline-block shadow-inner">
              <QRCodeSVG value={user.qr_code_id} size={200} fgColor="#059669" level="H" includeMargin={false} />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 border border-border px-3 py-2 text-xs">
              <span className="font-mono font-bold truncate">{user.qr_code_id}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs font-bold gap-1 shrink-0"
                onClick={() => {
                  navigator.clipboard?.writeText(user.qr_code_id);
                  toast.success("ID QR Disalin", user.qr_code_id);
                }}
              >
                <Copy className="w-3.5 h-3.5" /> Salin
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Tunjukkan QR ini kepada Admin Pos {rwStation.rw} saat menimbang sampah.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowQrModal(false);
                switchTab("pos");
              }}
              className="w-full rounded-xl font-bold text-xs gap-1.5"
            >
              <MapPin className="w-4 h-4 text-primary" /> Lihat Lokasi &amp; Rute Pos {rwStation.rw}
            </Button>
          </div>
        </div>
      )}

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="bg-card text-card-foreground rounded-3xl border border-border shadow-2xl w-full max-w-md p-6 space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedTx(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Tutup detail transaksi"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-primary/10 text-primary">
                <Recycle className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary">Detail Setoran Sampah</span>
                <h2 className="font-heading font-bold text-lg">{selectedTx.waste_category?.name}</h2>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Berat Disetor</span>
                <span className="font-bold">{selectedTx.weight_kg} kg</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Poin Diterima</span>
                <span className="font-black text-primary">+{selectedTx.points_awarded.toLocaleString("id-ID")} pts</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status Validasi</span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {selectedTx.status === "PENDING" ? "Menunggu Validasi" : "Tervalidasi"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tanggal Setor</span>
                <span className="font-medium">
                  {new Date(selectedTx.created_at).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              </div>
              {selectedTx.admin?.name && (
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground shrink-0">Petugas Pos</span>
                  <span className="font-medium text-right truncate">{selectedTx.admin.name}</span>
                </div>
              )}
            </div>

            {isPriorityWaste(selectedTx.waste_category?.name) && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Kategori ini termasuk <strong>Sampah Prioritas {rwStation.rw}</strong> (berhak bonus <strong>+20% poin</strong> pada input setoran baru sesuai kebutuhan mitra daur ulang).
                </span>
              </div>
            )}

            {selectedTx.notes && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground block mb-0.5">Catatan:</strong>
                {selectedTx.notes}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <Link href="/dashboard/history" className="flex-1" onClick={() => setSelectedTx(null)}>
                <Button variant="outline" className="w-full rounded-xl font-bold text-xs">
                  Buka Riwayat Lengkap
                </Button>
              </Link>
              <Button onClick={() => setSelectedTx(null)} className="rounded-xl font-bold text-xs">
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      <ImpactCertificate
        userName={user.name}
        rw={rwStation.rwCode}
        totalPoints={user.eco_points}
        totalTransactions={user._count?.transactions_as_citizen || 0}
        isOpen={showCert}
        onClose={() => setShowCert(false)}
      />
    </div>
  );
}
