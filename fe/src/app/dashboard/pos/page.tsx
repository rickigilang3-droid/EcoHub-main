"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  MapPin,
  AlertTriangle,
  Building2,
  Navigation,
  ArrowUpRight,
  Clock,
  Scale,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { safeFetchJson } from "@/lib/api";
import { ACTIVE_RW, getRwStation } from "@/lib/rw-stations";

const EcoGisMap = dynamic(() => import("@/components/eco-gis-map"), { ssr: false });

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function PosRwPage() {
  const [userRole, setUserRole] = useState<string>("CITIZEN");
  const [liveWeightKg, setLiveWeightKg] = useState<number | null>(null);
  const station = getRwStation(ACTIVE_RW);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("user");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.role) setUserRole(parsed.role);
      }
    } catch {
      // ignore storage errors
    }

    fetch(`${API}/api/b2b/waste-stock?rw=${ACTIVE_RW}`)
      .then(safeFetchJson)
      .then((res) => {
        if (res.success && typeof res.data?.summary?.total_weight_kg === "number") {
          setLiveWeightKg(res.data.summary.total_weight_kg);
        }
      })
      .catch(() => {
        // fallback to station baseline
      });
  }, []);

  const currentKg = liveWeightKg ?? station.current_stock_kg;
  const capacityPct = station.capacity_kg > 0
    ? Math.round((currentKg / station.capacity_kg) * 1000) / 10
    : 0;
  const isNearFull = capacityPct >= 85;
  const isOverCapacity = currentKg > station.capacity_kg;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-24 md:pb-12">
      <header className="sticky top-0 z-50 px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-card">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard">
            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Kembali ke Dashboard">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading font-bold text-base sm:text-lg truncate">
              Pos &amp; Peta GIS RW {ACTIVE_RW}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <NotificationBell />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 sm:py-8 max-w-6xl space-y-6">
        {isNearFull && (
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
                  Kapasitas Gudang RW {ACTIVE_RW} {isOverCapacity ? "Melebihi Kapasitas" : "Hampir Penuh"} ({currentKg} / {station.capacity_kg} kg · {capacityPct}%)
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                  {isOverCapacity
                    ? `Stok melebihi kapasitas. Prioritaskan pickup B2B di ${station.name}.`
                    : `Prioritas pickup B2B aktif agar ruang penyimpanan ${station.name} tetap tersedia.`}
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

        {/* Quick Pos Info Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 shadow-xs">
            <Clock className="h-5 w-5 text-primary shrink-0" />
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground">Jadwal Setor Warga</p>
              <p className="text-sm font-bold text-foreground">{station.schedule}</p>
            </div>
          </div>
          <div className="bg-card border border-border rounded-2xl p-4 flex items-center gap-3 shadow-xs">
            <Scale className={`h-5 w-5 shrink-0 ${isNearFull ? "text-rose-500" : "text-emerald-500"}`} />
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground">Okupansi Gudang RW {ACTIVE_RW}</p>
              <p className="text-sm font-bold text-foreground">
                {currentKg} / {station.capacity_kg} kg ({capacityPct}%)
              </p>
            </div>
          </div>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(station.address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-card border border-border hover:border-primary/40 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs transition-colors"
          >
            <div className="flex items-center gap-3">
              <Navigation className="h-5 w-5 text-sky-500 shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">Navigasi Lokasi Pos</p>
                <p className="text-sm font-bold text-primary">Buka Rute Google Maps</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-primary shrink-0" />
          </a>
        </div>

        <EcoGisMap userRw={ACTIVE_RW} userRole={userRole} />
      </main>
    </div>
  );
}
