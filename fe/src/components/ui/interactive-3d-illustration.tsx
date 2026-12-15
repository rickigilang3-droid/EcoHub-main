"use client";

import React, { useState } from "react";
import {
  Recycle,
  QrCode,
  Sparkles,
  Trophy,
  Crown,
  Award,
  ShoppingBag,
  Leaf,
  Tag,
  MapPin,
  Users,
  TreePine,
  CheckCircle2,
  Zap,
} from "lucide-react";
import { ACTIVE_RW } from "@/lib/rw-stations";

export type IllustrationVariant =
  | "drop-off-pintar"
  | "sistem-gamifikasi"
  | "eco-commerce"
  | "volunteer-hub";

interface Interactive3DIllustrationProps {
  variant: IllustrationVariant;
  size?: "card" | "hero";
  className?: string;
}

export function Interactive3DIllustration({
  variant,
  size = "card",
  className = "",
}: Interactive3DIllustrationProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 20;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -20;
    setTilt({ x, y });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const scaleClass = size === "hero" ? "scale-110 md:scale-125" : "scale-90 md:scale-100";

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative select-none flex items-center justify-center ${className}`}
      style={{ perspective: "900px" }}
    >
      <div
        className={`relative w-64 h-64 flex items-center justify-center transition-transform duration-300 ease-out ${scaleClass}`}
        style={{
          transform: `rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)`,
          transformStyle: "preserve-3d",
        }}
      >
        {variant === "drop-off-pintar" && (
          <>
            {/* Ambient Glow */}
            <div className="absolute w-44 h-44 rounded-full bg-emerald-500/25 dark:bg-emerald-500/30 blur-2xl animate-pulse" />

            {/* 3D Base Platform */}
            <div
              className="relative w-40 h-44 rounded-3xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 p-0.5 shadow-2xl shadow-emerald-600/30"
              style={{ transform: "translateZ(20px)" }}
            >
              <div className="w-full h-full rounded-[22px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 flex flex-col items-center justify-between border border-emerald-500/30 relative overflow-hidden">
                {/* Animated Laser Scan Beam */}
                <div className="w-full h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#10b981] animate-bounce" />

                <div className="w-20 h-20 rounded-2xl bg-emerald-500/10 border-2 border-dashed border-emerald-500/50 flex items-center justify-center relative">
                  <QrCode className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
                </div>

                <div className="w-full bg-emerald-500/10 dark:bg-emerald-500/20 rounded-xl px-3 py-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    PET · 2.5 kg
                  </span>
                  <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">
                    +375 pts
                  </span>
                </div>
              </div>
            </div>

            {/* Floating 3D Orbiting Elements */}
            <div
              className="float-3d-item absolute -top-3 -left-2 w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-xl shadow-emerald-500/30 flex items-center justify-center border border-white/30"
              style={{ transform: "translateZ(55px) rotate(-10deg)" }}
            >
              <Recycle className="w-7 h-7" />
            </div>

            <div
              className="float-3d-item absolute -bottom-2 -right-3 px-3.5 py-2 rounded-2xl bg-white/90 dark:bg-slate-800/90 backdrop-blur-md shadow-xl border border-emerald-500/30 flex items-center gap-1.5"
              style={{ transform: "translateZ(65px) rotate(6deg)" }}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                Tervalidasi
              </span>
            </div>

            <div
              className="float-3d-item absolute top-6 -right-4 w-11 h-11 rounded-full bg-amber-400/20 dark:bg-amber-500/20 backdrop-blur-md border border-amber-400/40 flex items-center justify-center shadow-lg"
              style={{ transform: "translateZ(45px)" }}
            >
              <Zap className="w-5 h-5 text-amber-500" />
            </div>
          </>
        )}

        {variant === "sistem-gamifikasi" && (
          <>
            {/* Ambient Glow */}
            <div className="absolute w-44 h-44 rounded-full bg-blue-500/25 dark:bg-blue-500/30 blur-2xl animate-pulse" />

            {/* 3D Trophy Card */}
            <div
              className="relative w-40 h-44 rounded-3xl bg-gradient-to-br from-blue-500 via-indigo-500 to-sky-600 p-0.5 shadow-2xl shadow-blue-600/30"
              style={{ transform: "translateZ(20px)" }}
            >
              <div className="w-full h-full rounded-[22px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 flex flex-col items-center justify-between border border-blue-500/30">
                <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10px] font-black">
                  <Crown className="w-3 h-3" /> TOP #1 RW {ACTIVE_RW}
                </div>

                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600 p-0.5 shadow-lg shadow-amber-500/30 flex items-center justify-center">
                  <div className="w-full h-full rounded-full bg-amber-50/90 dark:bg-slate-900/90 flex items-center justify-center">
                    <Trophy className="w-10 h-10 text-amber-500" />
                  </div>
                </div>

                {/* Mini Podium Bars */}
                <div className="w-full flex items-end justify-center gap-2 h-8 pt-1">
                  <div className="w-6 h-5 rounded-t-md bg-slate-300 dark:bg-slate-700" />
                  <div className="w-7 h-8 rounded-t-md bg-gradient-to-t from-amber-500 to-yellow-400 shadow-sm" />
                  <div className="w-6 h-4 rounded-t-md bg-amber-700/70" />
                </div>
              </div>
            </div>

            {/* Floating Badges */}
            <div
              className="float-3d-item absolute -top-2 -right-3 w-13 h-13 p-3 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-xl shadow-amber-500/30 flex items-center justify-center border border-white/30"
              style={{ transform: "translateZ(60px) rotate(12deg)" }}
            >
              <Crown className="w-6 h-6" />
            </div>

            <div
              className="float-3d-item absolute -bottom-2 -left-4 px-3 py-1.5 rounded-2xl bg-white/90 dark:bg-slate-800/90 backdrop-blur-md shadow-xl border border-blue-500/30 flex items-center gap-1.5"
              style={{ transform: "translateZ(55px) rotate(-8deg)" }}
            >
              <Award className="w-4 h-4 text-blue-500" />
              <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                2,450 Pts
              </span>
            </div>
          </>
        )}

        {variant === "eco-commerce" && (
          <>
            {/* Ambient Glow */}
            <div className="absolute w-44 h-44 rounded-full bg-amber-500/25 dark:bg-amber-500/30 blur-2xl animate-pulse" />

            {/* 3D Eco Store Card */}
            <div
              className="relative w-40 h-44 rounded-3xl bg-gradient-to-br from-amber-500 via-orange-500 to-emerald-600 p-0.5 shadow-2xl shadow-amber-600/30"
              style={{ transform: "translateZ(20px)" }}
            >
              <div className="w-full h-full rounded-[22px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 flex flex-col items-center justify-between border border-amber-500/30">
                <div className="w-full flex justify-between items-center">
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    100% Upcycle
                  </span>
                  <Leaf className="w-4 h-4 text-emerald-500" />
                </div>

                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-500/15 to-emerald-500/15 border border-amber-500/30 flex items-center justify-center">
                  <ShoppingBag className="w-10 h-10 text-amber-500" />
                </div>

                <div className="w-full bg-amber-500/10 dark:bg-amber-500/20 rounded-xl px-2.5 py-1.5 text-center">
                  <span className="text-[11px] font-black text-amber-600 dark:text-amber-400">
                    Diskon s.d. 450 Pts
                  </span>
                </div>
              </div>
            </div>

            {/* Floating Tag & Leaf */}
            <div
              className="float-3d-item absolute -top-2 -left-3 w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-xl shadow-amber-500/30 flex items-center justify-center border border-white/30"
              style={{ transform: "translateZ(60px) rotate(-12deg)" }}
            >
              <Tag className="w-6 h-6" />
            </div>

            <div
              className="float-3d-item absolute -bottom-2 -right-4 px-3 py-1.5 rounded-2xl bg-white/90 dark:bg-slate-800/90 backdrop-blur-md shadow-xl border border-emerald-500/30 flex items-center gap-1"
              style={{ transform: "translateZ(55px) rotate(8deg)" }}
            >
              <TreePine className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                -2.0 kg CO₂
              </span>
            </div>
          </>
        )}

        {variant === "volunteer-hub" && (
          <>
            {/* Ambient Glow */}
            <div className="absolute w-44 h-44 rounded-full bg-purple-500/25 dark:bg-purple-500/30 blur-2xl animate-pulse" />

            {/* 3D Volunteer Hub Card */}
            <div
              className="relative w-40 h-44 rounded-3xl bg-gradient-to-br from-purple-500 via-violet-600 to-emerald-500 p-0.5 shadow-2xl shadow-purple-600/30"
              style={{ transform: "translateZ(20px)" }}
            >
              <div className="w-full h-full rounded-[22px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-4 flex flex-col items-center justify-between border border-purple-500/30">
                <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 text-[10px] font-black">
                  <Sparkles className="w-3 h-3" /> AKSI KOMUNITAS
                </div>

                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-500/15 to-emerald-500/15 border-2 border-purple-500/30 flex items-center justify-center relative">
                  <Users className="w-10 h-10 text-purple-600 dark:text-purple-400" />
                </div>

                <div className="w-full bg-purple-500/10 dark:bg-purple-500/20 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300">
                    RW {ACTIVE_RW} Bersih
                  </span>
                  <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                    +150 Pts
                  </span>
                </div>
              </div>
            </div>

            {/* Floating Pin & Tree */}
            <div
              className="float-3d-item absolute -top-3 -right-2 w-13 h-13 p-3 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 text-white shadow-xl shadow-purple-500/30 flex items-center justify-center border border-white/30"
              style={{ transform: "translateZ(60px) rotate(10deg)" }}
            >
              <MapPin className="w-6 h-6" />
            </div>

            <div
              className="float-3d-item absolute -bottom-2 -left-3 px-3 py-1.5 rounded-2xl bg-white/90 dark:bg-slate-800/90 backdrop-blur-md shadow-xl border border-purple-500/30 flex items-center gap-1.5"
              style={{ transform: "translateZ(55px) rotate(-6deg)" }}
            >
              <TreePine className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                50+ Relawan
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default Interactive3DIllustration;
