const ECO_POINT_VALUE_IDR = 100;

function pointsToIdr(points) {
  return Math.max(0, Math.trunc(Number(points) || 0)) * ECO_POINT_VALUE_IDR;
}

function pointsRequiredForIdr(amountIdr) {
  return Math.ceil(Math.max(0, Number(amountIdr) || 0) / ECO_POINT_VALUE_IDR);
}

function isDigitalVoucherItem(item) {
  const type = String(item?.item_type || item?.order_type || '').toUpperCase();
  if (type === 'VOUCHER') return true;
  const name = String(item?.name || '').toLowerCase();
  return /\b(voucher|e-?wallet|ewallet|pulsa|token\s*listrik)\b/i.test(name);
}

module.exports = {
  ECO_POINT_VALUE_IDR,
  pointsRequiredForIdr,
  pointsToIdr,
  isDigitalVoucherItem,
};
