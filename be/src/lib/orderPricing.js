const { ECO_POINT_VALUE_IDR, pointsRequiredForIdr, pointsToIdr } = require('./ecoPoints');
const { isFullRedemptionAllowed } = require('./pointEconomy');

function calculateRedemption(product, quantity, pointsRequested, redeemFull) {
  const totalPrice = product.price_idr * quantity;
  const requiredPoints = pointsRequiredForIdr(totalPrice);

  if (redeemFull) {
    if (!isFullRedemptionAllowed(product)) {
      const cap = Math.min(product.max_point_discount * quantity, Math.floor(totalPrice / ECO_POINT_VALUE_IDR));
      return {
        error: `${product.name} hanya mendukung diskon parsial (maks. ${cap} poin) untuk menjaga margin mitra UMKM.`,
      };
    }
    return {
      pointsUsed: requiredPoints,
      pointDiscount: totalPrice,
      finalPrice: 0,
      totalPrice,
    };
  }

  const effectiveCap = (product.max_point_discount || 0) > 0
    ? product.max_point_discount * quantity
    : requiredPoints;
  const maxPoints = Math.min(
    effectiveCap,
    Math.floor(totalPrice / ECO_POINT_VALUE_IDR),
  );
  if (pointsRequested > maxPoints) {
    return { error: `Maksimal ${maxPoints} poin dapat digunakan untuk ${product.name}` };
  }

  const pointDiscount = Math.min(pointsToIdr(pointsRequested), totalPrice);
  return {
    pointsUsed: pointsRequested,
    pointDiscount,
    finalPrice: totalPrice - pointDiscount,
    totalPrice,
  };
}

module.exports = { calculateRedemption };
