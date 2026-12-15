"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CheckCircle, Package, ArrowRight, Home, Store, MapPin } from "lucide-react";
import { ACTIVE_RW, getRwStation } from "@/lib/rw-stations";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

export default function CheckoutSuccessPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [voucherCodes, setVoucherCodes] = useState<{ product_name: string; code: string }[]>([]);
  const [totalPointsUsed, setTotalPointsUsed] = useState(0);
  const [totalDuePaid, setTotalDuePaid] = useState(0);
  const [paymentMethodLabel, setPaymentMethodLabel] = useState("Tunai / Non-Tunai");
  const [remainingEcoPoints, setRemainingEcoPoints] = useState<number | null>(null);
  const [isVoucherRedemption, setIsVoucherRedemption] = useState(false);
  const [isSelfPickup, setIsSelfPickup] = useState(false);
  const [pickupStation, setPickupStation] = useState<{
    code?: string;
    station_name?: string;
    address?: string;
  } | null>(null);

  useEffect(() => {
    const storedResult = sessionStorage.getItem("ecohub_checkout_result");
    if (!storedResult) {
      setOrderNumber(`ECO-${Math.random().toString(36).substring(2, 10).toUpperCase()}`);
      return;
    }

    try {
      const result = JSON.parse(storedResult);
      const ptsUsed = result.summary?.total_points_used || 0;
      const cashDue = result.summary?.total_due_idr || 0;
      const rawMethod = String(result.payment_method || (cashDue === 0 ? "ECO_POINTS" : "QRIS")).toUpperCase();
      const baseMethodName =
        rawMethod === "TUNAI"
          ? "Tunai / COD"
          : rawMethod === "TRANSFER"
          ? "Transfer Bank / VA"
          : rawMethod === "EWALLET"
          ? "E-Wallet Simulasi"
          : rawMethod === "ECO_POINTS"
          ? "100% Eco-Points"
          : "QRIS";
      const label = ptsUsed > 0 && cashDue > 0 ? `Split Eco-Points + ${baseMethodName}` : baseMethodName;

      setOrderNumber(result.checkout_reference || `ECO-${Math.random().toString(36).substring(2, 10).toUpperCase()}`);
      setVoucherCodes(result.voucher_codes || []);
      setTotalPointsUsed(ptsUsed);
      setTotalDuePaid(cashDue);
      setPaymentMethodLabel(label);
      setRemainingEcoPoints(typeof result.remaining_eco_points === "number" ? result.remaining_eco_points : null);
      setIsVoucherRedemption((result.voucher_codes || []).length > 0 && cashDue === 0);
      const selfPickup =
        result.delivery_method === "SELF_PICKUP"
        || Boolean(result.orders?.some((o: { courier?: string | null }) => String(o?.courier || "").toUpperCase() === "SELF_PICKUP"));
      setIsSelfPickup(selfPickup);
      if (selfPickup) {
        const fallbackStation = getRwStation(ACTIVE_RW);
        setPickupStation(
          result.pickup_station || {
            code: fallbackStation.rw,
            station_name: fallbackStation.name,
            address: fallbackStation.address,
          }
        );
      }
    } catch (error) {
      console.error("Gagal membaca ringkasan checkout", error);
      setOrderNumber(`ECO-${Math.random().toString(36).substring(2, 10).toUpperCase()}`);
    }
  }, []);

  useGSAP(() => {
    const tl = gsap.timeline();
    
    tl.from(".success-icon", {
      scale: 0,
      rotation: -180,
      opacity: 0,
      duration: 0.8,
      ease: "back.out(1.7)"
    });
    
    tl.from(".success-text > *", {
      y: 20,
      opacity: 0,
      duration: 0.5,
      stagger: 0.1,
      ease: "power2.out"
    }, "-=0.3");
    
    tl.from(".success-card", {
      y: 30,
      opacity: 0,
      duration: 0.5,
      ease: "power2.out"
    }, "-=0.2");
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-8">
        <div className="success-icon w-32 h-32 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto border-8 border-emerald-500/20">
          <CheckCircle className="w-16 h-16 text-emerald-500" />
        </div>
        
        <div className="success-text space-y-3">
          <h1 className="text-3xl font-heading font-black text-foreground">
            {isVoucherRedemption ? "Penukaran Berhasil!" : "Pesanan Berhasil!"}
          </h1>
          <p className="text-muted-foreground font-medium text-lg">
            Pembayaran dan kode yang ditampilkan merupakan simulasi untuk demo Eco Hub.
          </p>
        </div>

        <div className="success-card bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm text-left">
          <div className="flex items-center gap-3 mb-4 text-emerald-500">
            <Package className="w-5 h-5" />
            <span className="font-bold">Detail Pesanan</span>
          </div>
          
          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-muted-foreground">Nomor Pesanan</span>
              <span className="font-bold text-foreground">{orderNumber}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-muted-foreground">Tanggal Pembelian</span>
              <span className="font-bold text-foreground">
                {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-muted-foreground">Metode Pembayaran</span>
              <span className="font-bold text-foreground">{paymentMethodLabel}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-muted-foreground">Bayar Tunai / Non-Tunai</span>
              <span className="font-bold text-foreground">Rp {totalDuePaid.toLocaleString("id-ID")}</span>
            </div>
            <div className={`flex justify-between ${remainingEcoPoints !== null ? "border-b border-slate-100 dark:border-slate-800 pb-3" : "pb-1"}`}>
              <span className="text-muted-foreground">Eco-Points digunakan</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">-{totalPointsUsed.toLocaleString("id-ID")} pts</span>
            </div>
            {remainingEcoPoints !== null && (
              <div className="flex justify-between pb-1">
                <span className="text-muted-foreground">Sisa Saldo Eco-Points</span>
                <span className="font-bold text-primary">{remainingEcoPoints.toLocaleString("id-ID")} pts</span>
              </div>
            )}
          </div>
          {isSelfPickup && (
            <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-left space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-xs uppercase tracking-wide">
                <Store className="w-4 h-4" /> Ambil Pesanan Sendiri di Pos RW
              </div>
              <p className="text-sm font-bold text-foreground">
                {pickupStation?.station_name || getRwStation(ACTIVE_RW).name}
              </p>
              <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                <span>{pickupStation?.address || getRwStation(ACTIVE_RW).address}</span>
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-200 pt-1">
                Pantau status di menu <strong>Riwayat Pesanan</strong>. Datang ke pos setelah status berubah menjadi <strong>Siap Diambil di Pos RW</strong>.
              </p>
            </div>
          )}
          {voucherCodes.length > 0 && (
            <div className="success-card space-y-3 rounded-3xl border border-blue-200 bg-blue-50 p-6 text-left dark:border-blue-900/50 dark:bg-blue-950/20">
              <h2 className="font-bold text-blue-800 dark:text-blue-200">Kode voucher simulasi</h2>
              {voucherCodes.map((voucher) => (
                <div key={voucher.code} className="rounded-xl bg-white/80 p-3 dark:bg-slate-900/70">
                  <p className="text-sm font-semibold">{voucher.product_name}</p>
                  <p className="font-mono text-lg font-black tracking-wider">{voucher.code}</p>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Kode hanya berlaku untuk demonstrasi. Kode ini tidak dapat ditukarkan di layanan e-wallet, operator seluler, atau PLN sebenarnya.
              </p>
            </div>
          )}
        </div>

        <div className="success-text flex flex-col gap-3 pt-4">
          {isSelfPickup && (
            <Link href="/dashboard/history?tab=orders">
              <Button className="w-full h-14 rounded-xl text-md font-bold shadow-lg shadow-emerald-600/20 bg-emerald-600 hover:bg-emerald-700 text-white">
                <Store className="mr-2 w-4 h-4" /> Pantau Status Pengambilan
              </Button>
            </Link>
          )}
          <Link href="/dashboard">
            <Button className="w-full h-14 rounded-xl text-md font-bold shadow-lg shadow-primary/20">
              Lihat Dashboard <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </Link>
          <Link href="/marketplace">
            <Button variant="outline" className="w-full h-14 rounded-xl text-md font-bold">
              <Home className="mr-2 w-4 h-4" /> Kembali ke Katalog
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
