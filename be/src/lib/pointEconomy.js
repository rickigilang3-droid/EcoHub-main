const prisma = require('./prisma');
const { ECO_POINT_VALUE_IDR, pointsRequiredForIdr } = require('./ecoPoints');

// Balanced Burn & Earn economic controls (1 Eco-Point = Rp100)
const QUOTA_LIMITS = {
  VOUCHER: { maxQty: 2, periodDays: 30, periodLabel: 'bulan' },
  GROCERY: { maxQty: 2, periodDays: 7, periodLabel: 'minggu' },
};

// Products priced at or above this threshold keep partial redemption cap to protect UMKM margins
const PARTIAL_ONLY_PRODUCT_PRICE_THRESHOLD_IDR = 50000;

// Priority waste categories receiving +20% earn bonus based on B2B demand
const PRIORITY_WASTE_CATEGORIES = [
  'Minyak Jelantah',
  'Elektronik (e-Waste)',
  'Plastik PET',
];

const PRIORITY_BONUS_RATE = 0.2;
const STREAK_TARGET_WEEKS = 4;
const STREAK_BONUS_POINTS = 50;

// Economic value per kg backing the reward pool (conservative avg B2B revenue/kg)
const BACKING_VALUE_PER_KG_IDR = 3500;
const BASELINE_COMMUNITY_RESERVE_IDR = 500000;

function isFullRedemptionAllowed(product) {
  const itemType = product?.item_type || 'PRODUCT';
  if (itemType === 'VOUCHER' || itemType === 'GROCERY') return true;
  if (typeof product?.allow_full_redemption === 'boolean') {
    return product.allow_full_redemption;
  }
  return Number(product?.price_idr || 0) < PARTIAL_ONLY_PRODUCT_PRICE_THRESHOLD_IDR;
}

function isPriorityCategory(categoryName = '') {
  const lower = String(categoryName).toLowerCase();
  return PRIORITY_WASTE_CATEGORIES.some(
    (p) => lower.includes(p.toLowerCase()) || p.toLowerCase().includes(lower),
  );
}

async function getUserQuotaUsage(userId) {
  if (!userId) {
    return {
      groceryUsedThisWeek: 0,
      groceryRemainingThisWeek: QUOTA_LIMITS.GROCERY.maxQty,
      groceryLimitPerWeek: QUOTA_LIMITS.GROCERY.maxQty,
      voucherUsedThisMonth: 0,
      voucherRemainingThisMonth: QUOTA_LIMITS.VOUCHER.maxQty,
      voucherLimitPerMonth: QUOTA_LIMITS.VOUCHER.maxQty,
    };
  }

  const weekAgo = new Date(Date.now() - QUOTA_LIMITS.GROCERY.periodDays * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(Date.now() - QUOTA_LIMITS.VOUCHER.periodDays * 24 * 60 * 60 * 1000);

  const [groceryAgg, voucherAgg] = await Promise.all([
    prisma.order.aggregate({
      where: {
        buyer_id: userId,
        order_type: 'GROCERY',
        points_used: { gt: 0 },
        status: { not: 'CANCELLED' },
        created_at: { gte: weekAgo },
      },
      _sum: { quantity: true },
    }),
    prisma.order.aggregate({
      where: {
        buyer_id: userId,
        order_type: 'VOUCHER',
        points_used: { gt: 0 },
        status: { not: 'CANCELLED' },
        created_at: { gte: monthAgo },
      },
      _sum: { quantity: true },
    }),
  ]);

  const groceryUsed = groceryAgg._sum.quantity || 0;
  const voucherUsed = voucherAgg._sum.quantity || 0;

  return {
    groceryUsedThisWeek: groceryUsed,
    groceryRemainingThisWeek: Math.max(0, QUOTA_LIMITS.GROCERY.maxQty - groceryUsed),
    groceryLimitPerWeek: QUOTA_LIMITS.GROCERY.maxQty,
    voucherUsedThisMonth: voucherUsed,
    voucherRemainingThisMonth: Math.max(0, QUOTA_LIMITS.VOUCHER.maxQty - voucherUsed),
    voucherLimitPerMonth: QUOTA_LIMITS.VOUCHER.maxQty,
  };
}

async function getEconomyHealth() {
  const [wasteAgg, burnedAgg] = await Promise.all([
    prisma.dropOffTransaction.aggregate({
      where: { status: 'VALIDATED' },
      _sum: { weight_kg: true, points_awarded: true },
    }),
    prisma.order.aggregate({
      where: { status: { not: 'CANCELLED' } },
      _sum: { points_used: true, shipping_points_used: true },
    }),
  ]);

  const totalValidatedKg = Math.round((wasteAgg._sum.weight_kg || 0) * 10) / 10;
  const totalPointsEarned = wasteAgg._sum.points_awarded || 0;
  const totalPointsBurned = (burnedAgg._sum.points_used || 0) + (burnedAgg._sum.shipping_points_used || 0);

  const backingPoolIdr = Math.round(totalValidatedKg * BACKING_VALUE_PER_KG_IDR + BASELINE_COMMUNITY_RESERVE_IDR);
  const burnedValueIdr = totalPointsBurned * ECO_POINT_VALUE_IDR;
  const availableBackingIdr = Math.max(0, backingPoolIdr - burnedValueIdr);
  const burnToEarnRatio = totalPointsEarned > 0
    ? Math.round((totalPointsBurned / totalPointsEarned) * 100)
    : 0;

  return {
    point_value_idr: ECO_POINT_VALUE_IDR,
    total_validated_waste_kg: totalValidatedKg,
    total_points_earned: totalPointsEarned,
    total_points_burned: totalPointsBurned,
    burn_to_earn_pct: burnToEarnRatio,
    backing_pool_idr: backingPoolIdr,
    available_backing_idr: availableBackingIdr,
    backing_capacity_points: pointsRequiredForIdr(availableBackingIdr),
    is_healthy: availableBackingIdr > 0,
    priority_categories: PRIORITY_WASTE_CATEGORIES,
    priority_bonus_pct: Math.round(PRIORITY_BONUS_RATE * 100),
    streak_target_weeks: STREAK_TARGET_WEEKS,
    streak_bonus_points: STREAK_BONUS_POINTS,
    quotas: QUOTA_LIMITS,
  };
}

async function validateQuotaAndBacking(buyerId, requestedItems) {
  const [quota, economy] = await Promise.all([
    getUserQuotaUsage(buyerId),
    getEconomyHealth(),
  ]);

  let reqGroceryQty = 0;
  let reqVoucherQty = 0;
  let reqRewardPoints = 0;

  for (const item of requestedItems) {
    const itemType = item.order_type || item.product?.item_type || 'PRODUCT';
    const pointsUsed = item.points_used || 0;
    if (pointsUsed > 0) {
      if (itemType === 'GROCERY') {
        reqGroceryQty += item.quantity;
        reqRewardPoints += pointsUsed;
      } else if (itemType === 'VOUCHER') {
        reqVoucherQty += item.quantity;
        reqRewardPoints += pointsUsed;
      }
    }
  }

  if (reqGroceryQty > quota.groceryRemainingThisWeek) {
    return {
      error: `Kuota penukaran Sembako dibatasi maks. ${quota.groceryLimitPerWeek} item/minggu per akun (sisa kuota Anda minggu ini: ${quota.groceryRemainingThisWeek}).`,
    };
  }

  if (reqVoucherQty > quota.voucherRemainingThisMonth) {
    return {
      error: `Kuota penukaran Voucher Digital dibatasi maks. ${quota.voucherLimitPerMonth} voucher/bulan per akun (sisa kuota Anda bulan ini: ${quota.voucherRemainingThisMonth}).`,
    };
  }

  if (reqRewardPoints > 0 && reqRewardPoints * ECO_POINT_VALUE_IDR > economy.available_backing_idr) {
    return {
      error: 'Kuota pool penukaran poin periode ini sedang penuh menunggu setoran sampah tervalidasi baru. Coba kurangi jumlah penukaran atau setor sampah terlebih dahulu.',
    };
  }

  return { ok: true, quota, economy };
}

async function computeDropOffBonuses(citizenId, categoryName, basePoints) {
  const priority = isPriorityCategory(categoryName);
  const priorityBonus = priority ? Math.round(basePoints * PRIORITY_BONUS_RATE) : 0;

  const fourWeeksAgo = new Date();
  fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28);
  const recentTx = await prisma.dropOffTransaction.findMany({
    where: {
      citizen_id: citizenId,
      status: 'VALIDATED',
      created_at: { gte: fourWeeksAgo },
    },
    select: { created_at: true },
  });

  const weekKeys = new Set();
  const addWeekKey = (dt) => {
    const d = new Date(dt);
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    weekKeys.add(start.toISOString().slice(0, 10));
  };
  recentTx.forEach((tx) => addWeekKey(tx.created_at));
  addWeekKey(new Date()); // include current transaction week

  const activeWeeks = weekKeys.size;
  const streakBonus = activeWeeks >= STREAK_TARGET_WEEKS ? STREAK_BONUS_POINTS : 0;

  return {
    basePoints,
    priorityBonus,
    streakBonus,
    totalPoints: basePoints + priorityBonus + streakBonus,
    activeWeeks,
    isPriority: priority,
  };
}

module.exports = {
  QUOTA_LIMITS,
  PARTIAL_ONLY_PRODUCT_PRICE_THRESHOLD_IDR,
  PRIORITY_WASTE_CATEGORIES,
  PRIORITY_BONUS_RATE,
  STREAK_TARGET_WEEKS,
  STREAK_BONUS_POINTS,
  isFullRedemptionAllowed,
  isPriorityCategory,
  getUserQuotaUsage,
  getEconomyHealth,
  validateQuotaAndBacking,
  computeDropOffBonuses,
};
