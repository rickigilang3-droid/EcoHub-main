const prisma = require('../lib/prisma');
const { ACTIVE_RW, LOCK_ACTIVE_RW, normalizeRw, getRwStation } = require('../lib/rwStations');
const { ECO_POINT_VALUE_IDR } = require('../lib/ecoPoints');
const { getAnalyticsPeriod, buildMonthlyTrend } = require('../lib/analyticsPeriod');
const { summarizeFinancialReport } = require('../lib/financialReport');
const { isSelfPickupCourier } = require('../lib/shippingRates');
const { computeCategoryEnvironmentalImpact } = require('../lib/ecoImpact');

// GET /api/analytics/community — Community-wide or RW-scoped Eco Impact Analytics
const getCommunityAnalytics = async (req, res) => {
  try {
    const rwFilter = LOCK_ACTIVE_RW ? ACTIVE_RW : normalizeRw(req.query.rw);
    const period = getAnalyticsPeriod(req.query.period || 'all_time');
    if (!period) {
      return res.status(400).json({
        success: false,
        message: 'Periode harus this_month, six_months, atau all_time.',
      });
    }

    const periodDateFilter = period.startAt ? { created_at: { gte: period.startAt } } : {};
    const txWhere = {
      status: 'VALIDATED',
      ...(rwFilter ? { citizen: { rw: rwFilter } } : {}),
      ...periodDateFilter,
    };
    const userWhere = {
      role: 'CITIZEN',
      ...(rwFilter ? { rw: rwFilter } : {}),
    };
    const trendStart = getAnalyticsPeriod('six_months').startAt;
    const trendWhere = {
      status: 'VALIDATED',
      created_at: { gte: trendStart },
      ...(rwFilter ? { citizen: { rw: rwFilter } } : {}),
    };
    const orderWhere = {
      status: { in: ['PAID', 'PACKING', 'PACKAGED'] },
      order_type: { not: 'VOUCHER' },
      ...(rwFilter ? { buyer: { rw: rwFilter } } : {}),
    };
    const productWhere = {
      stock: { lte: 5 },
      is_active: true,
      ...(rwFilter ? { seller: { rw: rwFilter } } : {}),
    };

    const b2bPendingWhere = {
      status: 'PENDING',
      ...(rwFilter ? { rw: rwFilter } : {}),
    };
    const completedOrdersWhere = {
      status: 'COMPLETED',
      ...(rwFilter ? { buyer: { rw: rwFilter } } : {}),
      ...periodDateFilter,
    };

    const [
      txAgg,
      categoryBreakdown,
      userCount,
      participatingCitizens,
      citizenPoints,
      pendingDropoffs,
      pendingMarketplaceOrders,
      lowStockProducts,
      trendTransactions,
      pendingB2bRequests,
      completedOrders,
    ] = await Promise.all([
      prisma.dropOffTransaction.aggregate({
        where: txWhere,
        _sum: { weight_kg: true, points_awarded: true },
        _count: { id: true },
      }),
      prisma.dropOffTransaction.groupBy({
        by: ['waste_category_id'],
        where: txWhere,
        _sum: { weight_kg: true, points_awarded: true },
        _count: { id: true },
      }),
      prisma.user.count({ where: userWhere }),
      prisma.dropOffTransaction.findMany({
        where: txWhere,
        distinct: ['citizen_id'],
        select: { citizen_id: true },
      }),
      prisma.user.aggregate({
        where: userWhere,
        _sum: { eco_points: true },
      }),
      prisma.dropOffTransaction.count({
        where: {
          status: 'PENDING',
          ...(rwFilter ? { citizen: { rw: rwFilter } } : {}),
        },
      }),
      prisma.order.count({ where: orderWhere }),
      prisma.product.count({ where: productWhere }),
      prisma.dropOffTransaction.findMany({
        where: trendWhere,
        select: { created_at: true, weight_kg: true, points_awarded: true },
      }),
      prisma.b2bRequest.count({ where: b2bPendingWhere }).catch(() => 0),
      prisma.order.count({ where: completedOrdersWhere }).catch(() => 0),
    ]);

    // Fetch waste category details
    const categoryIds = categoryBreakdown.map(c => c.waste_category_id);
    const categories = await prisma.wasteCategory.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true, name: true },
    });
    const categoryMap = Object.fromEntries(categories.map(c => [c.id, c.name]));

    const totalWeightKg = Math.round((txAgg._sum.weight_kg || 0) * 10) / 10;
    const totalPoints = txAgg._sum.points_awarded || 0;
    const totalTransactions = txAgg._count.id || 0;

    const breakdown = categoryBreakdown.map(c => ({
      category_name: categoryMap[c.waste_category_id] || 'Lainnya',
      weight_kg: Math.round((c._sum.weight_kg || 0) * 10) / 10,
      points_awarded: c._sum.points_awarded || 0,
      transaction_count: c._count.id || 0,
    }));

    // Environmental Impact Equivalents computed from actual category weights
    const impactEquivalents = computeCategoryEnvironmentalImpact(breakdown);

    res.json({
      success: true,
      data: {
        rw: rwFilter || null,
        total_citizens: userCount,
        total_weight_kg: totalWeightKg,
        total_points: totalPoints,
        total_points_awarded: totalPoints,
        total_transactions: totalTransactions,
        period: {
          key: period.key,
          label: period.label,
          start_at: period.startAt ? period.startAt.toISOString() : null,
        },
        participating_citizens: participatingCitizens.length,
        average_points_per_kg: totalWeightKg > 0
          ? Math.round((totalPoints / totalWeightKg) * 10) / 10
          : 0,
        point_value_idr: ECO_POINT_VALUE_IDR,
        outstanding_citizen_points: citizenPoints._sum.eco_points || 0,
        operations: {
          pending_dropoffs: pendingDropoffs,
          pending_marketplace_orders: pendingMarketplaceOrders,
          pending_b2b_requests: pendingB2bRequests,
          completed_orders: completedOrders,
          low_stock_products: lowStockProducts,
          low_stock_threshold: 5,
        },
        monthly_trend: buildMonthlyTrend(trendTransactions),
        impact_equivalents: impactEquivalents,
        category_breakdown: breakdown,
      },
    });
  } catch (error) {
    console.error('Get community analytics error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/analytics/notifications — User Notifications
const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const isB2bBuyer = req.user.role === 'B2B_BUYER';
    const isAdminRw = req.user.role === 'ADMIN_RW';
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';

    if (isB2bBuyer) {
      const myB2bRequests = await prisma.b2bRequest
        .findMany({
          where: { buyer_id: userId },
          orderBy: { updated_at: 'desc' },
          take: 10,
        })
        .catch(() => []);

      const statusMeta = {
        PENDING: {
          title: '⏳ Order B2B Menunggu Persetujuan',
          type: 'info',
          desc: (r, w) => `Pengajuan ${r.invoice_number} (${r.category_name} ${w} kg) di Pos RW ${r.rw} sedang ditinjau Admin RW.`,
        },
        APPROVED: {
          title: '✅ Order B2B Disetujui Admin RW',
          type: 'success',
          desc: (r, w) => `${r.invoice_number} (${r.category_name} ${w} kg) siap dijemput di ${r.station_name}.`,
        },
        PICKED_UP: {
          title: '🚚 Armada B2B Dalam Penjemputan',
          type: 'info',
          desc: (r, w) => `${r.invoice_number} (${r.category_name} ${w} kg) berstatus dijemput armada.`,
        },
        COMPLETED: {
          title: '🏆 Transaksi B2B Selesai & Terkunci',
          type: 'success',
          desc: (r, w) => `${r.invoice_number} (${r.category_name} ${w} kg) telah selesai diverifikasi oleh Pos RW ${r.rw}.`,
        },
        REJECTED: {
          title: '❌ Order B2B Ditolak Admin RW',
          type: 'warning',
          desc: (r, w) => `${r.invoice_number} (${r.category_name} ${w} kg) ditolak.${r.rejection_reason ? ` Alasan: ${r.rejection_reason}` : ''}`,
        },
        CANCELLED: {
          title: '🚫 Order B2B Dibatalkan',
          type: 'warning',
          desc: (r, w) => `${r.invoice_number} (${r.category_name} ${w} kg) dibatalkan.${r.rejection_reason ? ` Catatan: ${r.rejection_reason}` : ''}`,
        },
      };

      const b2bNotifications = myB2bRequests.map((r) => {
        const meta = statusMeta[r.status] || statusMeta.PENDING;
        const weight = r.actual_weight_kg ?? r.target_weight_kg;
        return {
          id: `b2b-${r.id}`,
          title: meta.title,
          message: meta.desc(r, weight),
          type: meta.type,
          created_at: r.updated_at || r.created_at,
          is_read: r.status === 'PENDING',
        };
      });

      return res.json({
        success: true,
        data: {
          unread_count: b2bNotifications.filter((n) => !n.is_read).length,
          notifications: b2bNotifications,
        },
      });
    }

    let adminRw = isAdminRw ? normalizeRw(req.user.rw) : null;
    if (isAdminRw && !adminRw) {
      const admin = await prisma.user.findUnique({
        where: { id: userId },
        select: { rw: true },
      });
      adminRw = normalizeRw(admin?.rw) || ACTIVE_RW;
    }

    // Generate dynamic notifications from actual user events (transactions, orders, events, B2B requests)
    const scopedAdminRw = LOCK_ACTIVE_RW ? ACTIVE_RW : adminRw;
    const txWhere = (isAdminRw || isSuperAdmin)
      ? { citizen: { rw: scopedAdminRw || ACTIVE_RW } }
      : { citizen_id: userId };
    const orderWhere = (isAdminRw || isSuperAdmin)
      ? {
          order_type: { not: 'VOUCHER' },
          status: { in: ['PAID', 'PACKING', 'PACKAGED'] },
          buyer: { rw: scopedAdminRw || ACTIVE_RW },
        }
      : { buyer_id: userId };

    const [txs, orders, events, adminB2bRequests] = await Promise.all([
      prisma.dropOffTransaction.findMany({
        where: txWhere,
        include: {
          waste_category: { select: { name: true } },
          citizen: { select: { name: true, rw: true } },
        },
        orderBy: { created_at: 'desc' },
        take: 6,
      }),
      prisma.order.findMany({
        where: orderWhere,
        include: {
          product: { select: { name: true } },
          buyer: { select: { name: true, rw: true } },
        },
        orderBy: { created_at: 'desc' },
        take: 5,
      }),
      (isAdminRw || isSuperAdmin)
        ? Promise.resolve([])
        : prisma.eventParticipant.findMany({
            where: { citizen_id: userId },
            include: { event: { select: { title: true, reward_points: true } } },
            orderBy: { joined_at: 'desc' },
            take: 5,
          }),
      (isAdminRw || isSuperAdmin)
        ? prisma.b2bRequest
            .findMany({
              where: {
                rw: scopedAdminRw || ACTIVE_RW,
                status: { in: ['PENDING', 'PICKED_UP'] },
              },
              orderBy: { updated_at: 'desc' },
              take: 5,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const notifications = [];

    adminB2bRequests.forEach((r) => {
      notifications.push({
        id: `b2b-admin-${r.id}`,
        title:
          r.status === 'PENDING'
            ? `🏭 Order B2B Baru (${r.invoice_number})`
            : `🚚 Armada B2B Menjemput (${r.invoice_number})`,
        message:
          r.status === 'PENDING'
            ? `${r.buyer_name} mengajukan pembelian ${r.target_weight_kg} kg ${r.category_name} (Rp ${Number(r.total_price_idr || 0).toLocaleString('id-ID')}).`
            : `${r.buyer_name} mengonfirmasi penjemputan ${r.target_weight_kg} kg ${r.category_name}. Segera selesaikan timbangan akhir.`,
        type: 'info',
        created_at: r.updated_at || r.created_at,
        is_read: false,
      });
    });

    txs.forEach(t => {
      if (isAdminRw || isSuperAdmin) {
        notifications.push({
          id: `tx-${t.id}`,
          title: t.status === 'VALIDATED' ? '✅ Setoran Warga Tervalidasi' : '⏳ Setoran Baru Menunggu Validasi',
          message: `${t.citizen?.name || 'Warga'} (RW ${t.citizen?.rw || ACTIVE_RW}) menyetor ${t.weight_kg} kg ${t.waste_category?.name} (+${t.points_awarded} pts).`,
          type: t.status === 'VALIDATED' ? 'success' : 'info',
          created_at: t.created_at,
          is_read: t.status === 'VALIDATED',
        });
      } else {
        notifications.push({
          id: `tx-${t.id}`,
          title: t.status === 'VALIDATED' ? '🎉 Setoran Sampah Tervalidasi' : '⏳ Setoran Sampah Menunggu',
          message: t.status === 'VALIDATED'
            ? `Setoran ${t.weight_kg} kg ${t.waste_category?.name} divalidasi. Anda mendapatkan +${t.points_awarded} Eco-Points!`
            : `Setoran ${t.weight_kg} kg ${t.waste_category?.name} sedang diverifikasi oleh Admin RW.`,
          type: t.status === 'VALIDATED' ? 'success' : 'info',
          created_at: t.created_at,
          is_read: false,
        });
      }
    });

    orders.forEach(o => {
      const isAdminView = isAdminRw || isSuperAdmin;
      const selfPickup = isSelfPickupCourier(o.courier);
      const statusText = (selfPickup
        ? {
            PAID: 'menunggu disiapkan Admin RW di Pos RW',
            PACKING: 'sedang disiapkan di Pos RW',
            PACKAGED: 'siap diambil di Pos RW',
            SHIPPED: 'siap / sudah diserahkan di Pos RW',
            COMPLETED: 'sudah diambil di Pos RW',
            CANCELLED: 'dibatalkan',
            PENDING: 'menunggu pembayaran',
          }
        : {
            PAID: 'menunggu diproses admin',
            PACKING: 'sedang dikemas',
            PACKAGED: 'sudah dikemas dan menunggu pengiriman',
            SHIPPED: 'sedang dikirim',
            COMPLETED: 'telah selesai',
            CANCELLED: 'dibatalkan',
            PENDING: 'menunggu pembayaran',
          })[o.status] || 'diperbarui';
      const needsAdminAction = ['PAID', 'PACKING', 'PACKAGED'].includes(o.status);
      notifications.push({
        id: `ord-${o.id}`,
        title: isAdminView
          ? (needsAdminAction ? 'Pesanan Marketplace Perlu Diproses' : 'Status Pesanan Marketplace')
          : 'Status Pesanan Marketplace',
        message: isAdminView
          ? `${o.buyer?.name || 'Warga'} (RW ${o.buyer?.rw || '—'}) membeli ${o.product?.name || 'produk'}${selfPickup ? ' (Ambil di Pos RW)' : ''}. Pesanan ${statusText}.`
          : `Pesanan ${o.product?.name || 'produk'} ${statusText}.`,
        type: needsAdminAction && isAdminView ? 'info' : 'success',
        created_at: o.created_at,
        is_read: isAdminView ? !needsAdminAction : true,
      });
    });

    events.forEach(e => {
      notifications.push({
        id: `ev-${e.id}`,
        title: e.status === 'ATTENDED' ? '🏆 Presensi Event Berhasil' : '🤝 Terdaftar Event',
        message: e.status === 'ATTENDED'
          ? `Presensi di "${e.event?.title}" dikonfirmasi! Bonus +${e.event?.reward_points} pts dikreditkan.`
          : `Anda berhasil RSVP di "${e.event?.title}". QR Tiket presensi siap di tunjukkan.`,
        type: 'info',
        created_at: e.joined_at,
        is_read: false,
      });
    });

    notifications.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    res.json({
      success: true,
      data: {
        unread_count: notifications.filter(n => !n.is_read).length,
        notifications: notifications.slice(0, 10),
      },
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/analytics/admin-report — RW Financial & Operational Ledger Report
const getAdminFinancialReport = async (req, res) => {
  try {
    const rwFilter = LOCK_ACTIVE_RW
      ? ACTIVE_RW
      : normalizeRw(req.query.rw || req.user?.rw);
    const period = getAnalyticsPeriod(req.query.period || 'this_month');
    if (!period) {
      return res.status(400).json({
        success: false,
        message: 'Periode harus this_month, six_months, atau all_time.',
      });
    }

    const periodDateFilter = period.startAt ? { created_at: { gte: period.startAt } } : {};
    const trendStart = getAnalyticsPeriod('six_months').startAt;
    const rwBuyerFilter = rwFilter ? { buyer: { rw: rwFilter } } : {};
    const rwCitizenFilter = rwFilter ? { citizen: { rw: rwFilter } } : {};
    const rwB2bFilter = rwFilter ? { rw: rwFilter } : {};

    const [
      b2bRequests,
      orders,
      dropOffs,
      trendB2bRequests,
      trendOrders,
      trendDropOffs,
      citizenAggregate,
    ] = await Promise.all([
      prisma.b2bRequest
        .findMany({
          where: { ...rwB2bFilter, ...periodDateFilter },
          orderBy: { created_at: 'desc' },
        })
        .catch(() => []),
      prisma.order.findMany({
        where: { ...rwBuyerFilter, ...periodDateFilter },
        include: {
          buyer: { select: { name: true, email: true, rw: true } },
          product: { select: { name: true, item_type: true } },
        },
        orderBy: { created_at: 'desc' },
      }),
      prisma.dropOffTransaction.findMany({
        where: { status: 'VALIDATED', ...rwCitizenFilter, ...periodDateFilter },
        include: { waste_category: { select: { name: true } } },
        orderBy: { created_at: 'desc' },
      }),
      prisma.b2bRequest
        .findMany({
          where: { ...rwB2bFilter, created_at: { gte: trendStart } },
        })
        .catch(() => []),
      prisma.order.findMany({
        where: { ...rwBuyerFilter, created_at: { gte: trendStart } },
        select: {
          status: true,
          final_price_idr: true,
          points_used: true,
          shipping_points_used: true,
          created_at: true,
        },
      }),
      prisma.dropOffTransaction.findMany({
        where: { status: 'VALIDATED', ...rwCitizenFilter, created_at: { gte: trendStart } },
        select: { weight_kg: true, points_awarded: true, status: true, created_at: true },
      }),
      prisma.user.aggregate({
        where: { role: 'CITIZEN', ...(rwFilter ? { rw: rwFilter } : {}) },
        _sum: { eco_points: true },
        _count: { id: true },
      }),
    ]);

    const station = getRwStation(rwFilter || ACTIVE_RW);
    const summary = summarizeFinancialReport({
      b2bRequests,
      orders,
      dropOffs,
      trendB2bRequests,
      trendOrders,
      trendDropOffs,
      outstandingCitizenPoints: citizenAggregate._sum.eco_points || 0,
      pointValueIdr: ECO_POINT_VALUE_IDR,
    });

    return res.json({
      success: true,
      data: {
        rw: rwFilter || null,
        station: {
          rw: station.rw,
          code: station.code,
          station_name: station.stationName,
          area: station.area,
          address: station.address,
          pic_name: station.picName,
        },
        period: {
          key: period.key,
          label: period.label,
          start_at: period.startAt ? period.startAt.toISOString() : null,
        },
        generated_at: new Date().toISOString(),
        total_citizens: citizenAggregate._count.id || 0,
        ...summary,
      },
    });
  } catch (error) {
    console.error('Get admin financial report error:', error);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

module.exports = { getCommunityAnalytics, getNotifications, getAdminFinancialReport };

