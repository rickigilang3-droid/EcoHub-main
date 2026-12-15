const NEXT_FULFILLMENT_STATUS = Object.freeze({
  PAID: 'PACKING',
  PACKING: 'PACKAGED',
  PACKAGED: 'SHIPPED',
});

function getNextFulfillmentStatus(status) {
  return NEXT_FULFILLMENT_STATUS[status] || null;
}

module.exports = { getNextFulfillmentStatus };
