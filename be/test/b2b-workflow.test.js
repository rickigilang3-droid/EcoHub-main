const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getPricePerKg,
  computeEffectiveWeight,
  computeEffectiveTotal,
  canTransitionB2bStatus,
  computeB2bEsgSummary,
} = require('../src/lib/b2bWorkflow');

test('getPricePerKg returns mapped category rates and safe fallback', () => {
  assert.equal(getPricePerKg('Plastik PET'), 4500);
  assert.equal(getPricePerKg('Elektronik (e-Waste)'), 12000);
  assert.equal(getPricePerKg('Minyak Jelantah'), 5500);
  assert.equal(getPricePerKg('plastik pet bersih'), 4500);
  assert.equal(getPricePerKg('Kompos Organik', 80), 2500);
  assert.equal(getPricePerKg('Kompos Khusus', 200), 5000);
});

test('canTransitionB2bStatus enforces admin, owner B2B buyer, and citizen boundaries', () => {
  // Admin transitions
  assert.equal(
    canTransitionB2bStatus({ currentStatus: 'PENDING', nextStatus: 'APPROVED', actorRole: 'ADMIN_RW' }).allowed,
    true
  );
  assert.equal(
    canTransitionB2bStatus({ currentStatus: 'PENDING', nextStatus: 'REJECTED', actorRole: 'ADMIN_RW' }).allowed,
    true
  );
  assert.equal(
    canTransitionB2bStatus({ currentStatus: 'APPROVED', nextStatus: 'PICKED_UP', actorRole: 'ADMIN_RW' }).allowed,
    true
  );
  assert.equal(
    canTransitionB2bStatus({ currentStatus: 'PICKED_UP', nextStatus: 'COMPLETED', actorRole: 'SUPER_ADMIN' }).allowed,
    true
  );
  assert.equal(
    canTransitionB2bStatus({ currentStatus: 'COMPLETED', nextStatus: 'CANCELLED', actorRole: 'ADMIN_RW' }).allowed,
    false
  );

  // B2B Buyer owner transitions
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'PENDING',
      nextStatus: 'CANCELLED',
      actorRole: 'B2B_BUYER',
      isOwner: true,
    }).allowed,
    true
  );
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'APPROVED',
      nextStatus: 'PICKED_UP',
      actorRole: 'B2B_BUYER',
      isOwner: true,
    }).allowed,
    true
  );

  // Blocked B2B Buyer actions
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'PENDING',
      nextStatus: 'APPROVED',
      actorRole: 'B2B_BUYER',
      isOwner: true,
    }).allowed,
    false
  );
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'PENDING',
      nextStatus: 'REJECTED',
      actorRole: 'B2B_BUYER',
      isOwner: true,
    }).allowed,
    false
  );
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'PICKED_UP',
      nextStatus: 'COMPLETED',
      actorRole: 'B2B_BUYER',
      isOwner: true,
    }).allowed,
    false
  );
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'PENDING',
      nextStatus: 'CANCELLED',
      actorRole: 'B2B_BUYER',
      isOwner: false,
    }).allowed,
    false
  );

  // Citizen blocked
  assert.equal(
    canTransitionB2bStatus({
      currentStatus: 'PENDING',
      nextStatus: 'APPROVED',
      actorRole: 'CITIZEN',
      isOwner: true,
    }).allowed,
    false
  );
});

test('computeB2bEsgSummary aggregates only stock-deducting orders and prefers actual_weight_kg', () => {
  const requests = [
    {
      status: 'PENDING',
      category_name: 'Plastik PET',
      target_weight_kg: 50,
      total_price_idr: 225000,
    },
    {
      status: 'REJECTED',
      category_name: 'Kardus / Kertas',
      target_weight_kg: 30,
      total_price_idr: 75000,
    },
    {
      status: 'CANCELLED',
      category_name: 'Besi / Logam',
      target_weight_kg: 15,
      total_price_idr: 97500,
    },
    {
      status: 'APPROVED',
      category_name: 'Plastik PET',
      target_weight_kg: 20,
      total_price_idr: 90000,
    },
    {
      status: 'PICKED_UP',
      category_name: 'Plastik HDPE',
      target_weight_kg: 10,
      total_price_idr: 38000,
    },
    {
      status: 'COMPLETED',
      category_name: 'Besi / Logam',
      target_weight_kg: 25,
      actual_weight_kg: 28.5,
      total_price_idr: 185250,
    },
  ];

  assert.equal(computeEffectiveWeight(requests[5]), 28.5);
  assert.equal(computeEffectiveTotal(requests[5]), 185250);

  const summary = computeB2bEsgSummary(requests);
  assert.equal(summary.total_orders, 6);
  assert.equal(summary.pending_orders, 1);
  assert.equal(summary.active_orders, 2);
  assert.equal(summary.completed_orders, 1);
  assert.equal(summary.cancelled_or_rejected_orders, 2);

  // 20 + 10 + 28.5 = 58.5 kg
  assert.equal(summary.total_purchased_kg, 58.5);
  // 90000 + 38000 + 185250 = 313250
  assert.equal(summary.total_spend_idr, 313250);
  // 58.5 * 1.2 = 70.2
  assert.equal(summary.co2_reduced_kg, 70.2);
  // 70.2 / 21 = 3.3428 -> 3.3
  assert.equal(summary.trees_equivalent, 3.3);
  // 20 + 10 = 30 kg plastic
  assert.equal(summary.plastic_diverted_kg, 30);
  assert.equal(summary.category_breakdown.length, 3);
  assert.equal(summary.category_breakdown[0].category_name, 'Besi / Logam');
  assert.equal(summary.category_breakdown[0].weight_kg, 28.5);
});
