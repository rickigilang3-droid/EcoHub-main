const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeFinancialReport } = require('../src/lib/financialReport');

test('summarizeFinancialReport separates realized B2B revenue from pending and rejected/cancelled', () => {
  const result = summarizeFinancialReport({
    b2bRequests: [
      {
        id: 'b1',
        invoice_number: 'INV-001',
        category_name: 'Plastik PET',
        target_weight_kg: 100,
        actual_weight_kg: 95,
        total_price_idr: 475000,
        status: 'COMPLETED',
        buyer_name: 'PT Daur Ulang',
        created_at: '2026-11-15T10:00:00Z',
      },
      {
        id: 'b2',
        invoice_number: 'INV-002',
        category_name: 'Besi / Logam',
        target_weight_kg: 50,
        total_price_idr: 300000,
        status: 'APPROVED',
        buyer_name: 'CV Logam Jaya',
        created_at: '2026-11-20T10:00:00Z',
      },
      {
        id: 'b3',
        invoice_number: 'INV-003',
        category_name: 'Kardus / Kertas',
        target_weight_kg: 80,
        total_price_idr: 200000,
        status: 'PENDING',
        buyer_name: 'PT Kertas',
        created_at: '2026-11-22T10:00:00Z',
      },
      {
        id: 'b4',
        invoice_number: 'INV-004',
        category_name: 'Kaca / Botol',
        target_weight_kg: 40,
        total_price_idr: 100000,
        status: 'REJECTED',
        buyer_name: 'PT Kaca',
        created_at: '2026-11-23T10:00:00Z',
      },
      {
        id: 'b5',
        invoice_number: 'INV-005',
        category_name: 'Plastik HDPE',
        target_weight_kg: 30,
        total_price_idr: 150000,
        status: 'CANCELLED',
        buyer_name: 'PT Plastik',
        created_at: '2026-11-24T10:00:00Z',
      },
    ],
    now: new Date('2026-12-04T00:00:00Z'),
  });

  assert.equal(result.b2b.realized_revenue_idr, 775000);
  assert.equal(result.b2b.completed_revenue_idr, 475000);
  assert.equal(result.b2b.pending_revenue_idr, 200000);
  assert.equal(result.b2b.realized_weight_kg, 145);
  assert.deepEqual(result.b2b.counts, {
    total: 5,
    pending: 1,
    active: 1,
    completed: 1,
    cancelled_or_rejected: 2,
  });
});

test('summarizeFinancialReport separates paid marketplace orders, voucher point redemptions, and excludes pending/cancelled', () => {
  const result = summarizeFinancialReport({
    orders: [
      {
        id: 'o1',
        checkout_reference: 'ORD-001',
        order_type: 'PRODUCT',
        quantity: 2,
        final_price_idr: 45000,
        shipping_cost_idr: 15000,
        points_used: 100,
        shipping_points_used: 0,
        status: 'COMPLETED',
        product: { name: 'Beras Organik 2kg', item_type: 'PRODUCT' },
        buyer: { name: 'Budi' },
        created_at: '2026-11-18T10:00:00Z',
      },
      {
        id: 'o2',
        checkout_reference: 'ORD-002',
        order_type: 'VOUCHER',
        quantity: 1,
        final_price_idr: 0,
        shipping_cost_idr: 0,
        points_used: 200,
        shipping_points_used: 0,
        status: 'PAID',
        product: { name: 'Voucher E-Wallet 20rb', item_type: 'VOUCHER' },
        buyer: { name: 'Siti' },
        created_at: '2026-11-25T10:00:00Z',
      },
      {
        id: 'o3',
        checkout_reference: 'ORD-003',
        order_type: 'PRODUCT',
        quantity: 1,
        final_price_idr: 30000,
        shipping_cost_idr: 10000,
        points_used: 50,
        shipping_points_used: 50,
        status: 'PENDING',
        product: { name: 'Minyak Goreng', item_type: 'PRODUCT' },
        buyer: { name: 'Andi' },
        created_at: '2026-11-26T10:00:00Z',
      },
      {
        id: 'o4',
        checkout_reference: 'ORD-004',
        order_type: 'PRODUCT',
        quantity: 1,
        final_price_idr: 25000,
        shipping_cost_idr: 15000,
        points_used: 20,
        shipping_points_used: 0,
        status: 'CANCELLED',
        product: { name: 'Gula Tebu', item_type: 'PRODUCT' },
        buyer: { name: 'Rina' },
        created_at: '2026-11-27T10:00:00Z',
      },
    ],
    now: new Date('2026-12-04T00:00:00Z'),
  });

  assert.equal(result.marketplace.cash_revenue_idr, 45000);
  assert.equal(result.marketplace.shipping_revenue_idr, 15000);
  assert.equal(result.marketplace.points_redeemed, 300);
  assert.equal(result.marketplace.points_redeemed_idr, 30000);
  assert.deepEqual(result.marketplace.counts, {
    total_valid: 2,
    voucher_orders: 1,
    product_orders: 1,
    completed: 1,
    active: 1,
    pending: 1,
    cancelled: 1,
  });
});

test('summarizeFinancialReport computes treasury liability, operational margin, 6-month trend, and sorted ledger', () => {
  const result = summarizeFinancialReport({
    b2bRequests: [
      {
        id: 'b1',
        invoice_number: 'INV-A',
        category_name: 'Plastik PET',
        target_weight_kg: 100,
        total_price_idr: 500000,
        status: 'COMPLETED',
        buyer_name: 'PT Daur',
        created_at: '2026-10-10T09:00:00Z',
      },
    ],
    orders: [
      {
        id: 'o1',
        checkout_reference: 'CHK-1',
        order_type: 'VOUCHER',
        quantity: 1,
        final_price_idr: 0,
        shipping_cost_idr: 0,
        points_used: 200,
        shipping_points_used: 0,
        status: 'COMPLETED',
        product: { name: 'Voucher E-Wallet 20rb', item_type: 'VOUCHER' },
        buyer: { name: 'Warga 1' },
        created_at: '2026-12-02T12:00:00Z',
      },
      {
        id: 'o2',
        checkout_reference: 'CHK-2',
        order_type: 'PRODUCT',
        quantity: 1,
        final_price_idr: 50000,
        shipping_cost_idr: 15000,
        points_used: 0,
        shipping_points_used: 0,
        status: 'SHIPPED',
        product: { name: 'Dompet Perca', item_type: 'PRODUCT' },
        buyer: { name: 'Warga 2' },
        created_at: '2026-11-05T08:00:00Z',
      },
    ],
    dropOffs: [
      {
        weight_kg: 25.5,
        points_awarded: 2000,
        status: 'VALIDATED',
        waste_category: { name: 'Plastik PET' },
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        weight_kg: 10.0,
        points_awarded: 500,
        status: 'PENDING',
        waste_category: { name: 'Kardus / Kertas' },
        created_at: '2026-12-01T11:00:00Z',
      },
    ],
    outstandingCitizenPoints: 3500,
    pointValueIdr: 100,
    now: new Date('2026-12-04T00:00:00Z'),
  });

  assert.equal(result.dropoffs.total_weight_kg, 25.5);
  assert.equal(result.dropoffs.total_transactions, 1);
  assert.equal(result.dropoffs.points_issued, 2000);
  assert.equal(result.dropoffs.points_issued_idr, 200000);

  assert.equal(result.treasury.total_cash_in_idr, 550000);
  assert.equal(result.treasury.outstanding_points, 3500);
  assert.equal(result.treasury.outstanding_points_liability_idr, 350000);
  assert.equal(result.treasury.operational_margin_idr, 300000); // 500k - 200k

  assert.equal(result.monthly_cashflow.length, 6);
  assert.equal(result.monthly_cashflow[3].b2b_revenue_idr, 500000); // Oct 2026
  assert.equal(result.monthly_cashflow[4].marketplace_cash_idr, 50000); // Nov 2026
  assert.equal(result.monthly_cashflow[5].points_redeemed_idr, 20000); // Dec 2026
  assert.equal(result.monthly_cashflow[5].dropoff_weight_kg, 25.5);

  assert.equal(result.ledger.length, 3);
  assert.deepEqual(
    result.ledger.map((item) => item.ref),
    ['CHK-1', 'CHK-2', 'INV-A']
  );
  assert.equal(result.ledger[0].type, 'VOUCHER_REDEEM');
  assert.equal(result.ledger[0].direction, 'REDEEM');
  assert.equal(result.ledger[2].type, 'B2B_SALE');
  assert.equal(result.ledger[2].direction, 'IN');
});
