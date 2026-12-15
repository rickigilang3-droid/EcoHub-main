"use client";

import { useState } from "react";
import { TrendingUp, PieChart, Recycle, Wind } from "lucide-react";

export interface MonthlyTrendItem {
  month: string;
  year?: number;
  weight_kg: number;
  carbon_saved_kg: number;
  points: number;
}

export interface CategoryBreakdownItem {
  category_name: string;
  weight_kg: number;
  transaction_count: number;
  points_awarded?: number;
}

const CHART_COLORS = [
  "#10b981", // Emerald
  "#0ea5e9", // Ocean Blue
  "#f59e0b", // Amber Gold
  "#8b5cf6", // Purple
  "#ec4899", // Pink
  "#14b8a6", // Teal
];

function formatIdNumber(value: number, maxDecimals = 1): string {
  return (Number(value) || 0).toLocaleString("id-ID", {
    maximumFractionDigits: maxDecimals,
  });
}

function formatIdDecimalFixed(value: number): string {
  return (Number(value) || 0).toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

// ─────────────────────────────────────────────────────────────────
// 1. AREA CHART: 6-Month Waste & Carbon Reduction Trend
// ─────────────────────────────────────────────────────────────────
export function EcoAreaChart({
  data,
}: {
  data?: MonthlyTrendItem[];
}) {
  const [metric, setMetric] = useState<"weight_kg" | "carbon_saved_kg">("weight_kg");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = data || [];
  if (series.length === 0) {
    return (
      <div className="bg-card text-card-foreground rounded-2xl border border-border p-6 shadow-sm min-w-0">
        <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          Tren Daur Ulang & Reduksi Karbon (6 Bulan)
        </h3>
        <p className="text-sm text-muted-foreground mt-3">
          Data tren belum tersedia. Coba muat ulang setelah analitik berhasil dimuat.
        </p>
      </div>
    );
  }

  const maxVal = Math.max(...series.map((d) => d[metric]), 10) * 1.15;
  const width = 560;
  const height = 210;
  const padX = 38;
  const padY = 24;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = series.map((d, i) => {
    const x = padX + (i / Math.max(series.length - 1, 1)) * plotW;
    const y = padY + plotH - (d[metric] / maxVal) * plotH;
    return { x, y, item: d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${
    padY + plotH
  } L ${points[0].x.toFixed(1)} ${padY + plotH} Z`;

  const strokeColor = metric === "weight_kg" ? "#10b981" : "#0ea5e9";

  return (
    <div className="bg-card text-card-foreground rounded-2xl border border-border p-6 shadow-sm flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Tren Daur Ulang & Reduksi Karbon (6 Bulan)
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Berat setoran tervalidasi & estimasi CO₂ yang berhasil dicegah
          </p>
        </div>

        <div className="flex bg-muted p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMetric("weight_kg")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              metric === "weight_kg"
                ? "bg-card text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Recycle className="w-3.5 h-3.5" /> Berat (kg)
          </button>
          <button
            type="button"
            onClick={() => setMetric("carbon_saved_kg")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              metric === "carbon_saved_kg"
                ? "bg-card text-sky-600 dark:text-sky-400 shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Wind className="w-3.5 h-3.5" /> CO₂ dicegah
          </button>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-52 overflow-hidden"
        >
          <defs>
            <linearGradient id="ecoAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.35" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
            const y = padY + plotH - t * plotH;
            const val = Math.round(t * maxVal);
            return (
              <g key={idx}>
                <line
                  x1={padX}
                  y1={y}
                  x2={width - padX}
                  y2={y}
                  stroke="currentColor"
                  strokeDasharray="4 4"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-medium"
                >
                  {formatIdNumber(val, 0)}
                </text>
              </g>
            );
          })}

          {/* Shaded Area */}
          <path d={areaPath} fill="url(#ecoAreaGrad)" />

          {/* Smooth Line */}
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interactive Data Points */}
          {points.map((p, i) => {
            const isHovered = hoverIdx === i;
            return (
              <g
                key={i}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {/* Invisible larger hit area */}
                <circle cx={p.x} cy={p.y} r={16} fill="transparent" />

                {isHovered && (
                  <line
                    x1={p.x}
                    y1={padY}
                    x2={p.x}
                    y2={padY + plotH}
                    stroke={strokeColor}
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                )}

                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6 : 4.5}
                  fill={strokeColor}
                  className="stroke-white dark:stroke-slate-900 transition-all duration-150"
                  strokeWidth="2.5"
                />

                {/* Month Label */}
                <text
                  x={p.x}
                  y={height - 4}
                  textAnchor="middle"
                  className={`text-[11px] font-bold ${
                    isHovered
                      ? "fill-emerald-600 dark:fill-emerald-400"
                      : "fill-slate-500 dark:fill-slate-400"
                  }`}
                >
                  {p.item.month}
                </text>

                {/* Tooltip on Hover */}
                {isHovered && (
                  <g
                    transform={`translate(${Math.min(
                      Math.max(p.x - 52, 10),
                      width - 115
                    )}, ${Math.max(p.y - 48, 4)})`}
                  >
                    <rect
                      width="104"
                      height="36"
                      rx="8"
                      className="fill-slate-900 dark:fill-slate-800 stroke-slate-700"
                    />
                    <text
                      x="52"
                      y="15"
                      textAnchor="middle"
                      className="fill-slate-300 text-[10px] font-semibold"
                    >
                      Bulan {p.item.month} {p.item.year || ""}
                    </text>
                    <text
                      x="52"
                      y="29"
                      textAnchor="middle"
                      className="fill-emerald-400 text-[11px] font-black"
                    >
                      {metric === "weight_kg"
                        ? `${formatIdNumber(p.item.weight_kg)} kg Sampah`
                        : `${formatIdNumber(p.item.carbon_saved_kg)} kg CO₂ dicegah`}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// 2. DONUT CHART: Waste Category Composition
// ─────────────────────────────────────────────────────────────────
export function EcoDonutChart({
  categories,
}: {
  categories?: CategoryBreakdownItem[];
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const items = (categories || []).filter((category) => category.weight_kg > 0);

  const totalWeight = items.reduce((acc, c) => acc + c.weight_kg, 0);

  const size = 180;
  const strokeWidth = 24;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;

  const segments = items.map((item, index) => {
    const precedingWeight = items
      .slice(0, index)
      .reduce((sum, precedingItem) => sum + precedingItem.weight_kg, 0);
    return {
      item,
      percent: item.weight_kg / totalWeight,
      dashOffset: -(precedingWeight / totalWeight) * circumference,
    };
  });

  return (
    <div className="bg-card text-card-foreground rounded-2xl border border-border p-6 shadow-sm flex flex-col justify-between">
      <div>
        <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
          <PieChart className="h-5 w-5 text-primary" />
          Komposisi Kategori Sampah
        </h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Proporsi berat sampah daur ulang per jenis material
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 my-4">
        {/* SVG Donut */}
        <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
          <svg width={size} height={size} className="-rotate-90">
            {segments.map(({ percent, dashOffset }, idx) => {
              const dashArray = `${percent * circumference} ${circumference}`;
              const isHovered = activeIdx === idx;

              return (
                <circle
                  key={idx}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                  strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-300 cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
            {activeIdx !== null && items[activeIdx] ? (
              <>
                <span className="text-xl font-black text-foreground">
                  {Math.round((items[activeIdx].weight_kg / totalWeight) * 100)}%
                </span>
                <span className="text-[10px] font-bold text-muted-foreground line-clamp-1">
                  {items[activeIdx].category_name}
                </span>
                <span className="text-[10px] font-extrabold text-primary">
                  {formatIdNumber(items[activeIdx].weight_kg)} kg
                </span>
              </>
            ) : (
              <>
                <span className="text-xl font-black text-foreground">
                  {categories ? formatIdDecimalFixed(totalWeight) : "—"}
                </span>
                <span className="text-[10px] font-bold text-muted-foreground uppercase">
                  Total Kg
                </span>
              </>
            )}
          </div>
        </div>

        {/* Legend List */}
        <div className="w-full space-y-2.5">
          {items.slice(0, 6).map((item, idx) => {
            const pct = Math.round((item.weight_kg / totalWeight) * 100);
            const color = CHART_COLORS[idx % CHART_COLORS.length];
            return (
              <div
                key={idx}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className={`flex items-center justify-between text-xs p-2 rounded-xl cursor-pointer transition-colors ${
                  activeIdx === idx ? "bg-muted font-bold" : "hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <div className="min-w-0">
                    <span className="text-foreground truncate font-medium block">
                      {item.category_name}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {item.transaction_count} setoran
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-2">
                  <span className="text-muted-foreground">{formatIdNumber(item.weight_kg)} kg</span>
                  <span className="font-bold text-foreground w-9 text-right">
                    {pct}%
                  </span>
                </div>
              </div>
            );
          })}
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">
              {categories
                ? "Belum ada transaksi tervalidasi pada periode ini."
                : "Data kategori belum tersedia."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

