"use client";

import {
  Award,
  Scale,
  TreePine,
  Droplets,
  Share2,
  X,
  Check,
  ShieldCheck,
  Sparkles,
  Medal,
  Download,
  ExternalLink,
  Copy,
  Sun,
  Moon,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { getRwStation } from "@/lib/rw-stations";

interface ImpactCertificateProps {
  userName: string;
  rw?: string;
  totalPoints: number;
  totalTransactions: number;
  totalWeightKg?: number;
  isOpen: boolean;
  onClose: () => void;
}

type CertificateTheme = "classic" | "dark";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getAchievementTier(points: number) {
  if (points >= 5000) return { label: "Eco Legend", accent: "text-amber-600 dark:text-amber-300" };
  if (points >= 2000) return { label: "Eco Champion", accent: "text-emerald-700 dark:text-emerald-300" };
  if (points >= 500) return { label: "Eco Guardian", accent: "text-teal-700 dark:text-teal-300" };
  return { label: "Eco Pioneer", accent: "text-sky-700 dark:text-sky-300" };
}

function CornerFiligree({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={`w-10 h-10 sm:w-12 sm:h-12 pointer-events-none ${className}`} fill="none">
      <path d="M4 52V14C4 8.477 8.477 4 14 4H52" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 42V18C12 14.686 14.686 12 18 12H42" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.65" />
      <circle cx="10" cy="10" r="2.5" fill="currentColor" />
    </svg>
  );
}

export function ImpactCertificate({
  userName,
  rw,
  totalPoints,
  totalTransactions,
  totalWeightKg,
  isOpen,
  onClose,
}: ImpactCertificateProps) {
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState<CertificateTheme>("classic");
  const qrRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const rwStation = getRwStation(rw);
  const tier = getAchievementTier(totalPoints);

  const estWeightKg =
    totalWeightKg && totalWeightKg > 0
      ? Math.round(totalWeightKg * 10) / 10
      : Math.max(0.5, Math.round(totalTransactions * 2.5 * 10) / 10);
  const estCarbonSaved = Math.max(0.6, Math.round(estWeightKg * 1.2 * 10) / 10);
  const estPlasticSaved = Math.max(0.4, Math.round(estWeightKg * 0.8 * 10) / 10);

  const certNumber = `ECO-2026-${(Math.abs(userName.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) * 37) % 90000) + 10000}`;
  const verifyPath = `/verify/${certNumber}?name=${encodeURIComponent(userName)}&points=${totalPoints}&weight=${estWeightKg}&tx=${totalTransactions}&rw=${encodeURIComponent(rwStation.rwCode)}`;
  const verifyFullUrl =
    typeof window !== "undefined" ? `${window.location.origin}${verifyPath}` : `https://ecohub.id${verifyPath}`;

  const issueDate = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const shareText = `SERTIFIKAT KONTRIBUSI ECO HUB\n\nNama: ${userName}\nPeringkat: ${tier.label}\nTotal Poin: ${totalPoints.toLocaleString("id-ID")} pts\nSampah Didaur Ulang: ${estWeightKg} kg\nCO₂ Dihemat: -${estCarbonSaved} kg\n\nNomor Sertifikat: ${certNumber}\nVerifikasi: ${verifyFullUrl}`;

  const handleShareSocial = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Sertifikat Kontribusi Eco Hub",
          text: shareText,
          url: verifyFullUrl,
        });
        return;
      } catch {
        // user dismissed or unsupported, fallback to WA
      }
    }
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, "_blank");
  };

  const handleCopyText = async () => {
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareText);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // ignore clipboard error
      }
    }
  };

  const handleDownloadPDF = () => {
    const qrSvgHtml = qrRef.current?.querySelector("svg")?.outerHTML || "";
    const win = window.open("", "_blank");
    if (!win) return;

    const isClassic = theme === "classic";
    const bgOuter = isClassic ? "#fdfbf5" : "#020617";
    const bgInner = isClassic ? "#ffffff" : "#0b1222";
    const textMain = isClassic ? "#0f172a" : "#f8fafc";
    const textMuted = isClassic ? "#475569" : "#94a3b8";
    const accentEmerald = isClassic ? "#065f46" : "#34d399";
    const accentGold = isClassic ? "#b45309" : "#fbbf24";
    const borderGold = isClassic ? "#d97706" : "#f59e0b";
    const cardBg = isClassic ? "#f8fafc" : "#0f172a";
    const cardBorder = isClassic ? "#cbd5e1" : "#1e293b";

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Sertifikat_${escapeHtml(userName.replace(/\s+/g, "_"))}_EcoHub</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 0;
              font-family: Georgia, "Times New Roman", serif;
              background: ${bgOuter};
              color: ${textMain};
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .sheet {
              width: 100%;
              min-height: 185mm;
              border: 4px solid ${borderGold};
              border-radius: 20px;
              padding: 10px;
              background: ${bgOuter};
            }
            .inner {
              border: 2px solid ${accentEmerald};
              border-radius: 14px;
              padding: 26px 36px;
              background: ${bgInner};
              position: relative;
            }
            .corner { position: absolute; width: 42px; height: 42px; border-color: ${borderGold}; border-style: solid; border-width: 0; }
            .tl { top: 12px; left: 12px; border-top-width: 3px; border-left-width: 3px; border-top-left-radius: 8px; }
            .tr { top: 12px; right: 12px; border-top-width: 3px; border-right-width: 3px; border-top-right-radius: 8px; }
            .bl { bottom: 12px; left: 12px; border-bottom-width: 3px; border-left-width: 3px; border-bottom-left-radius: 8px; }
            .br { bottom: 12px; right: 12px; border-bottom-width: 3px; border-right-width: 3px; border-bottom-right-radius: 8px; }
            .sans { font-family: Arial, Helvetica, sans-serif; }
            .center { text-align: center; }
            .tier-pill {
              display: inline-block;
              padding: 4px 14px;
              border-radius: 999px;
              border: 1px solid ${borderGold};
              color: ${accentGold};
              font-size: 11px;
              font-weight: 800;
              letter-spacing: 2px;
              text-transform: uppercase;
            }
            .kpis {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 14px;
              margin: 22px 0;
            }
            .kpi {
              background: ${cardBg};
              border: 1px solid ${cardBorder};
              border-radius: 12px;
              padding: 14px 10px;
              text-align: center;
            }
            .footer {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              border-top: 1px solid ${cardBorder};
              padding-top: 18px;
              margin-top: 14px;
            }
            .stamp {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: 78px;
              height: 78px;
              border-radius: 999px;
              border: 2px dashed ${accentEmerald};
              color: ${accentEmerald};
              font-size: 8px;
              font-weight: 900;
              text-align: center;
              transform: rotate(-12deg);
              margin-right: 14px;
              padding: 6px;
            }
          </style>
        </head>
        <body onload="window.print();">
          <div class="sheet">
            <div class="inner">
              <div class="corner tl"></div>
              <div class="corner tr"></div>
              <div class="corner bl"></div>
              <div class="corner br"></div>

              <div class="center">
                <div class="sans" style="font-size:11px;font-weight:800;letter-spacing:4px;color:${accentGold};">
                  ECO HUB · EKONOMI SIRKULAR BERKELANJUTAN
                </div>
                <h1 style="margin:8px 0 6px 0;font-size:32px;letter-spacing:1px;color:${textMain};">
                  SERTIFIKAT PENGHARGAAN LINGKUNGAN
                </h1>
                <div style="margin-bottom:8px;">
                  <span class="tier-pill sans">${escapeHtml(tier.label)} · ${escapeHtml(rwStation.rw)}</span>
                </div>
                <div class="sans" style="font-size:11px;color:${textMuted};font-family:monospace;">
                  NO. REGISTRASI: ${escapeHtml(certNumber)} · DITERBITKAN: ${escapeHtml(issueDate)}
                </div>
              </div>

              <div class="center" style="margin:22px 0 18px 0;">
                <div class="sans" style="font-size:13px;color:${textMuted};">Dengan bangga diberikan secara sah kepada:</div>
                <div style="font-size:36px;font-weight:bold;color:${accentEmerald};margin:8px 0 6px 0;">
                  ${escapeHtml(userName)}
                </div>
                <div class="sans" style="font-size:12px;color:${textMuted};">
                  Atas kontribusi nyata dalam pemilahan sampah daur ulang &amp; reduksi emisi karbon di ${escapeHtml(rwStation.name)}
                </div>
              </div>

              <div class="kpis sans">
                <div class="kpi">
                  <div style="font-size:22px;font-weight:900;color:${accentGold};">${totalPoints.toLocaleString("id-ID")}</div>
                  <div style="font-size:11px;color:${textMuted};margin-top:4px;">Eco-Points Perolehan</div>
                </div>
                <div class="kpi">
                  <div style="font-size:22px;font-weight:900;color:${accentEmerald};">${estWeightKg} kg</div>
                  <div style="font-size:11px;color:${textMuted};margin-top:4px;">Sampah Didaur Ulang</div>
                </div>
                <div class="kpi">
                  <div style="font-size:22px;font-weight:900;color:${accentEmerald};">-${estCarbonSaved} kg</div>
                  <div style="font-size:11px;color:${textMuted};margin-top:4px;">Penghematan CO₂</div>
                </div>
                <div class="kpi">
                  <div style="font-size:22px;font-weight:900;color:#0284c7;">-${estPlasticSaved} kg</div>
                  <div style="font-size:11px;color:${textMuted};margin-top:4px;">Plastik Dihemat</div>
                </div>
              </div>

              <div class="footer sans">
                <div style="display:flex;align-items:center;gap:12px;">
                  <div style="background:#ffffff;padding:6px;border-radius:10px;border:1px solid #cbd5e1;display:inline-flex;">
                    ${qrSvgHtml}
                  </div>
                  <div style="font-size:11px;color:${textMuted};line-height:1.5;">
                    <strong style="color:${accentEmerald};">TERVERIFIKASI DIGITAL QR</strong><br/>
                    Pindai untuk cek keaslian dokumen<br/>
                    ${escapeHtml(rwStation.address)}
                  </div>
                </div>

                <div style="display:flex;align-items:flex-end;">
                  <div class="stamp">
                    POS ${escapeHtml(rwStation.rw)}<br/>TERVERIFIKASI<br/>ECO HUB
                  </div>
                  <div style="text-align:right;">
                    <svg width="110" height="32" viewBox="0 0 120 40" style="display:block;margin-left:auto;">
                      <path d="M 10 30 Q 35 5 50 30 T 90 20 T 110 30" stroke="${borderGold}" stroke-width="2.5" fill="none" stroke-linecap="round" />
                    </svg>
                    <div style="font-size:13px;font-weight:800;color:${textMain};">${escapeHtml(rwStation.pic_name)}</div>
                    <div style="font-size:11px;color:${textMuted};">Penanggung Jawab ${escapeHtml(rwStation.rw)}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </body>
      </html>
    `);
    win.document.close();
  };

  const isClassic = theme === "classic";

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className={`relative max-w-2xl w-full rounded-[2rem] border-2 p-1.5 shadow-2xl my-auto transition-colors duration-200 ${
          isClassic
            ? "bg-[#fdfbf5] text-slate-900 border-amber-500/60"
            : "bg-slate-950 text-white border-amber-500/40"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Controls */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <div className="inline-flex items-center rounded-full p-0.5 border border-amber-500/30 bg-amber-500/10 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setTheme("classic")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                isClassic ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              <Sun className="w-3 h-3" /> Klasik Ivory
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                !isClassic ? "bg-amber-500 text-slate-950" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Moon className="w-3 h-3" /> Elegan Gelap
            </button>
          </div>

          <button
            onClick={onClose}
            className={`p-2 rounded-full transition-colors ${
              isClassic
                ? "text-slate-500 hover:text-slate-900 bg-slate-200/70 hover:bg-slate-300/70"
                : "text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700"
            }`}
            aria-label="Tutup Sertifikat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Ornamental Inner Diploma Frame */}
        <div
          className={`relative rounded-[1.6rem] border-2 px-5 py-6 sm:px-8 sm:py-7 space-y-5 overflow-hidden ${
            isClassic
              ? "border-emerald-700/40 bg-gradient-to-b from-white via-[#fdfbf5] to-amber-50/40"
              : "border-emerald-500/30 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900"
          }`}
        >
          {/* 4 Ornamental Corners */}
          <CornerFiligree className="absolute top-2.5 left-2.5 text-amber-500/75" />
          <CornerFiligree className="absolute top-2.5 right-2.5 text-amber-500/75 rotate-90" />
          <CornerFiligree className="absolute bottom-2.5 right-2.5 text-amber-500/75 rotate-180" />
          <CornerFiligree className="absolute bottom-2.5 left-2.5 text-amber-500/75 -rotate-90" />

          {/* Header Crest */}
          <div className="text-center space-y-2 relative z-10">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-600 p-0.5 shadow-md mx-auto">
              <div
                className={`w-full h-full rounded-[0.85rem] flex items-center justify-center ${
                  isClassic ? "bg-emerald-950" : "bg-slate-950"
                }`}
              >
                <Medal className="h-7 w-7 text-amber-400" />
              </div>
            </div>

            <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-amber-600 dark:text-amber-400">
              Eco Hub · Ekonomi Sirkular Berkelanjutan
            </p>

            <h2
              className={`text-xl sm:text-3xl font-heading font-black tracking-tight ${
                isClassic ? "text-slate-900" : "text-white"
              }`}
            >
              SERTIFIKAT PAHLAWAN LINGKUNGAN
            </h2>

            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${
                  isClassic
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-700"
                    : "bg-amber-500/15 border-amber-400/35 text-amber-300"
                }`}
              >
                <Sparkles className="h-3 w-3" /> {tier.label}
              </span>
              <span className={`text-[11px] font-mono ${isClassic ? "text-slate-500" : "text-slate-400"}`}>
                NO: {certNumber}
              </span>
            </div>
          </div>

          {/* Recipient Spotlight */}
          <div
            className={`py-4 text-center border-y ${
              isClassic
                ? "border-amber-500/30 bg-gradient-to-r from-transparent via-amber-500/10 to-transparent"
                : "border-amber-500/20 bg-gradient-to-r from-transparent via-amber-500/10 to-transparent"
            }`}
          >
            <p className={`text-xs font-medium ${isClassic ? "text-slate-600" : "text-slate-300"}`}>
              Sertifikat ini secara sah diberikan kepada:
            </p>
            <p
              className={`text-2xl sm:text-4xl font-heading font-black mt-1 tracking-tight ${
                isClassic ? "text-emerald-800" : "text-emerald-300"
              }`}
            >
              {userName}
            </p>
            <p className={`text-[11px] font-semibold mt-1 ${isClassic ? "text-emerald-700" : "text-emerald-400/90"}`}>
              Atas kontribusi nyata di {rwStation.name} · {issueDate}
            </p>
          </div>

          {/* Impact Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              className={`rounded-2xl p-3 text-center border ${
                isClassic ? "bg-amber-50/70 border-amber-500/25" : "bg-slate-900/90 border-amber-500/25"
              }`}
            >
              <Award className="h-4 w-4 text-amber-500 mx-auto mb-1.5" />
              <p className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400">
                {totalPoints.toLocaleString("id-ID")}
              </p>
              <p className={`text-[10px] font-semibold ${isClassic ? "text-slate-600" : "text-slate-400"}`}>
                Eco-Points
              </p>
            </div>

            <div
              className={`rounded-2xl p-3 text-center border ${
                isClassic ? "bg-emerald-50/70 border-emerald-500/25" : "bg-slate-900/90 border-emerald-500/25"
              }`}
            >
              <Scale className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mx-auto mb-1.5" />
              <p className="text-lg sm:text-xl font-black text-emerald-700 dark:text-emerald-400">
                {estWeightKg} kg
              </p>
              <p className={`text-[10px] font-semibold ${isClassic ? "text-slate-600" : "text-slate-400"}`}>
                Sampah Terpilah
              </p>
            </div>

            <div
              className={`rounded-2xl p-3 text-center border ${
                isClassic ? "bg-teal-50/70 border-teal-500/25" : "bg-slate-900/90 border-teal-500/25"
              }`}
            >
              <TreePine className="h-4 w-4 text-teal-600 dark:text-teal-400 mx-auto mb-1.5" />
              <p className="text-lg sm:text-xl font-black text-teal-700 dark:text-teal-400">
                -{estCarbonSaved} kg
              </p>
              <p className={`text-[10px] font-semibold ${isClassic ? "text-slate-600" : "text-slate-400"}`}>
                Reduksi CO₂
              </p>
            </div>

            <div
              className={`rounded-2xl p-3 text-center border ${
                isClassic ? "bg-sky-50/70 border-sky-500/25" : "bg-slate-900/90 border-sky-500/25"
              }`}
            >
              <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-400 mx-auto mb-1.5" />
              <p className="text-lg sm:text-xl font-black text-sky-700 dark:text-sky-400">
                -{estPlasticSaved} kg
              </p>
              <p className={`text-[10px] font-semibold ${isClassic ? "text-slate-600" : "text-slate-400"}`}>
                Plastik Dihemat
              </p>
            </div>
          </div>

          {/* QR Verification & Official Stamp/Signature Footer */}
          <div
            className={`pt-4 border-t grid grid-cols-1 sm:grid-cols-2 items-center gap-4 ${
              isClassic ? "border-amber-500/25" : "border-amber-500/20"
            }`}
          >
            <div className="flex items-center gap-3">
              <div ref={qrRef} className="p-1.5 bg-white rounded-xl shadow-sm border border-slate-200 shrink-0">
                <QRCodeSVG value={verifyFullUrl} size={64} fgColor="#065f46" level="M" />
              </div>
              <div className="text-left space-y-0.5">
                <p
                  className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
                    isClassic ? "text-emerald-700" : "text-emerald-400"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Terverifikasi Digital
                </p>
                <p className={`text-[10px] ${isClassic ? "text-slate-500" : "text-slate-400"}`}>
                  Pindai QR untuk validasi publik resmi
                </p>
                <Link
                  href={verifyPath}
                  onClick={onClose}
                  className={`text-[11px] underline font-bold inline-flex items-center gap-1 ${
                    isClassic ? "text-amber-700 hover:text-amber-800" : "text-amber-300 hover:text-amber-200"
                  }`}
                >
                  Cek Halaman Verifikasi <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>

            <div className="relative text-right flex items-center justify-end gap-3">
              {/* Dual-ring official seal */}
              <div
                className={`w-16 h-16 rounded-full border-2 border-dashed flex items-center justify-center -rotate-12 shrink-0 ${
                  isClassic ? "border-emerald-700/60 bg-emerald-500/5" : "border-emerald-400/55 bg-emerald-500/10"
                }`}
              >
                <span
                  className={`text-[7px] font-black uppercase text-center leading-tight ${
                    isClassic ? "text-emerald-800" : "text-emerald-300"
                  }`}
                >
                  POS {rwStation.rw}
                  <br />
                  TERVERIFIKASI
                  <br />
                  ECO HUB
                </span>
              </div>

              <div className="flex flex-col items-end">
                <svg className="w-24 h-7 text-amber-500" viewBox="0 0 120 40">
                  <path
                    d="M 10 30 Q 35 5 50 30 T 90 20 T 110 30"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    fill="none"
                    strokeLinecap="round"
                  />
                </svg>
                <p className={`text-xs font-bold leading-none ${isClassic ? "text-slate-900" : "text-white"}`}>
                  {rwStation.pic_name}
                </p>
                <p className={`text-[10px] mt-0.5 ${isClassic ? "text-slate-500" : "text-slate-400"}`}>
                  Penanggung Jawab {rwStation.rw}
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Button
              onClick={handleDownloadPDF}
              className="flex-1 font-bold gap-2 h-11 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 hover:from-amber-600 hover:to-yellow-600 text-slate-950 shadow-md"
            >
              <Download className="h-4 w-4" /> Unduh / Cetak PDF (A4)
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleCopyText}
              className={`font-bold gap-1.5 h-11 rounded-xl ${
                isClassic
                  ? "border-slate-300 text-slate-800 hover:bg-slate-100"
                  : "border-slate-700 text-slate-100 hover:bg-slate-800"
              }`}
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              {copied ? "Tersalin" : "Salin Teks"}
            </Button>
            <Button
              onClick={handleShareSocial}
              className="font-bold gap-2 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md"
            >
              <Share2 className="h-4 w-4" /> Bagikan
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ImpactCertificate;
