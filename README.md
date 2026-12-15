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

### 1. Akun Utama Demo (Pos Pilot RW 04)

| Role | Nama Akun | Email | Password | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| **Warga (`CITIZEN`)** | Ahmad Fauzi (RW 04 Menteng Rawa Jelawe) | `warga@ecohub.id` | `warga123` | QR Setor, Dashboard Warga, Peta Pos RW 04, Marketplace, Checkout Ambil di Pos RW, Volunteer Hub, Sertifikat Dampak PDF |
| **Admin RW (`ADMIN_RW`)** | Admin Pendamping Pos Bank Sampah Digital RW 04 | `admin@ecohub.id` | `admin123` | Scan QR Setor (+20% bonus prioritas), CRUD Warga, Konfirmasi Pesanan Marketplace, Persetujuan B2B, Laporan & Kas RW (CSV/PDF) |
| **Mitra Pabrik (`B2B_BUYER`)** | Ricki Gilang Saputra | `ricki@ecohub.id` | `ecoshop123` | Live Stok & Peta GIS Pos RW, Order Bulk + Invoice Otomatis, Konfirmasi Armada Pickup, Sertifikat Dampak ESG PDF |
| **Super Admin (`SUPER_ADMIN`)** | Super Admin EcoHub | `superadmin@ecohub.id` | `admin123` | Akses manajemen lintas RW |

### 2. Seluruh Akun Seed Multi-RW Lainnya (`be/prisma/seed.js`)

| Role | Wilayah | Nama Akun | Email | Password |
| :--- | :--- | :--- | :--- | :--- |
| `ADMIN_RW` | RW 01 | Admin Pos Eco-Drop RW 01 Menteng Dalam (Ir. Hendra Wijaya) | `admin01@ecohub.id` | `admin123` |
| `ADMIN_RW` | RW 02 | Admin Bank Sampah Melati RW 02 Pancoran (Hj. Siti Rahmawati) | `admin02@ecohub.id` | `admin123` |
| `ADMIN_RW` | RW 03 | Admin Pos Sirkular Mandiri RW 03 Mampang (Budi Santoso) | `admin03@ecohub.id` | `admin123` |
| `ADMIN_RW` | RW 04 | Admin Pos Bank Sampah Digital RW 04 (Dimas Pratama) | `admin04@ecohub.id` | `admin123` |
| `ADMIN_RW` | RW 06 | Admin Pos Hijau Lestari RW 06 Kebayoran Baru (Agus Setiawan) | `admin06@ecohub.id` | `admin123` |
| `CITIZEN` | RW 01 | Nadia Putri (Warga RW 01 Menteng Dalam, Tebet) | `warga01@ecohub.id` | `warga123` |
| `CITIZEN` | RW 02 | Dewi Lestari (Warga RW 02 Melati, Pancoran) | `warga02@ecohub.id` | `warga123` |
| `CITIZEN` | RW 03 | Fajar Nugroho (Warga RW 03 Mampang Prapatan) | `warga03@ecohub.id` | `warga123` |
| `CITIZEN` | RW 04 | Rina Kusuma (Warga RW 04 Menteng Rawa Jelawe) | `warga04@ecohub.id` | `warga123` |
| `CITIZEN` | RW 06 | Sari Wulandari (Warga RW 06 Kebayoran Baru) | `warga06@ecohub.id` | `warga123` |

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
