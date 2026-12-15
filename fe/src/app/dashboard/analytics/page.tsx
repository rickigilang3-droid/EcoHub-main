"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  TreePine,
  Wind,
  Droplets,
  Fuel,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { AnimatedCounter } from "@/components/ui/animated-counter";
import {
  EcoAreaChart,
  EcoDonutChart,
  type CategoryBreakdownItem,
  type MonthlyTrendItem,
} from "@/components/ui/eco-charts";
import { safeFetchJson } from "@/lib/api";
import { ACTIVE_RW } from "@/lib/rw-stations";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface CommunityAnalytics {
  total_weight_kg: number;
  total_citizens: number;
  total_points?: number;
  impact_equivalents?: {
    trees_saved?: number;
    carbon_saved_kg?: number;
    plastic_saved_kg?: number;
    biofuel_liters?: number;
  };
  monthly_trend?: MonthlyTrendItem[];
  category_breakdown?: CategoryBreakdownItem[];
}

export default function CitizenAnalyticsPage() {
  const [analytics, setAnalytics] = useState<CommunityAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/analytics/community?rw=${ACTIVE_RW}`)
      .then(safeFetchJson)
      .then((res) => {
        if (res.success && res.data) {
          setAnalytics(res.data);
        } else {
          setError(res.message || "Statistik belum dapat dimuat.");
        }
      })
      .catch(() => setError(`Gangguan koneksi saat memuat statistik RW ${ACTIVE_RW}.`))
      .finally(() => setLoading(false));
  }, []);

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
            <BarChart3 className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading font-bold text-base sm:text-lg truncate">
              Statistik Daur Ulang RW {ACTIVE_RW}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <NotificationBell />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 sm:py-8 max-w-6xl space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-9 w-9 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-6 text-center text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
            {error}
          </div>
        ) : analytics && (
          <>
            <div className="bg-card rounded-2xl border border-border p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="font-heading font-bold text-lg text-foreground">
                    Dampak Lingkungan Komunitas RW {ACTIVE_RW}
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
          </>
        )}
      </main>
    </div>
  );
}
