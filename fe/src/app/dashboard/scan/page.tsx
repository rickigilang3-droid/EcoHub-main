"use client";

import Link from "next/link";
import { ArrowLeft, MapPin, Recycle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { ACTIVE_RW } from "@/lib/rw-stations";

export default function CitizenScanPage() {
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
            <Recycle className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading font-bold text-base sm:text-lg truncate">Panduan Setor Sampah</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/dashboard/pos">
            <Button variant="outline" size="sm" className="rounded-xl gap-1.5 text-xs font-bold">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Pos RW {ACTIVE_RW}</span>
            </Button>
          </Link>
          <ThemeToggle />
          <NotificationBell />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 sm:py-8 max-w-4xl space-y-6">
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-2 text-primary">
              <Recycle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-lg font-bold text-foreground">Pemindai AI sementara dinonaktifkan</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Setoran tetap dapat dilakukan di Pos RW {ACTIVE_RW}. Petugas akan memilih kategori, menimbang sampah, dan memvalidasi poin.
              </p>
            </div>
          </div>
          <ol className="mt-5 space-y-3 text-sm text-foreground">
            <li><strong>1.</strong> Pilah sampah berdasarkan jenis material.</li>
            <li><strong>2.</strong> Bawa sampah ke Pos RW sesuai jadwal layanan.</li>
            <li><strong>3.</strong> Petugas mencatat kategori dan berat hasil timbangan.</li>
            <li><strong>4.</strong> Poin masuk setelah setoran divalidasi.</li>
          </ol>
          <Link href="/dashboard" className="mt-5 inline-flex">
            <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold">
              Kembali ke Dashboard
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}
