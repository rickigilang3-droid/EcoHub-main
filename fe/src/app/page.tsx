"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Leaf, Recycle, MapPin, ArrowRight, TreePine, Wind, ShoppingCart, BarChart3, LogOut, Menu, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { HeroCarousel } from "@/components/hero-carousel";
import { AnimatedCounter } from "@/components/ui/animated-counter";
import { Interactive3DIllustration } from "@/components/ui/interactive-3d-illustration";
import { safeFetchJson } from "@/lib/api";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const EcoGisMap = dynamic(() => import("@/components/eco-gis-map"), { ssr: false });
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

gsap.registerPlugin(ScrollTrigger);

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  eco_points?: number;
  qr_code_id?: string;
}

export default function Home() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("token");

    if (!token) {
      localStorage.removeItem("user");
      window.dispatchEvent(new Event("ecohub-auth-changed"));
      return;
    }

    const verifySession = async () => {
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
          return;
        }
        if (!res.ok || !data.success) {
          throw new Error(data.message || "Gagal memverifikasi sesi.");
        }

        setUser(data.data);
        localStorage.setItem("user", JSON.stringify(data.data));
      } catch (error) {
        console.error("Home session verification error:", error);
      }
    };

    verifySession();
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    window.dispatchEvent(new Event("ecohub-auth-changed"));
  };

  useGSAP(() => {
    // 3D Floating Animation
    gsap.to(".float-3d-item", {
      y: -20,
      rotation: 3,
      duration: 3.5,
      stagger: {
        each: 0.2,
        from: "random",
      },
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut"
    });

    // Features Section Animation
    gsap.fromTo(".feature-card", 
      { y: 50, opacity: 0 },
      { 
        y: 0, 
        opacity: 1, 
        duration: 0.8, 
        stagger: 0.15, 
        ease: "power3.out",
        clearProps: "all", // Penting: Hapus style GSAP setelah selesai biar hover CSS bisa jalan!
        scrollTrigger: {
          trigger: "#features",
          start: "top 75%",
        }
      }
    );

    // How It Works Animation
    gsap.from(".step-card", {
      y: 50,
      opacity: 0,
      duration: 0.8,
      stagger: 0.2,
      ease: "power3.out",
      clearProps: "all",
      scrollTrigger: {
        trigger: "#how-it-works",
        start: "top 75%",
      }
    });

    // Impact Cards Animation
    gsap.from(".impact-card", {
      scale: 0.8,
      opacity: 0,
      duration: 0.6,
      stagger: 0.1,
      ease: "back.out(1.5)",
      clearProps: "all",
      scrollTrigger: {
        trigger: "#impact",
        start: "top 75%",
      }
    });
  }, { scope: containerRef });

  return (
    <div className="flex flex-col min-h-screen" ref={containerRef}>
      {/* Navbar */}
      <header className="px-4 sm:px-6 lg:px-14 h-20 flex items-center justify-between gap-4 border-b border-slate-200/50 dark:border-slate-800/50 bg-card sticky top-0 z-50">
        <div className="flex items-center gap-3 shrink-0">
          <div className="p-2 bg-primary/10 rounded-xl">
            <Leaf className="h-7 w-7 text-primary" />
          </div>
          <span className="text-2xl sm:text-3xl font-heading font-extrabold tracking-tighter text-foreground whitespace-nowrap">
            Eco<span className="text-primary">Hub</span>
          </span>
        </div>
        <nav className="hidden lg:flex items-center gap-5 xl:gap-7 text-sm xl:text-base font-semibold text-foreground dark:text-foreground">
          <Link href="#features" className="whitespace-nowrap hover:text-primary transition-colors">Fitur</Link>
          <Link href="#how-it-works" className="whitespace-nowrap hover:text-primary transition-colors">Cara Kerja</Link>
          <Link href="#eco-map" className="whitespace-nowrap hover:text-primary transition-colors">Peta Pos RW</Link>
          <Link href="#impact" className="whitespace-nowrap hover:text-primary transition-colors">Dampak</Link>
          <Link href="/dashboard" className="whitespace-nowrap hover:text-primary transition-colors">Setor Sampah</Link>
          <Link href="/marketplace" className="whitespace-nowrap hover:text-primary transition-colors">Marketplace</Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ThemeToggle />
          {user ? (
            <>
              <Link href={user.role === "ADMIN_RW" || user.role === "SUPER_ADMIN" ? "/admin" : user.role === "B2B_BUYER" ? "/b2b" : "/dashboard"}>
                <Button className="bg-primary/10 hover:bg-primary/20 text-primary shadow-sm text-sm sm:text-base font-semibold px-4 sm:px-5 h-10 rounded-full gap-2 whitespace-nowrap">
                  Halo, {user.name.split(" ")[0]}
                </Button>
              </Link>
              <Button variant="ghost" onClick={handleLogout} aria-label="Keluar" className="h-10 gap-2 px-2 sm:px-3 whitespace-nowrap">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" className="hidden sm:flex text-sm xl:text-base font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">Masuk</Button>
              </Link>
              <Link href="/register">
                <Button className="hidden sm:inline-flex bg-primary hover:bg-primary/90 text-white shadow-sm shadow-primary/20 text-sm xl:text-base font-semibold px-5 h-10 rounded-full whitespace-nowrap">
                  Daftar Sekarang
                </Button>
              </Link>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden rounded-full border border-border"
            aria-label="Menu Navigasi"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      {/* Mobile / Tablet Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden sticky top-20 z-40 bg-card/95 backdrop-blur-xl border-b border-border px-6 py-5 space-y-4 shadow-xl animate-in slide-in-from-top-2 duration-200">
          <div className="flex flex-col space-y-3 text-base font-semibold text-foreground">
            <Link href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Fitur Inovasi</Link>
            <Link href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Cara Kerja</Link>
            <Link href="#eco-map" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Peta GIS Pos RW</Link>
            <Link href="#impact" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Dampak SDGs</Link>
            <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Setor Sampah</Link>
            <Link href="/marketplace" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Eco Marketplace</Link>
            {user?.role === "ADMIN_RW" || user?.role === "SUPER_ADMIN" ? (
              <Link href="/admin" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Admin Panel RW</Link>
            ) : (
              <Link href="/events" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-primary transition-colors">Volunteer Hub</Link>
            )}
          </div>
          {!user && (
            <div className="pt-3 border-t border-border grid grid-cols-2 gap-3">
              <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="outline" className="w-full rounded-full font-bold">Masuk</Button>
              </Link>
              <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                <Button className="w-full rounded-full font-bold">Daftar</Button>
              </Link>
            </div>
          )}
        </div>
      )}

      <main className="flex-1">
        {/* Hero Section */}
        <HeroCarousel />

        {/* Features Section */}
        <section id="features" className="w-full py-32 bg-slate-50 dark:bg-slate-950 relative border-t border-slate-200 dark:border-slate-800">
          <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-100 via-slate-50 to-slate-50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 -z-10"></div>
          
          <div className="container px-4 md:px-6 mx-auto">
            <div className="flex flex-col items-center justify-center space-y-6 text-center mb-24">
              <h2 className="text-4xl md:text-6xl font-heading font-black tracking-tight text-foreground ">
                Inovasi Utama <span className="text-primary">Eco Hub</span>
              </h2>
              <p className="max-w-[800px] text-foreground dark:text-foreground text-xl font-medium">
                Alat komprehensif untuk mengelola siklus daur ulang dari warga hingga ke industri.
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto">
              <Link href="/features/drop-off-pintar" className="feature-card md:col-span-2 group flex flex-col justify-end p-8 bg-card backdrop-blur-xl rounded-[32px] shadow-sm border border-border transition-all duration-300 hover:shadow-xl hover:-translate-y-2 min-h-[320px] relative overflow-hidden cursor-pointer block">
                <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/3"></div>
                
                {/* Interactive 3D Graphic (Transparent in Light & Dark Mode) */}
                <div className="absolute -right-6 -top-6 md:right-6 md:top-4 z-10 opacity-95 group-hover:scale-105 transition-transform duration-500">
                  <Interactive3DIllustration variant="drop-off-pintar" />
                </div>

                <div className="relative z-20 md:w-1/2 pt-36 md:pt-0">
                  <div className="p-4 bg-emerald-500/10 rounded-2xl mb-6 w-fit group-hover:scale-110 group-hover:bg-emerald-500 transition-all duration-300">
                    <Recycle className="h-8 w-8 text-emerald-500 group-hover:text-white transition-colors duration-300" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3 text-foreground group-hover:text-emerald-500 transition-colors duration-300">Drop-off Pintar</h3>
                  <p className="text-muted-foreground font-medium leading-relaxed">
                    Pemindaian QR code cepat oleh Admin RW untuk mencatat berat sampah seketika.
                  </p>
                </div>
              </Link>

              <Link href="/features/sistem-gamifikasi" className="feature-card md:col-span-1 group flex flex-col justify-between p-8 bg-card backdrop-blur-xl rounded-[32px] shadow-sm border border-border transition-all duration-300 hover:shadow-xl hover:-translate-y-2 min-h-[320px] relative overflow-hidden cursor-pointer block">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-[40px]"></div>
                
                {/* Interactive 3D Graphic */}
                <div className="absolute -right-12 -top-10 z-10 scale-75 opacity-95 group-hover:scale-80 transition-transform duration-500">
                  <Interactive3DIllustration variant="sistem-gamifikasi" />
                </div>
                
                <div className="p-4 bg-blue-500/10 rounded-2xl w-fit group-hover:scale-110 group-hover:bg-blue-500 transition-all duration-300 relative z-20">
                  <BarChart3 className="h-8 w-8 text-blue-500 group-hover:text-white transition-colors duration-300" />
                </div>
                
                <div className="relative z-20 mt-24">
                  <h3 className="text-xl font-bold mb-3 text-foreground group-hover:text-blue-500 transition-colors duration-300">Sistem Gamifikasi</h3>
                  <p className="text-muted-foreground font-medium leading-relaxed">
                    Dapatkan Eco-Points dari setiap kontribusi dan raih peringkat teratas.
                  </p>
                </div>
              </Link>

              <Link href="/features/eco-commerce" className="feature-card md:col-span-1 group flex flex-col justify-between p-8 bg-card backdrop-blur-xl rounded-[32px] shadow-sm border border-border transition-all duration-300 hover:shadow-xl hover:-translate-y-2 min-h-[320px] relative overflow-hidden cursor-pointer block">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-[40px]"></div>
                
                {/* Interactive 3D Graphic */}
                <div className="absolute -right-12 -top-10 z-10 scale-75 opacity-95 group-hover:scale-80 transition-transform duration-500">
                  <Interactive3DIllustration variant="eco-commerce" />
                </div>
                
                <div className="p-4 bg-amber-500/10 rounded-2xl w-fit group-hover:scale-110 group-hover:bg-amber-500 transition-all duration-300 relative z-20">
                  <Leaf className="h-8 w-8 text-amber-500 group-hover:text-white transition-colors duration-300" />
                </div>
                
                <div className="relative z-20 mt-24">
                  <h3 className="text-xl font-bold mb-3 text-foreground group-hover:text-amber-500 transition-colors duration-300">Eco-Commerce</h3>
                  <p className="text-muted-foreground font-medium leading-relaxed">
                    1 Eco-Point bernilai Rp100 untuk menukar produk, sembako, & voucher lewat Tunai/QRIS maupun split poin.
                  </p>
                </div>
              </Link>

              <Link href="/features/volunteer-hub" className="feature-card md:col-span-2 group flex flex-col justify-end p-8 bg-card backdrop-blur-xl rounded-[32px] shadow-sm border border-border transition-all duration-300 hover:shadow-xl hover:-translate-y-2 min-h-[320px] relative overflow-hidden cursor-pointer block">
                <div className="absolute top-0 left-0 w-64 h-64 bg-purple-500/10 rounded-full blur-[80px] -translate-y-1/2 -translate-x-1/3"></div>
                
                {/* Interactive 3D Graphic */}
                <div className="absolute -right-6 -top-6 md:right-6 md:top-4 z-10 opacity-95 group-hover:scale-105 transition-transform duration-500">
                  <Interactive3DIllustration variant="volunteer-hub" />
                </div>
                
                <div className="relative z-20 md:w-1/2 pt-36 md:pt-0">
                  <div className="p-4 bg-purple-500/10 rounded-2xl mb-6 w-fit group-hover:scale-110 group-hover:bg-purple-500 transition-all duration-300">
                    <MapPin className="h-8 w-8 text-purple-500 group-hover:text-white transition-colors duration-300" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3 text-foreground group-hover:text-purple-500 transition-colors duration-300">Volunteer Hub</h3>
                  <p className="text-muted-foreground font-medium leading-relaxed">
                    Temukan dan ikuti kegiatan sosial pelestarian lingkungan di sekitar daerah Anda.
                  </p>
                </div>
              </Link>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="w-full py-32 bg-white dark:bg-slate-900 relative border-t border-slate-200 dark:border-slate-800">
          <div className="container px-4 md:px-6 mx-auto">
            <div className="flex flex-col items-center justify-center space-y-6 text-center mb-24">
              <h2 className="text-4xl md:text-6xl font-heading font-black tracking-tight text-foreground ">
                Bagaimana <span className="text-primary">Cara Kerjanya?</span>
              </h2>
              <p className="max-w-[800px] text-foreground dark:text-foreground text-xl font-medium">
                Sistem yang didesain agar sangat mudah digunakan oleh semua kalangan, mengubah sampah menjadi berkah dalam 3 langkah sederhana.
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-12 relative">
              {/* Connecting Line */}
              <div className="hidden md:block absolute top-12 left-1/6 right-1/6 w-2/3 h-1.5 bg-slate-100 dark:bg-slate-800 -translate-y-1/2 z-0 mx-auto rounded-full"></div>
              
              {/* Step 1 */}
              <div className="step-card relative z-10 flex flex-col items-center text-center space-y-6">
                <div className="w-24 h-24 rounded-full bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center text-4xl font-black shadow-sm shadow-slate-900/20 border-8 border-white dark:border-slate-900 transition-transform hover:scale-110">1</div>
                <h3 className="text-2xl font-heading font-extrabold text-foreground ">Pilah Sampah</h3>
                <p className="text-foreground dark:text-foreground font-medium text-lg leading-relaxed">Pisahkan sampah bernilai (plastik PET, kertas, kardus, logam) dari sampah rumah tangga lainnya.</p>
              </div>
              
              {/* Step 2 */}
              <div className="step-card relative z-10 flex flex-col items-center text-center space-y-6">
                <div className="w-24 h-24 rounded-full bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center text-4xl font-black shadow-sm shadow-slate-900/20 border-8 border-white dark:border-slate-900 transition-transform hover:scale-110">2</div>
                <h3 className="text-2xl font-heading font-extrabold text-foreground ">Drop-off & Scan QR</h3>
                <p className="text-foreground dark:text-foreground font-medium text-lg leading-relaxed">Bawa ke titik drop-off RW terdekat, tunjukkan QR Code Anda untuk dipindai oleh Admin.</p>
              </div>
              
              {/* Step 3 */}
              <div className="step-card relative z-10 flex flex-col items-center text-center space-y-6">
                <div className="w-24 h-24 rounded-full bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center text-4xl font-black shadow-sm shadow-slate-900/20 border-8 border-white dark:border-slate-900 transition-transform hover:scale-110">3</div>
                <h3 className="text-2xl font-heading font-extrabold text-foreground ">Raih Keuntungan</h3>
                <p className="text-foreground dark:text-foreground font-medium text-lg leading-relaxed">Dapatkan Eco-Points seketika, lalu tukarkan dengan produk ramah lingkungan dan kebutuhan harian di Eco-Commerce.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive GIS Eco-Map Section */}
        <section id="eco-map" className="w-full py-24 bg-slate-50 dark:bg-slate-950 relative border-t border-slate-200 dark:border-slate-800">
          <div className="container px-4 md:px-6 mx-auto max-w-6xl">
            <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
              <span className="px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-extrabold uppercase tracking-wider">
                Live Smart GIS Telemetry
              </span>
              <h2 className="text-4xl md:text-5xl font-heading font-black tracking-tight text-foreground">
                Peta Interaktif <span className="text-primary">Pos Bank Sampah RW</span>
              </h2>
              <p className="max-w-[760px] text-muted-foreground text-lg font-medium">
                Temukan titik drop-off RW terdekat yang sedang buka atau pantau akumulasi stok tonase sampah siap angkut untuk mitra industri daur ulang B2B.
              </p>
            </div>

            <EcoGisMap />
          </div>
        </section>

        {/* Community Impact & Catalog Section */}
        <section id="community-impact" className="w-full py-24 sm:py-32 bg-slate-50 dark:bg-slate-950 relative border-t border-slate-200 dark:border-slate-800">
          <div className="container px-4 md:px-6 mx-auto">
            <div className="flex flex-col items-center justify-center space-y-4 text-center mb-16 sm:mb-20">
              <h2 className="text-4xl md:text-6xl font-heading font-black tracking-tight text-foreground">
                Dampak Nyata <span className="text-primary">Komunitas Kita</span>
              </h2>
              <p className="max-w-[800px] text-foreground dark:text-foreground text-lg sm:text-xl font-medium">
                Bersama-sama, warga telah memberikan kontribusi luar biasa untuk menjaga kelestarian lingkungan sekitar.
              </p>
              <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold">
                Akumulasi kontribusi seluruh pos RW aktif di jaringan Eco Hub
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 mb-16">
              {/* Impact Card 1 */}
              <div className="bg-white dark:bg-slate-900 backdrop-blur-xl rounded-[32px] p-7 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center text-center hover:-translate-y-2 transition-transform duration-300">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-5">
                  <Recycle className="w-8 h-8 text-emerald-500" />
                </div>
                <div className="text-3xl sm:text-4xl xl:text-[42px] font-black text-foreground mb-2 flex items-center justify-center whitespace-nowrap">
                  <AnimatedCounter value={12450} decimals={0} suffix=" kg" />
                </div>
                <p className="text-base sm:text-lg text-muted-foreground font-semibold">Total Sampah Didaur Ulang</p>
              </div>

              {/* Impact Card 2 */}
              <div className="bg-white dark:bg-slate-900 backdrop-blur-xl rounded-[32px] p-7 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center text-center hover:-translate-y-2 transition-transform duration-300">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-5">
                  <TreePine className="w-8 h-8 text-emerald-500" />
                </div>
                <div className="text-3xl sm:text-4xl xl:text-[42px] font-black text-foreground mb-2 flex items-center justify-center whitespace-nowrap">
                  <AnimatedCounter value={342} decimals={0} prefix="~ " suffix=" Pohon" />
                </div>
                <p className="text-base sm:text-lg text-muted-foreground font-semibold">Setara Pohon Diselamatkan</p>
              </div>

              {/* Impact Card 3 */}
              <div className="bg-white dark:bg-slate-900 backdrop-blur-xl rounded-[32px] p-7 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center text-center hover:-translate-y-2 transition-transform duration-300">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-5">
                  <Wind className="w-8 h-8 text-emerald-500" />
                </div>
                <div className="text-3xl sm:text-4xl xl:text-[42px] font-black text-foreground mb-2 flex items-center justify-center whitespace-nowrap">
                  <AnimatedCounter value={5200} decimals={0} suffix=" kg" />
                </div>
                <p className="text-base sm:text-lg text-muted-foreground font-semibold">Emisi Karbon Dicegah</p>
              </div>
            </div>

            {/* Catalog Banner */}
            <div className="w-full bg-primary/10 border border-primary/20 rounded-[40px] p-8 sm:p-12 md:p-16 pb-12 sm:pb-16 md:pr-20 flex flex-col md:flex-row items-center justify-between gap-8 md:gap-10 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-primary/20 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/20 rounded-full blur-[80px] translate-y-1/2 -translate-x-1/3 pointer-events-none"></div>
              
              <div className="relative z-10 md:w-2/3 space-y-5 text-center md:text-left">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/20 text-primary font-bold text-sm">
                  <ShoppingCart className="w-4 h-4" /> Tukarkan Poinmu
                </div>
                <h3 className="text-3xl md:text-5xl font-heading font-black text-foreground leading-[1.1]">
                  Katalog Produk <span className="text-primary">Eco-Friendly</span>
                </h3>
                <p className="text-lg sm:text-xl text-muted-foreground font-medium max-w-2xl">
                  Ubah poin daur ulangmu menjadi barang-barang berguna hasil karya UMKM lokal dan produk sirkular. Mulai dari tas daur ulang, kompos, hingga kerajinan tangan.
                </p>
              </div>
              <div className="relative z-10 md:w-1/3 flex justify-center md:justify-end">
                <Link href="/marketplace">
                  <Button size="lg" className="rounded-full px-8 sm:px-10 h-14 sm:h-16 text-base sm:text-lg font-bold shadow-xl hover:shadow-primary/25 hover:-translate-y-1 transition-all group whitespace-nowrap">
                    Lihat Katalog Produk
                    <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Impact Section */}
        <section id="impact" className="w-full py-32 bg-primary dark:bg-emerald-950 text-white relative overflow-hidden">
          <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&q=80')] bg-cover bg-center opacity-10 mix-blend-overlay"></div>
          
          {/* Subtle gradient overlay to make text pop */}
          <div className="absolute inset-0 bg-gradient-to-t from-primary/80 to-transparent dark:from-emerald-950/80"></div>

          <div className="container px-4 md:px-6 mx-auto relative z-10">
            <div className="flex flex-col items-center justify-center space-y-6 text-center mb-16">
              <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-emerald-100 text-xs sm:text-sm font-bold uppercase tracking-wider backdrop-blur-sm">
                Sub-Tema 2 · Economy &amp; Digital Empowerment
              </span>
              <h2 className="text-4xl md:text-6xl font-heading font-black tracking-tight">
                Fokus Utama SDG 8 &amp; Dampak Berkelanjutan
              </h2>
              <p className="max-w-[820px] text-emerald-50 text-xl font-medium">
                Eco Hub berfokus pada pemberdayaan ekonomi lokal, efisiensi operasional Bank Sampah RW, dan perluasan akses pasar UMKM daur ulang sesuai Tujuan Pembangunan Berkelanjutan (SDGs).
              </p>
            </div>
            
            <div className="impact-card bg-white/15 dark:bg-emerald-950/60 backdrop-blur-md rounded-[32px] p-8 md:p-10 border border-white/30 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-4 max-w-3xl">
                  <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-emerald-300 text-emerald-950 text-xs font-extrabold uppercase tracking-wider">
                    Pilar Utama · TECHCOMFEST 2027
                  </span>
                  <div className="flex items-baseline gap-4">
                    <h4 className="text-6xl md:text-7xl font-black text-emerald-300 tracking-tighter drop-shadow-sm">8</h4>
                    <div>
                      <p className="font-bold text-2xl md:text-3xl text-white">Decent Work and Economic Growth</p>
                      <p className="text-emerald-200 font-semibold text-base">Ekonomi Lokal &amp; Pemberdayaan UMKM</p>
                    </div>
                  </div>
                  <p className="text-emerald-50/90 font-medium text-base md:text-lg leading-relaxed">
                    Mengubah sampah rumah tangga terpilah menjadi nilai tukar ekonomi nyata (1 Eco-Point = Rp100) yang menggerakkan UMKM kreatif, efisiensi kas Bank Sampah RW, dan rantai pasok industri daur ulang.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 shrink-0 md:w-80">
                  <div className="px-4 py-3 rounded-2xl bg-white/10 border border-white/20 text-sm font-semibold text-white">
                    • Akses Pasar UMKM Daur Ulang &amp; Sembako
                  </div>
                  <div className="px-4 py-3 rounded-2xl bg-white/10 border border-white/20 text-sm font-semibold text-white">
                    • Efisiensi Operasional &amp; Rekap Kas RW
                  </div>
                  <div className="px-4 py-3 rounded-2xl bg-white/10 border border-white/20 text-sm font-semibold text-white">
                    • Rantai Pasok Material B2B Terverifikasi
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="impact-card bg-white/10 dark:bg-emerald-950/40 backdrop-blur-md rounded-[32px] p-8 border border-white/20 hover:-translate-y-1 transition-transform">
                <h4 className="text-5xl font-bold text-emerald-300 mb-4 tracking-tighter drop-shadow-sm">9</h4>
                <p className="font-semibold text-xl mb-2">Inovasi Infrastruktur Digital</p>
                <p className="text-emerald-50/80 font-medium leading-relaxed">Menghubungkan rantai pasok daur ulang tingkat RW ke industri B2B melalui peta GIS, invoice otomatis, dan sertifikat ESG QR.</p>
              </div>
              <div className="impact-card bg-white/10 dark:bg-emerald-950/40 backdrop-blur-md rounded-[32px] p-8 border border-white/20 hover:-translate-y-1 transition-transform">
                <h4 className="text-5xl font-bold text-emerald-300 mb-4 tracking-tighter drop-shadow-sm">11</h4>
                <p className="font-semibold text-xl mb-2">Lingkungan RW Berkelanjutan</p>
                <p className="text-emerald-50/80 font-medium leading-relaxed">Mengurangi beban sampah ke TPA dan meningkatkan partisipasi aktif warga dalam pemilahan terukur.</p>
              </div>
              <div className="impact-card bg-white/10 dark:bg-emerald-950/40 backdrop-blur-md rounded-[32px] p-8 border border-white/20 hover:-translate-y-1 transition-transform">
                <h4 className="text-5xl font-bold text-emerald-300 mb-4 tracking-tighter drop-shadow-sm">16</h4>
                <p className="font-semibold text-xl mb-2">Tata Kelola Pos RW Transparan</p>
                <p className="text-emerald-50/80 font-medium leading-relaxed">Pencatatan QR real-time, pembukuan kas RW ekspor CSV/PDF, serta verifikasi sertifikat dampak publik.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pt-12 pb-24 sm:pb-16">
        <div className="container flex flex-col md:flex-row justify-between items-center gap-6 px-4 md:px-6 md:pr-20 mx-auto">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-primary/10 rounded-lg">
              <Leaf className="h-6 w-6 text-primary" />
            </div>
            <span className="font-extrabold text-2xl text-foreground ">
              Eco<span className="text-primary">Hub</span>
            </span>
          </div>
          <p className="text-base font-medium text-foreground dark:text-foreground">
            © 2026 Eco Hub - TECHCOMFEST 2027 · Economy &amp; Digital Empowerment (SDG 8). All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
