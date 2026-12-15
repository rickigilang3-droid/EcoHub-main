const test = require('node:test');
const assert = require('node:assert/strict');
const { getNextFulfillmentStatus } = require('../src/lib/orderStatus');

test('marketplace fulfillment advances through packing, packaged, and shipped', () => {
  assert.equal(getNextFulfillmentStatus('PAID'), 'PACKING');
  assert.equal(getNextFulfillmentStatus('PACKING'), 'PACKAGED');
  assert.equal(getNextFulfillmentStatus('PACKAGED'), 'SHIPPED');
});

test('unpaid, terminal, and unknown orders cannot advance fulfillment', () => {
  for (const status of ['PENDING', 'SHIPPED', 'COMPLETED', 'CANCELLED', 'UNKNOWN']) {
    assert.equal(getNextFulfillmentStatus(status), null);
  }
});
