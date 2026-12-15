export const ECO_POINT_VALUE_IDR = 100;
export const PARTIAL_ONLY_PRODUCT_PRICE_THRESHOLD_IDR = 50000;

export function pointsToIdr(points: number): number {
  return Math.max(0, Math.trunc(points)) * ECO_POINT_VALUE_IDR;
}

export function pointsRequiredForIdr(amountIdr: number): number {
  return Math.ceil(Math.max(0, amountIdr) / ECO_POINT_VALUE_IDR);
}

export function isDigitalVoucherItem(item?: {
  item_type?: string | null;
  order_type?: string | null;
  name?: string | null;
} | null): boolean {
  const type = String(item?.item_type || item?.order_type || "").toUpperCase();
  if (type === "VOUCHER") return true;
  const name = String(item?.name || "").toLowerCase();
  return /\b(voucher|e-?wallet|ewallet|pulsa|token\s*listrik)\b/i.test(name);
}

export function isFullRedemptionAllowed(product: {
  item_type?: string | null;
  name?: string | null;
  price_idr?: number | null;
  price?: number | null;
  allow_full_redemption?: boolean;
}): boolean {
  if (isDigitalVoucherItem(product)) return true;
  const itemType = product?.item_type || "PRODUCT";
  if (itemType === "GROCERY") return true;
  if (typeof product?.allow_full_redemption === "boolean") {
    return product.allow_full_redemption;
  }
  const effectivePrice = Number(product?.price_idr ?? product?.price ?? 0);
  return effectivePrice < PARTIAL_ONLY_PRODUCT_PRICE_THRESHOLD_IDR;
}
