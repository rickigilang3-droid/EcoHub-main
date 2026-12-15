"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { QRCodeSVG } from "qrcode.react";
import { useCart } from "@/context/CartContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/components/ui/toast-provider";
import { ArrowLeft, CheckCircle2, Package, MapPin, Truck, CreditCard, Leaf, Plus, QrCode, Building, Copy, Crosshair, Loader2, X, Banknote, Wallet, Coins, Store, Clock, Navigation } from "lucide-react";
import { safeFetchJson } from "@/lib/api";
import { ECO_POINT_VALUE_IDR, isDigitalVoucherItem, isFullRedemptionAllowed, pointsRequiredForIdr, pointsToIdr } from "@/lib/eco-points";
import { ACTIVE_RW, getRwStation } from "@/lib/rw-stations";
import type { ReverseGeocodeResult } from "@/components/map-picker";

const MapPicker = dynamic(() => import("@/components/map-picker"), { ssr: false });

function normalizeRegionName(name: string) {
  return name
    .toUpperCase()
    .replace(/^(PROVINSI|DAERAH KHUSUS IBUKOTA|DKI|KABUPATEN|KAB\.|KOTA ADMINISTRASI|KOTA|KECAMATAN|KEC\.|KELURAHAN|KEL\.|DESA)\s+/gi, "")
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchRegionByName<T extends { id: string; name: string }>(list: T[], target?: string): T | undefined {
  if (!target || list.length === 0) return undefined;
  const normTarget = normalizeRegionName(target);
  if (!normTarget) return undefined;
  return (
    list.find((item) => normalizeRegionName(item.name) === normTarget) ||
    list.find((item) => normalizeRegionName(item.name).includes(normTarget) || normTarget.includes(normalizeRegionName(item.name)))
  );
}

interface Address {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  full_address: string;
  city_id?: string;
  province_id?: string;
  lat: number;
  lng: number;
  is_primary: boolean;
}

interface ShippingCost {
  service: string;
  description: string;
  cost: [{
    value: number;
    etd: string;
    note: string;
  }]
}

interface CheckoutOrder {
  id: string;
  status: string;
}

interface CheckoutResult {
  orders: CheckoutOrder[];
  voucher_codes: { product_name: string; code: string }[];
  checkout_reference: string;
  payment_method?: string;
  remaining_eco_points?: number;
  summary: { total_points_used: number; total_due_idr?: number };
  qris: {
    qr_string: string;
    amount_idr: number;
    method?: string;
    expires_at: string;
    simulated: boolean;
  } | null;
}


export default function CheckoutPage() {
  const { items, totalPrice, totalPointsUsed, totalPointsDiscountIdr, totalFinalPrice, updatePoints, setItemRedeemFull, clearCart } = useCart();
  const hasPhysicalItems = items.some((item) => !isDigitalVoucherItem(item));
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  
  // Addresses state
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  // Modal State
  const [showQRModal, setShowQRModal] = useState(false);
  const [qrisData, setQrisData] = useState<NonNullable<CheckoutResult["qris"]> | null>(null);
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResult | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"QRIS" | "TUNAI" | "TRANSFER" | "EWALLET">("QRIS");
  const [userPoints, setUserPoints] = useState(0);
  const [shippingPoints, setShippingPoints] = useState(0);

  const syncUserEcoPoints = (nextPoints?: number) => {
    if (typeof nextPoints !== "number" || !Number.isFinite(nextPoints)) return;
    setUserPoints(nextPoints);
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("user");
        if (raw) {
          const parsed = JSON.parse(raw);
          parsed.eco_points = nextPoints;
          localStorage.setItem("user", JSON.stringify(parsed));
        }
        window.dispatchEvent(new Event("ecohub-auth-changed"));
      } catch {
        // Ignore storage errors
      }
    }
  };

  // RajaOngkir state
  const [provinces, setProvinces] = useState<any[]>([]);
  const [cities, setCities] = useState<any[]>([]);
  const [shippingOptions, setShippingOptions] = useState<ShippingCost[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<number>(0);
  const [loadingShipping, setLoadingShipping] = useState(false);
  const [selectedCourier, setSelectedCourier] = useState<string>("gojek");
  const [deliveryMethod, setDeliveryMethod] = useState<"COURIER" | "SELF_PICKUP">("COURIER");
  const [userRw, setUserRw] = useState<string>(ACTIVE_RW);
  
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);

  // Address Suggestions State
  const [addressSuggestions, setAddressSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestionRef = useRef<HTMLDivElement>(null);

  // New Address Form State
  const [newAddress, setNewAddress] = useState({
    label: "Rumah",
    recipient: "",
    phone: "",
    full_address: "",
    province_id: "",
    city_id: "",
    district_id: "",
    village_id: "",
    lat: -6.200000,
    lng: 106.816666,
    is_primary: true
  });
  const [savingAddress, setSavingAddress] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [addressResolving, setAddressResolving] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [mapZoom, setMapZoom] = useState<number>(14);
  const [detectedRegionSummary, setDetectedRegionSummary] = useState<string>("");
  
  const [rtRw, setRtRw] = useState("");
  const [postalCode, setPostalCode] = useState("");

  const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
  const isSelfPickup = hasPhysicalItems && deliveryMethod === "SELF_PICKUP";
  const posStation = getRwStation(userRw);
  const effectiveShippingCost = hasPhysicalItems && !isSelfPickup ? selectedShipping : 0;
  const maxShippingPoints = hasPhysicalItems && !isSelfPickup
    ? Math.min(
        pointsRequiredForIdr(effectiveShippingCost),
        Math.max(0, userPoints - totalPointsUsed),
      )
    : 0;
  const effectiveShippingPoints = hasPhysicalItems && !isSelfPickup ? Math.min(shippingPoints, maxShippingPoints) : 0;
  const shippingDiscount = hasPhysicalItems && !isSelfPickup
    ? Math.min(pointsToIdr(effectiveShippingPoints), effectiveShippingCost)
    : 0;
  const totalDue = Math.max(0, totalFinalPrice + effectiveShippingCost - shippingDiscount);

  useEffect(() => {
    setMounted(true);
    try {
      const rawUser = localStorage.getItem("user");
      if (rawUser) {
        const parsed = JSON.parse(rawUser);
        if (typeof parsed?.rw === "string" && parsed.rw.trim()) {
          setUserRw(parsed.rw.trim());
        }
      }
    } catch {
      // ignore stored user error
    }
    fetchAddresses();
    fetchProvinces();
  }, []);

  // If browser location permission is already granted, auto-lock accurate GPS when modal opens
  useEffect(() => {
    if (!showAddAddress || typeof navigator === "undefined" || !("permissions" in navigator)) return;
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((status) => {
        if (status.state === "granted") {
          handleDetectGpsLocation();
        }
      })
      .catch(() => {
        // Ignore browsers without permissions query for geolocation
      });
  }, [showAddAddress]);

  useEffect(() => {
    if (!hasPhysicalItems || isSelfPickup) {
      setShippingOptions([]);
      setSelectedShipping(0);
      setShippingPoints(0);
      return;
    }
    if (selectedAddressId) {
      const addr = addresses.find(a => a.id === selectedAddressId);
      if (addr) {
        fetchShippingCost(addr.city_id || "153");
      }
    }
  }, [hasPhysicalItems, isSelfPickup, selectedAddressId, selectedCourier, addresses]);

  // Click outside to close suggestions
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (suggestionRef.current && !suggestionRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch Suggestions when address is typed
  useEffect(() => {
    if (newAddress.full_address && newAddress.full_address.length > 3 && showSuggestions) {
      const fetchSuggestions = async () => {
        const selVil = villages.find(v => v.id === newAddress.village_id)?.name || "";
        const selDist = districts.find(d => d.id === newAddress.district_id)?.name || "";
        const selCity = cities.find(c => c.id === newAddress.city_id)?.name || "";
        
        const queryContext = [selVil, selDist, selCity].filter(Boolean).join(", ");
        const q = `${newAddress.full_address}${queryContext ? `, ${queryContext}` : ""}`;
        
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=id&limit=5`);
          const data = await res.json();
          setAddressSuggestions(data);
        } catch (err) {
          console.error(err);
        }
      };
      
      const timer = setTimeout(fetchSuggestions, 800);
      return () => clearTimeout(timer);
    }
  }, [newAddress.full_address, newAddress.village_id, newAddress.district_id, newAddress.city_id, showSuggestions]);

  const fetchProvinces = async (): Promise<any[]> => {
    try {
      const res = await fetch("https://www.emsifa.com/api-wilayah-indonesia/api/provinces.json");
      const data = await res.json();
      setProvinces(data);
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error("Gagal mengambil data provinsi", err);
      return [];
    }
  };

  const fetchCities = async (provinceId: string): Promise<any[]> => {
    try {
      const res = await fetch(`https://www.emsifa.com/api-wilayah-indonesia/api/regencies/${provinceId}.json`);
      const data = await res.json();
      setCities(data);
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error("Gagal mengambil data kota", err);
      return [];
    }
  };

  const fetchDistricts = async (cityId: string): Promise<any[]> => {
    try {
      const res = await fetch(`https://www.emsifa.com/api-wilayah-indonesia/api/districts/${cityId}.json`);
      const data = await res.json();
      setDistricts(data);
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error("Gagal mengambil data kecamatan", err);
      return [];
    }
  };

  const fetchVillages = async (districtId: string): Promise<any[]> => {
    try {
      const res = await fetch(`https://www.emsifa.com/api-wilayah-indonesia/api/villages/${districtId}.json`);
      const data = await res.json();
      setVillages(data);
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error("Gagal mengambil data kelurahan", err);
      return [];
    }
  };

  const applyResolvedLocation = async (resolved: ReverseGeocodeResult) => {
    setNewAddress((prev) => ({
      ...prev,
      lat: resolved.lat,
      lng: resolved.lng,
      full_address: resolved.streetAddress || resolved.displayName || prev.full_address,
    }));
    if (resolved.postcode) {
      setPostalCode(resolved.postcode);
    }
    const regionParts = [resolved.village, resolved.district, resolved.city, resolved.province].filter(Boolean);
    setDetectedRegionSummary(regionParts.join(", "));
    setShowSuggestions(false);

    // Best-effort auto-match Provinsi -> Kota -> Kecamatan -> Kelurahan dropdowns
    try {
      const provList = provinces.length > 0 ? provinces : await fetchProvinces();
      const matchedProv = matchRegionByName(provList, resolved.province);
      if (!matchedProv) return;

      setNewAddress((prev) => ({ ...prev, province_id: matchedProv.id }));
      const cityList = await fetchCities(matchedProv.id);
      const matchedCity = matchRegionByName(cityList, resolved.city);
      if (!matchedCity) return;

      setNewAddress((prev) => ({ ...prev, province_id: matchedProv.id, city_id: matchedCity.id }));
      const distList = await fetchDistricts(matchedCity.id);
      const matchedDist = matchRegionByName(distList, resolved.district);
      if (!matchedDist) return;

      setNewAddress((prev) => ({
        ...prev,
        province_id: matchedProv.id,
        city_id: matchedCity.id,
        district_id: matchedDist.id,
      }));
      const vilList = await fetchVillages(matchedDist.id);
      const matchedVil = matchRegionByName(vilList, resolved.village);
      if (matchedVil) {
        setNewAddress((prev) => ({
          ...prev,
          province_id: matchedProv.id,
          city_id: matchedCity.id,
          district_id: matchedDist.id,
          village_id: matchedVil.id,
        }));
      }
    } catch {
      // Dropdown auto-match is optional; full_address + lat/lng already accurately populated
    }
  };

  const handleDetectGpsLocation = () => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      toast.error("GPS Tidak Didukung", "Browser Anda tidak mendukung fitur lokasi GPS.");
      return;
    }

    setGpsLoading(true);

    const finalizePosition = async (pos: GeolocationPosition) => {
      const { latitude, longitude, accuracy } = pos.coords;
      const coordinateFallback = `Lokasi GPS (${latitude.toFixed(6)}, ${longitude.toFixed(6)})`;
      setGpsAccuracy(accuracy);
      setMapZoom(18);
      setGpsLoading(false);
      setAddressResolving(true);
      setNewAddress((prev) => ({
        ...prev,
        lat: latitude,
        lng: longitude,
        full_address: coordinateFallback,
      }));

      try {
        const { reverseGeocodeCoords } = await import("@/components/map-picker");
        const resolved = await reverseGeocodeCoords(latitude, longitude, accuracy);
        void applyResolvedLocation(resolved);
        if (resolved.streetAddress.startsWith("Lokasi GPS (")) {
          toast.info(
            "Titik GPS Terkunci",
            `Alamat jalan tidak tersedia. Koordinat tersimpan; silakan lengkapi alamat manual (akurasi ±${Math.round(accuracy)} meter).`
          );
        } else {
          toast.success(
            "Lokasi GPS Akurat Ditemukan!",
            `Titik peta & alamat otomatis terisi (akurasi ±${Math.round(accuracy)} meter).`
          );
        }
      } catch {
        toast.info(
          "Titik GPS Terkunci",
          "Koordinat tersimpan, tetapi alamat otomatis tidak tersedia. Silakan lengkapi detail jalan/nomor rumah."
        );
      } finally {
        setAddressResolving(false);
      }
    };

    // Keep the best reading briefly, then continue with it rather than waiting indefinitely for a finer fix.
    let bestPos: GeolocationPosition | null = null;
    let settled = false;
    let refinementExpired = false;
    let watchId: number | null = null;
    let locationTimeout: ReturnType<typeof setTimeout> | null = null;

    const refineTimeout = setTimeout(() => {
      refinementExpired = true;
      if (bestPos) {
        finish(bestPos);
      }
    }, 3500);

    const finish = (pos: GeolocationPosition) => {
      if (settled) return;
      settled = true;
      clearTimeout(refineTimeout);
      if (locationTimeout) clearTimeout(locationTimeout);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      void finalizePosition(pos);
    };

    locationTimeout = setTimeout(() => {
      if (settled) return;
      if (bestPos) {
        finish(bestPos);
        return;
      }
      settled = true;
      clearTimeout(refineTimeout);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      setGpsLoading(false);
      toast.error("Gagal Mendeteksi Lokasi", "GPS tidak memberikan lokasi dalam 10 detik. Periksa izin lokasi dan coba lagi.");
    }, 10000);

    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (settled) return;
          if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
            bestPos = pos;
          }
          if (pos.coords.accuracy <= 35 || refinementExpired) {
            clearTimeout(refineTimeout);
            finish(pos);
          }
        },
        (err) => {
          if (settled) return;
          clearTimeout(refineTimeout);
          if (watchId !== null) navigator.geolocation.clearWatch(watchId);
          if (bestPos) {
            finish(bestPos);
            return;
          }
          settled = true;
          if (locationTimeout) clearTimeout(locationTimeout);
          setGpsLoading(false);
          const msg =
            err.code === err.PERMISSION_DENIED
              ? "Izin lokasi ditolak. Aktifkan izin Lokasi/GPS di browser lalu coba lagi."
              : err.code === err.POSITION_UNAVAILABLE
              ? "Sinyal GPS belum tersedia. Pastikan GPS perangkat Anda aktif."
              : "Waktu deteksi lokasi habis. Coba nyalakan GPS lalu klik lagi.";
          toast.error("Gagal Mendeteksi Lokasi", msg);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }
      );
    } catch {
      settled = true;
      clearTimeout(refineTimeout);
      if (locationTimeout) clearTimeout(locationTimeout);
      setGpsLoading(false);
      toast.error("Gagal Mendeteksi Lokasi", "Browser tidak dapat memulai layanan GPS. Periksa izin lokasi lalu coba lagi.");
    }
  };

  const geocodeRegionToMap = async (queryText: string, targetZoom = 14) => {
    if (!queryText.trim()) return;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryText + ", Indonesia")}&countrycodes=id&limit=1`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const fetchedLat = parseFloat(data[0].lat);
        const fetchedLon = parseFloat(data[0].lon);
        if (Number.isFinite(fetchedLat) && Number.isFinite(fetchedLon)) {
          setGpsAccuracy(null);
          setMapZoom(targetZoom);
          setNewAddress((prev) => ({ ...prev, lat: fetchedLat, lng: fetchedLon }));
        }
      }
    } catch {
      // Non-blocking map preview helper
    }
  };

  const handleProvinceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const pId = e.target.value;
    setNewAddress((prev) => ({ ...prev, province_id: pId, city_id: "", district_id: "", village_id: "" }));
    setCities([]);
    setDistricts([]);
    setVillages([]);
    if (pId) {
      void fetchCities(pId);
      const provName = provinces.find((p) => p.id === pId)?.name;
      if (provName) void geocodeRegionToMap(provName, 11);
    }
  };

  const handleCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const cId = e.target.value;
    setNewAddress((prev) => ({ ...prev, city_id: cId, district_id: "", village_id: "" }));
    setDistricts([]);
    setVillages([]);
    if (cId) {
      void fetchDistricts(cId);
      const cityName = cities.find((c) => c.id === cId)?.name;
      const provName = provinces.find((p) => p.id === newAddress.province_id)?.name;
      if (cityName) void geocodeRegionToMap([cityName, provName].filter(Boolean).join(", "), 13);
    }
  };

  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const dId = e.target.value;
    setNewAddress((prev) => ({ ...prev, district_id: dId, village_id: "" }));
    setVillages([]);
    if (dId) {
      void fetchVillages(dId);
      const distName = districts.find((d) => d.id === dId)?.name;
      const cityName = cities.find((c) => c.id === newAddress.city_id)?.name;
      if (distName) void geocodeRegionToMap([distName, cityName].filter(Boolean).join(", "), 15);
    }
  };

  const handleVillageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const vId = e.target.value;
    setNewAddress((prev) => ({ ...prev, village_id: vId }));
    if (vId) {
      const vilName = villages.find((v) => v.id === vId)?.name;
      const distName = districts.find((d) => d.id === newAddress.district_id)?.name;
      const cityName = cities.find((c) => c.id === newAddress.city_id)?.name;
      if (vilName) void geocodeRegionToMap([vilName, distName, cityName].filter(Boolean).join(", "), 16);
    }
  };

  const fetchAddresses = async () => {
    setLoadingAddresses(true);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        router.push("/login");
        return;
      }
      const res = await fetch(`${API}/api/addresses/my`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await safeFetchJson(res);
      const userRes = await fetch(`${API}/api/users/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const userData = await safeFetchJson(userRes);
      if (userData.success) {
        setUserPoints(userData.data.eco_points ?? userData.data.points ?? 0);
        setNewAddress((prev) => ({
          ...prev,
          recipient: prev.recipient || userData.data.name || "",
        }));
      }
      if (data.success) {
        setAddresses(data.data);
        const primary = data.data.find((a: Address) => a.is_primary);
        if (primary) setSelectedAddressId(primary.id);
        else if (data.data.length > 0) setSelectedAddressId(data.data[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAddresses(false);
    }
  };
  const fetchShippingCost = async (cityId: string) => {
    setLoadingShipping(true);
    setShippingOptions([]);
    setSelectedShipping(0);
    try {
      const token = localStorage.getItem("token");
      const totalWeight = items.reduce((acc, item) => acc + (item.quantity * 500), 0) || 1000;
      
      const res = await fetch(`${API}/api/shipping/cost`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          destination: cityId,
          weight: totalWeight,
          courier: selectedCourier
        })
      });
      const data = await safeFetchJson(res);
      if (data.success && data.data.length > 0) {
        setShippingOptions(data.data[0].costs);
        if (data.data[0].costs.length > 0) {
          setSelectedShipping(data.data[0].costs[0].cost[0].value);
        }
      }
    } catch (err) {
      console.error("Gagal memuat ongkos kirim");
    } finally {
      setLoadingShipping(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanLabel = newAddress.label.trim() || "Rumah";
    const cleanRecipient = newAddress.recipient.trim();
    const cleanPhone = newAddress.phone.trim();
    const cleanStreet = newAddress.full_address.trim();

    if (!cleanRecipient) {
      toast.error("Nama Penerima Kosong", "Silakan isi nama penerima terlebih dahulu.");
      return;
    }
    if (!cleanPhone) {
      toast.error("Nomor HP Kosong", "Silakan isi nomor HP penerima yang aktif.");
      return;
    }
    if (!cleanStreet) {
      toast.error("Alamat Lengkap Kosong", "Klik 'Nyalakan Lokasi GPS' atau ketik alamat lengkap Anda.");
      return;
    }

    setSavingAddress(true);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Sesi Berakhir", "Silakan login kembali untuk menyimpan alamat.");
        router.push("/login");
        return;
      }

      const selProv = provinces.find((p) => p.id === newAddress.province_id);
      const selCity = cities.find((c) => c.id === newAddress.city_id);
      const selDist = districts.find((d) => d.id === newAddress.district_id);
      const selVil = villages.find((v) => v.id === newAddress.village_id);

      const regionSuffixParts: string[] = [];
      if (selVil && !cleanStreet.toLowerCase().includes(selVil.name.toLowerCase())) {
        regionSuffixParts.push(`Kel. ${selVil.name}`);
      }
      if (selDist && !cleanStreet.toLowerCase().includes(selDist.name.toLowerCase())) {
        regionSuffixParts.push(`Kec. ${selDist.name}`);
      }
      if (selCity && !cleanStreet.toLowerCase().includes(selCity.name.toLowerCase())) {
        regionSuffixParts.push(selCity.name);
      }
      if (selProv && !cleanStreet.toLowerCase().includes(selProv.name.toLowerCase())) {
        regionSuffixParts.push(selProv.name);
      }
      if (regionSuffixParts.length === 0 && detectedRegionSummary && !cleanStreet.toLowerCase().includes(detectedRegionSummary.toLowerCase())) {
        regionSuffixParts.push(detectedRegionSummary);
      }
      if (rtRw.trim()) regionSuffixParts.push(`RT/RW ${rtRw.trim()}`);
      if (postalCode.trim() && !cleanStreet.includes(postalCode.trim())) {
        regionSuffixParts.push(`Kode Pos ${postalCode.trim()}`);
      }

      const full_address_combined = [cleanStreet, ...regionSuffixParts].filter(Boolean).join(", ");
      const payload = {
        label: cleanLabel,
        recipient: cleanRecipient,
        phone: cleanPhone,
        full_address: full_address_combined,
        province_id: newAddress.province_id || undefined,
        city_id: newAddress.city_id || "153",
        lat: Number.isFinite(newAddress.lat) ? newAddress.lat : -6.200000,
        lng: Number.isFinite(newAddress.lng) ? newAddress.lng : 106.816666,
        is_primary: newAddress.is_primary,
      };

      const res = await fetch(`${API}/api/addresses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await safeFetchJson(res);
      if (res.ok && data.success) {
        setShowAddAddress(false);
        toast.success("Alamat berhasil disimpan!", "Alamat pengiriman baru langsung dipilih untuk checkout.");
        await fetchAddresses();
        if (data.data?.id) {
          setSelectedAddressId(data.data.id);
        }
        setNewAddress((prev) => ({
          ...prev,
          label: "Rumah",
          full_address: "",
          province_id: "",
          city_id: "",
          district_id: "",
          village_id: "",
        }));
        setRtRw("");
        setPostalCode("");
        setDetectedRegionSummary("");
        setGpsAccuracy(null);
      } else {
        toast.error("Gagal menyimpan alamat", data.message || "Periksa kembali kelengkapan data alamat.");
      }
    } catch {
      toast.error("Gangguan Koneksi", "Tidak dapat terhubung ke server.");
    } finally {
      setSavingAddress(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (hasPhysicalItems && !isSelfPickup && !selectedAddressId) {
      toast.info("Pilih Alamat Pengiriman", "Silakan pilih atau tambahkan alamat pengiriman terlebih dahulu.");
      return;
    }
    if (hasPhysicalItems && !isSelfPickup && selectedShipping === 0) {
      toast.info("Pilih Pengiriman", "Pilih layanan kurir dan ongkir sebelum melanjutkan.");
      return;
    }
    
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const activePaymentMethod = totalDue > 0 ? paymentMethod : "ECO_POINTS";
      const payload = {
        items: items.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
          points_used: item.points_used,
          redeem_full: item.redeem_full,
        })),
        payment_method: activePaymentMethod,
        shipping_address_id: hasPhysicalItems && !isSelfPickup ? selectedAddressId : undefined,
        shipping_cost_idr: effectiveShippingCost,
        shipping_points_used: hasPhysicalItems && !isSelfPickup ? effectiveShippingPoints : 0,
        courier: !hasPhysicalItems ? undefined : isSelfPickup ? "SELF_PICKUP" : selectedCourier.toUpperCase(),
      };

      const res = await fetch(`${API}/api/orders/bulk`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await safeFetchJson(res);
      if (data.success) {
        syncUserEcoPoints(data.data.remaining_eco_points);
        setCheckoutResult(data.data);
        if (data.data.qris) {
          setQrisData(data.data.qris);
          setShowQRModal(true);
        } else {
          sessionStorage.setItem("ecohub_checkout_result", JSON.stringify(data.data));
          toast.success(
            "Pembelian Berhasil!",
            data.data.summary?.total_points_used > 0
              ? `Poin langsung berkurang ${data.data.summary.total_points_used.toLocaleString("id-ID")} pts. Sisa saldo: ${(data.data.remaining_eco_points ?? 0).toLocaleString("id-ID")} pts.`
              : "Pesanan berhasil diproses."
          );
          clearCart();
          router.push("/checkout/success");
        }
      } else {
        toast.error("Gagal Checkout", data.message || "Terjadi kesalahan saat memproses pesanan.");
      }
    } catch (err) {
      toast.error("Gangguan Koneksi", "Terjadi kesalahan koneksi saat checkout.");
    } finally {
      setLoading(false);
    }
  };

  const simulatePaymentSuccess = async () => {
    if (!checkoutResult) return;
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const pendingOrders = checkoutResult.orders.filter((order) => order.status === "PENDING");
      if (pendingOrders.length > 0) {
        const res = await fetch(`${API}/api/orders/${pendingOrders[0].id}/pay`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await safeFetchJson(res);
        if (!res.ok || !data.success) {
          throw new Error(data.message || "Pembayaran simulasi gagal diproses");
        }
      }
      sessionStorage.setItem("ecohub_checkout_result", JSON.stringify({
        ...checkoutResult,
        payment_method: paymentMethod,
        orders: checkoutResult.orders.map((order) => {
          return order.status === "PENDING" ? { ...order, status: "PAID" } : order;
        }),
      }));
      setShowQRModal(false);
      clearCart();
      router.push("/checkout/success");
    } catch (error) {
      toast.error("Pembayaran Gagal", error instanceof Error ? error.message : "Pembayaran simulasi gagal diproses.");
    } finally {
      setLoading(false);
    }
  };

  const cancelCheckout = async () => {
    if (!checkoutResult) return;
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const pendingOrders = checkoutResult.orders.filter((order) => order.status === "PENDING");
      if (pendingOrders.length > 0) {
        const res = await fetch(`${API}/api/orders/${pendingOrders[0].id}/cancel`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await safeFetchJson(res);
        if (!res.ok || !data.success) {
          throw new Error(data.message || "Pesanan tidak dapat dibatalkan");
        }
        syncUserEcoPoints((data as { remaining_eco_points?: number }).remaining_eco_points);
      }
      setShowQRModal(false);
      setCheckoutResult(null);
      setQrisData(null);
      toast.info("Pesanan Dibatalkan", "Poin dan stok telah dikembalikan ke akun Anda.");
    } catch (error) {
      toast.error("Gagal Membatalkan", error instanceof Error ? error.message : "Pesanan tidak dapat dibatalkan.");
    } finally {
      setLoading(false);
    }
  };

  if (!mounted) return null;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
        <Package className="w-24 h-24 text-slate-300 dark:text-slate-700 mb-6" />
        <h2 className="text-2xl font-bold mb-2 text-foreground">Keranjang Masih Kosong</h2>
        <Link href="/marketplace">
          <Button size="lg" className="rounded-full shadow-md mt-4">Kembali ke Katalog Produk</Button>
        </Link>
      </div>
    );
  }

  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(num);
  };

  return (
    <>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 lg:py-12 relative">
        


        <div className="container max-w-6xl mx-auto px-4">
          <div className="flex items-center gap-4 mb-8">
            <Link href="/marketplace">
              <Button variant="ghost" size="icon" className="rounded-full bg-card hover:bg-muted shadow-sm border border-border"><ArrowLeft className="w-5 h-5" /></Button>
            </Link>
            <div>
              <h1 className="text-2xl font-black text-foreground">Checkout</h1>
            </div>
            <div className="ml-auto">
              <ThemeToggle />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              {/* Item Pesanan & Split Payment Controls */}
              <div className="bg-white dark:bg-slate-900 rounded-[24px] p-6 lg:p-8 border shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <h2 className="text-xl font-bold flex items-center gap-3">
                    <Coins className="text-emerald-500" /> Item Pesanan &amp; Split Eco-Points
                  </h2>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    Saldo Anda: {userPoints.toLocaleString("id-ID")} pts (1 pt = Rp100)
                  </span>
                </div>

                <div className="space-y-4">
                  {items.map((item) => {
                    const subtotal = item.price_idr * item.quantity;
                    const subtotalPts = Math.floor(subtotal / ECO_POINT_VALUE_IDR);
                    const effectiveCap = (item.max_point_discount || 0) > 0
                      ? item.max_point_discount * item.quantity
                      : subtotalPts;
                    const pointsUsedElsewhere = Math.max(0, totalPointsUsed - item.points_used);
                    const availableForItem = Math.max(0, userPoints - pointsUsedElsewhere - effectiveShippingPoints);
                    const maxItemPoints = Math.min(effectiveCap, subtotalPts, availableForItem);
                    const canRedeemFullItem = isFullRedemptionAllowed(item) && availableForItem >= pointsRequiredForIdr(subtotal);
                    const itemCashDue = Math.max(0, subtotal - (item.redeem_full ? subtotal : pointsToIdr(item.points_used)));

                    return (
                      <div key={item.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {item.image_url && (
                              <img src={item.image_url} alt={item.name} className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-800" />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-foreground truncate">{item.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {item.quantity} × {formatRupiah(item.price_idr)} = <strong className="text-foreground">{formatRupiah(subtotal)}</strong>
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs text-muted-foreground">Bayar Tunai/Non-Tunai</p>
                            <p className="font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(itemCashDue)}</p>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-muted-foreground">
                              Split pakai Eco-Points (maks. {maxItemPoints.toLocaleString("id-ID")} pts):
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => updatePoints(item.id, 0)}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${item.points_used === 0 ? "bg-primary text-white border-primary" : "bg-card border-border hover:bg-muted"}`}
                              >
                                0 Poin (Full Cash/QRIS)
                              </button>
                              {maxItemPoints > 0 && (
                                <button
                                  type="button"
                                  onClick={() => updatePoints(item.id, maxItemPoints)}
                                  className="px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20"
                                >
                                  Maks Parsial ({maxItemPoints.toLocaleString("id-ID")} pts)
                                </button>
                              )}
                              {isFullRedemptionAllowed(item) && (
                                <button
                                  type="button"
                                  disabled={!canRedeemFullItem && !item.redeem_full}
                                  onClick={() => setItemRedeemFull(item.id, !item.redeem_full)}
                                  className={`px-2.5 py-1 rounded-md border text-xs font-semibold disabled:opacity-40 ${
                                    item.redeem_full
                                      ? "bg-emerald-600 text-white border-emerald-600"
                                      : "bg-card border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                  }`}
                                >
                                  {item.redeem_full ? "Batalkan 100% Poin" : `100% Poin (${pointsRequiredForIdr(subtotal).toLocaleString("id-ID")} pts)`}
                                </button>
                              )}
                            </div>
                          </div>

                          {!item.redeem_full && maxItemPoints > 0 && (
                            <div className="flex items-center gap-3">
                              <input
                                type="range"
                                min={0}
                                max={maxItemPoints}
                                value={Math.min(item.points_used, maxItemPoints)}
                                onChange={(e) => updatePoints(item.id, parseInt(e.target.value, 10) || 0)}
                                className="w-full accent-emerald-600"
                              />
                              <input
                                type="number"
                                min={0}
                                max={maxItemPoints}
                                value={Math.min(item.points_used, maxItemPoints)}
                                onChange={(e) => {
                                  const val = Math.max(0, Math.min(maxItemPoints, parseInt(e.target.value, 10) || 0));
                                  updatePoints(item.id, val);
                                }}
                                className="w-24 rounded-md border border-input bg-background px-2 py-1 text-right text-xs font-bold"
                                aria-label={`Eco-Points untuk ${item.name}`}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {hasPhysicalItems ? (
                <>
              {/* Delivery vs Self Pickup Selector */}
              <div className="bg-white dark:bg-slate-900 rounded-[24px] p-6 lg:p-8 border shadow-sm space-y-4">
                <div>
                  <h2 className="text-xl font-bold flex items-center gap-3">
                    <Store className="text-emerald-500" /> Metode Pengambilan Pesanan
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Pilih dikirim kurir instant ke rumah atau ambil sendiri di Pos Bank Sampah {posStation.rw} tanpa ongkos kirim.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("COURIER")}
                    className={`text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                      deliveryMethod === "COURIER"
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "border-slate-200 dark:border-slate-800 hover:border-primary/40"
                    }`}
                  >
                    <div className={`p-2.5 rounded-xl shrink-0 ${deliveryMethod === "COURIER" ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-foreground">Kirim Kurir Instant</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        GoSend / GrabExpress / SPX Instant diantar ke alamat Anda.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("SELF_PICKUP")}
                    className={`text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                      deliveryMethod === "SELF_PICKUP"
                        ? "border-emerald-500 bg-emerald-500/10 shadow-sm"
                        : "border-slate-200 dark:border-slate-800 hover:border-emerald-500/40"
                    }`}
                  >
                    <div className={`p-2.5 rounded-xl shrink-0 ${deliveryMethod === "SELF_PICKUP" ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"}`}>
                      <Store className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="font-bold text-sm text-foreground">Ambil di Pos {posStation.rw}</p>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          Gratis Rp 0
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Ambil sendiri di Pos Bank Sampah tanpa ongkir &amp; tanpa alamat rumah.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {isSelfPickup ? (
                <div className="bg-emerald-50/70 dark:bg-emerald-950/20 rounded-[24px] p-6 lg:p-8 border-2 border-emerald-500/30 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 mb-2">
                        <Store className="w-3.5 h-3.5" /> Pengambilan Mandiri ({posStation.rw})
                      </span>
                      <h2 className="text-xl font-bold text-foreground">{posStation.name}</h2>
                      <p className="text-sm text-muted-foreground mt-1">{posStation.address}</p>
                    </div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${posStation.lat},${posStation.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5" /> Rute Google Maps
                    </a>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-emerald-500/20 p-3 flex items-start gap-2.5">
                      <Clock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-foreground">Jadwal Buka Pos</p>
                        <p className="text-muted-foreground mt-0.5">{posStation.schedule}</p>
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-emerald-500/20 p-3 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-foreground">Penanggung Jawab</p>
                        <p className="text-muted-foreground mt-0.5">{posStation.pic_name} · Biaya Ongkir Rp 0</p>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                    Setelah Admin RW menandai pesanan <strong>Siap Diambil di Pos RW</strong>, silakan datang ke pos dengan menunjukkan nomor pesanan atau QR Warga Anda.
                  </p>
                </div>
              ) : (
                <>
              <div className="bg-white dark:bg-slate-900 rounded-[24px] p-6 lg:p-8 border shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-3"><MapPin className="text-blue-500" /> Alamat Pengiriman</h2>
                  <Button variant="outline" size="sm" onClick={() => setShowAddAddress(true)} className="rounded-full"><Plus className="w-4 h-4 mr-1" /> Tambah Baru</Button>
                </div>
                
                {loadingAddresses ? (
                  <div className="text-center py-8 animate-pulse">Memuat alamat...</div>
                ) : addresses.length === 0 ? (
                  <div className="text-center py-10 border-2 border-dashed rounded-xl"><p>Belum ada alamat tersimpan</p></div>
                ) : (
                  <div className="space-y-4">
                    {addresses.map((addr) => (
                      <label key={addr.id} className={`block cursor-pointer rounded-xl border-2 p-4 transition-all ${selectedAddressId === addr.id ? 'border-primary bg-primary/5' : 'hover:border-primary/30'}`}>
                        <div className="flex items-start gap-3">
                          <input type="radio" name="address" value={addr.id} checked={selectedAddressId === addr.id} onChange={() => setSelectedAddressId(addr.id)} className="mt-1" />
                          <div className="flex-1">
                            <p className="font-bold">{addr.recipient} | {addr.phone}</p>
                            <p className="text-sm font-medium">{addr.label}</p>
                            <p className="text-sm">{addr.full_address}</p>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Instant Delivery Options */}
              <div className="bg-white dark:bg-slate-900 rounded-[24px] p-6 lg:p-8 border shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="text-xl font-bold flex items-center gap-3">
                      <Truck className="text-amber-500" /> Pengiriman Instant (Gojek / Grab / Shopee)
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Pengiriman cepat khusus barang fisik dari Pos Bank Sampah RW.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 mb-5">
                  {[
                    { id: "gojek", label: "Gojek", sub: "GoSend" },
                    { id: "grab", label: "Grab", sub: "GrabExpress" },
                    { id: "shopee", label: "Shopee", sub: "SPX Instant" },
                  ].map((courier) => {
                    const active = selectedCourier === courier.id;
                    return (
                      <button
                        key={courier.id}
                        type="button"
                        onClick={() => setSelectedCourier(courier.id)}
                        className={`p-3 rounded-xl border-2 text-center transition-all ${
                          active
                            ? "border-primary bg-primary/10 text-primary shadow-xs"
                            : "border-border bg-background hover:border-primary/40"
                        }`}
                      >
                        <p className="font-bold text-sm">{courier.label}</p>
                        <p className="text-[11px] text-muted-foreground">{courier.sub}</p>
                      </button>
                    );
                  })}
                </div>

                {loadingShipping ? (
                  <div className="text-center py-8 animate-pulse">Memuat tarif pengiriman instant...</div>
                ) : shippingOptions.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Pilih alamat tujuan untuk melihat tarif pengiriman instant.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {shippingOptions.map((opt, i) => (
                      <label key={i} className={`cursor-pointer rounded-xl border-2 p-4 transition-all ${selectedShipping === opt.cost[0].value ? 'border-primary bg-primary/5' : 'hover:border-primary/50'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <input type="radio" name="courier" value={opt.cost[0].value} checked={selectedShipping === opt.cost[0].value} onChange={() => setSelectedShipping(opt.cost[0].value)} />
                            <span className="font-bold">{opt.service} - {opt.description}</span>
                          </div>
                          <span className="font-semibold">{formatRupiah(opt.cost[0].value)}</span>
                        </div>
                        <p className="text-xs pl-6 text-muted-foreground">Estimasi tiba: {opt.cost[0].etd}</p>
                      </label>
                    ))}
                  </div>
                )}
                <p className="mt-4 text-xs text-muted-foreground">
                  Pengiriman instant lokal dari Pos Bank Sampah RW (tarif simulasi Eco Hub).
                </p>
                {selectedShipping > 0 && (
                  <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold">Subsidi ongkir dengan Eco-Points</h3>
                        <p className="text-xs text-muted-foreground">1 poin = Rp100 · saldo tersedia {Math.max(0, userPoints - totalPointsUsed).toLocaleString("id-ID")} pts</p>
                      </div>
                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        -{formatRupiah(shippingDiscount)}
                      </span>
                    </div>
                    {maxShippingPoints > 0 ? (
                      <>
                        <input
                          type="range"
                          min="0"
                          max={maxShippingPoints}
                          value={effectiveShippingPoints}
                          onChange={(event) => setShippingPoints(parseInt(event.target.value, 10))}
                          className="w-full accent-emerald-600"
                        />
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{effectiveShippingPoints} pts digunakan</span>
                          {maxShippingPoints >= pointsRequiredForIdr(selectedShipping) ? (
                            <button
                              type="button"
                              className="font-semibold text-primary hover:underline"
                              onClick={() => setShippingPoints(pointsRequiredForIdr(selectedShipping))}
                            >
                              Gratis ongkir ({pointsRequiredForIdr(selectedShipping)} pts)
                            </button>
                          ) : (
                            <span>Maks. subsidi {maxShippingPoints} pts</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">Saldo Eco-Points belum cukup untuk subsidi ongkir.</p>
                    )}
                  </div>
                )}
              </div>
                </>
              )}
                </>
              ) : (
                <div className="rounded-[24px] border border-blue-200 bg-blue-50 p-6 dark:border-blue-900/50 dark:bg-blue-950/20">
                  <h2 className="font-bold flex items-center gap-2"><Leaf className="h-5 w-5 text-blue-600" /> Pembelian / Penukaran Voucher Digital</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Tidak perlu alamat atau ongkir. Bisa dibeli dengan Tunai/COD, QRIS, Transfer Bank, E-Wallet, Split Poin, atau 100% Eco-Points (kode hanya simulasi Eco Hub).
                  </p>
                </div>
              )}

              {/* Metode Pembayaran Tunai & Non-Tunai (+ Split Eco-Points) */}
              <div className="bg-white dark:bg-slate-900 rounded-[24px] p-6 lg:p-8 border shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold flex items-center gap-3">
                    <CreditCard className="text-primary" /> Metode Pembayaran {totalPointsUsed > 0 && totalDue > 0 ? "(Split dengan Eco-Points)" : "(Tunai / Non-Tunai)"}
                  </h2>
                  {totalDue === 0 && (
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                      Lunas 100% Eco-Points
                    </span>
                  )}
                </div>

                {totalDue > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        key: "TUNAI" as const,
                        label: "Tunai / COD",
                        desc: "Bayar uang tunai ke kurir atau Drop Point RW",
                        icon: Banknote,
                      },
                      {
                        key: "QRIS" as const,
                        label: "QRIS",
                        desc: "Scan QRIS semua e-wallet & mobile banking",
                        icon: QrCode,
                      },
                      {
                        key: "TRANSFER" as const,
                        label: "Transfer Bank / VA",
                        desc: "Virtual Account bank lokal (simulasi)",
                        icon: Building,
                      },
                      {
                        key: "EWALLET" as const,
                        label: "E-Wallet",
                        desc: "GoPay / OVO / DANA / ShopeePay (simulasi)",
                        icon: Wallet,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const selected = paymentMethod === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPaymentMethod(opt.key)}
                          className={`text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                            selected
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-slate-200 dark:border-slate-800 hover:border-primary/40"
                          }`}
                        >
                          <div className={`p-2 rounded-xl shrink-0 ${selected ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-bold text-sm text-foreground">{opt.label}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-emerald-700 dark:text-emerald-400">
                    Seluruh tagihan ditutup oleh <strong>{(totalPointsUsed + effectiveShippingPoints).toLocaleString("id-ID")} Eco-Points</strong>. Poin akan langsung berkurang saat pesanan dibuat.
                  </p>
                )}

                {totalPointsUsed + effectiveShippingPoints > 0 && totalDue > 0 && (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                    Split Payment aktif: <strong>{(totalPointsUsed + effectiveShippingPoints).toLocaleString("id-ID")} Eco-Points</strong> (-{formatRupiah(totalPointsDiscountIdr + shippingDiscount)}) + sisa <strong>{formatRupiah(totalDue)}</strong> via <strong>{paymentMethod === "TUNAI" ? "Tunai / COD" : paymentMethod === "TRANSFER" ? "Transfer Bank" : paymentMethod === "EWALLET" ? "E-Wallet" : "QRIS"}</strong>.
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-1">
              <div className="bg-white dark:bg-slate-900 rounded-[24px] border shadow-xl sticky top-8">
                <div className="p-6 border-b"><h3 className="font-bold text-lg flex items-center gap-2"><CreditCard className="text-primary" /> Ringkasan Pesanan</h3></div>
                <div className="p-6 space-y-6">
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between"><span>Subtotal Produk</span><span className="font-medium">{formatRupiah(totalPrice)}</span></div>
                    <div className="flex justify-between text-primary"><span>Diskon Poin ({totalPointsUsed.toLocaleString("id-ID")} pts)</span><span>-{formatRupiah(totalPointsDiscountIdr)}</span></div>
                    {hasPhysicalItems ? (
                      isSelfPickup ? (
                        <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                          <span>Ambil Sendiri ({posStation.rw})</span>
                          <span className="font-bold">Gratis (Rp 0)</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between"><span>Ongkos Kirim ({selectedCourier.toUpperCase()})</span><span className="font-medium">{formatRupiah(effectiveShippingCost)}</span></div>
                          {effectiveShippingPoints > 0 && (
                            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                              <span>Subsidi ongkir ({effectiveShippingPoints.toLocaleString("id-ID")} pts)</span><span>-{formatRupiah(shippingDiscount)}</span>
                            </div>
                          )}
                        </>
                      )
                    ) : (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                        <span>Ongkos Kirim (Digital / E-Wallet)</span>
                        <span className="font-bold">Gratis (Rp 0)</span>
                      </div>
                    )}
                    <div className="flex justify-between text-xs text-muted-foreground pt-1">
                      <span>Sisa saldo setelah bayar</span>
                      <span className="font-bold text-foreground">
                        {Math.max(0, userPoints - totalPointsUsed - effectiveShippingPoints).toLocaleString("id-ID")} pts
                      </span>
                    </div>
                  </div>
                  <div className="h-px bg-slate-200 dark:bg-slate-800"></div>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium mb-1">Total Pembayaran</span>
                    <span className="text-3xl font-black">{formatRupiah(totalDue)}</span>
                  </div>
                  <Button onClick={handleCheckout} disabled={loading || (hasPhysicalItems && !isSelfPickup && (!selectedAddressId || selectedShipping === 0)) || (totalPointsUsed + effectiveShippingPoints > userPoints)} className="w-full h-14 rounded-xl text-lg font-bold shadow-xl">
                    {loading
                      ? "Memproses..."
                      : totalDue > 0
                        ? `Bayar (${paymentMethod === "TUNAI" ? "Tunai" : paymentMethod})`
                        : "Tukar dengan Poin"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Payment */}
      {showQRModal && qrisData && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 text-center relative flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 shrink-0">
              <h2 className="text-xl font-bold flex items-center justify-center gap-2">
                Konfirmasi Pembayaran
              </h2>
              <div className="grid grid-cols-4 gap-1 bg-slate-200/50 dark:bg-slate-800 p-1 rounded-xl mt-4">
                {[
                  { key: "TUNAI" as const, label: "Tunai", icon: Banknote },
                  { key: "QRIS" as const, label: "QRIS", icon: QrCode },
                  { key: "TRANSFER" as const, label: "Transfer", icon: Building },
                  { key: "EWALLET" as const, label: "E-Wallet", icon: Wallet },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setPaymentMethod(tab.key)}
                      className={`py-2 px-1 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all ${paymentMethod === tab.key ? "bg-white dark:bg-slate-700 shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
            
            <div className="p-6 sm:p-8 flex flex-col items-center justify-center overflow-y-auto">
              {paymentMethod === "QRIS" && (
                <>
                  <div className="bg-white p-4 rounded-2xl shadow-inner border border-slate-100 mb-4 inline-block">
                    <QRCodeSVG 
                      value={qrisData.qr_string} 
                      size={180}
                      bgColor={"#ffffff"}
                      fgColor={"#000000"}
                      level={"Q"}
                      includeMargin={false}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground mb-1">Scan QRIS simulasi untuk membayar:</p>
                </>
              )}

              {paymentMethod === "TUNAI" && (
                <div className="w-full flex flex-col items-center mb-4">
                  <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mb-3">
                    <Banknote className="w-8 h-8" />
                  </div>
                  <p className="text-sm font-bold text-foreground mb-1">Pembayaran Tunai / COD</p>
                  <p className="text-xs text-muted-foreground max-w-xs mb-2">
                    Siapkan uang pas saat kurir mengantar atau bayar langsung ke petugas Pos Bank Sampah RW terdekat.
                  </p>
                </div>
              )}

              {paymentMethod === "TRANSFER" && (
                <div className="w-full flex flex-col items-center mb-6">
                  <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center mb-4">
                    <Building className="w-8 h-8" />
                  </div>
                  <p className="text-sm text-muted-foreground mb-2">Virtual Account demo (tidak dapat dipakai membayar)</p>
                  <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 w-full justify-between">
                    <span className="font-mono font-bold text-lg tracking-wider text-foreground">8077 1234 5678</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-primary rounded-lg"
                      onClick={() => {
                        navigator.clipboard?.writeText("807712345678");
                        toast.success("Nomor VA Disalin!", "8077 1234 5678 telah disalin ke clipboard.");
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground mt-4 mb-1">Total yang harus dibayar:</p>
                </div>
              )}

              {paymentMethod === "EWALLET" && (
                <div className="w-full flex flex-col items-center mb-4">
                  <div className="w-16 h-16 bg-sky-100 dark:bg-sky-900/30 text-sky-600 dark:text-sky-400 rounded-full flex items-center justify-center mb-3">
                    <Wallet className="w-8 h-8" />
                  </div>
                  <p className="text-sm font-bold text-foreground mb-1">E-Wallet Simulasi (GoPay / OVO / DANA)</p>
                  <p className="text-xs text-muted-foreground max-w-xs">
                    Konfirmasi simulasi pembayaran e-wallet untuk menyelesaikan pesanan Anda.
                  </p>
                </div>
              )}

              <h3 className="text-2xl font-black text-foreground mb-2">
                {formatRupiah(qrisData.amount_idr ?? totalDue)}
              </h3>
              {(checkoutResult?.summary?.total_points_used ?? 0) > 0 && (
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg mb-3">
                  Poin sudah terpotong: -{checkoutResult?.summary.total_points_used.toLocaleString("id-ID")} pts · Sisa saldo: {(checkoutResult?.remaining_eco_points ?? userPoints).toLocaleString("id-ID")} pts
                </div>
              )}
              <p className="text-xs text-amber-700 dark:text-amber-400 mb-3">
                Pembayaran ini berjalan dalam mode simulasi Eco Hub.
              </p>
              
              <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 rounded-lg font-medium mb-4">
                Batas waktu: {new Date(qrisData.expires_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
              </p>

              <Button onClick={simulatePaymentSuccess} disabled={loading} className="w-full rounded-xl">
                {paymentMethod === "TUNAI" ? "Konfirmasi Pesanan Tunai / COD" : "Simulasikan Bayar Berhasil"}
              </Button>
              <Button variant="ghost" onClick={cancelCheckout} disabled={loading} className="w-full mt-2 text-muted-foreground">
                Batalkan Pesanan
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Alamat */}
      {showAddAddress && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setShowAddAddress(false)}
        >
          <div
            className="bg-white dark:bg-slate-950 rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Modal Header */}
            <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/60 shrink-0">
              <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2 text-foreground">
                <MapPin className="w-5 h-5 text-primary" /> Tambah Alamat Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowAddAddress(false)}
                className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Tutup modal alamat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form id="add-address-form" noValidate onSubmit={handleSaveAddress} className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
              {/* 1-Tap Accurate GPS Location Banner */}
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
                    <Crosshair className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Deteksi Lokasi & Alamat Otomatis (GPS)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Nyalakan lokasi untuk langsung mengunci titik akurat di peta dan mengisi alamat otomatis.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleDetectGpsLocation}
                  disabled={gpsLoading || addressResolving}
                  className="rounded-xl font-bold text-xs gap-1.5 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {gpsLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Mendeteksi GPS...
                    </>
                  ) : addressResolving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Mengisi alamat...
                    </>
                  ) : (
                    <>
                      <Crosshair className="w-4 h-4" /> Nyalakan Lokasi Sekarang
                    </>
                  )}
                </Button>
              </div>

              {/* Interactive Map First so user can see accurate pin immediately */}
              <div className="space-y-2">
                <Label className="font-semibold">Titik Lokasi Akurat di Peta</Label>
                <div className="p-1.5 border border-border rounded-xl bg-slate-50 dark:bg-slate-900">
                  <MapPicker
                    lat={newAddress.lat}
                    lng={newAddress.lng}
                    zoom={mapZoom}
                    accuracyMeters={gpsAccuracy}
                    gpsLoading={gpsLoading || addressResolving}
                    onRequestGps={handleDetectGpsLocation}
                    onLocationSelect={(pickedLat, pickedLng, resolved) => {
                      setNewAddress((prev) => ({ ...prev, lat: pickedLat, lng: pickedLng }));
                      setMapZoom(17);
                      if (resolved) {
                        setGpsAccuracy(null);
                        void applyResolvedLocation(resolved);
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Label Alamat (cth: Rumah, Kantor)</Label>
                  <Input
                    value={newAddress.label}
                    onChange={(e) => setNewAddress((prev) => ({ ...prev, label: e.target.value }))}
                    placeholder="Rumah"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Nama Penerima *</Label>
                  <Input
                    value={newAddress.recipient}
                    onChange={(e) => setNewAddress((prev) => ({ ...prev, recipient: e.target.value }))}
                    placeholder="Nama lengkap penerima"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Nomor HP Aktif *</Label>
                <Input
                  type="tel"
                  value={newAddress.phone}
                  onChange={(e) => setNewAddress((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="08xxxxxxxxxx"
                />
              </div>

              <div className="space-y-2 relative" ref={suggestionRef}>
                <Label>Alamat Lengkap (Jalan, Nomor Rumah, Patokan) *</Label>
                <textarea
                  rows={3}
                  value={newAddress.full_address}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewAddress((prev) => ({ ...prev, full_address: val }));
                    setShowSuggestions(true);
                  }}
                  placeholder="Otomatis terisi saat Nyalakan Lokasi, atau ketik nama jalan/nomor rumah..."
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                {detectedRegionSummary && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    Wilayah terdeteksi: {detectedRegionSummary}
                  </p>
                )}

                {showSuggestions && addressSuggestions.length > 0 && (
                  <div className="absolute z-50 top-full left-0 w-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden max-h-56 overflow-y-auto">
                    {addressSuggestions.map((sugg, i) => (
                      <div
                        key={i}
                        className="px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer border-b last:border-0 border-slate-100 dark:border-slate-800 text-sm transition-colors"
                        onClick={() => {
                          const sLat = parseFloat(sugg.lat);
                          const sLng = parseFloat(sugg.lon);
                          setNewAddress((prev) => ({
                            ...prev,
                            full_address: sugg.display_name,
                            lat: Number.isFinite(sLat) ? sLat : prev.lat,
                            lng: Number.isFinite(sLng) ? sLng : prev.lng,
                          }));
                          setGpsAccuracy(null);
                          setMapZoom(17);
                          setShowSuggestions(false);
                        }}
                      >
                        <div className="font-semibold text-primary">{sugg.display_name.split(",")[0]}</div>
                        <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{sugg.display_name}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Provinsi (Opsional / Otomatis GPS)</Label>
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={newAddress.province_id}
                    onChange={handleProvinceChange}
                  >
                    <option value="">Pilih Provinsi</option>
                    {provinces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Kota/Kabupaten</Label>
                  <select
                    disabled={!newAddress.province_id}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    value={newAddress.city_id}
                    onChange={handleCityChange}
                  >
                    <option value="">Pilih Kota</option>
                    {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Kecamatan</Label>
                  <select
                    disabled={!newAddress.city_id}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    value={newAddress.district_id}
                    onChange={handleDistrictChange}
                  >
                    <option value="">Pilih Kecamatan</option>
                    {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Kelurahan / Desa</Label>
                  <select
                    disabled={!newAddress.district_id}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    value={newAddress.village_id}
                    onChange={handleVillageChange}
                  >
                    <option value="">Pilih Kelurahan</option>
                    {villages.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>RT / RW</Label>
                  <Input value={rtRw} onChange={(e) => setRtRw(e.target.value)} placeholder="001/005" />
                </div>
                <div className="space-y-2">
                  <Label>Kode Pos</Label>
                  <Input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="12870" />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="is_primary"
                  checked={newAddress.is_primary}
                  onChange={(e) => setNewAddress((prev) => ({ ...prev, is_primary: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600"
                />
                <Label htmlFor="is_primary" className="cursor-pointer">Jadikan Alamat Utama</Label>
              </div>
            </form>

            {/* Sticky Modal Footer — always visible on mobile & desktop */}
            <div className="px-5 py-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 flex items-center justify-end gap-3 shrink-0">
              <Button type="button" variant="outline" onClick={() => setShowAddAddress(false)} className="rounded-xl">
                Batal
              </Button>
              <Button
                type="submit"
                form="add-address-form"
                disabled={savingAddress}
                className="rounded-xl font-bold px-6"
              >
                {savingAddress ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> Menyimpan...
                  </>
                ) : (
                  "Simpan Alamat"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
