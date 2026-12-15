const test = require('node:test');
const assert = require('node:assert/strict');
const { buildMonthlyTrend, getAnalyticsPeriod } = require('../src/lib/analyticsPeriod');

test('analytics period starts at the correct UTC month boundary', () => {
  const now = new Date('2026-11-27T23:00:00.000Z');
  assert.equal(getAnalyticsPeriod('this_month', now).startAt.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(getAnalyticsPeriod('six_months', now).startAt.toISOString(), '2026-06-01T00:00:00.000Z');
  assert.equal(getAnalyticsPeriod('all_time', now).startAt, null);
  assert.equal(getAnalyticsPeriod('unknown', now), null);
});

test('monthly trend contains only actual records and zero-fills missing months', () => {
  const trend = buildMonthlyTrend([
    { created_at: '2026-11-02T12:00:00.000Z', weight_kg: 7.5, points_awarded: 1000 },
    { created_at: '2026-11-03T12:00:00.000Z', weight_kg: 2, points_awarded: 250 },
    { created_at: '2026-05-10T12:00:00.000Z', weight_kg: 99, points_awarded: 9999 },
  ], new Date('2026-11-27T23:00:00.000Z'));

  assert.equal(trend.length, 6);
  assert.equal(trend[0].month, 'Jun');
  assert.equal(trend[0].weight_kg, 0);
  assert.equal(trend[5].weight_kg, 9.5);
  assert.equal(trend[5].carbon_saved_kg, 11.4);
  assert.equal(trend[5].points, 1250);
});
