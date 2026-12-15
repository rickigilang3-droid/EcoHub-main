"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapPin,
  Clock,
  Scale,
  UserCheck,
  Navigation,
  Building2,
  CheckCircle2,
  Recycle,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { safeFetchJson } from "@/lib/api";
import { ACTIVE_RW, INITIAL_STATIONS, LOCK_ACTIVE_RW, PosRwStation, normalizeRw } from "@/lib/rw-stations";

export type { PosRwStation };

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function MapFlyController({ coords }: { coords: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(coords, 14, { duration: 1.1 });
  }, [coords, map]);
  return null;
}

function createStationIcon(station: PosRwStation, isSelected: boolean) {
  const color =
    station.status === "FULL_READY_B2B"
      ? "#0ea5e9" // Ocean Blue: Ready for B2B Bulk Pickup
      : station.status === "OPEN"
      ? "#10b981" // Emerald: Open for citizen drop-off
      : "#64748b"; // Slate: Closed

  const scale = isSelected ? "transform: scale(1.15);" : "";

  return L.divIcon({
    className: "custom-eco-gis-marker",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;${scale}transition:transform 0.2s;">
        <div style="background:${color};color:#fff;font-weight:800;font-size:10px;padding:2px 7px;border-radius:999px;box-shadow:0 4px 10px rgba(0,0,0,0.25);white-space:nowrap;border:2px solid #fff;">
          ${station.rw} · ${station.current_stock_kg} kg
        </div>
        <div style="width:14px;height:14px;background:${color};border:3px solid #fff;border-radius:999px;margin-top:2px;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>
      </div>
    `,
    iconSize: [96, 42],
    iconAnchor: [48, 36],
  });
}

interface EcoGisMapProps {
  onSelectForB2B?: (categoryName: string, availableKg: number, rwCode?: string) => void;
  userRw?: string | null;
  userRole?: string | null;
}

interface LiveStationStock {
  rw: string;
  station_name: string;
  total_weight_kg: number;
  top_categories: { name: string; weight_kg: number }[];
}

const emptySubscribe = () => () => {};

export default function EcoGisMap({ onSelectForB2B, userRw: propRw, userRole: propRole }: EcoGisMapProps) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [stations, setStations] = useState<PosRwStation[]>(INITIAL_STATIONS);
  const [selectedId, setSelectedId] = useState<string>("pos-rw-04");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "OPEN" | "FULL_READY_B2B"
  >("ALL");
  const [authUser, setAuthUser] = useState<{ role?: string; rw?: string } | null>(null);
  const [showAllRws, setShowAllRws] = useState(false);

  const effectiveRole = propRole ?? authUser?.role ?? null;
  const effectiveRw = LOCK_ACTIVE_RW ? ACTIVE_RW : normalizeRw(propRw ?? authUser?.rw ?? null);
  const isStrictAdminRw = LOCK_ACTIVE_RW || (effectiveRole === "ADMIN_RW" && Boolean(effectiveRw));
  const isCitizenScoped = effectiveRole === "CITIZEN" && Boolean(effectiveRw) && !showAllRws;
  const activeScopedRw = LOCK_ACTIVE_RW ? ACTIVE_RW : (isStrictAdminRw || isCitizenScoped ? effectiveRw : null);

  useEffect(() => {
    const readAuth = () => {
      try {
        const raw = localStorage.getItem("user");
        if (raw) {
          const parsed = JSON.parse(raw);
          setAuthUser({ role: parsed?.role, rw: parsed?.rw });
          const rw = normalizeRw(parsed?.rw);
          if (rw && (parsed?.role === "ADMIN_RW" || parsed?.role === "CITIZEN")) {
            setSelectedId(`pos-rw-${rw}`);
          }
        } else {
          setAuthUser(null);
        }
      } catch {
        setAuthUser(null);
      }
    };

    readAuth();
    window.addEventListener("storage", readAuth);
    window.addEventListener("ecohub-auth-changed", readAuth);

    // Sync all RW stations with live backend database stock
    const syncLiveStock = async () => {
      try {
        const res = await fetch(`${API_URL}/api/b2b/waste-stock`);
        const data = await safeFetchJson<{ stations_stock?: LiveStationStock[] }>(res);
        if (data.success && Array.isArray(data.data?.stations_stock)) {
          const byRw = new Map<string, LiveStationStock>(
            data.data.stations_stock.map((s) => [s.rw, s])
          );
          setStations((prev) =>
            prev.map((st) => {
              const live = byRw.get(st.rwCode);
              if (!live) return st;
              return {
                ...st,
                current_stock_kg:
                  live.total_weight_kg > 0 ? live.total_weight_kg : st.current_stock_kg,
                top_categories:
                  Array.isArray(live.top_categories) && live.top_categories.length > 0
                    ? live.top_categories
                    : st.top_categories,
              };
            })
          );
        }
      } catch {
        // Fallback to default station telemetry silently
      }
    };

    syncLiveStock();

    return () => {
      window.removeEventListener("storage", readAuth);
      window.removeEventListener("ecohub-auth-changed", readAuth);
    };
  }, []);

  const scopedStations = activeScopedRw
    ? stations.filter((st) => st.rwCode === activeScopedRw)
    : stations;

  const filteredStations = scopedStations.filter((st) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "OPEN")
      return st.status === "OPEN" || st.status === "FULL_READY_B2B";
    if (statusFilter === "FULL_READY_B2B")
      return st.status === "FULL_READY_B2B";
    return true;
  });

  const activeStation =
    filteredStations.find((s) => s.id === selectedId) ||
    filteredStations[0] ||
    scopedStations[0] ||
    stations[0];

  const totalNetworkKg = scopedStations.reduce((acc, s) => acc + s.current_stock_kg, 0);
  const capacityPct = activeStation.capacity_kg > 0
    ? Math.round((activeStation.current_stock_kg / activeStation.capacity_kg) * 1000) / 10
    : 0;
  const capacityBarPct = Math.min(100, capacityPct);

  return (
    <div className="bg-card text-card-foreground rounded-3xl border border-border shadow-sm overflow-hidden">
      {/* Header & Filter Bar */}
      <div className="p-4 sm:p-6 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 rounded-xl bg-primary/10 text-primary">
              <MapPin className="w-5 h-5" />
            </span>
            <h3 className="font-heading font-black text-xl text-foreground">
              Peta GIS Sebaran Pos RW & Live Stok Tonase
            </h3>
            <span className="px-3 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-extrabold">
              Total Stok Jaringan: {totalNetworkKg.toFixed(1)} kg
            </span>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Pantau lokasi pos penimbangan warga, jam operasional, dan kapasitas stok siap angkut untuk mitra industri B2B
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {!LOCK_ACTIVE_RW && effectiveRole === "CITIZEN" && effectiveRw && (
            <button
              type="button"
              onClick={() => setShowAllRws((v) => !v)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
                !showAllRws
                  ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : "bg-muted text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {!showAllRws ? `Khusus Pos RW ${effectiveRw} (Klik untuk Semua)` : `Semua RW (Kembali ke RW ${effectiveRw})`}
            </button>
          )}
          {isStrictAdminRw && (
            <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-primary/15 text-primary border border-primary/25">
              {LOCK_ACTIVE_RW ? `Pos Aktif: RW ${effectiveRw}` : `Wilayah Admin: RW ${effectiveRw}`}
            </span>
          )}
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
              statusFilter === "ALL"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Semua Pos ({scopedStations.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("OPEN")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all ${
              statusFilter === "OPEN"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Buka Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("FULL_READY_B2B")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all ${
              statusFilter === "FULL_READY_B2B"
                ? "bg-sky-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Siap Pickup B2B (&gt;150 kg)
          </button>
        </div>
      </div>

      {/* Map + Station Telemetry Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Interactive Leaflet Map (7 cols) */}
        <div className="lg:col-span-7 h-[280px] sm:h-[380px] lg:h-[500px] relative bg-slate-100 dark:bg-slate-900">
          {!mounted ? (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm animate-pulse">
              Memuat Peta GIS Interaktif...
            </div>
          ) : (
            <MapContainer
              center={[activeStation.lat, activeStation.lng]}
              zoom={13}
              scrollWheelZoom={true}
              style={{ height: "100%", width: "100%", zIndex: 10 }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapFlyController coords={[activeStation.lat, activeStation.lng]} />

              {filteredStations.map((st) => (
                <Marker
                  key={st.id}
                  position={[st.lat, st.lng]}
                  icon={createStationIcon(st, st.id === activeStation.id)}
                  eventHandlers={{
                    click: () => setSelectedId(st.id),
                  }}
                >
                  <Popup>
                    <div className="p-1 space-y-1 min-w-[180px]">
                      <p className="font-bold text-xs text-slate-900">{st.name}</p>
                      <p className="text-[11px] text-slate-600">{st.schedule}</p>
                      <p className="text-xs font-extrabold text-emerald-600">
                        Stok: {st.current_stock_kg} / {st.capacity_kg} kg
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          )}

          {/* Floating Map Legend */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto z-[20] bg-card/95 backdrop-blur-md border border-border rounded-2xl px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-lg flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-[11px] font-bold">
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Buka Setoran
            </span>
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Siap Pickup B2B
            </span>
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Tutup
            </span>
          </div>
        </div>

        {/* Right: Active Station Telemetry & Station Switcher (5 cols) */}
        <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-border p-4 sm:p-6 flex flex-col justify-between space-y-4 sm:space-y-5 bg-card">
          {/* Horizontal Station Selector Tabs */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {filteredStations.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedId(st.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 border transition-all ${
                  st.id === activeStation.id
                    ? "bg-primary/10 border-primary text-primary"
                    : "bg-muted/50 border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {st.rw}
              </button>
            ))}
          </div>

          {/* Active Station Detail */}
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    activeStation.status === "FULL_READY_B2B"
                      ? "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25"
                      : activeStation.status === "OPEN"
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                      : "bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/25"
                  }`}
                >
                  {activeStation.status === "FULL_READY_B2B" ? (
                    <>
                      <Building2 className="w-3 h-3" /> Siap Angkut B2B & Buka Setoran
                    </>
                  ) : activeStation.status === "OPEN" ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> Pos Buka Hari Ini
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3 h-3" /> Sedang Tutup
                    </>
                  )}
                </span>
                <h4 className="font-heading font-black text-lg text-foreground mt-1.5">
                  {activeStation.name}
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activeStation.address}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-muted/50 border border-border flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-primary shrink-0" />
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold">
                    Jadwal Operasional
                  </p>
                  <p className="font-bold text-foreground leading-tight">
                    {activeStation.schedule}
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-muted/50 border border-border flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-primary shrink-0" />
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold">
                    Penanggung Jawab
                  </p>
                  <p className="font-bold text-foreground leading-tight">
                    {activeStation.pic_name}
                  </p>
                </div>
              </div>
            </div>

            {/* Warehouse Storage Capacity Bar */}
            <div className={`p-4 rounded-2xl border space-y-2 ${capacityPct >= 85 ? "bg-amber-500/10 border-amber-500/35" : "bg-muted/40 border-border"}`}>
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <Scale className={`w-4 h-4 ${capacityPct >= 85 ? "text-amber-600 dark:text-amber-400" : "text-primary"}`} />
                  Kapasitas Gudang Sampah {activeStation.rw}
                </span>
                <span className={`font-black ${capacityPct >= 85 ? "text-rose-600 dark:text-rose-400" : "text-primary"}`}>
                  {activeStation.current_stock_kg} / {activeStation.capacity_kg} kg ({capacityPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    capacityPct >= 85
                      ? "bg-gradient-to-r from-amber-500 to-rose-500"
                      : capacityPct >= 75
                      ? "bg-gradient-to-r from-emerald-500 to-sky-500"
                      : "bg-primary"
                  }`}
                  style={{ width: `${capacityBarPct}%` }}
                />
              </div>

              {capacityPct >= 85 && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {capacityPct > 100
                      ? `Stok melebihi kapasitas (${capacityPct}%) — prioritaskan penjemputan armada B2B agar setoran warga tetap lancar.`
                      : `Gudang hampir penuh (${capacityPct}%) — prioritas penjemputan armada B2B agar setoran warga tetap lancar.`}
                  </span>
                </div>
              )}

              {/* Category Breakdown Pills */}
              <div className="pt-2 flex flex-wrap gap-1.5">
                {activeStation.top_categories.map((cat, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-card border border-border text-[11px] font-semibold text-foreground"
                  >
                    <Recycle className="w-3 h-3 text-emerald-500" />
                    {cat.name}: <strong className="text-primary">{cat.weight_kg} kg</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${activeStation.lat},${activeStation.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1"
            >
              <Button
                type="button"
                variant="outline"
                className="w-full rounded-xl font-bold gap-1.5 text-xs h-10"
              >
                <Navigation className="w-3.5 h-3.5 text-primary" />
                Rute Google Maps
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
            </a>

            {onSelectForB2B && activeStation.top_categories[0] && (
              <Button
                type="button"
                onClick={() =>
                  onSelectForB2B(
                    activeStation.top_categories[0].name,
                    activeStation.top_categories[0].weight_kg,
                    activeStation.rwCode
                  )
                }
                className="flex-1 rounded-xl font-bold gap-1.5 text-xs h-10 bg-sky-600 hover:bg-sky-700 text-white"
              >
                <Building2 className="w-3.5 h-3.5" />
                Pickup Stok {activeStation.rw}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
