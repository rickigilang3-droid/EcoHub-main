const RW_STATIONS = [
  {
    rw: '01',
    code: 'RW 01',
    stationName: 'Pos Eco-Drop RW 01 Menteng Dalam',
    area: 'Menteng Dalam, Tebet',
    address: 'Lapangan Serbaguna RT 04 / RW 01, Tebet',
    picName: 'Ir. Hendra Wijaya',
    baselineKg: {
      'Plastik PET': 54,
      'Kardus / Kertas': 42,
      'Plastik HDPE': 32,
      'Besi / Logam': 0,
      'Kaca / Botol': 0,
      'Elektronik (e-Waste)': 0,
      'Minyak Jelantah': 0,
    },
  },
  {
    rw: '02',
    code: 'RW 02',
    stationName: 'Bank Sampah Melati RW 02',
    area: 'Melati, Pancoran',
    address: 'Posyandu Terpadu RW 02, Pancoran',
    picName: 'Hj. Siti Rahmawati',
    baselineKg: {
      'Minyak Jelantah': 76.5,
      'Plastik PET': 68,
      'Kaca / Botol': 40,
      'Kardus / Kertas': 0,
      'Plastik HDPE': 0,
      'Besi / Logam': 0,
      'Elektronik (e-Waste)': 0,
    },
  },
  {
    rw: '03',
    code: 'RW 03',
    stationName: 'Pos Sirkular Mandiri RW 03',
    area: 'Mampang Prapatan',
    address: 'Jl. Mampang Prapatan VIII, Balai RW 03',
    picName: 'Budi Santoso',
    baselineKg: {
      'Kardus / Kertas': 48,
      'Besi / Logam': 26,
      'Plastik PET': 18,
      'Plastik HDPE': 0,
      'Kaca / Botol': 0,
      'Elektronik (e-Waste)': 0,
      'Minyak Jelantah': 0,
    },
  },
  {
    rw: '04',
    code: 'RW 04',
    stationName: 'Pos Bank Sampah Digital RW 04 (Utama)',
    area: 'Menteng Rawa Jelawe, Pasar Manggis, Setiabudi',
    address: 'Menteng Rawa Jelawe, Kelurahan Pasar Manggis, Kecamatan Setiabudi, Jakarta Selatan',
    picName: 'Dimas Pratama, S.Kom.',
    baselineKg: {
      'Plastik PET': 124,
      'Besi / Logam': 92,
      'Elektronik (e-Waste)': 82,
      'Kardus / Kertas': 0,
      'Plastik HDPE': 0,
      'Kaca / Botol': 0,
      'Minyak Jelantah': 0,
    },
  },
  {
    rw: '06',
    code: 'RW 06',
    stationName: 'Pos Hijau Lestari RW 06',
    area: 'Kebayoran Baru',
    address: 'Dekat Masjid Al-Ikhlas RW 06, Kebayoran Baru',
    picName: 'Agus Setiawan',
    baselineKg: {
      'Plastik PET': 25,
      'Kardus / Kertas': 20,
      'Plastik HDPE': 0,
      'Besi / Logam': 0,
      'Kaca / Botol': 0,
      'Elektronik (e-Waste)': 0,
      'Minyak Jelantah': 0,
    },
  },
];

const ACTIVE_RW = '04';
const LOCK_ACTIVE_RW = true;

function normalizeRw(rwInput) {
  if (rwInput === undefined || rwInput === null) return null;
  const digits = String(rwInput).replace(/\D/g, '');
  if (!digits) return null;
  const padded = digits.padStart(2, '0');
  const valid = RW_STATIONS.some((s) => s.rw === padded);
  return valid ? padded : null;
}

function resolveActiveRw(rwInput) {
  return LOCK_ACTIVE_RW ? ACTIVE_RW : normalizeRw(rwInput);
}

function getRwStation(rwCode) {
  const normalized = normalizeRw(rwCode) || ACTIVE_RW;
  return RW_STATIONS.find((s) => s.rw === normalized) || RW_STATIONS[0];
}

module.exports = {
  ACTIVE_RW,
  LOCK_ACTIVE_RW,
  RW_STATIONS,
  normalizeRw,
  resolveActiveRw,
  getRwStation,
};
