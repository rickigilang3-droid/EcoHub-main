"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Building2,
  Scale,
  TreePine,
  Recycle,
  CheckCircle2,
  Loader2,
  Send,
  LogOut,
  FileText,
  Wallet,
  Printer,
  ArrowRight,
  PackageCheck,
  MapPin,
  Search,
  Truck,
  XCircle,
  Download,
  Award,
  ShieldCheck,
  Leaf,
  Clock,
  Phone,
  CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { useToast } from "@/components/ui/toast-provider";
import { safeFetchJson } from "@/lib/api";
import { ACTIVE_RW, INITIAL_STATIONS, LOCK_ACTIVE_RW, getRwStation } from "@/lib/rw-stations";
import { downloadB2bEsgCertificatePdf } from "@/lib/certificate-pdf";

const EcoGisMap = dynamic(() => import("@/components/eco-gis-map"), {
  ssr: false,
});

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type B2BTab = "overview" | "map" | "invoices" | "esg";
type B2BStatus = "PENDING" | "APPROVED" | "PICKED_UP" | "COMPLETED" | "REJECTED" | "CANCELLED";
type InvoiceFilterStatus = "ALL" | "PENDING" | "APPROVED" | "PICKED_UP" | "COMPLETED" | "CLOSED";

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  rw?: string;
}

interface StockItem {
  category_id: string;
  category_name: string;
  point_per_kg: number;
  price_per_kg_idr?: number;
  gross_collected_kg?: number;
  sold_to_b2b_kg?: number;
  total_weight_kg: number;
  available_value_idr?: number;
  transaction_count: number;
  est_carbon_saved_kg: number;
}

interface Summary {
  total_weight_kg: number;
  gross_collected_kg?: number;
  sold_to_b2b_kg?: number;
  total_carbon_saved_kg: number;
  total_categories: number;
}

interface Treasury {
  kas_rw_balance_idr: number;
  rw_operational_surplus_idr: number;
  total_sold_kg: number;
  approved_invoices_count: number;
  completed_invoices_count?: number;
  pending_requests_count: number;
}

interface B2BEsgCategoryItem {
  category_name: string;
  weight_kg: number;
  total_idr: number;
  orders_count: number;
}

interface B2BEsgSummary {
  total_orders: number;
  pending_orders: number;
  active_orders: number;
  completed_orders: number;
  cancelled_or_rejected_orders: number;
  total_purchased_kg: number;
  total_spend_idr: number;
  co2_reduced_kg: number;
  trees_equivalent: number;
  plastic_diverted_kg: number;
  category_breakdown: B2BEsgCategoryItem[];
}

interface B2BInvoiceItem {
  id: string;
  invoice_number: string;
  rw?: string;
  station_name?: string;
  buyer_id?: string | null;
  buyer_name: string;
  company_name?: string | null;
  contact_phone?: string | null;
  pickup_schedule?: string | null;
  vehicle_type?: string | null;
  category_id: string;
  category_name: string;
  target_weight_kg: number;
  actual_weight_kg?: number | null;
  price_per_kg_idr: number;
  total_price_idr: number;
  status: B2BStatus;
  notes?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  approved_at?: string | null;
  approved_by?: string | null;
  picked_up_at?: string | null;
  completed_at?: string | null;
}

const VEHICLE_OPTIONS = [
  "Pickup Box",
  "Mobil Box",
  "Truk Engkel (CDE)",
  "Truk Double (CDD)",
  "Truk Wingbox",
];

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getStatusBadgeMeta(status: B2BStatus) {
  switch (status) {
    case "APPROVED":
      return {
        label: "Disetujui · Siap Jemput",
        cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25",
        badgeBg: "#d1fae5",
        badgeFg: "#047857",
      };
    case "PICKED_UP":
      return {
        label: "Armada Menjemput",
        cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25",
        badgeBg: "#e0f2fe",
        badgeFg: "#0369a1",
      };
    case "COMPLETED":
      return {
        label: "Selesai & Terkunci",
        cls: "bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/25",
        badgeBg: "#ccfbf1",
        badgeFg: "#0f766e",
      };
    case "REJECTED":
      return {
        label: "Ditolak Admin RW",
        cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25",
        badgeBg: "#ffe4e6",
        badgeFg: "#be123c",
      };
    case "CANCELLED":
      return {
        label: "Dibatalkan",
        cls: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/25",
        badgeBg: "#f1f5f9",
        badgeFg: "#475569",
      };
    default:
      return {
        label: "Menunggu Persetujuan",
        cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25",
        badgeBg: "#fef3c7",
        badgeFg: "#b45309",
      };
  }
}

function formatScheduleDisplay(raw?: string | null): string {
  if (!raw) return "Sesuai koordinasi Admin Pos RW";
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime()) && raw.includes("T")) {
    return parsed.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return raw;
}

export function printB2BInvoicePDF(inv: B2BInvoiceItem) {
  const win = window.open("", "_blank");
  if (!win) return false;

  const station = getRwStation(inv.rw);
  const pricePerKg = inv.price_per_kg_idr || 4500;
  const effectiveWeight = inv.actual_weight_kg ?? inv.target_weight_kg;
  const totalIdr = inv.total_price_idr || Math.round(effectiveWeight * pricePerKg);
  const invoiceNo = inv.invoice_number || `INV-B2B-2026-${inv.id.slice(-4)}`;
  const meta = getStatusBadgeMeta(inv.status);

  win.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Invoice_${escapeHtml(invoiceNo)}_EcoHub</title>
        <style>
          @page { size: A4 portrait; margin: 20mm; }
          body { font-family: Arial, sans-serif; color: #0f172a; line-height: 1.5; }
          .header { display: flex; justify-content: space-between; border-bottom: 3px solid #059669; padding-bottom: 16px; margin-bottom: 24px; }
          .brand { font-size: 22px; font-weight: 900; color: #059669; }
          .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: bold; background: ${meta.badgeBg}; color: ${meta.badgeFg}; }
          .grid { display: flex; justify-content: space-between; gap: 24px; font-size: 13px; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; margin: 24px 0; }
          th { background: #f1f5f9; text-align: left; padding: 12px; font-size: 12px; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
          td { padding: 14px 12px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
          .total-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; width: 300px; margin-left: auto; }
          .footer { margin-top: 48px; display: flex; justify-content: space-between; font-size: 13px; }
        </style>
      </head>
      <body onload="window.print();">
        <div class="header">
          <div>
            <div class="brand">ECO HUB · ${escapeHtml(station.name.toUpperCase())}</div>
            <div style="font-size:12px;color:#64748b;">${escapeHtml(station.address)} · Commercial Circular Supply Chain</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:18px;font-weight:900;">INVOICE B2B</div>
            <div style="font-family:monospace;font-size:14px;color:#059669;font-weight:bold;">${escapeHtml(invoiceNo)}</div>
            <div class="badge" style="margin-top:6px;">${escapeHtml(meta.label.toUpperCase())}</div>
          </div>
        </div>

        <div class="grid">
          <div>
            <strong>Ditagihkan Kepada (Mitra Industri B2B):</strong><br/>
            <span style="font-size:16px;font-weight:bold;">${escapeHtml(inv.company_name || inv.buyer_name)}</span><br/>
            PIC Akun: ${escapeHtml(inv.buyer_name)}<br/>
            ${inv.contact_phone ? `Kontak Armada: ${escapeHtml(inv.contact_phone)}<br/>` : ""}
            Armada: ${escapeHtml(inv.vehicle_type || "Sesuai penjadwalan")} · Jadwal: ${escapeHtml(formatScheduleDisplay(inv.pickup_schedule))}<br/>
            Catatan: ${escapeHtml(inv.notes || "Penjemputan Material Terpilah")}
          </div>
          <div style="text-align:right;">
            <strong>Tanggal Pengajuan:</strong> ${new Date(inv.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}<br/>
            ${inv.approved_at ? `<strong>Disetujui:</strong> ${new Date(inv.approved_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}<br/>` : ""}
            ${inv.completed_at ? `<strong>Selesai Timbang:</strong> ${new Date(inv.completed_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}<br/>` : ""}
            <strong>Pos Sumber:</strong> ${escapeHtml(inv.station_name || station.name)}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Deskripsi Material Daur Ulang</th>
              <th>Target Berat</th>
              <th>Berat Final</th>
              <th>Harga Satuan B2B</th>
              <th style="text-align:right;">Subtotal (IDR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>${escapeHtml(inv.category_name)}</strong><br/>
                <span style="font-size:12px;color:#64748b;">Material terpilah standar industri daur ulang · ${escapeHtml(station.rw)}</span>
              </td>
              <td>${inv.target_weight_kg} kg</td>
              <td><strong>${effectiveWeight} kg</strong></td>
              <td>Rp ${pricePerKg.toLocaleString("id-ID")} / kg</td>
              <td style="text-align:right;font-weight:bold;">Rp ${totalIdr.toLocaleString("id-ID")}</td>
            </tr>
          </tbody>
        </table>

        <div class="total-box">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
            <span>Estimasi Reduksi CO₂:</span>
            <span>-${(Math.round(effectiveWeight * 1.2 * 10) / 10).toLocaleString("id-ID")} kg CO₂</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:10px;">
            <span>Status Penagihan:</span>
            <span>${escapeHtml(meta.label)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:900;border-top:2px solid #cbd5e1;padding-top:8px;color:#059669;">
            <span>TOTAL TAGIHAN:</span>
            <span>Rp ${totalIdr.toLocaleString("id-ID")}</span>
          </div>
        </div>

        <div class="footer">
          <div>
            <strong>Pihak Mitra Pembeli B2B</strong>
            <br/><br/><br/>
            ( ${escapeHtml(inv.company_name || inv.buyer_name)} )
          </div>
          <div style="text-align:right;">
            <strong>Penanggung Jawab ${escapeHtml(station.rw)}</strong>
            <br/><br/><br/>
            <strong>${escapeHtml(inv.approved_by || station.pic_name)}</strong>
          </div>
        </div>
      </body>
    </html>
  `);
  win.document.close();
  return true;
}

export function printB2BEsgCertificatePDF(user: AuthUser, esg: B2BEsgSummary, companyDisplay: string) {
  const win = window.open("", "_blank");
  if (!win) return false;
  const certNo = `ECO-ESG-B2B-2026-${Math.abs(user.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) * 19) % 9000 + 1000}`;
  const station = getRwStation(user.rw);
  const issueDate = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  const breakdownRows = esg.category_breakdown
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #cbd5e1;font-weight:bold;color:#0f172a;">${escapeHtml(item.category_name)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #cbd5e1;text-align:right;color:#475569;">${item.orders_count} pickup</td>
        <td style="padding:8px 12px;border-bottom:1px solid #cbd5e1;text-align:right;font-weight:bold;color:#065f46;">${item.weight_kg} kg</td>
        <td style="padding:8px 12px;border-bottom:1px solid #cbd5e1;text-align:right;font-weight:bold;color:#0f172a;">Rp ${item.total_idr.toLocaleString("id-ID")}</td>
      </tr>
    `
    )
    .join("");

  win.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Sertifikat_ESG_${escapeHtml(companyDisplay.replace(/\s+/g, "_"))}_EcoHub</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: Georgia, "Times New Roman", serif;
            background: #fdfbf5;
            color: #0f172a;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .sheet {
            border: 4px solid #d97706;
            border-radius: 20px;
            padding: 10px;
            background: #fdfbf5;
          }
          .frame {
            border: 2px solid #065f46;
            border-radius: 14px;
            padding: 24px 32px;
            background: #ffffff;
            position: relative;
          }
          .corner { position: absolute; width: 38px; height: 38px; border-color: #d97706; border-style: solid; border-width: 0; }
          .tl { top: 10px; left: 10px; border-top-width: 3px; border-left-width: 3px; border-top-left-radius: 8px; }
          .tr { top: 10px; right: 10px; border-top-width: 3px; border-right-width: 3px; border-top-right-radius: 8px; }
          .bl { bottom: 10px; left: 10px; border-bottom-width: 3px; border-left-width: 3px; border-bottom-left-radius: 8px; }
          .br { bottom: 10px; right: 10px; border-bottom-width: 3px; border-right-width: 3px; border-bottom-right-radius: 8px; }
          .sans { font-family: Arial, Helvetica, sans-serif; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 18px 0; }
          .kpi { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; text-align: center; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
          th { text-align: left; padding: 8px 12px; background: #ecfdf5; color: #065f46; border-bottom: 2px solid #a7f3d0; }
          .seal {
            display: inline-flex; align-items: center; justify-content: center;
            width: 74px; height: 74px; border-radius: 999px;
            border: 2px dashed #065f46; color: #065f46;
            font-size: 8px; font-weight: 900; text-align: center;
            transform: rotate(-12deg); padding: 6px;
          }
        </style>
      </head>
      <body onload="window.print();">
        <div class="sheet">
          <div class="frame">
            <div class="corner tl"></div>
            <div class="corner tr"></div>
            <div class="corner bl"></div>
            <div class="corner br"></div>

            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
              <div>
                <div class="sans" style="font-size:11px;font-weight:800;letter-spacing:3px;color:#b45309;">ECO HUB · B2B CIRCULAR IMPACT &amp; ESG REPORT</div>
                <h1 style="margin:6px 0 4px 0;font-size:26px;color:#0f172a;">SERTIFIKAT KONTRIBUSI ESG KORPORASI</h1>
                <div class="sans" style="font-size:11px;color:#475569;font-family:monospace;">NO. REGISTRASI: ${escapeHtml(certNo)}</div>
              </div>
              <div class="sans" style="text-align:right;font-size:11px;color:#475569;">
                Diterbitkan: <strong>${escapeHtml(issueDate)}</strong><br/>
                Wilayah Kemitraan: <strong>${escapeHtml(station.rw)}</strong>
              </div>
            </div>

            <div style="margin-top:16px;padding:12px 0;border-top:1px solid #fde68a;border-bottom:1px solid #fde68a;text-align:center;">
              <div class="sans" style="font-size:12px;color:#475569;">Diberikan secara resmi kepada Mitra Industri Penyerap Material Daur Ulang:</div>
              <div style="font-size:28px;font-weight:bold;color:#065f46;margin:4px 0;">${escapeHtml(companyDisplay)}</div>
              <div class="sans" style="font-size:11px;color:#64748b;">PIC Akun: ${escapeHtml(user.name)} (${escapeHtml(user.email)})</div>
            </div>

            <div class="kpis sans">
              <div class="kpi">
                <div style="font-size:20px;font-weight:900;color:#065f46;">${esg.total_purchased_kg} kg</div>
                <div style="font-size:11px;color:#475569;">Total Material Terserap</div>
              </div>
              <div class="kpi">
                <div style="font-size:20px;font-weight:900;color:#0284c7;">-${esg.co2_reduced_kg} kg</div>
                <div style="font-size:11px;color:#475569;">Estimasi Reduksi CO₂</div>
              </div>
              <div class="kpi">
                <div style="font-size:20px;font-weight:900;color:#0d9488;">${esg.trees_equivalent} Pohon</div>
                <div style="font-size:11px;color:#475569;">Setara Penyerapan Karbon</div>
              </div>
              <div class="kpi">
                <div style="font-size:20px;font-weight:900;color:#b45309;">Rp ${esg.total_spend_idr.toLocaleString("id-ID")}</div>
                <div style="font-size:11px;color:#475569;">Nilai Kemitraan Sirkular</div>
              </div>
            </div>

            <table class="sans">
              <thead>
                <tr>
                  <th>Kategori Material</th>
                  <th style="text-align:right;">Frekuensi Pickup</th>
                  <th style="text-align:right;">Total Tonase</th>
                  <th style="text-align:right;">Nilai Kontrak</th>
                </tr>
              </thead>
              <tbody>
                ${breakdownRows || '<tr><td colspan="4" style="padding:12px;text-align:center;color:#64748b;">Belum ada transaksi B2B terverifikasi.</td></tr>'}
              </tbody>
            </table>

            <div class="sans" style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:20px;padding-top:14px;border-top:1px solid #cbd5e1;">
              <div style="font-size:11px;color:#475569;line-height:1.5;">
                <strong>${escapeHtml(station.name)}</strong><br/>
                ${escapeHtml(station.address)}
              </div>
              <div style="display:flex;align-items:flex-end;gap:14px;">
                <div class="seal">B2B ESG<br/>TERVERIFIKASI<br/>ECO HUB</div>
                <div style="text-align:right;">
                  <svg width="100" height="28" viewBox="0 0 120 40" style="display:block;margin-left:auto;">
                    <path d="M 10 30 Q 35 5 50 30 T 90 20 T 110 30" stroke="#d97706" stroke-width="2.5" fill="none" stroke-linecap="round" />
                  </svg>
                  <div style="font-size:12px;font-weight:800;color:#0f172a;">${escapeHtml(station.pic_name)}</div>
                  <div style="font-size:10px;color:#64748b;">Penanggung Jawab ${escapeHtml(station.rw)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </body>
    </html>
  `);
  win.document.close();
  return true;
}

export default function B2BPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<B2BTab>("overview");

  const [stock, setStock] = useState<StockItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [treasury, setTreasury] = useState<Treasury | null>(null);
  const [myRequests, setMyRequests] = useState<B2BInvoiceItem[]>([]);
  const [esgSummary, setEsgSummary] = useState<B2BEsgSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Order form states
  const [selectedRw, setSelectedRw] = useState<string>(ACTIVE_RW);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [targetWeight, setTargetWeight] = useState<string>("");
  const [companyName, setCompanyName] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [pickupSchedule, setPickupSchedule] = useState<string>("");
  const [vehicleType, setVehicleType] = useState<string>(VEHICLE_OPTIONS[0]);
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Invoice filter & action states
  const [statusFilter, setStatusFilter] = useState<InvoiceFilterStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const switchTab = useCallback((tab: B2BTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
      window.dispatchEvent(new CustomEvent("ecohub-b2b-tab-change", { detail: { tab } }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  // Sync URL ?tab= & mobile bottom nav custom event without useSearchParams
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedCompany = localStorage.getItem("ecohub_b2b_company");
    const savedPhone = localStorage.getItem("ecohub_b2b_phone");
    if (savedCompany) setCompanyName(savedCompany);
    if (savedPhone) setContactPhone(savedPhone);

    const syncFromUrl = () => {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "overview" || t === "map" || t === "invoices" || t === "esg") {
        setActiveTab(t);
      }
    };
    const onTabEvent = (event: Event) => {
      const t = (event as CustomEvent<{ tab?: string }>).detail?.tab;
      if (t === "overview" || t === "map" || t === "invoices" || t === "esg") {
        setActiveTab(t);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    window.addEventListener("ecohub-b2b-tab-change", onTabEvent);
    return () => {
      window.removeEventListener("popstate", syncFromUrl);
      window.removeEventListener("ecohub-b2b-tab-change", onTabEvent);
    };
  }, []);

  // Auth & Role Guard
  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }

    const verify = async () => {
      try {
        const res = await fetch(`${API}/api/users/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await safeFetchJson<AuthUser>(res);
        if (!active) return;

        if (res.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          window.dispatchEvent(new Event("ecohub-auth-changed"));
          router.replace("/login");
          return;
        }
        if (!res.ok || !data.success || !data.data) {
          throw new Error(data.message || "Gagal memverifikasi sesi B2B.");
        }

        const role = data.data.role;
        if (role === "CITIZEN") {
          toast.info("Akses Terbatas", "Halaman ini khusus untuk Mitra B2B dan Admin Pos RW.");
          router.replace("/dashboard");
          return;
        }

        const normalizedUser = LOCK_ACTIVE_RW ? { ...data.data, rw: ACTIVE_RW } : data.data;
        localStorage.setItem("user", JSON.stringify(normalizedUser));
        setAuthUser(normalizedUser);
      } catch (err) {
        console.error("B2B auth verification error:", err);
        toast.error("Gagal Memuat Sesi", "Silakan login ulang ke akun Mitra B2B Anda.");
        router.replace("/login");
      } finally {
        if (active) setAuthChecking(false);
      }
    };

    verify();
    return () => {
      active = false;
    };
  }, [router, toast]);

  const fetchB2bData = useCallback(async (rwCode = selectedRw) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return;
    try {
      const [stockRes, reqRes] = await Promise.all([
        fetch(`${API}/api/b2b/waste-stock?rw=${encodeURIComponent(rwCode)}`),
        fetch(`${API}/api/b2b/requests`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const [stockData, reqData] = await Promise.all([
        safeFetchJson(stockRes),
        safeFetchJson(reqRes),
      ]);

      if (stockData.success) {
        setStock(stockData.data.stock || []);
        setSummary(stockData.data.summary || null);
        setTreasury(stockData.data.treasury || null);
      }
      if (reqData.success) {
        setMyRequests(reqData.data || []);
        const extra = reqData as unknown as { esg_summary?: B2BEsgSummary };
        setEsgSummary(extra.esg_summary || null);
      }
    } catch (err) {
      console.error("Fetch B2B data error:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedRw]);

  useEffect(() => {
    if (!authChecking && authUser) {
      fetchB2bData(selectedRw);
    }
  }, [authChecking, authUser, fetchB2bData, selectedRw]);

  const activeCategoryObj = stock.find((s) => s.category_id === selectedCategory);
  const parsedWeight = parseFloat(targetWeight);
  const estimatedPricePerKg = activeCategoryObj?.price_per_kg_idr || 4500;
  const estimatedTotalIdr =
    !isNaN(parsedWeight) && parsedWeight > 0 ? Math.round(parsedWeight * estimatedPricePerKg) : 0;
  const estimatedCo2Kg =
    !isNaN(parsedWeight) && parsedWeight > 0 ? Math.round(parsedWeight * 1.2 * 10) / 10 : 0;

  const filteredRequests = useMemo(() => {
    return myRequests.filter((inv) => {
      if (statusFilter === "CLOSED") {
        if (inv.status !== "REJECTED" && inv.status !== "CANCELLED") return false;
      } else if (statusFilter !== "ALL" && inv.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          inv.invoice_number,
          inv.category_name,
          inv.buyer_name,
          inv.company_name,
          inv.station_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [myRequests, statusFilter, searchQuery]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("token");
    if (!token) {
      toast.info("Login Diperlukan", "Silakan masuk untuk mengajukan pembelian bulk B2B.");
      router.push("/login");
      return;
    }
    if (!selectedCategory || !targetWeight) return;

    setSubmitting(true);
    try {
      if (companyName.trim()) localStorage.setItem("ecohub_b2b_company", companyName.trim());
      if (contactPhone.trim()) localStorage.setItem("ecohub_b2b_phone", contactPhone.trim());

      const res = await fetch(`${API}/api/b2b/buy-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rw: selectedRw,
          waste_category_id: selectedCategory,
          target_weight_kg: parseFloat(targetWeight),
          company_name: companyName.trim() || undefined,
          contact_phone: contactPhone.trim() || undefined,
          pickup_schedule: pickupSchedule.trim() || undefined,
          vehicle_type: vehicleType || undefined,
          notes: notes.trim() || undefined,
        }),
      });

      const data = await safeFetchJson(res);
      if (data.success) {
        toast.success(
          "Order B2B Terbit!",
          data.message || `Pengajuan dikirim ke Admin Pos RW ${selectedRw}.`
        );
        setSelectedCategory("");
        setTargetWeight("");
        setPickupSchedule("");
        setNotes("");
        await fetchB2bData(selectedRw);
        switchTab("invoices");
      } else {
        toast.error("Gagal Mengirim Pengajuan", data.message || "Periksa ketersediaan stok gudang RW.");
      }
    } catch {
      toast.error("Gangguan Koneksi", "Terjadi kesalahan koneksi ke server.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (id: string) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setActionLoadingId(id);
    try {
      const res = await fetch(`${API}/api/b2b/requests/${encodeURIComponent(id)}/cancel`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: "Dibatalkan oleh mitra pembeli B2B sebelum persetujuan." }),
      });
      const data = await safeFetchJson(res);
      if (data.success) {
        toast.success("Order Dibatalkan", data.message || "Order berhasil dibatalkan.");
        setConfirmCancelId(null);
        await fetchB2bData(selectedRw);
      } else {
        toast.error("Gagal Membatalkan", data.message || "Order tidak dapat dibatalkan.");
      }
    } catch {
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleMarkPickedUp = async (id: string) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setActionLoadingId(id);
    try {
      const res = await fetch(`${API}/api/b2b/requests/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: "PICKED_UP" }),
      });
      const data = await safeFetchJson(res);
      if (data.success) {
        toast.success("Status Penjemputan Diperbarui", data.message || "Armada sedang menjemput material.");
        await fetchB2bData(selectedRw);
      } else {
        toast.error("Gagal Memperbarui Status", data.message || "Terjadi kesalahan.");
      }
    } catch {
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDownloadEsgCsv = () => {
    const validOrders = myRequests.filter(
      (r) => r.status === "APPROVED" || r.status === "PICKED_UP" || r.status === "COMPLETED"
    );
    if (validOrders.length === 0) {
      toast.info("Belum Ada Transaksi Aktif", "Ajukan dan selesaikan order B2B terlebih dahulu.");
      return;
    }
    const headers = [
      "No Invoice",
      "Tanggal",
      "Pos RW",
      "Perusahaan",
      "Material",
      "Berat Final (Kg)",
      "Estimasi CO2 Dihemat (Kg)",
      "Nilai Kontrak (IDR)",
      "Status",
    ];
    const rows = validOrders.map((r) => {
      const w = r.actual_weight_kg ?? r.target_weight_kg;
      const co2 = Math.round(w * 1.2 * 10) / 10;
      return [
        r.invoice_number,
        new Date(r.created_at).toLocaleDateString("id-ID"),
        `RW ${r.rw || ACTIVE_RW}`,
        `"${(r.company_name || r.buyer_name).replace(/"/g, '""')}"`,
        `"${r.category_name.replace(/"/g, '""')}"`,
        w,
        co2,
        r.total_price_idr,
        r.status,
      ].join(",");
    });
    const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Laporan_ESG_B2B_EcoHub_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Rekap ESG Diunduh", "File CSV laporan dampak B2B berhasil dibuat.");
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-3 text-muted-foreground font-semibold text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
          Memverifikasi akun Mitra B2B...
        </div>
      </div>
    );
  }

  const isAdminViewer = authUser?.role === "ADMIN_RW" || authUser?.role === "SUPER_ADMIN";
  const effectiveCompanyLabel = companyName.trim() || authUser?.name || "Mitra Industri B2B";

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-28 md:pb-8">
      <header className="sticky top-0 z-50 px-3 sm:px-6 h-14 sm:h-16 flex items-center gap-2 sm:gap-3 border-b border-border bg-card">
        <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5 group">
          <div className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400">
            <Building2 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0 leading-tight">
            <span className="font-heading font-bold text-base sm:text-lg text-foreground block">
              EcoHub <span className="text-sky-600 dark:text-sky-400">B2B</span>
            </span>
            <span className="block max-w-[140px] truncate text-[10px] font-medium text-muted-foreground sm:hidden">
              {effectiveCompanyLabel}
            </span>
            {authUser && (
              <span className="text-[11px] text-muted-foreground font-medium hidden sm:block truncate max-w-[220px]">
                {effectiveCompanyLabel}
              </span>
            )}
          </div>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
          {isAdminViewer && (
            <Link href="/admin">
              <Button variant="outline" size="sm" className="gap-1.5 rounded-xl font-bold text-xs h-9 px-2.5 sm:px-3">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Panel Admin</span>
              </Button>
            </Link>
          )}
          <ThemeToggle />
          <NotificationBell />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              localStorage.removeItem("token");
              localStorage.removeItem("user");
              window.dispatchEvent(new Event("ecohub-auth-changed"));
              router.push("/login");
            }}
            aria-label="Log Out"
            className="h-9 w-9 p-0 sm:w-auto sm:px-3 gap-1.5 text-muted-foreground hover:text-red-500 font-semibold"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Log Out</span>
          </Button>
          <span className="hidden sm:inline-flex text-[11px] font-bold uppercase text-sky-600 dark:text-sky-400 bg-sky-500/10 border border-sky-500/20 px-3 py-1 rounded-full">
            {isAdminViewer ? "Mode Admin" : "Mitra B2B"}
          </span>
        </div>
      </header>

      <main className="container mx-auto px-3.5 sm:px-4 py-4 sm:py-8 max-w-7xl space-y-4 sm:space-y-6">
        {/* In-Page Navigation Tabs */}
        <div className={!isAdminViewer ? "hidden md:flex items-center gap-2 overflow-x-auto pb-1" : "grid grid-cols-2 sm:flex items-center gap-2 pb-1"}>
          {[
            { id: "overview" as const, label: "Stok & Order Bulk", icon: Building2 },
            { id: "map" as const, label: "Peta Pos RW", icon: MapPin },
            {
              id: "invoices" as const,
              label: isAdminViewer ? "Semua Order B2B" : "Order & Invoice Saya",
              icon: FileText,
              count: myRequests.length,
            },
            { id: "esg" as const, label: "Laporan Dampak ESG", icon: TreePine },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shrink-0 border transition-all ${
                  active
                    ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      active ? "bg-white/20 text-white" : "bg-muted text-foreground"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Quick Action Strip for Overview */}
        {activeTab === "overview" && (
          <div className="md:hidden flex items-center justify-between gap-2 bg-card border border-border rounded-2xl px-3.5 py-2.5">
            <span className="text-xs font-bold text-foreground inline-flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              Pos {LOCK_ACTIVE_RW ? `RW ${ACTIVE_RW}` : `RW ${selectedRw}`} · Stok Siap Angkut
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                document.getElementById("b2b-order-form")?.scrollIntoView({
                  behavior: "smooth",
                  block: "start",
                })
              }
              className="h-8 px-3 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white shrink-0"
            >
              Buat Order ↓
            </Button>
          </div>
        )}

        {/* TAB 1: STOK & ORDER BULK */}
        {activeTab === "overview" && (
          <div className="space-y-5 sm:space-y-8 animate-in fade-in duration-200">
            {/* Hero */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-8 text-white border border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
              <div className="max-w-xl space-y-2">
                <span className="inline-block px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[10px] sm:text-xs font-bold uppercase">
                  End-to-End B2B Circular Supply Chain
                </span>
                <h1 className="text-xl sm:text-3xl leading-tight font-heading font-black text-white">
                  Gudang Stok Sampah {LOCK_ACTIVE_RW ? `RW ${ACTIVE_RW}` : "RW"} &amp; Transaksi B2B
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Alur terverifikasi: <strong>Setoran Warga (+Stok RW)</strong> →{" "}
                  <strong>Order Bulk B2B</strong> →{" "}
                  <strong>Persetujuan &amp; Timbangan Final Admin RW</strong> →{" "}
                  <strong>Sertifikat ESG Mitra</strong>.
                </p>
              </div>

              {!isAdminViewer && esgSummary ? (
                <div className="bg-slate-950/70 backdrop-blur-md border border-sky-500/30 rounded-2xl p-4 sm:p-5 w-full lg:w-auto lg:min-w-[260px]">
                  <div className="flex items-center gap-2 text-sky-400 text-xs font-extrabold uppercase tracking-wider">
                    <Leaf className="w-4 h-4" /> Ringkasan Pembelian Anda
                  </div>
                  <p className="text-2xl sm:text-3xl font-heading font-black text-white mt-1">
                    {esgSummary.total_purchased_kg} kg
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {esgSummary.active_orders} pickup aktif · {esgSummary.pending_orders} menunggu persetujuan
                  </p>
                </div>
              ) : (
                treasury && (
                  <div className="bg-slate-950/70 backdrop-blur-md border border-emerald-500/30 rounded-2xl p-4 sm:p-5 w-full lg:w-auto lg:min-w-[260px]">
                    <div className="flex items-center gap-2 text-emerald-400 text-xs font-extrabold uppercase tracking-wider">
                      <Wallet className="w-4 h-4" /> Nilai Penjualan B2B RW {selectedRw}
                    </div>
                    <p className="text-2xl sm:text-3xl font-heading font-black text-white mt-1">
                      Rp {treasury.kas_rw_balance_idr.toLocaleString("id-ID")}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Dari {treasury.approved_invoices_count} Invoice Aktif/Selesai ({treasury.total_sold_kg} kg)
                    </p>
                  </div>
                )
              )}
            </div>

            {/* Summary Cards */}
            {summary && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="w-9 h-9 sm:w-12 sm:h-12 bg-slate-500/10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                    <Recycle className="h-4 w-4 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg sm:text-2xl font-black text-foreground">
                      {summary.gross_collected_kg ?? summary.total_weight_kg} kg
                    </p>
                    <p className="text-[11px] sm:text-xs leading-snug text-muted-foreground font-medium">Total Setoran Warga (+)</p>
                  </div>
                </div>

                <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="w-9 h-9 sm:w-12 sm:h-12 bg-sky-500/10 rounded-xl flex items-center justify-center text-sky-500 shrink-0">
                    <PackageCheck className="h-4 w-4 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg sm:text-2xl font-black text-sky-600 dark:text-sky-400">
                      -{summary.sold_to_b2b_kg ?? 0} kg
                    </p>
                    <p className="text-[11px] sm:text-xs leading-snug text-muted-foreground font-medium">Terserap Industri B2B (-)</p>
                  </div>
                </div>

                <div className="bg-card rounded-2xl p-3.5 sm:p-5 border-2 border-primary/30 shadow-sm flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="w-9 h-9 sm:w-12 sm:h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                    <Scale className="h-4 w-4 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg sm:text-2xl font-black text-primary">{summary.total_weight_kg} kg</p>
                    <p className="text-[11px] sm:text-xs leading-snug text-muted-foreground font-bold">Stok Gudang Tersedia (=)</p>
                  </div>
                </div>

                <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <div className="w-9 h-9 sm:w-12 sm:h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500 shrink-0">
                    <TreePine className="h-4 w-4 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">
                      {summary.total_carbon_saved_kg} kg
                    </p>
                    <p className="text-[11px] sm:text-xs leading-snug text-muted-foreground font-medium">Reduksi Emisi CO₂ RW</p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:gap-8">
              {/* Left Column: Live Warehouse Stock Table */}
              <div className="lg:col-span-2 min-w-0 space-y-6">
                <div className="bg-card rounded-2xl border border-border shadow-sm p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-heading font-bold text-base sm:text-lg text-foreground flex items-center gap-2">
                      <Recycle className="h-5 w-5 text-primary shrink-0" /> Stok Gudang RW Siap Angkut
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab("map")}
                      className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                    >
                      <MapPin className="w-3.5 h-3.5" /> Lihat Peta Pos
                    </button>
                  </div>

                  {loading ? (
                    <div className="flex justify-center py-12">
                      <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : stock.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Belum ada stok sampah terkumpul.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {stock.map((item) => (
                        <div
                          key={item.category_id}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-foreground">{item.category_name}</p>
                              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                Rp {(item.price_per_kg_idr || 4500).toLocaleString("id-ID")} / kg
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Setoran Warga:{" "}
                              <strong className="text-foreground">
                                {item.gross_collected_kg ?? item.total_weight_kg} kg
                              </strong>{" "}
                              · Terjual B2B:{" "}
                              <strong className="text-sky-600 dark:text-sky-400">
                                -{item.sold_to_b2b_kg ?? 0} kg
                              </strong>
                            </p>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-4">
                            <div className="text-left sm:text-right">
                              <p className="text-lg font-black text-primary">
                                {item.total_weight_kg} kg Tersedia
                              </p>
                              <p className="text-xs text-muted-foreground font-medium">
                                Nilai Stok: Rp{" "}
                                {(
                                  item.available_value_idr ||
                                  Math.round(item.total_weight_kg * (item.price_per_kg_idr || 4500))
                                ).toLocaleString("id-ID")}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant={selectedCategory === item.category_id ? "default" : "outline"}
                              size="sm"
                              disabled={item.total_weight_kg < 0.5}
                              onClick={() => {
                                setSelectedCategory(item.category_id);
                                const suggested = Math.min(20, Math.max(0.5, item.total_weight_kg));
                                setTargetWeight(String(Math.round(suggested * 10) / 10));
                                document.getElementById("b2b-order-form")?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "nearest",
                                });
                              }}
                              className="rounded-xl font-bold text-xs"
                            >
                              {selectedCategory === item.category_id ? "Dipilih" : "Pilih"}
                              <ArrowRight className="w-3.5 h-3.5 ml-1" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Order Form */}
              <div className="lg:col-span-1 min-w-0 scroll-mt-20" id="b2b-order-form">
                <div className="bg-card rounded-2xl border border-border shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-5 lg:sticky lg:top-24">
                  <div>
                    <h2 className="font-heading font-bold text-base sm:text-lg text-foreground flex items-center gap-2">
                      <Building2 className="h-5 w-5 text-sky-500 shrink-0" /> Buat Order Pembelian Bulk
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                      Setelah disetujui Admin RW, stok gudang otomatis dipotong dan status armada dapat dipantau real-time.
                    </p>
                  </div>

                  <form onSubmit={handleSubmitRequest} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-foreground">Pos Bank Sampah RW Tujuan</label>
                      {LOCK_ACTIVE_RW ? (
                        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs sm:text-sm font-bold text-foreground">
                          {getRwStation(ACTIVE_RW).rw} — {getRwStation(ACTIVE_RW).name}
                        </div>
                      ) : (
                        <select
                          value={selectedRw}
                          onChange={(e) => setSelectedRw(e.target.value)}
                          className="w-full max-w-full min-w-0 h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        >
                          {INITIAL_STATIONS.map((st) => (
                            <option key={st.rwCode} value={st.rwCode}>
                              {st.rw} — {st.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-foreground">Kategori Material Sampah</label>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        required
                        className="w-full max-w-full min-w-0 h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value="">-- Pilih Kategori --</option>
                        {stock.map((s) => (
                          <option key={s.category_id} value={s.category_id} disabled={s.total_weight_kg < 0.5}>
                            {s.category_name} (Stok: {s.total_weight_kg} kg · Rp{" "}
                            {(s.price_per_kg_idr || 4500).toLocaleString("id-ID")}/kg)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-foreground">Berat Pembelian (kg)</label>
                        {activeCategoryObj && (
                          <span className="text-[11px] font-bold text-primary">
                            Maks: {activeCategoryObj.total_weight_kg} kg
                          </span>
                        )}
                      </div>
                      <Input
                        type="number"
                        min="0.5"
                        max={activeCategoryObj?.total_weight_kg || 1000}
                        step="0.5"
                        placeholder="Minimal 0.5 kg"
                        value={targetWeight}
                        onChange={(e) => setTargetWeight(e.target.value)}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-foreground">Nama Perusahaan / Instansi</label>
                        <Input
                          placeholder="Misal: PT Daur Sirkular Nusantara"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-foreground">No. WhatsApp / PIC Armada</label>
                        <Input
                          placeholder="Misal: 0812-3456-7890"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                      <div className="space-y-1 min-w-0">
                        <label className="text-xs font-bold text-foreground">Jadwal Penjemputan</label>
                        <Input
                          type="datetime-local"
                          value={pickupSchedule}
                          onChange={(e) => setPickupSchedule(e.target.value)}
                          className="w-full max-w-full min-w-0"
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <label className="text-xs font-bold text-foreground">Jenis Armada</label>
                        <select
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value)}
                          className="w-full max-w-full min-w-0 h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        >
                          {VEHICLE_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-foreground">Catatan Logistik</label>
                      <Input
                        placeholder="Misal: Muat dari pintu gudang belakang"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    {selectedCategory && estimatedTotalIdr > 0 && (
                      <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-500/25 space-y-2">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Harga Satuan B2B:</span>
                          <span className="font-bold text-foreground">
                            Rp {estimatedPricePerKg.toLocaleString("id-ID")} / kg
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Estimasi Reduksi CO₂:</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            -{estimatedCo2Kg} kg CO₂
                          </span>
                        </div>
                        <div className="pt-2 border-t border-sky-500/20 flex justify-between items-center">
                          <span className="text-xs font-extrabold text-foreground">Estimasi Total Tagihan:</span>
                          <span className="text-lg font-black text-sky-600 dark:text-sky-400">
                            Rp {estimatedTotalIdr.toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>
                    )}

                    <Button
                      type="submit"
                      className="w-full font-bold gap-2 h-11 rounded-xl bg-sky-600 hover:bg-sky-700 text-white"
                      disabled={submitting || !selectedCategory}
                    >
                      {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Ajukan Pembelian &amp; Terbitkan Invoice
                    </Button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PETA POS RW */}
        {activeTab === "map" && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="bg-card rounded-2xl border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-heading font-bold text-base sm:text-lg text-foreground">
                  Peta Sebaran Pos &amp; Kapasitas Stok B2B
                </h2>
                <p className="text-xs text-muted-foreground">
                  Klik <strong>Pickup Stok</strong> pada pos untuk langsung mengisi formulir order bulk di tab Stok &amp; Order.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => switchTab("overview")} className="rounded-xl text-xs font-bold">
                Kembali ke Form Order
              </Button>
            </div>
            <EcoGisMap
              onSelectForB2B={(catName, availableKg, rwCode) => {
                if (!LOCK_ACTIVE_RW && rwCode) setSelectedRw(rwCode);
                const matched = stock.find(
                  (s) =>
                    s.category_name.toLowerCase().includes(catName.toLowerCase()) ||
                    catName.toLowerCase().includes(s.category_name.toLowerCase())
                );
                if (matched) {
                  setSelectedCategory(matched.category_id);
                  const w = Math.min(availableKg, matched.total_weight_kg);
                  setTargetWeight(String(Math.max(0.5, Math.round(w * 10) / 10)));
                } else if (stock.length > 0) {
                  setSelectedCategory(stock[0].category_id);
                  setTargetWeight(String(Math.max(0.5, Math.round(availableKg * 10) / 10)));
                }
                toast.info("Target Pickup Dipilih", `Form pengajuan diisi untuk ${catName}.`);
                switchTab("overview");
              }}
            />
          </div>
        )}

        {/* TAB 3: ORDER & INVOICE SAYA */}
        {activeTab === "invoices" && (
          <div className="bg-card rounded-2xl border border-border shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-5 animate-in fade-in duration-200">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-heading font-bold text-base sm:text-lg text-foreground flex items-center gap-2">
                  <FileText className="h-5 w-5 text-sky-500 shrink-0" />
                  {isAdminViewer ? "Daftar Order & Invoice B2B RW" : "Order & Invoice Mitra Saya"}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Pantau persetujuan Admin RW, konfirmasi penjemputan armada, dan unduh invoice resmi PDF.
                </p>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Cari no. invoice / material..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs rounded-xl"
                />
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
              {(
                [
                  { id: "ALL", label: "Semua" },
                  { id: "PENDING", label: "Menunggu" },
                  { id: "APPROVED", label: "Disetujui" },
                  { id: "PICKED_UP", label: "Dijemput" },
                  { id: "COMPLETED", label: "Selesai" },
                  { id: "CLOSED", label: "Ditolak / Batal" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors ${
                    statusFilter === pill.id
                      ? "bg-sky-600 text-white"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {filteredRequests.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <p className="text-sm text-muted-foreground">
                  {myRequests.length === 0
                    ? "Belum ada pengajuan order B2B pada akun ini."
                    : "Tidak ada order yang sesuai filter atau pencarian."}
                </p>
                {myRequests.length === 0 && (
                  <Button onClick={() => switchTab("overview")} size="sm" className="rounded-xl font-bold">
                    Buat Order Pembelian Pertama
                  </Button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredRequests.map((inv) => {
                  const invStation = getRwStation(inv.rw);
                  const badge = getStatusBadgeMeta(inv.status);
                  const hasActual = typeof inv.actual_weight_kg === "number" && inv.actual_weight_kg > 0;
                  const finalWeight = hasActual ? inv.actual_weight_kg! : inv.target_weight_kg;

                  return (
                    <div
                      key={inv.id}
                      className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-black text-primary bg-primary/10 px-2.5 py-0.5 rounded-md">
                            {inv.invoice_number}
                          </span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                            {invStation.rw} · {invStation.areaLabel}
                          </span>
                          <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>

                        <p className="text-sm font-bold text-foreground">
                          {inv.category_name} ·{" "}
                          <span className="text-primary">{finalWeight} kg</span>
                          {hasActual && inv.actual_weight_kg !== inv.target_weight_kg && (
                            <span className="text-xs font-normal text-muted-foreground ml-1">
                              (Target awal: {inv.target_weight_kg} kg)
                            </span>
                          )}{" "}
                          ·{" "}
                          <span className="text-emerald-600 dark:text-emerald-400">
                            Rp {(inv.total_price_idr || 0).toLocaleString("id-ID")}
                          </span>
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5" /> {inv.station_name || invStation.name}
                          </span>
                          {inv.vehicle_type && (
                            <span className="inline-flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5" /> {inv.vehicle_type}
                            </span>
                          )}
                          {inv.pickup_schedule && (
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="w-3.5 h-3.5" /> {formatScheduleDisplay(inv.pickup_schedule)}
                            </span>
                          )}
                          {inv.contact_phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" /> {inv.contact_phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />{" "}
                            {new Date(inv.created_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>

                        {inv.notes && (
                          <p className="text-xs text-muted-foreground italic">Catatan: {inv.notes}</p>
                        )}
                        {inv.rejection_reason && (
                          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            Alasan / Catatan Penutupan: {inv.rejection_reason}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto shrink-0">
                        {inv.status === "PENDING" && (
                          confirmCancelId === inv.id ? (
                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={actionLoadingId === inv.id}
                                onClick={() => handleCancelOrder(inv.id)}
                                className="flex-1 sm:flex-none rounded-xl text-xs font-bold"
                              >
                                {actionLoadingId === inv.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  "Konfirmasi Batal?"
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmCancelId(null)}
                                className="rounded-xl text-xs"
                              >
                                Tidak
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmCancelId(inv.id)}
                              className="w-full sm:w-auto rounded-xl text-xs font-bold text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Batalkan
                            </Button>
                          )
                        )}

                        {inv.status === "APPROVED" && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={actionLoadingId === inv.id}
                            onClick={() => handleMarkPickedUp(inv.id)}
                            className="w-full sm:w-auto rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white gap-1.5"
                          >
                            {actionLoadingId === inv.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Truck className="w-3.5 h-3.5" />
                            )}
                            Konfirmasi Armada Jemput
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const opened = printB2BInvoicePDF(inv);
                            if (!opened) {
                              toast.info("Popup Diblokir", "Izinkan pop-up browser untuk mencetak Invoice PDF.");
                            }
                          }}
                          className="w-full sm:w-auto rounded-xl font-bold text-xs gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-primary" />
                          Unduh Invoice (PDF)
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: LAPORAN DAMPAK ESG */}
        {activeTab === "esg" && (
          <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-200">
            <div className="bg-card rounded-2xl border border-border p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-heading font-bold text-base sm:text-lg text-foreground flex items-center gap-2">
                  <Award className="h-5 w-5 text-emerald-500 shrink-0" /> Laporan Dampak Sirkular &amp; ESG Mitra B2B
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Dihitung otomatis dari seluruh transaksi B2B Anda yang berstatus Disetujui, Dijemput, hingga Selesai.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:flex items-center gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadEsgCsv}
                  className="w-full sm:w-auto rounded-xl text-xs font-bold gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh Rekap ESG (CSV)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    if (!authUser || !esgSummary) return;
                    try {
                      const certNo = `ECO-ESG-B2B-2026-${Math.abs(authUser.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) * 19) % 9000 + 1000}`;
                      const station = getRwStation(authUser.rw);
                      const issueDate = new Date().toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      });
                      await downloadB2bEsgCertificatePdf({
                        companyName: effectiveCompanyLabel,
                        certNumber: certNo,
                        issueDate,
                        rwCode: station.rwCode,
                        stationName: station.name,
                        stationAddress: station.address,
                        picName: station.pic_name,
                        totalWeightKg: esgSummary.total_purchased_kg,
                        carbonSavedKg: esgSummary.co2_reduced_kg,
                        plasticSavedKg: esgSummary.plastic_diverted_kg,
                        treesEquivalent: esgSummary.trees_equivalent,
                        completedOrders: esgSummary.completed_orders,
                      });
                      toast.success("Sertifikat ESG Diunduh", "File PDF sertifikat ESG berhasil diunduh.");
                    } catch {
                      toast.error("Gagal Mengunduh PDF", "Terjadi kendala saat membuat file sertifikat PDF.");
                    }
                  }}
                  className="w-full sm:w-auto rounded-xl text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh Sertifikat Dampak ESG (PDF)
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm">
                <span className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">Total Tonase Terserap</span>
                <p className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 sm:mt-2">
                  {esgSummary?.total_purchased_kg ?? 0} kg
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-1">
                  {esgSummary?.completed_orders ?? 0} selesai · {esgSummary?.active_orders ?? 0} aktif
                </p>
              </div>

              <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm">
                <span className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">Estimasi Reduksi CO₂</span>
                <p className="text-lg sm:text-2xl font-black text-sky-600 dark:text-sky-400 mt-1.5 sm:mt-2">
                  -{esgSummary?.co2_reduced_kg ?? 0} kg
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-1">
                  Dekarbonisasi rantai pasok
                </p>
              </div>

              <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm">
                <span className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">Setara Pohon</span>
                <p className="text-lg sm:text-2xl font-black text-primary mt-1.5 sm:mt-2">
                  {esgSummary?.trees_equivalent ?? 0} Pohon
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-1">
                  Plastik: {esgSummary?.plastic_diverted_kg ?? 0} kg
                </p>
              </div>

              <div className="bg-card rounded-2xl p-3.5 sm:p-5 border border-border shadow-sm">
                <span className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">Nilai Kemitraan</span>
                <p className="text-lg sm:text-2xl font-black text-foreground mt-1.5 sm:mt-2 break-words">
                  Rp {(esgSummary?.total_spend_idr ?? 0).toLocaleString("id-ID")}
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-1">
                  Pembelian material ke RW
                </p>
              </div>
            </div>

            {/* Live Corporate ESG Certificate Preview */}
            {authUser && (() => {
              const certNo = `ECO-ESG-B2B-2026-${Math.abs(authUser.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0) * 19) % 9000 + 1000}`;
              const station = getRwStation(authUser.rw);
              const issueDate = new Date().toLocaleDateString("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
              });
              return (
                <div className="p-1.5 rounded-[1.6rem] sm:rounded-[2rem] border-2 border-amber-500/50 bg-[#fdfbf5] dark:bg-slate-950 shadow-lg">
                  <div className="relative rounded-[1.3rem] sm:rounded-[1.6rem] border-2 border-emerald-600/40 bg-gradient-to-br from-white via-[#fdfbf5] to-sky-50/40 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 p-4 pt-7 sm:p-8 space-y-4 sm:space-y-5 overflow-hidden">
                    <svg viewBox="0 0 60 60" className="w-7 h-7 sm:w-10 sm:h-10 text-amber-500/75 absolute top-2 left-2 sm:top-2.5 sm:left-2.5 pointer-events-none" fill="none">
                      <path d="M4 52V14C4 8.477 8.477 4 14 4H52" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                      <circle cx="10" cy="10" r="2.5" fill="currentColor" />
                    </svg>
                    <svg viewBox="0 0 60 60" className="w-7 h-7 sm:w-10 sm:h-10 text-amber-500/75 absolute top-2 right-2 sm:top-2.5 sm:right-2.5 rotate-90 pointer-events-none" fill="none">
                      <path d="M4 52V14C4 8.477 8.477 4 14 4H52" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                      <circle cx="10" cy="10" r="2.5" fill="currentColor" />
                    </svg>
                    <svg viewBox="0 0 60 60" className="w-7 h-7 sm:w-10 sm:h-10 text-amber-500/75 absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 rotate-180 pointer-events-none" fill="none">
                      <path d="M4 52V14C4 8.477 8.477 4 14 4H52" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                      <circle cx="10" cy="10" r="2.5" fill="currentColor" />
                    </svg>
                    <svg viewBox="0 0 60 60" className="w-7 h-7 sm:w-10 sm:h-10 text-amber-500/75 absolute bottom-2 left-2 sm:bottom-2.5 sm:left-2.5 -rotate-90 pointer-events-none" fill="none">
                      <path d="M4 52V14C4 8.477 8.477 4 14 4H52" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                      <circle cx="10" cy="10" r="2.5" fill="currentColor" />
                    </svg>

                    <div className="text-center space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] sm:tracking-[0.25em] text-amber-600 dark:text-amber-400">
                        Pratinjau Sertifikat Dampak ESG Korporasi
                      </p>
                      <h3 className="text-base sm:text-2xl font-heading font-black text-foreground">
                        SERTIFIKAT KONTRIBUSI EKONOMI SIRKULAR B2B
                      </h3>
                      <p className="font-mono text-[10px] sm:text-[11px] text-muted-foreground">
                        NO: {certNo} · {issueDate}
                      </p>
                    </div>

                    <div className="py-3.5 sm:py-4 text-center border-y border-amber-500/30 bg-gradient-to-r from-transparent via-amber-500/10 to-transparent">
                      <p className="text-xs text-muted-foreground">Diberikan secara sah kepada Mitra Industri:</p>
                      <p className="text-xl sm:text-3xl font-heading font-black text-emerald-700 dark:text-emerald-300 mt-1 break-words">
                        {effectiveCompanyLabel}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Menyerap <strong>{esgSummary?.total_purchased_kg ?? 0} kg</strong> material daur ulang &amp; mengurangi{" "}
                        <strong className="text-sky-600 dark:text-sky-400">-{esgSummary?.co2_reduced_kg ?? 0} kg CO₂</strong>
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                      <div className="text-muted-foreground">
                        <p className="font-bold text-foreground">{station.name}</p>
                        <p>{station.address}</p>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
                        <div className="w-14 h-14 rounded-full border-2 border-dashed border-emerald-600/60 bg-emerald-500/5 flex items-center justify-center -rotate-12 shrink-0">
                          <span className="text-[6.5px] font-black text-emerald-700 dark:text-emerald-300 uppercase text-center leading-tight">
                            B2B ESG
                            <br />
                            VALID
                            <br />
                            ECO HUB
                          </span>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-foreground">{station.pic_name}</p>
                          <p className="text-[11px] text-muted-foreground">Penanggung Jawab {station.rw}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
              <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-primary" /> Rincian Material Terserap per Kategori
              </h3>
              {!esgSummary || esgSummary.category_breakdown.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Belum ada order B2B terverifikasi untuk akun ini. Buat order di tab <strong>Stok &amp; Order Bulk</strong>.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {esgSummary.category_breakdown.map((row) => (
                    <div key={row.category_name} className="py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-bold text-sm text-foreground">{row.category_name}</p>
                        <p className="text-xs text-muted-foreground">{row.orders_count} transaksi pickup</p>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-sm text-primary">{row.weight_kg} kg</p>
                        <p className="text-xs text-muted-foreground">
                          Rp {row.total_idr.toLocaleString("id-ID")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
