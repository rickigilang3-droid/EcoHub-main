// Pure helper for building WIB (+07:00) date-range filters for DropOffTransaction queries.

function buildTransactionDateRange({ date, month } = {}) {
  const cleanDate = typeof date === 'string' ? date.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const start = new Date(`${cleanDate}T00:00:00+07:00`);
    if (Number.isNaN(start.getTime())) return null;
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { gte: start, lt: end };
  }

  const cleanMonth = typeof month === 'string' ? month.trim() : '';
  const monthMatch = cleanMonth.match(/^(\d{4})-(\d{2})$/);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const monthNum = Number(monthMatch[2]);
    if (monthNum < 1 || monthNum > 12) return null;

    const start = new Date(`${cleanMonth}-01T00:00:00+07:00`);
    if (Number.isNaN(start.getTime())) return null;

    const nextYear = monthNum === 12 ? year + 1 : year;
    const nextMonthStr = String(monthNum === 12 ? 1 : monthNum + 1).padStart(2, '0');
    const end = new Date(`${nextYear}-${nextMonthStr}-01T00:00:00+07:00`);
    return { gte: start, lt: end };
  }

  return null;
}

module.exports = { buildTransactionDateRange };
