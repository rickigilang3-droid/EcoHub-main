const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTransactionDateRange } = require('../src/lib/transactionFilter');

test('buildTransactionDateRange builds exact 24h WIB range for YYYY-MM-DD', () => {
  const range = buildTransactionDateRange({ date: '2026-12-15' });
  assert.ok(range);
  assert.equal(range.gte.toISOString(), '2026-12-14T17:00:00.000Z');
  assert.equal(range.lt.toISOString(), '2026-12-15T17:00:00.000Z');
});

test('buildTransactionDateRange builds full month WIB range including December rollover', () => {
  const decRange = buildTransactionDateRange({ month: '2026-12' });
  assert.ok(decRange);
  assert.equal(decRange.gte.toISOString(), '2026-11-30T17:00:00.000Z');
  assert.equal(decRange.lt.toISOString(), '2026-12-31T17:00:00.000Z');

  const febRange = buildTransactionDateRange({ month: '2026-02' });
  assert.ok(febRange);
  assert.equal(febRange.gte.toISOString(), '2026-01-31T17:00:00.000Z');
  assert.equal(febRange.lt.toISOString(), '2026-02-28T17:00:00.000Z');
});

test('buildTransactionDateRange prefers specific date over month and rejects invalid formats', () => {
  const range = buildTransactionDateRange({ date: '2026-12-10', month: '2026-11' });
  assert.ok(range);
  assert.equal(range.gte.toISOString(), '2026-12-09T17:00:00.000Z');
  assert.equal(range.lt.toISOString(), '2026-12-10T17:00:00.000Z');

  assert.equal(buildTransactionDateRange({}), null);
  assert.equal(buildTransactionDateRange({ date: 'invalid-date' }), null);
  assert.equal(buildTransactionDateRange({ month: '2026-13' }), null);
});
