const ANALYTICS_PERIODS = Object.freeze({
  this_month: 'Bulan ini',
  six_months: '6 bulan terakhir',
  all_time: 'Semua waktu',
});

function getAnalyticsPeriod(period, now = new Date()) {
  if (typeof period !== 'string' || !Object.prototype.hasOwnProperty.call(ANALYTICS_PERIODS, period)) return null;

  if (period === 'all_time') {
    return { key: period, label: ANALYTICS_PERIODS[period], startAt: null };
  }

  const monthOffset = period === 'this_month' ? 0 : 5;
  const startAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthOffset, 1));
  return { key: period, label: ANALYTICS_PERIODS[period], startAt };
}

function buildMonthlyTrend(transactions, now = new Date()) {
  const monthlyTotals = new Map();
  for (const transaction of transactions) {
    const date = new Date(transaction.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const current = monthlyTotals.get(key) || { weight_kg: 0, points: 0 };
    current.weight_kg += Number(transaction.weight_kg) || 0;
    current.points += Number(transaction.points_awarded) || 0;
    monthlyTotals.set(key, current);
  }

  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const totals = monthlyTotals.get(key) || { weight_kg: 0, points: 0 };
    return {
      month: new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(date).replace('.', ''),
      year: date.getUTCFullYear(),
      weight_kg: Math.round(totals.weight_kg * 10) / 10,
      carbon_saved_kg: Math.round(totals.weight_kg * 1.2 * 10) / 10,
      points: totals.points,
    };
  });
}

module.exports = { ANALYTICS_PERIODS, getAnalyticsPeriod, buildMonthlyTrend };
