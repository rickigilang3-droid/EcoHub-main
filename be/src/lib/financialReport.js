const { ECO_POINT_VALUE_IDR, isDigitalVoucherItem } = require('./ecoPoints');

const B2B_REALIZED_STATUSES = new Set(['APPROVED', 'PICKED_UP', 'COMPLETED']);
const ORDER_VALID_STATUSES = new Set(['PAID', 'PACKING', 'PACKAGED', 'SHIPPED', 'COMPLETED']);
const ORDER_ACTIVE_STATUSES = new Set(['PAID', 'PACKING', 'PACKAGED', 'SHIPPED']);

function roundOneDecimal(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function safeInt(value) {
  return Math.max(0, Math.trunc(Number(value) || 0));
}

function getMonthKey(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function summarizeB2bRequests(b2bRequests = []) {
  let realizedRevenueIdr = 0;
  let completedRevenueIdr = 0;
  let pendingRevenueIdr = 0;
  let realizedWeightKg = 0;
  const counts = {
    total: 0,
    pending: 0,
    active: 0,
    completed: 0,
    cancelled_or_rejected: 0,
  };

  for (const req of b2bRequests) {
    counts.total += 1;
    const status = String(req?.status || '').toUpperCase();
    const totalPrice = safeInt(req?.total_price_idr);
    const weightKg = Number(req?.actual_weight_kg ?? req?.target_weight_kg) || 0;

    if (status === 'PENDING') {
      counts.pending += 1;
      pendingRevenueIdr += totalPrice;
    } else if (status === 'APPROVED' || status === 'PICKED_UP') {
      counts.active += 1;
      realizedRevenueIdr += totalPrice;
      realizedWeightKg += weightKg;
    } else if (status === 'COMPLETED') {
      counts.completed += 1;
      realizedRevenueIdr += totalPrice;
      completedRevenueIdr += totalPrice;
      realizedWeightKg += weightKg;
    } else if (status === 'REJECTED' || status === 'CANCELLED') {
      counts.cancelled_or_rejected += 1;
    }
  }

  return {
    realized_revenue_idr: realizedRevenueIdr,
    completed_revenue_idr: completedRevenueIdr,
    pending_revenue_idr: pendingRevenueIdr,
    realized_weight_kg: roundOneDecimal(realizedWeightKg),
    counts,
  };
}

function isVoucherOrder(order) {
  return (
    String(order?.order_type || '').toUpperCase() === 'VOUCHER' ||
    isDigitalVoucherItem(order?.product || order)
  );
}

function summarizeMarketplaceOrders(orders = [], pointValueIdr = ECO_POINT_VALUE_IDR) {
  let cashRevenueIdr = 0;
  let shippingRevenueIdr = 0;
  let pointsRedeemed = 0;
  const counts = {
    total_valid: 0,
    voucher_orders: 0,
    product_orders: 0,
    completed: 0,
    active: 0,
    pending: 0,
    cancelled: 0,
  };

  for (const order of orders) {
    const status = String(order?.status || '').toUpperCase();
    if (status === 'PENDING') {
      counts.pending += 1;
      continue;
    }
    if (status === 'CANCELLED') {
      counts.cancelled += 1;
      continue;
    }
    if (!ORDER_VALID_STATUSES.has(status)) continue;

    counts.total_valid += 1;
    if (status === 'COMPLETED') counts.completed += 1;
    else if (ORDER_ACTIVE_STATUSES.has(status)) counts.active += 1;

    if (isVoucherOrder(order)) counts.voucher_orders += 1;
    else counts.product_orders += 1;

    cashRevenueIdr += safeInt(order?.final_price_idr);
    shippingRevenueIdr += safeInt(order?.shipping_cost_idr);
    pointsRedeemed += safeInt(order?.points_used) + safeInt(order?.shipping_points_used);
  }

  return {
    cash_revenue_idr: cashRevenueIdr,
    shipping_revenue_idr: shippingRevenueIdr,
    points_redeemed: pointsRedeemed,
    points_redeemed_idr: pointsRedeemed * pointValueIdr,
    counts,
  };
}

function summarizeDropOffs(dropOffs = [], pointValueIdr = ECO_POINT_VALUE_IDR) {
  let totalWeightKg = 0;
  let pointsIssued = 0;
  let totalTransactions = 0;
  const categoryMap = new Map();

  for (const tx of dropOffs) {
    const status = tx?.status ? String(tx.status).toUpperCase() : 'VALIDATED';
    if (status !== 'VALIDATED') continue;

    const weight = Number(tx?.weight_kg) || 0;
    const points = safeInt(tx?.points_awarded);
    const categoryName = tx?.waste_category?.name || tx?.category_name || 'Lainnya';

    totalWeightKg += weight;
    pointsIssued += points;
    totalTransactions += 1;

    const existing = categoryMap.get(categoryName) || {
      category_name: categoryName,
      weight_kg: 0,
      points_awarded: 0,
      transaction_count: 0,
    };
    existing.weight_kg += weight;
    existing.points_awarded += points;
    existing.transaction_count += 1;
    categoryMap.set(categoryName, existing);
  }

  const categoryBreakdown = Array.from(categoryMap.values())
    .map((entry) => ({
      ...entry,
      weight_kg: roundOneDecimal(entry.weight_kg),
    }))
    .sort((a, b) => b.weight_kg - a.weight_kg);

  return {
    total_weight_kg: roundOneDecimal(totalWeightKg),
    total_transactions: totalTransactions,
    points_issued: pointsIssued,
    points_issued_idr: pointsIssued * pointValueIdr,
    category_breakdown: categoryBreakdown,
  };
}

function buildMonthlyCashflow(
  { b2bRequests = [], orders = [], dropOffs = [] },
  pointValueIdr = ECO_POINT_VALUE_IDR,
  now = new Date()
) {
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    return {
      key,
      month: new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(date).replace('.', ''),
      year: date.getUTCFullYear(),
      b2b_revenue_idr: 0,
      marketplace_cash_idr: 0,
      points_redeemed_idr: 0,
      dropoff_weight_kg: 0,
      dropoff_points: 0,
    };
  });

  const bucketByKey = new Map(months.map((m) => [m.key, m]));

  for (const req of b2bRequests) {
    if (!B2B_REALIZED_STATUSES.has(String(req?.status || '').toUpperCase())) continue;
    const key = getMonthKey(req?.created_at);
    const bucket = key ? bucketByKey.get(key) : null;
    if (bucket) {
      bucket.b2b_revenue_idr += safeInt(req?.total_price_idr);
    }
  }

  for (const order of orders) {
    if (!ORDER_VALID_STATUSES.has(String(order?.status || '').toUpperCase())) continue;
    const key = getMonthKey(order?.created_at);
    const bucket = key ? bucketByKey.get(key) : null;
    if (bucket) {
      bucket.marketplace_cash_idr += safeInt(order?.final_price_idr);
      const pts = safeInt(order?.points_used) + safeInt(order?.shipping_points_used);
      bucket.points_redeemed_idr += pts * pointValueIdr;
    }
  }

  for (const tx of dropOffs) {
    const status = tx?.status ? String(tx.status).toUpperCase() : 'VALIDATED';
    if (status !== 'VALIDATED') continue;
    const key = getMonthKey(tx?.created_at);
    const bucket = key ? bucketByKey.get(key) : null;
    if (bucket) {
      bucket.dropoff_weight_kg += Number(tx?.weight_kg) || 0;
      bucket.dropoff_points += safeInt(tx?.points_awarded);
    }
  }

  return months.map((m) => ({
    ...m,
    dropoff_weight_kg: roundOneDecimal(m.dropoff_weight_kg),
  }));
}

function buildFinancialLedger(b2bRequests = [], orders = []) {
  const entries = [];

  for (const req of b2bRequests) {
    const status = String(req?.status || '').toUpperCase();
    if (!B2B_REALIZED_STATUSES.has(status)) continue;

    const weightKg = roundOneDecimal(req?.actual_weight_kg ?? req?.target_weight_kg ?? 0);
    const buyerLabel = req?.company_name || req?.buyer_name || 'Mitra B2B';

    entries.push({
      id: `b2b-${req.id}`,
      created_at: req.created_at,
      type: 'B2B_SALE',
      direction: 'IN',
      ref: req.invoice_number || String(req.id || '').slice(0, 8).toUpperCase(),
      party_name: buyerLabel,
      description: `${req.category_name || 'Material'} · ${weightKg} kg`,
      cash_idr: safeInt(req.total_price_idr),
      points: 0,
      status,
    });
  }

  for (const order of orders) {
    const status = String(order?.status || '').toUpperCase();
    if (!ORDER_VALID_STATUSES.has(status)) continue;

    const voucher = isVoucherOrder(order);
    const cashIdr = safeInt(order?.final_price_idr);
    const points = safeInt(order?.points_used) + safeInt(order?.shipping_points_used);
    const productName = order?.product?.name || 'Produk Eco Hub';
    const qty = Math.max(1, safeInt(order?.quantity) || 1);

    entries.push({
      id: `ord-${order.id}`,
      created_at: order.created_at,
      type: voucher ? 'VOUCHER_REDEEM' : 'MARKETPLACE_ORDER',
      direction: cashIdr > 0 ? 'IN' : 'REDEEM',
      ref: order.checkout_reference || String(order.id || '').slice(0, 8).toUpperCase(),
      party_name: order?.buyer?.name || 'Warga Eco Hub',
      description: `${productName} × ${qty}`,
      cash_idr: cashIdr,
      points,
      status,
    });
  }

  entries.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return entries.slice(0, 100);
}

/**
 * Aggregate RW treasury, B2B revenue, marketplace cashflow, point liability,
 * 6-month cashflow trend, and unified financial ledger for Admin RW reports.
 */
function summarizeFinancialReport({
  b2bRequests = [],
  orders = [],
  dropOffs = [],
  trendB2bRequests,
  trendOrders,
  trendDropOffs,
  outstandingCitizenPoints = 0,
  pointValueIdr = ECO_POINT_VALUE_IDR,
  now = new Date(),
} = {}) {
  const b2b = summarizeB2bRequests(b2bRequests);
  const marketplace = summarizeMarketplaceOrders(orders, pointValueIdr);
  const dropoffs = summarizeDropOffs(dropOffs, pointValueIdr);

  const outstandingPoints = safeInt(outstandingCitizenPoints);
  const totalCashInIdr = b2b.realized_revenue_idr + marketplace.cash_revenue_idr;

  const treasury = {
    total_cash_in_idr: totalCashInIdr,
    outstanding_points: outstandingPoints,
    outstanding_points_liability_idr: outstandingPoints * pointValueIdr,
    operational_margin_idr: b2b.realized_revenue_idr - dropoffs.points_issued_idr,
    point_value_idr: pointValueIdr,
  };

  const monthly_cashflow = buildMonthlyCashflow(
    {
      b2bRequests: trendB2bRequests ?? b2bRequests,
      orders: trendOrders ?? orders,
      dropOffs: trendDropOffs ?? dropOffs,
    },
    pointValueIdr,
    now
  );

  const ledger = buildFinancialLedger(b2bRequests, orders);

  return {
    b2b,
    marketplace,
    dropoffs,
    treasury,
    monthly_cashflow,
    ledger,
  };
}

module.exports = {
  B2B_REALIZED_STATUSES,
  ORDER_VALID_STATUSES,
  summarizeFinancialReport,
};
