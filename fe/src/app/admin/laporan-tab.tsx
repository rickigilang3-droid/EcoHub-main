"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  FileText,
  Download,
  Printer,
  RefreshCw,
  Loader2,
  Building2,
  ShoppingBag,
  Coins,
  Wallet,
  Search,
  TrendingUp,
  Recycle,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeFetchJson } from "@/lib/api";
import { useToast } from "@/components/ui/toast-provider";
import { ACTIVE_RW } from "@/lib/rw-stations";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type ReportPeriod = "this_month" | "six_months" | "all_time";
type LedgerFilter = "ALL" | "B2B_SALE" | "MARKETPLACE";

const REPORT_PERIODS: { key: ReportPeriod; label: string }[] = [
  { key: "this_month", label: "Bulan Ini" },
  { key: "six_months", label: "6 Bulan" },
  { key: "all_time", label: "Semua Waktu" },
];

interface FinancialReportData {
  rw: string | null;
  station: {
    rw: string;
    code: string;
    station_name: string;
    area: string;
    address: string;
    pic_name: string;
  };
  period: { key: ReportPeriod; label: string; start_at: string | null };
  generated_at: string;
  total_citizens: number;
  b2b: {
    realized_revenue_idr: number;
    completed_revenue_idr: number;
    pending_revenue_idr: number;
    realized_weight_kg: number;
    counts: {
      total: number;
      pending: number;
      active: number;
      completed: number;
      cancelled_or_rejected: number;
    };
  };
  marketplace: {
    cash_revenue_idr: number;
    shipping_revenue_idr: number;
    points_redeemed: number;
    points_redeemed_idr: number;
    counts: {
      total_valid: number;
      voucher_orders: number;
      product_orders: number;
      completed: number;
      active: number;
      pending: number;
      cancelled: number;
    };
  };
  dropoffs: {
    total_weight_kg: number;
    total_transactions: number;
    points_issued: number;
    points_issued_idr: number;
    category_breakdown: {
      category_name: string;
      weight_kg: number;
      points_awarded: number;
      transaction_count: number;
    }[];
  };
  treasury: {
    total_cash_in_idr: number;
    outstanding_points: number;
    outstanding_points_liability_idr: number;
    operational_margin_idr: number;
    point_value_idr: number;
  };
  monthly_cashflow: {
    key: string;
    month: string;
    year: number;
    b2b_revenue_idr: number;
    marketplace_cash_idr: number;
    points_redeemed_idr: number;
    dropoff_weight_kg: number;
    dropoff_points: number;
  }[];
  ledger: {
    id: string;
    created_at: string;
    type: "B2B_SALE" | "MARKETPLACE_ORDER" | "VOUCHER_REDEEM";
    direction: "IN" | "REDEEM";
    ref: string;
    party_name: string;
    description: string;
    cash_idr: number;
    points: number;
    status: string;
  }[];
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRupiah(value: number): string {
  return `Rp ${Math.round(Number(value) || 0).toLocaleString("id-ID")}`;
}

function formatDateTime(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getLedgerTypeMeta(type: FinancialReportData["ledger"][number]["type"]) {
  if (type === "B2B_SALE") {
    return {
      label: "Penjualan B2B",
      badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
    };
  }
  if (type === "VOUCHER_REDEEM") {
    return {
      label: "Tukar Voucher",
      badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    };
  }
  return {
    label: "Pasar Eco",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  };
}

function getLedgerStatusMeta(status: string) {
  switch (status) {
    case "PAID":
      return {
        label: "Dibayar",
        badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
      };
    case "PACKING":
      return {
        label: "Sedang Dikemas",
        badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
      };
    case "PACKAGED":
      return {
        label: "Siap Diambil / Dikirim",
        badgeClass: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20",
      };
    case "SHIPPED":
      return {
        label: "Sedang Dikirim",
        badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
      };
    case "COMPLETED":
      return {
        label: "Selesai",
        badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
      };
    case "APPROVED":
      return {
        label: "Disetujui",
        badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
      };
    case "PICKED_UP":
      return {
        label: "Sudah Dijemput",
        badgeClass: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20",
      };
    case "PENDING":
      return {
        label: "Menunggu",
        badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
      };
    case "CANCELLED":
      return {
        label: "Dibatalkan",
        badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
      };
    case "REJECTED":
      return {
        label: "Ditolak",
        badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
      };
    default:
      return {
        label: status,
        badgeClass: "bg-muted text-foreground border-border",
      };
  }
}

export default function LaporanTab({
  token,
  rw,
}: {
  token: string | null;
  rw?: string | null;
}) {
  const { toast } = useToast();
  const [period, setPeriod] = useState<ReportPeriod>("this_month");
  const [report, setReport] = useState<FinancialReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("ALL");
  const [ledgerSearch, setLedgerSearch] = useState("");

  const fetchReport = useCallback(async () => {
    const authToken = token || (typeof window !== "undefined" ? localStorage.getItem("token") : null);
    if (!authToken) return;

    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ period });
      if (rw) params.set("rw", rw);
      const res = await fetch(`${API_URL}/api/analytics/admin-report?${params.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await safeFetchJson(res);
      if (res.ok && json?.success && json.data) {
        setReport(json.data as FinancialReportData);
      } else {
        setError(json?.message || "Gagal memuat laporan keuangan RW.");
      }
    } catch (err) {
      console.error("Admin report fetch error:", err);
      setError("Koneksi ke server terputus saat memuat laporan keuangan.");
    } finally {
      setLoading(false);
    }
  }, [token, rw, period]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const filteredLedger = useMemo(() => {
    const items = report?.ledger || [];
    const query = ledgerSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (ledgerFilter === "B2B_SALE" && item.type !== "B2B_SALE") return false;
      if (ledgerFilter === "MARKETPLACE" && item.type === "B2B_SALE") return false;
      if (!query) return true;
      return (
        item.ref.toLowerCase().includes(query) ||
        item.party_name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query)
      );
    });
  }, [report, ledgerFilter, ledgerSearch]);

  const maxMonthlyCash = useMemo(() => {
    if (!report?.monthly_cashflow?.length) return 1;
    const peak = Math.max(
      ...report.monthly_cashflow.map(
        (m) => m.b2b_revenue_idr + m.marketplace_cash_idr + m.points_redeemed_idr
      ),
      1
    );
    return peak;
  }, [report]);

  const handleExportCsv = () => {
    if (!report) {
      toast.info("Data Belum Tersedia", "Muat laporan terlebih dahulu sebelum mengunduh CSV.");
      return;
    }

    const csvValue = (value: string | number | null | undefined) => {
      let text = String(value ?? "");
      if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows: (string | number | null | undefined)[][] = [
      ["Laporan & Rekap Keuangan Eco Hub"],
      ["Pos Bank Sampah", report.station.station_name],
      ["Kode RW", report.station.code],
      ["Penanggung Jawab", report.station.pic_name],
      ["Periode", report.period.label],
      ["Dicetak Pada", new Date(report.generated_at).toLocaleString("id-ID")],
      [],
      ["RINGKASAN KEUANGAN"],
      ["Omzet B2B Terealisasi (Rp)", report.b2b.realized_revenue_idr],
      ["Omzet B2B Selesai/Terkunci (Rp)", report.b2b.completed_revenue_idr],
      ["Potensi Order B2B Pending (Rp)", report.b2b.pending_revenue_idr],
      ["Berat Material B2B Terjual (kg)", report.b2b.realized_weight_kg],
      ["Kas Tunai Pasar Eco (Rp)", report.marketplace.cash_revenue_idr],
      ["Total Kas Masuk RW (Rp)", report.treasury.total_cash_in_idr],
      ["Poin Warga Ditukar (poin)", report.marketplace.points_redeemed],
      ["Nilai Penukaran Poin (Rp)", report.marketplace.points_redeemed_idr],
      ["Total Setoran Sampah Warga (kg)", report.dropoffs.total_weight_kg],
      ["Eco-Points Diterbitkan ke Warga (poin)", report.dropoffs.points_issued],
      ["Nilai Poin Diterbitkan (Rp)", report.dropoffs.points_issued_idr],
      ["Surplus Operasional B2B vs Poin Terbit (Rp)", report.treasury.operational_margin_idr],
      ["Kewajiban Saldo Poin Warga Beredar (poin)", report.treasury.outstanding_points],
      ["Estimasi Nilai Kewajiban Poin (Rp)", report.treasury.outstanding_points_liability_idr],
      [],
      ["ARUS KAS & TONASE 6 BULAN TERAKHIR"],
      ["Bulan", "Tahun", "Omzet B2B (Rp)", "Kas Pasar Eco (Rp)", "Nilai Tukar Poin (Rp)", "Setoran Sampah (kg)"],
      ...report.monthly_cashflow.map((m) => [
        m.month,
        m.year,
        m.b2b_revenue_idr,
        m.marketplace_cash_idr,
        m.points_redeemed_idr,
        m.dropoff_weight_kg,
      ]),
      [],
      ["REKAP MATERIAL SETORAN WARGA"],
      ["Kategori Sampah", "Berat (kg)", "Jumlah Setoran", "Eco-Points Dibagikan"],
      ...report.dropoffs.category_breakdown.map((c) => [
        c.category_name,
        c.weight_kg,
        c.transaction_count,
        c.points_awarded,
      ]),
      [],
      ["BUKU KAS & RINCIAN TRANSAKSI"],
      ["Tanggal", "Referensi", "Jenis", "Pihak", "Keterangan", "Kas Masuk (Rp)", "Poin Ditukar", "Status"],
      ...filteredLedger.map((entry) => [
        formatDateTime(entry.created_at),
        entry.ref,
        getLedgerTypeMeta(entry.type).label,
        entry.party_name,
        entry.description,
        entry.cash_idr,
        entry.points,
        getLedgerStatusMeta(entry.status).label,
      ]),
    ];

    const content = "\uFEFF" + rows.map((row) => row.map(csvValue).join(",")).join("\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Laporan_Keuangan_RW${report.station.rw || ACTIVE_RW}_${period}_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV Berhasil Diunduh", "Rekap keuangan RW siap dibuka di Excel/Spreadsheet.");
  };

  const handlePrintPdf = () => {
    if (!report) {
      toast.info("Data Belum Tersedia", "Muat laporan terlebih dahulu sebelum mencetak PDF.");
      return;
    }

    const win = window.open("", "_blank", "width=960,height=780");
    if (!win) {
      toast.error("Pop-up Diblokir", "Izinkan pop-up browser untuk mencetak laporan PDF.");
      return;
    }

    const printedDate = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const monthlyRowsHtml = report.monthly_cashflow
      .map(
        (m) => `
        <tr>
          <td>${escapeHtml(m.month)} ${escapeHtml(m.year)}</td>
          <td class="num">${escapeHtml(formatRupiah(m.b2b_revenue_idr))}</td>
          <td class="num">${escapeHtml(formatRupiah(m.marketplace_cash_idr))}</td>
          <td class="num">${escapeHtml(formatRupiah(m.points_redeemed_idr))}</td>
          <td class="num">${escapeHtml(m.dropoff_weight_kg)} kg</td>
        </tr>`
      )
      .join("");

    const categoryRowsHtml =
      report.dropoffs.category_breakdown.length > 0
        ? report.dropoffs.category_breakdown
            .map(
              (c) => `
            <tr>
              <td>${escapeHtml(c.category_name)}</td>
              <td class="num">${escapeHtml(c.weight_kg)} kg</td>
              <td class="num">${escapeHtml(c.transaction_count)}×</td>
              <td class="num">${escapeHtml(c.points_awarded.toLocaleString("id-ID"))} pts</td>
            </tr>`
            )
            .join("")
        : `<tr><td colspan="4" class="muted">Belum ada setoran sampah tervalidasi pada periode ini.</td></tr>`;

    const ledgerSlice = filteredLedger.slice(0, 40);
    const ledgerRowsHtml =
      ledgerSlice.length > 0
        ? ledgerSlice
            .map(
              (entry) => `
            <tr>
              <td>${escapeHtml(formatDateTime(entry.created_at))}</td>
              <td><code>${escapeHtml(entry.ref)}</code></td>
              <td>${escapeHtml(getLedgerTypeMeta(entry.type).label)}</td>
              <td>${escapeHtml(entry.party_name)} — ${escapeHtml(entry.description)}</td>
              <td class="num">${entry.cash_idr > 0 ? escapeHtml(formatRupiah(entry.cash_idr)) : "-"}</td>
              <td class="num">${entry.points > 0 ? `${escapeHtml(entry.points.toLocaleString("id-ID"))} poin` : "-"}</td>
            </tr>`
            )
            .join("")
        : `<tr><td colspan="6" class="muted">Belum ada transaksi keuangan pada periode ini.</td></tr>`;

    const marginLabel =
      report.treasury.operational_margin_idr >= 0
        ? `Surplus ${formatRupiah(report.treasury.operational_margin_idr)}`
        : `Defisit ${formatRupiah(Math.abs(report.treasury.operational_margin_idr))}`;

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan Keuangan ${escapeHtml(report.station.code)} - Eco Hub</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 20px;
      font-size: 11px;
      line-height: 1.45;
    }
    .header {
      border-bottom: 2px solid #059669;
      padding-bottom: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .brand { font-size: 18px; font-weight: 800; color: #059669; margin: 0 0 4px; }
    .sub { color: #475569; margin: 0; font-size: 10.5px; }
    .meta { text-align: right; font-size: 10.5px; color: #334155; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 4px; }
    .kpi-sub { font-size: 9.5px; color: #475569; margin-top: 2px; }
    h2 {
      font-size: 12px;
      font-weight: 800;
      margin: 16px 0 8px;
      color: #0f172a;
      border-left: 3px solid #059669;
      padding-left: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    th, td {
      border: 1px solid #e2e8f0;
      padding: 6px 8px;
      text-align: left;
    }
    th {
      background: #f1f5f9;
      font-size: 10px;
      font-weight: 700;
      color: #334155;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .muted { text-align: center; color: #64748b; padding: 12px; }
    code { font-family: monospace; font-size: 10px; }
    .sign-wrap {
      margin-top: 24px;
      display: flex;
      justify-content: flex-end;
    }
    .sign-box {
      width: 220px;
      text-align: center;
      font-size: 10.5px;
    }
    .sign-line {
      margin-top: 52px;
      border-top: 1px solid #334155;
      padding-top: 4px;
      font-weight: 700;
    }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="brand">ECO HUB · LAPORAN KEUANGAN ${escapeHtml(report.station.code)}</p>
      <p class="sub"><strong>${escapeHtml(report.station.station_name)}</strong></p>
      <p class="sub">${escapeHtml(report.station.address)}</p>
    </div>
    <div class="meta">
      <div><strong>Periode:</strong> ${escapeHtml(report.period.label)}</div>
      <div><strong>Tanggal Cetak:</strong> ${escapeHtml(printedDate)}</div>
      <div><strong>Warga Terdaftar:</strong> ${escapeHtml(report.total_citizens)} akun</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Omzet B2B Terealisasi</div>
      <div class="kpi-val">${escapeHtml(formatRupiah(report.b2b.realized_revenue_idr))}</div>
      <div class="kpi-sub">${escapeHtml(report.b2b.realized_weight_kg)} kg terjual</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Kas Marketplace</div>
      <div class="kpi-val">${escapeHtml(formatRupiah(report.marketplace.cash_revenue_idr))}</div>
      <div class="kpi-sub">${escapeHtml(report.marketplace.counts.total_valid)} order valid</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Poin Warga Ditukar</div>
      <div class="kpi-val">${escapeHtml(report.marketplace.points_redeemed.toLocaleString("id-ID"))} pts</div>
      <div class="kpi-sub">Setara ${escapeHtml(formatRupiah(report.marketplace.points_redeemed_idr))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Kewajiban Poin & Margin</div>
      <div class="kpi-val">${escapeHtml(formatRupiah(report.treasury.outstanding_points_liability_idr))}</div>
      <div class="kpi-sub">${escapeHtml(marginLabel)}</div>
    </div>
  </div>

  <h2>Arus Kas &amp; Tonase 6 Bulan Terakhir</h2>
  <table>
    <thead>
      <tr>
        <th>Bulan</th>
        <th class="num">Omzet B2B</th>
        <th class="num">Kas Marketplace</th>
        <th class="num">Nilai Tukar Poin</th>
        <th class="num">Setoran Sampah</th>
      </tr>
    </thead>
    <tbody>${monthlyRowsHtml}</tbody>
  </table>

  <h2>Rekap Material Setoran Warga (${escapeHtml(report.period.label)})</h2>
  <table>
    <thead>
      <tr>
        <th>Kategori Sampah</th>
        <th class="num">Berat Tervalidasi</th>
        <th class="num">Jumlah Setoran</th>
        <th class="num">Eco-Points Dibagikan</th>
      </tr>
    </thead>
    <tbody>${categoryRowsHtml}</tbody>
  </table>

  <h2>Buku Kas &amp; Rincian Transaksi${filteredLedger.length > 40 ? " (40 Terbaru)" : ""}</h2>
  <table>
    <thead>
      <tr>
        <th>Tanggal</th>
        <th>Referensi</th>
        <th>Jenis</th>
        <th>Keterangan</th>
        <th class="num">Kas Masuk</th>
        <th class="num">Poin</th>
      </tr>
    </thead>
    <tbody>${ledgerRowsHtml}</tbody>
  </table>

  <div class="sign-wrap">
    <div class="sign-box">
      <div>Mengetahui, Penanggung Jawab ${escapeHtml(report.station.code)}</div>
      <div class="sign-line">${escapeHtml(report.station.pic_name)}</div>
    </div>
  </div>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 250);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300" aria-busy={loading}>
      {/* Header & Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-2">
            <FileText className="h-3.5 w-3.5" />
            <span>Buku Kas &amp; Laporan Pengurus {report?.station.code || `RW ${ACTIVE_RW}`}</span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-black text-foreground">
            Laporan &amp; Rekap Keuangan RW
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Rekapitulasi omzet penjualan B2B, kas masuk Marketplace, nilai penukaran Eco-Points warga, serta kewajiban saldo poin beredar.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div
            className="inline-flex max-w-full overflow-x-auto rounded-xl border border-border bg-muted p-1"
            role="group"
            aria-label="Periode laporan keuangan"
          >
            {REPORT_PERIODS.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={period === item.key}
                onClick={() => setPeriod(item.key)}
                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  period === item.key
                    ? "bg-card text-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchReport}
              disabled={loading}
              className="gap-1.5 rounded-xl font-bold"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Muat Ulang
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={!report || loading}
              className="gap-1.5 rounded-xl font-bold"
            >
              <Download className="h-4 w-4" />
              Ekspor CSV
            </Button>
            <Button
              size="sm"
              onClick={handlePrintPdf}
              disabled={!report || loading}
              className="gap-1.5 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Printer className="h-4 w-4" />
              Cetak PDF
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !report ? (
        <div className="bg-card border border-border rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm font-medium">Menghitung rekap keuangan RW...</p>
        </div>
      ) : report ? (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Omzet Penjualan B2B
                </span>
                <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  <Building2 className="h-4 w-4" />
                </div>
              </div>
              <div className="text-2xl font-heading font-black text-foreground tabular-nums">
                {formatRupiah(report.b2b.realized_revenue_idr)}
              </div>
              <p className="text-xs text-muted-foreground">
                {report.b2b.realized_weight_kg} kg terjual · {report.b2b.counts.completed} selesai,{" "}
                {report.b2b.counts.active} berjalan
                {report.b2b.pending_revenue_idr > 0
                  ? ` · Menunggu ${formatRupiah(report.b2b.pending_revenue_idr)}`
                  : ""}
              </p>
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Kas Tunai Pasar Eco
                </span>
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <ShoppingBag className="h-4 w-4" />
                </div>
              </div>
              <div className="text-2xl font-heading font-black text-foreground tabular-nums">
                {formatRupiah(report.marketplace.cash_revenue_idr)}
              </div>
              <p className="text-xs text-muted-foreground">
                {report.marketplace.counts.total_valid} pesanan sah ({report.marketplace.counts.product_orders} barang,{" "}
                {report.marketplace.counts.voucher_orders} voucher) · Ongkir{" "}
                {formatRupiah(report.marketplace.shipping_revenue_idr)}
              </p>
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Penukaran Poin Warga
                </span>
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Coins className="h-4 w-4" />
                </div>
              </div>
              <div className="text-2xl font-heading font-black text-foreground tabular-nums">
                {report.marketplace.points_redeemed.toLocaleString("id-ID")} poin
              </div>
              <p className="text-xs text-muted-foreground">
                Setara {formatRupiah(report.marketplace.points_redeemed_idr)} · Terbit{" "}
                {report.dropoffs.points_issued.toLocaleString("id-ID")} poin dari setoran
              </p>
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Saldo Poin Beredar &amp; Surplus
                </span>
                <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <div className="text-2xl font-heading font-black text-foreground tabular-nums">
                {formatRupiah(report.treasury.outstanding_points_liability_idr)}
              </div>
              <p className="text-xs text-muted-foreground">
                {report.treasury.outstanding_points.toLocaleString("id-ID")} poin beredar ·{" "}
                <span
                  className={
                    report.treasury.operational_margin_idr >= 0
                      ? "font-bold text-emerald-600 dark:text-emerald-400"
                      : "font-bold text-amber-600 dark:text-amber-400"
                  }
                >
                  {report.treasury.operational_margin_idr >= 0 ? "Surplus " : "Selisih -"}
                  {formatRupiah(Math.abs(report.treasury.operational_margin_idr))}
                </span>
              </p>
            </div>
          </div>

          {/* Total Cash In Banner */}
          <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Total Kas Masuk Periode {report.period.label} ({report.station.code})
              </p>
              <p className="text-2xl sm:text-3xl font-heading font-black tabular-nums">
                {formatRupiah(report.treasury.total_cash_in_idr)}
              </p>
              <p className="text-xs text-emerald-50/90">
                Gabungan penjualan B2B terealisasi ({formatRupiah(report.b2b.realized_revenue_idr)}) dan pembayaran tunai Pasar Eco ({formatRupiah(report.marketplace.cash_revenue_idr)}).
              </p>
            </div>
            <div className="bg-white/15 backdrop-blur-xs rounded-xl px-4 py-3 text-xs space-y-1 shrink-0">
              <div className="font-bold">Nilai Konversi Aktif</div>
              <div>1 Eco-Point = {formatRupiah(report.treasury.point_value_idr)}</div>
              <div>{report.dropoffs.total_transactions} setoran · {report.dropoffs.total_weight_kg} kg</div>
            </div>
          </div>

          {/* 6-Month Cashflow & Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    Arus Kas &amp; Tonase 6 Bulan Terakhir
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Perbandingan omzet B2B, kas Pasar Eco, dan nilai penukaran poin tiap bulan.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {report.monthly_cashflow.map((m) => {
                  const totalMonthActivity =
                    m.b2b_revenue_idr + m.marketplace_cash_idr + m.points_redeemed_idr;
                  const pct = Math.min(100, Math.round((totalMonthActivity / maxMonthlyCash) * 100));
                  return (
                    <div
                      key={m.key}
                      className="rounded-xl border border-border/70 bg-muted/30 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-foreground">
                          {m.month} {m.year}
                        </span>
                        <div className="flex flex-wrap items-center gap-3 text-muted-foreground tabular-nums">
                          <span>B2B: <strong className="text-sky-600 dark:text-sky-400">{formatRupiah(m.b2b_revenue_idr)}</strong></span>
                          <span>Belanja: <strong className="text-emerald-600 dark:text-emerald-400">{formatRupiah(m.marketplace_cash_idr)}</strong></span>
                          <span>Poin: <strong className="text-amber-600 dark:text-amber-400">{formatRupiah(m.points_redeemed_idr)}</strong></span>
                          <span className="font-semibold text-foreground">{m.dropoff_weight_kg} kg</span>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 via-emerald-500 to-amber-500 transition-all duration-300"
                          style={{ width: `${Math.max(totalMonthActivity > 0 ? 4 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div>
                <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
                  <Recycle className="h-4 w-4 text-primary" />
                  Rekap Material Masuk ({report.period.label})
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Rincian sampah tervalidasi &amp; poin diterbitkan per kategori.
                </p>
              </div>

              {report.dropoffs.category_breakdown.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  Belum ada setoran sampah tervalidasi pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2 text-left font-bold">Kategori</th>
                        <th className="py-2 text-right font-bold">Berat</th>
                        <th className="py-2 text-right font-bold">Setoran</th>
                        <th className="py-2 text-right font-bold">Poin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.dropoffs.category_breakdown.map((cat) => (
                        <tr key={cat.category_name}>
                          <td className="py-2.5 font-semibold text-foreground">{cat.category_name}</td>
                          <td className="py-2.5 text-right tabular-nums">{cat.weight_kg} kg</td>
                          <td className="py-2.5 text-right tabular-nums text-muted-foreground">
                            {cat.transaction_count}×
                          </td>
                          <td className="py-2.5 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                            {cat.points_awarded.toLocaleString("id-ID")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Unified Financial Ledger */}
          <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="font-heading font-bold text-base text-foreground">
                  Buku Kas &amp; Rincian Transaksi Keuangan
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Menampilkan {filteredLedger.length} transaksi terealisasi pada periode {report.period.label}.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="inline-flex rounded-xl border border-border bg-muted p-1 gap-1">
                  {(
                    [
                      { key: "ALL", label: "Semua" },
                      { key: "B2B_SALE", label: "Penjualan B2B" },
                      { key: "MARKETPLACE", label: "Pasar Eco & Voucher" },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setLedgerFilter(chip.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        ledgerFilter === chip.key
                          ? "bg-card text-primary shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Cari referensi, mitra, warga..."
                    className="pl-8 h-9 text-xs rounded-xl w-full sm:w-56"
                  />
                </div>
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                Tidak ada transaksi yang cocok dengan filter saat ini.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="space-y-3 md:hidden">
                  {filteredLedger.map((entry) => {
                    const meta = getLedgerTypeMeta(entry.type);
                    const statusMeta = getLedgerStatusMeta(entry.status);
                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-border p-3.5 space-y-2 bg-background/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="font-mono">{entry.ref}</span>
                          <span>{formatDateTime(entry.created_at)}</span>
                        </div>
                        <div className="text-sm font-bold text-foreground">{entry.party_name}</div>
                        <div className="text-xs text-muted-foreground">{entry.description}</div>
                        <div className="flex items-center justify-between pt-1 border-t border-border/60 text-xs">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {entry.cash_idr > 0 ? `+${formatRupiah(entry.cash_idr)}` : "Rp 0 (Poin Penuh)"}
                          </span>
                          {entry.points > 0 && (
                            <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                              {entry.points.toLocaleString("id-ID")} poin
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2.5 px-2 text-left font-bold">Tanggal</th>
                        <th className="py-2.5 px-2 text-left font-bold">Referensi</th>
                        <th className="py-2.5 px-2 text-left font-bold">Jenis</th>
                        <th className="py-2.5 px-2 text-left font-bold">Pihak &amp; Keterangan</th>
                        <th className="py-2.5 px-2 text-right font-bold">Kas Masuk</th>
                        <th className="py-2.5 px-2 text-right font-bold">Poin Ditukar</th>
                        <th className="py-2.5 px-2 text-right font-bold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredLedger.map((entry) => {
                        const meta = getLedgerTypeMeta(entry.type);
                        const statusMeta = getLedgerStatusMeta(entry.status);
                        return (
                          <tr key={entry.id} className="hover:bg-muted/30 transition-colors">
                            <td className="py-2.5 px-2 whitespace-nowrap text-muted-foreground">
                              {formatDateTime(entry.created_at)}
                            </td>
                            <td className="py-2.5 px-2 font-mono font-semibold text-foreground">
                              {entry.ref}
                            </td>
                            <td className="py-2.5 px-2">
                              <span
                                className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="font-semibold text-foreground">{entry.party_name}</div>
                              <div className="text-muted-foreground">{entry.description}</div>
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {entry.cash_idr > 0 ? formatRupiah(entry.cash_idr) : "-"}
                            </td>
                            <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                              {entry.points > 0 ? `${entry.points.toLocaleString("id-ID")} poin` : "-"}
                            </td>
                            <td className="py-2.5 px-2 text-right whitespace-nowrap">
                              <span className={`inline-block text-[11px] px-2.5 py-0.5 rounded-full border font-bold ${statusMeta.badgeClass}`}>
                                {statusMeta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
