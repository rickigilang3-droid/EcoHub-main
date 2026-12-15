export interface PosRwStation {
  id: string;
  rwCode: string;
  name: string;
  rw: string;
  areaLabel: string;
  address: string;
  lat: number;
  lng: number;
  status: "OPEN" | "FULL_READY_B2B" | "CLOSED";
  schedule: string;
  pic_name: string;
  capacity_kg: number;
  current_stock_kg: number;
  top_categories: { name: string; weight_kg: number }[];
}

export const INITIAL_STATIONS: PosRwStation[] = [
  {
    id: "pos-rw-01",
    rwCode: "01",
    name: "Pos Eco-Drop RW 01 Menteng Dalam",
    rw: "RW 01",
    areaLabel: "Menteng Dalam, Tebet",
    address: "Lapangan Serbaguna RT 04 / RW 01, Tebet",
    lat: -6.2312,
    lng: 106.8418,
    status: "OPEN",
    schedule: "Sabtu & Minggu · 07.30 - 11.30 WIB",
    pic_name: "Ir. Hendra Wijaya",
    capacity_kg: 250,
    current_stock_kg: 128.0,
    top_categories: [
      { name: "Plastik PET", weight_kg: 54.0 },
      { name: "Kardus / Kertas", weight_kg: 42.0 },
      { name: "Plastik HDPE", weight_kg: 32.0 },
    ],
  },
  {
    id: "pos-rw-02",
    rwCode: "02",
    name: "Bank Sampah Melati RW 02",
    rw: "RW 02",
    areaLabel: "Pancoran",
    address: "Posyandu Terpadu RW 02, Pancoran",
    lat: -6.2448,
    lng: 106.8362,
    status: "FULL_READY_B2B",
    schedule: "Setiap Sabtu · 08.00 - 13.00 WIB",
    pic_name: "Hj. Siti Rahmawati",
    capacity_kg: 200,
    current_stock_kg: 184.5,
    top_categories: [
      { name: "Minyak Jelantah", weight_kg: 76.5 },
      { name: "Plastik PET", weight_kg: 68.0 },
      { name: "Kaca / Botol", weight_kg: 40.0 },
    ],
  },
  {
    id: "pos-rw-03",
    rwCode: "03",
    name: "Pos Sirkular Mandiri RW 03",
    rw: "RW 03",
    areaLabel: "Mampang Prapatan",
    address: "Jl. Mampang Prapatan VIII, Balai RW 03",
    lat: -6.2389,
    lng: 106.8194,
    status: "OPEN",
    schedule: "Minggu · 08.00 - 12.00 WIB",
    pic_name: "Budi Santoso",
    capacity_kg: 200,
    current_stock_kg: 92.0,
    top_categories: [
      { name: "Kardus / Kertas", weight_kg: 48.0 },
      { name: "Besi / Logam", weight_kg: 26.0 },
      { name: "Plastik PET", weight_kg: 18.0 },
    ],
  },
  {
    id: "pos-rw-04",
    rwCode: "04",
    name: "Pos Bank Sampah Digital RW 04 (Utama)",
    rw: "RW 04",
    areaLabel: "Menteng Rawa Jelawe, Pasar Manggis, Setiabudi",
    address: "Menteng Rawa Jelawe, Kelurahan Pasar Manggis, Kecamatan Setiabudi, Jakarta Selatan",
    lat: -6.2103818,
    lng: 106.8412272,
    status: "FULL_READY_B2B",
    schedule: "Jumat - Minggu · 08.00 - 15.00 WIB",
    pic_name: "Dimas Pratama, S.Kom.",
    capacity_kg: 350,
    current_stock_kg: 298.0,
    top_categories: [
      { name: "Plastik PET", weight_kg: 124.0 },
      { name: "Besi / Logam", weight_kg: 92.0 },
      { name: "Elektronik (e-Waste)", weight_kg: 82.0 },
    ],
  },
  {
    id: "pos-rw-06",
    rwCode: "06",
    name: "Pos Hijau Lestari RW 06",
    rw: "RW 06",
    areaLabel: "Kebayoran Baru",
    address: "Dekat Masjid Al-Ikhlas RW 06, Kebayoran Baru",
    lat: -6.2341,
    lng: 106.8095,
    status: "CLOSED",
    schedule: "Buka Kembali Sabtu Depan · 08.00 WIB",
    pic_name: "Agus Setiawan",
    capacity_kg: 180,
    current_stock_kg: 45.0,
    top_categories: [
      { name: "Plastik PET", weight_kg: 25.0 },
      { name: "Kardus / Kertas", weight_kg: 20.0 },
    ],
  },
];

export const ACTIVE_RW = "04";
export const LOCK_ACTIVE_RW = true;

export function normalizeRw(rwInput?: string | null): string | null {
  if (!rwInput) return null;
  const digits = String(rwInput).replace(/\D/g, "");
  if (!digits) return null;
  const padded = digits.padStart(2, "0");
  return INITIAL_STATIONS.some((s) => s.rwCode === padded) ? padded : null;
}

export function getRwStation(rwInput?: string | null): PosRwStation {
  const normalized = LOCK_ACTIVE_RW ? ACTIVE_RW : (normalizeRw(rwInput) || ACTIVE_RW);
  return INITIAL_STATIONS.find((s) => s.rwCode === normalized) || INITIAL_STATIONS[0];
}
