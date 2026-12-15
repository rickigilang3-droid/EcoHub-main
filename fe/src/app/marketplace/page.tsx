"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { ArrowLeft, ShoppingBag, ShoppingCart, Search, TreePine, Droplets, Package, Leaf, CupSoda, BookOpen, Home, Sparkles, LayoutGrid, WalletCards, ShieldCheck, Store, CalendarHeart, Flame, ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import { safeFetchJson } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { isFullRedemptionAllowed, pointsRequiredForIdr, pointsToIdr } from "@/lib/eco-points";
import { ACTIVE_RW, getRwStation } from "@/lib/rw-stations";

type ProductCategoryKey = "ALL" | "DRINKWARE" | "BAG_STATIONERY" | "HOME_GARDEN" | "ACCESSORIES";
type MarketplaceTab = "PRODUCTS" | "REWARDS";

const CATEGORY_FILTERS: {
  key: ProductCategoryKey;
  label: string;
  icon: typeof LayoutGrid;
}[] = [
  { key: "ALL", label: "Semua Produk", icon: LayoutGrid },
  { key: "DRINKWARE", label: "Minum & Makan", icon: CupSoda },
  { key: "BAG_STATIONERY", label: "Tas & Alat Tulis", icon: BookOpen },
  { key: "HOME_GARDEN", label: "Rumah & Tanaman", icon: Home },
  { key: "ACCESSORIES", label: "Aksesori", icon: Sparkles },
];

const activeStation = getRwStation(ACTIVE_RW);

function inferProductCategory(product: { name: string; description?: string; eco_badge_desc?: string }): Exclude<ProductCategoryKey, "ALL"> {
  const text = `${product.name} ${product.description || ""} ${product.eco_badge_desc || ""}`.toLowerCase();
  if (/(tumbler|botol minum|sedotan|bambu|gelas|makan|minum)/.test(text)) {
    return "DRINKWARE";
  }
  if (/(tas |tote|notebook|kertas|buku|alat tulis)/.test(text)) {
    return "BAG_STATIONERY";
  }
  if (/(dompet|perca|pouch|aksesori|aksesoris|koin)/.test(text)) {
    return "ACCESSORIES";
  }
  return "HOME_GARDEN";
}

interface Product {
  id: string;
  item_type: "PRODUCT" | "GROCERY" | "VOUCHER";
  name: string;
  description: string;
  price?: number;
  price_idr?: number;
  stock: number;
  max_point_discount: number;
  allow_full_redemption?: boolean;
  image_url: string;
  category?: string;
  carbon_saved_kg: number;
  plastic_saved_kg: number;
  eco_badge_desc: string;
  impact_desc: string;
  seller?: { id: string; name: string };
  createdAt?: string;
  updatedAt?: string;
}

interface EconomySummary {
  total_validated_waste_kg: number;
  burn_to_earn_pct: number;
  is_healthy: boolean;
}

interface UserQuota {
  groceryRemainingThisWeek: number;
  groceryLimitPerWeek: number;
  voucherRemainingThisMonth: number;
  voucherLimitPerMonth: number;
}

const THEMATIC_CAMPAIGNS = [
  {
    id: "bebas-plastik",
    badge: "Kampanye RT & Kampus",
    title: "Gerakan Bebas Plastik",
    desc: "Prioritaskan tumbler stainless, sedotan bambu & tas guna ulang.",
    targetTab: "PRODUCTS" as const,
    category: "DRINKWARE" as const,
    searchHint: "",
    colorClass: "from-sky-500/15 to-cyan-500/5 border-sky-500/25",
  },
  {
    id: "tanam-hijau",
    badge: "Kampanye Tanam Hijau",
    title: "Kebun Pekarangan & Sekolah",
    desc: "Tonjolkan Pupuk Kompos Organik 5kg, Pot Terarium & Notebook Daur Ulang.",
    targetTab: "PRODUCTS" as const,
    category: "HOME_GARDEN" as const,
    searchHint: "",
    colorClass: "from-emerald-500/15 to-teal-500/5 border-emerald-500/25",
  },
  {
    id: "eco-berkah",
    badge: "Eco Ramadhan & Berkah RW",
    title: "Tukar Sembako & Voucher",
    desc: "Tukar poin hasil setoran warga untuk kebutuhan dapur & token simulasi.",
    targetTab: "REWARDS" as const,
    category: "ALL" as const,
    searchHint: "",
    colorClass: "from-amber-500/15 to-orange-500/5 border-amber-500/25",
  },
];

export default function MarketplacePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [economy, setEconomy] = useState<EconomySummary | null>(null);
  const [userQuota, setUserQuota] = useState<UserQuota | null>(null);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ProductCategoryKey>("ALL");
  const [activeTab, setActiveTab] = useState<MarketplaceTab>("PRODUCTS");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [fetchAttempt, setFetchAttempt] = useState(0);
  const [ecoPoints, setEcoPoints] = useState(0);
  const [ecoPointsStatus, setEcoPointsStatus] = useState<"loading" | "ready" | "signed-out" | "error">("loading");
  const [ecoPointsError, setEcoPointsError] = useState<string | null>(null);
  const [ecoPointsRetry, setEcoPointsRetry] = useState(0);
  const [authRevision, setAuthRevision] = useState(0);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [canScrollCategoriesLeft, setCanScrollCategoriesLeft] = useState(false);
  const [canScrollCategoriesRight, setCanScrollCategoriesRight] = useState(false);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { totalItems, setIsCartOpen, addToCart } = useCart();

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  useEffect(() => {
    const controller = new AbortController();
    const loadEcoPoints = async () => {
      try {
        const storedUser = localStorage.getItem("user");
        if (storedUser) {
          const parsedUser = JSON.parse(storedUser);
          setUserRole(typeof parsedUser?.role === "string" ? parsedUser.role : null);
        } else {
          setUserRole(null);
        }
      } catch {
        setUserRole(null);
      }
      const token = localStorage.getItem("token");
      if (!token) {
        setEcoPoints(0);
        setEcoPointsError(null);
        setEcoPointsStatus("signed-out");
        return;
      }

      setEcoPointsStatus("loading");
      setEcoPointsError(null);
      try {
        const res = await fetch(`${API_URL}/api/users/me`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        const data = await safeFetchJson<{ eco_points?: number; points?: number; role?: string }>(res);
        if (res.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          window.dispatchEvent(new Event("ecohub-auth-changed"));
          setEcoPoints(0);
          setEcoPointsStatus("signed-out");
          return;
        }
        if (!res.ok || !data.success) {
          throw new Error(data.message || `Saldo Eco-Points belum dapat dimuat (HTTP ${res.status}).`);
        }

        const balance = data.data?.eco_points ?? data.data?.points;
        if (typeof balance !== "number" || !Number.isFinite(balance)) {
          throw new Error("Respons server tidak berisi saldo Eco-Points yang valid.");
        }

        if (typeof data.data?.role === "string") {
          setUserRole(data.data.role);
        }
        setEcoPoints(balance);
        setEcoPointsStatus("ready");
      } catch (err) {
        if (controller.signal.aborted) return;
        setEcoPointsError(
          err instanceof TypeError
            ? "Koneksi ke server saldo gagal. Periksa jaringan lalu coba lagi."
            : err instanceof Error
              ? err.message
              : "Saldo Eco-Points belum dapat dimuat.",
        );
        setEcoPointsStatus("error");
      }
    };

    void loadEcoPoints();
    const refreshAuth = () => setAuthRevision((revision) => revision + 1);
    window.addEventListener("ecohub-auth-changed", refreshAuth);
    window.addEventListener("storage", refreshAuth);
    window.addEventListener("focus", refreshAuth);
    return () => {
      controller.abort();
      window.removeEventListener("ecohub-auth-changed", refreshAuth);
      window.removeEventListener("storage", refreshAuth);
      window.removeEventListener("focus", refreshAuth);
    };
  }, [API_URL, authRevision, ecoPointsRetry]);

  useEffect(() => {
    const controller = new AbortController();
    const fetchProducts = async () => {
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 15000);
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem("token");
        const headers: HeadersInit = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const typeFilter = activeTab === "REWARDS" ? "&item_type=REWARDS" : "&item_type=PRODUCT";
        const res = await fetch(`${API_URL}/api/products?page=${page}&limit=12&search=${encodeURIComponent(search)}${typeFilter}`, {
          headers,
          signal: controller.signal,
        });
        const data = await safeFetchJson(res);
        if (!res.ok) {
          const detail = data.message ? `: ${data.message}` : "";
          if (res.status >= 500) {
            throw new Error(`Server sedang mengalami gangguan (HTTP ${res.status})${detail}. Coba lagi beberapa saat.`);
          }
          throw new Error(`Permintaan katalog ditolak (HTTP ${res.status})${detail}.`);
        }
        if (data.success && Array.isArray(data.data?.products)) {
          setProducts(data.data.products);
          if (data.data.economy) setEconomy(data.data.economy);
          if (data.data.user_quota) setUserQuota(data.data.user_quota);
          setTotalPages(data.data.pagination?.totalPages || data.data.totalPages || 1);
        } else {
          throw new Error(data.message || "Server merespons, tetapi data katalog tidak tersedia.");
        }
      } catch (err) {
        if (timedOut) {
          setError("Permintaan ke server melewati batas waktu 15 detik. Coba lagi.");
        } else if (controller.signal.aborted) {
          return;
        } else if (err instanceof TypeError) {
          setError("Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.");
        } else {
          setError(err instanceof Error ? err.message : "Terjadi gangguan saat memuat katalog. Coba lagi.");
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted || timedOut) setLoading(false);
      }
    };

    const debounceTimeout = setTimeout(() => {
      void fetchProducts();
    }, 300);
    return () => {
      clearTimeout(debounceTimeout);
      controller.abort();
    };
  }, [page, search, API_URL, activeTab, fetchAttempt]);

  const updateCategoryScrollButtons = useCallback(() => {
    const container = categoryScrollRef.current;
    if (!container) return;
    setCanScrollCategoriesLeft(container.scrollLeft > 2);
    setCanScrollCategoriesRight(
      container.scrollLeft + container.clientWidth < container.scrollWidth - 2,
    );
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(updateCategoryScrollButtons);
    window.addEventListener("resize", updateCategoryScrollButtons);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateCategoryScrollButtons);
    };
  }, [activeTab, products.length, loading, error, updateCategoryScrollButtons]);

  const scrollCategories = (direction: "left" | "right") => {
    categoryScrollRef.current?.scrollBy({
      left: direction === "left" ? -220 : 220,
      behavior: "smooth",
    });
  };

  const formatIDR = (price: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(price);
  };

  const categoryCounts: Record<ProductCategoryKey, number> = {
    ALL: products.length,
    DRINKWARE: products.filter((p) => inferProductCategory(p) === "DRINKWARE").length,
    BAG_STATIONERY: products.filter((p) => inferProductCategory(p) === "BAG_STATIONERY").length,
    HOME_GARDEN: products.filter((p) => inferProductCategory(p) === "HOME_GARDEN").length,
    ACCESSORIES: products.filter((p) => inferProductCategory(p) === "ACCESSORIES").length,
  };

  const isAdmin = userRole === "ADMIN_RW" || userRole === "SUPER_ADMIN";

  const filteredProducts =
    selectedCategory === "ALL"
      ? products
      : products.filter((p) => inferProductCategory(p) === selectedCategory);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-inter">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 border-b border-slate-200 bg-card dark:border-slate-800">
        <div className="container mx-auto flex h-16 items-center justify-between gap-1 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-1 sm:gap-4">
            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="Kembali ke dashboard" onClick={() => router.push("/dashboard")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex min-w-0 items-center gap-2">
              <ShoppingBag className="hidden h-6 w-6 shrink-0 text-primary sm:block" />
              <h1 className="truncate text-sm font-heading font-bold text-foreground sm:text-xl">Eco Marketplace</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-4">
            <Button
              variant="ghost"
              className="hidden h-10 rounded-full text-sm font-semibold sm:flex"
              onClick={() => router.push(isAdmin ? "/admin?tab=orders" : "/dashboard/history?tab=orders")}
            >
              <Package className="h-5 w-5 mr-2" /> {isAdmin ? "Konfirmasi Pesanan" : "Pesanan Saya"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={isAdmin ? "Konfirmasi Pesanan" : "Pesanan Saya"}
              className="h-10 w-10 rounded-full sm:hidden"
              onClick={() => router.push(isAdmin ? "/admin?tab=orders" : "/dashboard/history?tab=orders")}
            >
              <Package className="h-5 w-5" />
            </Button>
            <Button variant="outline" size="icon" aria-label="Buka keranjang" className="relative h-10 w-10 shrink-0 rounded-full border-2 border-primary/20 bg-primary/5 text-primary shadow-sm transition-all hover:bg-primary hover:text-white" onClick={() => setIsCartOpen(true)}>
              <ShoppingCart className="h-5 w-5" />
              {totalItems > 0 && (
                <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[11px] font-bold text-white shadow-md border-2 border-white dark:border-slate-900">
                  {totalItems}
                </span>
              )}
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        {/* Hero Section */}
        <div className="bg-gradient-to-br from-primary/10 to-secondary/10 rounded-2xl p-6 sm:p-8 mb-6 text-center border border-border dark:border-slate-800/50">
          <h2 className="text-3xl font-heading font-bold text-foreground mb-3">Eco Marketplace</h2>
          <p className="text-foreground dark:text-foreground max-w-2xl mx-auto text-sm sm:text-base">
            Semua produk, sembako, &amp; voucher simulasi bisa dibeli dengan Tunai/COD, QRIS, Transfer/E-Wallet, ataupun Split Eco-Points. 1 Eco-Point bernilai Rp100.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-live="polite">
            {ecoPointsStatus === "ready" && (
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card px-3 py-2 text-xs text-foreground shadow-sm">
                <WalletCards className="h-4 w-4 text-primary" />
                <span>Saldo Eco-Points</span>
                <strong className="text-sm text-primary">{ecoPoints.toLocaleString("id-ID")} pts</strong>
                <span className="hidden text-muted-foreground sm:inline">≈ {formatIDR(pointsToIdr(ecoPoints))}</span>
              </span>
            )}
            {ecoPointsStatus === "loading" && (
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
                <WalletCards className="h-4 w-4" />
                Memuat saldo Eco-Points...
              </span>
            )}
            {ecoPointsStatus === "signed-out" && (
              <Link href="/login" className="inline-flex min-h-10 items-center rounded-full border border-primary/20 bg-card px-4 py-2 text-xs font-bold text-primary hover:bg-primary/5">
                Masuk untuk melihat saldo Eco-Points
              </Link>
            )}
            {ecoPointsStatus === "error" && (
              <span className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <span>{ecoPointsError || "Saldo Eco-Points belum dapat dimuat."}</span>
                <button type="button" className="font-bold underline" onClick={() => setEcoPointsRetry((retry) => retry + 1)}>
                  Coba lagi
                </button>
              </span>
            )}
            <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              SIMULASI: voucher tidak berlaku di layanan eksternal
            </span>
          </div>

          {/* Point Economy Guardrail Strip */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border text-foreground shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Ekonomi Anti-Bocor: Didukung {economy?.total_validated_waste_kg ?? 0} kg sampah ({economy?.burn_to_earn_pct ?? 0}% Burn/Earn)
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border text-foreground shadow-xs">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              Kuota Sembako: {userQuota?.groceryRemainingThisWeek ?? 2}/{userQuota?.groceryLimitPerWeek ?? 2} per minggu
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border text-foreground shadow-xs">
              <WalletCards className="w-3.5 h-3.5 text-sky-500" />
              Kuota Voucher: {userQuota?.voucherRemainingThisMonth ?? 2}/{userQuota?.voucherLimitPerMonth ?? 2} per bulan
            </span>
          </div>
        </div>

        {/* Kampanye Tematik Musiman */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-heading font-bold text-foreground flex items-center gap-2">
              <CalendarHeart className="w-4 h-4 text-primary" />
              Kampanye Tematik Musiman
            </h3>
            {activeCampaignId && (
              <button
                type="button"
                onClick={() => {
                  setActiveCampaignId(null);
                  setActiveTab("PRODUCTS");
                  setSelectedCategory("ALL");
                  setSearch("");
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Reset Filter Kampanye
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {THEMATIC_CAMPAIGNS.map((camp) => {
              const isSelected = activeCampaignId === camp.id;
              return (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => {
                    setActiveCampaignId(camp.id);
                    setActiveTab(camp.targetTab);
                    setSelectedCategory(camp.category);
                    setSearch(camp.searchHint);
                    setPage(1);
                  }}
                  className={`text-left p-4 rounded-2xl border bg-gradient-to-br ${camp.colorClass} transition-all hover:-translate-y-0.5 ${
                    isSelected ? "ring-2 ring-primary shadow-sm" : ""
                  }`}
                >
                  <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-card/80 text-foreground border border-border mb-2">
                    {camp.badge}
                  </span>
                  <p className="font-heading font-bold text-sm text-foreground">{camp.title}</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{camp.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search Bar & Quick Category Filters */}
        <div className="max-w-3xl mx-auto mb-10 space-y-4">
          <div role="tablist" aria-label="Jenis katalog" className="grid grid-cols-1 gap-2 sm:flex sm:justify-center sm:gap-3">
            {([
              { key: "PRODUCTS" as const, label: "Produk Eco-Friendly", icon: Leaf },
              { key: "REWARDS" as const, label: "Sembako & Voucher", icon: WalletCards },
            ]).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    if (tab.key !== activeTab) {
                      setSearch("");
                      setActiveCampaignId(null);
                    }
                    setActiveTab(tab.key);
                    setSelectedCategory("ALL");
                    setPage(1);
                  }}
                  className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-4 py-3 text-sm font-bold transition-all sm:px-5 ${
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative mx-auto max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder={activeTab === "REWARDS" ? "Cari sembako atau voucher..." : "Cari produk eco-friendly..."}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-12 rounded-full border-slate-200 bg-white pl-11 pr-12 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            />
            {search && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                  searchInputRef.current?.focus();
                }}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {activeTab === "PRODUCTS" && (
            <div className="relative">
              {canScrollCategoriesLeft && (
                <>
                  <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-slate-50 to-transparent dark:from-slate-950" />
                  <button
                    type="button"
                    aria-label="Gulir kategori ke kiri"
                    onClick={() => scrollCategories("left")}
                    className="absolute left-0 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-md"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </>
              )}
              {canScrollCategoriesRight && (
                <>
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-slate-50 to-transparent dark:from-slate-950" />
                  <button
                    type="button"
                    aria-label="Gulir kategori ke kanan"
                    onClick={() => scrollCategories("right")}
                    className="absolute right-0 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-md"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
              <div
                ref={categoryScrollRef}
                role="tablist"
                aria-label="Filter kategori produk"
                onScroll={updateCategoryScrollButtons}
                className="flex items-center justify-start gap-2 overflow-x-auto px-11 pb-2 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {CATEGORY_FILTERS.map((cat) => {
                  const Icon = cat.icon;
                  const isActive = selectedCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedCategory(cat.key)}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                        isActive
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-primary/40"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{cat.label}</span>
                      {!loading && !error && (
                        <span
                          className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[11px] ${
                            isActive ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {categoryCounts[cat.key]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div id="marketplace-product-results">
        {/* Error State */}
        {error && (
          <div role="alert" className="mx-auto my-12 flex max-w-xl flex-col items-center rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-red-700 shadow-sm dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300">
            <Package className="mb-3 h-10 w-10 opacity-70" />
            <h3 className="text-lg font-bold">Katalog belum bisa dimuat</h3>
            <p className="mt-2 text-sm">{error}</p>
            <Button
              variant="outline"
              className="mt-5 border-red-300 bg-white dark:bg-slate-900"
              onClick={() => setFetchAttempt((attempt) => attempt + 1)}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Coba Lagi
            </Button>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div aria-label="Memuat produk" className="grid grid-cols-1 gap-6 pb-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Card key={index} className="h-full overflow-hidden rounded-lg border-slate-200/50 bg-card dark:border-slate-800/50">
                <div className="aspect-square animate-pulse bg-slate-200 dark:bg-slate-800" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="space-y-3 border-t border-slate-100 p-5 dark:border-slate-800">
                  <div className="h-7 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Product Grid */}
        {!loading && !error && filteredProducts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-12">
            {filteredProducts.map((product) => (
              <Link key={product.id} href={`/marketplace/${product.id}`}>
                <Card className="h-full overflow-hidden bg-card   border-slate-200/50 dark:border-slate-800/50 rounded-lg hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
                  <div className="relative aspect-square bg-slate-100 dark:bg-slate-800 overflow-hidden group">
                    {product.image_url ? (
                      <img 
                        src={product.image_url} 
                        alt={product.name} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=800&q=80';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-secondary/20">
                        <Leaf className="w-16 h-16 text-primary/40" />
                      </div>
                    )}
                    
                    {product.eco_badge_desc && (
                      <div className="absolute top-3 left-3 bg-primary text-white text-xs font-semibold px-3 py-1 rounded-full shadow-sm flex items-center gap-1">
                        <Leaf className="w-3 h-3" />
                        {product.eco_badge_desc}
                      </div>
                    )}
                    {product.item_type !== "PRODUCT" && (
                      <div className={`absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-bold ${
                        product.item_type === "VOUCHER"
                          ? "bg-amber-300 text-amber-950"
                          : "bg-slate-900/80 text-white"
                      }`}>
                        {product.item_type === "VOUCHER" ? "SIMULASI · Voucher" : "Kebutuhan harian"}
                      </div>
                    )}
                  </div>

                  <CardContent className="flex-1 p-5">
                    <div className="text-[11px] font-semibold text-primary uppercase tracking-wider mb-1">
                      Oleh {product.seller?.name || "Ricki Gilang Saputra"}
                    </div>
                    <h3 className="font-heading font-bold text-lg text-foreground  mb-2 line-clamp-1">
                      {product.name}
                    </h3>
                    <p className="text-sm text-foreground dark:text-foreground line-clamp-2 mb-4 h-10">
                      {product.description}
                    </p>
                    
                    <div className="flex gap-3 mb-2">
                      {product.carbon_saved_kg > 0 && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-1 rounded-md">
                          <TreePine className="w-3.5 h-3.5" />
                          -{product.carbon_saved_kg} kg CO₂
                        </div>
                      )}
                      {product.plastic_saved_kg > 0 && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50 px-2 py-1 rounded-md">
                          <Droplets className="w-3.5 h-3.5" />
                          -{product.plastic_saved_kg} kg
                        </div>
                      )}
                    </div>
                    
                    {product.impact_desc && (
                      <div className="mt-3 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 p-2 rounded-md border border-emerald-100 dark:border-emerald-900/50 flex items-start gap-1.5 leading-snug">
                        <span>♻️</span>
                        <span>{product.impact_desc}</span>
                      </div>
                    )}
                  </CardContent>

                  <CardFooter className="px-5 pb-5 pt-0 flex flex-col items-start gap-3 border-t border-slate-100 dark:border-slate-800/50 pt-4 mt-auto">
                    <div className="w-full flex justify-between items-center">
                      <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                        {formatIDR(product.price_idr || product.price || 0)}
                      </div>
                    </div>
                    {isFullRedemptionAllowed(product) ? (
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full w-full text-center">
                        {product.item_type === "VOUCHER"
                          ? `Bisa 100% poin (${pointsRequiredForIdr(product.price_idr || product.price || 0).toLocaleString("id-ID")} pts) · atau Tunai/QRIS`
                          : product.item_type === "GROCERY"
                          ? `Bisa 100% poin (${pointsRequiredForIdr(product.price_idr || product.price || 0).toLocaleString("id-ID")} pts) · atau Tunai/QRIS`
                          : `Bisa 100% poin (${pointsRequiredForIdr(product.price_idr || product.price || 0).toLocaleString("id-ID")} pts) · atau Tunai/QRIS`}
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-sky-700 dark:text-sky-300 bg-sky-500/10 border border-sky-500/20 px-2.5 py-1 rounded-full w-full text-center">
                        Proteksi Margin UMKM · Tunai/QRIS &amp; Split Poin
                      </div>
                    )}
                    {product.max_point_discount > 0 && (
                      <div className="text-xs text-amber-600 dark:text-amber-400 font-bold bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full w-full text-center">
                        Split/diskon poin s.d. {product.max_point_discount.toLocaleString("id-ID")} pts
                      </div>
                    )}
                    <Button 
                      className="w-full font-semibold shadow-md active:scale-95 transition-transform" 
                      onClick={(e) => {
                        e.preventDefault(); // Prevent navigating to detail page
                        addToCart(
                          { ...product, price_idr: product.price_idr ?? product.price ?? 0 },
                          1,
                          0,
                          false,
                        );
                      }}
                    >
                      <ShoppingCart className="w-4 h-4 mr-2" /> Tambah Keranjang
                    </Button>
                  </CardFooter>
                </Card>
              </Link>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filteredProducts.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
              <Package className="w-10 h-10 text-foreground" />
            </div>
            <h3 className="text-xl font-heading font-semibold text-foreground mb-2">Tidak ada produk</h3>
            <p className="text-muted-foreground mb-4">Item yang sesuai dengan pencarian atau kategori ini tidak ditemukan.</p>
            {(selectedCategory !== "ALL" || search) && (
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setSelectedCategory("ALL");
                  setSearch("");
                }}
              >
                Tampilkan Semua Produk
              </Button>
            )}
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-8">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="rounded-full"
            >
              Sebelumnya
            </Button>
            <div className="flex items-center px-4 font-medium text-foreground dark:text-foreground">
              {page} / {totalPages}
            </div>
            <Button
              variant="outline"
              disabled={page === totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="rounded-full"
            >
              Selanjutnya
            </Button>
          </div>
        )}
        </div>

        {/* Kemitraan UMKM & Drop Point Lokal */}
        <section className="mt-14 rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-full mb-2">
                <Store className="w-3.5 h-3.5" /> Kemitraan UMKM & Drop Point Lokal
              </span>
              <h3 className="text-xl sm:text-2xl font-heading font-bold text-foreground">
                Ekosistem Mitra Pengrajin, Warung Warga & Bank Sampah RW
              </h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
                Katalog Eco Hub disuplai langsung oleh pengrajin upcycle lokal dan koperasi sembako RW dengan skema reimbursement poin transparan dari penjualan B2B sampah terpilah.
              </p>
            </div>
            <Link href="/events">
              <Button variant="outline" className="rounded-full font-bold shrink-0">
                Lihat Event & Kampanye RW
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1.5">
              <p className="font-heading font-bold text-sm text-foreground">Pengrajin Upcycle Lokal</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Menyuplai Pot Kaca Terarium & Dompet Koin Kain Perca Etnik. Produk bernilai tinggi memakai batas diskon parsial agar margin pengrajin tetap terlindungi.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1.5">
              <p className="font-heading font-bold text-sm text-foreground">Warung &amp; Koperasi Sembako RW {ACTIVE_RW}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Menyediakan Beras Organik, Minyak Goreng &amp; Gula Pasir yang siap diambil di {activeStation.name}, Menteng Rawa Jelawe, dengan reimbursement 100% nilai poin dari Kas B2B.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1.5">
              <p className="font-heading font-bold text-sm text-foreground">Drop Point Bank Sampah RW {ACTIVE_RW}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Validasi setoran warga RW {ACTIVE_RW}, pembagian bonus +20% sampah prioritas, dan titik verifikasi pengambilan klaim penukaran poin.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
