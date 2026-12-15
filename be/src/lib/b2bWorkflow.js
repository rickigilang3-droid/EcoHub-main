// Pure B2B supply chain pricing, status transition guards, and ESG calculations.

const B2B_PRICES_IDR = {
  'Plastik PET': 4500,
  'Plastik HDPE': 3800,
  'Kardus / Kertas': 2500,
  'Besi / Logam': 6500,
  'Kaca / Botol': 1800,
  'Elektronik (e-Waste)': 12000,
  'Minyak Jelantah': 5500,
};

const STOCK_DEDUCTING_STATUSES = ['APPROVED', 'PICKED_UP', 'COMPLETED'];

const ADMIN_TRANSITIONS = {
  PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PICKED_UP', 'COMPLETED', 'CANCELLED'],
  PICKED_UP: ['COMPLETED'],
};

const BUYER_TRANSITIONS = {
  PENDING: ['CANCELLED'],
  APPROVED: ['PICKED_UP'],
};

function getPricePerKg(categoryName, pointPerKg = 100) {
  if (!categoryName) return Math.max(pointPerKg * 25, 2500);
  if (B2B_PRICES_IDR[categoryName]) return B2B_PRICES_IDR[categoryName];
  const lower = String(categoryName).toLowerCase();
  const matchedKey = Object.keys(B2B_PRICES_IDR).find(
    (k) => lower.includes(k.toLowerCase()) || k.toLowerCase().includes(lower)
  );
  if (matchedKey) return B2B_PRICES_IDR[matchedKey];
  return Math.max(pointPerKg * 25, 2500);
}

function computeEffectiveWeight(reqItem) {
  if (!reqItem) return 0;
  const raw = reqItem.actual_weight_kg ?? reqItem.target_weight_kg;
  return Number(raw) || 0;
}

function computeEffectiveTotal(reqItem) {
  if (!reqItem) return 0;
  if (typeof reqItem.total_price_idr === 'number' && reqItem.total_price_idr > 0) {
    return Math.round(reqItem.total_price_idr);
  }
  return Math.round(computeEffectiveWeight(reqItem) * getPricePerKg(reqItem.category_name));
}

function canTransitionB2bStatus({ currentStatus, nextStatus, actorRole, isOwner = false }) {
  if (!currentStatus || !nextStatus) {
    return { allowed: false, message: 'Status asal dan status tujuan wajib diisi.' };
  }

  if (currentStatus === nextStatus) {
    return { allowed: false, message: `Order sudah berada pada status ${currentStatus}.` };
  }

  const isAdmin = actorRole === 'ADMIN_RW' || actorRole === 'SUPER_ADMIN';
  if (isAdmin) {
    const allowedTargets = ADMIN_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(nextStatus)) {
      return {
        allowed: false,
        message: `Transisi status dari ${currentStatus} ke ${nextStatus} tidak diizinkan.`,
      };
    }
    return { allowed: true };
  }

  if (actorRole === 'B2B_BUYER') {
    if (!isOwner) {
      return {
        allowed: false,
        message: 'Anda hanya dapat memperbarui order milik akun perusahaan Anda sendiri.',
      };
    }
    const allowedTargets = BUYER_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(nextStatus)) {
      return {
        allowed: false,
        message: `Mitra B2B tidak dapat mengubah status dari ${currentStatus} ke ${nextStatus}.`,
      };
    }
    return { allowed: true };
  }

  return {
    allowed: false,
    message: 'Peran akun tidak memiliki izin untuk mengubah status transaksi B2B.',
  };
}

function computeB2bEsgSummary(requests = []) {
  const list = Array.isArray(requests) ? requests : [];
  let pendingOrders = 0;
  let activeOrders = 0;
  let completedOrders = 0;
  let cancelledOrRejectedOrders = 0;
  let totalPurchasedKgRaw = 0;
  let totalSpendIdr = 0;
  let plasticDivertedKgRaw = 0;
  const byCategory = new Map();

  for (const item of list) {
    const status = item?.status;
    if (status === 'PENDING') {
      pendingOrders += 1;
    } else if (status === 'APPROVED' || status === 'PICKED_UP') {
      activeOrders += 1;
    } else if (status === 'COMPLETED') {
      completedOrders += 1;
    } else if (status === 'CANCELLED' || status === 'REJECTED') {
      cancelledOrRejectedOrders += 1;
    }

    if (!STOCK_DEDUCTING_STATUSES.includes(status)) {
      continue;
    }

    const weightKg = computeEffectiveWeight(item);
    const totalIdr = computeEffectiveTotal(item);
    const catName = item.category_name || 'Lainnya';

    totalPurchasedKgRaw += weightKg;
    totalSpendIdr += totalIdr;

    if (catName.toLowerCase().includes('plastik')) {
      plasticDivertedKgRaw += weightKg;
    }

    const prev = byCategory.get(catName) || {
      category_name: catName,
      weight_kg: 0,
      total_idr: 0,
      orders_count: 0,
    };
    prev.weight_kg += weightKg;
    prev.total_idr += totalIdr;
    prev.orders_count += 1;
    byCategory.set(catName, prev);
  }

  const totalPurchasedKg = Math.round(totalPurchasedKgRaw * 10) / 10;
  const co2ReducedKg = Math.round(totalPurchasedKg * 1.2 * 10) / 10;
  const treesEquivalent = Math.round((co2ReducedKg / 21) * 10) / 10;
  const plasticDivertedKg = Math.round(plasticDivertedKgRaw * 10) / 10;

  const categoryBreakdown = Array.from(byCategory.values())
    .map((entry) => ({
      ...entry,
      weight_kg: Math.round(entry.weight_kg * 10) / 10,
      total_idr: Math.round(entry.total_idr),
    }))
    .sort((a, b) => b.weight_kg - a.weight_kg);

  return {
    total_orders: list.length,
    pending_orders: pendingOrders,
    active_orders: activeOrders,
    completed_orders: completedOrders,
    cancelled_or_rejected_orders: cancelledOrRejectedOrders,
    total_purchased_kg: totalPurchasedKg,
    total_spend_idr: Math.round(totalSpendIdr),
    co2_reduced_kg: co2ReducedKg,
    trees_equivalent: treesEquivalent,
    plastic_diverted_kg: plasticDivertedKg,
    category_breakdown: categoryBreakdown,
  };
}

module.exports = {
  B2B_PRICES_IDR,
  STOCK_DEDUCTING_STATUSES,
  getPricePerKg,
  computeEffectiveWeight,
  computeEffectiveTotal,
  canTransitionB2bStatus,
  computeB2bEsgSummary,
};
