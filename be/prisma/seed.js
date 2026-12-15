require('dotenv').config();
const prisma = require('../src/lib/prisma');
const rewardProducts = require('./rewardProducts');
const { ACTIVE_RW } = require('../src/lib/rwStations');

const wasteCategories = [
  {
    name: 'Plastik PET',
    point_per_kg: 35,
    description: 'Botol minuman plastik bening (kode 1), sangat tinggi nilai daur ulangnya (+20% bonus prioritas).',
    icon_url: null,
  },
  {
    name: 'Plastik HDPE',
    point_per_kg: 30,
    description: 'Jerigen, botol shampo, ember plastik (kode 2).',
    icon_url: null,
  },
  {
    name: 'Kardus / Kertas',
    point_per_kg: 20,
    description: 'Karton, dus bekas, koran, dan majalah bekas.',
    icon_url: null,
  },
  {
    name: 'Besi / Logam',
    point_per_kg: 50,
    description: 'Besi, aluminium, kaleng, dan logam campuran lainnya.',
    icon_url: null,
  },
  {
    name: 'Kaca / Botol',
    point_per_kg: 15,
    description: 'Botol kaca, pecahan kaca, dan gelas kaca.',
    icon_url: null,
  },
  {
    name: 'Elektronik (e-Waste)',
    point_per_kg: 90,
    description: 'Perangkat elektronik bekas yang mengandung komponen berharga (+20% bonus prioritas).',
    icon_url: null,
  },
  {
    name: 'Minyak Jelantah',
    point_per_kg: 45,
    description: 'Minyak goreng bekas yang dapat diolah menjadi biodiesel (+20% bonus prioritas).',
    icon_url: null,
  },
];

async function main() {
  console.log('🌱 Seeding waste categories (balanced B2B Burn/Earn ratios)...');

  for (const category of wasteCategories) {
    const existing = await prisma.wasteCategory.findUnique({
      where: { name: category.name },
    });

    if (!existing) {
      await prisma.wasteCategory.create({ data: category });
      console.log(`  ✅ Created: ${category.name} (${category.point_per_kg} pts/kg)`);
    } else if (existing.point_per_kg !== category.point_per_kg || existing.description !== category.description) {
      await prisma.wasteCategory.update({
        where: { id: existing.id },
        data: { point_per_kg: category.point_per_kg, description: category.description },
      });
      console.log(`  🔄 Synced ratio: ${category.name} (${category.point_per_kg} pts/kg)`);
    } else {
      console.log(`  ⏭️  Skipped (already exists): ${category.name}`);
    }
  }

  // Seed default accounts for all roles (ADMIN_RW, SUPER_ADMIN, CITIZEN, B2B_BUYER)
  console.log('\n👤 Seeding default accounts...');
  const bcrypt = require('bcryptjs');

  const defaultUsers = [
    {
      name: 'Admin Pendamping Pos Bank Sampah Digital RW 04',
      email: 'admin@ecohub.id',
      passwordPlain: 'admin123',
      role: 'ADMIN_RW',
      eco_points: 500,
      rw: '04',
    },
    {
      name: 'Admin Pos Eco-Drop RW 01 Menteng Dalam (Ir. Hendra Wijaya)',
      email: 'admin01@ecohub.id',
      passwordPlain: 'admin123',
      role: 'ADMIN_RW',
      eco_points: 500,
      rw: '01',
    },
    {
      name: 'Admin Bank Sampah Melati RW 02 Pancoran (Hj. Siti Rahmawati)',
      email: 'admin02@ecohub.id',
      passwordPlain: 'admin123',
      role: 'ADMIN_RW',
      eco_points: 500,
      rw: '02',
    },
    {
      name: 'Admin Pos Sirkular Mandiri RW 03 Mampang (Budi Santoso)',
      email: 'admin03@ecohub.id',
      passwordPlain: 'admin123',
      role: 'ADMIN_RW',
      eco_points: 500,
      rw: '03',
    },
    {
      name: 'Admin Pos Bank Sampah Digital RW 04 (Dimas Pratama)',
      email: 'admin04@ecohub.id',
      passwordPlain: 'admin123',
      role: 'ADMIN_RW',
      eco_points: 500,
      rw: '04',
    },
    {
      name: 'Admin Pos Hijau Lestari RW 06 Kebayoran Baru (Agus Setiawan)',
      email: 'admin06@ecohub.id',
      passwordPlain: 'admin123',
      role: 'ADMIN_RW',
      eco_points: 500,
      rw: '06',
    },
    {
      name: 'Super Admin EcoHub',
      email: 'superadmin@ecohub.id',
      passwordPlain: 'admin123',
      role: 'SUPER_ADMIN',
      eco_points: 1000,
      rw: null,
    },
    {
      name: 'Nadia Putri (Warga RW 01 Menteng Dalam, Tebet)',
      email: 'warga01@ecohub.id',
      passwordPlain: 'warga123',
      role: 'CITIZEN',
      eco_points: 420,
      rw: '01',
    },
    {
      name: 'Dewi Lestari (Warga RW 02 Melati, Pancoran)',
      email: 'warga02@ecohub.id',
      passwordPlain: 'warga123',
      role: 'CITIZEN',
      eco_points: 580,
      rw: '02',
    },
    {
      name: 'Fajar Nugroho (Warga RW 03 Mampang Prapatan)',
      email: 'warga03@ecohub.id',
      passwordPlain: 'warga123',
      role: 'CITIZEN',
      eco_points: 340,
      rw: '03',
    },
    {
      name: 'Rina Kusuma (Warga RW 04 Menteng Rawa Jelawe)',
      email: 'warga04@ecohub.id',
      passwordPlain: 'warga123',
      role: 'CITIZEN',
      eco_points: 690,
      rw: '04',
    },
    {
      name: 'Ahmad Fauzi (Warga RW 04 Menteng Rawa Jelawe)',
      email: 'warga@ecohub.id',
      passwordPlain: 'warga123',
      role: 'CITIZEN',
      eco_points: 750,
      rw: '04',
    },
    {
      name: 'Sari Wulandari (Warga RW 06 Kebayoran Baru)',
      email: 'warga06@ecohub.id',
      passwordPlain: 'warga123',
      role: 'CITIZEN',
      eco_points: 310,
      rw: '06',
    },
    {
      name: 'Ricki Gilang Saputra',
      email: 'ricki@ecohub.id',
      passwordPlain: 'ecoshop123',
      role: 'B2B_BUYER',
      eco_points: 300,
      rw: null,
    },
  ];

  for (const u of defaultUsers) {
    const password_hash = await bcrypt.hash(u.passwordPlain, 10);
    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        is_verified: true,
        password_hash,
        rw: u.rw ?? null,
      },
      create: {
        name: u.name,
        email: u.email,
        password_hash,
        role: u.role,
        eco_points: u.eco_points,
        is_verified: true,
        rw: u.rw ?? null,
      },
    });
    console.log(`  ✅ Upserted ${u.role}${u.rw ? ` (RW ${u.rw})` : ''}: ${u.email} (Password: ${u.passwordPlain})`);
  }

  // Seed realistic multi-category drop-off transactions for every citizen & sync eco_points
  console.log('\n♻️ Seeding drop-off transactions per citizen & syncing eco_points...');
  const categories = await prisma.wasteCategory.findMany();
  const catByName = Object.fromEntries(categories.map((c) => [c.name, c]));
  const daysAgo = (d) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);

  // Ensure any existing citizen without RW defaults to the active RW
  await prisma.user.updateMany({
    where: { role: 'CITIZEN', rw: null },
    data: { rw: ACTIVE_RW },
  });

  const adminByRw = {};
  for (const rwCode of ['01', '02', '03', '04', '06']) {
    const email = `admin${rwCode}@ecohub.id`;
    const adm = await prisma.user.findUnique({ where: { email } });
    if (adm) adminByRw[rwCode] = adm;
  }

  const citizenSeedPlans = {
    'warga01@ecohub.id': [
      { category: 'Plastik PET', weight: 2.8, days: 6, status: 'VALIDATED', note: '[Seed] Botol minuman PET bening bersih - Pos RW 01 Menteng Dalam' },
      { category: 'Kardus / Kertas', weight: 3.5, days: 4, status: 'VALIDATED', note: '[Seed] Kardus paket kering terlipat rapi - Pos RW 01 Tebet' },
      { category: 'Plastik HDPE', weight: 2.0, days: 2, status: 'VALIDATED', note: '[Seed] Botol shampo & jerigen bersih - Pos RW 01' },
      { category: 'Minyak Jelantah', weight: 1.5, days: 1, status: 'PENDING', note: '[Seed] Minyak jelantah rumah tangga 1.5L - Pos RW 01' },
    ],
    'warga02@ecohub.id': [
      { category: 'Plastik PET', weight: 3.5, days: 7, status: 'VALIDATED', note: '[Seed] Botol plastik PET tanpa tutup - Bank Sampah Melati RW 02' },
      { category: 'Minyak Jelantah', weight: 3.0, days: 5, status: 'VALIDATED', note: '[Seed] Minyak jelantah disaring botol - Pos RW 02 Pancoran' },
      { category: 'Kaca / Botol', weight: 4.0, days: 2, status: 'VALIDATED', note: '[Seed] Botol kaca sirup & kecap utuh - Pos RW 02' },
      { category: 'Kardus / Kertas', weight: 2.5, days: 1, status: 'PENDING', note: '[Seed] Kertas koran & dus bekas kering - Pos RW 02' },
    ],
    'warga03@ecohub.id': [
      { category: 'Plastik PET', weight: 2.2, days: 6, status: 'VALIDATED', note: '[Seed] Botol air mineral PET - Pos Sirkular Mandiri RW 03' },
      { category: 'Besi / Logam', weight: 2.4, days: 4, status: 'VALIDATED', note: '[Seed] Kaleng aluminium & besi ringan - Pos RW 03 Mampang' },
      { category: 'Kardus / Kertas', weight: 4.0, days: 2, status: 'VALIDATED', note: '[Seed] Kardus karton kering terikat - Pos RW 03' },
    ],
    'warga04@ecohub.id': [
      { category: 'Plastik PET', weight: 4.5, days: 7, status: 'VALIDATED', note: '[Seed] Botol PET sortiran apartemen - Pos Bank Sampah RW 04 Menteng Rawa Jelawe' },
      { category: 'Elektronik (e-Waste)', weight: 1.5, days: 4, status: 'VALIDATED', note: '[Seed] Kabel, charger & router bekas - Pos RW 04 Setiabudi' },
      { category: 'Besi / Logam', weight: 2.0, days: 2, status: 'VALIDATED', note: '[Seed] Kaleng minuman & logam campuran - Pos RW 04' },
    ],
    'warga@ecohub.id': [
      { category: 'Plastik PET', weight: 5.0, days: 6, status: 'VALIDATED', note: '[Seed] Botol plastik PET bening bersih - Pos Utama RW 04 Menteng Rawa Jelawe' },
      { category: 'Minyak Jelantah', weight: 2.5, days: 4, status: 'VALIDATED', note: '[Seed] Minyak goreng bekas botol 2.5L - Pos RW 04 Menteng Rawa Jelawe' },
      { category: 'Kardus / Kertas', weight: 4.5, days: 2, status: 'VALIDATED', note: '[Seed] Kardus belanja bulanan kering - Pos RW 04 Menteng Rawa Jelawe' },
      { category: 'Plastik HDPE', weight: 2.0, days: 1, status: 'PENDING', note: '[Seed] Ember & botol deterjen HDPE - Pos RW 04 Menteng Rawa Jelawe' },
    ],
    'warga06@ecohub.id': [
      { category: 'Plastik PET', weight: 1.8, days: 5, status: 'VALIDATED', note: '[Seed] Botol plastik PET bersih - Pos Hijau Lestari RW 06' },
      { category: 'Kardus / Kertas', weight: 3.0, days: 3, status: 'VALIDATED', note: '[Seed] Dus minuman & majalah bekas - Pos RW 06 Kebayoran Baru' },
      { category: 'Kaca / Botol', weight: 2.5, days: 1, status: 'VALIDATED', note: '[Seed] Botol kaca bersih tanpa tutup - Pos RW 06' },
    ],
  };

  const defaultPlanForOtherCitizens = [
    { category: 'Plastik PET', weight: 3.0, days: 5, status: 'VALIDATED', note: '[Seed] Botol minuman plastik PET bersih' },
    { category: 'Kardus / Kertas', weight: 3.0, days: 3, status: 'VALIDATED', note: '[Seed] Kardus bekas kering terlipat' },
    { category: 'Minyak Jelantah', weight: 1.5, days: 1, status: 'VALIDATED', note: '[Seed] Minyak jelantah rumah tangga bersih' },
  ];

  const allCitizens = await prisma.user.findMany({
    where: { role: 'CITIZEN' },
    orderBy: { email: 'asc' },
  });

  for (const citizen of allCitizens) {
    const rwCode = citizen.rw || ACTIVE_RW;
    const admin = adminByRw[rwCode] || adminByRw[ACTIVE_RW];
    if (!admin) continue;

    const plan = citizenSeedPlans[citizen.email] || defaultPlanForOtherCitizens;
    let createdCount = 0;

    for (const entry of plan) {
      const cat = catByName[entry.category] || categories[0];
      if (!cat) continue;

      const existingSameNote = await prisma.dropOffTransaction.findFirst({
        where: { citizen_id: citizen.id, notes: entry.note },
      });

      // Avoid duplicating initial PET drop-off created by earlier seed run
      const existingInitialSameCat =
        entry.category === 'Plastik PET' && entry.weight === plan[0].weight
          ? await prisma.dropOffTransaction.findFirst({
              where: {
                citizen_id: citizen.id,
                waste_category_id: cat.id,
                weight_kg: entry.weight,
              },
            })
          : null;

      if (!existingSameNote && !existingInitialSameCat) {
        await prisma.dropOffTransaction.create({
          data: {
            citizen_id: citizen.id,
            admin_id: admin.id,
            waste_category_id: cat.id,
            weight_kg: entry.weight,
            points_awarded: Math.round(entry.weight * cat.point_per_kg),
            notes: entry.note,
            status: entry.status,
            created_at: daysAgo(entry.days),
          },
        });
        createdCount++;
      }
    }

    // Sync citizen eco_points with total VALIDATED points earned
    const agg = await prisma.dropOffTransaction.aggregate({
      where: { citizen_id: citizen.id, status: 'VALIDATED' },
      _sum: { points_awarded: true, weight_kg: true },
      _count: { id: true },
    });
    const totalValidatedPoints = agg._sum.points_awarded || 0;
    await prisma.user.update({
      where: { id: citizen.id },
      data: { eco_points: totalValidatedPoints },
    });

    console.log(
      `  ✅ ${citizen.email} (RW ${rwCode}): +${createdCount} tx baru | Total valid: ${agg._count.id} tx, ${Math.round((agg._sum.weight_kg || 0) * 10) / 10} kg, ${totalValidatedPoints} Eco-Points`
    );
  }

  // Seed sample products
  console.log('\n🛍️ Seeding sample products...');
  let seller = await prisma.user.findUnique({ where: { email: 'ricki@ecohub.id' } });
  if (!seller) {
    seller = await prisma.user.findFirst({ where: { role: 'B2B_BUYER' } });
  }
  
  const sampleProducts = [
    {
      name: 'Tas Belanja Daur Ulang',
      description: 'Tas belanja kuat dan tahan lama yang dibuat dari 100% bahan plastik daur ulang. Cocok untuk belanja harian dan ramah lingkungan.',
      price_idr: 45000,
      max_point_discount: 200,
      eco_badge_desc: 'Menghemat 2kg plastik dari lautan',
      image_url: 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=600&q=80',
      stock: 50,
      carbon_saved_kg: 1.5,
      plastic_saved_kg: 2.0,
      impact_desc: 'Setara menyelamatkan 40 botol plastik dari tempat pembuangan',
    },
    {
      name: 'Pupuk Kompos Organik 5kg',
      description: 'Pupuk kompos premium dari sampah organik daur ulang. Ideal untuk tanaman hias dan kebun rumah.',
      price_idr: 35000,
      max_point_discount: 150,
      eco_badge_desc: 'Mengurangi 5kg sampah organik',
      image_url: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=800&q=80',
      stock: 100,
      carbon_saved_kg: 3.0,
      plastic_saved_kg: 0,
      impact_desc: 'Setara mengubah 5kg sampah menjadi nutrisi tanah',
    },
    {
      name: 'Notebook Kertas Daur Ulang',
      description: 'Notebook 100 halaman dari kertas daur ulang 100%. Cover dari kardus bekas yang di-upcycle.',
      price_idr: 25000,
      max_point_discount: 100,
      eco_badge_desc: 'Menghemat 1 pohon dari penebangan',
      image_url: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=80',
      stock: 200,
      carbon_saved_kg: 0.8,
      plastic_saved_kg: 0,
      impact_desc: 'Setara menyelamatkan 1 pohon kecil dari penebangan',
    },
    {
      name: 'Botol Minum Eco-Tumbler Stainless',
      description: 'Tumbler air minum stainless tahan dingin & panas 12 jam. Desain ergonomis dan ramah lingkungan.',
      price_idr: 75000,
      max_point_discount: 300,
      eco_badge_desc: 'Gantikan 500 botol sekali pakai',
      image_url: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=600&q=80',
      stock: 40,
      carbon_saved_kg: 4.5,
      plastic_saved_kg: 5.0,
      impact_desc: 'Mengurangi sampah plastik botol sekali pakai selama setahun penuh',
    },
    {
      name: 'Lampu Hias Meja Kayu Upcycle',
      description: 'Lampu meja estetis dengan kerangka buatan tangan dari limbah kayu peti kemas dan bohlam LED hemat energi.',
      price_idr: 120000,
      max_point_discount: 450,
      eco_badge_desc: '100% Limbah Kayu Peti Kemas',
      image_url: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=600&q=80',
      stock: 15,
      carbon_saved_kg: 6.0,
      plastic_saved_kg: 0,
      impact_desc: 'Menghemat limbah kayu furnitur bekas dari pembakaran terbuka',
    },
    {
      name: 'Dompet Koin Kain Perca Etnik',
      description: 'Dompet koin unik berbahan dasar kain perca batik/etnik yang di-upcycle secara kreatif.',
      price_idr: 20000,
      max_point_discount: 80,
      eco_badge_desc: 'Kain Perca Konveksi Upcycle',
      image_url: '/images/products/dompet-kain-perca.jpg',
      stock: 80,
      carbon_saved_kg: 0.5,
      plastic_saved_kg: 0.2,
      impact_desc: 'Mengubah sisa potongan konveksi menjadi aksesoris berguna',
    },
    {
      name: 'Pot Kaca Terarium Botol Bekas',
      description: 'Pot tanaman sukulen/hias berbahan potongan botol kaca kecap atau sirup yang di-upcycle rapi.',
      price_idr: 30000,
      max_point_discount: 120,
      eco_badge_desc: 'Daur Ulang Botol Kaca Kecap',
      image_url: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=600&q=80',
      stock: 35,
      carbon_saved_kg: 1.2,
      plastic_saved_kg: 0,
      impact_desc: 'Menyelamatkan botol kaca bekas agar tidak menumpuk di TPA',
    },
    {
      name: 'Sedotan Bambu Organik (Set 4 Pcs + Sikat)',
      description: 'Set sedotan ramah lingkungan dari bambu alami, dapat dicuci dan dipakai berulang kali. Dilengkapi sikat pembersih khusus.',
      price_idr: 18000,
      max_point_discount: 60,
      eco_badge_desc: '100% Bambu Alami Biodegradable',
      image_url: '/images/products/sedotan-bambu.jpg',
      stock: 120,
      carbon_saved_kg: 0.7,
      plastic_saved_kg: 1.0,
      impact_desc: 'Menggantikan lebih dari 300 sedotan plastik sekali pakai',
    },
  ];
  
  for (const product of [...sampleProducts, ...rewardProducts]) {
    const existing = await prisma.product.findFirst({ where: { name: product.name } });
    if (!existing) {
      await prisma.product.create({
        data: { ...product, seller_id: seller.id },
      });
      console.log(`  ✅ Created product: ${product.name}`);
    } else if (existing.image_url !== product.image_url || existing.max_point_discount !== product.max_point_discount) {
      await prisma.product.update({
        where: { id: existing.id },
        data: {
          image_url: product.image_url,
          max_point_discount: product.max_point_discount,
          description: product.description,
        },
      });
      console.log(`  🖼️  Synced product: ${product.name} (max ${product.max_point_discount} pts, img: ${product.image_url})`);
    } else {
      console.log(`  ⏭️  Skipped (already exists): ${product.name}`);
    }
  }

  // Seed sample events
  console.log('\n🤝 Seeding sample events...');
  const sampleEvents = [
    {
      title: 'Aksi Bersih RW 04 & Pilah Sampah Plastik',
      description: 'Kegiatan gotong royong membersihkan lingkungan RW 04 sekaligus edukasi cara memilah plastik PET dan HDPE agar memiliki nilai daur ulang maksimal.',
      location: 'Menteng Rawa Jelawe, Kelurahan Pasar Manggis, Kecamatan Setiabudi, Jakarta Selatan',
      date: new Date('2026-12-04T08:00:00+07:00'),
      reward_points: 100,
      banner_url: null,
      max_attendees: 50,
    },
    {
      title: 'Workshop Pengolahan Minyak Jelantah Jadi Biodiesel',
      description: 'Pelatihan praktis bersama ahli daur ulang untuk mengolah minyak goreng bekas menjadi energi terbarukan ramah lingkungan.',
      location: 'Posyandu Terpadu RT 03',
      date: new Date('2026-12-11T09:00:00+07:00'),
      reward_points: 150,
      banner_url: null,
      max_attendees: 30,
    },
    {
      title: 'Gerakan RT & Kampus Bebas Plastik (Bonus +20% Poin)',
      description: 'Kampanye tematik pengurangan plastik sekali pakai bersama mitra Eco-Tumbler & Sedotan Bambu Organik. Setoran botol PET bersih mendapat bonus poin prioritas!',
      location: 'Menteng Rawa Jelawe, Kelurahan Pasar Manggis, Kecamatan Setiabudi, Jakarta Selatan',
      date: new Date('2026-12-07T15:30:00+07:00'),
      reward_points: 120,
      banner_url: null,
      max_attendees: 60,
    },
    {
      title: 'Kampanye Tanam Hijau & Tukar Kompos RW',
      description: 'Penghijauan pekarangan warga dengan Pupuk Kompos Organik 5kg dan Pot Kaca Terarium Botol Bekas hasil kerajinan UMKM lokal.',
      location: 'Lapangan Serbaguna RW 01 Menteng Dalam',
      date: new Date('2026-12-18T08:00:00+07:00'),
      reward_points: 100,
      banner_url: null,
      max_attendees: 45,
    },
  ];

  for (const ev of sampleEvents) {
    const legacyTitle = ev.title.replace(/RW 04/g, 'RW 05');
    const existing = await prisma.event.findFirst({
      where: { title: { in: [ev.title, legacyTitle] } },
    });
    if (!existing) {
      await prisma.event.create({ data: ev });
      console.log(`  ✅ Created event: ${ev.title}`);
    } else {
      await prisma.event.update({
        where: { id: existing.id },
        data: ev,
      });
      console.log(`  🔄 Synced event: ${ev.title}`);
    }
  }

  console.log('\n✅ Seeding complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
