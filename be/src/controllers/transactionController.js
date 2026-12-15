const prisma = require('../lib/prisma');
const { ACTIVE_RW, LOCK_ACTIVE_RW, normalizeRw } = require('../lib/rwStations');
const { computeDropOffBonuses } = require('../lib/pointEconomy');
const { buildTransactionDateRange } = require('../lib/transactionFilter');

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

// POST /api/transactions — Admin input transaksi baru
const createTransaction = async (req, res) => {
  try {
    const adminId = req.user.id; // dari JWT
    const { citizen_id, waste_category_id, weight_kg, notes, photo_url, status = 'VALIDATED' } = req.body;

    if (!citizen_id || !waste_category_id || !weight_kg) {
      return res.status(400).json({
        success: false,
        message: 'citizen_id, waste_category_id, dan weight_kg wajib diisi',
      });
    }

    if (parseFloat(weight_kg) <= 0) {
      return res.status(400).json({ success: false, message: 'Berat harus lebih dari 0 kg' });
    }

    // Cek citizen ada
    const citizen = await prisma.user.findUnique({ where: { id: citizen_id } });
    if (!citizen) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    }

    const adminRw = await getScopedAdminRw(req);
    if (adminRw && citizen.rw && citizen.rw !== adminRw) {
      return res.status(403).json({
        success: false,
        message: `Admin Pos RW ${adminRw} hanya dapat mencatat setoran warga RW ${adminRw} (warga terdaftar di RW ${citizen.rw}).`,
      });
    }

    // Cek kategori ada
    const category = await prisma.wasteCategory.findUnique({ where: { id: waste_category_id } });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Kategori sampah tidak ditemukan' });
    }

    const parsedWeight = parseFloat(weight_kg);
    const basePoints = Math.round(parsedWeight * category.point_per_kg);
    const bonusInfo = await computeDropOffBonuses(citizen_id, category.name, basePoints);
    const pointsAwarded = bonusInfo.totalPoints;

    const bonusLabels = [];
    if (bonusInfo.priorityBonus > 0) bonusLabels.push(`+${bonusInfo.priorityBonus} bonus sampah prioritas`);
    if (bonusInfo.streakBonus > 0) bonusLabels.push(`+${bonusInfo.streakBonus} bonus konsistensi 4 minggu`);
    const enrichedNotes = [notes, bonusLabels.length > 0 ? `[${bonusLabels.join(', ')}]` : null]
      .filter(Boolean)
      .join(' ') || null;

    let transaction;

    if (status === 'PENDING') {
      // Create without points increment
      transaction = await prisma.dropOffTransaction.create({
        data: {
          citizen_id,
          admin_id: adminId,
          waste_category_id,
          weight_kg: parsedWeight,
          points_awarded: pointsAwarded,
          notes: enrichedNotes,
          photo_url: photo_url || null,
          status: 'PENDING',
        },
        include: {
          citizen: { select: { id: true, name: true, email: true } },
          waste_category: true,
          admin: { select: { id: true, name: true } },
        },
      });

      return res.status(201).json({
        success: true,
        message: `Transaksi pending dibuat untuk ${citizen.name}.`,
        data: transaction,
      });
    }

    // Buat transaksi & update poin dalam 1 transaction Prisma
    const [created] = await prisma.$transaction([
      prisma.dropOffTransaction.create({
        data: {
          citizen_id,
          admin_id: adminId,
          waste_category_id,
          weight_kg: parsedWeight,
          points_awarded: pointsAwarded,
          notes: enrichedNotes,
          photo_url: photo_url || null,
          status: 'VALIDATED',
        },
        include: {
          citizen: { select: { id: true, name: true, email: true } },
          waste_category: true,
          admin: { select: { id: true, name: true } },
        },
      }),
      prisma.user.update({
        where: { id: citizen_id },
        data: { eco_points: { increment: pointsAwarded } },
      }),
    ]);
    
    transaction = created;

    const bonusSummary = bonusLabels.length > 0 ? ` (termasuk ${bonusLabels.join(' & ')})` : '';
    res.status(201).json({
      success: true,
      message: `Transaksi berhasil! ${citizen.name} mendapatkan ${pointsAwarded} Eco-Points${bonusSummary}.`,
      data: transaction,
      bonus: bonusInfo,
    });
  } catch (error) {
    console.error('Create transaction error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/transactions/my — Riwayat transaksi milik user yang login
const getMyTransactions = async (req, res) => {
  try {
    const citizenId = req.user.id;
    const { page = 1, limit = 10 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [transactions, total] = await Promise.all([
      prisma.dropOffTransaction.findMany({
        where: { citizen_id: citizenId },
        include: {
          waste_category: { select: { name: true, icon_url: true, point_per_kg: true } },
          admin: { select: { name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.dropOffTransaction.count({ where: { citizen_id: citizenId } }),
    ]);

    res.json({
      success: true,
      data: {
        transactions,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (error) {
    console.error('Get my transactions error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/transactions — Admin lihat transaksi (terfilter sesuai RW admin)
const getAllTransactions = async (req, res) => {
  try {
    const { page = 1, limit = 20, citizen_id, status, rw, q, date, month } = req.query;
    const parsedPage = Math.max(1, parseInt(page) || 1);
    const parsedLimit = Math.max(1, parseInt(limit) || 20);
    const skip = (parsedPage - 1) * parsedLimit;
    const adminRw = await getScopedAdminRw(req);
    const rwFilter = LOCK_ACTIVE_RW ? ACTIVE_RW : (adminRw || normalizeRw(rw));

    const where = {};
    if (citizen_id) where.citizen_id = citizen_id;
    if (status && (status === 'PENDING' || status === 'VALIDATED')) where.status = status;
    if (rwFilter) where.citizen = { rw: rwFilter };

    const dateRange = buildTransactionDateRange({ date, month });
    if (dateRange) {
      where.created_at = dateRange;
    }

    const searchQuery = typeof q === 'string' ? q.trim() : '';
    if (searchQuery) {
      where.OR = [
        { citizen: { name: { contains: searchQuery, mode: 'insensitive' } } },
        { citizen: { email: { contains: searchQuery, mode: 'insensitive' } } },
        { waste_category: { name: { contains: searchQuery, mode: 'insensitive' } } },
        { notes: { contains: searchQuery, mode: 'insensitive' } },
      ];
    }

    const [transactions, total, agg] = await Promise.all([
      prisma.dropOffTransaction.findMany({
        where,
        include: {
          citizen: { select: { id: true, name: true, email: true, rw: true } },
          waste_category: { select: { name: true, icon_url: true, point_per_kg: true } },
          admin: { select: { name: true, rw: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: parsedLimit,
      }),
      prisma.dropOffTransaction.count({ where }),
      prisma.dropOffTransaction.aggregate({
        where,
        _sum: { weight_kg: true, points_awarded: true },
      }),
    ]);

    res.json({
      success: true,
      data: {
        transactions,
        summary: {
          total_transactions: total,
          total_weight_kg: Number((agg?._sum?.weight_kg || 0).toFixed(2)),
          total_points: agg?._sum?.points_awarded || 0,
        },
        pagination: {
          total,
          page: parsedPage,
          limit: parsedLimit,
          totalPages: Math.max(1, Math.ceil(total / parsedLimit)),
        },
      },
    });
  } catch (error) {
    console.error('Get all transactions error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/transactions/:id/validate — Admin validates a pending transaction
const validateTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    
    const transaction = await prisma.dropOffTransaction.findUnique({
      where: { id },
      include: { citizen: true, waste_category: true },
    });
    
    if (!transaction) {
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }

    const adminRw = await getScopedAdminRw(req);
    if (adminRw && transaction.citizen?.rw && transaction.citizen.rw !== adminRw) {
      return res.status(403).json({
        success: false,
        message: `Admin Pos RW ${adminRw} tidak dapat memvalidasi transaksi warga RW ${transaction.citizen.rw}.`,
      });
    }
    
    if (transaction.status === 'VALIDATED') {
      return res.status(400).json({ success: false, message: 'Transaksi sudah divalidasi' });
    }
    
    // Update status and credit points atomically
    const [updated] = await prisma.$transaction([
      prisma.dropOffTransaction.update({
        where: { id },
        data: { status: 'VALIDATED' },
        include: {
          citizen: { select: { id: true, name: true, email: true } },
          waste_category: true,
          admin: { select: { id: true, name: true } },
        },
      }),
      prisma.user.update({
        where: { id: transaction.citizen_id },
        data: { eco_points: { increment: transaction.points_awarded } },
      }),
    ]);
    
    res.json({
      success: true,
      message: `Transaksi tervalidasi! ${transaction.citizen.name} mendapatkan ${transaction.points_awarded} Eco-Points.`,
      data: updated,
    });
  } catch (error) {
    console.error('Validate transaction error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

module.exports = { createTransaction, getMyTransactions, getAllTransactions, validateTransaction };
