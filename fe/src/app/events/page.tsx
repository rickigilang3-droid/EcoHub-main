"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Users,
  CheckCircle2,
  Ticket,
  X,
  Loader2,
  Sparkles,
  Check,
  Search,
  Droplets,
  TreePine,
  Recycle,
  Award,
  Navigation,
  Printer,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { safeFetchJson } from "@/lib/api";
import { useToast } from "@/components/ui/toast-provider";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface EventItem {
  id: string;
  title: string;
  description?: string;
  location: string;
  date: string;
  reward_points: number;
  banner_url?: string | null;
  max_attendees?: number | null;
  is_active: boolean;
  _count?: { participants: number };
}

interface MyParticipation {
  id: string;
  event_id: string;
  status: "REGISTERED" | "ATTENDED";
  joined_at?: string;
  event: EventItem;
}

interface StoredUser {
  id: string;
  name?: string;
  role?: string;
}

type VolunteerTab = "explore" | "tickets";
type ExploreFilter = "ALL" | "AVAILABLE" | "JOINED";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getEventCountdownLabel(dateStr: string): string {
  const target = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / 86400000);
  if (diffDays < 0) return "Telah Lewat";
  if (diffDays === 0) return "Hari Ini";
  if (diffDays === 1) return "Besok";
  return `${diffDays} hari lagi`;
}

function getEventTheme(title: string) {
  const lower = title.toLowerCase();
  if (/bersih|pantai|sungai|kali|selokan|air/.test(lower)) {
    return {
      gradient: "from-teal-600 via-cyan-600 to-sky-700",
      label: "Aksi Bersih Lingkungan",
      Icon: Droplets,
    };
  }
  if (/tanam|kompos|kebun|hijau|pohon|taman/.test(lower)) {
    return {
      gradient: "from-emerald-600 via-green-600 to-teal-700",
      label: "Penghijauan & Kompos",
      Icon: TreePine,
    };
  }
  if (/workshop|edukasi|sekolah|seminar|pelatihan/.test(lower)) {
    return {
      gradient: "from-sky-600 via-indigo-600 to-cyan-700",
      label: "Edukasi & Workshop",
      Icon: Sparkles,
    };
  }
  return {
    gradient: "from-emerald-600 via-teal-600 to-emerald-800",
    label: "Aksi Ekonomi Sirkular",
    Icon: Recycle,
  };
}

function formatWibDateTime(dateStr: string) {
  const d = new Date(dateStr);
  const dateLabel = d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const timeLabel = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
  return { dateLabel, timeLabel: `${timeLabel} WIB` };
}

export default function EventsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const ticketQrRef = useRef<HTMLDivElement>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [myEvents, setMyEvents] = useState<MyParticipation[]>([]);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<MyParticipation | null>(null);
  const [currentUser, setCurrentUser] = useState<StoredUser>({ id: "" });
  const [redirectingAdmin, setRedirectingAdmin] = useState(false);

  const [activeTab, setActiveTab] = useState<VolunteerTab>("explore");
  const [searchQuery, setSearchQuery] = useState("");
  const [exploreFilter, setExploreFilter] = useState<ExploreFilter>("ALL");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    let parsedRole = "CITIZEN";
    if (userStr) {
      try {
        const parsed = JSON.parse(userStr);
        parsedRole = parsed?.role || "CITIZEN";
        setCurrentUser({
          id: parsed?.id || "",
          name: parsed?.name || "Warga EcoHub",
          role: parsedRole,
        });
      } catch {
        // ignore invalid stored user
      }
    }

    if (parsedRole === "ADMIN_RW" || parsedRole === "SUPER_ADMIN") {
      setRedirectingAdmin(true);
      setLoading(false);
      router.replace("/admin");
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("token");
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

        const [evRes, myRes] = await Promise.all([
          fetch(`${API}/api/events`),
          token ? fetch(`${API}/api/events/my`, { headers }).catch(() => null) : null,
        ]);

        const evData = await safeFetchJson(evRes);
        if (evData.success) setEvents(evData.data?.events || []);

        if (myRes?.ok) {
          const myData = await safeFetchJson(myRes);
          if (myData.success) setMyEvents(myData.data || []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [router]);

  const backHref = useMemo(() => {
    if (currentUser.role === "ADMIN_RW" || currentUser.role === "SUPER_ADMIN") return "/admin";
    if (currentUser.role === "B2B_BUYER") return "/b2b";
    return "/dashboard";
  }, [currentUser.role]);

  const joinedEventIds = useMemo(() => new Set(myEvents.map((m) => m.event_id)), [myEvents]);
  const attendedEvents = useMemo(() => myEvents.filter((m) => m.status === "ATTENDED"), [myEvents]);
  const totalVolunteerPoints = useMemo(
    () => attendedEvents.reduce((sum, m) => sum + (m.event?.reward_points || 0), 0),
    [attendedEvents]
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const isJoined = joinedEventIds.has(ev.id);
      if (exploreFilter === "AVAILABLE" && isJoined) return false;
      if (exploreFilter === "JOINED" && !isJoined) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${ev.title} ${ev.location} ${ev.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, joinedEventIds, exploreFilter, searchQuery]);

  const handleJoin = async (eventId: string) => {
    if (currentUser.role === "ADMIN_RW" || currentUser.role === "SUPER_ADMIN") {
      router.replace("/admin");
      return;
    }
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }

    setJoiningId(eventId);
    setMessage(null);

    try {
      const res = await fetch(`${API}/api/events/${eventId}/join`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeFetchJson(res);

      if (data.success) {
        const successMsg = data.message || "Berhasil mendaftar event!";
        setMessage({ type: "success", text: successMsg });
        toast.success("RSVP Berhasil!", successMsg);
        setMyEvents((prev) => [data.data, ...prev]);
        setEvents((prev) =>
          prev.map((ev) =>
            ev.id === eventId
              ? {
                  ...ev,
                  _count: {
                    participants: (ev._count?.participants || 0) + 1,
                  },
                }
              : ev
          )
        );
        setSelectedTicket(data.data);
      } else {
        const errMsg = data.message || "Gagal mendaftar event.";
        setMessage({ type: "error", text: errMsg });
        toast.error("Gagal RSVP", errMsg);
      }
    } catch {
      setMessage({ type: "error", text: "Terjadi kesalahan koneksi" });
      toast.error("Gangguan Koneksi", "Gagal menghubungi server.");
    } finally {
      setJoiningId(null);
    }
  };

  const handlePrintTicket = (participation: MyParticipation, isParticipationSlip = false) => {
    const win = window.open("", "_blank");
    if (!win) {
      toast.info("Popup Diblokir", "Izinkan pop-up browser untuk mencetak tiket/bukti partisipasi.");
      return;
    }
    const qrMarkup = !isParticipationSlip ? ticketQrRef.current?.querySelector("svg")?.outerHTML || "" : "";
    const { dateLabel, timeLabel } = formatWibDateTime(participation.event.date);
    const holderName = currentUser.name || "Relawan EcoHub";
    const statusLabel = participation.status === "ATTENDED" ? "HADIR TERVERIFIKASI" : "TERDAFTAR (SIAP SCAN)";

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${isParticipationSlip ? "Bukti_Partisipasi" : "Tiket_Event"}_${escapeHtml(participation.event.title)}_EcoHub</title>
          <style>
            @page { size: A5 portrait; margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; background: #f8fafc; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .card { border: 2px solid #059669; border-radius: 18px; overflow: hidden; background: #ffffff; }
            .head { background: linear-gradient(135deg, #059669, #0f766e); color: #ffffff; padding: 18px 20px; }
            .body { padding: 20px; space-y: 12px; }
            .pill { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: bold; background: rgba(255,255,255,0.2); color: #fff; }
            .divider { border-top: 2px dashed #cbd5e1; margin: 16px 0; }
            .meta { font-size: 13px; line-height: 1.7; color: #334155; }
            .qr-box { text-align: center; padding: 14px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; }
          </style>
        </head>
        <body onload="window.print();">
          <div class="card">
            <div class="head">
              <span class="pill">ECO HUB VOLUNTEER PASS · ${escapeHtml(statusLabel)}</span>
              <h2 style="margin:10px 0 4px 0;font-size:20px;">${escapeHtml(participation.event.title)}</h2>
              <div style="font-size:12px;opacity:0.9;">Reward Kehadiran: +${participation.event.reward_points} Eco-Points</div>
            </div>
            <div class="body">
              <div class="meta">
                <strong>Nama Relawan:</strong> ${escapeHtml(holderName)}<br/>
                <strong>Jadwal:</strong> ${escapeHtml(dateLabel)} · ${escapeHtml(timeLabel)}<br/>
                <strong>Lokasi:</strong> ${escapeHtml(participation.event.location)}
              </div>
              <div class="divider"></div>
              ${
                isParticipationSlip
                  ? `<div style="padding:14px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:13px;text-align:center;">
                      <strong>TERVERIFIKASI HADIR</strong><br/>
                      Terima kasih telah berkontribusi dalam aksi komunitas Eco Hub dan memperoleh <strong>+${participation.event.reward_points} Eco-Points</strong>.
                    </div>`
                  : `<div class="qr-box">
                      ${qrMarkup}
                      <div style="font-size:11px;color:#475569;margin-top:8px;">Tunjukkan QR Code ini kepada Admin Pos RW saat registrasi ulang di lokasi.</div>
                    </div>`
              }
            </div>
          </div>
        </body>
      </html>
    `);
    win.document.close();
  };

  if (redirectingAdmin) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm font-semibold text-muted-foreground">Mengalihkan ke Admin Panel...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-10">
      {/* Header */}
      <header className="sticky top-0 z-50 px-4 sm:px-6 h-16 flex items-center gap-3 border-b border-border bg-card/95 backdrop-blur-md">
        <Link href={backHref}>
          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Kembali">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="font-heading font-bold text-base sm:text-lg text-foreground block">
              Volunteer Hub
            </span>
            <span className="text-[11px] text-muted-foreground hidden sm:block">
              Aksi Nyata Komunitas &amp; Edukasi Daur Ulang
            </span>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          <ThemeToggle />
          <NotificationBell />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 sm:py-8 max-w-6xl space-y-6">
        {/* Hero Banner + Personal Volunteer Stats */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 p-6 sm:p-8 text-white shadow-lg shadow-emerald-900/15">
          <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 left-10 w-56 h-56 rounded-full bg-amber-300/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-sm text-white text-xs font-bold uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Gerakan Relawan Eco Hub
              </span>
              <h1 className="text-3xl sm:text-4xl font-heading font-black tracking-tight">
                Ikut Aksi, Raih Poin!
              </h1>
              <p className="text-sm text-emerald-50/90 leading-relaxed">
                Bergabunglah dalam kerja bakti lingkungan, bank sampah keliling, dan workshop edukasi di RW kamu. Tunjukkan QR Tiket di lokasi untuk meraih bonus Eco-Points!
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 bg-slate-950/25 backdrop-blur-md border border-white/20 rounded-2xl p-4 shrink-0">
              <div className="text-center px-2">
                <p className="text-xl sm:text-2xl font-black text-white">{myEvents.length}</p>
                <p className="text-[10px] sm:text-[11px] text-emerald-100 font-semibold">Terdaftar</p>
              </div>
              <div className="text-center px-2 border-x border-white/15">
                <p className="text-xl sm:text-2xl font-black text-amber-300">{attendedEvents.length}</p>
                <p className="text-[10px] sm:text-[11px] text-emerald-100 font-semibold">Hadir</p>
              </div>
              <div className="text-center px-2">
                <p className="text-xl sm:text-2xl font-black text-emerald-200">+{totalVolunteerPoints}</p>
                <p className="text-[10px] sm:text-[11px] text-emerald-100 font-semibold">Poin Diraih</p>
              </div>
            </div>
          </div>
        </div>

        {/* In-Page Navigation Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("explore")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                activeTab === "explore"
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              <Calendar className="h-4 w-4" />
              <span>Jelajahi Kegiatan</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === "explore" ? "bg-white/20 text-white" : "bg-muted text-foreground"
                }`}
              >
                {events.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("tickets")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                activeTab === "tickets"
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              <Ticket className="h-4 w-4" />
              <span>Tiket &amp; Riwayat Saya</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  activeTab === "tickets" ? "bg-white/20 text-white" : "bg-muted text-foreground"
                }`}
              >
                {myEvents.length}
              </span>
            </button>
          </div>

          {activeTab === "explore" && (
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Cari judul kegiatan / lokasi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 text-xs rounded-xl bg-card"
              />
            </div>
          )}
        </div>

        {/* Message Banner */}
        {message && (
          <div
            className={`p-4 rounded-2xl text-sm font-medium flex items-center justify-between gap-2 ${
              message.type === "success"
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                : "bg-destructive/10 text-destructive border border-destructive/20"
            }`}
          >
            <div className="flex items-center gap-2">
              {message.type === "success" ? <Check className="h-5 w-5 shrink-0" /> : <X className="h-5 w-5 shrink-0" />}
              <span>{message.text}</span>
            </div>
            <button type="button" onClick={() => setMessage(null)} className="opacity-70 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TAB 1: EXPLORE EVENTS */}
        {activeTab === "explore" && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { id: "ALL", label: "Semua Kegiatan" },
                  { id: "AVAILABLE", label: "Belum Terdaftar" },
                  { id: "JOINED", label: "Sudah Saya Ikuti" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setExploreFilter(pill.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    exploreFilter === pill.id
                      ? "bg-emerald-600 text-white"
                      : "bg-card border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="flex justify-center py-16">
                <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="bg-card rounded-2xl p-12 text-center border border-border space-y-2">
                <Users className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
                <p className="font-bold text-foreground text-lg">
                  {events.length === 0 ? "Belum Ada Kegiatan Mendatang" : "Tidak Ada Kegiatan yang Cocok"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {events.length === 0
                    ? "Kegiatan volunteer terbaru di RW akan tampil di sini."
                    : "Ubah kata kunci pencarian atau pilih filter lain."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredEvents.map((ev) => {
                  const isJoined = joinedEventIds.has(ev.id);
                  const myParticipation = myEvents.find((m) => m.event_id === ev.id);
                  const isAttended = myParticipation?.status === "ATTENDED";
                  const participantsCount = ev._count?.participants || 0;
                  const maxAttendees = ev.max_attendees || null;
                  const isFull = Boolean(maxAttendees && participantsCount >= maxAttendees);
                  const capacityPct = maxAttendees
                    ? Math.min(100, Math.round((participantsCount / maxAttendees) * 100))
                    : 0;
                  const countdown = getEventCountdownLabel(ev.date);
                  const { dateLabel, timeLabel } = formatWibDateTime(ev.date);
                  const theme = getEventTheme(ev.title);
                  const ThemeIcon = theme.Icon;

                  return (
                    <div
                      key={ev.id}
                      className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md transition-all"
                    >
                      <div>
                        {/* Cover Banner */}
                        <div className="relative h-36 sm:h-40 w-full overflow-hidden">
                          {ev.banner_url ? (
                            <>
                              <img
                                src={ev.banner_url}
                                alt={ev.title}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-slate-950/20" />
                            </>
                          ) : (
                            <div
                              className={`w-full h-full bg-gradient-to-br ${theme.gradient} p-5 flex flex-col justify-end relative`}
                            >
                              <ThemeIcon className="w-24 h-24 text-white/10 absolute -right-3 -bottom-3 rotate-12 pointer-events-none" />
                            </div>
                          )}

                          {/* Top Overlay Badges */}
                          <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/60 backdrop-blur-md text-white text-[11px] font-bold border border-white/15">
                              <Clock className="w-3 h-3 text-amber-300" />
                              {countdown}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black shadow-sm">
                                <Award className="w-3 h-3" /> +{ev.reward_points} Pts
                              </span>
                            </div>
                          </div>

                          {/* Bottom Banner Label + Status */}
                          <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-white/90 bg-white/15 backdrop-blur-sm px-2.5 py-0.5 rounded-full">
                              {theme.label}
                            </span>

                            {isJoined ? (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                  isAttended
                                    ? "bg-emerald-400 text-slate-950"
                                    : "bg-sky-400 text-slate-950"
                                }`}
                              >
                                {isAttended ? "✓ Hadir Terverifikasi" : "✓ Terdaftar"}
                              </span>
                            ) : isFull ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500 text-white">
                                Kuota Penuh
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Card Body */}
                        <div className="p-5 sm:p-6 space-y-3">
                          <h3 className="font-heading font-bold text-lg text-foreground leading-snug">
                            {ev.title}
                          </h3>
                          {ev.description && (
                            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                              {ev.description}
                            </p>
                          )}

                          <div className="space-y-2 text-xs text-muted-foreground pt-3 border-t border-border">
                            <div className="flex items-center gap-2">
                              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                              <span className="font-medium text-foreground">
                                {dateLabel} · {timeLabel}
                              </span>
                            </div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2">
                                <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                                <span>{ev.location}</span>
                              </div>
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.location)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                              >
                                <Navigation className="w-3 h-3" /> Maps
                              </a>
                            </div>

                            {/* Capacity Progress Bar */}
                            <div className="pt-1 space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-semibold">
                                  <Users className="h-3.5 w-3.5 text-primary" />
                                  {participantsCount}
                                  {maxAttendees ? ` / ${maxAttendees} Peserta` : " Peserta Terdaftar"}
                                </span>
                                {maxAttendees && (
                                  <span
                                    className={`font-bold ${
                                      isFull
                                        ? "text-rose-600 dark:text-rose-400"
                                        : capacityPct >= 85
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-emerald-600 dark:text-emerald-400"
                                    }`}
                                  >
                                    {isFull ? "Penuh" : `Sisa ${maxAttendees - participantsCount} slot`}
                                  </span>
                                )}
                              </div>
                              {maxAttendees && (
                                <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      isFull
                                        ? "bg-rose-500"
                                        : capacityPct >= 85
                                        ? "bg-amber-500"
                                        : "bg-emerald-500"
                                    }`}
                                    style={{ width: `${capacityPct}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-2">
                        {isJoined ? (
                          <Button
                            variant="outline"
                            className="w-full font-bold gap-2 text-primary border-primary/30 rounded-xl h-10"
                            onClick={() => setSelectedTicket(myParticipation!)}
                          >
                            <Ticket className="h-4 w-4" /> Lihat Tiket Presensi
                          </Button>
                        ) : (
                          <Button
                            className="w-full font-bold gap-2 rounded-xl h-10"
                            onClick={() => handleJoin(ev.id)}
                            disabled={joiningId === ev.id || isFull}
                          >
                            {joiningId === ev.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : isFull ? (
                              "Kuota Penuh"
                            ) : (
                              <>
                                <CheckCircle2 className="h-4 w-4" /> Ikut Serta (RSVP)
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MY TICKETS & HISTORY */}
        {activeTab === "tickets" && (
          <div className="bg-card rounded-2xl border border-border shadow-sm p-5 sm:p-6 space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-heading font-bold text-lg text-foreground flex items-center gap-2">
                  <Ticket className="h-5 w-5 text-primary" /> Tiket &amp; Riwayat Partisipasi Saya
                </h2>
                <p className="text-xs text-muted-foreground">
                  Tunjukkan QR tiket kepada Admin RW di lokasi kegiatan untuk mencatat presensi dan poin.
                </p>
              </div>
            </div>

            {myEvents.length === 0 ? (
              <div className="text-center py-12 space-y-3">
                <Ticket className="h-12 w-12 text-muted-foreground mx-auto" />
                <p className="text-sm text-muted-foreground">
                  Kamu belum mendaftar ke kegiatan volunteer mana pun.
                </p>
                <Button size="sm" onClick={() => setActiveTab("explore")} className="rounded-xl font-bold">
                  Jelajahi Kegiatan Sekarang
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {myEvents.map((item) => {
                  const isAttended = item.status === "ATTENDED";
                  const { dateLabel, timeLabel } = formatWibDateTime(item.event.date);
                  return (
                    <div
                      key={item.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                              isAttended
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                                : "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25"
                            }`}
                          >
                            {isAttended ? `✓ Hadir · +${item.event.reward_points} Poin` : "Siap Scan QR"}
                          </span>
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                            Reward +{item.event.reward_points} pts
                          </span>
                        </div>
                        <p className="font-heading font-bold text-base text-foreground">{item.event.title}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-primary" /> {dateLabel} · {timeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-primary" /> {item.event.location}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedTicket(item)}
                          className="rounded-xl text-xs font-bold gap-1.5"
                        >
                          <Ticket className="w-3.5 h-3.5 text-primary" /> Buka Tiket QR
                        </Button>
                        {isAttended && (
                          <Button
                            size="sm"
                            onClick={() => handlePrintTicket(item, true)}
                            className="rounded-xl text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Printer className="w-3.5 h-3.5" /> Cetak Bukti Partisipasi
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Digital Boarding-Pass QR Ticket Modal */}
      {selectedTicket && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedTicket(null)}
        >
          <div
            className="bg-card text-card-foreground rounded-3xl border border-border max-w-sm w-full overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Boarding Pass Top Header */}
            <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-700 p-5 text-white relative">
              <button
                onClick={() => setSelectedTicket(null)}
                className="absolute top-4 right-4 text-white/80 hover:text-white bg-white/15 hover:bg-white/25 p-1.5 rounded-full transition-colors"
                aria-label="Tutup Tiket"
              >
                <X className="h-4 w-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider">
                <ShieldCheck className="w-3 h-3" />
                {selectedTicket.status === "ATTENDED" ? "Hadir Terverifikasi" : "Tiket Presensi Digital"}
              </span>
              <h3 className="font-heading font-black text-lg leading-snug mt-2 pr-6">
                {selectedTicket.event.title}
              </h3>
              <p className="text-xs text-emerald-100 mt-1">
                {formatWibDateTime(selectedTicket.event.date).dateLabel} ·{" "}
                {formatWibDateTime(selectedTicket.event.date).timeLabel}
              </p>
            </div>

            {/* Ticket Details */}
            <div className="px-5 pt-4 pb-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Relawan</span>
                <span className="font-bold text-foreground truncate">{currentUser.name || "Warga EcoHub"}</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-muted-foreground shrink-0">Lokasi</span>
                <span className="font-semibold text-foreground text-right">{selectedTicket.event.location}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Bonus Kehadiran</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400">
                  +{selectedTicket.event.reward_points} Eco-Points
                </span>
              </div>
            </div>

            {/* Perforated Divider */}
            <div className="relative flex items-center my-1">
              <div className="w-4 h-8 bg-slate-950/75 rounded-r-full -ml-1 border-r border-border" />
              <div className="flex-1 border-t-2 border-dashed border-border mx-1" />
              <div className="w-4 h-8 bg-slate-950/75 rounded-l-full -mr-1 border-l border-border" />
            </div>

            {/* QR Section */}
            <div className="p-5 pt-2 text-center space-y-3">
              <div
                ref={ticketQrRef}
                className="bg-white p-3.5 rounded-2xl border border-slate-200 inline-block shadow-sm"
              >
                <QRCodeSVG
                  value={JSON.stringify({ event_id: selectedTicket.event_id, citizen_id: currentUser.id })}
                  size={156}
                  fgColor="#059669"
                  level="H"
                />
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Tunjukkan QR ini ke Admin RW saat tiba di lokasi untuk mencatat presensi &amp; mengklaim +{selectedTicket.event.reward_points} poin.
              </p>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handlePrintTicket(selectedTicket, false)}
                  className="rounded-xl text-xs font-bold gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-primary" /> Cetak Tiket
                </Button>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedTicket.event.location)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button type="button" variant="outline" className="w-full rounded-xl text-xs font-bold gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-sky-500" /> Rute Maps
                  </Button>
                </a>
              </div>

              <Button
                variant="secondary"
                className="w-full rounded-xl font-bold text-xs"
                onClick={() => setSelectedTicket(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
