# Eco Hub — Smart Circular Economy Platform

Platform web *end-to-end* untuk pemberdayaan ekonomi sirkular lokal tingkat RW yang menghubungkan **Warga**, **Pos Bank Sampah RW**, **UMKM/Eco Marketplace**, dan **Mitra Industri Daur Ulang B2B** dalam satu ekosistem *real-time*.

> **Kompetisi:** Web Application Competition **TECHCOMFEST 2027** (UKM PCC Politeknik Negeri Semarang)  
> **Sub-Tema Pilihan:** **Sub-Tema 2 — Economy & Digital Empowerment (UMKM/Ekonomi Kreatif)**  
> **Fokus SDGs:** **SDG 8 (*Decent Work and Economic Growth*)**, didukung **SDG 9**, **SDG 11**, dan **SDG 16**.

---

## Tautan Produksi & Dokumentasi

- **Web Aplikasi (PWA):** https://ecohub-frontend-sigma.vercel.app
- **Backend API:** https://ecohub-api.vercel.app
- **Repository Monorepo:** https://github.com/rickigilang3-droid/EcoHub-main
- **Naskah Demo Video (Word):** [`Script_Demo_Lomba_EcoHub.docx`](./Script_Demo_Lomba_EcoHub.docx)

---

## Akun Demo Siap Pakai

| Role | Email | Password | Fokus Fitur Demo |
| :--- | :--- | :--- | :--- |
| **Warga (`CITIZEN`)** | `amelia@ecohub.id` | `rigskind` | QR Setor, Dashboard Warga, Peta Pos RW, Marketplace, Checkout Ambil di Pos RW, Volunteer Hub, Sertifikat Dampak PDF |
| **Warga (`CITIZEN`)** | `aang@ecohub.id` | `rigskind` | Akun Warga untuk demo setor sampah & interaksi marketplace |
| **Warga (`CITIZEN`)** | `baki@ecohub.id` | `rigskind` | Akun Warga untuk demo leaderboard & penukaran poin |
| **Admin RW (`ADMIN_RW`)** | `admin@ecohub.id` | `rigskind` | Scan QR Setor (+20% bonus prioritas), CRUD Warga, Konfirmasi Pesanan Marketplace, Persetujuan B2B, Laporan & Kas RW (CSV/PDF) |
| **Mitra Pabrik (`B2B_BUYER`)** | `ricki@ecohub.id` | `ecoshop123` | Live Stok & Peta GIS Pos RW, Order Bulk + Invoice Otomatis, Konfirmasi Armada Pickup, Sertifikat Dampak ESG PDF |

> **Catatan:**
> - Pendaftaran akun baru secara publik (`/register`) dibatasi khusus untuk role **Warga (`CITIZEN`)**.
> - Kode QRIS, Virtual Account, dan kode Voucher Digital pada Eco Marketplace merupakan **simulasi demo kompetisi** tanpa memproses transaksi uang riil.

---

## Fitur Utama per Role

- **Warga (`CITIZEN`):**
  - QR Code Warga untuk pencatatan setor sampah instan (`1 Eco-Point = Rp100`, bonus `+20%` untuk Plastik PET, Minyak Jelantah, & e-Waste).
  - Peta GIS Pos Bank Sampah RW & monitoring kapasitas gudang *live*, grafik dampak 6 bulan, AI Eco-Assistant, dan AI Smart Waste Scanner.
  - **Eco Marketplace:** Belanja produk UMKM daur ulang (diskon parsial poin untuk menjaga arus kas UMKM), sembako, serta voucher digital (**ongkos kirim otomatis Rp 0**). Mendukung opsi **Ambil Sendiri di Pos RW (Gratis Ongkir Rp 0)** maupun kurir *instant* lokal.
  - **Volunteer Hub** dengan e-ticket QR dan **Sertifikat Dampak Lingkungan PDF** ber-QR Code verifikasi publik (`/verify/[certNumber]`).
- **Admin RW (`ADMIN_RW`):**
  - Validasi setoran sampah warga (scan QR / cari akun) + manajemen akun warga (**CRUD Daftar Warga**).
  - Notifikasi *real-time* pembelian warga yang langsung mengarah ke tab **Konfirmasi Pesanan Marketplace**.
  - Manajemen produk marketplace, persetujuan order B2B (`APPROVED` → `PICKED_UP` → `COMPLETED`), serta **Laporan & Rekap Keuangan RW** dengan fitur **Export CSV** dan **Cetak PDF ber-kop surat Pos RW**.
- **Mitra Industri (`B2B_BUYER`):**
  - Portal B2B untuk memantau stok material terpilah per Pos RW beserta Peta GIS.
  - Pengajuan pembelian *bulk* dengan penerbitan nomor **Invoice** otomatis, konfirmasi armada penjemputan, dan unduhan **Sertifikat Dampak ESG Perusahaan PDF** ber-QR verifikasi.

---

## Struktur Monorepo

```text
EcoHub-main/
├── be/                          # Backend API (Node.js, Express, Prisma, PostgreSQL)
│   ├── prisma/                  # Schema database & seed data (seed.js)
│   ├── src/                     # Routes, controllers, middlewares, & helpers
│   └── test/                    # Unit & API tests (node --test)
├── fe/                          # Frontend PWA (Next.js 16, React, Tailwind CSS)
│   ├── public/                  # PWA manifest & EcoHub vector/PNG icons
│   └── src/                     # App Router pages, components, & PDF generator
├── Script_Demo_Lomba_EcoHub.docx
└── README.md
```

---

## Tech Stack & Cara Menjalankan Secara Lokal

- **Frontend:** Next.js 16 (App Router, Turbopack), React, TypeScript, Tailwind CSS, GSAP, Recharts, Leaflet (GIS), jsPDF.
- **Backend:** Express.js, Prisma ORM, PostgreSQL, JWT Auth, Bcryptjs, Zod.

### 1. Backend (`be/`)
```bash
cd be
npm install
# Siapkan DATABASE_URL & JWT_SECRET di .env
npx prisma db push
node prisma/seed.js
npm run dev       # Menjalankan server di http://localhost:5000
npm test          # Menjalankan test suite backend
```

### 2. Frontend (`fe/`)
```bash
cd fe
npm install
# Siapkan NEXT_PUBLIC_API_URL=http://localhost:5000 di .env.local
npm run dev       # Menjalankan aplikasi di http://localhost:3000
npm run build     # Verifikasi production build
```
