const { ECO_POINT_VALUE_IDR, pointsToIdr } = require('./ecoPoints');
const { createLocationReply } = require('./chatLocations');
const { ACTIVE_RW, resolveActiveRw } = require('./rwStations');

const CATEGORY_ALIASES = [
  { pattern: /\bpet\b|botol plastik|botol air mineral|plastic bottle|gelas plastik|aqua|plastik bening/i, category: /pet/i },
  { pattern: /\bhdpe\b|jerigen|sampo|shampo|deterjen|ember|tutup botol/i, category: /hdpe/i },
  { pattern: /kardus|kertas|karton|koran|buku|dus/i, category: /kardus|kertas/i },
  { pattern: /minyak|jelantah|goreng|biodiesel/i, category: /minyak/i },
  { pattern: /e[\s-]?waste|elektronik|\bhp\b|charger|baterai|laptop|kabel/i, category: /elektronik|e-waste/i },
  { pattern: /besi|logam|kaleng|aluminium|aluminum|tembaga/i, category: /besi|logam/i },
  { pattern: /kaca|beling|botol kaca|toples/i, category: /kaca/i },
];

const BADGES = [
  ['🌱', 'Pemula Eco', '1 setoran tervalidasi'],
  ['♻️', 'Rajin Daur Ulang', '10 setoran tervalidasi'],
  ['🏆', 'Eco Champion', 'saldo 500 Eco-Points'],
  ['⭐', 'Bintang Bulan', 'masuk 3 besar leaderboard bulan ini'],
  ['🔥', 'Streak Master', 'aktif menyetor selama 4 minggu berturut-turut'],
  ['💎', 'Eco Legend', 'saldo 2.000 Eco-Points'],
];

function normalizeText(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('id-ID')
    .trim();
}

function findMentionedCategories(message, categories) {
  const query = normalizeText(message);
  const matches = [];

  for (const category of categories) {
    if (query.includes(normalizeText(category.name))) matches.push(category);
  }

  for (const alias of CATEGORY_ALIASES) {
    if (!alias.pattern.test(query)) continue;
    const category = categories.find((item) => alias.category.test(item.name));
    if (category && !matches.some((item) => item.id === category.id)) matches.push(category);
  }

  return matches;
}

function getChatIntent(message, categories) {
  const query = normalizeText(message);
  const mentionedCategories = findMentionedCategories(query, categories);

  if (/\b(event|kegiatan|acara|relawan|volunteer)\b|jadwal.*(event|kegiatan)|daftar.*(event|kegiatan)/.test(query)) return 'events';
  if (/\b(pos(?: rw)?|bank sampah|lokasi|alamat|terdekat|peta)\b|jadwal.*\b(setor|penimbangan)\b|jam (?:buka|operasional)|buka.*\b(pos|setoran)\b/.test(query)) return 'location';
  if (/\b(scanner|pemindai|pindai|scan|kamera|foto sampah|deteksi sampah)\b/.test(query)) return 'scanner';
  if (/\bb2b\b|bulk waste|mitra industri|jual.*(sampah|limbah)|beli.*(sampah|limbah)/.test(query)) return 'b2b';
  if (/\bbadge|lencana|prestasi|leaderboard|peringkat|papan peringkat/.test(query)) return 'badges';
  if (/sertifikat|\bttd\b|tanda tangan|verifikasi sertifikat/.test(query)) return 'certificate';
  if (/(?:eco.?points?|poin).*(?:belum|tidak|belom|ga|gak|nggak|belum bertambah|belum masuk)|status setoran saya|riwayat setoran saya|poin.*pending/.test(query)) return 'personal_transaction';
  if (/(?:berapa|sisa|jumlah|cek|lihat).*(?:eco.?points?|poin) saya|(?:saldo )?(?:eco.?points?|poin) saya|(?:eco.?points?|poin) saya (?:berapa|ada|tinggal)|poin saya tinggal/.test(query)) return 'personal_points';
  if (/status pesanan|pesanan saya|lacak pesanan|cek pesanan|order saya|paket saya|pengiriman saya|barang saya.*(sampai|datang)/.test(query)) return 'orders';
  if (/target poin|poin bulanan|target bulanan|target eco.?points?/.test(query)) return 'monthly_target';
  if (/\d[\d.,]*\s*(?:eco.?points?|poin)\b.*(?:rupiah|\brp\b)|(?:rupiah|\brp\b).*\d[\d.,]*\s*(?:eco.?points?|poin)\b/.test(query)) return 'point_conversion';
  if (/nilai.*(?:eco.?point|1 poin|satu poin)|(?:eco.?point|poin).*(?:berapa rupiah|nilai rupiah)|kurs.*poin|(?:1|satu) eco.?point/.test(query)) return 'point_value';
  if (/total sampah|total poin|poin komunitas|data komunitas|statistik komunitas|berapa kg terkumpul|jumlah sampah.*terkumpul/.test(query)) return 'community_stats';
  if (/(tukar|menukar|nukar|redeem|tebus|bayar|pembayaran|pakai|gunakan).*(poin|points|voucher|produk|barang)|(?:poin|points).*(ditukar|ditukarkan|penukaran|bisa.*(?:bayar|pakai))/.test(query)) return 'redemption';
  if (mentionedCategories.length && /\b(poin|points|tarif|nilai|berapa)\b|per kg|\/kg/.test(query)) return 'category_points';
  if (/kategori sampah|jenis sampah|sampah yang diterima|sampah.*(diterima|ditampung)|apa saja.*(kategori|sampah)|kategori.*apa saja/.test(query)) return 'categories';
  if (mentionedCategories.length && /\b(cara|syarat|siapkan|persiapan|pilah|memilah|bersihkan|cuci|buang|olah|harus|perlu|gimana|bagaimana)\b/.test(query)) return 'sorting';
  if (mentionedCategories.length) return 'category_points';
  if (/katalog|marketplace|produk|barang|belanja|stok produk|voucher|sembako|rekomendasi/.test(query)) return 'products';
  if (/cara (?:mendapat|dapat|memperoleh|mengumpulkan|menghasilkan) (?:eco.?points?|poin)|setor sampah|menyetor sampah|cara setor|dapat poin/.test(query)) return 'earn_points';
  if (/\bpoin\b|\bpoints?\b/.test(query)) return 'category_points';
  if (/^(halo|hai|hi|pagi|siang|sore|malam)\b/.test(query)) return 'greeting';
  return 'unknown';
}

function parseWeightKg(message) {
  const match = normalizeText(message).match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:kg|kilo(?:gram)?)\b/);
  if (!match) return null;
  const weight = Number(match[1].replace(',', '.'));
  return Number.isFinite(weight) && weight > 0 ? weight : null;
}

function parsePointAmount(message) {
  const match = normalizeText(message).match(/(\d[\d.,]*)\s*(?:eco.?points?|poin)\b/);
  if (!match) return null;
  const amount = Number(match[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(amount) && amount >= 0 ? Math.trunc(amount) : null;
}

function formatIdr(amount) {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

function formatEventDate(date) {
  const eventDate = new Date(date);
  if (Number.isNaN(eventDate.getTime())) return 'Jadwal belum tersedia';
  const day = eventDate.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
  const time = eventDate.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
  return `${day}, ${time} WIB`;
}

function createChatReply(message, context) {
  const {
    userRw,
    stations = [],
    categories = [],
    products = [],
    events = [],
    stats = {},
    sortingProfiles = {},
  } = context;
  const query = normalizeText(message);
  const intent = getChatIntent(query, categories);
  const mentionedCategories = findMentionedCategories(query, categories);

  switch (intent) {
    case 'location':
      return { intent, reply: createLocationReply(message, userRw, stations) };
    case 'events': {
      if (events.length === 0) {
        return {
          intent,
          reply: 'Belum ada kegiatan mendatang yang terdaftar. Cek kembali halaman **Volunteer Hub** untuk jadwal terbaru.',
        };
      }

      const eventLines = events.slice(0, 5).map((event) => {
        const participantCount = event._count?.participants || 0;
        const seats = Number.isInteger(event.max_attendees)
          ? ` · ${Math.max(0, event.max_attendees - participantCount)} dari ${event.max_attendees} tempat tersisa`
          : '';
        return `- **${event.title}** — ${formatEventDate(event.date)}\n  ${event.location} · hadiah ${event.reward_points} Eco-Points${seats}`;
      });
      return {
        intent,
        reply: `**Kegiatan mendatang:**\n${eventLines.join('\n')}\n\nDaftar melalui halaman **Volunteer Hub**. Poin diberikan setelah kehadiran dicatat oleh panitia.`,
      };
    }
    case 'scanner':
      return {
        intent,
        reply: 'Pemindai AI sementara dinonaktifkan. Untuk menyetor sampah, pilah dan bawa ke Pos RW; petugas akan memilih kategori, menimbang, lalu memvalidasi setoran sebelum poin masuk.',
      };
    case 'b2b':
      return {
        intent,
        reply: '**B2B Bulk Waste Hub** menghubungkan bank sampah dengan mitra pembeli sampah terpilah dalam jumlah besar. Saat ini data stok dan nilai transaksi B2B masih memakai ledger sementara, belum menjadi pembukuan kas resmi. Untuk tindak lanjut, hubungi Admin RW melalui tab **Pesanan B2B**.',
      };
    case 'badges':
      return {
        intent,
        reply: `**Badge dan leaderboard:**\n${BADGES.map(([icon, name, condition]) => `- ${icon} **${name}**: ${condition}`).join('\n')}\n\nPeringkat leaderboard dihitung dari poin setoran yang tervalidasi pada bulan berjalan. Lihat progres pribadi di Dashboard.`,
      };
    case 'certificate':
      {
        const certificateRw = resolveActiveRw(userRw) || ACTIVE_RW;
        const station = stations.find((item) => item.rwCode === certificateRw);
        const signer = station?.picName
          ? `Pada sertifikat untuk ${station.rw}, nama yang tercantum sebagai PIC/Ketua Pos adalah **${station.picName}**.`
          : 'Nama PIC/penanda tangan sertifikat belum tersedia pada data peta.';
        return {
          intent,
          reply: `${signer} Sertifikat dibuka dari Dashboard Warga; kode/QR pada sertifikat dapat digunakan untuk verifikasi.`,
        };
      }
    case 'personal_points':
      return {
        intent,
        reply: 'Saya belum bisa mengakses saldo akun dari chat ini. Setelah masuk, cek jumlah Eco-Points di **Dashboard** atau **Profil**.',
      };
    case 'personal_transaction':
      return {
        intent,
        reply: 'Saya belum bisa melihat transaksi akunmu melalui chat. Cek **Riwayat Setoran** di Dashboard: poin masuk setelah petugas memvalidasi setoran. Jika status sudah tervalidasi tetapi saldo belum berubah, hubungi Admin RW.',
      };
    case 'orders':
      return {
        intent,
        reply: 'Saya belum bisa membuka pesanan akunmu melalui chat. Cek **Pesanan Saya** di Eco Marketplace untuk melihat status pembayaran, pengemasan, dan pengiriman.',
      };
    case 'monthly_target':
      return {
        intent,
        reply: 'Target poin bulanan yang digunakan pada statistik Dashboard adalah **500 Eco-Points**. Poin dihitung dari transaksi setoran yang sudah divalidasi; progres dan peringkat bulan ini dapat dilihat di Dashboard.',
      };
    case 'point_value':
      return {
        intent,
        reply: `Kurs yang saat ini dipakai aplikasi adalah **1 Eco-Point = ${formatIdr(ECO_POINT_VALUE_IDR)}**. Nilai ini berlaku pada perhitungan penukaran di Marketplace.`,
      };
    case 'point_conversion': {
      const points = parsePointAmount(message);
      if (points === null) {
        return { intent, reply: `Kurs saat ini **1 Eco-Point = ${formatIdr(ECO_POINT_VALUE_IDR)}**. Sebutkan jumlah poin jika ingin saya hitungkan nilainya.` };
      }
      return {
        intent,
        reply: `Dengan kurs aplikasi saat ini, **${points.toLocaleString('id-ID')} Eco-Points = ${formatIdr(pointsToIdr(points))}**.`,
      };
    }
    case 'redemption':
      return {
        intent,
        reply: 'Untuk menukar Eco-Points, buka **Eco Marketplace** dan pilih produk. **1 Eco-Point bernilai Rp100**; kamu bisa memakai poin sebagai diskon atau, jika produk mendukung, menukar penuh. Batas penukaran berbeda tiap produk, dan opsi subsidi ongkir bisa dipilih saat checkout.',
      };
    case 'sorting': {
      if (mentionedCategories.length === 0) {
        return {
          intent,
          reply: 'Sebutkan jenis sampahnya—misalnya botol PET, jerigen HDPE, kardus, kaca, atau minyak jelantah—agar saya bisa memberi cara persiapan yang sesuai.',
        };
      }
      const tips = mentionedCategories.map((category) => {
        const profile = sortingProfiles[category.name];
        const categoryTips = profile?.tips || [
          'Pisahkan dari sampah residu, pastikan kering, dan bawa ke Pos RW untuk diperiksa petugas.',
        ];
        return `**${category.name}**\n${categoryTips.map((tip) => `- ${tip}`).join('\n')}`;
      });
      return {
        intent,
        reply: `${tips.join('\n\n')}\n\nPetugas akan memeriksa kondisi dan menimbang sampah saat diterima.`,
      };
    }
    case 'category_points': {
      if (categories.length === 0) {
        return { intent, reply: 'Data kategori dan nilai poin belum tersedia. Coba lagi nanti atau tanyakan langsung kepada Admin RW.' };
      }
      const selectedCategories = mentionedCategories.length ? mentionedCategories : categories;
      const weight = parseWeightKg(message);
      const rows = selectedCategories.map((category) => {
        const rate = Number(category.point_per_kg) || 0;
        const estimate = weight ? ` · sekitar **${Math.round(weight * rate).toLocaleString('id-ID')} poin** untuk ${weight} kg` : '';
        return `- **${category.name}**: ${rate.toLocaleString('id-ID')} poin/kg${estimate}`;
      });
      return {
        intent,
        reply: `**Nilai poin setoran:**\n${rows.join('\n')}\n\nJumlah akhir mengikuti berat yang ditimbang dan validasi petugas.`,
      };
    }
    case 'products': {
      if (products.length === 0) {
        return { intent, reply: 'Belum ada produk aktif dengan stok tersedia pada katalog. Cek lagi halaman **Eco Marketplace** nanti.' };
      }
      const lines = products.slice(0, 8).map((product) => {
        const pointLimit = product.max_point_discount > 0
          ? ` · batas diskon ${product.max_point_discount.toLocaleString('id-ID')} poin (${formatIdr(pointsToIdr(product.max_point_discount))})`
          : '';
        const kind = product.item_type === 'VOUCHER' ? ' · voucher/demo' : '';
        return `- **${product.name}** — ${formatIdr(product.price_idr)} · stok ${product.stock}${pointLimit}${kind}`;
      });
      return {
        intent,
        reply: `**Beberapa produk yang tersedia di Marketplace:**\n${lines.join('\n')}\n\nHarga, stok, dan batas penukaran dapat berubah. Buka **Eco Marketplace** untuk melihat katalog lengkap dan pilihan pembayaran.`,
      };
    }
    case 'earn_points':
      return {
        intent,
        reply: 'Untuk mendapat Eco-Points, bawa sampah yang sudah dipilah ke Pos RW penerima setoran. Petugas akan memeriksa jenis dan kondisi sampah, menimbangnya, lalu memvalidasi transaksi; poin masuk setelah validasi. Kamu juga bisa mendapat poin dari kegiatan Volunteer Hub setelah kehadiran dicatat panitia.',
      };
    case 'community_stats': {
      const rwLabel = stats.rw ? `RW ${stats.rw}` : 'semua RW';
      return {
        intent,
        reply: `Data transaksi tervalidasi untuk ${rwLabel}: **${Number(stats.totalWeightKg || 0).toLocaleString('id-ID')} kg** dan **${Number(stats.pointsAwarded || 0).toLocaleString('id-ID')} Eco-Points** dari **${Number(stats.transactions || 0).toLocaleString('id-ID')} setoran**. Angka ini hanya mencakup transaksi yang sudah divalidasi.`,
      };
    }
    case 'categories':
      return {
        intent,
        reply: categories.length
          ? `Kategori yang tercatat untuk setoran:\n${categories.map((category) => `- **${category.name}**`).join('\n')}\n\nPoin akhir ditentukan dari tarif kategori dan berat yang disahkan petugas.`
          : 'Daftar kategori belum tersedia. Coba lagi nanti atau tanyakan kepada Admin RW.',
      };
    case 'greeting':
      return {
        intent,
        reply: 'Halo! Saya Eco-Assistant. Saya bisa membantu mencari **lokasi dan jadwal Pos RW**, memberi tips **memilah sampah**, menjelaskan **Eco-Points dan penukarannya**, melihat **produk Marketplace**, serta info **kegiatan, badge,** dan **layanan B2B**. Mau mulai dari yang mana?',
      };
    default:
      return null;
  }
}

module.exports = {
  createChatReply,
  findMentionedCategories,
  getChatIntent,
  parsePointAmount,
  parseWeightKg,
};
