const SELF_PICKUP_COURIER = 'SELF_PICKUP';

const SHIPPING_RATES = {
  GOJEK: {
    name: 'GoSend (Gojek Instant)',
    services: [
      { service: 'INSTANT', description: 'GoSend Instant (Kurir Motor Langsung)', value: 15000, etd: '1-2 jam' },
      { service: 'SAMEDAY', description: 'GoSend Same Day', value: 10000, etd: '3-6 jam' },
    ],
  },
  GRAB: {
    name: 'GrabExpress (Grab Instant)',
    services: [
      { service: 'INSTANT', description: 'GrabExpress Instant (Kurir Motor Langsung)', value: 16000, etd: '1-2 jam' },
      { service: 'SAMEDAY', description: 'GrabExpress Same Day', value: 11000, etd: '3-6 jam' },
    ],
  },
  SHOPEE: {
    name: 'Shopee Express (SPX Instant)',
    services: [
      { service: 'INSTANT', description: 'SPX Instant (Pengiriman Cepat)', value: 12000, etd: '1-2 jam' },
      { service: 'SAMEDAY', description: 'SPX Same Day', value: 9000, etd: '3-6 jam' },
    ],
  },
  SELF_PICKUP: {
    name: 'Ambil Sendiri di Pos RW',
    services: [
      {
        service: 'PICKUP_RW',
        description: 'Ambil Langsung di Pos Bank Sampah RW (Gratis Ongkir)',
        value: 0,
        etd: 'Siap diambil setelah dikemas Admin RW',
      },
    ],
  },
};

function isSelfPickupCourier(courier) {
  return String(courier || '').trim().toUpperCase() === SELF_PICKUP_COURIER;
}

function getShippingRate(courier, costIdr) {
  const carrier = SHIPPING_RATES[String(courier || '').trim().toUpperCase()];
  if (!carrier) return null;
  return carrier.services.find((service) => service.value === costIdr) || null;
}

module.exports = {
  SELF_PICKUP_COURIER,
  SHIPPING_RATES,
  isSelfPickupCourier,
  getShippingRate,
};
