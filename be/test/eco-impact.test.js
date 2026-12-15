const test = require('node:test');
const assert = require('node:assert/strict');
const { computeCategoryEnvironmentalImpact } = require('../src/lib/ecoImpact');

test('computeCategoryEnvironmentalImpact returns zero plastic/trees/biofuel for metal-only deposits', () => {
  const result = computeCategoryEnvironmentalImpact([
    { category_name: 'Besi / Logam', weight_kg: 125 },
  ]);

  assert.deepEqual(result, {
    carbon_saved_kg: 225,
    plastic_saved_kg: 0,
    trees_saved: 0,
    biofuel_liters: 0,
  });
});

test('computeCategoryEnvironmentalImpact computes per-material savings for mixed categories', () => {
  const result = computeCategoryEnvironmentalImpact([
    { category_name: 'Plastik PET', weight_kg: 20 },
    { category_name: 'Kardus / Kertas', weight_kg: 50 },
    { category_name: 'Minyak Jelantah', weight_kg: 10 },
  ]);

  // CO2: 20*1.5 (30) + 50*0.9 (45) + 10*2.5 (25) = 100
  // Plastic: 20*1.0 = 20
  // Trees: 50*0.02 = 1
  // Biofuel: 10*0.85 = 8.5
  assert.deepEqual(result, {
    carbon_saved_kg: 100,
    plastic_saved_kg: 20,
    trees_saved: 1,
    biofuel_liters: 8.5,
  });
});

test('computeCategoryEnvironmentalImpact handles empty input safely', () => {
  assert.deepEqual(computeCategoryEnvironmentalImpact([]), {
    carbon_saved_kg: 0,
    plastic_saved_kg: 0,
    trees_saved: 0,
    biofuel_liters: 0,
  });
});
