"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Leaf,
  Search,
  Check,
  Recycle,
  User,
  Award,
  Scale,
  X,
  Loader2,
  History,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Building2,
  QrCode,
  Camera,
  Package,
  ShoppingBag,
  Activity,
  Download,
  ClipboardList,
  AlertTriangle,
  Coins,
  Wallet,
  Truck,
  XCircle,
  CheckCircle2,
  Phone,
  CalendarClock,
  UserPlus,
  Pencil,
  Trash2,
  FileText,
  Store,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import StatusBadge from "@/components/ui/status-badge";
import { EcoAreaChart, EcoDonutChart, type MonthlyTrendItem } from "@/components/ui/eco-charts";
import { RoleSidebarLayout } from "@/components/role-sidebar-layout";
import { useToast } from "@/components/ui/toast-provider";
import { safeFetchJson } from "@/lib/api";
import { ACTIVE_RW, INITIAL_STATIONS, LOCK_ACTIVE_RW, getRwStation } from "@/lib/rw-stations";
import { Scanner } from '@yudiel/react-qr-scanner';
import ProductTab from "./product-tab";
import LaporanTab from "./laporan-tab";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface CitizenUser {
  id: string;
  name: string;
  email: string;
  rw?: string;
  gender?: "L" | "P" | null;
  age?: number | null;
  eco_points: number;
  qr_code_id: string;
  is_verified?: boolean;
  created_at?: string;
  _count?: { transactions_as_citizen: number };
  last_transaction?: string;
  transactions_as_citizen?: any[]; // For slide-out detail
}

interface WasteCategory {
  id: string;
  name: string;
  point_per_kg: number;
  description?: string;
}

type MarketplaceOrderStatus =
  | "PENDING"
  | "PAID"
  | "PACKING"
  | "PACKAGED"
  | "SHIPPED"
  | "COMPLETED"
  | "CANCELLED";

interface MarketplaceAdminOrder {
  id: string;
  checkout_reference: string | null;
  created_at: string;
  status: MarketplaceOrderStatus;
  order_type: string;
  quantity: number;
  final_price_idr: number;
  points_used: number;
  shipping_cost_idr: number;
  courier: string | null;
  is_self_pickup?: boolean;
  shipping_address: {
    label: string;
    recipient: string;
    phone: string;
    full_address: string;
  } | null;
  buyer: { id: string; name: string; email: string; rw: string | null };
  product: { id: string; name: string; image_url: string | null; item_type: string } | null;
}

interface AdminAnalytics {
  rw: string | null;
  total_citizens: number;
  total_weight_kg: number;
  total_points: number;
  total_transactions: number;
  participating_citizens?: number;
  average_points_per_kg?: number;
  point_value_idr?: number;
  outstanding_citizen_points?: number;
  period?: { key: OverviewPeriod; label: string; start_at: string | null };
  operations?: {
    pending_dropoffs: number;
    pending_marketplace_orders: number;
    pending_b2b_requests?: number;
    completed_orders?: number;
    low_stock_products: number;
    low_stock_threshold: number;
  };
  monthly_trend?: MonthlyTrendItem[];
  impact_equivalents: {
    carbon_saved_kg: number;
    plastic_saved_kg: number;
    trees_saved: number;
    biofuel_liters: number;
  };
  category_breakdown: {
    category_name: string;
    weight_kg: number;
    points_awarded: number;
    transaction_count: number;
  }[];
}

const NEXT_MARKETPLACE_ORDER_STATUS: Partial<Record<MarketplaceOrderStatus, MarketplaceOrderStatus>> = {
  PAID: "PACKING",
  PACKING: "PACKAGED",
  PACKAGED: "SHIPPED",
};

const MARKETPLACE_ORDER_STATUS_LABEL: Record<MarketplaceOrderStatus, string> = {
  PENDING: "Menunggu pembayaran",
  PAID: "Menunggu admin",
  PACKING: "Sedang dikemas",
  PACKAGED: "Sudah dikemas",
  SHIPPED: "Sedang dikirim",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

const MARKETPLACE_ORDER_STATUS_CLASS: Record<MarketplaceOrderStatus, string> = {
  PENDING: "bg-amber-500/10 text-amber-700 border-amber-500/20",
  PAID: "bg-sky-500/10 text-sky-700 border-sky-500/20",
  PACKING: "bg-indigo-500/10 text-indigo-700 border-indigo-500/20",
  PACKAGED: "bg-violet-500/10 text-violet-700 border-violet-500/20",
  SHIPPED: "bg-blue-500/10 text-blue-700 border-blue-500/20",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
  CANCELLED: "bg-red-500/10 text-red-700 border-red-500/20",
};

const MARKETPLACE_ORDER_ACTION_LABEL: Partial<Record<MarketplaceOrderStatus, string>> = {
  PAID: "Konfirmasi & mulai kemas",
  PACKING: "Konfirmasi sudah dikemas",
  PACKAGED: "Tandai sudah dikirim",
};

const SELF_PICKUP_ORDER_ACTION_LABEL: Partial<Record<MarketplaceOrderStatus, string>> = {
  PAID: "Konfirmasi & mulai siapkan",
  PACKING: "Tandai siap diambil di Pos RW",
  PACKAGED: "Tandai sudah diserahkan ke warga",
};

type OverviewPeriod = "this_month" | "six_months" | "all_time";

const OVERVIEW_PERIODS: { key: OverviewPeriod; label: string }[] = [
  { key: "this_month", label: "Bulan Ini" },
  { key: "six_months", label: "6 Bulan" },
  { key: "all_time", label: "Semua Waktu" },
];

function formatIdDecimal(value?: number | null, maxDecimals = 1): string {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("id-ID", {
    maximumFractionDigits: maxDecimals,
  });
}

export default function AdminPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "input" | "warga" | "riwayat" | "b2b" | "produk" | "orders" | "laporan">("overview");
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [overviewPeriod, setOverviewPeriod] = useState<OverviewPeriod>("six_months");
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const [b2bApproving, setB2bApproving] = useState<string | null>(null);



  // --- Tab 1: Input Sampah State ---
  const [inputSearchQuery, setInputSearchQuery] = useState("");
  const [inputSearchResults, setInputSearchResults] = useState<CitizenUser[]>([]);
  const [inputSearching, setInputSearching] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [scanError, setScanError] = useState("");
  const [selectedUser, setSelectedUser] = useState<CitizenUser | null>(null);

  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  // --- Tab 2: Daftar Warga State ---
  const [wargaList, setWargaList] = useState<CitizenUser[]>([]);
  const [wargaSearch, setWargaSearch] = useState("");
  const [wargaGenderFilter, setWargaGenderFilter] = useState<"ALL" | "L" | "P">("ALL");
  const [wargaPage, setWargaPage] = useState(1);
  const [wargaTotal, setWargaTotal] = useState(0);
  const [wargaTotalPages, setWargaTotalPages] = useState(1);
  const [wargaSummary, setWargaSummary] = useState<{
    total_registered: number;
    male_count: number;
    female_count: number;
    unspecified_gender_count: number;
    average_age: number | null;
  }>({
    total_registered: 0,
    male_count: 0,
    female_count: 0,
    unspecified_gender_count: 0,
    average_age: null,
  });
  const [wargaLoading, setWargaLoading] = useState(false);
  const [selectedCitizenDetail, setSelectedCitizenDetail] = useState<CitizenUser | null>(null);
  const [citizenModalMode, setCitizenModalMode] = useState<"create" | "edit" | null>(null);
  const [editingCitizenId, setEditingCitizenId] = useState<string | null>(null);
  const [citizenForm, setCitizenForm] = useState({
    name: "",
    email: "",
    password: "",
    gender: "" as "" | "L" | "P",
    age: "",
    eco_points: "0",
    rw: ACTIVE_RW,
    is_verified: true,
  });
  const [savingCitizen, setSavingCitizen] = useState(false);
  const [deletingCitizen, setDeletingCitizen] = useState<CitizenUser | null>(null);
  const [deletingCitizenLoading, setDeletingCitizenLoading] = useState(false);

  // --- Tab 3: Riwayat Transaksi State ---
  const [transactions, setTransactions] = useState<any[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [txLoading, setTxLoading] = useState(false);
  const [txValidating, setTxValidating] = useState<string | null>(null);
  const [txSearch, setTxSearch] = useState("");
  const [txDate, setTxDate] = useState("");
  const [txMonth, setTxMonth] = useState("");
  const [txStatusFilter, setTxStatusFilter] = useState<"ALL" | "PENDING" | "VALIDATED">("ALL");
  const [txSummary, setTxSummary] = useState({
    total_transactions: 0,
    total_weight_kg: 0,
    total_points: 0,
  });

  // --- Marketplace Orders State ---
  const [marketplaceOrders, setMarketplaceOrders] = useState<MarketplaceAdminOrder[]>([]);
  const [marketplaceOrderPage, setMarketplaceOrderPage] = useState(1);
  const [marketplaceOrderTotalPages, setMarketplaceOrderTotalPages] = useState(1);
  const [marketplaceOrdersLoading, setMarketplaceOrdersLoading] = useState(false);
  const [marketplaceOrdersError, setMarketplaceOrdersError] = useState("");
  const [updatingMarketplaceOrder, setUpdatingMarketplaceOrder] = useState<string | null>(null);

  // --- Tab: Pesanan B2B & Kas RW State ---
  const [b2bRequests, setB2bRequests] = useState<any[]>([]);
  const [b2bTreasury, setB2bTreasury] = useState<any>(null);
  const [b2bSummary, setB2bSummary] = useState<any>(null);
  const [b2bStatusFilter, setB2bStatusFilter] = useState<"ALL" | "PENDING" | "ACTIVE" | "COMPLETED" | "CLOSED">("ALL");
  const [rejectingB2bId, setRejectingB2bId] = useState<string | null>(null);
  const [rejectB2bReason, setRejectB2bReason] = useState<string>("");
  const [actualWeightsMap, setActualWeightsMap] = useState<Record<string, string>>({});
  const [b2bActionId, setB2bActionId] = useState<string | null>(null);

  // Clean CSS transitions used for tab animations instead of GSAP from() to prevent opacity freeze bugs

  const fetchB2bRequests = useCallback(async () => {
    const t = localStorage.getItem("token");
    if (!t) return;
    try {
      const res = await fetch(`${API_URL}/api/b2b/requests`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        setB2bRequests(d.data || []);
        if ((d as any).treasury) setB2bTreasury((d as any).treasury);
        if ((d as any).summary) setB2bSummary((d as any).summary);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  const handleApproveB2b = async (id: string) => {
    const t = localStorage.getItem("token");
    if (!t) return;
    try {
      setB2bApproving(id);
      const res = await fetch(`${API_URL}/api/b2b/requests/${id}/approve`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${t}` },
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        toast.success(
          "Order B2B Disetujui",
          d.message || "Stok gudang dikurangi dan transaksi B2B tersimpan di database."
        );
        fetchB2bRequests();
      } else {
        toast.error("Gagal Menyetujui Order", d.message || "Periksa stok gudang RW.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setB2bApproving(null);
    }
  };

  const handleRejectB2b = async (id: string) => {
    const t = localStorage.getItem("token");
    if (!t) return;
    try {
      setB2bActionId(id);
      const res = await fetch(`${API_URL}/api/b2b/requests/${encodeURIComponent(id)}/reject`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${t}`,
        },
        body: JSON.stringify({
          reason: rejectB2bReason.trim() || "Permintaan belum dapat dipenuhi oleh Pos RW saat ini.",
        }),
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        toast.success("Order B2B Ditolak", d.message || "Status order diperbarui menjadi REJECTED.");
        setRejectingB2bId(null);
        setRejectB2bReason("");
        fetchB2bRequests();
      } else {
        toast.error("Gagal Menolak Order", d.message || "Terjadi kesalahan.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setB2bActionId(null);
    }
  };

  const handleCancelB2bAdmin = async (id: string) => {
    const t = localStorage.getItem("token");
    if (!t) return;
    try {
      setB2bActionId(id);
      const res = await fetch(`${API_URL}/api/b2b/requests/${encodeURIComponent(id)}/cancel`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${t}`,
        },
        body: JSON.stringify({ reason: "Dibatalkan oleh Admin Pos RW." }),
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        toast.success("Order B2B Dibatalkan", d.message || "Stok gudang dikembalikan jika sebelumnya disetujui.");
        fetchB2bRequests();
      } else {
        toast.error("Gagal Membatalkan Order", d.message || "Terjadi kesalahan.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setB2bActionId(null);
    }
  };

  const handleUpdateB2bStatusAdmin = async (
    id: string,
    nextStatus: "PICKED_UP" | "COMPLETED",
    actualWeightInput?: string
  ) => {
    const t = localStorage.getItem("token");
    if (!t) return;
    try {
      setB2bActionId(id);
      const payload: { status: "PICKED_UP" | "COMPLETED"; actual_weight_kg?: number } = {
        status: nextStatus,
      };
      if (nextStatus === "COMPLETED" && actualWeightInput !== undefined && actualWeightInput.trim() !== "") {
        const parsed = parseFloat(actualWeightInput);
        if (isNaN(parsed) || parsed < 0.5) {
          toast.error("Berat Tidak Valid", "Berat aktual timbangan minimal 0,5 kg.");
          setB2bActionId(null);
          return;
        }
        payload.actual_weight_kg = parsed;
      }

      const res = await fetch(`${API_URL}/api/b2b/requests/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${t}`,
        },
        body: JSON.stringify(payload),
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        toast.success("Status B2B Diperbarui", d.message || "Status penjemputan berhasil disimpan.");
        fetchB2bRequests();
      } else {
        toast.error("Gagal Memperbarui Status", d.message || "Periksa kembali data timbangan.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setB2bActionId(null);
    }
  };

  const handleDownloadTreasuryExcel = () => {
    if (b2bRequests.length === 0) {
      toast.info("Belum Ada Data", "Belum ada transaksi B2B untuk diunduh.");
      return;
    }
    const headers = [
      "No Invoice",
      "Mitra Pembeli B2B",
      "Perusahaan",
      "Kategori Sampah",
      "Target Berat (Kg)",
      "Berat Aktual (Kg)",
      "Harga per Kg (IDR)",
      "Nilai Kontrak (IDR)",
      "Estimasi Alokasi 35% (IDR)",
      "Status",
      "Tanggal Pengajuan",
      "Disetujui Oleh",
    ];
    const rows = b2bRequests.map((r) => {
      const price = r.price_per_kg_idr || 4500;
      const effWeight = r.actual_weight_kg ?? r.target_weight_kg;
      const total = r.total_price_idr || Math.round(effWeight * price);
      const kasRw = Math.round(total * 0.35);
      return [
        r.invoice_number || r.id,
        `"${(r.buyer_name || "").replace(/"/g, '""')}"`,
        `"${(r.company_name || "-").replace(/"/g, '""')}"`,
        `"${(r.category_name || "").replace(/"/g, '""')}"`,
        r.target_weight_kg,
        r.actual_weight_kg ?? "",
        price,
        total,
        kasRw,
        r.status,
        new Date(r.created_at).toLocaleDateString("id-ID"),
        `"${r.approved_by || "-"}"`,
      ].join(",");
    });
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const rwCode = LOCK_ACTIVE_RW || user?.role !== "SUPER_ADMIN" ? `RW${ACTIVE_RW}` : "SemuaRW";
    const rwDisplay = LOCK_ACTIVE_RW || user?.role !== "SUPER_ADMIN" ? `RW ${ACTIVE_RW}` : "Semua RW";
    a.download = `Ringkasan_B2B_${rwCode}_EcoHub_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Ringkasan B2B Diunduh", `Rekap transaksi B2B ${rwDisplay} berhasil diunduh.`);
  };

  const handlePrintTreasuryPDF = () => {
    const win = window.open("", "_blank");
    if (!win) return;
    const rwDisplay = LOCK_ACTIVE_RW || user?.role !== "SUPER_ADMIN" ? `RW ${ACTIVE_RW}` : "SELURUH RW";
    const picName = LOCK_ACTIVE_RW || user?.role !== "SUPER_ADMIN" ? getRwStation(ACTIVE_RW).pic_name : (user?.name || "Super Admin Pusat");
    const activeStatuses = ["APPROVED", "PICKED_UP", "COMPLETED"];
    const approved = b2bRequests.filter((r) => activeStatuses.includes(r.status));
    const totalRev = approved.reduce(
      (sum, r) => sum + (r.total_price_idr || (r.actual_weight_kg ?? r.target_weight_kg) * 4500),
      0
    );
    const totalKg = approved.reduce((sum, r) => sum + Number(r.actual_weight_kg ?? r.target_weight_kg ?? 0), 0);

    const statusTextMap: Record<string, string> = {
      PENDING: "MENUNGGU",
      APPROVED: "DISETUJUI",
      PICKED_UP: "DIJEMPUT",
      COMPLETED: "SELESAI",
      REJECTED: "DITOLAK",
      CANCELLED: "DIBATALKAN",
    };

    const rowsHtml = b2bRequests
      .map((r, i) => {
        const price = r.price_per_kg_idr || 4500;
        const effWeight = r.actual_weight_kg ?? r.target_weight_kg;
        const total = r.total_price_idr || Math.round(effWeight * price);
        return `
          <tr>
            <td>${i + 1}</td>
            <td style="font-family:monospace;font-weight:bold;">${r.invoice_number || r.id}</td>
            <td>${r.buyer_name}</td>
            <td>${r.category_name}</td>
            <td>${effWeight} kg</td>
            <td>Rp ${price.toLocaleString("id-ID")}</td>
            <td style="font-weight:bold;">Rp ${total.toLocaleString("id-ID")}</td>
            <td>${statusTextMap[r.status] || r.status}</td>
          </tr>
        `;
      })
      .join("");

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Ringkasan_B2B_${rwDisplay.replace(/\s+/g, "")}_EcoHub</title>
          <style>
            @page { size: A4 landscape; margin: 18mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; }
            h1 { color: #059669; margin: 0 0 4px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 12px; }
            th { background: #059669; color: #fff; padding: 10px; text-align: left; }
            td { padding: 10px; border-bottom: 1px solid #cbd5e1; }
            .summary { display: flex; gap: 20px; margin-top: 16px; }
            .box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 18px; background: #f8fafc; }
          </style>
        </head>
        <body onload="window.print();">
          <h1>RINGKASAN B2B BANK SAMPAH ${rwDisplay} · ECO HUB</h1>
          <div style="font-size:12px;color:#64748b;">Tercatat di Database EcoHub · Dicetak pada: ${new Date().toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })} · Penanggung Jawab: ${picName}</div>

          <div class="summary">
            <div class="box">
              <div style="font-size:11px;color:#64748b;">Nilai Penjualan B2B Tercatat</div>
              <div style="font-size:20px;font-weight:900;color:#059669;">Rp ${totalRev.toLocaleString("id-ID")}</div>
            </div>
            <div class="box">
              <div style="font-size:11px;color:#64748b;">Estimasi Alokasi Operasional (35%)</div>
              <div style="font-size:20px;font-weight:900;color:#0284c7;">Rp ${Math.round(totalRev * 0.35).toLocaleString("id-ID")}</div>
            </div>
            <div class="box">
              <div style="font-size:11px;color:#64748b;">Total Tonase Terjual ke Industri</div>
              <div style="font-size:20px;font-weight:900;">${Math.round(totalKg * 10) / 10} kg</div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>No. Invoice</th>
                <th>Mitra Industri B2B</th>
                <th>Kategori Sampah</th>
                <th>Tonase</th>
                <th>Harga/Kg</th>
                <th>Total (IDR)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    win.document.close();
  };

  // Initial Auth & Load Categories
  useEffect(() => {
    const t = localStorage.getItem("token");
    const userStr = localStorage.getItem("user");
    if (!t) {
      router.push("/login");
      return;
    }

    const rawUser = userStr ? JSON.parse(userStr) : null;
    if (!rawUser || (rawUser.role !== "ADMIN_RW" && rawUser.role !== "SUPER_ADMIN")) {
      router.push("/dashboard");
      return;
    }
    const normalizedUser = LOCK_ACTIVE_RW
      ? { ...rawUser, rw: ACTIVE_RW }
      : { ...rawUser, rw: rawUser.rw || ACTIVE_RW };
    if (LOCK_ACTIVE_RW && rawUser.rw !== ACTIVE_RW) {
      localStorage.setItem("user", JSON.stringify(normalizedUser));
    }
    setUser(normalizedUser);
    setToken(t);

    fetch(`${API_URL}/api/waste-categories`)
      .then(safeFetchJson)
      .then((d) => {
        if (d.success) setCategories(d.data);
      })
      .catch(console.error);
  }, [router]);

  // ==========================================
  // TAB 1: INPUT SAMPAH LOGIC
  // ==========================================
  const handleInputSearch = async () => {
    if (!inputSearchQuery.trim() || inputSearchQuery.trim().length < 2) return;
    setInputSearching(true);
    setInputSearchResults([]);
    try {
      const res = await fetch(
        `${API_URL}/api/users/search?q=${encodeURIComponent(inputSearchQuery)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await safeFetchJson(res);
      if (data.success) setInputSearchResults(data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setInputSearching(false);
    }
  };

  const handleScan = async (result: any) => {
    if (!result || !result[0]) return;
    const qrCodeId = result[0].rawValue;
    setShowScanner(false);
    setScanError("");
    setInputSearching(true);
    try {
      const res = await fetch(`${API_URL}/api/users/by-qr/${qrCodeId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await safeFetchJson(res);
      if (data.success) {
        setSelectedUser(data.data);
        setInputSearchQuery(data.data.name);
      } else {
        setScanError("QR Code tidak dikenali atau tidak valid.");
      }
    } catch (err) {
      setScanError("Terjadi kesalahan saat memindai.");
    } finally {
      setInputSearching(false);
    }
  };

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const previewPoints =
    selectedCategory && parseFloat(weightKg) > 0
      ? Math.round(parseFloat(weightKg) * selectedCategory.point_per_kg)
      : null;

  const handleInputSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !categoryId || !weightKg) return;

    setSubmitting(true);
    setResult(null);

    try {
      const res = await fetch(`${API_URL}/api/transactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          citizen_id: selectedUser.id,
          waste_category_id: categoryId,
          weight_kg: parseFloat(weightKg),
          notes: notes || undefined,
        }),
      });

      const data = await safeFetchJson(res);
      setResult({ success: data.success, message: data.message || "" });

      if (data.success) {
        setSelectedUser((u) =>
          u ? { ...u, eco_points: u.eco_points + (previewPoints ?? 0) } : u
        );
        setCategoryId("");
        setWeightKg("");
        setNotes("");
        // Clear recent transactions to enforce refetch
        setTransactions([]);
      }
    } catch (err) {
      setResult({ success: false, message: "Terjadi kesalahan koneksi" });
    } finally {
      setSubmitting(false);
    }
  };

  // ==========================================
  // TAB 2: DAFTAR WARGA LOGIC
  // ==========================================
  const fetchWarga = useCallback(async (page = 1, search = wargaSearch, genderFilter = wargaGenderFilter) => {
    if (!token) return;
    setWargaLoading(true);
    try {
      const genderParam = genderFilter !== "ALL" ? `&gender=${genderFilter}` : "";
      const res = await fetch(
        `${API_URL}/api/users/citizens?page=${page}&q=${encodeURIComponent(search)}${genderParam}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const d = await safeFetchJson(res);
      if (d.success) {
        setWargaList(d.data.citizens);
        setWargaTotal(d.data.pagination?.total ?? d.data.citizens.length);
        setWargaTotalPages(d.data.pagination.totalPages);
        if (d.data.summary) {
          setWargaSummary(d.data.summary);
        }
        setWargaPage(page);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setWargaLoading(false);
    }
  }, [token, wargaSearch, wargaGenderFilter]);

  const openCitizenDetail = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/users/citizens/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await safeFetchJson(res);
      if (d.success) setSelectedCitizenDetail(d.data);
    } catch (err) {
      console.error(err);
    }
  };

  const openCreateCitizenModal = () => {
    setEditingCitizenId(null);
    setCitizenForm({
      name: "",
      email: "",
      password: "",
      gender: "",
      age: "",
      eco_points: "0",
      rw: ACTIVE_RW,
      is_verified: true,
    });
    setCitizenModalMode("create");
  };

  const openEditCitizenModal = (c: CitizenUser) => {
    setEditingCitizenId(c.id);
    setCitizenForm({
      name: c.name || "",
      email: c.email || "",
      password: "",
      gender: c.gender === "L" || c.gender === "P" ? c.gender : "",
      age: typeof c.age === "number" ? String(c.age) : "",
      eco_points: String(c.eco_points ?? 0),
      rw: c.rw || ACTIVE_RW,
      is_verified: c.is_verified ?? true,
    });
    setCitizenModalMode("edit");
  };

  const handleSaveCitizen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !citizenModalMode) return;
    setSavingCitizen(true);
    try {
      const isCreate = citizenModalMode === "create";
      const url = isCreate
        ? `${API_URL}/api/users/citizens`
        : `${API_URL}/api/users/citizens/${encodeURIComponent(editingCitizenId || "")}`;
      const payload: Record<string, unknown> = {
        name: citizenForm.name.trim(),
        email: citizenForm.email.trim(),
        gender: citizenForm.gender || null,
        age: citizenForm.age.trim() === "" ? null : Number(citizenForm.age),
        eco_points: citizenForm.eco_points === "" ? 0 : Number(citizenForm.eco_points),
        rw: LOCK_ACTIVE_RW ? ACTIVE_RW : citizenForm.rw,
        is_verified: citizenForm.is_verified,
      };
      if (isCreate || citizenForm.password.trim()) {
        payload.password = citizenForm.password;
      }

      const res = await fetch(url, {
        method: isCreate ? "POST" : "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        toast.success(
          isCreate ? "Warga Ditambahkan" : "Data Warga Diperbarui",
          d.message || "Perubahan akun warga berhasil disimpan."
        );
        const targetEditedId = editingCitizenId;
        setCitizenModalMode(null);
        setEditingCitizenId(null);
        await fetchWarga(isCreate ? 1 : wargaPage);
        if (!isCreate && targetEditedId && selectedCitizenDetail?.id === targetEditedId) {
          await openCitizenDetail(targetEditedId);
        }
      } else {
        toast.error("Gagal Menyimpan Akun Warga", d.message || "Periksa kembali data yang dimasukkan.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setSavingCitizen(false);
    }
  };

  const handleDeleteCitizen = async () => {
    if (!token || !deletingCitizen) return;
    setDeletingCitizenLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/users/citizens/${encodeURIComponent(deletingCitizen.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        toast.success("Akun Warga Dihapus", d.message || "Akun warga berhasil dihapus.");
        if (selectedCitizenDetail?.id === deletingCitizen.id) {
          setSelectedCitizenDetail(null);
        }
        setDeletingCitizen(null);
        await fetchWarga(wargaPage);
      } else {
        toast.error("Gagal Menghapus Akun", d.message || "Terjadi kesalahan.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setDeletingCitizenLoading(false);
    }
  };

  // ==========================================
  // TAB 3: RIWAYAT TRANSAKSI LOGIC
  // ==========================================
  const fetchTransactions = useCallback(
    async (
      page = 1,
      overrides?: {
        q?: string;
        date?: string;
        month?: string;
        status?: "ALL" | "PENDING" | "VALIDATED";
      }
    ) => {
      if (!token) return;
      setTxLoading(true);
      try {
        const qVal = overrides?.q !== undefined ? overrides.q : txSearch;
        const dateVal = overrides?.date !== undefined ? overrides.date : txDate;
        const monthVal = overrides?.month !== undefined ? overrides.month : txMonth;
        const statusVal = overrides?.status !== undefined ? overrides.status : txStatusFilter;

        const params = new URLSearchParams({ page: String(page) });
        if (qVal.trim()) params.set("q", qVal.trim());
        if (dateVal) params.set("date", dateVal);
        if (!dateVal && monthVal) params.set("month", monthVal);
        if (statusVal !== "ALL") params.set("status", statusVal);

        const res = await fetch(`${API_URL}/api/transactions?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const d = await safeFetchJson(res);
        if (d.success) {
          setTransactions(d.data.transactions);
          setTxTotalPages(d.data.pagination?.totalPages || 1);
          setTxSummary(
            d.data.summary || {
              total_transactions: d.data.pagination?.total || d.data.transactions.length,
              total_weight_kg: 0,
              total_points: 0,
            }
          );
          setTxPage(page);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setTxLoading(false);
      }
    },
    [token, txSearch, txDate, txMonth, txStatusFilter]
  );

  const fetchMarketplaceOrders = useCallback(async (page = 1) => {
    if (!token) return;
    setMarketplaceOrdersLoading(true);
    setMarketplaceOrdersError("");
    try {
      const res = await fetch(`${API_URL}/api/orders/admin?page=${page}&limit=20`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeFetchJson(res);
      if (!res.ok || !data.success) {
        setMarketplaceOrdersError(data.message || "Daftar pesanan marketplace tidak dapat dimuat.");
        return;
      }
      setMarketplaceOrders(data.data.orders || []);
      setMarketplaceOrderPage(data.data.pagination?.page || page);
      setMarketplaceOrderTotalPages(data.data.pagination?.totalPages || 1);
    } catch (err) {
      console.error(err);
      setMarketplaceOrdersError("Gagal menghubungi server untuk memuat pesanan.");
    } finally {
      setMarketplaceOrdersLoading(false);
    }
  }, [token]);

  const updateMarketplaceOrderStatus = async (order: MarketplaceAdminOrder) => {
    const nextStatus = NEXT_MARKETPLACE_ORDER_STATUS[order.status];
    if (!token || !nextStatus) return;

    setUpdatingMarketplaceOrder(order.id);
    try {
      const res = await fetch(`${API_URL}/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await safeFetchJson(res);
      if (!res.ok || !data.success) {
        toast.error("Status Tidak Berubah", data.message || "Pesanan tidak dapat diperbarui.");
        return;
      }

      setMarketplaceOrders((current) =>
        current.map((item) =>
          item.checkout_reference && item.checkout_reference === order.checkout_reference
            ? { ...item, status: nextStatus }
            : item.id === order.id
              ? { ...item, status: nextStatus }
              : item
        )
      );
      toast.success("Status Pesanan Diperbarui", `Pesanan kini berstatus ${MARKETPLACE_ORDER_STATUS_LABEL[nextStatus]}.`);
    } catch (err) {
      console.error(err);
      toast.error("Gangguan Koneksi", "Gagal memperbarui status pesanan.");
    } finally {
      setUpdatingMarketplaceOrder(null);
    }
  };

  const validateTransaction = async (id: string) => {
    if (!token) return;
    setTxValidating(id);
    try {
      const res = await fetch(`${API_URL}/api/transactions/${id}/validate`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await safeFetchJson(res);
      if (d.success) {
        setTransactions((txs) =>
          txs.map((tx) => (tx.id === id ? { ...tx, status: "VALIDATED" } : tx))
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTxValidating(null);
    }
  };

  const fetchAnalytics = useCallback(async () => {
    if (!token || !user) return;
    setAnalyticsLoading(true);
    setAnalyticsError("");
    setAnalytics(null);
    try {
      const params = new URLSearchParams({ period: overviewPeriod });
      if (LOCK_ACTIVE_RW) {
        params.set("rw", ACTIVE_RW);
      } else if (user?.role === "ADMIN_RW" && user?.rw) {
        params.set("rw", user.rw);
      }
      const res = await fetch(`${API_URL}/api/analytics/community?${params.toString()}`);
      const d = await safeFetchJson(res);
      if (!res.ok || !d.success) {
        setAnalyticsError(d.message || "Analitik gagal dimuat.");
        return;
      }
      setAnalytics(d.data);
    } catch (err) {
      console.error(err);
      setAnalyticsError("Koneksi ke server gagal. Coba muat ulang analitik.");
    } finally {
      setAnalyticsLoading(false);
    }
  }, [token, user, overviewPeriod]);

  const exportOverviewCsv = () => {
    if (!analytics) {
      toast.info("Data Belum Tersedia", "Muat analitik sebelum mengunduh ringkasan.");
      return;
    }

    const csvValue = (value: string | number | null | undefined) => {
      let text = String(value ?? "");
      if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const rows: (string | number | null | undefined)[][] = [
      ["Ringkasan Admin Eco Hub"],
      ["Periode", analytics.period?.label || overviewPeriod],
      ["RW", analytics.rw || "Semua RW"],
      ["Berat tervalidasi (kg)", analytics.total_weight_kg],
      ["Setoran tervalidasi", analytics.total_transactions],
      ["Eco-Points dibagikan", analytics.total_points],
      ["Rata-rata poin per kg", analytics.average_points_per_kg],
      ["Warga berpartisipasi", analytics.participating_citizens],
      ["Warga terdaftar", analytics.total_citizens],
      ["Saldo Eco-Points warga", analytics.outstanding_citizen_points],
      ["CO2 dicegah (estimasi kg)", analytics.impact_equivalents?.carbon_saved_kg],
      ["Plastik terhindar (estimasi kg)", analytics.impact_equivalents?.plastic_saved_kg],
      [],
      ["Kategori", "Berat tervalidasi (kg)", "Setoran tervalidasi", "Eco-Points"],
      ...analytics.category_breakdown.map((category) => [
        category.category_name,
        category.weight_kg,
        category.transaction_count,
        category.points_awarded,
      ]),
    ];
    const content = "\uFEFF" + rows.map((row) => row.map(csvValue).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    const rwCode = analytics.rw ? `RW${analytics.rw}` : "SemuaRW";
    link.href = url;
    link.download = `Ringkasan_EcoHub_${rwCode}_${overviewPeriod}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Ringkasan Diunduh", "File CSV berisi data analitik aktual.");
  };

  // Sync ?tab= query param & custom admin tab event without useSearchParams
  useEffect(() => {
    if (typeof window === "undefined") return;
    const validTabs = ["overview", "input", "warga", "riwayat", "b2b", "produk", "orders", "laporan"] as const;
    const syncTab = () => {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t && (validTabs as readonly string[]).includes(t)) {
        setActiveTab(t as (typeof validTabs)[number]);
      }
    };
    const onTabEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: string; refresh?: boolean }>).detail;
      const t = detail?.tab;
      if (t && (validTabs as readonly string[]).includes(t)) {
        setActiveTab(t as (typeof validTabs)[number]);
        if (t === "orders" && detail?.refresh) {
          setMarketplaceOrderPage(1);
          setOrdersRefreshKey((prev) => prev + 1);
        }
      }
    };
    syncTab();
    window.addEventListener("popstate", syncTab);
    window.addEventListener("ecohub-admin-tab-change", onTabEvent);
    return () => {
      window.removeEventListener("popstate", syncTab);
      window.removeEventListener("ecohub-admin-tab-change", onTabEvent);
    };
  }, []);

  // Handle lazy loading tabs
  useEffect(() => {
    if (activeTab === "overview" && user) fetchAnalytics();
    if (activeTab === "warga") fetchWarga(1);
    if (activeTab === "riwayat") fetchTransactions(1);
    if (activeTab === "b2b") fetchB2bRequests();
    if (activeTab === "orders") fetchMarketplaceOrders(marketplaceOrderPage);
  }, [activeTab, user, fetchWarga, fetchTransactions, fetchB2bRequests, fetchAnalytics, fetchMarketplaceOrders, marketplaceOrderPage, ordersRefreshKey]);

  const isSuperAdminView = !LOCK_ACTIVE_RW && user?.role === "SUPER_ADMIN";
  const adminStation = getRwStation(ACTIVE_RW);
  const adminDisplayName = (user?.name || `Admin RW ${ACTIVE_RW}`).replace(
    /RW\s*05/gi,
    `RW ${ACTIVE_RW}`
  );

  const activeAdminTitleMap: Record<typeof activeTab, string> = {
    overview: "Ringkasan Operasional RW",
    input: "Input Setoran Sampah",
    warga: "Daftar Warga",
    riwayat: "Riwayat Transaksi Setoran",
    orders: "Konfirmasi Pesanan Pasar Eco",
    produk: "Kelola Produk Pasar Eco",
    b2b: "Pesanan Mitra B2B",
    laporan: "Laporan & Kas RW",
  };

  const adminSidebarSections = [
    {
      title: "Operasional RW",
      items: [
        {
          id: "overview",
          label: "Ringkasan",
          icon: Activity,
          active: activeTab === "overview",
          onClick: () => setActiveTab("overview"),
        },
        {
          id: "input",
          label: "Input Setoran",
          icon: Recycle,
          active: activeTab === "input",
          onClick: () => setActiveTab("input"),
        },
        {
          id: "warga",
          label: "Daftar Warga",
          icon: User,
          active: activeTab === "warga",
          onClick: () => setActiveTab("warga"),
        },
        {
          id: "riwayat",
          label: "Riwayat Transaksi",
          icon: History,
          active: activeTab === "riwayat",
          onClick: () => setActiveTab("riwayat"),
        },
      ],
    },
    {
      title: "Niaga & Keuangan",
      items: [
        {
          id: "orders",
          label: "Pesanan Pasar Eco",
          icon: ShoppingBag,
          active: activeTab === "orders",
          onClick: () => setActiveTab("orders"),
        },
        {
          id: "produk",
          label: "Kelola Produk",
          icon: Package,
          active: activeTab === "produk",
          onClick: () => setActiveTab("produk"),
        },
        {
          id: "b2b",
          label: "Pesanan B2B",
          icon: Building2,
          active: activeTab === "b2b",
          onClick: () => setActiveTab("b2b"),
        },
        {
          id: "laporan",
          label: "Laporan & Kas RW",
          icon: FileText,
          active: activeTab === "laporan",
          onClick: () => setActiveTab("laporan"),
        },
      ],
    },
    {
      title: "Tautan Cepat",
      items: [
        {
          id: "portal-b2b",
          label: "Portal B2B",
          icon: Building2,
          href: "/b2b",
        },
      ],
    },
  ];

  const handleAdminLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("ecohub-auth-changed"));
    router.push("/login");
  };

  return (
    <div ref={containerRef}>
      <RoleSidebarLayout
        brandSubtitle={isSuperAdminView ? "Super Admin Pusat" : `Pos RW ${ACTIVE_RW} Utama`}
        roleBadge={isSuperAdminView ? "Super Admin" : `Admin RW ${ACTIVE_RW}`}
        accentTone="emerald"
        activeTitle={activeAdminTitleMap[activeTab]}
        activeSubtitle={
          isSuperAdminView
            ? "Manajemen Lintas RW Eco Hub"
            : `${adminStation.name} · ${adminStation.areaLabel}`
        }
        sections={adminSidebarSections}
        userName={adminDisplayName}
        userEmail={user?.email}
        onLogout={handleAdminLogout}
      >

        {/* ========================================== */}
        {/* TAB 0: OVERVIEW / DASHBOARD ANALYTICS */}
        {/* ========================================== */}
        {activeTab === "overview" && (
          <div className="space-y-6 min-w-0 animate-in fade-in duration-300" aria-busy={analyticsLoading}>
            {/* Top Scope + Full-Width Period Selector & Actions (No Duplicate Heading, No Clipping) */}
            <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
              <p className="text-xs sm:text-sm text-muted-foreground">
                {analytics
                  ? `Cakupan ${analytics.rw ? `RW ${analytics.rw}` : "semua RW"} · `
                  : ""}
                Metrik menggunakan transaksi tervalidasi. Grafik tren selalu menampilkan 6 bulan aktual terakhir.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap rounded-xl border border-border bg-muted p-1 gap-1" role="group" aria-label="Periode ringkasan">
                  {OVERVIEW_PERIODS.map((period) => (
                    <button
                      key={period.key}
                      type="button"
                      aria-pressed={overviewPeriod === period.key}
                      onClick={() => setOverviewPeriod(period.key)}
                      className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        overviewPeriod === period.key
                          ? "bg-card text-primary shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {period.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={fetchAnalytics} disabled={analyticsLoading} className="gap-2 rounded-xl font-bold">
                    {analyticsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Muat Ulang
                  </Button>
                  <Button variant="outline" size="sm" onClick={exportOverviewCsv} disabled={!analytics} className="gap-2 rounded-xl font-bold">
                    <Download className="h-4 w-4" />
                    Ekspor CSV
                  </Button>
                </div>
              </div>
            </div>

            {analyticsError && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200" role="alert">
                <span>{analyticsError}</span>
                <Button variant="outline" size="sm" onClick={fetchAnalytics} disabled={analyticsLoading}>
                  Coba Lagi
                </Button>
              </div>
            )}

            {/* 1. Priority Action Queue First (Matches Sidebar Terminology) */}
            <section className="rounded-2xl border border-border bg-card p-5 shadow-sm min-w-0">
              <div className="flex items-center gap-2 mb-4">
                <ClipboardList className="h-5 w-5 text-primary" />
                <div>
                  <h3 className="font-heading font-bold text-foreground">Antrean Tugas Admin</h3>
                  <p className="text-xs text-muted-foreground">Tugas yang perlu segera diproses atau dipantau pengurus pos.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {[
                  {
                    label: "Setoran menunggu validasi",
                    count: analytics?.operations?.pending_dropoffs,
                    cta: "Buka riwayat transaksi",
                    tab: "riwayat" as const,
                    urgentTone: "border-amber-500/50 bg-amber-500/5",
                    countTone: "text-amber-600 dark:text-amber-400",
                  },
                  {
                    label: "Pesanan Pasar Eco",
                    count: analytics?.operations?.pending_marketplace_orders,
                    cta: "Kelola pesanan",
                    tab: "orders" as const,
                    urgentTone: "border-rose-500/50 bg-rose-500/5",
                    countTone: "text-rose-600 dark:text-rose-400",
                  },
                  {
                    label: "Produk stok rendah (≤5)",
                    count: analytics?.operations?.low_stock_products,
                    cta: "Periksa produk",
                    tab: "produk" as const,
                    urgentTone: "border-amber-500/50 bg-amber-500/5",
                    countTone: "text-amber-600 dark:text-amber-400",
                    icon: AlertTriangle,
                  },
                  {
                    label: "Pesanan B2B",
                    count: analytics?.operations?.pending_b2b_requests,
                    cta: "Buka Pesanan B2B",
                    tab: "b2b" as const,
                    urgentTone: "border-sky-500/50 bg-sky-500/5",
                    countTone: "text-sky-600 dark:text-sky-400",
                  },
                ].map((task) => {
                  const hasAction = typeof task.count === "number" && task.count > 0;
                  const WarnIcon = task.icon;
                  return (
                    <div
                      key={task.label}
                      className={`rounded-xl border p-4 min-w-0 transition-colors ${
                        hasAction ? task.urgentTone : "border-border bg-background/50"
                      }`}
                    >
                      <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                        {WarnIcon && <WarnIcon className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                        {task.label}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <p className={`text-2xl font-black ${hasAction ? task.countTone : "text-foreground"}`}>
                          {typeof task.count === "number" ? task.count : "—"}
                        </p>
                        {hasAction && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                            Perlu Tindakan
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab(task.tab)}
                        className="mt-3 text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        {task.cta} →
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 2. 6 Operational & Treasury KPI Cards (No Duplicate CO2) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <div className="admin-card min-w-0 bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Sampah Tervalidasi</span>
                  <Recycle className="h-5 w-5 shrink-0 text-emerald-500" />
                </div>
                <p className="mt-3 text-3xl font-heading font-black text-foreground">
                  {formatIdDecimal(analytics?.total_weight_kg)} <span className="text-base font-normal text-muted-foreground">kg</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{analytics ? `${analytics.total_transactions} setoran` : "Menunggu data"}</p>
              </div>

              <div className="admin-card min-w-0 bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Poin Dibagikan</span>
                  <Award className="h-5 w-5 shrink-0 text-amber-500" />
                </div>
                <p className="mt-3 text-3xl font-heading font-black text-foreground">
                  {analytics ? analytics.total_points.toLocaleString("id-ID") : "—"} <span className="text-base font-normal text-muted-foreground">poin</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {analytics
                    ? `${formatIdDecimal(analytics.average_points_per_kg)} poin/kg · nilai ${analytics.point_value_idr != null ? `Rp${analytics.point_value_idr.toLocaleString("id-ID")}/poin` : "belum tersedia"}`
                    : "Menunggu data"}
                </p>
              </div>

              <div className="admin-card min-w-0 bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Warga Berpartisipasi</span>
                  <User className="h-5 w-5 shrink-0 text-blue-500" />
                </div>
                <p className="mt-3 text-3xl font-heading font-black text-foreground">
                  {analytics?.participating_citizens ?? "—"} <span className="text-base font-normal text-muted-foreground">orang</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Dari {analytics ? analytics.total_citizens : "—"} warga terdaftar keseluruhan
                </p>
              </div>

              <div className="admin-card min-w-0 bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Pesanan Pasar Eco Selesai</span>
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-500" />
                </div>
                <p className="mt-3 text-3xl font-heading font-black text-foreground">
                  {analytics?.operations?.completed_orders ?? "—"} <span className="text-base font-normal text-muted-foreground">pesanan</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">Pesanan barang dan voucher telah diselesaikan</p>
              </div>

              <div className="admin-card min-w-0 bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Saldo Poin Warga Beredar</span>
                  <Coins className="h-5 w-5 shrink-0 text-violet-500" />
                </div>
                <p className="mt-3 text-3xl font-heading font-black text-foreground">
                  {analytics?.outstanding_citizen_points?.toLocaleString("id-ID") ?? "—"} <span className="text-base font-normal text-muted-foreground">poin</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">Kewajiban poin aktif milik seluruh warga RW {ACTIVE_RW}</p>
              </div>

              <div className="admin-card min-w-0 bg-card text-card-foreground p-5 rounded-2xl border border-dashed border-amber-500/50 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Kas Operasional RW</span>
                    <Wallet className="h-5 w-5 shrink-0 text-amber-500" />
                  </div>
                  <p className="mt-2.5 text-xl font-heading font-black text-foreground">Rekap Kas &amp; B2B</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pantau omzet B2B, kas masuk Pasar Eco, dan ekspor PDF/CSV di menu Laporan &amp; Kas RW.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("laporan")}
                  className="mt-3 text-left text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  Buka Laporan &amp; Kas RW →
                </button>
              </div>
            </div>

            {/* 3. Monthly Trend + Per-Material Environmental Impact (Single Occurrence, Comma Decimals) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 min-w-0">
              <div className="min-w-0 lg:col-span-2">
                <EcoAreaChart data={analytics?.monthly_trend} />
              </div>

              <div className="admin-card min-w-0 lg:col-span-1 rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between">
                <div>
                  <h3 className="font-heading font-bold text-base mb-1 flex items-center gap-2">
                    <Leaf className="h-5 w-5 text-emerald-500" /> Dampak Lingkungan
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Dihitung sesuai jenis material yang disetor pada periode terpilih.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="min-w-0 p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                      <p className="text-xs text-muted-foreground font-semibold mb-1">CO₂ dicegah</p>
                      <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                        {formatIdDecimal(analytics?.impact_equivalents?.carbon_saved_kg)} kg
                      </p>
                    </div>
                    <div className="min-w-0 p-3 bg-blue-500/10 rounded-xl border border-blue-500/20">
                      <p className="text-xs text-muted-foreground font-semibold mb-1">Plastik terhindar</p>
                      <p className="text-lg font-black text-blue-600 dark:text-blue-400">
                        {formatIdDecimal(analytics?.impact_equivalents?.plastic_saved_kg)} kg
                      </p>
                    </div>
                    <div className="min-w-0 p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">
                      <p className="text-xs text-muted-foreground font-semibold mb-1">Pohon (estimasi)</p>
                      <p className="text-lg font-black text-amber-600 dark:text-amber-400">
                        {formatIdDecimal(analytics?.impact_equivalents?.trees_saved)}
                      </p>
                    </div>
                    <div className="min-w-0 p-3 bg-purple-500/10 rounded-xl border border-purple-500/20">
                      <p className="text-xs text-muted-foreground font-semibold mb-1">Potensi biofuel</p>
                      <p className="text-lg font-black text-purple-600 dark:text-purple-400">
                        {formatIdDecimal(analytics?.impact_equivalents?.biofuel_liters)} L
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Single Unified Category Composition Donut & Legend */}
            <div className="min-w-0">
              <EcoDonutChart categories={analytics?.category_breakdown} />
            </div>

          </div>
        )}

        {/* ========================================== */}
        {/* TAB 1 CONTENT: INPUT SAMPAH */}
        {/* ========================================== */}
        {activeTab === "input" && (
          <div className="admin-card max-w-4xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
              Pemindai AI sementara dinonaktifkan. Pilih kategori dan masukkan berat hasil timbangan petugas secara manual.
            </p>

            {/* Step 1: Cari User */}
            <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-sm p-6">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-black">
                  1
                </div>
                <h2 className="font-heading font-bold text-foreground">Cari Warga</h2>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Masukkan nama, email, atau QR ID warga yang ingin menyetorkan sampah.
              </p>

              <div className="flex gap-2">
                <Input
                  placeholder="Cari nama / email / QR ID..."
                  value={inputSearchQuery}
                  onChange={(e) => setInputSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleInputSearch()}
                  className="flex-1"
                />
                <Button onClick={handleInputSearch} disabled={inputSearching} className="gap-2 font-bold">
                  {inputSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Cari
                </Button>
                <Button onClick={() => setShowScanner(true)} variant="outline" className="gap-2 text-primary border-primary hover:bg-primary/10 font-bold">
                  <Camera className="h-4 w-4" />
                  Scan
                </Button>
              </div>

              {scanError && (
                <p className="text-sm text-red-500 font-medium mt-2">{scanError}</p>
              )}

              {showScanner && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                  <div className="bg-card text-card-foreground w-full max-w-md rounded-2xl overflow-hidden shadow-2xl relative border border-border animate-in zoom-in-95 duration-200">
                    <div className="p-4 bg-muted border-b border-border flex justify-between items-center rounded-t-2xl">
                      <h3 className="font-bold text-foreground flex items-center gap-2"><QrCode className="h-4 w-4 text-primary" /> Scan QR Warga</h3>
                      <button onClick={() => setShowScanner(false)} className="text-muted-foreground hover:text-foreground">
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="p-0 bg-black aspect-square">
                      <Scanner onScan={handleScan} />
                    </div>
                    <div className="p-4 text-center bg-card rounded-b-2xl">
                      <p className="text-sm text-muted-foreground">Arahkan kamera ke QR Code warga.</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Search Results */}
              {inputSearchResults.length > 0 && !selectedUser && (
                <div className="mt-3 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {inputSearchResults.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        setSelectedUser(u);
                        setInputSearchResults([]);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-left border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                    >
                      <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                        <User className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-foreground">
                          {u.name} {u.rw && <span className="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary">RW {u.rw}</span>}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                      </div>
                      <span className="text-xs font-bold text-primary">{u.eco_points} pts</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Selected User */}
              {selectedUser && (
                <div className="mt-3 bg-primary/5 border border-primary/20 rounded-xl p-4 flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                    <User className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-foreground">{selectedUser.name}</p>
                    <p className="text-sm text-muted-foreground">{selectedUser.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Saat ini</p>
                    <p className="font-bold text-primary">{selectedUser.eco_points} pts</p>
                  </div>
                  <button
                    onClick={() => setSelectedUser(null)}
                    className="ml-2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Form Transaksi */}
            <div
              className={`bg-card text-card-foreground rounded-2xl border border-border shadow-sm p-6 transition-opacity ${
                !selectedUser ? "opacity-50 pointer-events-none" : ""
              }`}
            >
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-black">
                  2
                </div>
                <h2 className="font-heading font-bold text-foreground">Detail Sampah</h2>
              </div>

              <form onSubmit={handleInputSubmit} className="space-y-4">
                {/* Category */}
                <div className="space-y-2">
                  <Label className="font-semibold flex items-center gap-2">
                    <Recycle className="h-4 w-4 text-primary" />
                    Kategori Sampah
                  </Label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 text-foreground"
                  >
                    <option value="">-- Pilih kategori --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.point_per_kg} pts/kg)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Weight */}
                <div className="space-y-2">
                  <Label className="font-semibold flex items-center gap-2">
                    <Scale className="h-4 w-4 text-primary" />
                    Berat (kg)
                  </Label>
                  <Input
                    type="number"
                    min="0.1"
                    step="0.1"
                    placeholder="Contoh: 2.5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    required
                  />
                </div>

                {/* Notes */}
                <div className="space-y-2">
                  <Label className="font-semibold text-muted-foreground">Catatan (opsional)</Label>
                  <Input
                    placeholder="Misal: kondisi sampah bersih / kering"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                {/* Preview Poin */}
                {previewPoints !== null && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-primary" />
                      <span className="text-sm font-semibold text-foreground">Poin diberikan:</span>
                    </div>
                    <span className="text-2xl font-black text-primary">+{previewPoints}</span>
                  </div>
                )}

                {/* Result message */}
                {result && (
                  <div
                    className={`flex items-center gap-2 p-3 rounded-xl text-sm font-medium ${
                      result.success
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "bg-destructive/10 text-destructive border border-destructive/20"
                    }`}
                  >
                    {result.success ? (
                      <Check className="h-4 w-4 flex-shrink-0" />
                    ) : (
                      <X className="h-4 w-4 flex-shrink-0" />
                    )}
                    {result.message}
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-12 text-base font-bold gap-2"
                  disabled={submitting || !selectedUser}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" /> Catat Transaksi
                    </>
                  )}
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 2 CONTENT: DAFTAR WARGA */}
        {/* ========================================== */}
        {activeTab === "warga" && (
          <div className="admin-card space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Warga Terdaftar
                </p>
                <p className="text-2xl font-black text-foreground mt-1">
                  {wargaSummary.total_registered}{" "}
                  <span className="text-sm font-semibold text-muted-foreground">orang</span>
                </p>
                <p className="text-[11px] text-primary font-semibold mt-1">
                  Pos RW {ACTIVE_RW}
                </p>
              </div>
              <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Laki-laki
                </p>
                <p className="text-2xl font-black text-sky-600 dark:text-sky-400 mt-1">
                  {wargaSummary.male_count}{" "}
                  <span className="text-sm font-semibold text-muted-foreground">orang</span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Warga terdata (L)
                </p>
              </div>
              <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Perempuan
                </p>
                <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                  {wargaSummary.female_count}{" "}
                  <span className="text-sm font-semibold text-muted-foreground">orang</span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Warga terdata (P)
                </p>
              </div>
              <div className="bg-card rounded-2xl border border-border p-4 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Rata-rata Umur
                </p>
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {wargaSummary.average_age !== null ? (
                    <>
                      {wargaSummary.average_age}{" "}
                      <span className="text-sm font-semibold text-muted-foreground">tahun</span>
                    </>
                  ) : (
                    "-"
                  )}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {wargaSummary.unspecified_gender_count > 0
                    ? `${wargaSummary.unspecified_gender_count} warga belum isi profil`
                    : "Seluruh profil terisi"}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex gap-2 flex-1">
                <Input
                  placeholder="Cari nama atau email warga..."
                  value={wargaSearch}
                  onChange={(e) => setWargaSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchWarga(1)}
                  className="max-w-sm"
                />
                <Button onClick={() => fetchWarga(1)} disabled={wargaLoading} variant="secondary" className="font-bold">
                  <Search className="h-4 w-4 mr-2" /> Cari
                </Button>
              </div>
              <Button
                type="button"
                onClick={openCreateCitizenModal}
                className="font-bold gap-2 rounded-xl"
              >
                <UserPlus className="h-4 w-4" /> Tambah Warga
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl bg-muted/70 p-1 border border-border">
                {(
                  [
                    { key: "ALL", label: "Semua" },
                    { key: "L", label: "Laki-laki" },
                    { key: "P", label: "Perempuan" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setWargaGenderFilter(opt.key);
                      fetchWarga(1, wargaSearch, opt.key);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      wargaGenderFilter === opt.key
                        ? "bg-card text-primary shadow-sm border border-border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs font-medium text-muted-foreground">
                Menampilkan <span className="font-bold text-foreground">{wargaList.length}</span> dari{" "}
                <span className="font-bold text-foreground">{wargaTotal}</span> warga
              </p>
            </div>

            {wargaLoading ? (
              <div className="flex justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                <div className="bg-card text-card-foreground rounded-2xl border border-border overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-muted/70 text-muted-foreground text-xs uppercase font-bold tracking-wider border-b border-border">
                        <tr>
                          <th className="px-6 py-4">Warga</th>
                          <th className="px-6 py-4">Jenis Kelamin &amp; Umur</th>
                          <th className="px-6 py-4 text-center">Total Transaksi</th>
                          <th className="px-6 py-4">Terakhir Aktif</th>
                          <th className="px-6 py-4 text-right">Eco Points</th>
                          <th className="px-6 py-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {wargaList.map((w) => (
                          <tr
                            key={w.id}
                            onClick={() => openCitizenDetail(w.id)}
                            className="hover:bg-muted/50 cursor-pointer transition-colors"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex flex-shrink-0 items-center justify-center font-bold">
                                  {w.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="font-semibold text-foreground">{w.name}</p>
                                    {w.rw && (
                                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                                        RW {w.rw}
                                      </span>
                                    )}
                                    <span
                                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                        w.is_verified === false
                                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                      }`}
                                    >
                                      {w.is_verified === false ? "Belum Verifikasi" : "Terverifikasi"}
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted-foreground">{w.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                {w.gender === "L" ? (
                                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                                    Laki-laki
                                  </span>
                                ) : w.gender === "P" ? (
                                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                    Perempuan
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">-</span>
                                )}
                                <span className="text-xs font-semibold text-muted-foreground">
                                  {typeof w.age === "number" ? `${w.age} thn` : "Umur -"}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center text-muted-foreground font-medium">
                              {w._count?.transactions_as_citizen || 0}
                            </td>
                            <td className="px-6 py-4 text-muted-foreground">
                              {w.last_transaction
                                ? new Date(w.last_transaction).toLocaleDateString("id-ID", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : "-"}
                            </td>
                            <td className="px-6 py-4 font-bold text-primary text-right">
                              {w.eco_points}
                            </td>
                            <td
                              className="px-6 py-4 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditCitizenModal(w)}
                                  className="h-8 px-2.5 rounded-lg text-xs font-bold gap-1"
                                  aria-label={`Edit ${w.name}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" /> Edit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setDeletingCitizen(w)}
                                  className="h-8 px-2.5 rounded-lg text-xs font-bold gap-1 text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                                  aria-label={`Hapus ${w.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {wargaList.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                              Tidak ada warga ditemukan.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {wargaTotalPages > 1 && (
                  <div className="flex justify-center items-center gap-2 mt-6">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => fetchWarga(wargaPage - 1)}
                      disabled={wargaPage === 1}
                      className="rounded-full"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground font-medium">
                      Halaman {wargaPage} dari {wargaTotalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => fetchWarga(wargaPage + 1)}
                      disabled={wargaPage === wargaTotalPages}
                      className="rounded-full"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </>
            )}

            {/* Slide-out Warga Detail */}
            {selectedCitizenDetail && (
              <>
                <div className="fixed inset-y-0 right-0 z-50 w-full md:w-[420px] bg-card text-card-foreground shadow-2xl border-l border-border overflow-y-auto transform transition-transform duration-300 translate-x-0">
                  <div className="sticky top-0 bg-card p-6 border-b border-border flex items-center justify-between z-10">
                    <h3 className="font-heading font-bold text-lg">Detail Warga</h3>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setSelectedCitizenDetail(null)}
                      className="rounded-full hover:bg-muted"
                    >
                      <X className="h-5 w-5" />
                    </Button>
                  </div>

                  <div className="p-6">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center font-black text-2xl">
                        {selectedCitizenDetail.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="font-bold text-xl text-foreground">
                          {selectedCitizenDetail.name}
                        </h4>
                        <p className="text-muted-foreground text-sm">
                          {selectedCitizenDetail.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mb-6">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditCitizenModal(selectedCitizenDetail)}
                        className="flex-1 rounded-xl font-bold text-xs gap-1.5"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit Akun
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDeletingCitizen(selectedCitizenDetail)}
                        className="flex-1 rounded-xl font-bold text-xs gap-1.5 text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus Akun
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <div className="bg-muted/40 p-3 rounded-xl border border-border">
                        <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-bold">
                          Jenis Kelamin
                        </p>
                        <p className="font-bold text-sm text-foreground mt-0.5">
                          {selectedCitizenDetail.gender === "L"
                            ? "Laki-laki"
                            : selectedCitizenDetail.gender === "P"
                              ? "Perempuan"
                              : "Belum diisi"}
                        </p>
                      </div>
                      <div className="bg-muted/40 p-3 rounded-xl border border-border">
                        <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-bold">
                          Umur
                        </p>
                        <p className="font-bold text-sm text-foreground mt-0.5">
                          {typeof selectedCitizenDetail.age === "number"
                            ? `${selectedCitizenDetail.age} tahun`
                            : "Belum diisi"}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-8">
                      <div className="bg-muted/50 p-4 rounded-xl border border-border text-center">
                        <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-bold">
                          Total Poin
                        </p>
                        <p className="font-black text-2xl text-primary">
                          {selectedCitizenDetail.eco_points}
                        </p>
                      </div>
                      <div className="bg-muted/50 p-4 rounded-xl border border-border text-center">
                        <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-bold">
                          Transaksi
                        </p>
                        <p className="font-black text-2xl text-foreground">
                          {selectedCitizenDetail._count?.transactions_as_citizen || 0}
                        </p>
                      </div>
                    </div>

                    <h5 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                      <History className="h-4 w-4" /> 10 Transaksi Terakhir
                    </h5>

                    <div className="space-y-3">
                      {!selectedCitizenDetail.transactions_as_citizen ||
                      selectedCitizenDetail.transactions_as_citizen.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-6 bg-muted/30 rounded-xl border border-border border-dashed">
                          Belum ada transaksi.
                        </p>
                      ) : (
                        selectedCitizenDetail.transactions_as_citizen.map((tx: any) => (
                          <div
                            key={tx.id}
                            className="bg-muted/50 p-4 rounded-xl border border-border"
                          >
                            <div className="flex justify-between items-start mb-2">
                              <span className="font-semibold text-sm text-foreground">
                                {tx.waste_category.name}
                              </span>
                              <StatusBadge status={tx.status} />
                            </div>
                            <div className="flex items-center justify-between text-sm text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Scale className="h-3.5 w-3.5" /> {tx.weight_kg} kg
                              </span>
                              <span className="font-bold text-primary">
                                +{tx.points_awarded} pts
                              </span>
                            </div>
                            <div className="mt-2.5 pt-2.5 border-t border-border text-[11px] text-muted-foreground flex items-center gap-1.5">
                              <Calendar className="h-3 w-3" />{" "}
                              {new Date(tx.created_at).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
                {/* Backdrop */}
                <div
                  className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition-opacity"
                  onClick={() => setSelectedCitizenDetail(null)}
                />
              </>
            )}

            {/* Create / Edit Citizen Modal */}
            {citizenModalMode && (
              <div
                className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => !savingCitizen && setCitizenModalMode(null)}
              >
                <div
                  className="bg-card text-card-foreground border border-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading font-bold text-lg">
                      {citizenModalMode === "create" ? "Tambah Akun Warga" : "Edit Akun Warga"}
                    </h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={savingCitizen}
                      onClick={() => setCitizenModalMode(null)}
                      className="rounded-full"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  <form onSubmit={handleSaveCitizen} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="citizen-name" className="text-xs font-bold">
                        Nama Lengkap
                      </Label>
                      <Input
                        id="citizen-name"
                        required
                        minLength={2}
                        placeholder="Misal: Siti Aminah"
                        value={citizenForm.name}
                        onChange={(e) => setCitizenForm((f) => ({ ...f, name: e.target.value }))}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="citizen-email" className="text-xs font-bold">
                        Alamat Email
                      </Label>
                      <Input
                        id="citizen-email"
                        type="email"
                        required
                        placeholder="nama@email.com"
                        value={citizenForm.email}
                        onChange={(e) => setCitizenForm((f) => ({ ...f, email: e.target.value }))}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="citizen-password" className="text-xs font-bold">
                        {citizenModalMode === "create"
                          ? "Password Akun (min. 6 karakter)"
                          : "Reset Password Baru (kosongkan jika tidak diubah)"}
                      </Label>
                      <Input
                        id="citizen-password"
                        type="password"
                        required={citizenModalMode === "create"}
                        minLength={citizenModalMode === "create" ? 6 : undefined}
                        placeholder={citizenModalMode === "create" ? "Minimal 6 karakter" : "Biarkan kosong jika tetap"}
                        value={citizenForm.password}
                        onChange={(e) => setCitizenForm((f) => ({ ...f, password: e.target.value }))}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="citizen-gender" className="text-xs font-bold">
                          Jenis Kelamin
                        </Label>
                        <select
                          id="citizen-gender"
                          value={citizenForm.gender}
                          onChange={(e) =>
                            setCitizenForm((f) => ({ ...f, gender: e.target.value as "" | "L" | "P" }))
                          }
                          className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
                        >
                          <option value="">Belum ditentukan</option>
                          <option value="L">Laki-laki</option>
                          <option value="P">Perempuan</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="citizen-age" className="text-xs font-bold">
                          Umur (Tahun)
                        </Label>
                        <Input
                          id="citizen-age"
                          type="number"
                          min="1"
                          max="120"
                          step="1"
                          placeholder="Misal: 28"
                          value={citizenForm.age}
                          onChange={(e) => setCitizenForm((f) => ({ ...f, age: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="citizen-points" className="text-xs font-bold">
                          Saldo Eco-Points
                        </Label>
                        <Input
                          id="citizen-points"
                          type="number"
                          min="0"
                          step="1"
                          value={citizenForm.eco_points}
                          onChange={(e) => setCitizenForm((f) => ({ ...f, eco_points: e.target.value }))}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="citizen-rw" className="text-xs font-bold">
                          Wilayah Pos RW
                        </Label>
                        {LOCK_ACTIVE_RW || user?.role !== "SUPER_ADMIN" ? (
                          <div className="h-10 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 flex items-center text-xs font-bold">
                            RW {citizenForm.rw || ACTIVE_RW}
                          </div>
                        ) : (
                          <select
                            id="citizen-rw"
                            value={citizenForm.rw}
                            onChange={(e) => setCitizenForm((f) => ({ ...f, rw: e.target.value }))}
                            className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
                          >
                            {INITIAL_STATIONS.map((st) => (
                              <option key={st.rwCode} value={st.rwCode}>
                                {st.rw} — {st.areaLabel}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={citizenForm.is_verified}
                        onChange={(e) => setCitizenForm((f) => ({ ...f, is_verified: e.target.checked }))}
                        className="h-4 w-4 rounded border-input accent-primary"
                      />
                      <span>Akun Terverifikasi (Langsung aktif tanpa OTP)</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={savingCitizen}
                        onClick={() => setCitizenModalMode(null)}
                        className="rounded-xl font-bold text-xs"
                      >
                        Batal
                      </Button>
                      <Button
                        type="submit"
                        disabled={savingCitizen}
                        className="rounded-xl font-bold text-xs gap-1.5"
                      >
                        {savingCitizen && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {citizenModalMode === "create" ? "Simpan Warga Baru" : "Simpan Perubahan"}
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Delete Citizen Confirmation Modal */}
            {deletingCitizen && (
              <div
                className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => !deletingCitizenLoading && setDeletingCitizen(null)}
              >
                <div
                  className="bg-card text-card-foreground border border-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
                    <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center shrink-0">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-bold text-base text-foreground">
                        Hapus Akun Warga?
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {deletingCitizen.name} ({deletingCitizen.email})
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Tindakan ini akan menghapus akun warga beserta riwayat setoran sampah, pesanan marketplace, alamat, dan partisipasi event terkait secara permanen.
                  </p>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={deletingCitizenLoading}
                      onClick={() => setDeletingCitizen(null)}
                      className="rounded-xl font-bold text-xs"
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={deletingCitizenLoading}
                      onClick={handleDeleteCitizen}
                      className="rounded-xl font-bold text-xs gap-1.5"
                    >
                      {deletingCitizenLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Ya, Hapus Akun
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 3 CONTENT: RIWAYAT TRANSAKSI */}
        {/* ========================================== */}
        {activeTab === "riwayat" && (
          <div className="admin-card space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                <div className="lg:col-span-5 space-y-1.5">
                  <Label htmlFor="tx-search" className="text-xs font-bold">
                    Cari Warga / Kategori Sampah
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="tx-search"
                      placeholder="Cari nama warga, email, atau kategori..."
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && fetchTransactions(1)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => fetchTransactions(1)}
                      disabled={txLoading}
                      className="font-bold shrink-0"
                    >
                      <Search className="h-4 w-4 mr-1.5" /> Cari
                    </Button>
                  </div>
                </div>

                <div className="lg:col-span-3 space-y-1.5">
                  <Label htmlFor="tx-date" className="text-xs font-bold">
                    Filter Tanggal Spesifik
                  </Label>
                  <Input
                    id="tx-date"
                    type="date"
                    value={txDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTxDate(val);
                      if (val) setTxMonth("");
                      fetchTransactions(1, { date: val, month: val ? "" : txMonth });
                    }}
                  />
                </div>

                <div className="lg:col-span-3 space-y-1.5">
                  <Label htmlFor="tx-month" className="text-xs font-bold">
                    Filter per Bulan
                  </Label>
                  <Input
                    id="tx-month"
                    type="month"
                    value={txMonth}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTxMonth(val);
                      if (val) setTxDate("");
                      fetchTransactions(1, { month: val, date: val ? "" : txDate });
                    }}
                  />
                </div>

                <div className="lg:col-span-1 flex">
                  {(txSearch || txDate || txMonth || txStatusFilter !== "ALL") && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setTxSearch("");
                        setTxDate("");
                        setTxMonth("");
                        setTxStatusFilter("ALL");
                        fetchTransactions(1, { q: "", date: "", month: "", status: "ALL" });
                      }}
                      className="w-full rounded-xl text-xs font-bold"
                      title="Atur ulang semua filter"
                    >
                      Atur Ulang
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                <div className="inline-flex items-center gap-1 rounded-xl bg-muted/70 p-1 border border-border">
                  {(
                    [
                      { key: "ALL", label: "Semua Status" },
                      { key: "VALIDATED", label: "Tervalidasi" },
                      { key: "PENDING", label: "Menunggu" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setTxStatusFilter(opt.key);
                        fetchTransactions(1, { status: opt.key });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        txStatusFilter === opt.key
                          ? "bg-card text-primary shadow-sm border border-border"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <p className="text-xs font-medium text-muted-foreground">
                  Menampilkan <span className="font-bold text-foreground">{transactions.length}</span> dari{" "}
                  <span className="font-bold text-foreground">{txSummary.total_transactions}</span> transaksi · Total{" "}
                  <span className="font-bold text-foreground">{txSummary.total_weight_kg} kg</span> ·{" "}
                  <span className="font-bold text-primary">
                    {txSummary.total_points.toLocaleString("id-ID")} poin
                  </span>
                </p>
              </div>
            </div>

            {txLoading ? (
              <div className="flex justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                <div className="bg-card text-card-foreground rounded-2xl border border-border overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-muted/70 text-muted-foreground text-xs uppercase font-bold tracking-wider border-b border-border">
                        <tr>
                          <th className="px-6 py-4">Warga &amp; Status</th>
                          <th className="px-6 py-4">Kategori &amp; Berat</th>
                          <th className="px-6 py-4">Poin</th>
                          <th className="px-6 py-4">Tanggal</th>
                          <th className="px-6 py-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {transactions.map((tx) => (
                          <tr
                            key={tx.id}
                            className="hover:bg-muted/50 transition-colors"
                          >
                            <td className="px-6 py-4">
                              <div className="font-semibold text-foreground mb-1">
                                {tx.citizen.name}
                              </div>
                              <StatusBadge status={tx.status} />
                            </td>
                            <td className="px-6 py-4">
                              <div className="font-medium text-foreground">
                                {tx.waste_category.name}
                              </div>
                              <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                                <Scale className="h-3 w-3" /> {tx.weight_kg} kg
                              </div>
                            </td>
                            <td className="px-6 py-4 font-bold text-primary">
                              +{tx.points_awarded} poin
                            </td>
                            <td className="px-6 py-4 text-muted-foreground text-xs whitespace-nowrap">
                              {new Date(tx.created_at).toLocaleString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="px-6 py-4 text-right">
                              {tx.status === "PENDING" ? (
                                <Button
                                  size="sm"
                                  onClick={() => validateTransaction(tx.id)}
                                  disabled={txValidating === tx.id}
                                  className="rounded-full shadow-sm font-bold"
                                >
                                  {txValidating === tx.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                                  ) : (
                                    <Check className="h-4 w-4 mr-1" />
                                  )}
                                  Validasi
                                </Button>
                              ) : (
                                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 inline-flex items-center gap-1">
                                  <Check className="h-3.5 w-3.5" /> Selesai
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {transactions.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                              Tidak ada riwayat transaksi.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {txTotalPages > 1 && (
                  <div className="flex justify-center items-center gap-2 mt-6">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => fetchTransactions(txPage - 1)}
                      disabled={txPage === 1}
                      className="rounded-full"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground font-medium">
                      Halaman {txPage} dari {txTotalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => fetchTransactions(txPage + 1)}
                      disabled={txPage === txTotalPages}
                      className="rounded-full"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "orders" && (
          <div className="admin-card space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-heading font-bold text-xl text-foreground">Konfirmasi Pesanan Marketplace Warga</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Perbarui status agar pembeli tahu pesanan sedang dikemas, sudah dikemas, atau dikirim.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => fetchMarketplaceOrders(marketplaceOrderPage)}
                disabled={marketplaceOrdersLoading}
                className="rounded-xl"
              >
                {marketplaceOrdersLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <History className="mr-2 h-4 w-4" />}
                Muat ulang
              </Button>
            </div>

            {marketplaceOrdersLoading ? (
              <div className="flex justify-center py-14">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
              </div>
            ) : marketplaceOrdersError ? (
              <div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-center">
                <p className="font-semibold text-red-700 dark:text-red-300">{marketplaceOrdersError}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fetchMarketplaceOrders(marketplaceOrderPage)}
                  className="mt-3 rounded-xl"
                >
                  Coba lagi
                </Button>
              </div>
            ) : marketplaceOrders.length > 0 ? (
              <div className="divide-y divide-border rounded-2xl border border-border bg-card">
                {marketplaceOrders.map((order) => {
                  const nextStatus = NEXT_MARKETPLACE_ORDER_STATUS[order.status];
                  const isUpdating = updatingMarketplaceOrder === order.id;
                  const isSelfPickup = Boolean(
                    order.is_self_pickup || String(order.courier || "").toUpperCase() === "SELF_PICKUP"
                  );
                  return (
                    <article key={order.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${MARKETPLACE_ORDER_STATUS_CLASS[order.status]}`}>
                            {MARKETPLACE_ORDER_STATUS_LABEL[order.status]}
                          </span>
                          {isSelfPickup && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                              <Store className="h-3 w-3" /> Ambil di Pos RW (Gratis)
                            </span>
                          )}
                          {order.checkout_reference && (
                            <span className="rounded bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                              {order.checkout_reference}
                            </span>
                          )}
                        </div>
                        <h3 className="font-heading text-base font-bold text-foreground">
                          {order.product?.name || "Produk tidak tersedia"} · {order.quantity} item
                        </h3>
                        <p className="text-sm text-foreground">
                          Pembeli: <strong>{order.buyer?.name || "Warga"}</strong>
                          {order.buyer?.rw && <span className="text-muted-foreground"> · RW {order.buyer.rw}</span>}
                          {order.buyer?.email && <span className="block text-xs text-muted-foreground">{order.buyer.email}</span>}
                        </p>
                        {isSelfPickup ? (
                          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                            <p className="font-bold flex items-center gap-1.5">
                              <Store className="h-3.5 w-3.5" /> Ambil Sendiri ke Pos Bank Sampah RW
                            </p>
                            <p className="mt-0.5 text-muted-foreground">
                              Warga mengambil pesanan sendiri langsung di Pos RW. Siapkan barang lalu perbarui status agar warga mendapat notifikasi siap diambil.
                            </p>
                          </div>
                        ) : order.shipping_address ? (
                          <div className="rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                            <p className="font-bold text-foreground">
                              Kirim ke: {order.shipping_address.recipient} · {order.shipping_address.phone}
                            </p>
                            <p className="mt-0.5">{order.shipping_address.full_address}</p>
                            {order.courier && <p className="mt-0.5">Kurir: {order.courier}</p>}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">Alamat pengiriman tidak tersedia pada pesanan ini.</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Total produk: <strong className="text-foreground">Rp {order.final_price_idr.toLocaleString("id-ID")}</strong>
                          </span>
                          {order.points_used > 0 && <span>{order.points_used.toLocaleString("id-ID")} Eco-Points digunakan</span>}
                          {order.shipping_cost_idr > 0 && <span>Ongkir: Rp {order.shipping_cost_idr.toLocaleString("id-ID")}</span>}
                          <span>{new Date(order.created_at).toLocaleString("id-ID")}</span>
                        </div>
                      </div>
                      {nextStatus ? (
                        <Button
                          type="button"
                          onClick={() => updateMarketplaceOrderStatus(order)}
                          disabled={Boolean(updatingMarketplaceOrder)}
                          className="shrink-0 rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-700"
                        >
                          {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          {isSelfPickup
                            ? SELF_PICKUP_ORDER_ACTION_LABEL[order.status]
                            : MARKETPLACE_ORDER_ACTION_LABEL[order.status]}
                        </Button>
                      ) : order.status === "PENDING" ? (
                        <span className="shrink-0 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700">
                          Menunggu pembayaran
                        </span>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border py-14 text-center">
                <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                <p className="font-semibold text-foreground">Belum ada pesanan marketplace</p>
                <p className="mt-1 text-sm text-muted-foreground">Pesanan produk warga akan muncul di sini.</p>
              </div>
            )}

            {!marketplaceOrdersLoading && marketplaceOrderTotalPages > 1 && (
              <div className="flex items-center justify-center gap-4">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setMarketplaceOrderPage((page) => Math.max(1, page - 1))}
                  disabled={marketplaceOrderPage === 1}
                  aria-label="Halaman pesanan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm text-muted-foreground">
                  Halaman {marketplaceOrderPage} dari {marketplaceOrderTotalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setMarketplaceOrderPage((page) => Math.min(marketplaceOrderTotalPages, page + 1))}
                  disabled={marketplaceOrderPage === marketplaceOrderTotalPages}
                  aria-label="Halaman pesanan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 4 CONTENT: PESANAN B2B INDUSTRI & KAS RW */}
        {/* ========================================== */}
        {activeTab === "b2b" && (() => {
          const filteredB2b = b2bRequests.filter((r) => {
            if (b2bStatusFilter === "PENDING") return r.status === "PENDING";
            if (b2bStatusFilter === "ACTIVE") return r.status === "APPROVED" || r.status === "PICKED_UP";
            if (b2bStatusFilter === "COMPLETED") return r.status === "COMPLETED";
            if (b2bStatusFilter === "CLOSED") return r.status === "REJECTED" || r.status === "CANCELLED";
            return true;
          });

          const adminStatusBadge = (status: string) => {
            switch (status) {
              case "APPROVED":
                return { label: "Disetujui · Siap Jemput", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" };
              case "PICKED_UP":
                return { label: "Armada Menjemput", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/20" };
              case "COMPLETED":
                return { label: "Selesai & Terkunci", cls: "bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/20" };
              case "REJECTED":
                return { label: "Ditolak Admin RW", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20" };
              case "CANCELLED":
                return { label: "Dibatalkan", cls: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/20" };
              default:
                return { label: "Menunggu Persetujuan", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20" };
            }
          };

          return (
          <div className="admin-card space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5" role="note">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Terhubung ke Database PostgreSQL:</strong> Semua perubahan status, timbangan aktual, stok gudang, dan ringkasan B2B tersimpan permanen.
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card text-card-foreground p-5 rounded-2xl border-2 border-emerald-500/30 shadow-sm">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Nilai Transaksi B2B {!LOCK_ACTIVE_RW && user?.role === "SUPER_ADMIN" ? "Semua RW" : `RW ${ACTIVE_RW}`}
                </span>
                <p className="text-2xl font-heading font-black text-emerald-600 dark:text-emerald-400 mt-2">
                  Rp {typeof b2bTreasury?.kas_rw_balance_idr === "number" ? b2bTreasury.kas_rw_balance_idr.toLocaleString("id-ID") : "—"}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Akumulasi order Disetujui, Dijemput &amp; Selesai
                </p>
              </div>

              <div className="bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Estimasi Alokasi Operasional (35%)
                </span>
                <p className="text-2xl font-heading font-black text-sky-600 dark:text-sky-400 mt-2">
                  Rp {typeof b2bTreasury?.rw_operational_surplus_idr === "number" ? b2bTreasury.rw_operational_surplus_idr.toLocaleString("id-ID") : "—"}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Bagian operasional Bank Sampah RW
                </p>
              </div>

              <div className="bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Tonase Terserap ke B2B
                </span>
                <p className="text-2xl font-heading font-black text-foreground mt-2">
                  {b2bTreasury?.total_sold_kg ?? "—"} kg
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Dari {b2bTreasury?.approved_invoices_count ?? "—"} invoice aktif/selesai
                </p>
              </div>

              <div className="bg-card text-card-foreground p-5 rounded-2xl border border-border shadow-sm">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Sisa Stok Gudang RW
                </span>
                <p className="text-2xl font-heading font-black text-primary mt-2">
                  {b2bSummary?.total_weight_kg ?? "—"} kg
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Siap ditawarkan ke mitra industri B2B
                </p>
              </div>
            </div>

            <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-sm p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-sky-500" />
                    <h2 className="font-heading font-bold text-lg text-foreground">
                      Daftar Permintaan &amp; Penjemputan B2B
                    </h2>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Kelola persetujuan, penolakan, konfirmasi penjemputan armada, dan timbangan final B2B.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadTreasuryExcel}
                    className="text-xs font-bold rounded-xl"
                  >
                    Unduh Excel / CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePrintTreasuryPDF}
                    className="text-xs font-bold rounded-xl"
                  >
                    Cetak Ringkasan (PDF)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchB2bRequests}
                    className="text-xs font-bold rounded-xl"
                  >
                    Refresh
                  </Button>
                </div>
              </div>

              {/* Filter Status Pills */}
              <div className="flex items-center gap-2 flex-wrap">
                {(
                  [
                    { id: "ALL", label: "Semua" },
                    { id: "PENDING", label: "Perlu Persetujuan" },
                    { id: "ACTIVE", label: "Proses Pickup" },
                    { id: "COMPLETED", label: "Selesai" },
                    { id: "CLOSED", label: "Ditolak / Batal" },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setB2bStatusFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      b2bStatusFilter === pill.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {filteredB2b.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground text-sm">
                  Tidak ada pengajuan B2B pada kategori filter ini.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {filteredB2b.map((reqItem) => {
                    const pricePerKg = reqItem.price_per_kg_idr || 4500;
                    const effWeight = reqItem.actual_weight_kg ?? reqItem.target_weight_kg ?? 0;
                    const totalIdr =
                      reqItem.total_price_idr || Math.round(effWeight * pricePerKg);
                    const badge = adminStatusBadge(reqItem.status);
                    const weightInputVal =
                      actualWeightsMap[reqItem.id] ?? String(reqItem.actual_weight_kg ?? reqItem.target_weight_kg ?? "");
                    const isBusy = b2bApproving === reqItem.id || b2bActionId === reqItem.id;

                    return (
                      <div
                        key={reqItem.id}
                        className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-black text-primary bg-primary/10 px-2 py-0.5 rounded">
                              {reqItem.invoice_number || "INV-B2B-2026"}
                            </span>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                              RW {reqItem.rw || user?.rw || ACTIVE_RW}
                            </span>
                            <span className="font-bold text-sm text-foreground">
                              {reqItem.company_name ? `${reqItem.buyer_name}` : reqItem.buyer_name}
                            </span>
                            <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Kategori:{" "}
                            <strong className="text-foreground">{reqItem.category_name}</strong>{" "}
                            · Berat:{" "}
                            <strong className="text-primary">{effWeight} kg</strong>
                            {typeof reqItem.actual_weight_kg === "number" &&
                              reqItem.actual_weight_kg !== reqItem.target_weight_kg && (
                                <span className="ml-1 text-[11px]">(Target: {reqItem.target_weight_kg} kg)</span>
                              )}{" "}
                            · Nilai Kontrak:{" "}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              Rp {totalIdr.toLocaleString("id-ID")}
                            </strong>
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                            {reqItem.vehicle_type && (
                              <span className="inline-flex items-center gap-1">
                                <Truck className="w-3 h-3" /> {reqItem.vehicle_type}
                              </span>
                            )}
                            {reqItem.pickup_schedule && (
                              <span className="inline-flex items-center gap-1">
                                <CalendarClock className="w-3 h-3" /> {reqItem.pickup_schedule}
                              </span>
                            )}
                            {reqItem.contact_phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3" /> {reqItem.contact_phone}
                              </span>
                            )}
                            <span>
                              Diajukan:{" "}
                              {new Date(reqItem.created_at).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          {reqItem.notes && (
                            <p className="text-xs text-foreground italic">Catatan: {reqItem.notes}</p>
                          )}
                          {reqItem.rejection_reason && (
                            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                              Alasan Penolakan/Pembatalan: {reqItem.rejection_reason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
                          {reqItem.status === "PENDING" && (
                            rejectingB2bId === reqItem.id ? (
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                <Input
                                  placeholder="Alasan penolakan (opsional)"
                                  value={rejectB2bReason}
                                  onChange={(e) => setRejectB2bReason(e.target.value)}
                                  className="h-8 text-xs w-full sm:w-56"
                                />
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    disabled={isBusy}
                                    onClick={() => handleRejectB2b(reqItem.id)}
                                    className="text-xs font-bold rounded-xl h-8"
                                  >
                                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Konfirmasi Tolak"}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setRejectingB2bId(null);
                                      setRejectB2bReason("");
                                    }}
                                    className="text-xs h-8 rounded-xl"
                                  >
                                    Batal
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 flex-wrap">
                                <Button
                                  size="sm"
                                  onClick={() => handleApproveB2b(reqItem.id)}
                                  disabled={isBusy}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 text-xs rounded-xl"
                                >
                                  {b2bApproving === reqItem.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                  Setujui &amp; Potong Stok
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectingB2bId(reqItem.id);
                                    setRejectB2bReason("");
                                  }}
                                  className="text-xs font-bold text-rose-600 border-rose-500/30 hover:bg-rose-500/10 rounded-xl gap-1"
                                >
                                  <XCircle className="h-3.5 w-3.5" /> Tolak
                                </Button>
                              </div>
                            )
                          )}

                          {(reqItem.status === "APPROVED" || reqItem.status === "PICKED_UP") && (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-wrap">
                              {reqItem.status === "APPROVED" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateB2bStatusAdmin(reqItem.id, "PICKED_UP")}
                                  className="text-xs font-bold rounded-xl gap-1.5 border-sky-500/30 text-sky-600 dark:text-sky-400"
                                >
                                  <Truck className="h-3.5 w-3.5" /> Tandai Dijemput
                                </Button>
                              )}

                              <div className="flex items-center gap-1.5">
                                <Input
                                  type="number"
                                  min="0.5"
                                  step="0.5"
                                  placeholder="Berat aktual (kg)"
                                  value={weightInputVal}
                                  onChange={(e) =>
                                    setActualWeightsMap((prev) => ({
                                      ...prev,
                                      [reqItem.id]: e.target.value,
                                    }))
                                  }
                                  className="h-8 w-24 text-xs"
                                  aria-label="Berat aktual timbangan kg"
                                />
                                <Button
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateB2bStatusAdmin(reqItem.id, "COMPLETED", weightInputVal)}
                                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl gap-1 h-8"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Selesaikan
                                </Button>
                              </div>

                              {reqItem.status === "APPROVED" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusy}
                                  onClick={() => handleCancelB2bAdmin(reqItem.id)}
                                  className="text-xs font-bold text-rose-600 hover:bg-rose-500/10 rounded-xl h-8"
                                >
                                  Batalkan
                                </Button>
                              )}
                            </div>
                          )}

                          {(reqItem.status === "COMPLETED" ||
                            reqItem.status === "REJECTED" ||
                            reqItem.status === "CANCELLED") && (
                            <span className={`text-xs font-bold px-3 py-1.5 rounded-xl text-center ${badge.cls}`}>
                              {badge.label} · Rp {totalIdr.toLocaleString("id-ID")}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          );
        })()}
        {/* ========================================== */}
        {/* TAB 5 CONTENT: KELOLA PRODUK */}
        {/* ========================================== */}
        {activeTab === "produk" && (
          <ProductTab token={token || ""} />
        )}
        {/* ========================================== */}
        {/* TAB 6 CONTENT: LAPORAN & REKAP KEUANGAN RW */}
        {/* ========================================== */}
        {activeTab === "laporan" && (
          <LaporanTab token={token} rw={user?.rw} />
        )}
      </RoleSidebarLayout>
    </div>
  );
}
