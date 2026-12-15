"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MapContainer, TileLayer, Marker, Circle, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, MapPin, Navigation } from "lucide-react";

// Fix Leaflet's default icon path issues in React
delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

export interface ReverseGeocodeResult {
  lat: number;
  lng: number;
  accuracy?: number;
  displayName: string;
  streetAddress: string;
  village?: string;
  district?: string;
  city?: string;
  province?: string;
  postcode?: string;
}

interface MapPickerProps {
  onLocationSelect: (lat: number, lng: number, resolved?: ReverseGeocodeResult) => void;
  lat?: number;
  lng?: number;
  zoom?: number;
  accuracyMeters?: number | null;
  onRequestGps?: () => void;
  gpsLoading?: boolean;
}

const emptySubscribe = () => () => {};

interface NominatimReverseResponse {
  display_name?: string;
  address?: Record<string, string>;
}

interface BigDataCloudReverseResponse {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  postcode?: string;
  localityInfo?: {
    administrative?: Array<{ adminLevel?: number; name?: string }>;
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const data = (await response.json()) as T;
    return { response, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function reverseGeocodeCoords(lat: number, lng: number, accuracy?: number): Promise<ReverseGeocodeResult> {
  // Primary: OpenStreetMap Nominatim at street/building level (zoom=18)
  try {
    const { response: res, data } = await fetchJsonWithTimeout<NominatimReverseResponse>(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=id`,
      3500
    );
    if (res.ok) {
      const addr = data?.address || {};
      const roadParts = [
        addr.road || addr.pedestrian || addr.footway || addr.path || addr.residential,
        addr.house_number ? `No. ${addr.house_number}` : "",
        addr.building || addr.amenity || addr.shop || "",
      ].filter(Boolean);

      const village = addr.village || addr.neighbourhood || addr.hamlet || addr.quarter || "";
      const district = addr.city_district || addr.suburb || addr.district || addr.municipality || "";
      const city = addr.city || addr.town || addr.county || addr.regency || "";
      const province = addr.state || addr.region || "";
      const postcode = addr.postcode || "";

      const streetAddress =
        roadParts.join(" ") ||
        [village, district].filter(Boolean).join(", ") ||
        (data.display_name ? String(data.display_name).split(",").slice(0, 3).join(", ").trim() : "");

      return {
        lat,
        lng,
        accuracy,
        displayName: data.display_name || streetAddress || `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        streetAddress: streetAddress || data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        village,
        district,
        city,
        province,
        postcode,
      };
    }
  } catch {
    // Fallback below
  }

  // Fallback: BigDataCloud client-side reverse geocoding (CORS-friendly, no key required)
  try {
    const { response: res, data } = await fetchJsonWithTimeout<BigDataCloudReverseResponse>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`,
      3500
    );
    if (res.ok) {
      const city = data.city || data.locality || "";
      const province = data.principalSubdivision || "";
      const district =
        data.localityInfo?.administrative?.find((a) => a.adminLevel === 6 || a.adminLevel === 7)?.name ||
        data.locality ||
        "";
      const streetAddress = [data.locality, city, province].filter(Boolean).join(", ");
      return {
        lat,
        lng,
        accuracy,
        displayName: streetAddress || `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        streetAddress: streetAddress || `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        district,
        city,
        province,
        postcode: data.postcode || "",
      };
    }
  } catch {
    // Final coordinate fallback
  }

  return {
    lat,
    lng,
    accuracy,
    displayName: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    streetAddress: `Lokasi GPS (${lat.toFixed(6)}, ${lng.toFixed(6)})`,
  };
}

function InteractivePin({
  position,
  onPick,
}: {
  position: [number, number];
  onPick: (lat: number, lng: number) => void;
}) {
  const markerRef = useRef<L.Marker>(null);

  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker) {
          const { lat, lng } = marker.getLatLng();
          onPick(lat, lng);
        }
      },
    }),
    [onPick]
  );

  return <Marker draggable ref={markerRef} position={position} eventHandlers={eventHandlers} />;
}

function MapFlyController({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.9 });
  }, [center, zoom, map]);
  return null;
}

export default function MapPicker({
  onLocationSelect,
  lat = -6.200000,
  lng = 106.816666,
  zoom = 16,
  accuracyMeters = null,
  onRequestGps,
  gpsLoading = false,
}: MapPickerProps) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const safeLat = Number.isFinite(lat) ? lat : -6.200000;
  const safeLng = Number.isFinite(lng) ? lng : 106.816666;
  const center: [number, number] = useMemo(() => [safeLat, safeLng], [safeLat, safeLng]);

  const handlePinPick = async (pickedLat: number, pickedLng: number) => {
    // Update pin immediately so UI feels instant
    onLocationSelect(pickedLat, pickedLng);
    setResolvingAddress(true);
    try {
      const resolved = await reverseGeocodeCoords(pickedLat, pickedLng);
      onLocationSelect(pickedLat, pickedLng, resolved);
    } finally {
      setResolvingAddress(false);
    }
  };

  if (!mounted) {
    return <div className="h-64 w-full bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-2">
      <div className="h-64 sm:h-72 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 z-10 relative">
        <MapContainer
          center={center}
          zoom={zoom}
          scrollWheelZoom={true}
          style={{ height: "100%", width: "100%", zIndex: 10 }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapFlyController center={center} zoom={zoom} />
          {accuracyMeters && accuracyMeters > 0 && accuracyMeters <= 2000 && (
            <Circle
              center={center}
              radius={accuracyMeters}
              pathOptions={{
                color: "#0ea5e9",
                fillColor: "#38bdf8",
                fillOpacity: 0.18,
                weight: 1.5,
              }}
            />
          )}
          <InteractivePin position={center} onPick={handlePinPick} />
        </MapContainer>

        {/* Floating GPS Recenter Button on Map */}
        {onRequestGps && (
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="absolute top-3 right-3 z-[400] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-bold hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60"
            title="Deteksi lokasi GPS akurat"
          >
            {gpsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
            ) : (
              <Crosshair className="w-3.5 h-3.5 text-primary" />
            )}
            <span>{gpsLoading ? "Mencari GPS..." : "Lokasi Saya"}</span>
          </button>
        )}

        {/* Resolving Address Pill */}
        {resolvingAddress && (
          <div className="absolute bottom-3 left-3 z-[400] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-[11px] font-semibold shadow-md">
            <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
            Membaca alamat titik peta...
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground px-1">
        <span className="inline-flex items-center gap-1 font-medium">
          <MapPin className="w-3 h-3 text-primary shrink-0" />
          Geser pin atau klik peta untuk menyesuaikan titik rumah secara presisi
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] bg-muted px-2 py-0.5 rounded-md text-foreground">
          <Navigation className="w-2.5 h-2.5 text-primary" />
          {safeLat.toFixed(6)}, {safeLng.toFixed(6)}
          {accuracyMeters ? ` (±${Math.round(accuracyMeters)}m)` : ""}
        </span>
      </div>
    </div>
  );
}
