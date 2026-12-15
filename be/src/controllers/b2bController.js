const prisma = require('../lib/prisma');
const { ACTIVE_RW, LOCK_ACTIVE_RW, RW_STATIONS, normalizeRw, getRwStation } = require('../lib/rwStations');
const { migrateLegacyLedger } = require('../lib/rwMigration');
const {
  STOCK_DEDUCTING_STATUSES,
  getPricePerKg,
  computeEffectiveWeight,
  computeEffectiveTotal,
  canTransitionB2bStatus,
  computeB2bEsgSummary,
} = require('../lib/b2bWorkflow');

function getBaselineKg(categoryName, rwCode = ACTIVE_RW) {
  const station = getRwStation(rwCode);
  if (station?.baselineKg && station.baselineKg[categoryName] !== undefined) {
    return station.baselineKg[categoryName];
  }
  return 0;
}

async function getScopedAdminRw(req) {
  if (LOCK_ACTIVE_RW && (req.user?.role === 'ADMIN_RW' || req.user?.role === 'SUPER_ADMIN')) {
    return ACTIVE_RW;
  }
  if (req.user?.role !== 'ADMIN_RW') return null;
  if (req.user.rw) return normalizeRw(req.user.rw);
  const admin = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { rw: true },
  });
  return normalizeRw(admin?.rw) || ACTIVE_RW;
}

async function resolveActorName(reqUser) {
  if (reqUser?.name && String(reqUser.name).trim()) {
    return String(reqUser.name).trim();
  }
  if (reqUser?.id) {
    const dbUser = await prisma.user.findUnique({
      where: { id: reqUser.id },
      select: { name: true, email: true },
    });
    if (dbUser?.name) return dbUser.name;
    if (dbUser?.email) return dbUser.email;
  }
  return reqUser?.role === 'ADMIN_RW' || reqUser?.role === 'SUPER_ADMIN'
    ? 'Admin Pos RW'
    : 'Mitra Industri B2B';
}

const DEFAULT_LEDGER = {
  requests: [
    {
      id: 'b2b-req-rw01-pending',
      invoice_number: 'INV-B2B-2026-2102',
      rw: '01',
      station_name: 'Pos Eco-Drop RW 01 Menteng Dalam',
      buyer_id: 'b2b-buyer-ricki',
      buyer_name: 'Ricki Gilang Saputra (PT EcoShop Sirkular)',
      category_id: 'cat-kardus',
      category_name: 'Kardus / Kertas',
      target_weight_kg: 15,
      price_per_kg_idr: 2500,
      total_price_idr: 37500,
      status: 'PENDING',
      notes: 'Penjemputan armada pickup RW 01 Menteng Dalam Sabtu pkl 08.30 WIB',
      created_at: new Date(Date.now() - 5400000).toISOString(),
      approved_at: null,
      approved_by: null,
    },
    {
      id: 'b2b-req-rw01-approved',
      invoice_number: 'INV-B2B-2026-2101',
      rw: '01',
      station_name: 'Pos Eco-Drop RW 01 Menteng Dalam',
      buyer_id: 'b2b-partner-rw01',
      buyer_name: 'PT Daur Plastik Nusantara',
      category_id: 'cat-pet',
      category_name: 'Plastik PET',
      target_weight_kg: 20,
      price_per_kg_idr: 4500,
      total_price_idr: 90000,
      status: 'APPROVED',
      notes: 'Batch #1 Plastik PET bersih dari Lapangan Serbaguna RW 01 Tebet',
      created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      approved_by: 'Ir. Hendra Wijaya (Admin RW 01)',
    },
    {
      id: 'b2b-req-rw02-pending',
      invoice_number: 'INV-B2B-2026-2202',
      rw: '02',
      station_name: 'Bank Sampah Melati RW 02',
      buyer_id: 'b2b-buyer-ricki',
      buyer_name: 'Ricki Gilang Saputra (PT EcoShop Sirkular)',
      category_id: 'cat-kaca',
      category_name: 'Kaca / Botol',
      target_weight_kg: 18,
      price_per_kg_idr: 1800,
      total_price_idr: 32400,
      status: 'PENDING',
      notes: 'Pengambilan botol kaca utuh Posyandu Terpadu RW 02 Pancoran',
      created_at: new Date(Date.now() - 4800000).toISOString(),
      approved_at: null,
      approved_by: null,
    },
    {
      id: 'b2b-req-rw02-approved',
      invoice_number: 'INV-B2B-2026-2201',
      rw: '02',
      station_name: 'Bank Sampah Melati RW 02',
      buyer_id: 'b2b-partner-2',
      buyer_name: 'PT BioEnergi Hijau Indonesia',
      category_id: 'cat-jelantah',
      category_name: 'Minyak Jelantah',
      target_weight_kg: 30,
      price_per_kg_idr: 5500,
      total_price_idr: 165000,
      status: 'APPROVED',
      notes: 'Kontrak suplai minyak jelantah biodiesel dari Bank Sampah Melati RW 02',
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      approved_by: 'Hj. Siti Rahmawati (Admin RW 02)',
    },
    {
      id: 'b2b-req-rw03-pending',
      invoice_number: 'INV-B2B-2026-2302',
      rw: '03',
      station_name: 'Pos Sirkular Mandiri RW 03',
      buyer_id: 'b2b-buyer-ricki',
      buyer_name: 'Ricki Gilang Saputra (PT EcoShop Sirkular)',
      category_id: 'cat-besi',
      category_name: 'Besi / Logam',
      target_weight_kg: 10,
      price_per_kg_idr: 6500,
      total_price_idr: 65000,
      status: 'PENDING',
      notes: 'Penjemputan logam & kaleng aluminium Balai RW 03 Mampang Prapatan',
      created_at: new Date(Date.now() - 4200000).toISOString(),
      approved_at: null,
      approved_by: null,
    },
    {
      id: 'b2b-req-rw03-approved',
      invoice_number: 'INV-B2B-2026-2301',
      rw: '03',
      station_name: 'Pos Sirkular Mandiri RW 03',
      buyer_id: 'b2b-partner-rw03',
      buyer_name: 'CV Kertas Karton Mandiri',
      category_id: 'cat-kardus',
      category_name: 'Kardus / Kertas',
      target_weight_kg: 20,
      price_per_kg_idr: 2500,
      total_price_idr: 50000,
      status: 'APPROVED',
      notes: 'Pembelian rutin kardus & kertas press RW 03 Mampang',
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      approved_by: 'Budi Santoso (Admin RW 03)',
    },
    {
      id: 'b2b-req-rw04-pending',
      invoice_number: 'INV-B2B-2026-2403',
      rw: '04',
      station_name: 'Pos Bank Sampah Digital RW 04 (Utama)',
      buyer_id: 'b2b-buyer-ricki',
      buyer_name: 'Ricki Gilang Saputra (PT EcoShop Sirkular)',
      category_id: 'cat-pet',
      category_name: 'Plastik PET',
      target_weight_kg: 25,
      price_per_kg_idr: 4500,
      total_price_idr: 112500,
      status: 'PENDING',
      notes: 'Armada truk box jemput di Menteng Rawa Jelawe Minggu pkl 10.00 WIB',
      created_at: new Date(Date.now() - 3900000).toISOString(),
      approved_at: null,
      approved_by: null,
    },
    {
      id: 'b2b-req-rw04-approved-2',
      invoice_number: 'INV-B2B-2026-2402',
      rw: '04',
      station_name: 'Pos Bank Sampah Digital RW 04 (Utama)',
      buyer_id: 'b2b-partner-rw04-ewaste',
      buyer_name: 'PT Tekno Recycle Indonesia',
      category_id: 'cat-ewaste',
      category_name: 'Elektronik (e-Waste)',
      target_weight_kg: 15,
      price_per_kg_idr: 12000,
      total_price_idr: 180000,
      status: 'APPROVED',
      notes: 'Pengangkutan e-Waste terpilah standar K3 Pos Bank Sampah Digital RW 04, Menteng Rawa Jelawe',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 1).toISOString(),
      approved_by: 'Dimas Pratama, S.Kom. (Admin RW 04)',
    },
    {
      id: 'b2b-req-rw04-approved-1',
      invoice_number: 'INV-B2B-2026-2401',
      rw: '04',
      station_name: 'Pos Bank Sampah Digital RW 04 (Utama)',
      buyer_id: 'b2b-partner-rw04-metal',
      buyer_name: 'PT Logam Hijau Nusantara',
      category_id: 'cat-besi',
      category_name: 'Besi / Logam',
      target_weight_kg: 35,
      price_per_kg_idr: 6500,
      total_price_idr: 227500,
      status: 'APPROVED',
      notes: 'Suplai besi & logam daur ulang Pos Bank Sampah Digital RW 04, Menteng Rawa Jelawe',
      created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      approved_by: 'Dimas Pratama, S.Kom. (Admin RW 04)',
    },
    {
      id: 'b2b-req-1',
      invoice_number: 'INV-B2B-2026-1105',
      rw: '04',
      station_name: 'Pos Bank Sampah Digital RW 04 (Utama)',
      buyer_id: 'b2b-buyer-ricki',
      buyer_name: 'Ricki Gilang Saputra (PT EcoRecycle Industri)',
      category_id: 'cat-plastik',
      category_name: 'Plastik PET',
      target_weight_kg: 25,
      price_per_kg_idr: 4500,
      total_price_idr: 112500,
      status: 'PENDING',
      notes: 'Penjemputan armada truk bak Pos Bank Sampah Digital RW 04, Menteng Rawa Jelawe Sabtu pkl 09.00 WIB',
      created_at: new Date(Date.now() - 3600000).toISOString(),
      approved_at: null,
      approved_by: null,
    },
    {
      id: 'b2b-req-initial-2',
      invoice_number: 'INV-B2B-2026-1089',
      rw: '04',
      station_name: 'Pos Bank Sampah Digital RW 04 (Utama)',
      buyer_id: 'b2b-partner-2',
      buyer_name: 'PT BioEnergi Hijau Indonesia',
      category_id: 'cat-jelantah',
      category_name: 'Minyak Jelantah',
      target_weight_kg: 20,
      price_per_kg_idr: 5500,
      total_price_idr: 110000,
      status: 'APPROVED',
      notes: 'Konversi bahan baku Biodiesel B35 ramah lingkungan RW 04',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 1).toISOString(),
      approved_by: 'Ricki Gilang Saputra, S.T. (Admin RW 04)',
    },
    {
      id: 'b2b-req-initial-1',
      invoice_number: 'INV-B2B-2026-1042',
      rw: '04',
      station_name: 'Pos Bank Sampah Digital RW 04 (Utama)',
      buyer_id: 'b2b-partner-1',
      buyer_name: 'PT Circula Polimer Nusantara',
      category_id: 'cat-pet',
      category_name: 'Plastik PET',
      target_weight_kg: 30,
      price_per_kg_idr: 4500,
      total_price_idr: 135000,
      status: 'APPROVED',
      notes: 'Penjemputan batch #1 armada truk wingbox RW 04',
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      approved_by: 'Ricki Gilang Saputra, S.T. (Admin RW 04)',
    },
    {
      id: 'b2b-req-rw06-pending',
      invoice_number: 'INV-B2B-2026-2602',
      rw: '06',
      station_name: 'Pos Hijau Lestari RW 06',
      buyer_id: 'b2b-buyer-ricki',
      buyer_name: 'Ricki Gilang Saputra (PT EcoShop Sirkular)',
      category_id: 'cat-kardus',
      category_name: 'Kardus / Kertas',
      target_weight_kg: 8,
      price_per_kg_idr: 2500,
      total_price_idr: 20000,
      status: 'PENDING',
      notes: 'Pengambilan kardus bekas dekat Masjid Al-Ikhlas RW 06 Kebayoran Baru',
      created_at: new Date(Date.now() - 3000000).toISOString(),
      approved_at: null,
      approved_by: null,
    },
    {
      id: 'b2b-req-rw06-approved',
      invoice_number: 'INV-B2B-2026-2601',
      rw: '06',
      station_name: 'Pos Hijau Lestari RW 06',
      buyer_id: 'b2b-partner-rw06',
      buyer_name: 'PT Sirkular Kemasan Jaya',
      category_id: 'cat-pet',
      category_name: 'Plastik PET',
      target_weight_kg: 10,
      price_per_kg_idr: 4500,
      total_price_idr: 45000,
      status: 'APPROVED',
      notes: 'Batch #1 botol plastik PET Pos Hijau Lestari RW 06',
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
      approved_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      approved_by: 'Agus Setiawan (Admin RW 06)',
    },
  ],
};

let seedChecked = false;
let seedPromise = null;

async function ensureSeededB2bRequests() {
  if (seedChecked) return;
  if (seedPromise) {
    await seedPromise;
    return;
  }
  seedPromise = (async () => {
    try {
      const existingCount = await prisma.b2bRequest.count();
      if (existingCount === 0) {
        const { ledger } = migrateLegacyLedger(DEFAULT_LEDGER);
        const seedRows = ledger.requests.map((item) => ({
          id: item.id,
          invoice_number: item.invoice_number,
          rw: normalizeRw(item.rw) || ACTIVE_RW,
          station_name: item.station_name || getRwStation(item.rw).stationName,
          buyer_id: item.buyer_id || null,
          buyer_name: item.buyer_name || 'Mitra Industri B2B',
          category_id: item.category_id,
          category_name: item.category_name,
          target_weight_kg: Number(item.target_weight_kg) || 0,
          price_per_kg_idr: Number(item.price_per_kg_idr) || getPricePerKg(item.category_name),
          total_price_idr: Number(item.total_price_idr) || 0,
          status: item.status || 'PENDING',
          notes: item.notes || null,
          created_at: item.created_at ? new Date(item.created_at) : new Date(),
          approved_at: item.approved_at ? new Date(item.approved_at) : null,
          approved_by: item.approved_by || null,
        }));
        await prisma.b2bRequest.createMany({
          data: seedRows,
          skipDuplicates: true,
        });
      }
      seedChecked = true;
    } catch (error) {
      console.warn('Seed B2B requests warning:', error.message);
    } finally {
      seedPromise = null;
    }
  })();
  await seedPromise;
}

// Pure synchronous stock calculation from pre-fetched categories, validated transactions, and DB requests
function buildWarehouseStockForRw(rwCode, categories, validatedTxs, requests) {
  const targetRw = normalizeRw(rwCode);
  const effectiveBaselineRw = targetRw || ACTIVE_RW;

  const txMap = {};
  for (const t of validatedTxs) {
    const citizenRw = normalizeRw(t.citizen?.rw) || ACTIVE_RW;
    if (targetRw && citizenRw !== targetRw) continue;
    if (!txMap[t.waste_category_id]) {
      txMap[t.waste_category_id] = { weight_kg: 0, count: 0 };
    }
    txMap[t.waste_category_id].weight_kg += Number(t.weight_kg) || 0;
    txMap[t.waste_category_id].count += 1;
  }

  const rwRequests = targetRw
    ? requests.filter((r) => (normalizeRw(r.rw) || ACTIVE_RW) === targetRw)
    : requests;
  const deductedRequests = rwRequests.filter((r) => STOCK_DEDUCTING_STATUSES.includes(r.status));
  const completedRequests = rwRequests.filter((r) => r.status === 'COMPLETED');

  const stockData = categories.map((cat) => {
    const tx = txMap[cat.id];
    const baseline = getBaselineKg(cat.name, effectiveBaselineRw);
    const citizenDropOffKg = Math.round(((tx?.weight_kg || 0) + baseline) * 10) / 10;

    const soldKg = deductedRequests
      .filter(
        (r) =>
          r.category_id === cat.id ||
          r.category_name.toLowerCase().includes(cat.name.toLowerCase()) ||
          cat.name.toLowerCase().includes(r.category_name.toLowerCase())
      )
      .reduce((sum, r) => sum + computeEffectiveWeight(r), 0);

    const availableKg = Math.max(0, Math.round((citizenDropOffKg - soldKg) * 10) / 10);
    const pricePerKgIdr = getPricePerKg(cat.name, cat.point_per_kg);
    const estCarbonSavedKg = Math.round(citizenDropOffKg * 1.2 * 10) / 10;

    return {
      category_id: cat.id,
      category_name: cat.name,
      point_per_kg: cat.point_per_kg,
      price_per_kg_idr: pricePerKgIdr,
      gross_collected_kg: citizenDropOffKg,
      sold_to_b2b_kg: Math.round(soldKg * 10) / 10,
      total_weight_kg: availableKg,
      available_value_idr: Math.round(availableKg * pricePerKgIdr),
      transaction_count: (tx?.count || 0) + Math.round(baseline / 5),
      est_carbon_saved_kg: estCarbonSavedKg,
    };
  });

  const totalAvailableWeight = Math.round(
    stockData.reduce((acc, c) => acc + c.total_weight_kg, 0) * 10
  ) / 10;
  const totalGrossCollected = Math.round(
    stockData.reduce((acc, c) => acc + c.gross_collected_kg, 0) * 10
  ) / 10;
  const totalSoldToB2bKg = Math.round(
    deductedRequests.reduce((acc, r) => acc + computeEffectiveWeight(r), 0) * 10
  ) / 10;
  const totalRevenueIdr = deductedRequests.reduce(
    (acc, r) => acc + computeEffectiveTotal(r),
    0
  );
  const rwOperationalSurplusIdr = Math.round(totalRevenueIdr * 0.35);

  return {
    rw: targetRw,
    stockData,
    requests,
    rwRequests,
    summary: {
      total_weight_kg: totalAvailableWeight,
      gross_collected_kg: totalGrossCollected,
      sold_to_b2b_kg: totalSoldToB2bKg,
      total_carbon_saved_kg: Math.round(totalGrossCollected * 1.2 * 10) / 10,
      total_categories: stockData.length,
    },
    treasury: {
      kas_rw_balance_idr: totalRevenueIdr,
      rw_operational_surplus_idr: rwOperationalSurplusIdr,
      total_sold_kg: totalSoldToB2bKg,
      approved_invoices_count: deductedRequests.length,
      completed_invoices_count: completedRequests.length,
      pending_requests_count: rwRequests.filter((r) => r.status === 'PENDING').length,
      is_simulation: false,
    },
    is_simulation: false,
  };
}

async function fetchStockInputs() {
  await ensureSeededB2bRequests();
  const [categories, validatedTxs, requests] = await Promise.all([
    prisma.wasteCategory.findMany({ orderBy: { point_per_kg: 'desc' } }),
    prisma.dropOffTransaction.findMany({
      where: { status: 'VALIDATED' },
      select: {
        waste_category_id: true,
        weight_kg: true,
        citizen: { select: { rw: true } },
      },
    }),
    prisma.b2bRequest.findMany({
      orderBy: { created_at: 'desc' },
    }),
  ]);
  return { categories, validatedTxs, requests };
}

async function computeWarehouseStock(rwCode = null) {
  const { categories, validatedTxs, requests } = await fetchStockInputs();
  return buildWarehouseStockForRw(rwCode, categories, validatedTxs, requests);
}

function matchCategoryStock(stockData, item) {
  return stockData.find(
    (s) =>
      s.category_id === item.category_id ||
      s.category_name.toLowerCase().includes(item.category_name.toLowerCase()) ||
      item.category_name.toLowerCase().includes(s.category_name.toLowerCase())
  );
}

function filterRequestsByQuery(list, { status, search }) {
  return list.filter((item) => {
    if (status && status !== 'ALL') {
      if (status === 'ACTIVE') {
        if (item.status !== 'APPROVED' && item.status !== 'PICKED_UP') return false;
      } else if (status === 'CLOSED') {
        if (item.status !== 'REJECTED' && item.status !== 'CANCELLED') return false;
      } else if (item.status !== status) {
        return false;
      }
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      const hay = [
        item.invoice_number,
        item.category_name,
        item.buyer_name,
        item.company_name,
        item.station_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// GET /api/b2b/waste-stock — Aggregated waste stock + per-RW GIS stock + Treasury summary
const getWasteStock = async (req, res) => {
  try {
    const rwFilter = LOCK_ACTIVE_RW ? ACTIVE_RW : normalizeRw(req.query.rw);
    const { categories, validatedTxs, requests } = await fetchStockInputs();
    const { stockData, summary, treasury, rwRequests } = buildWarehouseStockForRw(
      rwFilter,
      categories,
      validatedTxs,
      requests
    );

    const visibleStations = LOCK_ACTIVE_RW
      ? RW_STATIONS.filter((s) => s.rw === ACTIVE_RW)
      : RW_STATIONS;

    const stationsStock = visibleStations.map((station) => {
      const r = buildWarehouseStockForRw(station.rw, categories, validatedTxs, requests);
      return {
        rw: station.rw,
        station_name: station.stationName,
        total_weight_kg: r.summary.total_weight_kg,
        top_categories: r.stockData
          .filter((c) => c.total_weight_kg > 0)
          .slice(0, 5)
          .map((c) => ({ name: c.category_name, weight_kg: c.total_weight_kg })),
      };
    });

    res.json({
      success: true,
      data: {
        rw: rwFilter || null,
        stock: stockData,
        summary,
        treasury,
        ledger_mode: 'database',
        stations_stock: stationsStock,
        recent_invoices: (rwFilter ? rwRequests : requests).slice(0, 30),
        all_invoices: (LOCK_ACTIVE_RW ? rwRequests : requests).slice(0, 30),
      },
    });
  } catch (error) {
    console.error('Get B2B waste stock error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/b2b/buy-request — Submit B2B bulk buy order with stock check & pricing
const submitBuyRequest = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const actorName = await resolveActorName(req.user);
    const {
      waste_category_id,
      target_weight_kg,
      notes,
      rw,
      company_name,
      contact_phone,
      pickup_schedule,
      vehicle_type,
    } = req.body;

    const trimmedCompany = typeof company_name === 'string' && company_name.trim()
      ? company_name.trim()
      : null;
    const buyerName = trimmedCompany ? `${actorName} (${trimmedCompany})` : actorName;
    const targetRw = LOCK_ACTIVE_RW ? ACTIVE_RW : (normalizeRw(rw) || ACTIVE_RW);
    const station = getRwStation(targetRw);

    if (!waste_category_id || target_weight_kg === undefined || target_weight_kg === null) {
      return res.status(400).json({
        success: false,
        message: 'Kategori sampah dan target berat (kg) wajib diisi',
      });
    }

    const reqWeight = Math.round(parseFloat(target_weight_kg) * 10) / 10;
    if (isNaN(reqWeight) || reqWeight < 0.5) {
      return res.status(400).json({
        success: false,
        message: 'Target berat minimal 0,5 kg',
      });
    }

    const { stockData } = await computeWarehouseStock(targetRw);
    const catStock = stockData.find((s) => s.category_id === waste_category_id);

    if (!catStock) {
      return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    }

    if (reqWeight > catStock.total_weight_kg) {
      return res.status(400).json({
        success: false,
        message: `Stok gudang RW ${targetRw} untuk ${catStock.category_name} saat ini tersisa ${catStock.total_weight_kg} kg. Kurangi jumlah permintaan.`,
      });
    }

    const pricePerKg = catStock.price_per_kg_idr;
    const totalPriceIdr = Math.round(reqWeight * pricePerKg);
    const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`;
    const invoiceCode = `INV-B2B-2026-${suffix}`;

    const newReq = await prisma.b2bRequest.create({
      data: {
        invoice_number: invoiceCode,
        rw: targetRw,
        station_name: station.stationName,
        buyer_id: buyerId,
        buyer_name: buyerName,
        company_name: trimmedCompany,
        contact_phone: typeof contact_phone === 'string' && contact_phone.trim() ? contact_phone.trim() : null,
        pickup_schedule: typeof pickup_schedule === 'string' && pickup_schedule.trim() ? pickup_schedule.trim() : null,
        vehicle_type: typeof vehicle_type === 'string' && vehicle_type.trim() ? vehicle_type.trim() : null,
        category_id: waste_category_id,
        category_name: catStock.category_name,
        target_weight_kg: reqWeight,
        price_per_kg_idr: pricePerKg,
        total_price_idr: totalPriceIdr,
        status: 'PENDING',
        notes: typeof notes === 'string' && notes.trim()
          ? notes.trim()
          : `Permintaan penjemputan armada B2B (${station.code})`,
      },
    });

    res.status(201).json({
      success: true,
      message: `Pengajuan pembelian ${reqWeight} kg ${catStock.category_name} ke ${station.stationName} (Senilai Rp ${totalPriceIdr.toLocaleString('id-ID')}) berhasil dikirim ke Admin ${station.code}!`,
      data: newReq,
      ledger_mode: 'database',
    });
  } catch (error) {
    console.error('Submit B2B buy request error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/b2b/requests — Scoped B2B requests (own orders for B2B_BUYER, RW orders for ADMIN_RW/SUPER_ADMIN)
const getB2bRequests = async (req, res) => {
  try {
    await ensureSeededB2bRequests();
    const { status, search } = req.query;

    if (req.user.role === 'B2B_BUYER') {
      const rwFilter = LOCK_ACTIVE_RW ? ACTIVE_RW : (normalizeRw(req.query.rw) || ACTIVE_RW);
      const [allBuyerRequests, stockContext] = await Promise.all([
        prisma.b2bRequest.findMany({
          where: { buyer_id: req.user.id },
          orderBy: { created_at: 'desc' },
        }),
        computeWarehouseStock(rwFilter),
      ]);

      const filtered = filterRequestsByQuery(allBuyerRequests, { status, search });
      const esgSummary = computeB2bEsgSummary(allBuyerRequests);

      return res.json({
        success: true,
        rw: rwFilter,
        data: filtered,
        esg_summary: esgSummary,
        summary: stockContext.summary,
        ledger_mode: 'database',
      });
    }

    const adminRw = await getScopedAdminRw(req);
    const rwFilter = LOCK_ACTIVE_RW ? ACTIVE_RW : (adminRw || normalizeRw(req.query.rw));
    const { rwRequests, treasury, summary } = await computeWarehouseStock(rwFilter);
    const filtered = filterRequestsByQuery(rwRequests, { status, search });

    return res.json({
      success: true,
      rw: rwFilter || null,
      data: filtered,
      treasury,
      summary,
      ledger_mode: 'database',
    });
  } catch (error) {
    console.error('Get B2B requests error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/b2b/requests/:id/approve — Admin RW approves request & deducts RW warehouse stock
const approveB2bRequest = async (req, res) => {
  try {
    const { id } = req.params;
    await ensureSeededB2bRequests();
    const adminRw = await getScopedAdminRw(req);
    const item = await prisma.b2bRequest.findUnique({ where: { id } });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Permintaan tidak ditemukan' });
    }

    const itemRw = normalizeRw(item.rw) || ACTIVE_RW;
    if (adminRw && itemRw !== adminRw) {
      return res.status(403).json({
        success: false,
        message: `Order ini ditujukan untuk RW ${itemRw}, bukan wilayah Anda (RW ${adminRw}).`,
      });
    }

    const check = canTransitionB2bStatus({
      currentStatus: item.status,
      nextStatus: 'APPROVED',
      actorRole: req.user?.role,
    });
    if (!check.allowed) {
      return res.status(400).json({ success: false, message: check.message });
    }

    const { stockData } = await computeWarehouseStock(itemRw);
    const matchedStock = matchCategoryStock(stockData, item);

    if (matchedStock && item.target_weight_kg > matchedStock.total_weight_kg) {
      return res.status(400).json({
        success: false,
        message: `Stok gudang ${matchedStock.category_name} (RW ${itemRw}) tidak mencukupi (Tersedia: ${matchedStock.total_weight_kg} kg, Diminta: ${item.target_weight_kg} kg)`,
      });
    }

    const station = getRwStation(itemRw);
    const actorName = await resolveActorName(req.user);
    const pricePerKg = item.price_per_kg_idr || getPricePerKg(item.category_name);
    const totalPriceIdr = item.total_price_idr || Math.round(item.target_weight_kg * pricePerKg);

    const updatedItem = await prisma.b2bRequest.update({
      where: { id },
      data: {
        rw: itemRw,
        station_name: item.station_name || station.stationName,
        price_per_kg_idr: pricePerKg,
        total_price_idr: totalPriceIdr,
        status: 'APPROVED',
        approved_at: new Date(),
        approved_by: `${actorName} (Admin ${station.code})`,
      },
    });

    const updated = await computeWarehouseStock(itemRw);

    res.json({
      success: true,
      message: `Order ${updatedItem.invoice_number} disetujui! Stok gudang RW ${itemRw} dikurangi ${updatedItem.target_weight_kg} kg dan nilai transaksi Rp ${totalPriceIdr.toLocaleString('id-ID')} dicatat.`,
      data: updatedItem,
      treasury: updated.treasury,
      summary: updated.summary,
      ledger_mode: 'database',
    });
  } catch (error) {
    console.error('Approve B2B request error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/b2b/requests/:id/reject — Admin RW rejects a pending B2B request with optional reason
const rejectB2bRequest = async (req, res) => {
  try {
    const { id } = req.params;
    await ensureSeededB2bRequests();
    const adminRw = await getScopedAdminRw(req);
    const item = await prisma.b2bRequest.findUnique({ where: { id } });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Permintaan tidak ditemukan' });
    }

    const itemRw = normalizeRw(item.rw) || ACTIVE_RW;
    if (adminRw && itemRw !== adminRw) {
      return res.status(403).json({
        success: false,
        message: `Order ini ditujukan untuk RW ${itemRw}, bukan wilayah Anda (RW ${adminRw}).`,
      });
    }

    const check = canTransitionB2bStatus({
      currentStatus: item.status,
      nextStatus: 'REJECTED',
      actorRole: req.user?.role,
    });
    if (!check.allowed) {
      return res.status(400).json({ success: false, message: check.message });
    }

    const reasonInput = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const rejectionReason = reasonInput || 'Permintaan belum dapat dipenuhi oleh Pos RW saat ini.';

    const updatedItem = await prisma.b2bRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejection_reason: rejectionReason,
      },
    });

    const updated = await computeWarehouseStock(itemRw);

    res.json({
      success: true,
      message: `Order ${updatedItem.invoice_number} telah ditolak.`,
      data: updatedItem,
      treasury: updated.treasury,
      summary: updated.summary,
      ledger_mode: 'database',
    });
  } catch (error) {
    console.error('Reject B2B request error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/b2b/requests/:id/cancel — Owner B2B Buyer (PENDING) or Admin RW (PENDING/APPROVED) cancels order
const cancelB2bRequest = async (req, res) => {
  try {
    const { id } = req.params;
    await ensureSeededB2bRequests();
    const adminRw = await getScopedAdminRw(req);
    const item = await prisma.b2bRequest.findUnique({ where: { id } });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Permintaan tidak ditemukan' });
    }

    const itemRw = normalizeRw(item.rw) || ACTIVE_RW;
    if (adminRw && itemRw !== adminRw) {
      return res.status(403).json({
        success: false,
        message: `Order ini ditujukan untuk RW ${itemRw}, bukan wilayah Anda (RW ${adminRw}).`,
      });
    }

    const isOwner = Boolean(item.buyer_id && item.buyer_id === req.user?.id);
    const check = canTransitionB2bStatus({
      currentStatus: item.status,
      nextStatus: 'CANCELLED',
      actorRole: req.user?.role,
      isOwner,
    });
    if (!check.allowed) {
      return res.status(403).json({ success: false, message: check.message });
    }

    const reasonInput = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const cancelReason = reasonInput || (
      req.user.role === 'B2B_BUYER'
        ? 'Dibatalkan oleh mitra pembeli B2B.'
        : 'Dibatalkan oleh Admin Pos RW.'
    );

    const updatedItem = await prisma.b2bRequest.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        rejection_reason: cancelReason,
      },
    });

    const updated = await computeWarehouseStock(itemRw);

    res.json({
      success: true,
      message: `Order ${updatedItem.invoice_number} dibatalkan.`,
      data: updatedItem,
      treasury: updated.treasury,
      summary: updated.summary,
      ledger_mode: 'database',
    });
  } catch (error) {
    console.error('Cancel B2B request error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/b2b/requests/:id/status — Transition APPROVED -> PICKED_UP / COMPLETED or PICKED_UP -> COMPLETED
const updateB2bRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status: nextStatus, actual_weight_kg, notes } = req.body || {};

    if (!nextStatus || !['PICKED_UP', 'COMPLETED'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Status tujuan harus PICKED_UP atau COMPLETED.',
      });
    }

    await ensureSeededB2bRequests();
    const adminRw = await getScopedAdminRw(req);
    const item = await prisma.b2bRequest.findUnique({ where: { id } });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Permintaan tidak ditemukan' });
    }

    const itemRw = normalizeRw(item.rw) || ACTIVE_RW;
    if (adminRw && itemRw !== adminRw) {
      return res.status(403).json({
        success: false,
        message: `Order ini ditujukan untuk RW ${itemRw}, bukan wilayah Anda (RW ${adminRw}).`,
      });
    }

    const isOwner = Boolean(item.buyer_id && item.buyer_id === req.user?.id);
    const check = canTransitionB2bStatus({
      currentStatus: item.status,
      nextStatus,
      actorRole: req.user?.role,
      isOwner,
    });
    if (!check.allowed) {
      return res.status(403).json({ success: false, message: check.message });
    }

    const updateData = { status: nextStatus };
    if (typeof notes === 'string' && notes.trim()) {
      updateData.notes = notes.trim();
    }

    if (nextStatus === 'PICKED_UP') {
      updateData.picked_up_at = new Date();
    }

    if (nextStatus === 'COMPLETED') {
      updateData.picked_up_at = item.picked_up_at || new Date();
      updateData.completed_at = new Date();

      if (actual_weight_kg !== undefined && actual_weight_kg !== null && actual_weight_kg !== '') {
        const parsedActual = Math.round(parseFloat(actual_weight_kg) * 10) / 10;
        if (isNaN(parsedActual) || parsedActual < 0.5) {
          return res.status(400).json({
            success: false,
            message: 'Berat aktual timbangan minimal 0,5 kg.',
          });
        }
        const currentEffective = computeEffectiveWeight(item);
        const extraDelta = Math.round((parsedActual - currentEffective) * 10) / 10;
        if (extraDelta > 0) {
          const { stockData } = await computeWarehouseStock(itemRw);
          const matchedStock = matchCategoryStock(stockData, item);
          if (matchedStock && extraDelta > matchedStock.total_weight_kg) {
            return res.status(400).json({
              success: false,
              message: `Selisih tambahan berat (${extraDelta} kg) melebihi sisa stok gudang (${matchedStock.total_weight_kg} kg).`,
            });
          }
        }
        updateData.actual_weight_kg = parsedActual;
        updateData.total_price_idr = Math.round(parsedActual * (item.price_per_kg_idr || getPricePerKg(item.category_name)));
      }
    }

    const updatedItem = await prisma.b2bRequest.update({
      where: { id },
      data: updateData,
    });

    const updated = await computeWarehouseStock(itemRw);

    res.json({
      success: true,
      message:
        nextStatus === 'PICKED_UP'
          ? `Order ${updatedItem.invoice_number} ditandai sedang dijemput armada.`
          : `Order ${updatedItem.invoice_number} selesai diverifikasi dan dikunci!`,
      data: updatedItem,
      treasury: updated.treasury,
      summary: updated.summary,
      ledger_mode: 'database',
    });
  } catch (error) {
    console.error('Update B2B request status error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

module.exports = {
  getWasteStock,
  submitBuyRequest,
  getB2bRequests,
  approveB2bRequest,
  rejectB2bRequest,
  cancelB2bRequest,
  updateB2bRequestStatus,
};
