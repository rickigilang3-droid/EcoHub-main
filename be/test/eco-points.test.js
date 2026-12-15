const test = require('node:test');
const assert = require('node:assert/strict');
const { pointsRequiredForIdr, pointsToIdr, isDigitalVoucherItem } = require('../src/lib/ecoPoints');
const { calculateRedemption } = require('../src/lib/orderPricing');
const { getShippingRate, isSelfPickupCourier } = require('../src/lib/shippingRates');
const { isFullRedemptionAllowed, isPriorityCategory } = require('../src/lib/pointEconomy');

test('one Eco-Point is worth Rp100', () => {
  assert.equal(pointsToIdr(1), 100);
  assert.equal(pointsToIdr(6000), 600000);
  assert.equal(pointsRequiredForIdr(18050), 181);
});

test('full redemption rounds required points up and caps discount at item price', () => {
  const redemption = calculateRedemption({
    name: 'Produk uji',
    item_type: 'PRODUCT',
    price_idr: 18050,
    max_point_discount: 600,
  }, 1, 0, true);

  assert.equal(pointsRequiredForIdr(18050), 181);
  assert.deepEqual(redemption, {
    pointsUsed: 181,
    pointDiscount: 18050,
    finalPrice: 0,
    totalPrice: 18050,
  });
});

test('partial redemption enforces product limits and converts points to rupiah', () => {
  const product = {
    name: 'Produk uji',
    item_type: 'PRODUCT',
    price_idr: 18000,
    max_point_discount: 60,
  };

  assert.equal(calculateRedemption(product, 1, 60, false).finalPrice, 12000);
  assert.match(calculateRedemption(product, 1, 61, false).error, /Maksimal 60 poin/);
});

test('voucher items support cash, split points, and full point redemption', () => {
  const voucher = {
    name: 'Voucher demo',
    item_type: 'VOUCHER',
    price_idr: 10000,
    max_point_discount: 100,
  };

  assert.deepEqual(calculateRedemption(voucher, 1, 0, false), {
    pointsUsed: 0,
    pointDiscount: 0,
    finalPrice: 10000,
    totalPrice: 10000,
  });

  assert.deepEqual(calculateRedemption(voucher, 1, 25, false), {
    pointsUsed: 25,
    pointDiscount: 2500,
    finalPrice: 7500,
    totalPrice: 10000,
  });

  assert.deepEqual(calculateRedemption(voucher, 1, 0, true), {
    pointsUsed: 100,
    pointDiscount: 10000,
    finalPrice: 0,
    totalPrice: 10000,
  });
});

test('shipping quotes must match configured instant courier rates (Gojek, Grab, Shopee) and self-pickup at Pos RW', () => {
  assert.equal(getShippingRate('GOJEK', 15000).service, 'INSTANT');
  assert.equal(getShippingRate('GRAB', 16000).service, 'INSTANT');
  assert.equal(getShippingRate('SHOPEE', 12000).service, 'INSTANT');
  assert.equal(getShippingRate('SELF_PICKUP', 0).service, 'PICKUP_RW');
  assert.equal(getShippingRate('SELF_PICKUP', 15000), null);
  assert.equal(isSelfPickupCourier('self_pickup'), true);
  assert.equal(isSelfPickupCourier('GOJEK'), false);
  assert.equal(getShippingRate('GOJEK', 1), null);
  assert.equal(getShippingRate('JNE', 15000), null);
});

test('isDigitalVoucherItem detects explicit voucher type and digital voucher product names', () => {
  assert.equal(isDigitalVoucherItem({ item_type: 'VOUCHER', name: 'Voucher' }), true);
  assert.equal(isDigitalVoucherItem({ item_type: 'PRODUCT', name: 'Saldo E-Wallet 20.000' }), true);
  assert.equal(isDigitalVoucherItem({ item_type: 'PRODUCT', name: 'Voucher Token Listrik Rp20.000' }), true);
  assert.equal(isDigitalVoucherItem({ item_type: 'PRODUCT', name: 'Pulsa Data 10GB' }), true);
  assert.equal(isDigitalVoucherItem({ item_type: 'GROCERY', name: 'Beras Organik 1 kg' }), false);
  assert.equal(isDigitalVoucherItem({ item_type: 'PRODUCT', name: 'Tas Belanja Daur Ulang' }), false);
});

test('high-value UMKM products block full redemption and keep partial cap', () => {
  const tumbler = {
    name: 'Botol Minum Eco-Tumbler Stainless',
    item_type: 'PRODUCT',
    price_idr: 75000,
    max_point_discount: 300,
  };
  assert.equal(isFullRedemptionAllowed(tumbler), false);
  const fullAttempt = calculateRedemption(tumbler, 1, 0, true);
  assert.match(fullAttempt.error, /hanya mendukung diskon parsial/);
  const partialAttempt = calculateRedemption(tumbler, 1, 300, false);
  assert.equal(partialAttempt.finalPrice, 45000);
});

test('grocery items allow full redemption, split, and cash while priority categories are detected', () => {
  const beras = {
    name: 'Beras Organik 1 kg',
    item_type: 'GROCERY',
    price_idr: 18000,
    max_point_discount: 180,
  };
  assert.equal(isFullRedemptionAllowed(beras), true);
  assert.equal(calculateRedemption(beras, 1, 0, true).pointsUsed, 180);
  assert.equal(calculateRedemption(beras, 1, 15, false).finalPrice, 16500);
  assert.equal(calculateRedemption(beras, 1, 0, false).finalPrice, 18000);
  assert.equal(isPriorityCategory('Minyak Jelantah'), true);
  assert.equal(isPriorityCategory('Elektronik (e-Waste)'), true);
  assert.equal(isPriorityCategory('Plastik PET'), true);
  assert.equal(isPriorityCategory('Kardus / Kertas'), false);
});
