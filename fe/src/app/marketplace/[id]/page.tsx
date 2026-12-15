"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, ShoppingBag, TreePine, Droplets, Minus, Plus, AlertCircle, CheckCircle2, Leaf, ShieldCheck } from "lucide-react";
import { safeFetchJson } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { ECO_POINT_VALUE_IDR, isFullRedemptionAllowed, pointsRequiredForIdr, pointsToIdr } from "@/lib/eco-points";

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
  category: string;
  carbon_saved_kg: number;
  plastic_saved_kg: number;
  eco_badge_desc: string;
  impact_desc: string;
  seller?: {
    name: string;
  };
  user_quota?: {
    groceryRemainingThisWeek: number;
    groceryLimitPerWeek: number;
    voucherRemainingThisMonth: number;
    voucherLimitPerMonth: number;
  };
}

interface User {
  id: string;
  points: number;
}

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  
  const [product, setProduct] = useState<Product | null>(null);
  const [userPoints, setUserPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [quantity, setQuantity] = useState(1);
  const [pointsUsed, setPointsUsed] = useState(0);
  const [redeemFull, setRedeemFull] = useState(false);
  const [orderStatus, setOrderStatus] = useState<{type: 'success' | 'error', message: string} | null>(null);
  const [isOrdering, setIsOrdering] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("token");
        const headers: HeadersInit = {
          "Content-Type": "application/json"
        };
        if (token) headers["Authorization"] = `Bearer ${token}`;

        // Fetch product
        const prodRes = await fetch(`${API_URL}/api/products/${id}`, { headers });
        const prodData = await safeFetchJson(prodRes);
        
        if (!prodRes.ok || !prodData.success) {
          throw new Error(prodData.message || "Failed to fetch product");
        }
        setProduct(prodData.data);
        setRedeemFull(false);

        // Fetch user points if logged in
        if (token) {
          const userRes = await fetch(`${API_URL}/api/users/me`, { headers });
          const userData = await safeFetchJson(userRes);
          if (userData.success) {
            setUserPoints(userData.data.eco_points ?? userData.data.points ?? 0);
          }
        }
      } catch (err: any) {
        setError(err.message || "Error connecting to server");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id, API_URL]);

  const { addToCart } = useCart();

  const handleCheckout = async () => {
    if (!product) return;
    
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }

    setIsOrdering(true);
    
    // Add item to cart with selected quantity and points
    const currentSubtotal = (product.price_idr ?? product.price ?? 0) * quantity;
    const subtotalPts = Math.floor(currentSubtotal / ECO_POINT_VALUE_IDR);
    const effectiveCap = (product.max_point_discount || 0) > 0
      ? product.max_point_discount * quantity
      : subtotalPts;
    const selectedPoints = redeemFull
      ? pointsRequiredForIdr(currentSubtotal)
      : Math.min(
          pointsUsed,
          effectiveCap,
          userPoints,
          subtotalPts,
        );
    addToCart(
      { ...product, price_idr: product.price_idr ?? product.price ?? 0 },
      quantity,
      selectedPoints,
      redeemFull,
    );
    
    // Redirect to checkout page so user can choose shipping & courier
    router.push("/checkout");
  };

  const formatIDR = (price: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(price);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex justify-center items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center pt-20 px-4 text-center">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h2 className="text-2xl font-bold mb-2">Terjadi Kesalahan</h2>
        <p className="text-foreground dark:text-foreground mb-6">{error || "Produk tidak ditemukan"}</p>
        <Button onClick={() => router.push("/marketplace")}>Kembali ke Marketplace</Button>
      </div>
    );
  }

  const productPrice = product.price_idr || product.price || 0;
  const subtotal = productPrice * quantity;
  const subtotalPts = Math.floor(subtotal / ECO_POINT_VALUE_IDR);
  const effectiveCap = (product.max_point_discount || 0) > 0
    ? product.max_point_discount * quantity
    : subtotalPts;
  const maxAllowedPoints = Math.min(
    effectiveCap,
    userPoints,
    subtotalPts,
  );
  const fullRedemptionAllowed = isFullRedemptionAllowed(product);
  const fullRedemptionPoints = pointsRequiredForIdr(subtotal);
  const effectivePointsUsed = redeemFull && fullRedemptionAllowed
    ? fullRedemptionPoints
    : Math.min(pointsUsed, maxAllowedPoints);
  const pointDiscount = redeemFull && fullRedemptionAllowed
    ? subtotal
    : Math.min(subtotal, pointsToIdr(effectivePointsUsed));
  const finalPrice = subtotal - pointDiscount;

  const remainingQuota =
    product.item_type === "GROCERY"
      ? product.user_quota?.groceryRemainingThisWeek
      : product.item_type === "VOUCHER"
      ? product.user_quota?.voucherRemainingThisMonth
      : undefined;
  const quotaExceeded = effectivePointsUsed > 0 && remainingQuota !== undefined && quantity > remainingQuota;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-inter pb-20">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 bg-card   border-b border-slate-200 dark:border-slate-800">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.push("/marketplace")}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <span className="font-heading font-bold text-lg text-foreground ">Detail Produk</span>
          </div>
          <ThemeToggle />
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          
          {/* Left Column: Image */}
          <div className="space-y-6">
            <div className="relative aspect-square bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden shadow-lg border border-slate-200/50 dark:border-slate-800/50">
              {product.image_url ? (
                <img 
                  src={product.image_url} 
                  alt={product.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=800&q=80';
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-secondary/20">
                  <Leaf className="w-32 h-32 text-primary/40" />
                </div>
              )}
              
              {product.eco_badge_desc && (
                <div className="absolute top-4 left-4 bg-primary text-white text-sm font-semibold px-4 py-2 rounded-full shadow-md flex items-center gap-2">
                  <Leaf className="w-4 h-4" />
                  {product.eco_badge_desc}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Info & Checkout */}
          <div className="space-y-8">
            <div>
              <h1 className="text-3xl sm:text-4xl font-heading font-bold text-foreground  mb-2">
                {product.name}
              </h1>
              <p className="text-primary font-semibold text-sm">
                Oleh {product.seller?.name || "Ricki Gilang Saputra"}
              </p>
            </div>

            <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatIDR(productPrice)}
              <span className="text-lg text-foreground dark:text-foreground font-normal ml-2">/ item</span>
            </div>

            <div className="prose dark:prose-invert max-w-none">
              <p className="text-foreground dark:text-foreground leading-relaxed">
                {product.description}
              </p>
            </div>

            {/* Eco Impact Section */}
            {(product.carbon_saved_kg > 0 || product.plastic_saved_kg > 0 || product.impact_desc) && (
              <div className="bg-gradient-to-r from-emerald-500/10 to-sky-500/10 border border-emerald-500/20 rounded-lg p-6 ">
                <h3 className="font-heading font-semibold text-lg text-foreground  mb-4 flex items-center gap-2">
                  <Leaf className="w-5 h-5 text-primary" />
                  Dampak Lingkungan
                </h3>
                
                <div className="flex flex-wrap gap-4 mb-4">
                  {product.carbon_saved_kg > 0 && (
                    <div className="flex items-center gap-2 bg-card  px-4 py-2 rounded-lg border border-emerald-500/20">
                      <div className="bg-emerald-100 dark:bg-emerald-900/50 p-2 rounded-full">
                        <TreePine className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <div className="text-xs text-foreground dark:text-foreground">Karbon Dicegah</div>
                        <div className="font-bold text-foreground ">{product.carbon_saved_kg} kg</div>
                      </div>
                    </div>
                  )}
                  {product.plastic_saved_kg > 0 && (
                    <div className="flex items-center gap-2 bg-card  px-4 py-2 rounded-lg border border-sky-500/20">
                      <div className="bg-sky-100 dark:bg-sky-900/50 p-2 rounded-full">
                        <Droplets className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                      </div>
                      <div>
                        <div className="text-xs text-foreground dark:text-foreground">Plastik Dicegah</div>
                        <div className="font-bold text-foreground ">{product.plastic_saved_kg} kg</div>
                      </div>
                    </div>
                  )}
                </div>

                {product.impact_desc && (
                  <p className="text-sm text-foreground dark:text-foreground italic border-l-2 border-primary pl-3">
                    "{product.impact_desc}"
                  </p>
                )}
              </div>
            )}

            {/* Checkout Card */}
            <Card className="bg-card   border-slate-200 dark:border-slate-800 rounded-lg shadow-sm">
              <CardContent className="p-6 sm:p-8 space-y-6">
                {/* Quantity */}
                {product.item_type !== "VOUCHER" && <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground ">Jumlah</span>
                  <div className="flex items-center gap-4 bg-slate-100 dark:bg-slate-800 rounded-full px-2 py-1">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 rounded-full" 
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                      disabled={quantity <= 1}
                    >
                      <Minus className="w-4 h-4" />
                    </Button>
                    <span className="w-6 text-center font-medium">{quantity}</span>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 rounded-full" 
                      onClick={() => setQuantity(q => Math.min(product.stock, q + 1))}
                      disabled={quantity >= product.stock}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>}

                {/* Eco Points & Split Payment */}
                <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-6">
                  {product.item_type === "VOUCHER" && (
                    <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 p-3 text-xs text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground">Voucher Digital Simulasi</p>
                      <p>
                        Bisa dibeli dengan <strong>Tunai, QRIS, Transfer/E-Wallet</strong>, <strong>Split Poin</strong>, atau <strong>100% Eco-Points</strong>. Kode hanya untuk demo Eco Hub.
                      </p>
                      {product.user_quota && (
                        <p className="text-blue-700 dark:text-blue-300 font-medium">
                          Kuota penukaran pakai poin bulan ini: {product.user_quota.voucherRemainingThisMonth}/{product.user_quota.voucherLimitPerMonth} voucher (beli 100% Tunai/QRIS tidak memotong kuota).
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="font-medium text-foreground ">Split / Pakai Eco-Points</span>
                    <span className="text-sm text-accent bg-accent/10 px-2 py-1 rounded-md font-medium">
                      Saldo: {userPoints.toLocaleString("id-ID")} Pts
                    </span>
                  </div>
                  {product.item_type === "GROCERY" && product.user_quota && (
                    <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                      Kuota sembako pakai poin: sisa {product.user_quota.groceryRemainingThisWeek}/{product.user_quota.groceryLimitPerWeek} item minggu ini (pembelian Tunai/QRIS bebas kuota).
                    </div>
                  )}
                  {!redeemFull && maxAllowedPoints > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="0"
                          max={maxAllowedPoints}
                          value={effectivePointsUsed}
                          onChange={(e) => setPointsUsed(parseInt(e.target.value, 10) || 0)}
                          className="w-full accent-accent"
                        />
                        <input
                          type="number"
                          min={0}
                          max={maxAllowedPoints}
                          value={effectivePointsUsed}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(maxAllowedPoints, parseInt(e.target.value, 10) || 0));
                            setPointsUsed(val);
                          }}
                          className="w-24 rounded-md border border-input bg-background px-2 py-1 text-right text-sm font-bold text-accent"
                          aria-label="Jumlah Eco-Points untuk split"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPointsUsed(0)}
                            className="rounded-md border border-border bg-muted/60 px-2 py-1 font-medium hover:bg-muted"
                          >
                            0 Poin (Bayar Penuh)
                          </button>
                          <button
                            type="button"
                            onClick={() => setPointsUsed(maxAllowedPoints)}
                            className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                          >
                            Pakai Maks ({maxAllowedPoints.toLocaleString("id-ID")} pts)
                          </button>
                        </div>
                        <span className="text-muted-foreground">
                          1 Eco-Point = Rp100 · maks {maxAllowedPoints.toLocaleString("id-ID")} pts
                        </span>
                      </div>
                    </div>
                  )}
                  {!redeemFull && maxAllowedPoints === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Saldo Eco-Points Anda 0 pts — lanjutkan pembelian dengan Tunai/COD, QRIS, Transfer Bank, atau E-Wallet di halaman checkout.
                    </p>
                  )}
                  {fullRedemptionAllowed ? (
                    <button
                      type="button"
                      onClick={() => setRedeemFull((current) => !current)}
                      disabled={!redeemFull && userPoints < fullRedemptionPoints}
                      className="w-full rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {redeemFull
                        ? `Batalkan tebus penuh · ${fullRedemptionPoints.toLocaleString("id-ID")} pts`
                        : `Tebus penuh 100% poin · ${fullRedemptionPoints.toLocaleString("id-ID")} pts`}
                      <span className="mt-1 block text-xs text-muted-foreground">
                        1 Eco-Point = Rp100 · saldo {userPoints.toLocaleString("id-ID")} pts (atau biarkan off untuk bayar Tunai/QRIS/Split)
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 text-xs text-muted-foreground flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                      <span>
                        Produk mitra UMKM ini mendukung pembayaran penuh <strong>Tunai / QRIS / Transfer / E-Wallet</strong> atau <strong>Split Poin</strong> s.d. <strong className="text-foreground">{maxAllowedPoints.toLocaleString("id-ID")} pts ({formatIDR(pointsToIdr(maxAllowedPoints))})</strong> agar margin pengrajin tetap sehat.
                      </span>
                    </div>
                  )}
                </div>

                {/* Summary */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-6 space-y-3">
                  <div className="flex justify-between text-foreground dark:text-foreground">
                    <span>Subtotal ({quantity} item)</span>
                    <span>{formatIDR(subtotal)}</span>
                  </div>
                  {effectivePointsUsed > 0 && (
                    <div className="flex justify-between text-accent font-medium">
                      <span>Diskon Poin</span>
                      <span>-{formatIDR(pointDiscount)} ({effectivePointsUsed} pts)</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xl font-bold text-foreground  pt-2 border-t border-dashed border-slate-200 dark:border-slate-700">
                    <span>Total Bayar</span>
                    <span>{formatIDR(finalPrice)}</span>
                  </div>
                </div>

                {/* Order Status Message */}
                {orderStatus && (
                  <div className={`p-4 rounded-xl flex items-center gap-3 ${
                    orderStatus.type === 'success' 
                      ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' 
                      : 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                  }`}>
                    {orderStatus.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                    <span className="font-medium">{orderStatus.message}</span>
                  </div>
                )}

                {/* Submit Button */}
                {quotaExceeded && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                    Kuota penukaran periode ini tersisa {remainingQuota} item. Kurangi jumlah pesanan.
                  </p>
                )}
                <Button 
                  className="w-full h-14 rounded-lg text-lg font-bold shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-all"
                  onClick={handleCheckout}
                  disabled={isOrdering || product.stock < 1 || quotaExceeded}
                >
                  {quotaExceeded
                    ? "Kuota Periode Penuh"
                    : isOrdering
                    ? "Memproses..."
                    : product.item_type === "VOUCHER" && finalPrice === 0
                    ? "Tukar Voucher dengan Poin"
                    : "Beli / Lanjut ke Checkout"}
                </Button>

              </CardContent>
            </Card>
            
          </div>
        </div>
      </main>
    </div>
  );
}
